// The instrument's face: marble, lapis and gold, for a mouse, a finger or a keyboard.  Draws only what instrument.js says.
//
//   const p = mountPanel(element, instrument, { onLeave, audio: ctx.audio })   -> { dispose() }
// It loads its own style sheet, keeps everything inside `element`, and never takes a key: typing goes to keyboard.js.
// Pressing anything on the panel leaves the focus with the piano, so the keys keep playing while knobs are turned.
import { PARAMS, FAMILIES, SOURCES, TARGETS, VIAS, MOD_SLOTS, getPath, toKnob, fromKnob, showValue, encodePatch, slimPatch } from './patch.js';
import { WAVES } from './tables.js';
import { ARP_MODES, ARP_RATES } from './synth.js';
import { PATTERNS, patternOf } from './patches.js';
import { KEYS, HELP, capOf } from './keyboard.js';
import { noteName, openShelf, toMidiFile, handoff } from './recorder.js';
import { stone } from './stone.js';

const NS = 'http://www.w3.org/2000/svg';
function h(tag, props = {}, ...kids) {
  const e = tag.startsWith('svg:') ? document.createElementNS(NS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || (v === false && !k.startsWith('aria-'))) continue; if (k === 'on') for (const [t, f] of Object.entries(v)) e.addEventListener(t, f); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : v); }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e;
}
const words = { pads: 'Pads', keys: 'Keys', plucks: 'Plucks', basses: 'Basses', leads: 'Leads', bells: 'Bells', choirs: 'Glass choirs', drones: 'Drones', drums: 'Drums', mine: 'Yours' };
const say = { none: '—', env2: 'Envelope 2', env3: 'Envelope 3', lfo1: 'LFO 1', lfo2: 'LFO 2', velocity: 'Velocity', key: 'Key', wheel: 'Wheel', pressure: 'Pressure', random: 'Chance', pitch: 'Pitch', pitchA: 'Pitch A', pitchB: 'Pitch B', morphA: 'Morph A', morphB: 'Morph B', levelA: 'Level A', levelB: 'Level B', levelFM: 'Level FM', levelNoise: 'Level noise', fmIndex: 'FM bright', cutoff: 'Cutoff', res: 'Resonance', pan: 'Place', amp: 'Loudness', lfo1Rate: 'LFO 1 rate', lfo2Rate: 'LFO 2 rate', lp24: 'Low 24', lp12: 'Low 12', bp: 'Band', hp: 'High', notch: 'Notch', off: 'Off', poly: 'Many', mono: 'One', legato: 'One, tied', updown: 'Up and down', played: 'As played' };
const label = v => say[v] || WAVES[v]?.label || v[0].toUpperCase() + v.slice(1);
const SCALES = { Dorian: [0, 2, 3, 5, 7, 9, 10], Major: [0, 2, 4, 5, 7, 9, 11], Minor: [0, 2, 3, 5, 7, 8, 10], Lydian: [0, 2, 4, 6, 7, 9, 11], Phrygian: [0, 1, 3, 5, 7, 8, 10], Pentatonic: [0, 3, 5, 7, 10] };
const GROUPS = [
  ['a', 'Wave A', ['wave', 'morph', 'level', 'oct', 'semi', 'cents', 'unison', 'detune', 'spread']], ['b', 'Wave B', ['wave', 'morph', 'level', 'oct', 'semi', 'cents', 'unison', 'detune', 'spread']],
  ['fm', 'FM, four operators', ['level', 'algo', 'index', 'feedback', 'oct', ...[1, 2, 3, 4].flatMap(i => ['r', 'l', 'a', 'd', 's'].map(k => k + i))]],
  ['filter', 'Filter', ['mode', 'cutoff', 'res', 'env', 'key']], ['noise', 'Noise', ['level', 'color']],
  ['amp', 'Loudness envelope', ['a', 'd', 's', 'r']], ['env2', 'Envelope 2 (filter)', ['a', 'd', 's', 'r']], ['env3', 'Envelope 3 (free)', ['a', 'd', 's', 'r']],
  ['lfo1', 'LFO 1', ['shape', 'rate', 'sync', 'fade', 'restart']], ['lfo2', 'LFO 2', ['shape', 'rate', 'sync', 'fade', 'restart']], ['play', 'Playing', ['mode', 'voices', 'glide', 'bend', 'touch', 'drift']],
  ['drive', 'Drive', ['amount', 'mix']], ['chorus', 'Chorus', ['rate', 'depth', 'mix']], ['delay', 'Delay', ['time', 'sync', 'feedback', 'damp', 'spread', 'mix']], ['reverb', 'Marble hall', ['time', 'size', 'damp', 'pre', 'mix']],
];
const MACROS = [['filter.cutoff', 'Light'], ['filter.res', 'Edge'], ['amp.a', 'Attack'], ['amp.r', 'Release'], ['chorus.mix', 'Chorus'], ['delay.mix', 'Echo'], ['reverb.mix', 'Hall'], ['level', 'Level']];
const FRAMES = { high: 1, med: 2, low: 5, still: 0 };                 // draw the oculus every n-th frame; 0: only when something changes

let styled = null;
function style() {
  if (styled) return styled;
  styled = new Promise(done => { const l = h('link', { rel: 'stylesheet', href: new URL('./instrument.css', import.meta.url).href }); l.onload = l.onerror = () => done(); document.head.append(l); });
  return styled;
}

