// ART: pictures and short films that the personas make (server/art.py, docs/ART.md).  Here: the card under an answer, the tab in "The work", and the
// page in "Your world" that says who makes them.
import { h, ask, button, label, during } from './ui.js';
import { who, folk } from './keep.js';
import { finder, keyHelp, meant, programs } from './find.js';

const KEPT = 'kept; write a new one to change it', wait = ms => new Promise(r => setTimeout(r, ms));
const FROM = { talk: 'in a talk', task: 'for a task', dream: 'after a dream', person: '' };
const when = at => new Date(at * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** One piece, from the moment it is asked for.  -> element */
export function piece(x, people, { say = () => {}, grown = () => {} } = {}) {
  const el = h('figure', { class: 'st-art', 'data-art': x.id }), name = x.persona ? who(people, x.persona) : '', what = x.kind === 'film' ? 'film' : 'picture';
  const act = (text, act_, after) => button(text, e => during({ say }, e.currentTarget, async () => after(await ask('/x/art/' + x.id, { do: act_ }))), 'quiet');
  const gone = () => { el.classList.add('done'); el.replaceChildren(h('small', { text: 'Let go.' })); };
  const letGo = () => { const b = button('Let it go', async e => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Let it go'; }, 4000); return; } await during({ say }, e.currentTarget, async () => { await ask('/x/art/' + x.id, { do: 'let go' }); gone(); }); }, 'quiet'); return b; };
  const again = text => act(text, 'again', y => { el.after(piece(y, people, { say, grown })); grown(el.nextElementSibling); if (x.state === 'failed') el.remove(); });
  function draw() {
    const file = `/x/art/${x.id}/file`, words = h('details', {}, h('summary', { text: 'What was to be seen' }), h('p', { text: x.words }));
    if (x.state === 'waiting' || x.state === 'working') return el.replaceChildren(h('div', { class: 'st-asleep', role: 'status' }, h('p', {}, h('i'), `${name || 'Somebody'} ${x.state === 'waiting' ? `will make a ${what}` : `is making a ${what}`}…`)), words, h('div', { class: 'st-acts' }, letGo()));
    if (x.state === 'failed') return el.replaceChildren(h('small', { text: `The ${what} was not made. ${x.error || ''}` }), words, h('div', { class: 'st-acts' }, again('Try again'), letGo()));
    const see = x.kind === 'film' && !/\.gif$/.test(x.file) ? h('video', { src: file, controls: true, loop: true, playsinline: true, preload: 'metadata' }) : h('a', { href: file, target: '_blank', rel: 'noopener' }, h('img', { src: file, alt: x.words.slice(0, 200), onload: () => grown(el) }));
    const hang = x.persona && act(x.hung ? 'Take it down' : `Hang it in the temple`, x.hung ? 'take down' : 'hang', y => { x = { ...x, ...y }; draw(); say(x.hung ? 'It hangs there the next time you come in.' : 'It is taken down.'); });
    el.replaceChildren(see, h('figcaption', {}, h('small', { text: [name, FROM[x.from], when(x.at)].filter(Boolean).join(' · ') }), words), h('div', { class: 'st-acts' }, h('a', { class: 'btn quiet', href: file, download: `${x.id}${x.file.slice(x.file.lastIndexOf('.'))}`, text: 'Save it' }), ...[hang].filter(Boolean), again('Once more'), letGo()));
  }
  draw();
  if (x.state === 'waiting' || x.state === 'working') (async () => {
    await wait(600);
    while (el.isConnected && (x.state === 'waiting' || x.state === 'working')) { const was = x.state; try { x = await ask('/x/art/' + x.id); } catch (e) { return gone(); } if (x.state !== was) { draw(); grown(el); } await wait(1500); }
  })();
  return el;
}

/** In a talk: the pieces stand under the answer they were asked for in. */
export function artInTalk(ctx, log) {
  const near = () => log.scrollHeight - log.scrollTop - log.clientHeight < 160;
  const see = el => { const top = el.getBoundingClientRect().top - log.getBoundingClientRect().top; log.scrollTop += Math.min(top - 4, log.scrollHeight - log.scrollTop - log.clientHeight); };      // where the log is lower than a picture, its beginning
  const add = async x => {
    const people = await folk(ctx); if (log.querySelector(`[data-art="${CSS.escape(x.id)}"]`)) return;
    let stay = near(); const el = piece(x, people, { grown: e => { if (stay && e) see(e); } }); log.addEventListener('wheel', () => { stay = near(); }, { passive: true }); log.addEventListener('touchmove', () => { stay = near(); }, { passive: true });
    log.append(el); if (stay) see(el);
  };
  return { add, async again(session) { if (session) for (const x of (await ask('/x/art?session=' + encodeURIComponent(session)).catch(() => ({ pieces: [] }))).pieces.reverse()) await add(x); } };
}

/** The tab in "The work". */
export async function artPage(ctx, s, page, people, world) {
  const d = await ask('/x/art'), rows = h('div', { class: 'st-gallery' }, d.pieces.map(x => piece(x, people, { say: s.say })));
  if (!d.may.picture) return page.replaceChildren(h('p', { class: 'st-lede', text: 'Your personas can make pictures and short films: when you ask for one, and after a dream. They need somebody who paints: ComfyUI, another program, or a service.' }), h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), button('Set it up', () => { s.close(); world('Art'); }, 'primary')), rows);
  const words = h('textarea', { class: 'field plain', rows: 2, maxlength: 1500, placeholder: 'A lighthouse in winter, seen from the sea, engraved' }), whom = h('select', { class: 'field plain' }, people.map(p => h('option', { value: p.persona, text: p.display_name }))), kind = h('select', { class: 'field plain' }, h('option', { value: 'picture', text: 'a picture' }), d.may.film && h('option', { value: 'film', text: 'a film' }));
  const go = h('button', { type: 'submit', class: 'btn primary', text: 'Make it' });
  page.replaceChildren(h('p', { class: 'st-lede', text: 'Ask for a picture in any talk, or here. What a dream leaves behind hangs in the temple of whoever dreamed it.' }),
    h('form', { class: 'st-form', onsubmit: e => { e.preventDefault(); during(s, go, async () => { const x = await ask('/x/art/make', { persona: whom.value, words: words.value, kind: kind.value }); words.value = ''; rows.prepend(piece(x, people, { say: s.say })); }); } },
      label('What is to be seen?', words), h('div', { class: 'st-two' }, label('In whose name?', whom), label('What shall it be?', kind)), h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), go)), rows);
}

