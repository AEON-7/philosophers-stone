// FINDING a mind, a voice or a maker of pictures: a look at this computer (127.0.0.1) and then at the home network, and what each program and each service wants as a key.
// The looking is done by the server (server/search.py), and only when somebody asks for it.  The list of programs is minds.json; docs/MIND.md says the same.
import { h, ask, button, label } from './ui.js';

let known = null;
export const programs = () => (known ||= fetch('/js/stone/minds.json').then(r => r.json()).catch(e => { known = null; throw new Error('The list of programs could not be read.'); }));

/** what: 'mind', 'voice' or 'art'.  pick(found, part) is called when one is chosen; part is 'speak' or 'listen' for a voice.  -> { el, look(place) } */
export function finder(what, pick, { inside = false } = {}) {
  const scan = scanner(what), list = h('div', { class: 'st-found', role: 'group', 'aria-label': 'Found' }), line = h('p', { class: 'st-mist', role: 'status' }), seen = new Map(); let busy = false;
  const other = h('input', { class: 'field plain', placeholder: '192.168.x.0/24 or my-server', autocomplete: 'off', spellcheck: 'false' });
  const go = button('Look for it', () => look(inside ? ['here'] : ['here', 'network'])), there = button('Look there', () => (other.value.trim() ? look([other.value.trim()]) : other.focus()));
  other.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); there.click(); } });
  const choose = (f, part, el) => { for (const b of list.querySelectorAll(part ? `[data-part=${part}]` : 'button')) b.setAttribute('aria-pressed', b === el); pick(f, part); };
  function card(f) {
    const title = h('span', {}, h('b', { text: f.name || ({ voice: 'A voice server', art: 'A maker of pictures' }[what] || 'A model’s server') }), h('small', { text: f.here ? 'on this computer' : 'on ' + f.computer })), n = f.models.length;
    const about = f.words || (what === 'voice' ? (f.key ? 'It wants a key.' : f.speak.length && f.listen.length ? 'It speaks and listens.' : f.speak.length ? 'It speaks.' : 'It listens.') : f.key ? 'It wants a key first.' : n === 1 ? f.models[0] : `${n} models: ${f.models.slice(0, 3).join(', ')}${n > 3 ? ' …' : ''}`);
    const text = [title, h('span', { class: 'st-mist', text: about }), h('code', { text: f.base_url })];
    if (what !== 'voice') { const b = h('button', { type: 'button', class: 'st-find', 'aria-pressed': 'false', onclick: () => choose(f, '', b) }, text); return b; }
    const parts = f.key && !f.speak ? ['speak', 'listen'] : ['speak', 'listen'].filter(p => f[p] && f[p].length);
    return h('div', { class: 'st-find' }, text, h('div', { class: 'st-row' }, parts.map(p => { const b = h('button', { type: 'button', class: 'btn quiet', 'data-part': p, 'aria-pressed': 'false', text: p === 'speak' ? 'Speak with it' : 'Listen with it', onclick: () => choose(f, p, b) }); return b; })));
  }
  async function look(places) {
    if (busy) return; busy = true; go.disabled = there.disabled = true; go.textContent = 'Scanning …'; line.textContent = ''; list.replaceChildren(); seen.clear(); const said = [], t0 = Date.now();
    try {
      for (const place of places) {
        scan.start(place);
        try {
          const r = await ask('/x/find', { what, where: place });
          for (const f of r.found) if (!seen.has(f.base_url)) { seen.set(f.base_url, f); list.append(card(f)); }
          if (r.words) said.push(r.words); if (place === 'network' && r.looked) said.push(`Searched: ${r.looked}.`);
        } catch (e) { said.push(e.message); }
      }
      await new Promise(r => setTimeout(r, Math.max(0, 900 - (Date.now() - t0))));                  // a look that is over at once shall still be seen
    } finally { scan.stop(); busy = false; go.disabled = there.disabled = false; }
    const all = places.includes('network');
    line.textContent = [seen.size ? 'Choose one.' : all ? 'Nobody answered, neither here nor in your home network. Is the program running? On another computer it must be allowed to listen in the network.' : 'Nobody answered there.', ...said].join(' ');
    if (!all && !inside && places[0] === 'here') line.textContent = (seen.size ? 'Found on this computer. ' : 'Nothing answers on this computer yet. ') + '“Look for it” also asks your home network.';
    go.textContent = 'Look again';
  }
  const el = h('div', { class: 'st-finder' }, h('div', { class: 'st-row' }, go, h('small', { class: 'grow', text: 'On this computer (127.0.0.1) first, then in your home network. No key and no word of yours goes along. Only for a network that is yours.' })), scan.el, line, list,
    h('details', {}, h('summary', { text: 'In another network, or on one certain computer' }), h('div', { class: 'st-ask-there' }, label('Which one?', other), there)));
  if (inside) el.querySelector('details').open = true;
  return { el, look };
}