export function mountPanel(root, it, { onLeave = null, tab: first = 'sound', audio = null } = {}) {
  const offs = [], s = it.settings, kb = it.keyboard, el = h('section', { class: 'mi', 'aria-label': 'The synthesizer' }); let layout = null, gone = false, part = 'keys', tab = first, shelf = null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, every = calm ? 0 : FRAMES[it.tier] ?? 1;
  const later = (f, ms) => { const t = setTimeout(f, ms); offs.push(() => clearTimeout(t)); }, listen = (t, f) => offs.push(it.on(t, f));
  // the materials take a moment to draw: the panel stands in plain colour first and is dressed right after
  later(() => { if (gone) return; el.style.setProperty('--marble', stone('marble')); el.style.setProperty('--lapis', stone('lapis', 384, 11)); el.classList.add('dressed'); }, 30);

  const toast = h('p', { class: 'mi-toast', role: 'status' }); let toastT = 0; const tell = t => { toast.textContent = t; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), 4200); }; offs.push(() => clearTimeout(toastT));
  const btn = (text, f, props = {}) => h('button', { type: 'button', class: 'mi-b', text, ...props, on: { click: f } });
  const choice = (options, value, f, name) => { const e = h('select', { 'aria-label': name, on: { change: () => { f(e.value); kb.focus(); } } }, options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, label(o)]; return h('option', { value: v, text: t, selected: String(v) === String(value) }); })); return e; };

  // ------------------------------------------------------------------ knobs
  const knobs = new Map();                                             // path -> redraws (the same setting may show twice)
  const A0 = -135, arc = t => { const p = a => { const r = (a - 90) * Math.PI / 180; return [24 + 18 * Math.cos(r), 24 + 18 * Math.sin(r)]; }, [x0, y0] = p(A0), a = A0 + 270 * t, [x1, y1] = p(a); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A18 18 0 ${a - A0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  function dial(text, get, set, show, { def = null, path = null, step = 0.01 } = {}) {
    const on = h('svg:path', { class: 'mi-arc on' }), hand = h('svg:line', { class: 'mi-hand', x1: 24, y1: 16, x2: 24, y2: 10.5 }), val = h('span', { class: 'mi-val' }), cap = h('span', { class: 'mi-cap', text });
    const k = h('div', { class: 'mi-knob', role: 'slider', tabindex: 0, 'aria-label': text, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('svg:svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' }, h('svg:path', { class: 'mi-arc', d: arc(1) }), on, h('svg:circle', { class: 'mi-face', cx: 24, cy: 24, r: 14 }), hand), val, cap);
    let from = null; const draw = () => { const t = Math.min(1, Math.max(0, get())); on.setAttribute('d', arc(Math.max(0.001, t))); hand.setAttribute('transform', `rotate(${(A0 + 270 * t).toFixed(1)} 24 24)`); const w = show(); val.textContent = w; k.setAttribute('aria-valuenow', Math.round(t * 100)); k.setAttribute('aria-valuetext', w); if (path) { const cc = it.midi.ccFor(path); k.classList.toggle('learning', it.midi.learning === path); cap.textContent = it.midi.learning === path ? 'move a knob…' : cc === null ? text : `${text} · ${cc}`; } };
    const put = t => { set(Math.min(1, Math.max(0, t))); draw(); };
    k.addEventListener('pointerdown', e => { if (e.button) return; if (path && learnOn) { it.midi.learn(path); draw(); return; } from = { y: e.clientY, x: e.clientX, t: get() }; k.setPointerCapture(e.pointerId); k.classList.add('held'); });
    k.addEventListener('pointermove', e => { if (from) put(from.t + ((from.y - e.clientY) + (e.clientX - from.x) * 0.5) / (e.shiftKey ? 900 : 170)); });
    const up = () => { from = null; k.classList.remove('held'); }; k.addEventListener('pointerup', up); k.addEventListener('pointercancel', up);
    k.addEventListener('dblclick', () => { if (def !== null) put(def); });
    k.addEventListener('wheel', e => { e.preventDefault(); put(get() - Math.sign(e.deltaY) * Math.max(step, 0.02)); }, { passive: false });
    k.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); put(get() + d * Math.max(step, 0.01)); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); put(e.key === 'Home' ? 0 : 1); } });
    draw(); k.draw = draw; return k;
  }
  function knob(path, text) {
    const r = PARAMS[path]; text ??= r.label;
    if (r.options) { const e = h('label', { class: 'mi-pick' }, h('span', { text })), box = h('span'); const draw = () => { const v = getPath(it.patch(part), path); if (box.firstChild?.value !== v) box.replaceChildren(choice(r.options, v, x => it.setParam(part, path, x), text)); }; e.append(box); draw(); bind(path, draw); return e; }
    const k = dial(text, () => toKnob(r, getPath(it.patch(part), path)), t => it.setParam(part, path, fromKnob(r, t)), () => showValue(r, getPath(it.patch(part), path)), { def: toKnob(r, r.def), path, step: r.step ? r.step / (r.max - r.min) : 0.01 }); bind(path, k.draw); return k;
  }
  let group = knobs; const bind = (path, f) => { if (!group.has(path)) group.set(path, new Set()); group.get(path).add(f); };
  const face = new Map(), pages = new Map(); const redraw = path => { for (const m of [face, pages]) for (const f of m.get(path) || []) f(); }, redrawAll = () => { for (const m of [face, pages]) for (const set of m.values()) for (const f of set) f(); };
  let learnOn = false;

  // ------------------------------------------------------------------ head
  const state = h('span', { class: 'mi-state' }), soundB = btn('', () => site(!it.engine.site().enabled, it.engine.site().volume), { class: 'mi-b mi-sound' });
  const vol = h('input', { type: 'range', min: 0, max: 100, 'aria-label': 'Volume', on: { input: () => site(true, vol.value / 100), change: () => kb.focus() } });
  const site = (on, v) => { audio?.setEnabled?.(on); audio?.setVolume?.(v); it.engine.obey(); drawSite(); };
  function drawSite() { const x = it.engine.site(); soundB.textContent = x.enabled ? 'Sound on' : 'Sound off'; soundB.setAttribute('aria-pressed', x.enabled); vol.value = Math.round(x.volume * 100); }
  const head = h('header', { class: 'mi-head' }, h('div', { class: 'mi-title' }, h('h1', { text: 'The Pearl Organon' }), state), h('div', { class: 'mi-site' }, soundB, vol, onLeave ? btn('Step away', onLeave) : null));

  // ------------------------------------------------------------------ the shelf of sounds
  const shelfEl = h('div', { class: 'mi-sounds' }), fams = h('div', { class: 'mi-fams', role: 'tablist', 'aria-label': 'Families of sounds' }), list = h('div', { class: 'mi-list' }), about = h('p', { class: 'mi-about' }); let fam = it.patch('keys').family;
  function drawSounds() {
    const p = it.patch(part), all = fam === 'mine' ? it.mine : it.factory.filter(q => q.family === fam);
    fams.replaceChildren(...[...FAMILIES, 'mine'].map(f => btn(words[f], () => { fam = f; drawSounds(); }, { class: 'mi-fam', role: 'tab', 'aria-selected': f === fam })));
    requestAnimationFrame(() => { const sel = fams.querySelector('[aria-selected="true"]'); if (sel && fams.scrollWidth > fams.clientWidth) fams.scrollLeft += sel.getBoundingClientRect().left - fams.getBoundingClientRect().left - (fams.clientWidth - sel.offsetWidth) / 2; });
    list.replaceChildren(...(all.length ? all.map(q => btn(q.name, () => { const to = part === 'keys' ? 'keys' : q.kind === 'drums' ? 'drums' : 'seq'; if (to !== part) part = to; it.setPatch(to, q); it.wake(); drawAll(); }, { class: 'mi-name', 'aria-pressed': q.name === p.name })) : [h('p', { class: 'mi-none', text: 'Nothing kept yet. Shape a sound, then keep it.' })]));
    about.textContent = p.about || (p.kind === 'drums' ? 'Drums made by synthesis.' : 'A sound of your own.');
  }
  const partPick = h('div', { class: 'mi-parts', role: 'group', 'aria-label': 'Which part to set' });
  const drawParts = () => partPick.replaceChildren(...[['keys', 'Your hands'], ['seq', 'Melody'], ['drums', 'Drums']].map(([k, t]) => btn(t, () => { part = k; fam = it.patch(k).family; drawAll(); }, { class: 'mi-seg', 'aria-pressed': k === part })));
  shelfEl.append(partPick, fams, list, about);

  // ------------------------------------------------------------------ the oculus: the sound itself, and the eight knobs at hand
  const cv = h('canvas', { class: 'mi-eye', width: 440, height: 440, 'aria-hidden': 'true' }), g = cv.getContext('2d'), title = h('strong', { class: 'mi-patch' }), notesNow = h('span', { class: 'mi-now' });
  group = face; const macros = h('div', { class: 'mi-macros' }, MACROS.map(([p, t]) => knob(p, t)));
  const eye = h('div', { class: 'mi-oculus' }, cv, h('div', { class: 'mi-eyetext' }, title, notesNow));
  const wave = new Float32Array(2048), spec = new Uint8Array(1024), bars = new Float32Array(72); let drawn = false;
  function drawEye() {
    const W = 440, C = W / 2, live = it.engine.scope(wave); g.clearRect(0, 0, W, W); if (live) it.engine.scope(spec); else { wave.fill(0); spec.fill(0); }
    for (let i = 0; i < 72; i++) { const a = Math.floor(2 * Math.pow(300, i / 72)), b = Math.max(a + 1, Math.floor(2 * Math.pow(300, (i + 1) / 72))); let m = 0; for (let k = a; k < b; k++) m = Math.max(m, spec[k]); bars[i] = Math.max(m / 255, bars[i] * (every ? 0.88 : 0)); }
    g.lineCap = 'round'; for (let i = 0; i < 144; i++) { const v = bars[i < 72 ? i : 143 - i], a = (i / 144) * Math.PI * 2 + Math.PI / 2, r0 = 172, r1 = r0 + 4 + v * v * 40; g.strokeStyle = `rgba(${240 - 40 * (1 - v)},${196 - 20 * (1 - v)},${120},${0.35 + 0.6 * v})`; g.lineWidth = 2.4; g.beginPath(); g.moveTo(C + r0 * Math.cos(a), C + r0 * Math.sin(a)); g.lineTo(C + r1 * Math.cos(a), C + r1 * Math.sin(a)); g.stroke(); }
    let z = 0; for (let i = 1; i < 1024; i++) if (wave[i - 1] < 0 && wave[i] >= 0) { z = i; break; }                       // begin at a rising edge, so that the picture stands still
    g.beginPath(); const n = 900; for (let i = 0; i <= n; i++) { const e = Math.min(1, i / 60, (n - i) / 60), y = C + 74 - wave[z + i] * 130 * e, x = 72 + (W - 144) * i / n; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.strokeStyle = 'rgba(247,227,176,.95)'; g.lineWidth = 2.2; g.stroke();
    drawn = live && (bars.some(b => b > 0.02));
  }

  // ------------------------------------------------------------------ pages
  const page = h('div', { class: 'mi-page' }), tabs = h('div', { class: 'mi-tabs', role: 'tablist' });
  const TABS = [['sound', 'Shape'], ['pattern', 'Pattern'], ['takes', 'Takes'], ['control', 'Controllers']];
  const drawTabs = () => tabs.replaceChildren(...TABS.map(([k, t]) => btn(t, () => { tab = k; drawTabs(); drawPage(); }, { class: 'mi-tab', role: 'tab', 'aria-selected': k === tab })));
  const card = (t, ...kids) => h('section', { class: 'mi-card' }, h('h2', { text: t }), ...kids);
  let light = null, clock = null;                                      // what the running light and the takes' clock redraw
  function drawPage() { pages.clear(); group = pages; light = null; clock = null; page.replaceChildren(...{ sound: soundPage, pattern: patternPage, takes: takesPage, control: controlPage }[tab]()); page.dataset.tab = tab; page.scrollTop = 0; }

  function soundPage() {
    const p = it.patch(part), nameIn = h('input', { type: 'text', maxlength: 40, value: p.name, 'aria-label': 'Name of this sound' });
    const bar = h('div', { class: 'mi-bar' }, nameIn, btn('Keep', () => { const q = it.savePatch(nameIn.value); fam = 'mine'; drawAll(); tell(`Kept as \u201c${q.name}\u201d in this browser.`); }, part === 'keys' ? {} : { disabled: true, title: 'Keep a sound from Your hands' }),
      it.mine.some(q => q.name === p.name) ? btn('Forget', () => { it.removePatch(p.name); drawAll(); }) : null,
      btn('Copy sound', async () => {
        const text = encodePatch(it.patch(part));
        try { await navigator.clipboard.writeText(text); tell('Sound copied. Use Load sound to paste it into another synth.'); }
        catch { shareBox.hidden = false; shareBox.value = text; shareBox.select(); }
      }),
      btn('Load sound', () => {
        const text = window.prompt('Paste a copied sound');
        if (!text) return;
        const result = it.openText(text.trim());
        if (!result) { tell('That sound could not be read.'); return; }
        part = result.patch.kind === 'drums' ? 'drums' : 'keys';
        drawAll();
      }),
      btn('Start from plain', () => { it.setPatch(part, p.kind === 'drums' ? { kind: 'drums', name: 'New kit', pads: p.pads } : { name: 'New sound', family: 'keys' }); drawAll(); }));
    const shareBox = h('input', { type: 'text', hidden: true, readonly: true, 'aria-label': 'Copy this sound' }), drums = p.kind === 'drums';
    const cards = GROUPS.filter(([k]) => !drums || ['drive', 'chorus', 'delay', 'reverb'].includes(k)).map(([k, t, ps]) => { const c = card(t, h('div', { class: 'mi-knobs' }, ps.map(q => knob(k + '.' + q)))); c.classList.add('mi-g-' + k); if ((k === 'fm' || k === 'b' || k === 'noise') && getPath(p, k + '.level') === 0) c.classList.add('resting'); return c; });
    if (!drums) cards.splice(11, 0, matrix(p)); else cards.unshift(card('The kit', h('p', { class: 'mi-note', text: 'Play it on the keys below, or on channel 10 of a controller. Each piece is a falling tone, a cluster of metal and a burst of noise.' }), h('div', { class: 'mi-kit' }, p.pads.map(d => btn(d.name, () => { it.wake(); it.engine.send({ t: 'on', part, n: d.note, v: 0.9 }); }, { class: 'mi-pad' })))));
    return [bar, shareBox, h('div', { class: 'mi-cards' }, cards)];
  }
  function matrix(p) {
    const rows = Array.from({ length: MOD_SLOTS }, (_, i) => p.mods[i] || { src: 'none', dst: 'none', amt: 0, via: 'none' }), put = () => { it.setMods(part, rows.filter(m => m.src !== 'none' && m.dst !== 'none')); };
    return card('Matrix: what moves what', h('div', { class: 'mi-matrix' }, rows.map((m, i) => { const amt = h('input', { type: 'range', min: -100, max: 100, value: Math.round(m.amt * 100), 'aria-label': `Row ${i + 1}, amount`, on: { input: () => { m.amt = amt.value / 100; out.textContent = amt.value; }, change: () => { put(); kb.focus(); } } }), out = h('span', { class: 'mi-amt', text: Math.round(m.amt * 100) });
      return h('div', { class: 'mi-row' + (m.src === 'none' ? ' resting' : '') }, choice(SOURCES, m.src, v => { m.src = v; put(); }, `Row ${i + 1}, from`), amt, out, choice(TARGETS, m.dst, v => { m.dst = v; put(); }, `Row ${i + 1}, to`), choice(VIAS.map(v => [v, v === 'none' ? 'always' : 'by ' + label(v)]), m.via, v => { m.via = v; put(); }, `Row ${i + 1}, by`)); })));
  }

  // ---- pattern: tempo, arpeggiator, steps, looper
  let brush = 0.8, view = 'drums', root0 = 50, scale = 'Dorian';
  function patternPage() {
    const p = s.pattern, bpm = h('input', { type: 'number', min: 30, max: 260, step: 1, value: s.bpm, 'aria-label': 'Beats a minute', on: { change: () => { it.setTempo(Number(bpm.value) || s.bpm); bpm.value = s.bpm; kb.focus(); } } });
    const swing = dial('Swing', () => s.swing / 0.7, t => it.setTempo(s.bpm, t * 0.7), () => Math.round(s.swing / 0.7 * 100) + '%'), taps = [];
    const go = btn(s.playing ? 'Stop' : 'Play', () => it.play(!s.playing), { class: 'mi-b mi-go', 'aria-pressed': s.playing });
    const mixer = h('div', { class: 'mi-knobs' }, [['keys', 'Hands'], ['loop', 'Loop'], ['seq', 'Melody'], ['drums', 'Drums']].map(([k, t]) => dial(t, () => s.mix[k] / 1.5, v => it.setMix(k, v * 1.5), () => Math.round(s.mix[k] * 100) + '%', { def: 2 / 3 })));
    const time = card('One clock', h('div', { class: 'mi-line' }, go, h('label', { class: 'mi-pick' }, h('span', { text: 'Tempo' }), bpm), btn('Tap', () => { const t = performance.now(); if (t - taps[taps.length - 1] > 2000) taps.length = 0; taps.push(t); if (taps.length > 6) taps.shift(); if (taps.length > 2) { it.setTempo(Math.round(60000 * (taps.length - 1) / (t - taps[0]))); bpm.value = s.bpm; } }), btn('Click', () => { it.setClick(!s.click); }, { 'aria-pressed': s.click, 'data-is': 'click' }), swing), mixer);
    const a = s.arp, arp = card('Arpeggiator', h('div', { class: 'mi-line' }, btn(a.on ? 'On' : 'Off', () => it.setArp({ on: !a.on }), { 'aria-pressed': a.on, 'data-is': 'arp' }), h('label', { class: 'mi-pick' }, h('span', { text: 'Order' }), choice(ARP_MODES, a.mode, v => it.setArp({ mode: v }), 'Order')), h('label', { class: 'mi-pick' }, h('span', { text: 'Steps' }), choice(Object.keys(ARP_RATES), a.rate, v => it.setArp({ rate: v }), 'Steps')), dial('Octaves', () => (a.octaves - 1) / 3, t => it.setArp({ octaves: 1 + Math.round(t * 3) }), () => String(a.octaves), { step: 1 / 3 }), dial('Gate', () => a.gate, t => it.setArp({ gate: Math.max(0.05, t) }), () => Math.round(a.gate * 100) + '%')), h('p', { class: 'mi-note', text: 'Hold a chord; press Enter to keep it held.' }));
    const l = s.loop, names = { empty: 'Empty', waiting: 'Counting in…', record: 'Recording', play: 'Playing', stopped: 'Stopped', cued: 'At the next bar…' }, track = h('i');
    const loop = card('Looper', h('div', { class: 'mi-line' }, h('label', { class: 'mi-pick' }, h('span', { text: 'Bars' }), choice([1, 2, 4, 8].map(n => [n, String(n)]), l.bars, v => it.setLoopBars(Number(v)), 'Bars')), btn(l.state === 'empty' ? 'Record' : l.state === 'record' ? 'Stop adding' : l.state === 'waiting' ? 'Counting…' : 'Add a layer', () => it.loop('record'), { class: 'mi-b mi-rec', 'aria-pressed': l.state === 'record' }), l.state === 'stopped' ? btn('Play', () => it.loop('play')) : btn('Stop', () => it.loop('stop'), { disabled: l.state === 'empty' }), btn('Undo', () => it.loop('undo'), { disabled: !l.layers }), btn('Clear', () => it.loop('clear'), { disabled: l.state === 'empty' })), h('div', { class: 'mi-track' }, track), h('p', { class: 'mi-note', text: `${names[l.state]}${l.layers ? ` · ${l.layers} layer${l.layers > 1 ? 's' : ''}, ${l.notes} notes` : l.state === 'empty' ? ' · one bar is counted in, then play' : ''}` }));
    // ---- the grid
    const kit = it.patch('drums').pads || [], rowsOf = v => p.tracks.find(t => t.part === v)?.rows || [], notes = view === 'drums' ? kit.map(d => [d.note, d.name]) : Array.from({ length: SCALES[scale].length === 5 ? 11 : 15 }, (_, i) => { const c = SCALES[scale], n = root0 + 12 * Math.floor(i / c.length) + c[i % c.length]; return [n, noteName(n)]; }).reverse();
    const extra = view === 'seq' ? rowsOf('seq').filter(r => !notes.some(n => n[0] === r.note) && r.on.some(Boolean)).map(r => [r.note, noteName(r.note)]) : [], cells = [];
    const setCell = (n, i, v) => { const q = structuredClone(s.pattern); let t = q.tracks.find(x => x.part === view); if (!t) q.tracks.push(t = { part: view, gate: view === 'seq' ? 1.4 : 1, rows: [] }); let r = t.rows.find(x => x.note === n); if (!r) t.rows.push(r = { note: n, on: Array(q.steps).fill(0) }); r.on[i] = v; t.rows = t.rows.filter(x => x.on.some(Boolean)); it.setPattern(q); };
    let paint = null; const grid = h('div', { class: 'mi-grid', style: `--n:${p.steps}` }, [...notes, ...extra].map(([n, t]) => h('div', { class: 'mi-gr' }, h('span', { class: 'mi-gn', text: t }), Array.from({ length: p.steps }, (_, i) => { const c = h('button', { type: 'button', class: 'mi-c' + (i % 4 === 0 ? ' beat' : ''), 'aria-label': `${t}, step ${i + 1}` }); const show = v => { c.style.setProperty('--v', v); c.setAttribute('aria-pressed', v > 0); c.v = v; }; show(rowsOf(view).find(r => r.note === n)?.on[i] || 0); c.put = v => { if (c.v !== v) { show(v); setCell(n, i, v); if (v && !s.playing) { it.wake(); it.engine.send({ t: 'on', part: view, n, v }); later(() => it.engine.send({ t: 'off', part: view, n }), 180); } } }; c.addEventListener('click', e => { if (e.detail === 0) c.put(c.v ? 0 : brush); }); (cells[i] ||= []).push(c); return c; }))));
    grid.addEventListener('pointerdown', e => { const c = e.target.closest('.mi-c'); if (!c) return; paint = c.v ? 0 : brush; c.put(paint); if (e.pointerType !== 'touch') e.preventDefault(); }); const move = e => { if (paint === null || e.pointerType === 'touch') return; const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.mi-c'); if (c && grid.contains(c)) c.put(paint); }; grid.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointerleave', 'pointercancel']) grid.addEventListener(t, () => { paint = null; });
    const steps = card('Steps', h('div', { class: 'mi-line' }, [['drums', 'Drums'], ['seq', 'Melody']].map(([k, t]) => btn(t, () => { view = k; drawPage(); }, { class: 'mi-seg', 'aria-pressed': view === k })), h('label', { class: 'mi-pick' }, h('span', { text: 'Length' }), choice([8, 12, 16, 24, 32].map(n => [n, String(n)]), p.steps, v => { it.setPattern({ ...s.pattern, steps: Number(v) }); drawPage(); }, 'Length')), h('span', { class: 'mi-segs' }, [[0.45, 'Soft'], [0.8, 'Plain'], [1, 'Strong']].map(([v, t]) => btn(t, () => { brush = v; drawPage(); }, { class: 'mi-seg', 'aria-pressed': brush === v }))),
      view === 'seq' ? [h('label', { class: 'mi-pick' }, h('span', { text: 'From' }), choice(Array.from({ length: 25 }, (_, i) => [36 + i, noteName(36 + i)]), root0, v => { root0 = Number(v); drawPage(); }, 'From')), h('label', { class: 'mi-pick' }, h('span', { text: 'Scale' }), choice(Object.keys(SCALES), scale, v => { scale = v; drawPage(); }, 'Scale'))] : null,
      choice([['', 'Begin from…'], ...PATTERNS.map(q => [q.name, q.name]), ['clear', 'An empty grid']], '', v => { const q = PATTERNS.find(x => x.name === v); if (q) { it.setPattern(patternOf(q)); it.setTempo(q.bpm, q.swing); } else if (v) it.setPattern({ steps: p.steps, tracks: [] }); drawPage(); }, 'Begin from')), h('div', { class: 'mi-scroll' }, grid));
    let lit = -1; light = m => { if (m.step !== lit) { for (const c of cells[lit] || []) c.classList.remove('now'); lit = m.step; for (const c of cells[lit] || []) c.classList.add('now'); } track.style.width = l.state !== 'empty' ? (m.loop / (s.loop.bars * 4) * 100).toFixed(1) + '%' : '0'; };
    return [h('div', { class: 'mi-pattern' }, h('div', { class: 'mi-side' }, time, arp, loop), steps)];
  }

  // ---- takes
  const saveFile = (blob, name) => { const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }, fileOf = t => t.title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'take', mmss = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
  let playing = null; const hush = () => { if (playing) { playing.pause(); URL.revokeObjectURL(playing.src); playing = null; } }; offs.push(hush);
  const shelfReady = () => shelf ||= openShelf();
  offs.push(() => shelf?.then(s => s.close()));
  async function kept(t) {
    if (!t) { tell('That take could not be kept.'); return; }
    if (t.seconds < 0.2) { tell('Nothing was recorded.'); return; }
    try {
      const db = await shelfReady();
      await db.put(t);
      if (!db.lasting) saveFile(t.wav, fileOf(t) + '.wav');
      tell(db.lasting ? 'Kept in this browser.' : 'No persistent storage. Downloaded a WAV copy.');
    } catch {
      saveFile(t.wav, fileOf(t) + '.wav');
      tell('The browser would not keep it, so it was saved as a file.');
    }
    if (!gone && tab === 'takes') drawPage();
  }
  it.recorder.onAutoStop = kept;
  function takesPage() {
    const r = it.recorder, time = h('span', { class: 'mi-time', text: r.on ? mmss(r.seconds) : '0:00' }), box = h('div', { class: 'mi-takes' }, h('p', { class: 'mi-none', text: '…' }));
    const rec = btn(r.on ? 'Stop and keep' : 'Record', async () => { if (r.on) { kept(await r.stop()); drawPage(); } else { if (await it.wake() && r.start()) { hush(); drawPage(); kb.focus(); } else tell(it.engine.why || 'The sound is not awake yet.'); } }, { class: 'mi-b mi-rec big', 'aria-pressed': r.on }); clock = () => { if (r.on) time.textContent = mmss(r.seconds); };
    (async () => {
      const shelf = await shelfReady(), all = await shelf.list().catch(() => []); if (gone) return;
      box.replaceChildren(...(all.length ? all.map(t => { const nm = h('input', { type: 'text', value: t.title, maxlength: 80, 'aria-label': 'Name of the take', on: { change: () => shelf.rename(t.id, nm.value) } }); let sure = false;
        const del = btn('Remove', async () => { if (!sure) { sure = true; del.textContent = 'Really remove?'; later(() => { sure = false; del.textContent = 'Remove'; }, 3000); return; } await shelf.remove(t.id); drawPage(); });
        return h('article', { class: 'mi-take' }, nm, h('span', { class: 'mi-meta', text: `${mmss(t.seconds)} · ${Math.round(t.bpm)} bpm · ${t.key ? t.key.name : 'no key'} · ${t.notes.length} notes · ${(t.bytes / 1e6).toFixed(1)} MB` }), h('div', { class: 'mi-line' }, btn('Listen', async e => { if (playing) { hush(); e.target.textContent = 'Listen'; return; } const f = await shelf.get(t.id), x = it.engine.site(); if (!x.enabled) { tell('The site\u2019s sound is off.'); return; } playing = new Audio(URL.createObjectURL(f.wav)); playing.volume = x.volume; playing.onended = () => { hush(); e.target.textContent = 'Listen'; }; playing.play(); e.target.textContent = 'Stop'; }), btn('Play the notes', () => it.replay(t.notes)), btn('WAV file', async () => { const f = await shelf.get(t.id); saveFile(f.wav, fileOf(t) + '.wav'); }), btn('MIDI file', () => saveFile(toMidiFile(t), fileOf(t) + '.mid')), btn('Notes', () => saveFile(new Blob([JSON.stringify(handoff(t))], { type: 'application/json' }), fileOf(t) + '.json')), del)); }) : [h('p', { class: 'mi-none', text: 'No takes yet. Press Record, play, and stop: the sound and the notes are kept here, in this browser only.' })]));
    })();
    return [h('div', { class: 'mi-bar' }, rec, time, h('p', { class: 'mi-note', text: `What you play, with the melody, drums and loop. Up to ${it.recorder.on ? '' : 'ten minutes; '}the metronome is left out.` })), box];
  }

  // ---- controllers
  function controlPage() {
    const m = it.midi, on = m.state === 'on', l = it.engine.latency();
    return [h('div', { class: 'mi-cards three' },
      card('MIDI', h('div', { class: 'mi-line' }, on ? null : btn('Find my controllers', async () => { await it.wake(); await m.enable(); drawPage(); }, { disabled: m.state === 'missing' || m.state === 'asking', class: 'mi-b mi-go' }), on ? btn(learnOn ? 'Done learning' : 'Learn', () => { learnOn = !learnOn; if (!learnOn && m.learning) m.learn(m.learning); drawPage(); redrawAll(); }, { 'aria-pressed': learnOn }) : null), h('ul', { class: 'mi-dev' }, m.devices.map(d => h('li', { text: d.name }))), h('p', { class: 'mi-note', text: on ? (m.devices.length ? (learnOn ? 'Press a gold knob on this page, then move a knob on your controller.' : 'Notes, velocity, bend, wheel, pressure and sustain are heard. Channel 10 plays the drums.') : 'None is plugged in. Plug one in at any time.') : m.why || 'The browser will ask you first. Nothing but notes and knobs is read.' }), Object.keys(m.maps).length ? h('ul', { class: 'mi-dev' }, Object.entries(m.maps).map(([cc, p]) => h('li', {}, `Knob ${cc}: ${p.replace('.', ' ')} `, btn('Forget', () => { m.forget(p); drawPage(); redrawAll(); })))) : null),
      card('Your computer\u2019s keys', h('dl', { class: 'mi-help' }, HELP.flatMap(([k, t]) => [h('dt', { text: k }), h('dd', { text: t })])), h('p', { class: 'mi-note', text: 'By the place of the key, so any layout works. Some keyboards cannot report certain chords of four keys; that is the keyboard.' })),
      card('From key to ear', h('p', { class: 'mi-note', text: l ? `This browser reports ${(l.total * 1000).toFixed(0)} ms from the instrument to the loudspeaker (${it.engine.rate / 1000} kHz${it.engine.onAudioThread ? '' : ', without its own audio thread: open the https address for less delay'}). Bluetooth adds more than it says.` : 'Wake the instrument to see the delay.' }), h('div', { class: 'mi-line' }, btn('Silence everything', () => it.panic()))))];
  }

  // ------------------------------------------------------------------ keys, wheels
  const keysEl = h('div', { class: 'mi-keys', 'aria-label': 'Keys' }), noteEls = new Map(), lit = new Map(), BLACK = new Set([1, 3, 6, 8, 10]); let whites = 0, low = 48;
  function drawKeys(force) {
    const w = keysEl.clientWidth || 800, n = Math.min(22, Math.max(8, Math.floor(w / (w < 700 ? 40 : 46)))), from = kb.base + 12 * it.performer.octave; if (!force && n === whites && from === low) return; whites = n; low = from; noteEls.clear(); lit.clear();
    const caps = new Map(); for (const [c, i] of Object.entries(KEYS)) if (!caps.has(i) || /^(Key[QWERTYUIOP]|Digit)/.test(c)) caps.set(i, capOf(c, layout));
    const W = 100 / n, out = []; let x = 0; for (let m = from; x < n; m++) { const b = BLACK.has(((m % 12) + 12) % 12); if (m > 127 || m < 0) { if (!b) x++; continue; } const e = h('div', { class: b ? 'mi-k black' : 'mi-k', 'data-n': m, style: (b ? `left:${(x - 0.3) * W}%;width:${0.6 * W}%` : `left:${x * W}%;width:${W}%`) + `;--at:${-x * 71}px ${x * 37}px` }, h('span', { class: 'mi-kc', text: w >= 700 ? caps.get(m - from) || '' : '' }), !b && m % 12 === 0 ? h('span', { class: 'mi-kn', text: noteName(m) }) : null); noteEls.set(m, e); if (!b) x++; out.push(e); }
    keysEl.replaceChildren(...out.filter(e => !e.classList.contains('black')), ...out.filter(e => e.classList.contains('black')));
  }
  const at = e => { const k = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.mi-k'); if (!k || !keysEl.contains(k)) return null; const r = k.getBoundingClientRect(); return [Number(k.dataset.n), Math.min(1, Math.max(0.05, it.performer.velocity * (0.6 + 0.55 * (e.clientY - r.top) / r.height)))]; }, fingers = new Map();
  keysEl.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); it.wake(); const k = at(e); if (!k) return; keysEl.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId, k[0]); it.performer.press('touch', e.pointerId, ...k); if (e.pointerType !== 'touch') kb.focus(); });
  keysEl.addEventListener('pointermove', e => { if (!fingers.has(e.pointerId)) return; const k = at(e); if (k && k[0] !== fingers.get(e.pointerId)) { fingers.set(e.pointerId, k[0]); it.performer.press('touch', e.pointerId, ...k); } });
  const lift = e => { if (fingers.delete(e.pointerId)) it.performer.release('touch', e.pointerId); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) keysEl.addEventListener(t, lift); keysEl.addEventListener('contextmenu', e => e.preventDefault());
  function wheel(text, spring, put) { const thumb = h('i'), w = h('div', { class: 'mi-wheel', role: 'slider', tabindex: 0, 'aria-label': text, 'aria-valuemin': spring ? -100 : 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, thumb); let v = 0, held = false; const show = () => { thumb.style.top = (spring ? 50 - v * 40 : 90 - v * 80) + '%'; w.setAttribute('aria-valuenow', Math.round(v * 100)); }, set = x => { v = x; put(v); show(); }, from = e => { const r = w.getBoundingClientRect(), t = 1 - (e.clientY - r.top) / r.height; set(spring ? Math.max(-1, Math.min(1, t * 2.4 - 1.2)) : Math.max(0, Math.min(1, t * 1.2 - 0.1))); };
    w.addEventListener('pointerdown', e => { held = true; w.setPointerCapture(e.pointerId); from(e); }); w.addEventListener('pointermove', e => { if (held) from(e); }); const up = () => { if (held) { held = false; if (spring) set(0); } }; w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up); w.addEventListener('keydown', e => { const d = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.key]; if (d) { e.preventDefault(); set(Math.max(spring ? -1 : 0, Math.min(1, v + d))); } }); if (spring) w.addEventListener('blur', () => { if (v) set(0); }); show(); return h('div', { class: 'mi-wh' }, w, h('span', { text })); }
  const octave = h('span', { class: 'mi-oct' }), holdB = btn('Hold', () => it.performer.setHold(!it.performer.hold)), vel = dial('Touch', () => it.performer.velocity, t => it.performer.setVelocity(t), () => String(Math.round(it.performer.velocity * 127)), { def: 0.8 });
  const invite = btn('', () => { kb.focus(); it.wake(); }, { class: 'mi-b mi-invite' });
  const desk = h('footer', { class: 'mi-desk' }, h('div', { class: 'mi-deskbar' }, invite, h('span', { class: 'mi-octs' }, btn('−', () => it.performer.setOctave(it.performer.octave - 1), { 'aria-label': 'An octave lower' }), octave, btn('+', () => it.performer.setOctave(it.performer.octave + 1), { 'aria-label': 'An octave higher' })), holdB, btn('Silence', () => it.panic(), { class: 'mi-b mi-panic' })), h('div', { class: 'mi-manual' }, h('div', { class: 'mi-wheels' }, wheel('Bend', true, v => it.performer.bend('wheel', v)), wheel('Move', false, v => it.performer.wheel('wheel', v)), vel), keysEl), kb.el);

  // ------------------------------------------------------------------ all together
  el.append(head, h('div', { class: 'mi-top' }, shelfEl, eye, macros), tabs, page, desk, toast); root.append(el);
  el.addEventListener('mousedown', e => { if (e.target.closest('input:not(.music-keybed), select, textarea')) return; e.preventDefault(); if (matchMedia('(pointer: fine)').matches) kb.focus(); });     // the piano keeps the focus
  function drawState() {
    const st = it.engine.state; title.textContent = it.patch(part).name; state.textContent = st === 'awake' ? (it.engine.site().enabled ? (it.midi.devices.length ? it.midi.devices.map(d => d.name).join(', ') : 'awake') : 'awake, but the site\u2019s sound is off') : st === 'waking' ? 'waking…' : st === 'failed' ? it.engine.why : 'asleep: touch a key'; state.classList.toggle('bad', st === 'failed');
    invite.textContent = kb.playing ? 'Your keys play' : 'Play with your keys'; invite.setAttribute('aria-pressed', kb.playing); el.classList.toggle('playing', kb.playing);
    octave.textContent = `${noteName(kb.base + 12 * it.performer.octave)}`; holdB.setAttribute('aria-pressed', it.performer.hold); vel.draw(); drawKeys();
    const now = it.performer.notes; notesNow.textContent = now.slice(0, 8).map(noteName).join('  ');
    for (const [k, v] of [['click', s.click], ['arp', s.arp.on]]) { const b = page.querySelector(`[data-is="${k}"]`); if (b) { b.setAttribute('aria-pressed', v); if (k === 'arp') b.textContent = v ? 'On' : 'Off'; } } const go = tab === 'pattern' && page.querySelector('.mi-go'); if (go) { go.textContent = s.playing ? 'Stop' : 'Play'; go.setAttribute('aria-pressed', s.playing); }
  }
  function drawAll() { drawParts(); drawSounds(); drawPage(); redrawAll(); drawState(); drawSite(); }
  listen('change', drawState); listen('focus', drawState); listen('param', m => { if (m.part === part) redraw(m.path); }); listen('patch', () => { drawSounds(); redrawAll(); if (tab === 'sound') drawPage(); drawState(); }); listen('loop', () => { if (tab === 'pattern') drawPage(); }); listen('midi', () => { redrawAll(); drawState(); if (tab === 'control') drawPage(); }); listen('site', () => { drawSite(); drawState(); }); listen('lost', () => tell('The take was lost: the sound stopped.')); listen('state', () => { if (tab === 'control') drawPage(); });
  listen('fired', m => { const e = noteEls.get(m.n), k = m.n; if (!e || m.part === 'drums' && it.patch('keys').kind !== 'drums') return; const c = (lit.get(k) || 0) + (m.on ? 1 : -1); lit.set(k, Math.max(0, c)); e.classList.toggle(m.part === 'keys' ? 'lit' : 'echo', !!m.on); });
  listen('pulse', m => { light?.(m); clock?.(); if (!every && !m.live && drawn) drawEye(); });
  let raf = 0, count = 0; const frame = () => { raf = requestAnimationFrame(frame); if (count++ % every === 0 && !document.hidden && (it.engine.state === 'awake' || drawn)) drawEye(); }; if (every) raf = requestAnimationFrame(frame); offs.push(() => cancelAnimationFrame(raf)); drawEye();
  const ro = new ResizeObserver(() => drawKeys()); ro.observe(keysEl); offs.push(() => ro.disconnect());
  navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; if (!gone) drawKeys(true); }).catch(() => {});
  drawTabs(); drawAll();
  const ready = style(); ready.then(() => { if (!gone) drawKeys(true); });
  return { el, ready, get tab() { return tab; }, show(t) { tab = t; drawTabs(); drawPage(); }, dispose() { gone = true; for (const f of offs) f(); el.remove(); } };
}
/** A plain text of the sound that is set, for anyone who wants to read it. */
export const describe = patch => JSON.stringify(slimPatch(patch), null, 1);
