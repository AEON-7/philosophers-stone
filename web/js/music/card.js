// THE CARD OF A RECORDING, beside the console: its name, who plays in the film, how it is cut, then: watch it, make the film, take it home, keep it as a golden disc.  Fetched by play.js when the first
// recording is done.  What is recorded lies on the shelf of this browser (recorder.js, openShelf) from the first moment; nothing is sent anywhere until he keeps it, and then only to his own temple.
//   const K = createCard(ctx, P);   K.show(take | null: the shelf)   K.open   K.close()   K.dispose()
import { h, glyph } from '../ui/hud.js';
import { openShelf, toMidiFile } from './recorder.js';
import { createStage, filmLength } from '../film/stage.js';
import { direct, LOOKS } from '../film/director.js';
import { choose } from '../film/encode.js';
import { discsOf } from './discs.js';
import { coverOf } from './cover.js';
const SIZES = { 720: [1280, 720], 1080: [1920, 1080] }, SLOW = { low: 40, med: 110, high: 160 };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, long = s => (s < 75 ? `${Math.max(5, Math.round(s / 5) * 5)} seconds` : `${Math.round(s / 60)} minutes`).replace(/^1 minutes/, 'one minute'), mb = b => (b >= 1e6 ? (b / 1e6).toFixed(b < 1e7 ? 1 : 0) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' kB');
const file = (title, ext) => (title || 'recording').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60).toLowerCase().replace(/^-*$/, 'recording') + '.' + ext;

