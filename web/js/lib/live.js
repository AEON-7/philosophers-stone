// The live face: a streaming talking head from another machine.
//
// The temple tees each spoken sentence's PCM to the live server (server/templelib/voice.py LiveTee) and answers the
// speak call with X-Live-Utt. The live server streams 25 fps JPEG frames over /api/avatar/<p>/live (a temple proxy;
// the address of that machine never reaches the browser) as multipart/x-mixed-replace parts with
//   X-Utt          sentence id ('' while idle)
//   X-Pts-Samples  PCM sample offset (from the sentence's first sample) the frame depicts; -1 = held frame
// Audio never goes through the live server: the browser keeps playing its own PCM (voiceplayer.js) and this face shows
// the frame whose pts matches what is audible now (SpeakProvider.liveAt()), so sync does not depend on network jitter.
// Speech frames arrive ~0.3 s after the server gets PCM, well inside the player's 1.85 s start buffer.
//
// Same face API as relief.js / portrait.js (canvas, face, mode, setLevel, setSpeaking, onRender, wake, glance, look,
// state, dispose) plus onLost(fn): fired once on a stream error, a 2 s gap without frames, or a bad first answer;
// chat.js then drops to the persona's flagged mode (classic kit by default). onFirstFrame(fn): the live canvas only
// replaces the poster (classic kit) once a frame is really on it. OFF unless avatar-flags.json lists the persona under "live".

export const NO_FRAME_MS = 4500;     // v0.6.3: was 2000. The v3 live server stalls ~2 s whenever its machine's wall clock
                                     // steps back (its pacer sleeps on time.time()); 3 s seen through the temple. That tripped
                                     // the watchdog and dropped her to the classic head, mostly while she spoke. A dead server
                                     // or closed socket still ends the stream at once; this only catches hangs
export const GRACE_MS = 1000;        // v0.6.2: ...still gone 1 s after we first noticed. After a main-thread stall (iOS waking
                                     // the AudioContext on the voice tap) the first rAF can run before the queued stream chunks
                                     // are delivered; that is not a lost stream.
export const FIRST_FRAME_MS = 4000;
const MAX_UTT_FRAMES = 30 * 25;      // ~30 s of speech frames (JPEG bytes, ~22 MB) per sentence
const KEEP_UTTS = 3;
const AHEAD = 8;                     // speech frames decoded ahead of the audio (~320 ms): slow rAF / decode never freezes the face
const LATE_S = 1.0;                 // follow a lagging stream up to this far behind the audio
const BACK = 8;
export const SYNC_OK_MS = 120;            // v0.6.5: a drawn speech frame within this of the audio counts as in sync                      // ...and kept behind it, so a not-yet-decoded frame shows its nearest decoded neighbour
// v0.6.5: the ℹ line under the face card: which utterance, how many frames came for the audio heard so far,
// how often the drawn mouth matched the audible sample (|offset| <= SYNC_OK_MS) and the median offset / frame lead.
// v0.7.8: `skip` = SpeakProvider.liveSkip, set when the server answered her last sentence with X-Live-Skip (no tee):
// nobody had her live face open (the graphics card was spared the render) or the live face was resting.
export const SKIP_WORDS = {
  unwatched: 'ℹ live sync: no one was watching the live face, so the last sentence was not rendered (it renders again once the face is open)',
  resting: 'ℹ live sync: the live face was resting for her last sentence (lab GPU busy or away); her voice played without it',
};
export function skipLine(skip) { return skip && Object.hasOwn(SKIP_WORDS, skip.why) ? SKIP_WORDS[skip.why] : null; }
export function syncLine(y, skip = null) {
  const sk = skipLine(skip); if (sk) return sk;
  if (!y || !y.utt) return 'ℹ live sync: waiting for her first spoken sentence';
  const exp = Math.max(1, Math.round(y.audibleMs * 25 / 1000));
  const parts = [`ℹ ${y.utt.slice(-6)}`, `face ${y.mt}/${exp} frames`];
  if (y.inSyncPct != null) parts.push(`in sync ${y.inSyncPct}%`);
  if (y.offMs != null) parts.push(`offset ${y.offMs} ms (max ${y.offMaxMs})`);
  if (y.minLeadMs != null) parts.push(`lead ≥${(y.minLeadMs / 1000).toFixed(2)} s`);
  if (y.tooLate) parts.push(`${y.tooLate} late`);
  return parts.join(' · ');
}

