// DREAMS: at night a persona turns the day over, writes down what to remember and questions the stones (server/dream.py, docs/STONES.md).
// Here they are switched on, read, and begun by hand; and here one reads and changes what they remember.
import { h, ask, button, during } from './ui.js';
import { who } from './keep.js';
import { card } from './sparks.js';
import { piece } from './art.js';

const when = at => new Date(at * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function dreamsPage(ctx, s, page, people, here) {
  const [d, art, waiting] = await Promise.all([ask('/x/dreams'), ask('/x/art').then(r => new Map(r.pieces.map(x => [x.id, x]))), ask('/x/sparks').then(r => new Map(r.sparks.map(x => [x.id, x])))]), names = l => l.map(p => who(people, p)).join(', ');
  const set = (el, body) => during(s, el, async () => { await ask('/x/dreams', body); });
  const night = h('input', { type: 'checkbox', checked: d.at_night, onchange: e => { set(e.target, { at_night: e.target.checked }); } }), memory = h('input', { type: 'checkbox', checked: d.memory, onchange: e => { set(e.target, { memory: e.target.checked }); } }), recall = h('input', { type: 'checkbox', checked: d.recall, onchange: e => { set(e.target, { recall: e.target.checked }); } });
  const last = new Set(Object.keys(d.pages).map(p => d.dreams.find(x => x.persona === p && typeof x.memory_was === 'string')?.id)), page_ = x => during(s, document.activeElement?.tagName === 'BUTTON' ? document.activeElement : go, async () => { await ask('/x/dreams/page-back', { id: x.id }); await dreamsPage(ctx, s, page, people, here); s.say(x.page_back ? 'The page of that dream is there again.' : 'Their page is as it was before that dream.'); });
  const hour = h('select', { class: 'field plain st-hour', 'aria-label': 'After which hour', onchange: e => { set(e.target, { hour: Number(e.target.value) }); } }, [...Array(24)].map((_, i) => h('option', { value: i, text: `${String(i).padStart(2, '0')}:00`, selected: i === d.hour })));
  const busy = Object.entries(d.now), go = button('Let them dream now', e => during(s, e.currentTarget, async () => { await ask('/x/dreams/begin', {}); await dreamsPage(ctx, s, page, people, here); }), d.due.length ? 'primary' : ''); go.disabled = !d.due.length || !!busy.length;
  const about = d.dreams.filter(x => x.state === 'done' || x.error).slice(0, 20);
  page.replaceChildren(
    h('p', { class: 'st-lede', text: 'When you sleep, they turn the day over: they look for what belongs together, for the thought behind the thoughts, and for what speaks against your stones. What they find is held out to you. Nothing is kept without you.' }),
    h('div', { class: 'st-night' }, h('div', { class: 'st-row' }, h('label', { class: 'st-check' }, night, 'Let them dream every night after'), hour),
    h('p', { class: 'st-mist', text: `Only whoever you talked with, and each asks your model twice. The clock of your world says ${d.clock}.` }),
    busy.length ? h('div', { class: 'st-asleep', role: 'status' }, busy.map(([p, what]) => h('p', {}, h('i'), `${who(people, p)}: ${what}…`)))
      : h('div', { class: 'st-nav' }, h('span', { class: 'st-mist grow', text: d.due.length ? `${names(d.due)} ${d.due.length === 1 ? 'has' : 'have'} something to dream about.` : 'Nobody has anything new to dream about.' }), go)),
    h('ul', { class: 'st-stones' }, about.map((x, i) => {
      const found = x.sparks.map(id => waiting.get(id)).filter(Boolean);
      return h('li', { class: i ? '' : 'first' }, h('small', { text: `${who(people, x.persona)} · ${when(x.at)}` + (x.by ? ` · dreamed with ${x.by}` : '') }), h('p', { class: 'st-dream', text: x.state === 'done' ? x.words : `The dream broke off. ${x.error}` }), x.art && art.has(x.art) && piece(art.get(x.art), people, { say: s.say }), last.has(x.id) && h('div', { class: 'st-acts' }, button(x.page_back ? 'Give them the memory page of this dream again' : 'Put their memory page back to before this dream', () => page_(x), 'quiet')),
        x.sparks.length > 0 && !found.length && h('small', { text: `${x.sparks.length} ${x.sparks.length === 1 ? 'thought was' : 'thoughts were'} held out. You have decided.` }), h('div', { class: 'st-sparks' }, found.map(k => card(ctx, k, people, { say: s.say }))));
    })),
    h('h3', { class: 'st-h', text: 'What they remember' }), h('label', { class: 'st-check' }, memory, 'A dream writes a page of what to remember, and they know it in every talk'),
    h('label', { class: 'st-check' }, recall, 'In a talk they also look up what you have said to each other before'),
    ...Object.entries(d.pages).map(([p, text]) => {
      const f = h('textarea', { class: 'field plain', rows: Math.min(14, 3 + text.split('\n').length), maxlength: 6000, 'aria-label': `What ${who(people, p)} remembers`, placeholder: 'Nothing yet.' }); f.value = text;
      return h('details', {}, h('summary', { text: `${who(people, p)}: ${text ? text.split('\n').length + ' lines' : 'nothing yet'}` }), f, h('div', { class: 'st-nav' }, h('small', { class: 'grow', text: 'It is yours to read, to correct and to empty.' }), button('Save', e => during(s, e.currentTarget, async () => { await ask('/x/memory/' + p, { text: f.value }); s.say('It is written.'); }))));
    }));
  if (busy.length) { await wait(1500); if (page.isConnected && here()) await dreamsPage(ctx, s, page, people, here); if (!Object.keys((await ask('/x/dreams')).now).length) dispatchEvent(new CustomEvent('stone-sparks')); }
}
