// THE CONSOLE IS PLAYED (docs/MUSIC-HALL.md): behind the switch `keys`, for the signed-in owner; hall.js fetches this file for nobody else.  He sits down, the keys of his board are the keys of the console, the
// world falls silent at the first note, Escape stands him up.  The sound is the business of web/js/music/ (desk, strings, synthesizer), what one sees of the bar.js; here they meet the hall: keys, strings, eye.
//
//   const P = createPlay(ctx, { inst, con, pose });   P.sit()  P.stand()  P.update(dt)  P.dispose()      pose: where he stands when he gets up
//   lamp(0..1): dim the light from the crown while somebody plays.
//   P.on('note', fn)   fn({ on, n, v, part, row, frame }): every note that begins or ends, for whoever films or lights by it
import { THREE } from '../common.js';
import { createDesk, RATE } from '../../../music/desk.js';
import { stringsOn } from '../../../music/strings.js';
import { createInstrument as createSynth } from '../../../music/instrument.js';
import { rowOf } from '../../../music/keyboard.js';
import { createLetters } from '../../../music/letters.js';
import { createTaker } from '../../../music/take.js';
import { createBar } from '../../../music/bar.js';
import { STRINGS, FIRST, REST, soundOf, about, loud } from '../../../music/hall-sounds.js';
import { PATTERNS, patternOf } from '../../../music/patches.js';
import { createPianist } from './pianist.js';

export const EYES = { eyes: { pos: [-0.10, 2.20, 0.16], look: [0.79, 1.16, -1.18], fov: 54 }, shoulder: { pos: [0.34, 2.45, 0.93], look: [0.52, 1.27, -0.76], fov: 46 }, hands: { pos: [0.90, 1.85, 0.54], look: [0.69, 1.27, -0.57], fov: 40 }, hall: { pos: [1.7, 2.7, 8.6], look: [-0.15, 2.5, 0], fov: 50 }, beside: { pos: [1.95, 1.95, -2.15], look: [0.12, 1.42, -0.88], fov: 46 } };      // (beside: from across the keys, while somebody else sits there)
const LOWEST = 21, KEEP = 'stone-console', ARPS = [null, 'up', 'down', 'updown', 'random', 'chord'], WORDS = { up: 'up', down: 'down', updown: 'up, down', random: 'random', chord: 'chord' };

