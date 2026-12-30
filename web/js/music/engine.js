// The page's side of the sound: starts the audio thread, obeys the site's sound switch and volume, passes messages.
//
//   const e = createEngine({ audio })        audio: the site's ctx.audio, or nothing (then the site's saved settings are read)
//   e.wake()                                 call it from a click, a key or a touch; there is no sound before
//   e.send(message)                          see synth.js; a key pressed before the sound is ready waits for it
//   config()                                 gives every setting as messages; asked for each time the sound wakes
//   e.on(type, fn) -> off()                  the core's messages, and 'state' (asleep | waking | awake | failed), 'site'
//   e.scope(array), e.latency(), e.sleep(), e.dispose()
//   createEngine({ desk })                   at the console of the Music Hall: it plays into the desk's sum (desk.js), whose context, volume, limiter and tape it then uses; the metronome has a way of its own
//
// It has an audio context of its own: the site's is made for smooth beds ('playback'), this one for playing
// ('interactive').  The chain is  core (its limiter last) -> the site's volume -> loudspeaker.  A take is copied before the
// site's volume, so a quiet room still makes a full recording.
import { CEILING } from './effects.js';

const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
/** The site's switch and volume as the HUD keeps them. */
export function savedSite() { const v = read('empyrean-volume'), n = Number(v); return { enabled: read('empyrean-sound') !== 'off', volume: v !== null && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.7 }; }

export function createEngine({ audio = null, voices = 24, config = () => [], Context = globalThis.AudioContext || globalThis.webkitAudioContext, plain = false, desk = null } = {}) {
  const subs = new Map(), waiting = []; let ac = null, node = null, gain = null, eye = null, state = 'asleep', why = '', ready = null, beat = 0, offSite = null, gone = false;
  const tell = (type, m) => { for (const fn of [...(subs.get(type) || [])]) { try { fn(m); } catch (e) { console.error('music:', e); } } };
  const become = (s, reason = '') => { if (state === s && why === reason) return; state = s; why = reason; tell('state', { state, why }); };
  const site = () => audio ? { enabled: !!audio.enabled, volume: Number(audio.volume) || 0 } : savedSite();
  let last = '';
  function obey() {
    const s = site(), key = s.enabled + ' ' + s.volume; if (gain) { const to = s.enabled ? Math.min(1, Math.max(0, s.volume)) : 0; if (key !== last) { gain.gain.cancelScheduledValues(ac.currentTime); gain.gain.setTargetAtTime(to, ac.currentTime, 0.015); } }
    if (key !== last) { last = key; tell('site', s); }
  }
  const heard = m => tell(m.t, m);

  async function onDesk() {
    if (!await desk.open()) throw new Error(desk.why); ac = desk.context; eye = ac.createAnalyser(); eye.fftSize = 2048; eye.smoothingTimeConstant = 0.7; await ac.audioWorklet.addModule(new URL('./worklet.js', import.meta.url)); if (gone) return;
    node = new AudioWorkletNode(ac, 'empyrean-synth', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 1], processorOptions: { voices } }); node.port.onmessage = e => heard(e.data); node.onprocessorerror = () => { become('failed', 'the instrument stopped; choose the sound again'); drop(); };
    node.put = m => node.port.postMessage(m); node.connect(desk.sum, 0); node.connect(eye, 0); node.connect(desk.click, 1); clearInterval(beat); beat = setInterval(() => node?.put({ t: 'beat' }), 1000);
  }
  async function make() {
    if (desk) return onDesk();
    if (!Context) throw new Error('this browser has no Web Audio');
    ac = new Context({ latencyHint: 'interactive' }); const resumed = ac.resume().catch(() => {});
    gain = ac.createGain(); gain.gain.value = 0; gain.connect(ac.destination); eye = ac.createAnalyser(); eye.fftSize = 2048; eye.smoothingTimeConstant = 0.7;
    if (ac.audioWorklet && !plain) {
      await ac.audioWorklet.addModule(new URL('./worklet.js', import.meta.url)); if (gone) return;
      node = new AudioWorkletNode(ac, 'empyrean-synth', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { voices } });
      node.port.onmessage = e => heard(e.data); node.onprocessorerror = () => { become('failed', 'the instrument stopped; wake it again'); drop(); };
      node.put = m => node.port.postMessage(m);
    } else node = await onPage(ac, voices, heard);                       // no audio thread (an address without https): the same core on the page, later by a tenth of a second or so
    if (gone) return drop();
    node.connect(gain); node.connect(eye); await Promise.race([resumed, new Promise(r => setTimeout(r, 1500))]);
    if (ac.state !== 'running') throw new Error('the browser waits for a click before it lets sound start');
    ac.onstatechange = () => { if (ac && ac.state !== 'running' && state === 'awake') { tell('interrupted', {}); } };
    last = ''; obey(); if (audio?.onChange) offSite = audio.onChange(obey);
    clearInterval(beat); beat = setInterval(() => { obey(); node?.put({ t: 'beat' }); }, audio?.onChange ? 1000 : 250);
  }
  function drop() { clearInterval(beat); offSite?.(); offSite = null; const a = ac, n = node; ac = null; node = null; gain = null; eye = null; ready = null; if (n) { try { n.put({ t: 'close' }); n.disconnect(); n.stop?.(); } catch (e) { /* gone */ } } if (a && !desk && a.state !== 'closed') a.close().catch(() => {}); }
  const onStorage = e => { if (e.key === 'empyrean-sound' || e.key === 'empyrean-volume') obey(); };
  globalThis.window?.addEventListener('storage', onStorage);

  const api = {
    get state() { return state; }, get why() { return why; }, get context() { return ac; }, get rate() { return ac?.sampleRate || 48000; }, get onAudioThread() { return !!node && !node.onPage; },
    site, obey, ceiling: CEILING,
    wake() {
      if (gone) return Promise.resolve(false); if (state === 'awake') { if (ac.state !== 'running') ac.resume().catch(() => {}); return Promise.resolve(true); }
      if (ready) { ac?.resume().catch(() => {}); return ready; }
      become('waking');
      ready = make().then(() => {
        if (gone) return false; const now = performance.now();
        for (const m of config()) node.put(m);
        for (const q of waiting.splice(0)) if (q.m.t !== 'on' || now - q.at < 1500) node.put(q.m);                    // a key still down when the sound is ready sounds; an old one does not
        become('awake'); return true;
      }).catch(e => { drop(); become('failed', String(e?.message || e).slice(0, 160)); return false; });
      return ready;
    },
    send(m) {
      if (m.t === 'on') m = { ...m, watch: true };
      if (node && state === 'awake') { node.put(m); return; }
      if (m.t === 'off') { for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].m.t === 'on' && waiting[i].m.n === m.n && waiting[i].m.part === m.part) waiting.splice(i, 1); }
      else if (m.t === 'release' || m.t === 'panic') { for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].m.t === 'on') waiting.splice(i, 1); }
      else if ((m.t === 'on' || m.t === 'play' || m.t === 'loop') && waiting.length < 200) waiting.push({ m, at: performance.now() });
    },
    on(type, fn) { if (!subs.has(type)) subs.set(type, new Set()); subs.get(type).add(fn); return () => subs.get(type)?.delete(fn); },
    /** The last moment of sound as a wave (Float32Array) or a spectrum (Uint8Array); false when there is none. */
    scope(a) { if (!eye || state !== 'awake') return false; if (a instanceof Uint8Array) eye.getByteFrequencyData(a); else eye.getFloatTimeDomainData(a); return true; },
    /** Seconds from the core to the loudspeaker as the browser reports it, with the limiter's 2 ms. */
    latency() { return ac ? { base: ac.baseLatency || 0, output: ac.outputLatency || 0, limiter: 0.002, total: (ac.baseLatency || 0) + (ac.outputLatency || 0) + 0.002 } : null; },
    /** Leave the instrument: everything is let go and the audio thread is closed. config() brings the settings back next time. */
    sleep() { if (state === 'asleep') return; if (node) node.put({ t: 'panic' }); const a = ac; if (gain && a) gain.gain.setTargetAtTime(0, a.currentTime, 0.02); drop(); waiting.length = 0; become('asleep'); },
    dispose() { gone = true; api.sleep(); globalThis.window?.removeEventListener('storage', onStorage); subs.clear(); },
  };
  return api;
}

