// THE PAGE "REALMS": what stands here, a realm from a link, the shared list, and what is still to come (docs/REALMS.md).  server/realms.py does the work.
import { h, ask, button, label, during } from './ui.js';
import { SAFE } from './apart.js';
import { PREVIEWS } from './previews.js';

const DOCS = 'https://github.com/AEON-7/philosophers-stone/blob/main/', size = b => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} kB` : `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)} MB`);
const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', text });
const whose = r => [r.maker && 'by ' + r.maker, r.licence, r.version && 'version ' + r.version].filter(Boolean).join(' · ');

/** s: the sheet it lies in.  changed(): something was added or taken out; the page is loaded again when the sheet is left.  link: a realm to look at right away. */
export function realmsPage(s, { changed, link: at = '' }) {
  const here = h('div', { class: 'st-realms' }), found = h('div', {}), list = h('div', { class: 'st-stones' }), link = h('input', { class: 'field plain', type: 'url', placeholder: 'https://github.com/somebody/their-realm', 'aria-label': 'The link of a realm', autocomplete: 'off', spellcheck: 'false' });
  const enter = id => { s.close(); location.hash = '#/realm/' + id; if (needs) location.reload(); }; let needs = false, now = null;
  const picture = (src, alt) => (src ? h('img', { src, alt, loading: 'lazy' }) : h('span', { class: 'st-nopic', 'aria-hidden': 'true', text: '◇' }));

  function show(d) {
    now = d;
    here.replaceChildren(...d.realms.map(r => h('article', { class: 'st-realm' }, picture(r.picture, ''), h('div', {}, h('b', { text: r.title }), h('span', { class: 'st-mist', text: r.apart ? whose(r) : ['yours', r.maker && whose(r)].filter(Boolean).join(' · ') }),
      h('div', { class: 'st-row' }, button('Go there', () => enter(r.id), 'quiet'), r.apart && button('Take it out', e => out_(r, e.currentTarget), 'quiet'))))));
    if (!d.realms.length) here.append(h('p', { class: 'st-mist', text: 'No realm of your own or by others yet.' }));
    const l = d.shared.realms; list.replaceChildren(...l.map(r => { const at = d.realms.find(x => x.from && x.from.repo.toLowerCase() === r.repo.toLowerCase() && x.from.path === r.path);
      return h('article', { class: 'st-stone' }, h('b', { text: r.title }), h('p', { text: r.sub }), h('div', { class: 'st-row' }, h('span', { class: 'st-mist grow', text: whose(r) + (r.megabytes ? ` · ${r.megabytes} MB` : '') }), at && at.from.commit === r.commit ? h('span', { class: 'st-mist', text: 'here' }) : button(at ? 'A newer version' : 'Look at it', e => look(r.link, e.currentTarget), 'quiet'))); }));
    if (!l.length) list.append(h('p', { class: 'st-mist', text: 'Nobody has shared a realm yet. Yours could be the first.' }));
  }
  const out_ = (r, b) => during(s, b, async () => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; setTimeout(() => { b.textContent = 'Really take it out?'; }, 0); return; } show({ ...now, ...await ask(`/x/realms/${r.id}/drop`, {}) }); needs = true; changed(); });

  const look = (url, b) => during(s, b, async () => {
    found.replaceChildren(h('p', { class: 'st-mist', text: 'Fetching it, to be looked at. Nothing of it runs yet …' })); let r; try { r = await ask('/x/realms/look', { link: url }); } catch (e) { found.replaceChildren(); throw e; }
    const same = r.known && now?.realms.find(x => x.id === r.known)?.from?.commit === r.from.commit, from = `https://github.com/${r.from.repo}/tree/${r.from.commit}${r.from.path ? '/' + r.from.path : ''}`;
    found.replaceChildren(h('article', { class: 'st-look' }, picture(r.picture, 'A picture its maker chose'), h('div', {}, h('h3', { text: r.title }), h('p', { class: 'st-mist', text: whose(r) }), (r.about || r.sub) && h('p', { text: r.about || r.sub }), r.credits && h('p', { class: 'st-mist', text: 'With things by others: ' + r.credits }),
      h('ul', { class: 'st-facts' }, h('li', {}, `${r.licence}: ${r.means || 'what it allows stands in its file LICENSE.'}`, /realm licen/i.test(r.licence) && [' ', out('/realm-licence', 'Read it')]), h('li', { text: `${r.files} ${r.files === 1 ? 'file' : 'files'}, ${size(r.bytes)}` }), h('li', {}, 'From ', out(from, r.from.repo), ', fixed at this version'), h('li', { text: r.listed ? 'It is on the shared list: the makers of this platform have looked at this very version.' : 'It is not on the shared list: only its maker vouches for it.' }), h('li', { text: SAFE })),
      h('div', { class: 'st-row' }, button(same ? 'It is here already: go there' : r.known ? 'Take the newer version' : 'Let it into my world', e => same ? enter(r.known) : during(s, e.currentTarget, async () => { const d = await ask('/x/realms/take', { look: r.look }); needs = true; changed(); show(d); found.replaceChildren(h('p', { class: 'st-row' }, h('span', { class: 'grow', text: `${r.title} stands in your world now.` }), button('Go there', () => enter(d.id), 'primary'))); }), 'primary'),
        button('No, thank you', () => found.replaceChildren(), 'quiet')))));
    found.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  const f = h('form', { class: 'st-ask-there', onsubmit: e => { e.preventDefault(); if (link.value.trim()) look(link.value.trim(), f.querySelector('button')); } }, label('A link from GitHub', link), h('button', { type: 'submit', class: 'btn primary', text: 'Look at it' }));
  const fresh = button('Look for new ones', e => during(s, e.currentTarget, async () => { const n = now.shared.realms.length, d = await ask('/x/realms/list', {}); show({ ...now, shared: d.shared }); s.say(d.shared.realms.length > n ? 'There are new ones.' : 'That is all of them for now.'); }), 'quiet');
  ask('/x/realms').then(d => { show(d); if (at) { link.value = at; look(at, f.querySelector('button')); } }).catch(e => s.say(e.message, true));
  return h('div', { class: 'st-form' }, h('p', { class: 'st-lede', text: 'A realm is a place one can walk through. Build your own, or let one in that somebody shares.' }),
    h('h3', { class: 'st-h', text: 'In your world' }), here,
    h('h3', { class: 'st-h', text: 'Add a realm' }), h('p', { class: 'st-mist', text: 'First you see who made it, what it looks like and what its licence allows. It opens only when you say so.' }), f, found,
    h('h3', { class: 'st-h', text: 'Shared by others' }), list, h('div', { class: 'st-row' }, h('small', { class: 'grow', text: 'Asks github.com for the newest list, only when you press it.' }), fresh),
    h('h3', { class: 'st-h', text: 'Still to come, or yours to build' }), h('p', { class: 'st-mist', text: 'Pictures from the world this edition was made from. These places are not part of it; they show what the same building blocks can become.' }),
    h('div', { class: 'st-previews' }, PREVIEWS.map(p => h('figure', {}, h('img', { src: `/assets/previews/${p.picture}.webp`, alt: p.title, loading: 'lazy' }), h('figcaption', {}, h('b', { text: p.title }), h('span', { text: p.words }))))),
    h('div', { class: 'st-agent' }, h('b', { text: 'Build one' }), h('p', { text: 'Ask your agent: “Build me a realm with the skill stone-realm”, and say in a few sentences what one should see and do there. It writes the realm, tries it and shows it to you. When you want to share it, it prepares that too.' }), h('p', { class: 'st-row' }, out(DOCS + 'docs/REALMS.md', 'How a realm is made'), out(DOCS + 'realms/README.md', 'How to share yours'))));
}
