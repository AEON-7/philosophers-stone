// THE ORDER OF THE NOTES (server/tidy.py, docs/LIBRARY.md): what the nights have linked, what would be done with the person's own notes, and the way back.
import { h, ask, button, during } from './ui.js';

const when = at => new Date(at * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const NAME = { tie: ['link', 'links between what belongs together'], link: ['link in a note of yours', 'links in notes of yours'], mend: ['link mended', 'links mended'], tag: ['tag', 'tags in one spelling'], copy: ['copy', 'copies that lead on'] };
const STATE = { back: 'taken back', left: 'left as you have it: you changed the same lines since', gone: 'the note is not there any more', 'changed meanwhile': 'not done: you had just changed it', 'not done': 'not done' };
const sums = cs => Object.entries(cs.reduce((n, c) => ({ ...n, [c.kind]: (n[c.kind] || 0) + 1 }), {})).map(([k, n]) => `${n} ${NAME[k][n === 1 ? 0 : 1]}`).join(', ');

export function orderPart(s, d) {
  const el = h('section', { class: 'st-order' }), show = h('div', {});
  const set = (e, body) => during(s, e, async () => { draw(await ask('/x/tidy', body)); });
  const lines = rows => h('div', { class: 'st-diff' }, rows.map(([m, t]) => h('p', { class: m === '+' ? 'in' : m === '-' ? 'out' : '' }, t || '…')));
  let wanted = null;

  function draw(n) {
    d = n;
    const tidy = h('input', { type: 'checkbox', checked: n.tidy, onchange: e => { set(e.target, { tidy: e.target.checked }); } }), mine = h('input', { type: 'checkbox', checked: n.tidy_mine, onchange: e => { set(e.target, { tidy_mine: e.target.checked }); } });
    const nights = n.nights.filter(x => x.changes.length), done = x => x.changes.filter(c => c.state === 'done');
    const change = (x, c) => h('li', {}, h('b', { text: c.kind === 'tie' ? `“${c.title}” and “${c.to}”` : c.title }), h('small', { text: c.why + (c.state === 'done' ? '' : ` (${STATE[c.state] || c.state})`) }), c.rows.length > 0 && lines(c.rows), c.state === 'done' && h('div', { class: 'st-acts' }, button('Take this back', e => during(s, e.currentTarget, async () => { back(await ask('/x/tidy/back', { night: x.id, key: c.key })); }), 'quiet')));
    el.replaceChildren(...[
      h('h3', { class: 'st-h', text: 'Their order' }), h('p', { class: 'st-mist', text: 'At night, what belongs together is linked: a stone with an earlier talk, a talk with a note of yours. Plain rules do it, on this computer; your model is not asked. Everything can be taken back.' }),
      h('label', { class: 'st-check' }, tidy, 'At night, link what belongs together'), n.tidy && !n.kept && h('p', { class: 'st-why', text: 'It needs the linked notes above, and those are switched off.' }),
      n.tidy && h('div', { class: 'st-nav' }, h('span', { class: 'st-mist grow', text: n.ties ? `${n.ties} ${n.ties === 1 ? 'link is' : 'links are'} there now.` : 'No link yet.' }), button('Do it now', e => during(s, e.currentTarget, async () => { const was = d.nights.length; draw(await ask('/x/tidy/night', {})); s.say(d.nights.length > was ? '' : 'Nothing more belongs together just now.'); }))),
      h('label', { class: 'st-check' }, mine, 'Tidy the notes I have put into data/vault myself, too'), h('p', { class: 'st-mist', text: `${n.tidy_mine ? 'Two notes with the same words wait for you all the same; nothing is merged by itself.' : 'As long as this is off, not one of them is changed. You can look at what would be done, and press what you like.'} A folder of your own that you named above is never written to.` }),
      h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), button('Show me what would be done', e => during(s, e.currentTarget, async () => { wanted = await ask('/x/tidy/look'); offer(); }))), show,
      nights.length > 0 && h('h3', { class: 'st-h', text: 'What was done' }),
      ...nights.map((x, i) => h('details', { class: 'st-one' }, h('summary', { text: `${when(x.at)}: ${sums(x.changes)}${x.how === 'hand' ? ', by your hand' : ''}` }), done(x).length > 0 && h('div', { class: 'st-acts' }, button('Take all of it back', e => during(s, e.currentTarget, async () => { back(await ask('/x/tidy/back', { night: x.id })); }), 'quiet'), i > 0 && button('Take back everything since then', e => during(s, e.currentTarget, async () => { back(await ask('/x/tidy/back', { since: x.id })); }), 'quiet')), h('ul', { class: 'st-stones' }, x.changes.map(c => change(x, c))), x.n > x.changes.length && h('small', { text: `and ${x.n - x.changes.length} more` })))].filter(Boolean));
  }
  const back = n => { draw(n); s.say(n.left?.length ? `Taken back. ${n.left.length === 1 ? 'One note was' : n.left.length + ' notes were'} left as you have ${n.left.length === 1 ? 'it' : 'them'}, because you changed the same lines since.` : 'Taken back. It is not done again.'); };
  function offer() {
    const rows = wanted.wanted, press = (act, keys) => e => during(s, e.currentTarget, async () => { const n = await ask('/x/tidy/' + act, { keys }); wanted = await ask('/x/tidy/look'); draw(n); offer(); });
    show.replaceChildren(...(rows.length ? [h('ul', { class: 'st-stones' }, rows.slice(0, 60).map(c => h('li', {}, h('b', { text: c.title }), h('small', { text: `${c.where} · ${c.why}` }), lines(c.rows), h('div', { class: 'st-acts' }, button('Do it', press('do', [c.key])), button('Not this', press('no', [c.key]), 'quiet'))))),
      rows.length > 1 && h('div', { class: 'st-nav' }, h('span', { class: 'st-mist grow', text: wanted.n > 60 ? `${wanted.n} in all; the first 60 are shown.` : '' }), button(`Do all ${wanted.n > rows.length ? rows.length : wanted.n}`, press('do', rows.map(c => c.key)), 'primary'))].filter(Boolean) : [h('p', { class: 'st-mist', text: 'Nothing. The notes of yours in data/vault are in order, or there are none yet.' })]));
  }
  draw(d); return el;
}