/** Incremental multipart/x-mixed-replace parser (Content-Length framed parts). push(bytes) -> calls onPart(headers, body). */
export function createPartParser(onPart, { maxPart = 2 * 1024 * 1024 } = {}) {
  let buf = new Uint8Array(0);
  let want = null, hdr = null;
  const dec = new TextDecoder();
  function find(b, seq, from = 0) {
    outer: for (let i = from; i <= b.length - seq.length; i++) {
      for (let j = 0; j < seq.length; j++) if (b[i + j] !== seq[j]) continue outer;
      return i;
    }
    return -1;
  }
  const CRLF2 = [13, 10, 13, 10];
  return {
    push(u8) {
      if (u8?.length) { const m = new Uint8Array(buf.length + u8.length); m.set(buf); m.set(u8, buf.length); buf = m; }
      for (;;) {
        if (want == null) {
          const e = find(buf, CRLF2);
          if (e < 0) { if (buf.length > 16384) throw new Error('live: part header too long'); return; }
          const lines = dec.decode(buf.subarray(0, e)).split('\r\n');
          hdr = {};
          for (const ln of lines) { const k = ln.indexOf(':'); if (k > 0) hdr[ln.slice(0, k).trim().toLowerCase()] = ln.slice(k + 1).trim(); }
          const n = Number(hdr['content-length']);
          if (!Number.isFinite(n) || n < 0 || n > maxPart) throw new Error('live: bad part length');
          want = n; buf = buf.slice(e + 4);
        }
        if (buf.length < want) return;
        const body = buf.slice(0, want); buf = buf.slice(want); want = null;
        // skip the CRLF that precedes the next boundary line
        let k = 0; while (k < buf.length && (buf[k] === 13 || buf[k] === 10)) k++; if (k) buf = buf.slice(k);
        onPart(hdr, body);
      }
    },
  };
}

/** Pick the frame for an audible position: the latest frame with pts <= samples (within maxLagS), else null. */
export function pickFrame(frames, samples, sr, maxLagS = 0.12) {
  if (!frames?.length) return null;
  let lo = 0, hi = frames.length - 1, best = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (frames[mid].pts <= samples) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  if (best < 0) return null;
  return samples - frames[best].pts <= maxLagS * sr ? frames[best] : null;
}

/** JPEG bytes -> something drawImage() takes (ImageBitmap, else a decoded <img>); .close() frees it. */
let useImg = typeof createImageBitmap !== 'function';
export async function decodeJpeg(bytes) {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: 'image/jpeg' });
  if (!useImg) {
    try { return await createImageBitmap(blob); } catch { useImg = true; }   // some WebKit builds reject Blob sources
  }
  const url = URL.createObjectURL(blob), img = new Image();
  img.src = url;
  try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw e; }
  img.close = () => URL.revokeObjectURL(url);
  return img;
}

/** The temple proxy sends the frames as application/octet-stream (X-Live-Format: mjpeg-parts): Safari / WebKit treat
 *  a multipart/x-mixed-replace fetch body specially and fail it ("Load failed"). The parts are byte-identical. */
export function liveWireOk(r) {
  const ct = (r.headers.get('Content-Type') || '').toLowerCase();
  return ct.startsWith('multipart/x-mixed-replace') || (ct.startsWith('application/octet-stream') && /mjpeg-parts/i.test(r.headers.get('X-Live-Format') || ''));
}