/** While it looks: where, how far it is, and what listens there.  The numbers are the server's own (GET /x/find).  -> { el, start(place), stop() } */
function scanner(what) {
  const where = h('b', { role: 'status' }), far = h('span', { 'aria-hidden': 'true' }), fill = h('i'), bar = h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'How far the scan is', 'aria-valuemin': 0, 'aria-valuemax': 100 }, fill);
  const el = h('div', { class: 'st-scan', hidden: true }, h('div', { class: 'st-radar', 'aria-hidden': 'true' }), h('div', {}, where, far, bar)), kind = { voice: 'voices', art: 'makers of pictures' }[what] || 'models'; let run = 0;
  const some = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function show(n, place) {
    const asking = n.step === 'asking', part = asking ? .85 + .15 * (n.open ? n.asked / n.open : 1) : .85 * (n.all ? n.done / n.all : 0);
    far.textContent = !n.step ? 'One moment …' : asking ? `Asking what they are: ${n.asked} of ${some(n.open, 'service that listens', 'services that listen')}, ${n.found} with ${kind}` : n.all > 1 ? `${n.done} of ${n.all} addresses${place === 'network' ? ` in ${n.looked}` : ''}, ${some(n.open, 'service', 'services')} listening` : 'Trying the usual doors';
    fill.style.setProperty('width', Math.round(part * 100) + '%'); bar.setAttribute('aria-valuenow', Math.round(part * 100));
  }
  return { el, stop() { run++; el.hidden = true; }, async start(place) {
    const mine = ++run; el.hidden = false; where.textContent = `Scanning ${place === 'here' ? 'this computer' : place === 'network' ? 'your home network' : place} for ${kind} …`; show({}, place);
    while (mine === run && el.isConnected) { const n = await ask('/x/find').catch(() => ({})); if (mine !== run) return; if (n.step && n.what === what) show(n, place); await new Promise(r => setTimeout(r, 250)); }
  } };
}

/** The line under a key: what this program or service wants, and where to get it. */
export function keyHelp() {
  const el = h('div', { class: 'st-key', hidden: true });
  return { el, show(m, found) {                                                        // found: it was reached already, so nothing about how to open it
    el.hidden = !m; if (!m) return;
    el.replaceChildren(h('b', { text: 'The key for ' + m.name }), h('p', { text: m.key }), m.far && !found && h('p', { class: 'st-mist', text: m.far }) || '', m.page && h('a', { href: m.page, target: '_blank', rel: 'noopener noreferrer', text: m.page.replace(/^https:\/\//, '') }) || '');
  } };
}
/** Which of them is meant by an address?  By its host for a service, by its door for a program at home. */
export function meant(list, url) {
  let u; try { u = new URL(url); } catch (e) { return null; }
  return list.find(m => new URL(m.url).host === u.host) || list.find(m => m.kind !== 'service' && !m.url.startsWith('https:') && u.port && new URL(m.url).port === u.port) || null;
}
