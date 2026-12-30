// A PERFORMANCE IS PLAYED AGAIN, for the cameras: the keys, the strings and whoever sits at the console move from the written notes, the sound comes from the tape.
//   const S = createStage(ctx, P)      P: the console (places/musichall/play.js)
//   S.watch(take, shots, { onTime, onEnd, chosen })  -> stop()      in the hall, now, as fast as this machine draws: the picture follows the sound that is heard
//   S.make(take, shots, { w, h, fps, title, onPicture, onPlan, stopped })  -> { blob, kind, words }      picture by picture, as many as the film needs, however long each takes; the samples are the only clock
//   S.still(take, { cam, u, w, h })  -> a canvas: one picture at the fullest moment, for a cover
//   S.record(take, shots, { onTime })  -> { blob, kind, words }      where the browser has no encoder: the running picture is recorded, and pictures can be lost
import { place, ease, NOBODY } from './cameras.js';
import { LEAD, FADE, DARK } from './director.js';
import { choose, createFilm, soundOf } from './encode.js';
import { KEYS } from '../world/places/musichall/plan.js';
const LOW = 21;
export const filmLength = take => LEAD + take.seconds + FADE;

export function createStage(ctx, P) {
  const { engine, realms = null } = ctx, cam = engine.camera, who = { ...NOBODY }; let busy = null;
  const E = () => window.__empyrean?.realms || realms;
  /** The notes as one row of ups and downs by the film's time. */
  const row = take => take.notes.filter(n => n.part !== 'drums').flatMap(n => [[n.at + LEAD, 1, n], [n.at + n.dur + LEAD, 0, n]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function player(take, shots) {
    const ev = row(take); let i = 0, key = null, want = 0; P.inst.still(); P.man.still(); P.player?.start?.(take, LEAD);
    return {
      /** The world of the hall at the film's time t; dt since the last picture. */
      step(t, dt) {
        while (i < ev.length && ev[i][0] <= t) { const [, on, n] = ev[i++], k = n.note - LOW, r = n.row || (n.note < 60 ? 'lower' : 'upper'); if (k < 0 || k > 87) continue; if (on) { P.inst.show(k, n.vel); if (r !== 'ring') P.man.press(r, k, true, n.vel); want = KEYS[k].th; if (key === null) key = want; } else { P.inst.release(k); if (r !== 'ring') P.man.press(r, k, false); } }
        if (key !== null) { let d = Math.atan2(Math.sin(want - key), Math.cos(want - key)); const most = 0.7 * dt; key += Math.max(-most, Math.min(most, d * (1 - Math.exp(-dt * 2.2)))); } P.player?.step?.(t, dt);
      },
      /** The camera at the film's time t. */
      see(t, chosen = null) {
        const s = chosen || shots.find((x, i) => t < x.at + x.len || i === shots.length - 1), u = ease(Math.max(0, Math.min(1, (t - s.at) / s.len))) * s.share, at = P.player?.where?.() || NOBODY; Object.assign(who, at, { key: key ?? KEYS[39].th, alone: at === NOBODY }); const c = place(s.cam, u, who);
        cam.position.set(...c.pos); cam.up.set(...(c.up || [0, 1, 0])); cam.lookAt(...c.look); if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); } return s;
      },
      dark: (t, end) => Math.max(0, 1 - t / 0.5, (t - end + DARK) / (DARK - 0.1)), done() { cam.up.set(0, 1, 0); P.inst.letAll(); P.man.letAll(); P.player?.stop?.(); },
    };
  }
  const veil = (() => { let e = null; return v => { if (v > 0 && !e) { e = document.createElement('div'); e.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;z-index:5'; document.body.append(e); } if (e) e.style.opacity = String(Math.min(1, v)); if (v < 0 && e) { e.remove(); e = null; } }; })();

  async function watch(take, shots, { onTime = () => {}, onEnd = () => {}, chosen = null, into = null } = {}) {
    if (busy) return () => {}; const D = P.desk; if (!await D.open()) throw new Error(D.why); busy = 'watch'; P.hold('watch'); const s = await soundOf(take.wav, { lead: 0 }), ac = D.context, b = ac.createBuffer(2, Math.max(1, s.n), 48000);
    for (const c of [0, 1]) { const o = b.getChannelData(c); for (let i = 0; i < s.n; i++) o[i] = s.all[i * 2 + c] / 32768; } const src = ac.createBufferSource(), out = ac.createGain(); src.buffer = b; src.connect(out); out.connect(D.sum); if (into) out.connect(into); const t0 = ac.currentTime + LEAD + 0.12; src.start(t0);
    const pl = player(take, shots), end = filmLength(take); let was = 0, over = false; const heard = () => ac.currentTime - (ac.outputLatency || 0) - t0 + LEAD;
    const off = engine.onFrame(() => { const t = Math.max(0, heard()); if (over) return; pl.step(t, Math.min(0.1, Math.max(0, t - was))); was = t; const shot = pl.see(t, chosen?.()); veil(pl.dark(t, end)); onTime(t, end, shot); if (t >= end) stop(true); });
    function stop(full = false) { if (over) return; over = true; off(); try { src.stop(); } catch (e) { /* over */ } out.disconnect(); pl.done(); veil(-1); busy = null; P.hold(null); onEnd(full === true); }
    return stop;
  }

  async function make(take, shots, { w = 1280, h = 720, fps = 30, title = take.title, prefer = null, onPicture = () => {}, onPlan = () => {}, stopped = () => false, most = Infinity } = {}) {
    if (busy) throw new Error('something is running already'); const plan = await choose({ w, h, fps, prefer }); if (!plan) return null; busy = 'make'; P.hold('film'); let film = null, enc = null, pl = null; const R = E(), M = ctx.M, F = ctx.F;
    try {
      enc = await createFilm(plan, { wav: take.wav, lead: LEAD, fade: FADE, title }); const total = Math.min(most, Math.round(enc.seconds * fps)), dt = 1 / fps, end = total / fps, port = new MessageChannel(); let go = null; port.port1.onmessage = () => { const g = go; go = null; g?.(); }; const breath = () => new Promise(r => { go = r; port.port2.postMessage(0); });
      film = engine.film({ w, h }); pl = player(take, shots); const from = performance.now(); let shot = null; onPlan({ ...plan, pictures: total });
      for (let n = 0; n < total; n++) {
        if (stopped()) return { blob: null, stopped: true, kind: plan.kind }; const t = n * dt; pl.step(t, dt); const T = 1000 + t; R.update(T, dt); M.update?.(T); const s = pl.see(t); F.update(T, dt, cam); const cut = s !== shot; shot = s; film.draw(T, dt, pl.dark(t, end));
        const wait = enc.picture(engine.renderer.domElement, n, cut || n % (fps * 5) === 0); if (wait) await wait; onPicture(n + 1, total, (performance.now() - from) / (n + 1), s); if (n % 2) await breath();
      }
      const blob = await enc.finish(); return { blob, kind: plan.kind, words: plan.words, pictures: total, ms: (performance.now() - from) / total };
    } finally { enc?.stop(); pl?.done(); film?.end(); busy = null; P.hold(null); }
  }

  async function record(take, shots, { onTime, fps = 30 } = {}) {
    const canvas = engine.renderer.domElement, K = globalThis.MediaRecorder; if (!K || !canvas.captureStream) return null; await P.desk.open(); const dest = P.desk.context.createMediaStreamDestination(), st = new MediaStream([...canvas.captureStream(fps).getVideoTracks(), ...dest.stream.getAudioTracks()]), type = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => K.isTypeSupported(t)), rec = new K(st, { mimeType: type, videoBitsPerSecond: 6e6, audioBitsPerSecond: 192000 }), got = []; rec.ondataavailable = e => got.push(e.data);
    const full = await new Promise(async (res, no) => { try { await watch(take, shots, { onTime, into: dest, onEnd: res }); rec.start(1000); } catch (e) { no(e); } }); await new Promise(r => { rec.onstop = r; rec.stop(); }); for (const t of st.getTracks()) t.stop(); return full ? { blob: new Blob(got, { type }), kind: /mp4/.test(type) ? 'mp4' : 'webm', words: 'recorded while it ran: pictures can be missing' } : null;
  }
  /** One picture, at the moment of the piece's fullest sound (or `at`): the strings glow as they did.  -> a canvas */
  async function still(take, { cam = 'wide', u = 0.5, at = null, w = 1024, h = 1024 } = {}) {
    if (busy) throw new Error('something is running already'); busy = 'still'; P.hold('still'); let film = null, pl = null; const R = E(), dt = 1 / 30;
    try {
      let t = at; if (t === null) { let best = -1; for (const n of take.notes) { const f = take.notes.reduce((s, m) => s + (m.at <= n.at && m.at + m.dur + 0.6 > n.at ? m.vel * (m.at + m.dur > n.at ? 1 : 0.4) : 0), 0); if (f > best) { best = f; t = n.at + LEAD + 0.12; } } }
      film = engine.film({ w, h }); pl = player(take, []); const s = { cam, at: t - 1e3 * u, len: 1e3, share: 1 }; let out = null;
      for (let i = 60; i >= 0; i--) { const x = Math.max(0, t - i * dt), T = 1000 + x; pl.step(x, dt); R.update(T, dt); ctx.M.update?.(T); if (i > 5) continue; pl.see(t, s); ctx.F.update(T, dt, engine.camera); film.draw(T, dt, 0); if (!i) { out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(engine.renderer.domElement, 0, 0, w, h); } }
      return out;
    } finally { pl?.done(); film?.end(); busy = null; P.hold(null); }
  }
  return { watch, make, record, still, get busy() { return busy; } };
}
