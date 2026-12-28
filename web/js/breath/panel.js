// THE FEW WORDS OF THE CIRCLE: the card one chooses from when one has sat down, and what remains while one breathes: a tiny "in, hold, out", a sentence of the guide, a way to end.
// It knows nothing of sound or time; index.js tells it what to show.
import { h, glyph } from '../ui/hud.js';
import { RHYTHMS, LENGTHS } from './score.js';
import { KINDS } from './sound.js';

const pretty = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function createPanel(ctx, { wish, change, begin, end, leave, sit, guides, record = null }) {
  if (!document.querySelector('link[href="js/breath/breath.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: 'js/breath/breath.css' }));
  let on = false, running = false, sayT = 0, noteT = 0, barT = 0, known = '', close = false;
  const pick = (group, value, title, sub, checked, fn, type = 'radio') => { const i = h('input', { type, name: 'br-' + group, value, checked }); i.addEventListener('change', () => fn(value, i.checked)); return h('label', { class: 'br-pick' }, i, h('span', {}, h('b', { text: title }), sub ? h('i', { text: sub }) : null)); };
  const row = (title, id, kids, role = 'radiogroup') => h('div', { class: 'br-row', role, 'aria-labelledby': 'br-' + id }, h('span', { class: 'br-k', id: 'br-' + id, text: title }), h('div', { class: 'br-picks' }, kids));
  const care = h('p', { class: 'br-care' }), select = h('select', { id: 'br-guide', 'aria-label': 'Who guides' }), voice = h('span', { class: 'br-voice' }), go = h('button', { class: 'btn primary br-go', type: 'button', onclick: () => begin() }, 'Begin');
  const caring = () => { const r = RHYTHMS.find(r => r.id === wish.rhythm); care.textContent = `${r && r.note ? r.note + ' ' : ''}If you feel dizzy, let the rhythm go and breathe normally again.`; };
  const kinds = () => { const l = KINDS.map(k => k[0]).filter(k => card.querySelector(`input[name="br-sound"][value="${k}"]`)?.checked); change('kinds', l); };
  const past = h('div', { class: 'br-past' }), title = h('h2', { id: 'br-title', tabindex: '-1', text: 'Breathe with the five' });
  const card = h('section', { class: 'br-card panel ui-live', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'br-title', 'aria-hidden': 'true' },
    h('button', { class: 'x', type: 'button', 'aria-label': 'Stand up', html: glyph('close'), onclick: () => leave() }), h('header', {}, title, h('p', { text: 'Keys 1 to 5, or a touch, sound them.' })),
    row('Rhythm', 'rhythm', RHYTHMS.map(r => pick('rhythm', r.id, r.title, r.says, r.id === wish.rhythm, v => { change('rhythm', v); caring(); }))),
    row('Minutes', 'minutes', LENGTHS.map(m => pick('minutes', String(m), String(m), '', m === wish.minutes, v => change('minutes', +v)))),
    row('Sounds', 'sound', KINDS.map(([k, t]) => pick('sound', k, t, '', wish.kinds.includes(k), kinds, 'checkbox')), 'group'),
    h('div', { class: 'br-row br-who' }, h('label', { class: 'br-k', for: 'br-guide', text: 'Guide' }), h('div', { class: 'br-picks' }, select, voice)),
    h('div', { class: 'br-foot' }, go, care), past);
  const word = h('p', { class: 'br-word', 'aria-hidden': 'true' }), line = h('p', { class: 'br-line', role: 'status', 'aria-live': 'polite' }), note = h('p', { class: 'br-note', role: 'status', 'aria-live': 'polite' });
  const left = h('span', { class: 'br-left' }), bar = h('div', { class: 'br-bar ui-live' }, left, h('button', { class: 'btn', type: 'button', onclick: () => end() }, 'End'));
  const pill = h('button', { class: 'btn br-pill ui-live', type: 'button', onclick: () => sit() }, 'Sit down', h('span', { text: ' among them' })), glass = h('div', { class: 'br-glass' }, note, line, word), root = document.getElementById('hud');
  root.append(card, glass, bar, pill); caring();

  async function fill() {
    const list = await guides.choices().catch(() => []), key = JSON.stringify(list); if (key === known) return; known = key;
    select.replaceChildren(h('option', { value: '', text: 'nobody, in silence' }), ...list.map(g => h('option', { value: g.id, text: g.name }))); if (!list.some(g => g.id === wish.guide)) { if (list.length && wish.guide) change('guide', ''); } select.value = list.some(g => g.id === wish.guide) ? wish.guide : ''; speaks();
  }
  async function speaks() { const id = select.value; voice.textContent = ''; if (!id) return; const v = await ctx.api.voicePersona(id).catch(() => null); if (select.value === id) voice.textContent = v && v.enabled !== false && v.voice ? 'speaks to you' : 'has no voice yet: the words are written'; }
  select.addEventListener('change', () => { change('guide', select.value); speaks(); });
  // the card keeps its keys to itself, but for the five and for Escape (and from its bare title one walks away as from any seat)
  card.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); leave(); } else if (!/^[1-5]$/.test(ev.key) && ev.target.matches('input, select, button')) ev.stopPropagation(); });
  const stir = () => { if (!running) return; bar.classList.add('on'); clearTimeout(barT); barT = setTimeout(() => { if (!bar.contains(document.activeElement)) bar.classList.remove('on'); }, 3200); }; for (const e of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(e, stir, { passive: true });
  const show = (el, t, cls = 'on') => { if (t) el.textContent = t; el.classList.toggle(cls, !!t); };
  /** What the house has kept of his rounds, in two lines; nothing to keep up, nothing to lose. */
  function past_() {
    const r = record && record.now; past.replaceChildren(); if (!r) return; const m = Math.round(r.seconds / 60), days = r.days; past.append(...[h('p', { text: r.rounds ? `You have breathed here ${m < 1 ? 'less than a minute' : m === 1 ? 'one minute' : m + ' minutes'}, on ${days === 1 ? 'one day' : days + ' days'}.` : 'The minutes you breathe here are kept for you alone.' }),
      h('label', { class: 'br-tell' }, (() => { const i = h('input', { type: 'checkbox', checked: r.tell }); i.addEventListener('change', () => record.tell(i.checked).then(past_)); return i; })(), 'The personas may know that I breathed here today'),
      r.rounds ? h('button', { class: 'btn quiet', type: 'button', onclick: () => record.forget().then(past_) }, 'Forget it all') : null].filter(Boolean));
  }

  return {
    open() { if (on || running) return; on = true; card.classList.add('on'); card.setAttribute('aria-hidden', 'false'); fill(); if (record) record.ask().then(past_, () => {}); title.focus({ preventScroll: true }); },
    close() { if (!on) return; on = false; card.classList.remove('on'); card.setAttribute('aria-hidden', 'true'); if (card.contains(document.activeElement)) document.activeElement.blur(); },
    round(is, back = false) { running = is; if (is) { this.close(); stir(); } else { bar.classList.remove('on'); show(line, ''); if (document.activeElement && bar.contains(document.activeElement)) document.activeElement.blur(); if (back) setTimeout(() => { if (back && !running && ctx.nav.focused?.id === 'circle') this.open(); }, 5200); } },
    word(t, act = '') { word.dataset.act = act; show(word, t); }, line(t, who = '') { line.dataset.who = who; show(line, t); }, left(s) { const t = pretty(s) + ' left'; if (left.textContent !== t) left.textContent = t; },
    note(t, ms = 6000) { show(note, t); clearTimeout(noteT); noteT = setTimeout(() => show(note, ''), ms); }, say(t, ms = 2400) { if (running) return; show(line, t); clearTimeout(sayT); sayT = setTimeout(() => { if (!running) show(line, ''); }, ms); },
    near(is) { if (is === close) return; close = is; pill.classList.toggle('on', is); if (!is && document.activeElement === pill) pill.blur(); },
    kept(r) { if (record) record.keep(r).then(past_, () => {}); },
    dispose() { for (const e of ['pointermove', 'pointerdown', 'keydown']) window.removeEventListener(e, stir); clearTimeout(sayT); clearTimeout(noteT); clearTimeout(barT); document.body.classList.remove('breathing'); for (const e of [card, glass, bar, pill]) e.remove(); },
  };
}
