// THE VAULT OF THIS WORLD, as the person chooses it (server/library.py, docs/LIBRARY.md), and what the library says while no book stands there yet.
import { h, ask, label, button } from './ui.js';

const many = (n, one, more = one + 's') => (n === 1 ? 'one ' + one : `${n.toLocaleString('en-US')} ${more}`);
/** What the library is made of just now, in one sentence. */
export const holds = v => (v.words ? v.words + (v.kept ? ` ${many(v.kept, 'note')} that this world has written stand${v.kept === 1 ? 's' : ''} there all the same.` : '')
  : !v.own && !v.notes ? 'No note was found there yet: it looks for files that end in .md.' + (v.kept + v.mine ? ` ${many(v.kept + v.mine, 'note')} of this world\u2019s own folder stand${v.kept + v.mine === 1 ? 's' : ''} on the shelves.` : '')
  : v.notes || v.mine || v.kept ? `${[v.notes + v.mine && many(v.notes + v.mine, 'note') + ' of yours', v.kept && many(v.kept, 'note') + ' written by this world'].filter(Boolean).join(' and ')}, on the shelves now.`.replace(/^./, c => c.toUpperCase()) : 'It is empty: the first book writes itself when you talk with somebody.');

/** The page of it. -> { el, save() } */
export function vault(s, v, first) {                                                // first: { tidy } at the first start, where the order of the notes is one more question here
  const own = h('input', { type: 'radio', name: 'vault', value: 'own', checked: v.own }), have = h('input', { type: 'radio', name: 'vault', value: 'have', checked: !v.own });
  const folder = h('input', { class: 'field plain', value: v.folder, placeholder: v.inside ? '/notes' : '~/Documents/My notes', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'The folder with your notes' }), kept = h('input', { type: 'checkbox', checked: v.show_kept }), tidy = h('input', { type: 'checkbox', checked: true });
  const line = h('p', { class: 'st-mist', text: holds(v) }), where = v.graph;
  const field = h('div', {}, label('Where is it?', folder, v.inside ? 'As the container sees it. docs/LIBRARY.md shows the one line that lets a folder in, for reading only.' : 'The whole path. It is only read: nothing is ever written, moved or copied there. What this world keeps goes into a folder of its own beside it.'));
  let mine = v.own; const show = () => { field.hidden = !have.checked; line.hidden = own.checked !== mine; if (have.checked && document.activeElement === have) folder.focus(); }; own.addEventListener('change', show); have.addEventListener('change', show); folder.addEventListener('input', () => { have.checked = true; line.hidden = true; }); show();
  const el = h('div', { class: 'st-form' },
    h('p', { class: 'st-lede', text: 'The Grand Library is made of your memory graph: notes that link to each other. Every note is a book on a shelf, and a link in it opens the next one.' }),
    h('div', { class: 'st-cards' }, h('label', { class: 'st-card' }, own, h('b', { text: 'A new memory graph' }), h('span', { text: 'It starts empty' + (where ? ', in ' + where : ', beside your talks') + '. It fills with linked notes, and you or your agent can add more.' })),
      h('label', { class: 'st-card' }, have, h('b', { text: 'Use one I have' }), h('span', { text: 'An Obsidian vault, or any folder with Markdown files (.md). Nothing in it is changed.' }))), field,
    h('label', { class: 'st-check' }, kept, 'Write my stones, talks and memories as linked notes, into this world\u2019s own folder'), first && h('label', { class: 'st-check' }, tidy, 'At night, link those that belong together; everything can be taken back'), line,
    h('p', { class: 'st-mist', text: 'Only you see the books. A realm that somebody else has made cannot reach them, and an agent at the door only if you allow it there.' }));
  return { el, async save() { if (have.checked && !folder.value.trim()) throw new Error('Name the folder, or take a new one.'); const now = await ask('/x/library/vault', { folder: have.checked ? folder.value.trim() : '', kept: kept.checked }); if (first) await ask('/x/tidy', { tidy: tidy.checked && kept.checked }); line.textContent = holds(now); mine = now.own; show(); return now; } };
}

/** The first page of the catalogue while there is no book at all. */
export function first(d = {}) {
  const v = d.vault || {}, begin = at => import('./begin.js').then(m => m.begin({ again: true, at }));
  return [h('p', { text: 'The shelves are waiting. Two ways lead to the first book:' }),
    h('p', {}, h('b', { text: 'Talk with somebody. ' }), 'The talk stands here afterwards, on the shelf of whoever you spoke with, and every thought you keep of it becomes a book beside it.'),
    h('p', {}, h('b', { text: 'Bring your notes. ' }), v.there === false ? `The folder ${v.path} is not there just now.` : v.own === false ? `No note was found in ${v.path} yet; it looks for files that end in .md.` : `Lay Markdown files into ${v.path || 'the vault of this world'}, or name the folder you have already, for example an Obsidian vault.`),
    h('div', { class: 'rd-first' }, button('Choose the folder', () => begin('Books')))];
}
