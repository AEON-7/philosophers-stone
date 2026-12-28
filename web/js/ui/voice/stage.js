// The face stage above the conversation: the persona's talking face, and the voice it speaks with.
//
//   const stage = createStage(ctx, { onMode, onSpeaking, onHear, onVoiceError });
//   stage.el                     the <section> to place in the panel
//   stage.vf                     the old client's SpeakProvider (lib/voiceplayer.js): begin / text / end / cancel /
//                                hushTurn / say / unlock / sample / liveAt / playing / busy
//   await stage.load(persona, { name, color, portrait, greeting })    stage.unload()
//   stage.tick(dt) -> { level, playing, busy }    once per animation frame while the panel is open
//   stage.setVideo(on)  stage.setFolded(on)  stage.setState(text)  stage.mode  stage.info  stage.hasLive  stage.video
//
// Modes, best available first, exactly as the old client resolved them (rules in modes.js):
//   live   the talking head streamed from another machine (lib/live.js), once a frame has really been drawn; the kit stays
//          up as the poster until then. Lost (no first frame in 4 s, 4.5 s without frames, the stream ended) -> the kit,
//          then retried after 2, 4, 8, 16, 30 s, at once when the tab is looked at again or the face is tapped; a retry
//          first asks `?check=` and waits if another view holds the one live seat.
//   kit    the viseme face kit (lib/facekit.js) lip-synced from the reply audio's analyser (lib/lipsync.js).
//   still  the portrait art, else the persona's sigil, with a glow that follows the voice level.
// The world: while the panel is open the sanctum figure gets the live or kit canvas as its face (realm.avatar.setFace),
// refreshed at most 12 times a second and only while it is speaking.
import { SpeakProvider } from '../../lib/voiceplayer.js';
import { loadFaceKit } from '../../lib/facekit.js';
import { createLive } from '../../lib/live.js';
import { openness, cleanSpeech } from '../../lib/speak.js';
import { easeToward } from '../../lib/motion.js';
import { resolveFaceMode, wantLive, liveRetryDelay, liveUrl, modeLabel } from './modes.js';
import { viewId, voiceHeaders, voiceFetch } from './net.js';
import { sigilCanvas } from './sigil.js';