export async function createLive(live, relief, { fetch: f = fetch, headers = () => ({}), clock = () => null, canvas, decode = decodeJpeg } = {}) {
  if (!live?.stream) throw new Error('live: no stream');
  canvas = canvas || document.createElement('canvas');
  const g = canvas.getContext('2d');
  const ctrl = new AbortController();
  // speech frames are kept as JPEG bytes (~30 KB) and decoded just in time: 640x864 bitmaps are 2.2 MB each, and a
  // phone holding seconds of them runs out of memory
  const utts = new Map();            // utt -> [{pts, jpg, bmp, busy}] sorted by pts
  let idle = null, idleDecoding = false, shown = null, shownIdle = false, lastPart = 0, started = performance.now(), parts = 0, drawn = 0, bad = 0;
  let decSum = 0, decN = 0;
  let level = 0, speaking = false, running = true, raf = 0, lostFired = false, lostErr = null;
  const listeners = new Set(), lost = new Set(), first = new Set();

  function fail(e) {
    if (lostFired || !running) return;
    lostFired = true; lostErr = e; console.warn('live face lost', e?.message || e);
    for (const fn of lost) try { fn(e); } catch { /* listener */ }
  }
  function put(u, pts, jpg) {
    let a = utts.get(u);
    if (!a) {
      a = []; utts.set(u, a);
      while (utts.size > KEEP_UTTS) { const [k, v] = utts.entries().next().value; v.forEach(free); utts.delete(k); }
    }
    let i = a.length; while (i > 0 && a[i - 1].pts > pts) i--;
    const fr = { pts, jpg, bmp: null, busy: false };
    a.splice(i, 0, fr);
    if (i < AHEAD) want(fr);           // the first frames of a sentence are ready before its audio starts
    if (a.length > MAX_UTT_FRAMES) free(a.shift());
  }
  function free(fr) { if (!fr.bmp || fr.bmp === shown) return; fr.bmp.close?.(); fr.bmp = null; }
  function want(fr) {                // start decoding a speech frame (no-op when ready or in flight)
    if (!fr || fr.bmp || fr.busy) return;
    fr.busy = true; const t0 = performance.now();
    decode(fr.jpg).then((b) => { decSum += performance.now() - t0; decN++; if (running) fr.bmp = b; else b.close?.(); }).catch(() => { bad++; }).finally(() => { fr.busy = false; });
  }
  const parser = createPartParser((h, body) => {
    lastPart = performance.now(); parts++;
    const u = h['x-utt'] || '', pts = Number(h['x-pts-samples']);
    if (!u) {                          // idle: only the newest matters; drop frames while one is decoding
      if (idleDecoding) return;
      idleDecoding = true;
      decode(body)
        .then((b) => { const old = idle; idle = b; if (old && old !== shown) old.close?.(); })
        .catch(() => { bad++; }).finally(() => { idleDecoding = false; });
      return;
    }
    const sy = syncOf(u);
    if (!(pts >= 0)) { sy.held++; return; }   // held frame: the previous one stays
    sy.mt++;
    // v0.6.5 sync: how far ahead of its audio this frame arrived (negative = after it was already audible)
    const a = clock();
    if (a && a.utt === u) { const lead = (pts - a.samples) / (a.sr || 24000) * 1000; if (sy.minLead == null || lead < sy.minLead) sy.minLead = lead; if (lead < -LATE_S * 1000) sy.tooLate++; }
    put(u, pts, body);
  });

  const r = await f(live.stream, { headers: headers(), signal: ctrl.signal, cache: 'no-store' });
  if (!r.ok || !liveWireOk(r) || !r.body?.getReader) {
    ctrl.abort(); throw new Error(`live: HTTP ${r.status}`);
  }
  const rd = r.body.getReader();
  (async () => {
    try {
      for (;;) { const { value, done } = await rd.read(); if (done) break; parser.push(value); }
      fail(new Error('live: stream ended'));
    } catch (e) { if (running) fail(e); }
  })();

  let curUtt = null, lagMs = null, suspectAt = 0, pick = null;
  function choose() {
    const a = clock();
    pick = null;
    if (a && a.utt) { const sy = syncOf(a.utt); sy.ticks++; sy.lastSamples = a.samples; sy.sr = a.sr || 24000; }
    if (a && a.utt && !utts.has(a.utt)) { pick = { a, kind: 'none' }; return idle; }   // she speaks but no frame of it has come
    if (a && a.utt && utts.has(a.utt)) {
      if (a.utt !== curUtt) {          // a new sentence is audible: earlier sentences are done, drop their pixels
        curUtt = a.utt;
        for (const [k, v] of utts) { if (k === a.utt) break; v.forEach(free); }
      }
      const list = utts.get(a.utt), sr = a.sr || 24000;
      // the matching frame; if the stream runs behind the audio (render latency), the newest one up to 1 s old,
      // so her lips move a little late rather than freezing
      const fr = pickFrame(list, a.samples, sr) || pickFrame(list, a.samples, sr, LATE_S);
      lagMs = list.length ? Math.round((a.samples - list[list.length - 1].pts) / sr * 1000) : null;
      if (fr) {
        const i = list.indexOf(fr);
        for (let k = i; k <= i + AHEAD && k < list.length; k++) want(list[k]);   // decode ahead of the audio
        for (let k = 0; k < i - BACK; k++) free(list[k]);                      // played frames: keep bytes, drop pixels
        if (fr.bmp) { pick = { a, kind: 'speech', pts: fr.pts }; return fr.bmp; }
        for (let k = i - 1; k >= Math.max(0, i - BACK); k--) if (list[k].bmp) { pick = { a, kind: 'speech', pts: list[k].pts }; return list[k].bmp; }   // nearest decoded
        pick = { a, kind: 'undecoded' };
      } else { want(list[0]); pick = { a, kind: list.length && list[0].pts > a.samples ? 'early' : 'stale' }; }
      return shown || idle;          // speech frame not there / not decoded yet: hold rather than jump to idle
    }
    return idle;
  }
  // v0.6.5 sync diagnostics, per sentence: frames received, how early they came, and for every rAF while she is
  // audible what the face showed (a speech frame and its offset from the audio, or idle / a held frame)
  const syncs = new Map();
  function syncOf(u) {
    let y = syncs.get(u);
    if (!y) {
      y = { utt: u, mt: 0, held: 0, minLead: null, tooLate: 0, ticks: 0, speech: 0, inSync: 0, kinds: {}, offs: [], lastSamples: 0, sr: 24000 };
      syncs.set(u, y); while (syncs.size > 6) syncs.delete(syncs.keys().next().value);
    }
    return y;
  }
  function noteDraw() {
    if (!pick?.a?.utt) return;
    const y = syncOf(pick.a.utt);
    let kind = pick.kind;
    y.kinds[kind] = (y.kinds[kind] || 0) + 1;
    if (kind === 'speech') {
      const off = (pick.a.samples - pick.pts) / (pick.a.sr || 24000) * 1000;    // + = her lips behind her voice
      y.speech++; if (Math.abs(off) <= SYNC_OK_MS) y.inSync++;
      if (y.offs.length < 4000) y.offs.push(off);
    }
  }
  function syncSummary(y) {
    if (!y) return null;
    const o = y.offs.slice().sort((p, q) => p - q), med = o.length ? o[o.length >> 1] : null;
    return { utt: y.utt, mt: y.mt, held: y.held, audibleMs: Math.round(y.lastSamples / y.sr * 1000), ticks: y.ticks, speech: y.speech,
      inSyncPct: y.ticks ? Math.round(100 * y.inSync / y.ticks) : null, offMs: med == null ? null : Math.round(med),
      offMaxMs: o.length ? Math.round(Math.max(-o[0], o[o.length - 1])) : null, minLeadMs: y.minLead == null ? null : Math.round(y.minLead),
      tooLate: y.tooLate, kinds: { ...y.kinds }, decMs: decN ? Math.round(decSum / decN) : null };
  }
  function lastSync() { let y = null; for (const v of syncs.values()) if (v.ticks) y = v; return syncSummary(y); }
  function frame_() {
    if (!running) return;
    raf = requestAnimationFrame(frame_);
    const now = performance.now();
    if (lastPart ? now - lastPart > NO_FRAME_MS : now - started > FIRST_FRAME_MS) {
      if (!suspectAt) suspectAt = now;
      else if (now - suspectAt > GRACE_MS) return fail(new Error(lastPart ? `live: no frames for ${Math.round(now - lastPart)} ms` : 'live: no first frame'));
    } else suspectAt = 0;
    if (!drawn && now - started > FIRST_FRAME_MS) return fail(new Error(`live: frames arrive but none decode (${parts} parts, ${bad} bad)`));
    const b = choose();
    noteDraw();
    if (!b || b === shown) return;
    const w = b.naturalWidth || b.width, h = b.naturalHeight || b.height;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.drawImage(b, 0, 0);
    if (shownIdle && shown !== idle) shown.close?.();          // a replaced idle frame we were still showing
    shownIdle = b === idle; shown = b; drawn++;
    if (drawn === 1) for (const fn of first) try { fn(); } catch { /* listener */ }
    for (const fn of listeners) try { fn(); } catch { /* listener */ }
  }
  function wake() { if (!running || raf) return; raf = requestAnimationFrame(frame_); }
  wake();

  // the neural stream already moves the mouth: the analyser lip-sync is a no-op that keeps chat.js' tick loop happy
  const lipsync = {
    kit: relief?.kit || null, canvas, mouth: { mouth: 0 }, live: true, relief: !!relief,
    get signature() { return 'live'; },
    tick() { return false; }, rest() { return false; }, idle() { return false; },
  };
  // a listener added after the event already happened still hears it (the stream can fail before chat.js subscribes)
  const late = (fn, arg) => setTimeout(() => { if (running) try { fn(arg); } catch { /* listener */ } }, 0);
  return {
    canvas, face: lipsync, mode: 'live',
    setLevel(x) { level = +x || 0; },
    setSpeaking(on) { speaking = !!on; },
    onRender(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    onLost(fn) { lost.add(fn); if (lostFired) late(fn, lostErr); return () => lost.delete(fn); },
    onFirstFrame(fn) { first.add(fn); if (drawn) late(fn); return () => first.delete(fn); },
    wake, glance() {}, look() {},
    get state() { return { level, speaking, parts, drawn, bad, utts: utts.size, idle: !!idle, lost: lostFired, lostWhy: lostErr ? String(lostErr.message || lostErr) : null, lagMs, sync: lastSync() }; },
    syncs() { return [...syncs.values()].map(syncSummary); },
    dispose() {
      running = false; if (raf) cancelAnimationFrame(raf); raf = 0;
      try { ctrl.abort(); } catch { /* gone */ }
      for (const a of utts.values()) a.forEach(free); utts.clear();
      shown?.close?.(); if (idle !== shown) idle?.close?.(); shown = idle = null;
      listeners.clear(); lost.clear(); first.clear();
    },
  };
}
