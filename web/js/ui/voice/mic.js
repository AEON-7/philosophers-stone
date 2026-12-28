// Talking to a persona: the microphone button, the hands-free switch and the bar that says what the microphone is doing.
// The recording, voice-activity detection, echo gate and upload are the old client's Listener (lib/listen.js, unchanged);
// this is the glue and the words.
//
//   const mic = createMic(ctx, { persona(), who(), listen(), isSpeaking(), hush(), onStart(how), onText(text, meta), onToken() });
//   mic.button  mic.hands  mic.bar        elements to place in the panel
//   mic.refresh()  mic.shutdown()  mic.cancel()  mic.phase  mic.toggleHands()
//
// Press and hold = push-to-talk (release sends). A quick tap = talk until you pause (or tap again). The first use is
// always a tap, because the browser's permission prompt interrupts a hold. Hands-free: the mic stays open and each
// utterance is sent by itself; while the persona speaks the gate rises, and talking over it hushes the persona.
import { Listener, MIC_OK_KEY } from '../../lib/listen.js';
import { micPhase, micText, micButtonLabel, micErrorInfo } from './modes.js';
import { voiceFetch, voiceHeaders } from './net.js';

const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } };
const SVG = 'http://www.w3.org/2000/svg';
function micGlyph() {
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  for (const d of ['M12 3.2a3 3 0 0 0-3 3v5.6a3 3 0 0 0 6 0V6.2a3 3 0 0 0-3-3z', 'M6.2 11.4a5.8 5.8 0 0 0 11.6 0', 'M12 17.2v3.4', 'M8.8 20.8h6.4']) {
    const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); s.appendChild(p);
  }
  return s;
}

