// THE PAGE "BACKUP": how often, where to, making one now, and going back to one (docs/BACKUP.md).  server/backup.py does the work.
import { h, ask, button, label, during } from './ui.js';

const size = b => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} kB` : b < 1073741824 ? `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)} MB` : `${(b / 1073741824).toFixed(1)} GB`), pause = ms => new Promise(r => setTimeout(r, ms));
const when = at => new Date(at * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }), many = (n, one) => (n === 1 ? 'one ' + one : `${n} ${one}s`);
const EVERY = [['day', 'Every day'], ['week', 'Every week'], ['hour', 'Every hour'], ['', 'Never by itself']];
const WHY = { hand: 'made by you', back: 'made before you went back', update: 'made before an update', clock: 'made by itself' };
const STEP = { copy: d => ['Copying your world', d.whole ? 0.05 + 0.75 * d.done / d.whole : 0.3], read: () => ['Reading it once more, to see that it is whole', 0.9], look: () => ['Looking through the backup', 0.05], unpack: d => ['Unpacking it beside your world', 0.05 + 0.6 * (d.whole ? d.done / d.whole : 1)],
  wait: () => ['Waiting until nobody speaks or dreams', 0.7], start: () => ['Your world begins again', 0.97] };

/** s: the sheet; d: the state of it; again: not the first start.  -> { el, save() } */
export function backupPage(s, d, again) {
  let now = d;
  const every = h('select', { class: 'field plain' }, EVERY.map(([v, t]) => h('option', { value: v, text: t, selected: v === (again ? d.every : d.every || 'day') })));
  const here = h('input', { type: 'radio', name: 'place', value: 'here', checked: !d.place }), there = h('input', { type: 'radio', name: 'place', value: 'there', checked: !!d.place });
  const place = h('input', { class: 'field plain', value: d.place, placeholder: d.inside ? '/backups' : '~/Nextcloud/Stone', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'The folder for the backups' });
  const keep = h('input', { class: 'field plain', type: 'number', min: 1, max: 1000, value: d.keep }), pictures = h('input', { type: 'checkbox', checked: d.pictures });
  const offers = h('div', { class: 'st-acts st-offers' }, d.offers.map(o => button(o.name, () => { place.value = o.path; there.checked = true; show(); }, 'quiet')));
  const look = button('Look there for backups', e => during(s, e.currentTarget, async () => { const n = await save(); s.say(n.copies.length ? '' : 'There is no backup of a world in that folder.', true); }), 'quiet'), field = h('div', { class: 'st-form' }, label('Which folder?', place, d.inside ? 'As the container sees it. docs/BACKUP.md shows the one line that lets a folder in.' : 'The whole path. If only the last part is missing, it is made.'), d.offers.length > 0 && h('div', {}, h('small', { class: 'st-mist', text: 'Found on this computer:' }), offers), !again && look);
  const show = () => { field.hidden = !there.checked; }; for (const x of [here, there]) x.addEventListener('change', show); show();
  const line = h('p', { class: 'st-sum' }), work = h('div', {}), list = h('div', {}), make = button('Make one now', e => during(s, e.currentTarget, async () => { await save(); draw(await ask('/x/backup/now', {})); await follow(); }));

  function draw(n) {
    now = n; make.disabled = !!n.doing;
    line.className = 'st-sum' + (n.trouble && n.every ? ' bad' : ''); line.textContent = (n.every || n.place) && n.trouble ? n.trouble : n.last ? `The last one was made on ${when(n.last)}.` : again ? 'There is none yet.' : '';
    if (n.doing) { const [words, part] = (STEP[n.doing.step] || STEP.copy)(n.doing), fill = h('i'); fill.style.width = `${Math.round(part * 100)}%`; work.replaceChildren(h('article', { class: 'st-new', role: 'status' }, h('b', { text: words }), h('div', { class: 'st-way', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(part * 100) }, fill))); } else work.replaceChildren(...(n.came ? [h('article', { class: 'st-new', role: 'status' }, h('b', { text: 'Your world is as it was.' }), h('p', { class: 'st-mist', text: n.came }))] : []));
    const row = c => h('li', {}, h('b', { text: when(c.at) }), h('small', { text: [c.name, c.stones != null && many(c.stones, 'stone'), c.talks != null && many(c.talks, 'talk'), size(c.bytes), c.pictures && 'with pictures', !c.mine && 'of another world', WHY[c.why]].filter(Boolean).join(' · ') }),
      n.can && h('div', { class: 'st-acts' }, button(c.mine ? 'Go back to it' : 'Bring this world in', e => back(e.currentTarget, c), 'quiet')));
    list.replaceChildren(...(n.copies.length ? [h('h3', { class: 'st-h', text: 'Go back' }), h('p', { class: 'st-mist', text: 'Your world becomes what it was on that day. How it is now is kept first, so you can come back here, too. Your settings and pictures stay as they are.' }), h('ul', { class: 'st-stones st-copies' }, n.copies.slice(0, 5).map(row)),
      n.copies.length > 5 && h('details', {}, h('summary', { text: `${n.copies.length - 5} older ones` }), h('ul', { class: 'st-stones st-copies' }, n.copies.slice(5).map(row)))].filter(Boolean) : again ? [] : [h('p', { class: 'st-mist', text: 'Do you come from another computer? Choose the folder with your backups there, and your world is brought in.' })]));
  }

  const back = (b, c) => during(s, b, async () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; setTimeout(() => { b.textContent = `Really go back to ${when(c.at)}?`; }, 0); return; }
    draw(await ask('/x/backup/back', { id: c.id })); s.el.scrollTop = 0; await follow();
  });
  async function follow() {                                                          // until it is done, or the world has begun again
    const boot = now.boot; let silent = 0;
    for (;;) {
      await pause(500); if (!s.el.isConnected) return;
      let n; try { n = await ask('/x/backup'); silent = 0; } catch (e) { if (++silent === 90) s.say('It takes longer than usual. If nothing comes, look where you started your world: it says there what is the matter.', true); if (silent > 2400) return; continue; }
      if (n.boot !== boot && n.came) { draw(n); s.el.scrollTop = 0; return; }              // it says so at the top, until the next start
      if (n.boot !== boot) { work.replaceChildren(h('article', { class: 'st-new', role: 'status' }, h('b', { text: 'Your world is as it was then.' }), h('p', { class: 'st-mist', text: 'This page loads again …' }))); await pause(1400); location.hash = '#/hall'; location.reload(); return; }
      draw(n); if (!n.doing) { if (n.said) s.say(n.said, !/^It is made/.test(n.said)); return; }
    }
  }
  async function save() {
    if (there.checked && !place.value.trim()) throw new Error('Name the folder, or leave them beside your world.');
    const n = await ask('/x/backup', { every: every.value, place: there.checked ? place.value.trim() : '', keep: Math.max(1, Math.min(1000, Math.round(Number(keep.value)) || 14)), pictures: pictures.checked }); place.value = n.place; draw(n); return n;
  }
  const card = (radio, title, text) => h('label', { class: 'st-card' }, radio, h('b', { text: title }), h('span', { text }));
  const el = h('div', { class: 'st-form' },
    h('p', { class: 'st-lede', text: 'A backup is your whole world in one file: talks, stones, memories, notes and settings. It is made by itself when something has changed, and you can go back to any of them.' }), work,
    h('div', { class: 'st-two top' }, label('How often?', every), label('How many of them stay?', keep, 'Those you make yourself are never taken away.')),
    h('div', { class: 'st-cards' }, card(here, 'Beside your world', `${/^[~/\\]|^\w:/.test(d.own) ? `In ${d.own}` : `In the folder ${d.own}, where you installed it`}. It helps when something was lost by mistake, not when the disk breaks.`), card(there, 'In a folder of your choice', 'Another disk, a stick, or a folder that is synced to somewhere else.')), field,
    h('label', { class: 'st-check' }, pictures, 'Pictures and films go along'),
    h('p', { class: 'st-mist', text: 'It is not encrypted: whoever can open that folder can read your talks. The keys to your AI are never in it.' }), h('div', { class: 'st-row' }, h('div', { class: 'grow' }, line), again && make), list);
  draw(d); if (d.doing) follow(); return { el, save };
}
