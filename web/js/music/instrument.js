// The whole instrument without a face: engine, players, clock, looper, takes, and the settings that outlive a visit.
//
//   const it = createInstrument({ audio: ctx.audio, tier: ctx.tier })
//   it.wake()                        from a gesture             it.leave()     lets everything go and closes the sound
//   it.setPatch('keys', patch)       it.setParam('keys', 'filter.cutoff', 900)      it.patch('keys')
//   it.performer / it.keyboard / it.midi / it.recorder / it.engine
//   it.setTempo(bpm, swing)  it.setArp({…})  it.setPattern(p)  it.play(on)  it.loop('record', {bars})  it.panic()
//   createInstrument({ desk, through, range, onAction })   at the console of the Music Hall: it plays into the desk; through(message) -> true keeps a note from the synthesizer (the strings of the hall sound it)
//   it.on('change' | 'patch' | 'pulse' | 'fired' | 'loop' | 'state' | …, fn) -> off()
// It can be played by code as well (an agent, a test): it.performer.press('agent', 'a', 60, 0.8).
import { createEngine } from './engine.js';
import { createPerformer } from './performer.js';
import { createKeyboard } from './keyboard.js';
import { createMidi } from './midi.js';
import { createRecorder } from './recorder.js';
import { cleanPatch, slimPatch, setPath, getPath, cleanValue, PARAMS, fromKnob, decodePatch } from './patch.js';
import { FACTORY, byName, START, PATTERNS, patternOf } from './patches.js';
import { cleanPattern, ARP_MODES, ARP_RATES } from './synth.js';

const SAVE = 'stone-instrument', MINE = 'stone-patches';
/** What each quality tier may spend. Every tier has 16 voices or more. */
export const TIERS = { high: { voices: 24, unison: 7 }, med: { voices: 20, unison: 5 }, low: { voices: 16, unison: 3 }, still: { voices: 16, unison: 3 } };

