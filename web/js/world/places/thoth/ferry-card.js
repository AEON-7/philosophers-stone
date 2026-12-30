// THE FEW WORDS OF THE BOAT: the card on which one chooses where it goes (buttons, or a line one writes), and what remains on the glass under way: where to, how long, stop.
// It decides nothing: vessel.js sails.  Keys: B steps on board and opens the card, Esc closes it, and stops the boat when nothing is open.
import { h, glyph } from '../../../ui/hud.js';
import { BERTHS } from './ferry.js';

const clock = s => (s === null ? '' : s < 75 ? `${Math.max(1, Math.round(s / 5) * 5)} seconds` : `${Math.floor(s / 60)} min ${String(Math.round(s % 60 / 10) * 10 % 60).padStart(2, '0')} s`);
const WAYS = [['sphinx', 'The Sphinx', 'the white shore, in the morning'], ['pyramid', 'The Great Pyramid', 'up the canal, to the chambers'], ['landing', 'The landing stage', 'back to the gate and the moon'], ['drift', 'Let it drift', 'a slow round, and home again']];
const typing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };

export function createFerryCard(ctx, V) {
  if (!document.querySelector('link[href="js/world/places/thoth/ferry.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: 'js/world/places/thoth/ferry.css' }));
  const root = document.getElementById('hud'), offs = []; let on = false, lineT = 0, tick = 0;
  const btn = (text, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, text), title = h('h2', { id: 'fy-title', tabindex: '-1', text: 'Thoth’s barque' }), sub = h('p', { class: 'fy-sub' });
  const ways = Object.fromEntries(WAYS.map(([k, t, s]) => [k, h('button', { class: 'fy-way', type: 'button', onclick: () => choose(k) }, h('b', { text: t }), h('i', { text: s }))]));
  const input = h('input', { type: 'text', class: 'fy-say', maxlength: '160', placeholder: 'or say it: “take us to the pyramids”', 'aria-label': 'Say where the boat shall go', autocomplete: 'off' }), said = h('p', { class: 'fy-said', role: 'status', 'aria-live': 'polite' });
  const go = btn('Go on', () => V.goOn(), 'fy-on'), stop = btn('Stop here', () => V.halt(), 'fy-stop'), back = btn('Turn back', () => { if (!V.turnBack()) say('From here we go on.'); }), at = btn('Arrive at once', () => { close(); V.arrive(); }), acts = h('div', { class: 'fy-acts' }, go, stop, back, at), list = h('div', { class: 'fy-ways' }, ...Object.values(ways));
  const card = h('section', { class: 'fy-card panel ui-live', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'fy-title', 'aria-hidden': 'true' }, h('button', { class: 'x', type: 'button', 'aria-label': 'Close', html: glyph('close'), onclick: () => leave() }), title, sub, list, acts, h('form', { class: 'fy-form', onsubmit: ev => { ev.preventDefault(); if (input.value.trim()) { say(V.hear(input.value)); input.value = ''; if (V.wants) setTimeout(close, 1400); } } }, input, btn('Say it', () => {}, 'fy-send')), said);
  card.querySelector('.fy-send').type = 'submit';
  const where = h('span', { class: 'fy-where' }), pillStop = btn('Stop', () => (V.F.asked ? V.goOn() : V.halt()), 'fy-pstop'), pillMore = btn('Chart', () => (on ? leave() : open()), 'fy-more'), bar = h('div', { class: 'fy-bar ui-live', role: 'group', 'aria-label': 'The boat' }, where, pillStop, pillMore), line = h('p', { class: 'fy-line', role: 'status', 'aria-live': 'polite' }), pill = btn('Board the barque', () => open(), 'fy-pill ui-live');
  root.append(card, bar, line, pill);
  const show = (el, yes) => { if (el.hidden === !yes) return; el.hidden = !yes; };
  function say(t) { said.textContent = t || ''; }
  function choose(k) { if (V.sail(k)) { say(''); close(); if (ctx.nav.focused) ctx.nav.release(); } else say('The boat lies there already.'); }
  function fill() {
    const away = V.away, wants = V.wants, F = V.F; sub.textContent = away ? `${F.drifting ? 'Drifting on the river' : 'Under way to ' + BERTHS[F.to].say}${F.stopped ? ', standing still' : V.left !== null ? ', ' + clock(V.left) : ''}.` : wants ? 'Casting off as soon as everybody stands on the deck.' : V.most === 6 ? 'Room for you and six. Whoever is with you comes on board by themselves.' : 'Room for you and four on this machine. Whoever is with you comes on board by themselves.';
    for (const [k, b] of Object.entries(ways)) { b.disabled = k === F.at || away || !!wants; b.classList.toggle('here', k === F.at); } show(list, !away); show(acts, away || !!wants); show(go, away && F.asked); show(stop, !F.asked); show(back, away && !F.returns && !F.drifting); show(at, away);
    const t = wants && !away ? 'Casting off' : away ? (F.stopped ? 'Holding still' : F.drifting ? 'Drifting' : 'To ' + BERTHS[F.to].say) : ''; where.textContent = t + (away && !F.stopped && V.left !== null ? ' · ' + clock(V.left) : ''); pillStop.textContent = F.asked ? 'Go on' : 'Stop'; bar.classList.toggle('on', (away || !!wants) && !on); near();
  }
  let close_ = false; function near() { const h2 = V.place && V.place.active(), s = ctx.nav.state, b = BERTHS[V.parked], yes = !on && !!h2 && V.place.half === b.half && !V.wants && !V.away && (V.aboard || Math.hypot(s.x - b.x, s.z - b.z) < 9) && ctx.nav.mode !== 'oracle' && !ctx.nav.focused, t = V.aboard ? 'Choose a stop' : 'Board the barque'; if (pill.textContent !== t) pill.textContent = t; if (yes !== close_) { close_ = yes; pill.classList.toggle('on', yes); } }
  function open() { if (on) return; if (!V.aboard && !V.wants) { V.board(); } on = true; card.classList.add('on'); card.setAttribute('aria-hidden', 'false'); fill(); title.focus({ preventScroll: true }); }
  function close() { if (!on) return; on = false; card.classList.remove('on'); card.setAttribute('aria-hidden', 'true'); if (card.contains(document.activeElement)) document.activeElement.blur(); say(''); fill(); }
  function leave() { close(); if (String(ctx.nav.focused?.id || '').startsWith('barque') && !String(ctx.nav.focused.id).endsWith('seat')) ctx.nav.release(); }
  card.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); leave(); } else if (ev.target.matches('input, button')) ev.stopPropagation(); }); bar.addEventListener('keydown', ev => { if (ev.key !== 'Escape') ev.stopPropagation(); });
  const key = ev => { if (ev.defaultPrevented || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || typing() || document.body.classList.contains('veiled')) return; if (ev.key === 'b' || ev.key === 'B') { const s = ctx.nav.state, b = BERTHS[V.parked]; if (V.place?.half !== b.half || (!V.aboard && Math.hypot(s.x - b.x, s.z - b.z) > 40)) return; ev.preventDefault(); if (on) leave(); else open(); } };
  window.addEventListener('keydown', key); offs.push(() => window.removeEventListener('keydown', key)); offs.push(ctx.nav.on('focus', th => { if (on && !V.away && !(th && String(th.id || '').startsWith('barque')) && !V.aboard) close(); }));
  V.on('change', fill); V.on('off', () => close()); V.on('came', () => close()); V.on('sight', s => { line.textContent = s.text; line.classList.add('on'); lineT = 7.5; });
  return {
    open, close, get isOpen() { return on; }, card, bar,
    update(t, dt) { if (lineT > 0 && (lineT -= dt) <= 0) line.classList.remove('on'); if ((tick -= dt) <= 0) { tick = 0.4; if (on || V.away || V.wants) fill(); near(); } },
    dispose() { for (const f of offs) f?.(); for (const e of [card, bar, line, pill]) e.remove(); },
  };
}