export function createCard(ctx, P) {
  const stage = createStage(ctx, P), discs = discsOf(ctx), root = document.getElementById('hud'); let take = null, open = false, gone = false, look = 'calm', seed = 1, size = 720, film = null, stop = null, halt = false, busy = null, shelf = null, kept = null, hung = null, urls = [], perPicture = {};
  try { perPicture = JSON.parse(localStorage.getItem('stone-film-speed')) || {}; } catch (e) { /* private */ }
  const btn = (text, fn, cls = '', more = {}) => h('button', { type: 'button', class: 'mb-b mb-w ' + cls, onclick: fn, ...more }, text), url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; }, free = () => { for (const u of urls) URL.revokeObjectURL(u); urls = []; };
  const box = h('section', { class: 'mb-card panel ui-live', hidden: true, role: 'dialog', 'aria-label': 'Your recording', tabindex: '-1' }), strip = h('div', { class: 'mb-watch ui-live', hidden: true }), said = h('p', { class: 'mb-said', role: 'status', 'aria-live': 'polite' }); root.append(box, strip);
  const say = (t, bad = false) => { said.textContent = t || ''; said.classList.toggle('bad', bad); };
  function shots() {
    const person = !!P.player && ctx.engine.player?.id !== 'off';
    const cuts = direct({ notes: take.notes, seconds: take.seconds, bars: take.performance?.bars }, { look, seed, person });
    // A short take normally gets just a distant establishing shot.
    if (person && cuts.length === 1 && look === 'close') cuts[0].cam = 'desk';
    return cuts;
  }
  const shelfOf = async () => (shelf ||= await openShelf());

  // ---- the picture of the notes: time to the right, pitch up; the cuts of the film as fine lines
  const roll = h('canvas', { class: 'mb-roll', width: 760, height: 96, 'aria-hidden': 'true' });
  function drawRoll(at = null) {
    const g = roll.getContext('2d'), W = roll.width, H = roll.height, all = filmLength(take), x = t => t / all * W, ns = take.notes.filter(n => n.part !== 'drums'), lo = Math.min(48, ...ns.map(n => n.note)) - 2, hi = Math.max(72, ...ns.map(n => n.note)) + 2; g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(214,178,106,.28)'; for (const s of shots()) if (s.at) g.fillRect(x(s.at), 0, 1.5, H); for (const n of ns) { const on = at !== null && at >= n.at + 0.8 && at < n.at + n.dur + 0.8; g.fillStyle = on ? '#fff3cf' : `rgba(240,196,110,${0.45 + 0.55 * n.vel})`; g.fillRect(x(n.at + 0.8), H - (n.note - lo + 1) / (hi - lo + 1) * H, Math.max(2, x(n.dur)), Math.max(2.5, H / (hi - lo + 1) - 0.5)); }
    if (at !== null) { g.fillStyle = '#fff'; g.fillRect(x(at), 0, 2, H); }
  }

  // ---- what stands on the card
  const chips = (label, list, now, pick, more = null) => h('div', { class: 'mb-f' }, h('span', { class: 'mb-n', text: label }), h('div', { class: 'mb-chips', role: 'group', 'aria-label': label }, list.map(([id, text, tip]) => btn(text, () => pick(id), '', { 'aria-pressed': String(id === now), title: tip || text })), more));
  function draw() {
    if (!open || gone) return; if (!take) { drawShelf(); return; } const still = !busy, [w, hh] = SIZES[size], n = Math.round(filmLength(take) * 30), key = `${ctx.engine.tier}-${size}`, ms = perPicture[key] || (SLOW[ctx.engine.tier] || 110) * (size === 1080 ? 1.8 : 1);
    const name = h('input', { class: 'mb-title', type: 'text', maxlength: '80', value: take.title, 'aria-label': 'The name of the piece', onchange: ev => rename(ev.target.value), onkeydown: ev => { ev.stopPropagation(); if (ev.key === 'Enter' || ev.key === 'Escape') { ev.preventDefault(); ev.target.blur(); box.focus(); } } }); name.disabled = !still;
    const parts = [h('header', {}, name, btn('×', () => close(), 'mb-x', { 'aria-label': 'Close and play on (Escape)', title: 'Close and play on (Escape)' })),
      h('p', { class: 'mb-about', text: [clock(take.seconds), Math.round(take.bpm) + ' beats a minute', take.key?.name, take.sounds.join(', ')].filter(Boolean).join('  ·  ') }), roll];
    if (busy) parts.push(h('div', { class: 'mb-go' }, h('div', { class: 'mb-line2' }, h('i')), h('p', { class: 'mb-text', text: busy }), stop ? btn('Stop', () => { halt = true; stop?.(); }) : null));
    else {
      if (take.wav) parts.push(chips('How it is cut', Object.entries(LOOKS).map(([id, l]) => [id, l.name, l.about]), look, id => { look = id; stale(); draw(); }, btn('Cut it another way', () => { seed++; stale(); draw(); say('Another cut. The fine lines show where the picture changes.'); }, 'quiet')), chips('Size', [[720, '1280 × 720'], [1080, '1920 × 1080']], size, id => { size = id; stale(); draw(); }),
        h('div', { class: 'mb-acts' }, btn(h('span', { html: glyph('play') + ' Watch it' }), watch, 'gold'), btn('Make the film', make, 'gold'), h('span', { class: 'mb-about', text: `${n} pictures, about ${long(n * ms / 1000)} here` })));
      if (film) parts.push(h('div', { class: 'mb-done' }, h('video', { controls: true, src: film.url + '#t=2.5', preload: 'metadata', 'aria-label': 'The film' }), h('div', {}, h('a', { class: 'mb-b mb-w gold', href: film.url, download: file(take.title, film.kind), text: `Download the film (${mb(film.blob.size)})` }), h('p', { class: 'mb-about', text: film.words }), h('p', { class: 'mb-about', text: 'Download a copy to keep outside this world.' }))));
      parts.push(h('div', { class: 'mb-acts' }, h('a', { class: 'mb-b mb-w', href: url(take.wav), download: file(take.title, 'wav'), text: `The sound alone (WAV, ${mb(take.wav.size)})` }), h('a', { class: 'mb-b mb-w', href: url(toMidiFile(take)), download: file(take.title, 'mid'), text: 'The notes (MIDI)' })),
        h('div', { class: 'mb-acts' }, kept ? h('span', { class: 'mb-about', text: 'It hangs as a golden disc on the wall of the walk.' }) : btn('Keep it as a golden disc', keep, 'gold'), kept ? (film && film !== hung ? btn('Put this film on the disc', refilm) : null) : h('span', { class: 'mb-about', text: film ? 'with its film' : 'the sound and the notes; make the film first if it is to go with them' })),
        h('footer', { class: 'mb-acts' }, btn('Once more', () => { close(); P.recordAgain(); }), btn('Others', () => { free(); take = null; film = null; say(''); draw(); }), btn('Throw it away', drop, 'quiet')));
    }
    parts.push(said); box.replaceChildren(...parts.filter(Boolean)); drawRoll();
  }
  async function drawShelf() {
    const s = await shelfOf(), all = await s.list(); if (!open || take || gone) return; const room = all.reduce((n, t) => n + t.bytes, 0);
    box.replaceChildren(h('header', {}, h('h3', { text: 'What you have recorded' }), btn('×', () => close(), 'mb-x', { 'aria-label': 'Close and play on (Escape)' })), h('p', { class: 'mb-about', text: all.length ? `${mb(room)} in this browser and nowhere else${s.lasting ? '' : ', and only until the page is closed'}. What you keep as a golden disc lies in your temple.` : 'Nothing yet. Press the red stone in the bar, play, and press it again.' }),
      h('ul', { class: 'mb-shelf' }, all.map(t => h('li', {}, btn(h('span', {}, h('b', { text: t.title }), h('i', { text: `${clock(t.seconds)}, ${new Date(t.made).toLocaleString([], { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` })), async () => { const x = await s.get(t.id); if (x) show(x); }, 'mb-row'), btn('×', async () => { await s.remove(t.id); draw(); }, 'quiet mb-x', { 'aria-label': 'Throw away ' + t.title, title: 'Throw it away' })))), said); box.focus({ preventScroll: true });
  }
  const stale = () => { film = null; };                       // a film that no longer is what the card says is not offered
  function note(text, share) { const p = box.querySelector('.mb-text'), i = box.querySelector('.mb-line2 i'); if (p) p.textContent = text; if (i && share !== undefined) i.style.width = (share * 100).toFixed(1) + '%'; }
  async function during(text, fn) { if (busy) return; busy = text; halt = false; say(''); draw(); try { return await fn(); } catch (e) { console.error('card:', e); say(e?.message || 'That did not work.', true); } finally { busy = null; stop = null; if (!gone) { draw(); box.focus({ preventScroll: true }); } } }

  // ---- what one can do
  async function rename(t) { t = t.replace(/\s+/g, ' ').trim().slice(0, 80); if (!t) return draw(); take.title = t; try { await (await shelfOf()).rename(take.id, t); if (kept) await discs.act({ do: 'name', id: kept, title: t }); } catch (e) { say('The name was not kept: ' + e.message, true); } stale(); draw(); }
  const watch = () => during('Playing it again', async () => {
    if (ctx.engine.player?.loading) { note('Preparing your figure'); await ctx.engine.player.ready; if (gone || !open) return; }
    box.hidden = true; const line = h('i'), what = h('span', { class: 'mb-about' }); strip.replaceChildren(h('div', { class: 'mb-line2' }, line), what, btn('Stop', () => stop?.(true))); strip.hidden = false; strip.querySelector('button').focus();
    try { await new Promise((ok, no) => { stage.watch(take, shots(), { onTime(t, end) { line.style.width = Math.min(100, t / end * 100) + '%'; what.textContent = `${clock(t)} of ${clock(end)}`; }, onEnd: ok }).then(s => { stop = () => s(); }, no); }); } finally { strip.hidden = true; box.hidden = !open; }
  });
  const make = () => during('Preparing', async () => {
    if (ctx.engine.player?.loading) { note('Preparing your figure'); await ctx.engine.player.ready; if (gone || !open) return; }
    const [w, hh] = SIZES[size]; stop = () => {}; draw(); const plan = await choose({ w, h: hh });
    const got = plan ? await stage.make(take, shots(), { w, h: hh, title: take.title, stopped: () => halt || gone, onPicture(n, all, ms) { if (n % 5 === 0 || n === all) note(`Picture ${n} of ${all}${n > 20 ? `, ${long((all - n) * ms / 1000)} more` : ''}`, n / all); } })
      : await (note('This browser cannot write films picture by picture. The hall is recorded while it plays, which takes as long as the piece; keep this window in front.'), stage.record(take, shots(), { onTime: (t, end) => note(`Recording, ${clock(t)} of ${clock(end)}`, t / end) }));
    if (got?.stopped || (halt && !got?.blob)) { say('Stopped. No film was made.'); return; } if (!got?.blob) { say('This browser can make no film here. The sound and the notes can be downloaded.', true); return; }
    if (got.ms) { perPicture[`${ctx.engine.tier}-${size}`] = Math.round(got.ms); try { localStorage.setItem('stone-film-speed', JSON.stringify(perPicture)); } catch (e) { /* private */ } } film = { ...got, url: URL.createObjectURL(got.blob) }; say('The film is ready.');
  });
  const keep = () => during('Drawing the cover', async () => { const c = await coverOf(stage, take, { person: false }); note('Bringing it to your temple'); kept = await discs.keep({ take, film, cover: c.blob, look: film ? look : null }, s => note('Bringing it to your temple', s)); hung = film; say('Kept. It hangs as a golden disc on the wall of the walk.'); });
  const refilm = () => during('Bringing it to your temple', async () => { await discs.film(kept, film, s => note('Bringing it to your temple', s)); hung = film; say('The disc has this film now.'); });
  async function drop() { const s = await shelfOf(); await s.remove(take.id); free(); take = null; film = null; say('Thrown away.'); draw(); }

  // ---- open and closed.  While it is open the keys of the console sleep.
  async function show(t) {
    // The standalone synth names each channel; the hall's tape lists its sounds in order.
    if (t && !Array.isArray(t.sounds)) t = { ...t, sounds: Object.values(t.sounds || {}) };
    open = true; P.bar.el.classList.add('aside'); box.hidden = false; if (film?.url) URL.revokeObjectURL(film.url); free(); film = null; kept = (t?.kept && discs.record(t.kept)?.id) || null; take = t; say(''); draw(); box.focus({ preventScroll: true }); if (!t) return;
    try { await (await shelfOf()).put(t); } catch (e) { say('It could not be put on the shelf of this browser: download it before you leave.', true); }
  }
  function close() { if (!open) return; open = false; P.bar.el.classList.remove('aside'); halt = true; stop?.(true); box.hidden = true; strip.hidden = true; if (film?.url) URL.revokeObjectURL(film.url); free(); film = null; P.refocus(); }
  const keys = ev => { if (!open || ev.key !== 'Escape') return; ev.preventDefault(); ev.stopImmediatePropagation(); if (busy) { halt = true; stop?.(true); } else close(); }; window.addEventListener('keydown', keys, true);
  return { show, close, get open() { return open; }, get busy() { return busy; }, stage, el: box, get film() { return film; }, get take() { return take; }, dispose() { gone = true; close(); window.removeEventListener('keydown', keys, true); shelf?.close(); box.remove(); strip.remove(); } };
}