/** The same core without an audio thread. Only where the browser gives none (plain http on a LAN address). */
async function onPage(ac, voices, heard) {
  const { Synth } = await import('./synth.js'), n = ac.createScriptProcessor(1024, 0, 2); let tape = null;
  const s = new Synth(ac.sampleRate, { voices, onmessage: heard }); n.onPage = true;
  n.onaudioprocess = e => {
    const L = e.outputBuffer.getChannelData(0), R = e.outputBuffer.getChannelData(1); s.process(L, R, tape ? (l, r) => heard({ t: 'tape', l: l.slice(), r: r.slice() }) : null);
    if (s.fired) { heard({ t: 'sounded', frame: s.fired }); s.fired = 0; }
    heard({ t: 'pulse', playing: s.playing, arp: s.arpRun, beat: s.beat, step: s.playing ? (s.nextStep - 1 + s.pattern.steps) % s.pattern.steps : -1, live: s.live, squeeze: s.limiter.lowest, loop: s.loop.state === 'empty' ? 0 : s.loopPos(), counting: !!s.countIn }); s.limiter.lowest = 1;
  };
  n.put = m => { if (m.t === 'take') tape = m.on; if (m.t === 'close') { n.onaudioprocess = null; return; } s.handle(m); }; return n;
}

/** Render messages without a loudspeaker, in the real audio thread: all messages are given before the
 *  first sample; use {t:'replay', events} for notes in time. */
export async function renderOffline(messages, secs, rate = 48000, voices = 24, { exact = false } = {}) {
  const n = Math.ceil(secs * rate / 128) * 128, oc = new OfflineAudioContext(2, n, rate); await oc.audioWorklet.addModule(new URL('./worklet.js', import.meta.url));
  const node = new AudioWorkletNode(oc, 'empyrean-synth', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { voices, messages, tape: exact ? n : 0 } }); node.connect(oc.destination);
  // Some browsers alter what a page reads back from an AudioBuffer by a few parts in ten thousand, against
  // fingerprinting.  With `exact` the samples are posted by the audio thread itself and are what the core made.
  let at = 0, done; const L = exact && new Float32Array(n), R = exact && new Float32Array(n), all = new Promise(r => { done = r; });
  if (exact) node.port.onmessage = e => { const m = e.data; if (m.t !== 'tape') return; L.set(m.l, at); R.set(m.r, at); at += m.l.length; if (at >= n) done(); };
  const t0 = performance.now(), b = await oc.startRendering(), ms = performance.now() - t0; if (exact) await all;
  return exact ? { L, R, ms, rate } : { L: b.getChannelData(0), R: b.getChannelData(1), ms, rate };
}