export function createMic(ctx, o) {
  const api = ctx.api;
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = h('button', 'ch-mic'); button.type = 'button'; button.appendChild(micGlyph());
  button.appendChild(h('span', 'ch-mic-ring'));
  const hands = h('button', 'ch-tg ch-hands', 'Hands-free'); hands.type = 'button'; hands.title = 'Keep the microphone open: speak, pause, and it is sent'; hands.setAttribute('aria-pressed', 'false');
  const bar = h('div', 'ch-micbar'); bar.hidden = true; bar.setAttribute('aria-live', 'polite');
  const barText = h('span', 'ch-micbar-t'), barMeter = h('span', 'ch-micbar-m'); barMeter.appendChild(h('i'));
  const cancelBtn = h('button', 'ch-micbar-x', 'Cancel'); cancelBtn.type = 'button'; cancelBtn.hidden = true;
  bar.append(barMeter, barText, cancelBtn);

  let L = null, asking = false, holding = false, downAt = 0, coolUntil = 0, coolTimer = 0, err = null, errTimer = 0, lvl = '';

  const secure = () => (typeof window.isSecureContext === 'boolean' ? window.isSecureContext : true);
  const left = () => Math.max(0, (coolUntil - Date.now()) / 1000);
  function phase() {
    return micPhase({ listen: o.listen(), supported: Listener.supported(), secure: secure(), asking, state: L ? L.state : 'idle', cooldown: left() });
  }
  function setErr(info) {
    clearTimeout(errTimer); err = info;
    if (info) errTimer = setTimeout(() => { err = null; refresh(); }, info.kind === 'soft' ? 4500 : 9000);
    refresh();
  }
  function refresh() {
    const ph = phase();
    const hold = !!(L && L.state === 'recording' && !L.tap && L.recWhy !== 'hands');
    button.hidden = hands.hidden = ph === 'off';
    button.dataset.phase = ph;
    button.classList.toggle('na', ph === 'insecure' || ph === 'unsupported');
    const lab = micButtonLabel(ph, hold); button.setAttribute('aria-label', lab); button.title = lab;
    hands.setAttribute('aria-pressed', L && L.mode === 'hands' ? 'true' : 'false'); hands.classList.toggle('on', !!(L && L.mode === 'hands'));
    const live = ph === 'recording' || ph === 'armed';
    const text = (err && ph !== 'recording' && ph !== 'transcribing' && ph !== 'asking') ? err.text
      : micText(ph, { hold, speaking: !!o.isSpeaking(), who: o.who(), left: left() });
    barText.textContent = text;
    bar.dataset.phase = err && text === err.text ? 'error' : ph;
    bar.hidden = !text;
    barMeter.hidden = !live;
    cancelBtn.hidden = ph !== 'recording';
    o.onPhase?.(ph);
  }
  function level(r) {
    const v = Math.min(1, r * 9).toFixed(2);
    if (v !== lvl) { lvl = v; bar.style.setProperty('--mic', v); button.style.setProperty('--mic', v); }
  }
  function fail(e) {
    const info = micErrorInfo(e, o.who());
    if (info.shut) { try { L && L.shutdown(); } catch (x) { /* gone */ } lsDel(MIC_OK_KEY); }
    if (info.kind === 'busy') {
      coolUntil = Date.now() + info.retryAfter * 1000; clearInterval(coolTimer);
      coolTimer = setInterval(() => { if (left() <= 0) { clearInterval(coolTimer); coolTimer = 0; } refresh(); }, 500);
      setErr(null); return;
    }
    if (info.needToken) o.onToken?.();
    setErr(info);
  }
  /** Let a listener go for good: microphone closed, its audio context released (browsers allow only a handful). */
  function retire(l) {
    try { l.shutdown(); } catch (e) { /* gone */ }
    try { if (l.ctx && l.ctx.state !== 'closed') l.ctx.close(); } catch (e) { /* gone */ }
  }
  function getListener() {
    if (L) return L;
    // One listener per conversation. When the panel closes it is retired and forgotten (shutdown below), so a permission
    // prompt answered later, or a transcript still on its way, belongs to nobody: `L !== me` drops it.
    const me = new Listener({
      fetch: voiceFetch, headers: () => voiceHeaders(api), persona: () => o.persona(),
      isSpeaking: () => !!o.isSpeaking(), hush: () => o.hush(),
      onState: () => { if (L === me) refresh(); }, onLevel: (r) => { if (L === me) level(r); },
      onText: (text, meta) => { if (L !== me) return; setErr(null); o.onText(text, meta); },
      onError: (e) => { if (L === me) fail(e); },
    });
    L = me;
    const li = o.listen();
    if (li && li.max_secs) L.maxSecs = Math.max(5, Math.min(120, Number(li.max_secs) || 60));
    return L;
  }
  /** Explain instead of failing when the microphone cannot work here at all. */
  function blocked(ph) {
    if (ph === 'insecure' || ph === 'unsupported') { setErr({ kind: ph, text: micText(ph) }); return true; }
    return ph === 'off' || ph === 'cooldown' || ph === 'asking';
  }

  async function down(e) {
    if (e.button > 0) return;
    e.preventDefault();
    const ph = phase();
    if (blocked(ph)) return;
    const L0 = L;
    if (L0 && L0.state === 'recording') { if (L0.tap || L0.recWhy === 'hands') L0.stop(true); return; }
    if (L0 && (L0.state === 'transcribing' || L0.state === 'stopping')) return;
    holding = true; downAt = performance.now();
    try { if (e.pointerId != null) button.setPointerCapture(e.pointerId); } catch (x) { /* not capturable */ }
    setErr(null);
    o.onStart?.();                                   // inside the gesture: voice replies on, audio unlocked
    const first = !lsGet(MIC_OK_KEY);
    const Ln = getListener();
    asking = !Ln.open; refresh();
    try {
      await Ln.press({ tap: first });
      if (L !== Ln) { retire(Ln); return; }          // the panel closed while the browser was asking for the microphone
      asking = false;
      if (!first && !holding && Ln.state === 'recording') { if (performance.now() - downAt < 350) Ln.tap = true; else Ln.up(); }
    } catch (x) { if (L !== Ln) return; asking = false; holding = false; fail(x); }
    refresh();
  }
  function up() {
    if (!holding) return; holding = false;
    if (!L || L.state !== 'recording') return;
    if (performance.now() - downAt < 350) { L.tap = true; refresh(); } else L.up();
  }
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('contextmenu', e => e.preventDefault());
  // keyboard (Enter / Space): tap mode
  button.addEventListener('click', (e) => { if (e.detail === 0) down({ button: 0, preventDefault() {}, pointerId: null }).then(() => { holding = false; if (L && L.state === 'recording') L.tap = true; refresh(); }); });
  button.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
  cancelBtn.addEventListener('click', () => { if (L) L.cancel(); setErr({ kind: 'soft', text: 'Discarded.' }); });

  async function toggleHands() {
    if (L && L.mode === 'hands') { L.setMode('ptt'); refresh(); return; }
    const ph = phase();
    if (blocked(ph)) return;
    setErr(null);
    o.onStart?.('hands');
    const Ln = getListener();
    asking = !Ln.open; refresh();
    try { await Ln.arm(); if (L !== Ln) { retire(Ln); return; } } catch (x) { if (L === Ln) fail(x); } finally { if (L === Ln) { asking = false; refresh(); } }
  }
  hands.addEventListener('click', toggleHands);

  return {
    button, hands, bar,
    get phase() { return phase(); },
    get listener() { return L; },
    refresh, toggleHands,
    cancel() { if (L && L.state === 'recording') { L.cancel(); return true; } return false; },
    shutdown() { holding = false; asking = false; clearInterval(coolTimer); coolTimer = 0; coolUntil = 0; setErr(null); const old = L; L = null; if (old) retire(old); refresh(); },
  };
}
