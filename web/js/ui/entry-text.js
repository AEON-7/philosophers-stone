// AN ENTRY OF THE VAULT AS A PAGE.  Reads the marks of an Obsidian note and makes elements of them, every word as text: nothing of an entry is ever taken for HTML.
//   page(h, text, { link(target, words) -> element, picture(target, words) -> element | null })     h: ui's element maker
const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+-]*)/, ITEM = /^(\s*)([-*+]|\d{1,4}[.)])\s+(.*)$/, RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/, HEAD = /^(#{1,6})\s+(.*?)\s*#*\s*$/, ROW = /^\s*\|.*\|\s*$/, BAR = /^\s*\|?[\s:|-]+\|?\s*$/;
const INLINE = new RegExp([
  '(?<code>`+)(?<c>.+?)\\k<code>', '(?<pic>!?)\\[\\[(?<to>[^\\[\\]\\n|#]*)(?<sec>#[^\\[\\]\\n|]*)?(?:\\\\?\\|(?<as>[^\\[\\]\\n]*))?\\]\\]', '(?<img>!?)\\[(?<t>[^\\]\\n]*)\\]\\(<?(?<url>[^()\\s<>]+(?:\\([^()\\s]*\\))?)>?(?:\\s+"[^"]*")?\\)',
  '(?<web>https?:\\/\\/[^\\s<>()\\[\\]"\']+[^\\s<>()\\[\\]"\'.,;:!?])', '\\*\\*(?<b>(?=\\S).+?\\S??)\\*\\*', '__(?<b2>(?=\\S).+?)__(?!\\w)', '~~(?<s>.+?)~~', '==(?<m>.+?)==', '\\*(?<i>(?=[^\\s*]).*?[^\\s*])\\*', '(?<![\\w_])_(?<i2>(?=[^\\s_]).*?[^\\s_])_(?!\\w)', '(?<br><br\\s*\\/?>)', '\\\\(?<esc>[\\\\`*_{}\\[\\]()#+.!|~<>%=-])'].join('|'), 'g');

export function inline(h, text, o, into = []) {
  let at = 0; for (const m of text.matchAll(INLINE)) {
    if (m.index > at) into.push(text.slice(at, m.index)); at = m.index + m[0].length; const g = m.groups;
    if (g.code) into.push(h('code', { text: g.c.trim() || g.c }));
    else if (g.to !== undefined) { const to = g.to.replace(/\\$/, '').trim(), as = (g.as || '').trim() || (to ? to.split('/').pop() + (g.sec && g.sec.length > 1 ? ' › ' + g.sec.slice(1) : '') : (g.sec || '').slice(1)); into.push((g.pic && o.picture(to, as)) || (to ? o.link(to, as) : h('span', { text: as }))); }
    else if (g.url !== undefined) into.push(address(h, g.url, g.t, !!g.img, o)); else if (g.web) into.push(address(h, g.web, g.web.replace(/^https?:\/\/(www\.)?/, ''), false, o));
    else if (g.b || g.b2) into.push(h('strong', {}, inline(h, g.b || g.b2, o))); else if (g.s) into.push(h('s', {}, inline(h, g.s, o))); else if (g.m) into.push(h('mark', {}, inline(h, g.m, o))); else if (g.i || g.i2) into.push(h('em', {}, inline(h, g.i || g.i2, o)));
    else if (g.br) into.push(h('br')); else if (g.esc) into.push(g.esc); else into.push(m[0]);
  }
  if (at < text.length) into.push(text.slice(at)); return into;
}
function address(h, url, words, img, o) {
  if (/^https?:\/\//i.test(url)) return h('a', { class: 'rd-out', href: url, target: '_blank', rel: 'noopener noreferrer', text: words || url });      // a picture from the net is not fetched: it would tell the net what he reads
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return h('span', { text: words || url }); let u = url.split('#')[0]; try { u = decodeURI(u); } catch (e) { /* as it stands */ }
  if (img) return o.picture(url, words) || h('span', { class: 'rd-gone', text: words || u }); return u ? o.link(url.split('#')[0], words || u.split('/').pop().replace(/\.md$/i, '')) : h('span', { text: words });
}

export function page(h, text, o) {
  const L = String(text || '').replace(/\r\n?/g, '\n').replace(/%%[\s\S]*?%%/g, '').replace(/<!--[\s\S]*?-->/g, '').split('\n'); return blocks(h, L, o, 0);
}
function blocks(h, L, o, deep) {
  const out = []; let i = 0; const para = [];
  const flush = () => { if (para.length) { const kids = []; para.forEach((l, k) => { if (k) kids.push(/ {2,}$|\\$/.test(para[k - 1]) ? h('br') : ' '); inline(h, l.replace(/\\$/, '').trim(), o, kids); }); out.push(h('p', {}, kids)); para.length = 0; } };
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { flush(); i++; continue; }
    if ((m = FENCE.exec(l))) { flush(); const end = m[1], body = []; i++; while (i < L.length && !L[i].trim().startsWith(end)) body.push(L[i++]); i++; out.push(h('pre', {}, h('code', { text: body.join('\n') }))); continue; }
    if (/^\s*\$\$/.test(l)) { flush(); const body = [l.replace(/^\s*\$\$/, '')]; if (!/\$\$\s*$/.test(body[0])) { i++; while (i < L.length && !/\$\$/.test(L[i])) body.push(L[i++]); if (i < L.length) body.push(L[i]); } i++; out.push(h('pre', { class: 'rd-math' }, h('code', { text: body.join('\n').replace(/\$\$\s*$/, '').trim() }))); continue; }
    if ((m = HEAD.exec(l))) { flush(); out.push(h('h' + Math.min(6, m[1].length + 2), {}, inline(h, m[2], o))); i++; continue; }
    if (RULE.test(l)) { flush(); out.push(h('hr')); i++; continue; }
    if (/^\s*>/.test(l) && deep < 6) { flush(); const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, '')); const c = /^\[!([\w-]+)\][+-]?\s*(.*)$/.exec(q[0] || ''); if (c) q.shift(); out.push(h('blockquote', c ? { class: 'rd-note' } : {}, c ? h('p', { class: 'rd-note-h' }, inline(h, c[2] || c[1][0].toUpperCase() + c[1].slice(1), o)) : null, blocks(h, q, o, deep + 1))); continue; }
    if (ROW.test(l) && i + 1 < L.length && BAR.test(L[i + 1]) && L[i + 1].includes('-')) {
      flush(); const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|(?![^[]*\]\])/).map(c => c.trim()), top = cells(l), rows = []; i += 2; while (i < L.length && ROW.test(L[i])) rows.push(cells(L[i++]));
      out.push(h('div', { class: 'rd-table' }, h('table', {}, h('thead', {}, h('tr', {}, top.map(c => h('th', {}, inline(h, c, o))))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, inline(h, c, o))))))))); continue;
    }
    if ((m = ITEM.exec(l)) && deep < 8) {
      flush(); const items = [], num = /\d/.test(m[2]), base = m[1].replace(/\t/g, '    ').length; let start = num ? parseInt(m[2], 10) : 0;
      while (i < L.length) {
        const n = ITEM.exec(L[i]), ind = (/^\s*/.exec(L[i])[0]).replace(/\t/g, '    ').length;
        if (n && ind <= base + 1) { if (/\d/.test(n[2]) !== num || ind < base) break; items.push(Object.assign([n[3]], { no: num ? parseInt(n[2], 10) : 0 })); i++; } else if (items.length && L[i].trim() && (ind > base + 1 || (!n && L[i - 1].trim() && !HEAD.test(L[i]) && !FENCE.test(L[i]) && !/^\s*>/.test(L[i])))) items[items.length - 1].push(L[i++].replace(/\t/g, '    ').slice(Math.min(ind, base + 2)));
        else if (!L[i].trim() && i + 1 < L.length && (/^\s{2,}\S/.test(L[i + 1]) && (/^\s*/.exec(L[i + 1])[0]).length > base || ((ITEM.exec(L[i + 1]) || [])[1] ?? '-').length === base && /\d/.test((ITEM.exec(L[i + 1]) || [])[2]) === num)) { if (items.length) items[items.length - 1].push(''); i++; } else break;
      }
      if (!items.length) { para.push(l); i++; continue; }
      out.push(h(num ? 'ol' : 'ul', num && start !== 1 ? { start } : {}, items.map((it, k) => { const t = /^\[([ xX-])\]\s+(.*)$/.exec(it[0]), rest = it.slice(1).join('\n').trim() ? it.slice(1) : null; const own = num && k && it.no !== items[k - 1].no + 1 && !items.every(x => x.no === items[0].no) ? { value: it.no } : {};      // a list with gaps keeps its numbers; one that says 1. 1. 1. is counted
        return h('li', t ? { class: 'rd-task' + (t[1] === ' ' ? '' : ' done') } : own, inline(h, t ? t[2] : it[0], o), rest ? blocks(h, rest, o, deep + 1) : null); }))); continue;
    }
    para.push(l); i++;
  }
  flush(); return out;
}
