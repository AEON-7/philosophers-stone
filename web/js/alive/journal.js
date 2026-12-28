// Her journal, open before him (docs/ALIVE-HOME.md): only the pages she wrote herself in a reply; none yet is said as none yet.
//
//   const book = createBook(ctx)     ctx: { api, hud }        book.open(persona, name)   book.close()   book.isOpen
//
// What stands on a page is letters: textContent only, whatever she wrote.
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, title, go) => { const b = h('button', cls, text); b.type = 'button'; if (title) { b.title = title; b.setAttribute('aria-label', title); } b.addEventListener('click', go); return b; };
export const day = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

export function createBook({ api, host = document.getElementById('hud') || document.body }) {
  let persona = null, name = '', pages = [], at = 0, run = 0, sure = false, from = null;
  const el = h('aside', 'jr'); el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Journal');
  const head = h('header', 'jr-head'), title = h('div', 'jr-name'), sheet = h('article', 'jr-page'), foot = h('footer', 'jr-foot'); sheet.tabIndex = 0;
  head.append(title, btn('jr-x', '×', 'Close the journal', () => ctl.close())); el.append(head, sheet, foot); host.appendChild(el);

  function paint(say = '') {
    sheet.replaceChildren(); foot.replaceChildren(); title.textContent = name + '’s journal';
    if (say) { sheet.append(h('p', 'jr-none', say)); return; }
    const p = pages[at];
    if (!p) { sheet.append(h('p', 'jr-none', name + ' has not written yet.')); return; }
    sheet.append(h('h3', 'jr-t', p.title), h('p', 'jr-d', day(p.at)));
    for (const t of p.text.split(/\n{2,}/)) sheet.append(h('p', 'jr-p', t));
    if (p.shortened) sheet.append(h('p', 'jr-d', 'The page was full here.'));
    sheet.scrollTop = 0;
    const older = btn('wd-b', '‹ Older', '', () => turn(1)), newer = btn('wd-b', 'Newer ›', '', () => turn(-1)); older.disabled = at >= pages.length - 1; newer.disabled = at <= 0;
    foot.append(older, h('span', 'jr-n', `${pages.length - at} of ${pages.length}`), newer, btn('wd-b jr-rm', sure ? 'Really take it out' : 'Take this page out', 'Take this page out of the journal', () => remove(p)));
  }
  const turn = by => { at = Math.max(0, Math.min(pages.length - 1, at + by)); sure = false; paint(); };
  async function remove(p) {
    if (!sure) { sure = true; paint(); foot.querySelector('.jr-rm').focus(); return; }
    const mine = run; sure = false;
    try { const r = await api.x.unwrite(persona, p.id); if (mine !== run) return; pages = r.pages || []; at = Math.min(at, Math.max(0, pages.length - 1)); paint(); }
    catch (e) { if (mine === run) { paint(); foot.append(h('span', 'jr-n', 'It could not be taken out just now.')); } }
  }
  const key = e => {
    if (el.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); ctl.close(); }
    else if (el.contains(document.activeElement) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.stopImmediatePropagation(); e.preventDefault(); turn(e.key === 'ArrowLeft' ? 1 : -1); }
  };
  window.addEventListener('keydown', key, true);
  const ctl = {
    el,
    async open(p, called) {
      const mine = ++run; if (el.hidden) from = document.activeElement;
      persona = p; name = called || p.charAt(0).toUpperCase() + p.slice(1); pages = []; at = 0; sure = false; el.hidden = false; paint('…'); sheet.focus({ preventScroll: true });
      const got = await api.x.journal(p); if (mine !== run) return;
      if (!got) { paint('The journal does not open just now.'); return; }
      pages = got.pages || []; paint();
    },
    close() { ++run; if (el.hidden) return; el.hidden = true; pages = []; sheet.replaceChildren(); try { from && from.focus && from.focus({ preventScroll: true }); } catch (e) { /* gone */ } },
    get isOpen() { return !el.hidden; },
  };
  return ctl;
}