export function createInstrument({ audio = null, tier = 'high', store = globalThis.localStorage, request, plain = false, doc = globalThis.document, desk = null, through = null, range = [0, 127], onAction = null } = {}) {
  const subs = new Map(), tell = (t, m) => { for (const f of [...(subs.get(t) || [])]) f(m); };
  const name = typeof tier === 'string' ? tier : tier?.name, quality = TIERS[name] || TIERS.high;
  const load = k => { try { return JSON.parse(store?.getItem(k) || 'null'); } catch (e) { return null; } }, keep = (k, v) => { try { store?.setItem(k, JSON.stringify(v)); } catch (e) { /* a private window */ } };
  const was = load(SAVE) || {}, patches = {};
  for (const part of ['keys', 'seq', 'drums']) patches[part] = was.patches?.[part] ? cleanPatch(was.patches[part]).patch : byName(START[part]);
  if (patches.drums.kind !== 'drums') patches.drums = byName(START.drums);
  const fin = (v, a, b, d) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
  const s = { bpm: fin(was.bpm, 30, 260, PATTERNS[0].bpm), swing: fin(was.swing, 0, 0.7, 0), arp: { on: false, mode: ARP_MODES.includes(was.arp?.mode) ? was.arp.mode : 'up', rate: ARP_RATES[was.arp?.rate] ? was.arp.rate : '1/16', octaves: Math.round(fin(was.arp?.octaves, 1, 4, 1)), gate: fin(was.arp?.gate, 0.05, 1, 0.6) }, pattern: cleanPattern(was.pattern || patternOf(PATTERNS[0])), click: false, playing: false, loop: { state: 'empty', bars: 2, layers: 0, notes: 0 }, mix: { keys: 1, loop: 1, seq: 0.8, drums: 0.9 } };
  for (const p of Object.keys(s.mix)) s.mix[p] = fin(was.mix?.[p], 0, 1.5, s.mix[p]);
  let mine = (Array.isArray(load(MINE)) ? load(MINE) : []).slice(0, 200).map(p => cleanPatch(p).patch), saving = 0, busy = false, quietAt = 0, gone = false;
  const save = () => { clearTimeout(saving); saving = setTimeout(() => keep(SAVE, { patches: Object.fromEntries(Object.entries(patches).map(([k, v]) => [k, slimPatch(v)])), bpm: s.bpm, swing: s.swing, arp: s.arp, pattern: s.pattern, mix: s.mix }), 400); };

  const config = () => [{ t: 'quality', ...quality }, { t: 'tempo', bpm: s.bpm, swing: s.swing }, ...Object.entries(patches).map(([part, patch]) => ({ t: 'patch', part, patch })), ...Object.entries(s.mix).map(([part, gain]) => ({ t: 'mix', part, gain })), { t: 'pattern', pattern: s.pattern }, { t: 'arp', ...s.arp }, { t: 'click', on: s.click }];
  const engine = createEngine({ audio, voices: quality.voices, config, plain, desk }), send = m => { if (!through || !through(m)) engine.send(m); };
  const performer = createPerformer({ send, onChange: () => { nudge(); tell('change'); } });
  const keyboard = doc ? createKeyboard({ performer, doc, low: range[0], high: range[1], onAction: (a, ev) => { if (onAction?.(a, ev)) return; if (a === 'panic') it.panic(); else if (a === 'note') it.wake(); else if (a === 'leave') tell('escape'); }, onFocus: on => { if (on && !onAction) it.wake(); tell('focus', on); } }) : null;
  const midi = createMidi({ performer, send, store, onChange: () => tell('midi'), onControl: (path, x) => { const r = PARAMS[path]; if (r && !r.options) it.setParam('keys', path, fromKnob(r, x)); }, ...(request !== undefined ? { request } : {}) });
  const recorder = createRecorder({ engine, title: () => patches.keys.name, sounds: () => ({ keys: patches.keys.name, melody: patches.seq.name, drums: patches.drums.name }) });

  // while it sounds, the hall's own bed gives way (where the site's audio can do that)
  function nudge() { if (engine.state !== 'awake') return; if (performer.notes.length || s.playing) quietAt = performance.now(); const want = engine.state === 'awake' && performance.now() - quietAt < 3000; if (want !== busy) { busy = want; audio?.giveWay?.('instrument', busy); } }
  engine.on('pulse', m => { if (s.playing !== m.playing) { s.playing = m.playing; tell('change'); } nudge(); tell('pulse', m); });
  engine.on('loop', m => { s.loop = { ...s.loop, state: m.state, layers: m.layers, notes: m.notes }; if (m.bars) s.loop.bars = m.bars; tell('loop', s.loop); tell('change'); });
  engine.on('interrupted', () => performer.allOff());
  engine.on('state', m => { if (m.state !== 'awake') { s.playing = false; s.loop = { ...s.loop, state: 'empty', layers: 0, notes: 0 }; if (recorder.abandon()) tell('lost'); performer.allOff(); if (busy) { busy = false; audio?.giveWay?.('instrument', false); } } tell('state', m); tell('change'); });
  for (const t of ['fired', 'site', 'sounded', 'replayed']) engine.on(t, m => tell(t, m));

  // ---- letting go, whatever happens to the page
  const win = globalThis.window, away = () => performer.allOff(), hidden = () => { if (doc.hidden) { performer.allOff(); it.play(false); } }, left = () => { performer.allOff(true); };
  win?.addEventListener('blur', away); win?.addEventListener('pagehide', left); doc?.addEventListener('visibilitychange', hidden); doc?.addEventListener('freeze', left);

  const it = {
    engine, performer, keyboard, midi, recorder, quality, tier: name, get settings() { return s; }, get mine() { return mine; }, factory: FACTORY,
    on(t, f) { if (!subs.has(t)) subs.set(t, new Set()); subs.get(t).add(f); return () => subs.get(t)?.delete(f); },
    wake: () => engine.wake(),
    /** Stop playing and close the sound; everything set is kept. */
    leave() { performer.allOff(true); keyboard?.blur(); engine.sleep(); },
    patch: part => patches[part],
    setPatch(part, raw) { if (!patches[part]) return []; const { patch, problems } = cleanPatch(raw); if ((part === 'drums') !== (patch.kind === 'drums') && part !== 'keys') return ['that sound does not fit there']; patches[part] = patch; engine.send({ t: 'patch', part, patch }); save(); tell('patch', part); tell('change'); return problems; },
    setParam(part, path, v) { const r = PARAMS[path]; if (!r || !patches[part]) return; v = cleanValue(r, v); if (getPath(patches[part], path) === v) return; patches[part] = structuredClone(patches[part]); setPath(patches[part], path, v); engine.send({ t: 'set', part, path, v }); save(); tell('param', { part, path, v }); },
    setMods(part, mods) { it.setPatch(part, { ...patches[part], mods }); },
    savePatch(title) { const p = cleanPatch({ ...patches.keys, name: title }).patch; mine = [p, ...mine.filter(q => q.name !== p.name)].slice(0, 200); keep(MINE, mine.map(slimPatch)); patches.keys = p; save(); tell('patch', 'keys'); return p; },
    removePatch(title) { mine = mine.filter(p => p.name !== title); keep(MINE, mine.map(slimPatch)); tell('patch', 'keys'); },
    openText(text) { const m = /[#&]patch=([\w-]+)/.exec(text), d = decodePatch(m ? m[1] : text); if (!d) return null; it.setPatch(d.patch.kind === 'drums' ? 'drums' : 'keys', d.patch); return d; },
    setTempo(bpm, swing = s.swing) { s.bpm = fin(Math.round(bpm * 10) / 10, 30, 260, s.bpm); s.swing = fin(swing, 0, 0.7, 0); engine.send({ t: 'tempo', bpm: s.bpm, swing: s.swing }); save(); tell('change'); },
    setArp(o) { Object.assign(s.arp, o); engine.send({ t: 'arp', ...s.arp }); save(); tell('change'); },
    setPattern(p) { s.pattern = cleanPattern(p); engine.send({ t: 'pattern', pattern: s.pattern }); save(); tell('pattern'); },
    setMix(part, gain) { s.mix[part] = fin(gain, 0, 1.5, 1); engine.send({ t: 'mix', part, gain: s.mix[part] }); save(); tell('change'); },
    setClick(on) { s.click = !!on; engine.send({ t: 'click', on: s.click }); tell('change'); },
    play(on) { if (on) it.wake(); engine.send({ t: 'play', on: !!on }); },
    loop(what, o = {}) { if (what === 'record') it.wake(); engine.send({ t: 'loop', do: what, bars: s.loop.bars, ...o }); },
    setLoopBars(n) { if (s.loop.state === 'empty' && [1, 2, 4, 8].includes(n)) { s.loop.bars = n; tell('change'); } },
    /** Play a take's notes again with the sounds that are set now. */
    replay(notes) { it.wake(); engine.send({ t: 'replay', events: notes.flatMap(n => [[n.at, n.part, 1, n.note, n.vel], [n.at + n.dur, n.part, 0, n.note, 0]]) }); },
    panic() { performer.allOff(true); },
    dispose() { if (gone) return; gone = true; performer.allOff(true); win?.removeEventListener('blur', away); win?.removeEventListener('pagehide', left); doc?.removeEventListener('visibilitychange', hidden); doc?.removeEventListener('freeze', left); if (busy) audio?.giveWay?.('instrument', false); midi.dispose(); keyboard?.dispose(); engine.dispose(); subs.clear(); },
  };
  return it;
}
