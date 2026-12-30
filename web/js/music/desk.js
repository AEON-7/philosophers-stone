// THE SOUND DESK of whoever sits at the console: one quick audio context for everything that is played.  (The world's own, core/audio.js, is opened for smooth beds; a key would wait for it.)
//
//   strings of the hall ─┐                                  ┌─> tape (blocks of samples, before the volume)
//   synthesizer ─────────┼─> sum ─> limiter (tape-worklet) ─┤
//   a song that plays ───┘                                  └─> the world's switch and volume ─> loudspeaker
//   metronome ──────────────────────────────────────────────────^   (never on the tape)
//
//   const d = createDesk({ audio: ctx.audio });   await d.open()  from a gesture -> true | false (d.why says why)
//   d.context  d.sum  d.click  d.update()  each frame: follows the world's sound switch and volume     d.rest()  d.close()
//   d.tape(true, frame)  d.tape(false)    d.on('tape' | 'end' | 'level' | 'ear', fn) -> off()          d.tick(when, high)
//   d.heardAt(frame)     performance.now() at which that sample leaves the loudspeaker, as the browser reports it
export const RATE = 48000;
export function createDesk({ audio = null, Context = globalThis.AudioContext || globalThis.webkitAudioContext } = {}) {
  const ears = new Map(), tell = (t, m) => { for (const f of [...(ears.get(t) || [])]) { try { f(m); } catch (e) { console.error('desk:', e); } } };
  let ac = null, sum = null, node = null, vol = null, click = null, opening = null, why = '', was = -1, restT = 0;
  const want = () => (audio ? (audio.enabled ? Math.min(1, Math.max(0, audio.volume)) : 0) : 0.6);
  async function make() {
    if (!Context) throw new Error('this browser has no Web Audio');
    if (globalThis.isSecureContext === false) throw new Error('slow sound on this address, and nothing can be recorded here: open the Temple by its https address');
    const c = new Context({ latencyHint: 'interactive', sampleRate: RATE }), up = c.resume().catch(() => {});
    try {
      if (!c.audioWorklet) throw new Error('this browser is too old for the console'); await c.audioWorklet.addModule(new URL('./tape-worklet.js', import.meta.url));
      await Promise.race([up, new Promise(r => setTimeout(r, 1500))]); if (c.state !== 'running') throw new Error('the browser waits for a click before it lets sound start');
    } catch (e) { c.close().catch(() => {}); throw e; }
    ac = c; sum = ac.createGain(); node = new AudioWorkletNode(ac, 'empyrean-tape', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' }); vol = ac.createGain(); vol.gain.value = was = want(); click = ac.createGain(); click.gain.value = 1;
    sum.connect(node); node.connect(vol); click.connect(vol); vol.connect(ac.destination); node.port.onmessage = e => tell(e.data.t, e.data);
  }
  const api = {
    get context() { return ac; }, get sum() { return sum; }, get click() { return click; }, get why() { return why; }, get running() { return !!ac && ac.state === 'running'; }, get frame() { return ac ? Math.round(ac.currentTime * RATE) : 0; },
    on(t, f) { if (!ears.has(t)) ears.set(t, new Set()); ears.get(t).add(f); return () => ears.get(t).delete(f); },
    open() { clearTimeout(restT); if (ac) return ac.state === 'running' ? Promise.resolve(true) : ac.resume().then(() => true, () => false); return opening ||= make().then(() => { why = ''; return true; }, e => { why = String(e?.message || e).slice(0, 200); return false; }).finally(() => { opening = null; }); },
    update() { if (!ac) return; const v = want(); if (Math.abs(v - was) > 0.002) { was = v; vol.gain.setTargetAtTime(v, ac.currentTime, 0.03); } },
    get muted() { return want() <= 0; },
    tape(on, from) { node?.port.postMessage({ t: 'tape', on, from }); }, ear() { node?.port.postMessage({ t: 'ear' }); },
    tick(when, high = false) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = high ? 1760 : 1175; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.09, when + 0.001); g.gain.exponentialRampToValueAtTime(1e-4, when + 0.07); o.connect(g); g.connect(click); o.start(when); o.stop(when + 0.08); },
    /** Seconds from the page to the loudspeaker, as the browser reports them, with the limiter's 2 ms. */
    get lag() { return ac ? (ac.baseLatency || 0) + (ac.outputLatency || 0) + 0.002 : 0; },
    heardAt(frame) { const s = ac.getOutputTimestamp?.(), t = frame / RATE; return s && s.performanceTime > 0 ? s.performanceTime + (t - s.contextTime) * 1000 : performance.now() + (t - ac.currentTime) * 1000 + (ac.outputLatency || 0) * 1000; },
    /** Nobody plays: when the last note has died away the thread sleeps, and costs nothing. */
    rest(after = 12) { clearTimeout(restT); restT = setTimeout(() => { ac?.suspend().catch(() => {}); }, after * 1000); },
    close() { clearTimeout(restT); const c = ac; ac = null; if (c) { try { node.port.postMessage({ t: 'close' }); } catch (e) { /* gone */ } c.close().catch(() => {}); } sum = node = vol = click = null; ears.clear(); },
  };
  return api;
}
