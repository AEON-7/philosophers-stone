// THE OPEN BOOK AND THE CATALOGUE of the Grand Library (docs/LIBRARY.md).  world/places/library/vault.js loads it.
//   const r = createReader(ctx, { api, lib(), nameOf(who), onOpen(id), onShelf(id), onClose() })      r.open(id)   r.catalogue(who?)   r.close()   r.fresh()   r.dispose()
// It lies at the right of the window and leaves the shelves in sight.  A link opens the next book; "Back" goes the way he came.  Titles and texts live in this window only.
import { page } from './entry-text.js';
import { first } from '../stone/books.js';

const day = at => new Date(at * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), WORDS = { moc: 'map', 'corpus-note': 'page of a work' }, nice = s => WORDS[s] || String(s || '').replace(/[-_]+/g, ' ');
const FEW = 60;

export function createReader(ctx, { api, lib, nameOf, onOpen, onShelf, onClose }) {
  const ui = ctx.hud.ui, { h } = ui; { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'js/ui/reader.css'; document.head.appendChild(l); }
  const body = h('div', { class: 'rd-body', tabindex: '-1' }), backB = h('button', { class: 'rd-b', type: 'button', text: 'Back', onclick: () => back() }), listB = h('button', { class: 'rd-b', type: 'button', text: 'Catalogue', onclick: () => catalogue() });
  const shelfB = h('button', { class: 'rd-b', type: 'button', text: 'To its shelf', onclick: () => onShelf(now.id) }), shut = h('button', { class: 'rd-b rd-x', type: 'button', 'aria-label': 'Close the book', text: '✕', onclick: () => close() });
  const el = h('aside', { class: 'rd ui-live', role: 'dialog', 'aria-label': 'The open book', hidden: '' }, h('div', { class: 'rd-bar' }, backB, listB, shelfB, shut), body); el.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
  (document.getElementById('hud') || document.body).appendChild(el);
  let now = null, trail = [], turn = 0, returned = null;            // now: { id } or { list: who | '' , q }, and how far he had read

  const keep = () => { if (now) now.top = body.scrollTop; };
  function show(view, again) {
    if (el.hidden) { returned = document.activeElement; el.hidden = false; requestAnimationFrame(() => el.classList.add('on')); ui.pushLayer({ name: 'reader', el, close: () => close() }); document.body.classList.add('reading'); }
    keep(); if (now && !again && (now.id !== view.id || now.list !== view.list)) { trail.push(now); if (trail.length > 60) trail.shift(); } now = view; backB.disabled = !trail.length; shelfB.hidden = !view.id; listB.hidden = view.list === '';
  }
  function back() { const v = trail.pop(); if (!v) return; if (v.id) open(v.id, v); else catalogue(v.list, v); }
  function close() { if (el.hidden) return; keep(); turn++; el.classList.remove('on'); el.hidden = true; ui.popLayer('reader'); document.body.classList.remove('reading'); now = null; trail = []; onClose(); try { returned?.focus?.({ preventScroll: true }); } catch (e) { /* it is gone */ } }

  /* ------------------------------------------------------------------ a book */
  const chip = (b, extra) => h('button', { class: 'rd-row', type: 'button', onclick: () => open(b[0]) }, h('span', { class: 'rd-t', text: b[1] }), h('small', { text: extra || `${nameOf(b[2])} · ${nice(b[3])}` }));
  async function open(id, was = null) {
    const my = ++turn; show(was || { id }, !!was); body.setAttribute('aria-busy', 'true'); let d;
    try { d = await api.book(id); } catch (e) { if (my !== turn) return; body.replaceChildren(h('p', { class: 'rd-none', text: e.status === 404 ? 'This book is not in the vault any more.' : 'The book does not open just now. Try it again in a moment.' })); body.removeAttribute('aria-busy'); return; }
    if (my !== turn) return; ui.ls.set('empyrean-library-last', id); const met = new Set();
    const link = (to, words) => { const l = d.leads[to]; if (!l) return h('span', { class: 'rd-gone', title: 'No book of this name stands in the library', text: words }); met.add(l[0]); return h('button', { class: 'rd-link', type: 'button', title: l[1], text: words, onclick: () => open(l[0]) }); };
    const picture = (to, words) => (d.pics[to] ? h('img', { class: 'rd-pic', src: api.picture(d.pics[to]), alt: /\.\w{2,4}$/.test(words) ? '' : words, loading: 'lazy' }) : null);
    const text = page(h, d.text, { link, picture }), first = text[0]; if (first && /^H3$/.test(first.tagName) && first.textContent.trim().toLowerCase() === d.title.trim().toLowerCase()) text.shift();       // the title stands above already
    const on = Object.values(d.leads).filter((l, i, a) => !met.has(l[0]) && a.findIndex(x => x[0] === l[0]) === i), turnTo = (b, words, cls) => (b ? h('button', { class: 'rd-turn ' + cls, type: 'button', title: b[1], onclick: () => open(b[0]) }, h('small', { text: words }), h('span', { text: b[1] })) : h('span'));
    body.replaceChildren(...[
      h('p', { class: 'rd-of', text: [nameOf(d.who), nice(d.kind), day(d.at)].join(' · ') }), h('h2', { class: 'rd-title', text: d.title }),
      d.set ? h('p', { class: 'rd-set', text: `${d.set.name}, part ${d.set.n} of ${d.set.of}` }) : null, h('div', { class: 'rd-text' }, text), text.length ? null : h('p', { class: 'rd-none', text: 'Nothing is written in this note yet.' }), d.cut ? h('p', { class: 'rd-none', text: 'It goes on; only its first part is shown here.' }) : null,
      d.before || d.after ? h('div', { class: 'rd-turns' }, turnTo(d.before, 'The part before', 'l'), turnTo(d.after, 'The part after', 'r')) : null,
      on.length ? h('section', {}, h('h3', { text: 'It belongs with' }), on.slice(0, 24).map(b => chip(b))) : null,
      d.back.length ? h('section', {}, h('h3', { text: d.backs === 1 ? 'One book speaks of it' : `${d.backs} books speak of it` }), few(d.back, b => chip(b), 8)) : null,
      d.tags.length ? h('p', { class: 'rd-tags', text: d.tags.map(nice).join(' · ') }) : null].filter(Boolean));
    body.removeAttribute('aria-busy'); body.scrollTop = was?.top || 0; if (!el.contains(document.activeElement)) body.focus({ preventScroll: true }); onOpen(id);
  }
  /** A long list in pieces: more of it on a press. */
  function few(list, make, n = FEW) { const box = h('div', { class: 'rd-list' }); let i = 0; const more = h('button', { class: 'rd-more', type: 'button', onclick: () => add() }); function add() { more.remove(); box.append(...list.slice(i, i + n).map(make)); i += n; if (i < list.length) { more.textContent = `Show more (${(list.length - i).toLocaleString('en-US')})`; box.append(more); } } add(); return box; }

  /* ------------------------------------------------------------------ the catalogue */
  const asRow = b => [b.id, b.title, b.who, b.kind];
  function catalogue(who = '', was = null) {
    const my = ++turn, L = lib(), view = was || { list: who, q: '' }; show(view, !!was); onOpen('');
    const found = h('div', { class: 'rd-found' }), field = h('input', { class: 'rd-q', type: 'search', placeholder: who ? `Search in ${nameOf(who)}` : 'Search every title and every page', 'aria-label': 'Search the library', maxlength: 200 }); field.value = view.q; let wait = 0, asked = 0;
    const mine = who ? L.books.filter(b => b.who === who) : L.books;
    function groups(l) {                                                                 // a persona's books: what they remember first, then the works as sets
      const by = new Map(); for (const b of l) { const k = b.set || nice(b.part || b.kind); let g = by.get(k); if (!g) by.set(k, g = { name: k, set: !!b.set, l: [] }); g.l.push(b); }
      return [...by.values()].sort((a, b) => a.set - b.set || a.name.localeCompare(b.name)).map(g => { g.l.sort((a, b) => (g.set ? a.vol - b.vol : b.at - a.at)); const d = h('details', { class: 'rd-group' }, h('summary', {}, h('span', { text: g.name }), h('small', { text: g.l.length.toLocaleString('en-US') }))); d.addEventListener('toggle', () => { if (d.open && d.children.length < 2) d.append(few(g.l, b => chip(asRow(b), g.set ? `part ${b.vol}` : day(b.at)))); }); return d; });
    }
    function rest() {
      if (!L.books.length) { field.hidden = true; found.replaceChildren(...first(L)); return; }
      if (who) { found.replaceChildren(...groups(mine)); return; }
      const count = new Map(); for (const b of L.books) count.set(b.who, (count.get(b.who) || 0) + 1); const newest = L.books.filter(b => !b.set).sort((a, b) => b.at - a.at).slice(0, 8);
      found.replaceChildren(h('h3', { text: 'New on the shelves' }), h('div', { class: 'rd-list' }, newest.map(b => chip(asRow(b), `${nameOf(b.who)} · ${nice(b.kind)} · ${day(b.at)}`))), h('h3', { text: 'The shelves' }),
        h('div', { class: 'rd-who' }, [...count].sort((a, b) => (b[0][0] === '*') - (a[0][0] === '*') || nameOf(a[0]).localeCompare(nameOf(b[0]))).map(([w, n]) => h('button', { type: 'button', onclick: () => catalogue(w) }, h('span', { text: nameOf(w) }), h('small', { text: n.toLocaleString('en-US') })))));
    }
    async function seek() {
      const q = field.value.trim(), n = ++asked; view.q = field.value; if (q.length < 2) { rest(); return; } found.setAttribute('aria-busy', 'true'); let l;
      try { l = (await api.find(q)).books; } catch (e) { l = null; } if (n !== asked || my !== turn) return; found.removeAttribute('aria-busy'); if (who && l) l = l.filter(b => b[2] === who);
      found.replaceChildren(l === null ? h('p', { class: 'rd-none', text: 'The search does not answer just now.' }) : l.length ? h('div', { class: 'rd-list' }, l.map(b => { const c = chip(b); if (b[4]) c.append(h('i', { text: '… ' + b[4] + ' …' })); return c; })) : h('p', { class: 'rd-none', text: 'No book holds all of these words.' }));
    }
    field.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(seek, 260); });
    body.replaceChildren(h('p', { class: 'rd-of', text: who ? 'One shelf of the Grand Library' : 'The Grand Library' }), h('h2', { class: 'rd-title', text: who ? nameOf(who) : 'The Catalogue' }), h('p', { class: 'rd-set', text: mine.length ? `${mine.length.toLocaleString('en-US')} ${mine.length === 1 ? 'book' : 'books'}${who ? '' : `, ${L.who.length} ${L.who.length === 1 ? 'shelf' : 'shelves'}`}` : '' }), field, found);
    if (view.q) seek(); else rest(); body.scrollTop = was?.top || 0; if (!matchMedia('(pointer: coarse)').matches) field.focus({ preventScroll: true });
  }
  return { open, catalogue, close, back, el, get now() { return now; }, get isOpen() { return !el.hidden; }, fresh() { if (now && now.list !== undefined && !now.q) catalogue(now.list, { ...now, top: body.scrollTop }); }, dispose() { close(); el.remove(); } };
}
