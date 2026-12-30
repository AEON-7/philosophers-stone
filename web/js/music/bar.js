// WHAT ONE SEES WHILE ONE PLAYS: a low bar of lapis with a line of gold, and over it the picture of the keys with the letters of his own board, which is also a strip for fingers.  It knows nothing of sound:
// play.js (places/musichall) says what there is and is told what was pressed.  Nothing here takes the focus from the piano (mousedown), but for the card's own fields.
import { h, glyph } from '../ui/hud.js';
import { KEYS } from './keyboard.js';
const LOW = Object.keys(KEYS).filter(c => /^(Key[ZSXDCVGBHNJML]|Comma|Period|Semicolon|Slash)$/.test(c)), HIGH = Object.keys(KEYS).filter(c => !LOW.includes(c)), black = n => [1, 3, 6, 8, 10].includes(n % 12);
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** act: { stand, sound(±1), pick(name), octave(±1), louder(±1), tempo(±1), click, arp, drums, record, view(id), midi, takes, press(pointer, note, v), lift(pointer) }.  state(): what is so now (play.js). */
export function createBar({ act, state, letters, root = document.getElementById('hud') }) {
  if (!document.querySelector('link[href="js/music/bar.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: 'js/music/bar.css' }));
  const b = (cls, text, label, fn, more = {}) => h('button', { type: 'button', class: 'mb-b ' + cls, 'aria-label': label, title: label, tabindex: '-1', onclick: fn, ...more }, text);
  const group = (name, ...kids) => h('div', { class: 'mb-g', role: 'group', 'aria-label': name }, h('span', { class: 'mb-n', text: name }), h('div', { class: 'mb-r' }, kids));
  const sound = b('mb-sound', '', 'All the sounds', () => { list.hidden = !list.hidden; draw(); }), oct = h('b', { class: 'mb-v' }), tempo = h('b', { class: 'mb-v' }), loud = h('i'), rec = b('mb-rec', h('span', { class: 'mb-stone' }), 'Record', () => act.record()), recT = h('span', { class: 'mb-time' }), arp = b('mb-t', 'off', 'The arpeggiator plays the notes you hold one after the other', () => act.arp()), drums = b('mb-t', 'off', 'Drums that keep the time', () => act.drums()), click = b('mb-t', 'off', 'A click on every beat: you hear it, a recording never does', () => act.click()), pedal = h('i', { class: 'mb-lamp', title: 'The pedal (Space)' });
  const views = [['eyes', 'My eyes'], ['shoulder', 'Shoulder'], ['hands', 'Keys'], ['hall', 'The hall']].map(([id, t]) => { const x = b('mb-view', t, 'Look from: ' + t, () => act.view(id)); x.dataset.view = id; return x; });
  const bar = h('div', { class: 'mb-bar ui-live', role: 'toolbar', 'aria-label': 'The console' },
    group('Studio', b('mb-t', 'Synth', 'Open the synthesizer, sequencer and looper', () => act.studio())),
    h('div', { class: 'mb-g mb-who', role: 'group', 'aria-label': 'Sound' }, h('span', { class: 'mb-n', text: 'Sound' }), h('div', { class: 'mb-r' }, b('', '‹', 'The sound before (Page Up)', () => act.sound(-1)), sound, b('', '›', 'The next sound (Page Down)', () => act.sound(1)))),
    group('Strength', b('', '−', 'Softer (arrow down)', () => act.louder(-1)), h('span', { class: 'mb-loud', 'aria-hidden': 'true' }, loud), b('', '+', 'Harder (arrow up)', () => act.louder(1))),
    group('Octave', b('', '−', 'An octave down (arrow left)', () => act.octave(-1)), oct, b('', '+', 'An octave up (arrow right)', () => act.octave(1))),
    group('Tempo', b('', '−', 'Slower', () => act.tempo(-1)), tempo, b('', '+', 'Faster', () => act.tempo(1))), group('Click', click), group('Drums', drums), group('Arpeggio', arp),
    h('div', { class: 'mb-g mb-recg', role: 'group', 'aria-label': 'Record' }, h('span', { class: 'mb-n', text: 'Record' }), h('div', { class: 'mb-r' }, rec, recT)),
    group('Look', ...views), group('More', b('mb-t', 'Kept', 'What you have recorded', () => act.takes()), b('mb-t mb-midi', 'MIDI', 'Use a MIDI keyboard', () => act.midi()), b('mb-t mb-letters', 'Letters', 'Show or hide the picture of the keys', () => { strip.classList.toggle('off'); keep(); }), pedal),
    b('mb-up', 'Stand up', 'Stand up (Escape)', () => act.stand()));
  const list = h('div', { class: 'mb-list panel ui-live', hidden: true, role: 'listbox', 'aria-label': 'Sounds' }), strip = h('div', { class: 'mb-keys ui-live', 'aria-hidden': 'true' }), line = h('p', { class: 'mb-line', role: 'status', 'aria-live': 'polite' }), wrap = h('div', { class: 'mb', hidden: true }, line, strip, list, bar);
  const keep = () => { try { localStorage.setItem('stone-keys-picture', strip.classList.contains('off') ? 'off' : 'on'); } catch (e) { /* private */ } }; try { if (localStorage.getItem('stone-keys-picture') === 'off') strip.classList.add('off'); } catch (e) { /* private */ }
  root.append(wrap); let caps = new Map(), base = null, idle = 0, lineT = 0, drawn = '', drag = new Map();

  // ---- the picture of the keys: from the lowest to the highest note under the hands now; a key both rows reach carries both letters
  function keysFor(from) {
    base = from; caps = new Map(); const n0 = from, n1 = from + 31, whites = []; for (let n = n0; n <= n1; n++) if (!black(n)) whites.push(n); const W = 100 / whites.length, els = [];
    const codes = n => [LOW.find(c => KEYS[c] === n - n0), HIGH.find(c => KEYS[c] === n - n0)].filter(Boolean);
    for (let n = n0; n <= n1; n++) { if (n < 21 || n > 108) continue; const dark = black(n), left = dark ? whites.filter(w => w < n).length * W - W * 0.31 : whites.indexOf(n) * W, cs = codes(n), k = h('span', { class: 'mb-k' + (dark ? ' dark' : ''), style: `left:${left}%;width:${dark ? W * 0.62 : W}%` }, h('span', { class: 'mb-l' }, cs.map(c => h('b', { class: LOW.includes(c) ? 'lo' : 'hi', 'data-code': c }, letters.of(c))))); k.dataset.n = n; caps.set(n, k); els.push(k); }
    strip.replaceChildren(...els);
  }
  const under = ev => { const e = document.elementFromPoint(ev.clientX, ev.clientY), k = e && e.closest && e.closest('.mb-k'); if (!k || !strip.contains(k)) return null; const r = k.getBoundingClientRect(); return [+k.dataset.n, 0.45 + 0.5 * Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))]; };
  strip.addEventListener('pointerdown', ev => { ev.preventDefault(); const u = under(ev); if (!u) return; try { strip.setPointerCapture(ev.pointerId); } catch (e) { /* a made-up pointer */ } drag.set(ev.pointerId, u[0]); act.press(ev.pointerId, u[0], u[1]); });
  strip.addEventListener('pointermove', ev => { if (!drag.has(ev.pointerId)) return; const u = under(ev); if (u && u[0] !== drag.get(ev.pointerId)) { drag.set(ev.pointerId, u[0]); act.press(ev.pointerId, u[0], u[1]); } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) strip.addEventListener(t, ev => { if (drag.delete(ev.pointerId)) act.lift(ev.pointerId); });
  for (const el of [bar, strip, list]) el.addEventListener('mousedown', ev => ev.preventDefault());           // the focus stays with the piano
  const stir = () => { wrap.classList.remove('dim'); idle = performance.now(); }; for (const t of ['pointermove', 'pointerdown']) window.addEventListener(t, stir, { passive: true });

  function draw() {
    const s = state(), key = JSON.stringify([s.sound, s.octave, s.velocity, s.bpm, s.click, s.drums, s.arp, s.rec, s.view, s.strings, s.midi, s.base, list.hidden]); if (key === drawn) return; drawn = key;
    sound.textContent = s.sound; oct.textContent = (s.octave > 0 ? '+' : s.octave < 0 ? '−' : '') + Math.abs(s.octave); tempo.textContent = Math.round(s.bpm); loud.style.width = Math.round(s.velocity * 100) + '%'; click.textContent = s.click ? 'on' : 'off'; drums.textContent = s.drums || 'off'; arp.textContent = s.arp || 'off'; arp.disabled = s.strings; arp.title = s.strings ? 'The strings ring by themselves; choose another sound for the arpeggio' : 'The arpeggiator plays the notes you hold one after the other';
    for (const [e, on] of [[click, s.click], [drums, s.drums], [arp, s.arp]]) e.setAttribute('aria-pressed', String(!!on)); rec.setAttribute('aria-pressed', String(s.rec !== 'idle')); rec.classList.toggle('on', s.rec === 'on'); rec.classList.toggle('count', s.rec === 'count'); wrap.classList.toggle('recording', s.rec === 'on');
    for (const v of views) v.setAttribute('aria-pressed', String(v.dataset.view === s.view)); bar.querySelector('.mb-midi').classList.toggle('lit', s.midi === 'on');
    if (s.base !== base) keysFor(s.base);
    if (!list.hidden) list.replaceChildren(...s.sounds.map(g => h('div', { class: 'mb-lg' }, h('h4', { text: g.title }), g.names.map(n => h('button', { type: 'button', tabindex: '-1', role: 'option', 'aria-selected': String(n.name === s.sound), class: n.name === s.sound ? 'on' : '', onclick: () => { act.pick(n.name); list.hidden = true; draw(); } }, h('b', { text: n.name }), h('i', { text: n.about }))))));
  }
  return {
    el: wrap, get shown() { return !wrap.hidden; },
    show(on) { wrap.hidden = !on; document.body.classList.toggle('at-the-keys', on); if (on) { drawn = ''; stir(); draw(); } else { list.hidden = true; drag.clear(); } },
    draw, letter() { for (const e of strip.querySelectorAll('[data-code]')) e.textContent = letters.of(e.dataset.code); },
    lit(n, on, row) { const k = caps.get(n); if (k) { k.classList.toggle('on', on); if (row) k.dataset.row = row; } }, dark() { for (const k of caps.values()) k.classList.remove('on'); },
    say(text, secs = 6) { line.textContent = text || ''; clearTimeout(lineT); if (text) lineT = setTimeout(() => { line.textContent = ''; }, secs * 1000); },
    update(s, pedalDown) { recT.textContent = s.rec === 'count' ? String(s.beats) : s.rec === 'on' ? clock(s.seconds) : s.rec === 'tail' || s.rec === 'closing' ? 'ringing out' : ''; pedal.classList.toggle('on', pedalDown); if (performance.now() - idle > 4000 && list.hidden) wrap.classList.add('dim'); },
    dispose() { for (const t of ['pointermove', 'pointerdown']) window.removeEventListener(t, stir); clearTimeout(lineT); wrap.remove(); document.body.classList.remove('at-the-keys'); },
  };
}
export { clock, glyph };