export function createPlay(ctx, { inst, con, pose, lamp = () => {} }) {
  const { nav, engine } = ctx, man = con.userData.manuals, canvas = engine.renderer.domElement, ears = new Map(), tell = (t, m) => { for (const f of [...(ears.get(t) || [])]) { try { f(m); } catch (e) { console.error('console:', e); } } };
  const was = (() => { try { return JSON.parse(localStorage.getItem(KEEP)) || {}; } catch (e) { return {}; } })();
  let sitting = false, view = 'eyes', name = FIRST.includes(was.sound) || soundOf(was.sound) ? was.sound : STRINGS, floor = null, strings = null, gone = false, nextRow = null, click = false, drums = null, rested = null, arp = null, pulse = null, lag = [], held = new Map(), card = null, busy = null, lit = 0;
  const desk = createDesk({ audio: ctx.audio }), rows = new Map(), remember = () => { try { localStorage.setItem(KEEP, JSON.stringify({ sound: name, bpm: it.settings.bpm })); } catch (e) { /* private */ } };
  const plucked = () => name === STRINGS;
  const player = createPianist(engine, con, man);
  function seat(on) {
    if (engine.player) engine.player.seated = on;
    if (!on) player.stop();
  }

  // ---- every note goes through here: to the strings by our own hand, or on to the synthesizer, which says when it began
  function through(m) {
    if (m.t !== 'on' && m.t !== 'off') return false; if ((m.part || 'keys') !== 'keys') return false; const row = m.t === 'on' ? nextRow || (m.n < 60 ? 'lower' : 'upper') : rows.get(m.n) || 'upper'; if (m.t === 'on') { rows.set(m.n, row); if (!floor) floor = ctx.audio?.floor?.take('console', 3) || null; } if (!plucked()) return false;
    if (!desk.running || !strings) { desk.open().then(ok => { if (ok && !gone && sitting && !busy && ready() && m.t === 'on') through(m); }); return true; }
    if (m.t === 'on') { const at = strings.play(m.n, m.v); note({ on: 1, n: m.n, v: m.v, part: 'keys', row, frame: Math.round(at * RATE) }); } else note({ on: 0, n: m.n, v: 0, part: 'keys', row, frame: desk.frame }); return true;
  }
  function note(e) {
    const k = e.n - LOWEST; taker.note(e.frame, e.on, e.n, e.v, e.part, e.row);
    if (e.part !== 'drums' && k >= 0 && k < 88) { const row = e.row === 'ring' ? null : e.row; if (e.on) { inst.show(k, e.v); if (row) man.press(row, k, true, e.v); } else { inst.release(k); if (row) man.press(row, k, false); } if (e.part === 'keys') bar.lit(e.n, !!e.on, row); }
    tell('note', e);
  }
  // The console remembers its own sound and tempo. Never overwrite the studio's patches or sequencer.
  const it = createSynth({ audio: ctx.audio, tier: engine.tier, desk, through, store: null, range: [LOWEST, 108], onAction(a, ev) {
    if (a === 'note') { nextRow = rowOf(ev.code); letters.learn(ev); heard(ev); if (!plucked()) it.wake(); queueMicrotask(() => { nextRow = null; }); return true; }
    if (a === 'next' || a === 'before') { step(a === 'next' ? 1 : -1); return true; } if (a === 'record') { record(); return true; } if (a === 'leave') { stand(); return true; } if (a === 'panic') { hush(); return true; } return false;
  } });
  if (Number.isFinite(was.bpm)) it.setTempo(was.bpm); it.setPatch('keys', patchOf(name) || it.patch('keys'));
  it.engine.on('fired', m => note({ on: m.on, n: m.n, v: m.v, part: m.part, row: m.part === 'keys' ? rows.get(m.n) || (m.n < 60 ? 'lower' : 'upper') : m.part === 'loop' ? 'upper' : 'lower', frame: m.frame }));
  it.engine.on('pulse', m => { pulse = { ...m, frame: desk.frame, bpm: it.settings.bpm }; });
  const letters = createLetters({ onChange: () => bar?.letter() });
  const taker = createTaker({ desk, sounds: () => [name], bpm: () => it.settings.bpm, beat: () => (drums && pulse && pulse.playing ? pulse : null), onChange: () => bar.draw() });
  function patchOf(n) { const p = soundOf(n); return p ? { ...p, level: Math.min(2, p.level * loud(n)) } : null; }
  function ready() { if (!strings && desk.context) strings = stringsOn(desk.context, desk.sum); return !!strings; }

  // ---- the bar
  const lists = [{ title: 'Beside the strings', names: FIRST.map(n => ({ name: n, about: about(n) })) }, { title: 'More of them', names: REST.map(n => ({ name: n, about: about(n) })) }];
  const state = () => ({ sound: name, octave: it.performer.octave, velocity: it.performer.velocity, bpm: it.settings.bpm, click, drums, arp: arp && WORDS[arp], rec: taker.state, seconds: taker.seconds, beats: taker.beats, view, strings: plucked(), midi: it.midi.state, base: 48 + 12 * it.performer.octave, sounds: lists });
  const bar = createBar({ letters, state, act: {
    studio: openStudio,
    stand: () => stand(), sound: step, pick: choose, octave: d => it.performer.setOctave(it.performer.octave + d), louder: d => it.performer.setVelocity(it.performer.velocity + d * 0.1), tempo: d => { it.setTempo(it.settings.bpm + d * 4); remember(); }, record, view: look,
    click() { click = !click; it.setClick(click && !!drums); bar.draw(); if (click && !drums) bar.say('The click runs while you record.'); },
    drums() { rested = null; const i = PATTERNS.findIndex(p => p.name === drums) + 1; setDrums(i < PATTERNS.length ? PATTERNS[i] : null); },
    arp() { arp = ARPS[(ARPS.indexOf(arp) + 1) % ARPS.length]; it.setArp(arp ? { on: true, mode: arp, rate: '1/8' } : { on: false }); bar.draw(); },
    midi() { it.midi.enable().then(() => { bar.draw(); bar.say(it.midi.state === 'on' ? (it.midi.devices.length ? 'MIDI: ' + it.midi.devices.map(d => d.name || d).join(', ') : 'MIDI is open. Plug a keyboard in and play.') : it.midi.why || 'No MIDI here.'); }); }, takes: () => openCard(null),
    press(id, n, v) { nextRow = 'upper'; if (n < 60 + 12 * it.performer.octave) nextRow = 'lower'; it.performer.press('touch', id, n, v); nextRow = null; }, lift: id => it.performer.release('touch', id),
  } });
  it.on('change', () => bar.draw()); it.on('focus', on => { if (!on && sitting && !busy && !card?.open) setTimeout(back, 0); });
  /** The keys fall silent when the focus is elsewhere: if nothing else took it, it comes back. */
  function back() { const a = document.activeElement; if (sitting && !busy && !card?.open && (!a || a === document.body || a === canvas) && document.hasFocus()) it.keyboard.focus(); }

  async function openStudio() {
    if (!sitting || busy || card?.open) return;
    if (taker.state !== 'idle') { bar.say('Finish recording before opening Synth.'); return; }
    const midi = it.midi.state === 'on';
    hush();
    if (midi) it.midi.dispose();
    P.hold('studio');
    try {
      const { studio } = await import('../../../stone/studio.js');
      if (!gone) await studio(ctx, P);
    } catch (e) {
      if (!gone) bar.say('The synthesizer could not open: ' + e.message);
    } finally {
      if (!gone) {
        if (midi) it.midi.enable();
        P.hold(null);
        P.refocus();
      }
    }
  }

  function step(d) { const all = [...FIRST, ...REST], i = Math.max(0, all.indexOf(name)); choose(all[(i + d + (i < FIRST.length ? FIRST.length : all.length)) % (i < FIRST.length ? FIRST.length : all.length)]); }
  function choose(n) {
    if (n === name) return; it.performer.allOff(); held.clear(); name = n; const p = patchOf(n); if (p) { it.setPatch('keys', p); it.wake(); } else { ready(); if (arp) { arp = null; it.setArp({ on: false }); } } if (taker.state === 'on') taker.note(desk.frame, 0, -1, 0); remember(); bar.draw(); bar.say(about(n));
  }
  function setDrums(p) { drums = p ? p.name : null; if (p) { it.setTempo(p.bpm, p.swing); it.setPattern({ steps: p.steps, tracks: patternOf(p).tracks.filter(t => t.part === 'drums') }); it.wake(); it.play(true); it.setClick(click); if (!floor) floor = ctx.audio?.floor?.take('console', 3) || null; } else { it.play(false); it.setClick(false); } bar.draw(); }
  /** Silence at once: the drums too, and the bar says so. */
  function hush() { if (drums) setDrums(null); it.panic(); strings?.close(); strings = null; ready(); inst.letAll(); man.letAll(); bar.dark(); }

  // ---- the eye
  function look(v) { view = EYES[v] ? v : 'eyes'; nav.enable(true); nav.focus({ ...EYES[view], hold: true }, null, 1.2); nav.enable(false); bar.draw(); }

  // ---- by mouse or finger: a key of the console, or one of the great ring
  const ray = new THREE.Raycaster(), pt = new THREE.Vector2();
  const under = ev => { const r = canvas.getBoundingClientRect(); pt.set((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2); ray.setFromCamera(pt, engine.camera); const { origin: o, direction: d } = ray.ray, a = man.aim(o, d), b = inst.aim(o, d); return a && (!b || a.far < b[1]) ? a : b ? { row: 'ring', k: b[0], level: 0.85 } : null; };
  const hit = (ev, u) => { if (u) { nextRow = u.row; it.performer.press('mouse', ev.pointerId, LOWEST + u.k, u.level); nextRow = null; held.set(ev.pointerId, u.k); } };
  const down = ev => { if (!sitting || busy || ev.button > 0) return; heard(ev); hit(ev, under(ev)); }, slide = ev => { if (!held.has(ev.pointerId)) return; const u = under(ev); if (u && u.k !== held.get(ev.pointerId)) hit(ev, u); }, up = ev => { if (held.delete(ev.pointerId)) it.performer.release('mouse', ev.pointerId); }, stay = ev => { if (sitting) { ev.preventDefault(); if (!card?.open) it.keyboard.focus(); } };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', slide); for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, up); canvas.addEventListener('mousedown', stay);

  // ---- how long a key waits for the page (the sound has its own thread, the key press does not)
  function heard(ev) { const d = performance.now() - ev.timeStamp; if (d >= 0 && d < 2000) { lag.push(d); if (lag.length > 200) lag.shift(); } }

  // ---- sitting down and standing up
  async function sit() {
    if (sitting || gone) return; sitting = true; ctx.hud?.inspector?.hide?.(); document.body.append(it.keyboard.el); look('eyes'); bar.show(true); it.keyboard.focus();
    seat(true);
    const ok = await desk.open(); if (gone || !sitting) return; if (!ok) { bar.say(desk.why, 20); return; } ready(); if (!plucked()) it.wake();
    bar.say(desk.muted ? 'You hear nothing: the sound of the world is off. A recording has it all the same.' : globalThis.matchMedia?.('(pointer: coarse)').matches ? 'Play with your fingers, on the picture of the keys or on the console itself.' : 'Play: the two rows of letters are the keys. Escape stands up.', 9); if (desk.lag > 0.09) bar.say(`Your loudspeaker is ${Math.round(desk.lag * 1000)} thousandths of a second behind your hands. Bluetooth does that; a cable is quicker.`, 12);
  }
  function stand() {
    if (!sitting) return; sitting = false; rested = null; if (taker.state !== 'idle') taker.cancel(); setDrums(null); if (arp) { arp = null; it.setArp({ on: false }); } it.performer.allOff(); held.clear(); inst.letAll(); man.letAll(); bar.show(false); card?.close(); it.keyboard.blur(); it.keyboard.el.remove(); desk.rest(); floor?.free({ wait: 2, over: 4 }); floor = null;
    seat(false);
    nav.enable(true); nav.focus(pose, null, 1.1); tell('stood');
  }

  // ---- recording
  function record() {
    if (!sitting || busy) return; if (taker.state === 'idle') {
      if (ctx.chat?.speaking || ctx.circle?.isOpen) { bar.say('Not while somebody speaks. End the talk first.'); return; } if (!desk.running) { bar.say(desk.why || 'The sound is not awake yet. Strike a key first.'); return; }
      if (!floor) floor = ctx.audio?.floor?.take('console', 3) || null; taker.start({ click }); bar.say(drums ? 'It begins with the next bar.' : 'Four clicks, then it runs.', 4);
    } else if (taker.state === 'count') { taker.cancel(); bar.say('Not begun.'); } else if (taker.state === 'on') { bar.say('The last notes ring out.', 7); taker.stop().then(t => { if (t && !gone) openCard(t); else if (!t) bar.say('Nothing was recorded.'); }); }
    bar.draw();
  }
  async function openCard(t) { const { createCard } = await import('../../../music/card.js'); if (gone) return; card ||= createCard(ctx, P); it.performer.allOff(); if (drums) { rested = drums; setDrums(null); } card.show(t); }      // no drums under what is played again
  /** Once more, from the card: with the drums there were. */
  function recordAgain() { const p = PATTERNS.find(x => x.name === rested); rested = null; if (!p || !sitting) { record(); return; } setDrums(p); let n = 0; const go = () => { if (gone || !sitting || drums !== p.name) return; if (pulse?.playing || ++n > 20) record(); else setTimeout(go, 50); }; pulse = null; setTimeout(go, 50); }

  const P = {
    player,
    desk, it, taker, bar, inst, man, con, get sitting() { return sitting; }, get sound() { return name; }, get view() { return view; }, get lag() { const s = [...lag].sort((a, b) => a - b); return s.length ? { middle: s[s.length >> 1], worst: s[s.length - 1], n: s.length } : null; }, clearLag() { lag = []; },
    on(t, f) { if (!ears.has(t)) ears.set(t, new Set()); ears.get(t).add(f); return () => ears.get(t).delete(f); },
    sit, stand, choose, setDrums, look, record, recordAgain, strings: () => { ready(); return strings; }, take: () => openCard(null), /** A golden disc on the console again. */ async again(id) { if (!sitting) await sit(); try { await openCard(await ctx.songs.discs.takeOf(id)); } catch (e) { bar.say(e.message); } }, show: t => openCard(t), get card() { return card; },
    /** Somebody else has the hall for a while (a film is watched or made): the keys sleep, the bar goes. */
    hold(who) { busy = who || null; if (busy) { it.performer.allOff(); inst.letAll(); man.letAll(); bar.el.style.display = 'none'; it.keyboard.blur(); if (!floor) floor = ctx.audio?.floor?.take('console', 3) || null; } else { bar.el.style.display = ''; if (sitting) { look(view); back(); } else { floor?.free({ wait: 1, over: 3 }); floor = null; } } }, get busy() { return busy; },
    /** (tests: which manual the next note is played on) */ _row(r) { nextRow = r; }, refocus() { setTimeout(back, 0); },
    update(dt) {
      desk.update();
      // During a film the stage advances both keys and hands on the audio clock.
      if (!player.playback) {
        man.update(dt);
        if (sitting && !busy) player.live(dt, view);
      }
      const to = sitting ? 1 : 0;
      if (lit !== to) { lit += Math.max(-dt / 1.6, Math.min(dt / 1.6, to - lit)); lamp(lit * lit * (3 - 2 * lit)); }
      if (!sitting) return;
      inst.awake(); taker.update();
      if (bar.shown) { const s = taker.state; bar.update({ rec: s, seconds: taker.seconds, beats: taker.beats }, it.performer.pedalDown); }
      if (nav.mode === 'pilgrim' && !nav.focused && !busy) stand();
    },
    dispose() { gone = true; if (sitting) seat(false); player.dispose(); if (ctx.songs?.console === P) ctx.songs.console = null; if (sitting) { sitting = false; taker.cancel(); bar.show(false); it.keyboard.el.remove(); } card?.dispose(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', slide); for (const t of ['pointerup', 'pointercancel']) window.removeEventListener(t, up); canvas.removeEventListener('mousedown', stay); floor?.free({ over: 3 }); floor = null; bar.dispose(); it.dispose(); strings?.close(); desk.close(); tell('gone'); ears.clear(); },
  };
  if (ctx.songs) ctx.songs.console = P; else setTimeout(() => { if (ctx.songs && !gone) ctx.songs.console = P; }, 4000);
  return P;
}