const SILENT = { rms: 0, low: 0, f1: 0, f2: 0, f3: 0, hi: 0, zc: 0 };
const FOLD_KEY = 'empyrean-face-folded', VIDEO_KEY = 'empyrean-chat-video';
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function createStage(ctx, hooks = {}) {
  const api = ctx.api;
  const vf = new SpeakProvider({ fetch: voiceFetch, headers: () => voiceHeaders(api) });
  vf.on('error', (d) => { try { hooks.onVoiceError?.(d); } catch (e) { /* hook */ } });

  /* ---- DOM ---- */
  const root = h('section', 'ch-stage'); root.dataset.mode = 'still';
  const face = h('div', 'ch-face'); face.setAttribute('role', 'img');
  const stillImg = h('img', 'ch-still'); stillImg.alt = ''; stillImg.decoding = 'async'; stillImg.hidden = true;
  const sigil = h('canvas', 'ch-sigil'); sigil.width = sigil.height = 256;
  let kitCv = h('canvas', 'ch-kit'); kitCv.hidden = true;        // replaced by each kit that finishes loading (see load)
  const liveCv = h('canvas', 'ch-live'); liveCv.hidden = true;
  for (const c of [stillImg, sigil, kitCv, liveCv]) c.setAttribute('aria-hidden', 'true');
  const ring = h('div', 'ch-ring');
  face.append(sigil, stillImg, kitCv, liveCv, ring);
  const side = h('div', 'ch-stage-side');
  const modeEl = h('div', 'ch-stage-mode'), stateEl = h('div', 'ch-stage-state');
  const meter = h('div', 'ch-meter'); meter.appendChild(h('i')); meter.setAttribute('aria-hidden', 'true');
  const hear = h('button', 'ch-hear', 'Hear the voice'); hear.type = 'button'; hear.title = 'Hear a greeting in this voice';
  side.append(modeEl, stateEl, meter, hear);
  const fold = h('button', 'ch-fold'); fold.type = 'button';
  root.append(face, side, fold);
  for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove', 'mousedown']) root.addEventListener(ev, e => e.stopPropagation(), { passive: true });

  /* ---- state ---- */
  let persona = null, info = null, gen = 0, name = '', greeting = '', portrait = '';
  let kitState = 'none', liveState = 'none', kitFace = null, live = null, mode = 'still';
  let video = lsGet(VIDEO_KEY) !== '0', folded = lsGet(FOLD_KEY) === '1';
  const retry = { n: 0, t: 0, why: null, force: false };
  let wa = null, wcv = null, faceHandle = null, dirty = false, liveDirty = false, lastRef = 0, wasPlaying = false, lvl = 0, lvlCss = '';
  let userState = '', hint = '';

  function setFolded(v) {
    folded = !!v; root.classList.toggle('folded', folded); lsSet(FOLD_KEY, folded ? '1' : '0');
    fold.setAttribute('aria-expanded', folded ? 'false' : 'true');
    fold.setAttribute('aria-label', folded ? 'Show the face' : 'Fold the face away'); fold.title = folded ? 'Show the face' : 'Fold the face away';
    hooks.onFold?.(folded);
  }
  setFolded(folded);
  fold.addEventListener('click', () => setFolded(!folded));

  /* ---- the world's figure ---- */
  function worldAvatar() {
    try { const a = window.__empyrean?.realms?.current?.avatar; return a && typeof a.setFace === 'function' && (!a.persona || a.persona === persona) ? a : null; } catch (e) { return null; }
  }
  const crop = () => (info && info.kit && Array.isArray(info.kit.face) && info.kit.face.length === 3 ? info.kit.face : [0.5, 0.34, 0.6]);
  function applyWorld(force) {
    const a = persona ? worldAvatar() : null;
    const cv = mode === 'live' ? liveCv : mode === 'kit' ? kitCv : null;
    if (!force && a === wa && cv === wcv) return;
    try { if (wa && wa !== a) wa.setFace(null); } catch (e) { /* realm gone */ }
    wa = a; wcv = cv; faceHandle = null;
    try { faceHandle = a ? a.setFace(cv, crop()) || null : null; } catch (e) { faceHandle = null; }
    dirty = true;
  }

  /* ---- modes ---- */
  function caption() {
    const t = userState || (wasPlaying ? 'speaking' : liveState === 'connecting' && mode !== 'live' ? 'opening the live face…' : '');
    stateEl.textContent = t || hint; stateEl.classList.toggle('is-hint', !t && !!hint);
    modeEl.textContent = modeLabel(mode, { portrait: !!portrait, retrying: wantLive(info, video) && liveState === 'lost', taken: liveState === 'taken' });
  }
  function recompute() {
    const prev = mode;
    mode = resolveFaceMode({ info, video, live: liveState, kit: kitState });
    root.dataset.mode = mode;
    liveCv.hidden = mode !== 'live'; kitCv.hidden = mode !== 'kit';
    stillImg.hidden = mode !== 'still' || !portrait; sigil.hidden = mode !== 'still' || !!portrait;
    face.setAttribute('aria-label', `${name || 'The persona'}: ${mode === 'live' ? 'live face' : mode === 'kit' ? 'speaking face' : portrait ? 'portrait' : 'sigil'}`);
    caption();
    applyWorld(prev !== mode);
    if (prev !== mode) hooks.onMode?.(mode);
  }

  /* ---- live feed ---- */
  function stopLive() { if (live) { try { live.dispose(); } catch (e) { /* gone */ } live = null; } }
  function clearRetry() { clearTimeout(retry.t); retry.t = 0; }
  async function startLive() {
    if (!persona || !wantLive(info, video) || live) return;
    const g = gen;
    liveState = 'connecting'; recompute();
    let r = null;
    try {
      r = await createLive({ ...info.live, stream: liveUrl(info.live.stream, 'view', viewId()) }, { kit: info.kit || null },
        { fetch: voiceFetch, headers: () => voiceHeaders(api), clock: () => vf.liveAt() || null, canvas: liveCv });
    } catch (e) { if (g === gen) lost(e); return; }
    if (g !== gen || !video || live) { try { r.dispose(); } catch (e) { /* gone */ } return; }
    live = r;
    r.onFirstFrame(() => { if (live !== r) return; liveState = 'drawing'; retry.n = 0; retry.why = null; recompute(); });
    r.onRender(() => { if (live === r) liveDirty = true; });
    r.onLost((why) => { if (live === r) lost(why); });
  }
  function lost(why) {
    stopLive();
    liveState = 'lost'; retry.why = String((why && why.message) || why || 'lost');
    recompute();
    schedule();
  }
  function schedule(delay) {
    if (!persona || !wantLive(info, video)) return;
    clearRetry();
    const d = delay ?? liveRetryDelay(retry.n++);
    const g = gen;
    retry.t = setTimeout(() => { if (g === gen) retryLive(); }, d);
  }
  async function retryLive() {
    retry.t = 0;
    if (!persona || !wantLive(info, video) || live) return;
    if (document.hidden) return;                                   // looked at again -> takeBack()
    const g = gen;
    if (!retry.force) {
      try {
        const r = await voiceFetch(liveUrl(info.live.stream, 'check', viewId()), { headers: voiceHeaders(api), cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (g !== gen) return;
        if (j && j.watched && !j.mine) { liveState = 'taken'; retry.why = 'another view has the live face'; recompute(); return; }
      } catch (e) { /* the check failed: just try */ }
    }
    retry.force = false;
    if (g === gen) startLive();
  }
  /** The visitor looked at this tab again, or tapped the face: take the one live seat back (once; no flapping). */
  function takeBack() {
    if (!persona || !wantLive(info, video) || live) return;
    retry.force = true; retry.n = 0; schedule(300);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) takeBack(); });
  face.addEventListener('pointerdown', takeBack);

  /* ---- the still ---- */
  function paintStill(color) {
    const g = sigil.getContext('2d'); g.clearRect(0, 0, 256, 256);
    g.drawImage(sigilCanvas(persona, color, 256), 0, 0);
    if (portrait) { stillImg.src = portrait; stillImg.onerror = () => { portrait = ''; recompute(); }; } else stillImg.removeAttribute('src');
  }

  hear.addEventListener('click', () => hooks.onHear?.());

  const stage = {
    el: root, vf,
    get mode() { return mode; }, get info() { return info; }, get video() { return video; }, get folded() { return folded; },
    get hasLive() { return !!(info && info.live); }, get liveState() { return liveState; }, get liveWhy() { return retry.why; },
    get hasVoice() { return !!(info && info.enabled !== false && info.voice); },
    get greeting() { return greeting; },
    /** Prepare the stage for a persona: still at once, then the face kit and the live feed as they arrive. */
    async load(p, o = {}) {
      stage.unload();
      const g = ++gen;
      persona = p; name = o.name || p; greeting = o.greeting || '';
      portrait = typeof o.portrait === 'string' && /^\/(art|x\/media|facekits)\/[^\s"'<>]+$/.test(o.portrait) ? o.portrait : '';
      root.style.setProperty('--face', o.color || 'var(--gold)');
      paintStill(o.color || '#e7c97a');
      kitState = 'none'; liveState = 'none'; recompute();
      let got = null;
      try { got = await api.voicePersona(p); } catch (e) { got = null; }
      if (g !== gen) return null;
      info = got && typeof got === 'object' ? got : null;
      hear.hidden = !stage.hasVoice;
      root.classList.toggle('has-live', !!(info && info.live));
      if (wantLive(info, video)) startLive();                 // the kit below is its poster until a frame is drawn
      if (info && info.kit) {
        kitState = 'loading';
        // Each load draws on a canvas of its own, shown only if this persona is still the one open: the loader sizes and
        // paints its canvas before it returns, so a slow load for a persona already left would paint over the next face.
        const cv = h('canvas', 'ch-kit'); cv.hidden = true; cv.setAttribute('aria-hidden', 'true');
        try {
          const kf = await loadFaceKit(info.kit, cv); if (g !== gen) return null;
          kitCv.replaceWith(cv); kitCv = cv; kitFace = kf; kitState = 'ready';
        } catch (e) { if (g !== gen) return null; kitFace = null; kitState = 'failed'; }
      }
      recompute();
      return info;
    },
    unload() {
      gen++; clearRetry(); stopLive();
      try { vf.cancel(); } catch (e) { /* idle */ }
      try { if (wa) wa.setFace(null); } catch (e) { /* realm gone */ }
      wa = wcv = faceHandle = null; kitFace = null; info = null; persona = null; userState = '';
      kitState = 'none'; liveState = 'none'; retry.n = 0; retry.why = null; retry.force = false; wasPlaying = false;
      root.classList.remove('speaking', 'has-live'); recompute();
    },
    setVideo(on) {
      video = !!on; lsSet(VIDEO_KEY, video ? '1' : '0');
      clearRetry(); retry.n = 0;
      if (video) { liveState = 'none'; startLive(); } else { stopLive(); liveState = 'none'; }
      recompute();
    },
    setFolded,
    setState(t) { userState = String(t || ''); caption(); },
    setHint(t) { hint = String(t || ''); caption(); },
    /** Speak a short line now (the visitor pressed something: this is the audio unlock). */
    say(text) {
      const t = cleanSpeech(text).slice(0, 380); if (!t || !persona) return false;
      vf.unlock(); vf.setEnabled(true); vf.stopAudio(); vf.persona = persona; vf.failed = false; vf.hushed = false; vf.say(t);
      return true;
    },
    /** One animation frame: the player's analyser drives the face, the glow, the meter and the world figure. */
    tick(dt) {
      if (!persona) return { level: 0, playing: false, busy: false };
      const L = vf.sample(), playing = vf.playing, busy = vf.busy, now = performance.now();
      const o = openness(L.rms);
      if (live) { live.setLevel(o); live.setSpeaking(playing); }
      if (kitFace && mode !== 'live') {
        const settling = !playing && kitFace.mouth.mouth > 0;
        const changed = playing || settling ? kitFace.tick(dt, playing ? L : SILENT) : (wasPlaying ? kitFace.rest() : false);
        if (changed) dirty = true;
      }
      if (mode === 'live' && liveDirty && (playing || now - lastRef > 500)) { dirty = true; liveDirty = false; }
      lvl = easeToward(lvl, o, dt, o > lvl ? 18 : 7);
      const lc = lvl.toFixed(2); if (lc !== lvlCss) { lvlCss = lc; root.style.setProperty('--lvl', lc); }
      applyWorld(false);
      if (dirty && faceHandle && now - lastRef > 83) { lastRef = now; dirty = false; try { faceHandle.refresh(); } catch (e) { /* realm gone */ } }
      if (playing !== wasPlaying) { wasPlaying = playing; root.classList.toggle('speaking', playing); caption(); hooks.onSpeaking?.(playing); }
      return { level: o, playing, busy };
    },
  };
  return stage;
}