/** The page in "Your world".  -> { el, save() } */
export function artist(s, state) {
  const KINDS = [['home', 'On your own computers'], ['service', 'Services on the internet']]; let all = [];
  const field = (value, more) => h('input', { class: 'field plain', value: value || '', autocomplete: 'off', spellcheck: 'false', ...more });
  const on = h('input', { type: 'checkbox', checked: state.make }), url = field(state.url, { inputmode: 'url', placeholder: 'http://127.0.0.1:8188' }), key = field('', { type: 'password', placeholder: state.has_key ? KEPT : 'most at home need none' });
  const model = h('select', { class: 'field plain' }), own = field('', { placeholder: 'The model’s name', 'aria-label': 'The model’s name', hidden: true });
  const models = (names, now = 'auto') => { model.replaceChildren(h('option', { value: 'auto', text: 'Auto' }), ...(names.includes(now) || now === 'auto' ? names : [now, ...names]).map(m => h('option', { value: m, text: m })), h('option', { value: '?', text: 'Write a name …' })); model.value = now; own.hidden = true; };
  model.addEventListener('change', () => { own.hidden = model.value !== '?'; if (!own.hidden) own.focus(); });
  const help = keyHelp(), which = h('select', { class: 'field plain' }, h('option', { value: '', text: 'Choose a program or a service …' })), seen = h('p', { class: 'st-check-line' });
  const comfy = () => (which.value || meant(all, url.value)?.id) === 'comfyui' || /^ComfyUI/.test(state.check.picture.what);
  const put = (m, f) => { url.value = f ? f.base_url : m.url; which.value = m?.id || ''; models(f ? f.models : []); help.show(m && (!f || f.key || m.kind !== 'home') ? m : null, !!f); on.checked = true; flows(); s.say(''); };
  which.addEventListener('change', () => { const m = all.find(x => x.id === which.value); if (m) { put(m); (m.kind === 'service' ? key : url).focus(); } else help.show(null); });
  url.addEventListener('change', () => { const m = meant(all, url.value); which.value = m?.id || ''; help.show(m && m.kind !== 'home' ? m : null); flows(); });
  const search = finder('art', f => { put(all.find(x => x.id === f.who) || null, f); if (f.key) key.focus(); }, { inside: state.inside });
  programs().then(d => { all = d.arts; which.append(...KINDS.map(([k, t]) => h('optgroup', { label: t }, all.filter(m => m.kind === k).map(m => h('option', { value: m.id, text: m.name }))))); const m = meant(all, url.value); if (m) which.value = m.id; flows(); }).catch(e => s.say(e.message, true));

  // ---- workflows of one's own: only for ComfyUI
  const drop = (kind, text, none) => {
    const has = state.flows[kind], line = h('p', { class: 'st-mist', text: has ? `Yours is in use: ${has.nodes} nodes; the words go into “${has.words}”.` : none });
    const file = h('input', { type: 'file', accept: '.json,application/json', onchange: e => during(s, e.target, async () => { const f = e.target.files[0]; if (!f) return; let w; try { w = JSON.parse(await f.text()); } catch (x) { throw new Error('This file could not be read.'); } state = { ...state, ...await ask('/x/art/workflow', { kind, workflow: w }) }; flows(); s.say('It is taken.'); }) });
    return h('div', { class: 'st-flow' }, h('label', { class: 'st-drop' }, h('span', { text }), file), h('div', { class: 'st-row' }, h('span', { class: 'grow' }, line), has && button('Without it', e => during(s, e.currentTarget, async () => { state = { ...state, ...await ask('/x/art/workflow', { kind, workflow: null }) }; flows(); }), 'quiet')));
  };
  const flowBox = h('div', { class: 'st-form' }), filmBox = h('div', { class: 'st-form' });
  function flows() {
    flowBox.replaceChildren(...comfy() ? [h('p', { class: 'st-mist', text: 'In ComfyUI: File, Export Workflow (API). The place for the words is found by itself, or write {prompt} there.' }), drop('picture', 'A workflow of yours for pictures', 'Without one, a plain way is taken, with the first checkpoint it has.')] : []);
    filmBox.replaceChildren(...comfy() ? [drop('film', 'A workflow of yours that makes a film', 'Films need one.')] : []);
  }
  const film = field(state.film_url, { inputmode: 'url', placeholder: 'the same as for pictures' }), filmKey = field('', { type: 'password', placeholder: state.has_film_key ? KEPT : 'if it needs one' }), filmModel = field(state.film_model, { placeholder: 'auto' });
  const pick = (rows, now) => h('select', { class: 'field plain' }, rows.map(([v, t]) => h('option', { value: v, text: t, selected: v === now })));
  const dreams = pick([['picture', 'A picture, hung in the temple'], ['film', 'A short film, hung in the temple'], ['', 'Only its words']], state.dreams), sizes = [['1024x1024', 'Square'], ['1536x1024', 'Wide'], ['1024x1536', 'Tall']], size = pick(sizes.some(([v]) => v === state.size) ? sizes : [...sizes, [state.size, state.size]], state.size), style = field(state.style, { maxlength: 400, placeholder: 'oil on canvas, candlelight' });
  const tell = () => { const c = state.check.picture; models(c.models, state.model); seen.className = 'st-check-line' + (c.ok ? ' good' : ''); seen.textContent = !state.url ? '' : c.ok ? `${c.what} answers.` + (state.may.film ? ' Films, too.' : '') : c.words; };
  const trial = h('div', { class: 'st-trial' });
  const send = async () => { state = await ask('/x/art', { make: on.checked && !!url.value.trim(), url: url.value, model: (model.value === '?' ? own.value.trim() : model.value) || 'auto', key: key.value, film_url: film.value, film_key: filmKey.value, film_model: filmModel.value || 'auto', dreams: dreams.value, size: size.value, style: style.value }); key.value = filmKey.value = ''; key.placeholder = state.has_key ? KEPT : key.placeholder; on.checked = state.make; tell(); flows(); };
  const paint = button('Paint something to try it', e => during(s, e.currentTarget, async () => { on.checked = true; await send(); if (!state.check.picture.ok) throw new Error(state.check.picture.words); trial.replaceChildren(piece(await ask('/x/art/make', { words: 'A small lamp in a dark hall of columns, its light on a stone floor, seen from low. Oil on canvas.' }), [], { say: s.say })); }));
  models([]); tell(); flows();
  const el = h('div', { class: 'st-form' }, h('p', { class: 'st-lede', text: 'Your personas can make pictures and short films: when you ask for one in a talk, and out of what they dream. Somebody has to paint them: ComfyUI on a computer of yours, another program, or a service.' }),
    h('label', { class: 'st-check' }, on, 'They may make pictures'), search.el, label('Or say what it is', which), label('Its address', url), label('Its key', key, 'Kept in a file only you can read, and sent to this address only.'), help.el, label('The model', model, 'Auto takes the first that paints. A service has many, at different prices: choose one there.'), own, flowBox, seen, label('What a dream leaves behind', dreams, 'It says in a few sentences what it looks like, without names. Those go to whoever paints.'),
    h('details', {}, h('summary', { text: 'Films, form and manner' }), h('div', { class: 'st-form' }, filmBox, label('Address for films', film, 'Only if somebody else makes them.'), h('div', { class: 'st-two top' }, label('Key for films', filmKey), label('Model for films', filmModel)), h('div', { class: 'st-two top' }, label('The form of a picture', size), label('The manner of all of them', style)))),
    h('div', { class: 'st-row' }, paint), trial);
  if (!state.url) search.look(['here']);
  return { el, save: send };
}
