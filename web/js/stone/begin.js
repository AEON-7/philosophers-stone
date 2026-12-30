// THE FIRST START: name the world, connect an AI, make somebody to talk to, choose their temple.  Every answer goes at once into settings.toml
// and data/personas, the same files an agent would write (docs/FIRST-START.md), so it can be left and taken up again at any time.
import { h, ask, sheet, button, label, during } from './ui.js';
import { voices } from './voice.js';
import { door, helper } from './agents.js';
import { artist } from './art.js';
import { holds, vault } from './books.js';
import { realmsPage } from './realms.js';
import { updatesPage } from './updates.js';
import { backupPage } from './backup.js';
import { orderPart } from './order.js';
import { finder, keyHelp, meant, programs } from './find.js';

const ARCH = { doric: 'Plain columns, a low roof', ionic: 'Slender columns with scrolls', dome: 'A round hall under a dome', ziggurat: 'Steps that climb', obelisk: 'One tall stone', pagoda: 'Roofs above roofs' };
const ORIGIN = [['invented', 'I made them up'], ['myself', 'It is me, in my own words'], ['historical', 'A portrait of a person of the past'], ['public-domain', 'A person of the past; the texts are free'], ['with-permission', 'A living person who agreed to it']];
const ANSWERS = [['', 'A model or angelX (Stone keeps the conversation)'], ['hermes', 'Hermes'], ['openclaw', 'OpenClaw'], ['user', 'Another harness that keeps the talks']];
const KINDS = [['harness', 'Agent harnesses'], ['home', 'On your own computers'], ['service', 'Services on the internet']];
const COMPANIONS = ['companions', 'Celina, Plato, Einstein, Tesla and Thoth, the ibis-headed scribe. Each has a walking figure, a temple and a voice description.'];
const KEPT = 'kept; write a new one to change it';
const INTRO = 'Your talks grow into a world here. Whoever you speak with has a place in it, and a thought worth keeping becomes a stone. The best of them stands in the middle.';

// Link to publisher pages, not file mirrors. Choosing a title never downloads
// a book, changes the persona draft or gives a provider access to the world.
function reading() {
  const books = [
    ['University Physics, Vol. 1', 'OpenStax', 'PDF', 'https://openstax.org/details/books/university-physics-volume-1'],
    ['Calculus, Vol. 1', 'OpenStax', 'PDF', 'https://openstax.org/details/books/calculus-volume-1'],
    ['Einstein — Relativity', 'Project Gutenberg', 'Plain Text', 'https://www.gutenberg.org/ebooks/30155'],
    ['Tesla — Experiments with Alternate Currents', 'Project Gutenberg', 'Plain Text', 'https://www.gutenberg.org/ebooks/13476'],
    ['Plato — The Republic', 'Project Gutenberg', 'Plain Text', 'https://www.gutenberg.org/ebooks/1497'],
  ];
  const link = (href, text) => h('a', { href, text, target: '_blank', rel: 'noopener noreferrer' });
  const pick = h('select', { class: 'field plain' }, h('option', { value: '', text: 'Choose a book…' }),
    books.map(([title, , format], i) => h('option', { value: String(i), text: `${title} · ${format}` })));
  const action = h('p', { class: 'st-why', role: 'status' });
  pick.addEventListener('change', () => {
    action.replaceChildren();
    if (!pick.value) return;
    const [, source, format, url] = books[pick.value];
    action.append(link(url, `Open ${source} download page ↗`), ` — choose ${format} there.`);
  });
  return h('details', { class: 'st-agent' }, h('summary', { text: 'Optional reading and downloads' }),
    label('Books for personal study', pick), action,
    h('p', { class: 'st-why' }, 'Books open on the publisher’s site. Check its terms for your country. Nothing is imported automatically. To give a new persona a permitted text, select the .txt file above. Relevant passages may be sent to your model.'),
    h('p', { class: 'st-why' }, 'Online reading only: ', link('https://www.feynmanlectures.caltech.edu/', 'The Feynman Lectures on Physics at Caltech ↗')));
}

export async function begin({ again = false, at = '' } = {}) {                     // at: the page to begin with, by its name
  let state = await ask('/x/begin'), step = 0, made = null, busy = false;
  const s = sheet(again ? 'Your world' : 'Philosopher’s Stone', { wide: true, stay: !again });
  // The realm register and the list of residents are read at page load.
  let added = false;
  const refreshOnClose = () => {
    if (again && !added) s.el.addEventListener('close', () => setTimeout(() => location.reload(), 60));
    added = true;
  };
  const draft = { name: '', title: '', words: '', greeting: '', origin: 'invented', note: '', hue: 0.6, arch: 'dome', corpus: [] };
  const names = new Map([[world, 'Name'], [ai, 'Mind'], [voice, 'Voice'], [books, 'Books'], ...(again ? [[art, 'Art'], [realms, 'Realms'], [agents, 'Agents']] : []), [backup, 'Backup'], ...(again ? [[updates, 'Updates']] : []), [persona, 'Somebody'], [temple, 'Temple']]), steps = [...names.keys()], after = page => { const n = steps.indexOf(page) + 1; show(n + (!again && steps[n] === books && !state.world.realms.includes('library'))); };       // (no library, no question about its books)
  const nav = (next, text = 'Go on', skip) => h('div', { class: 'st-nav' }, step > 0 && button('Back', () => show(step - 1), 'quiet'), h('span', { class: 'grow' }), skip && button(skip, () => (steps[step] === persona ? enter() : show(step + 1)), 'quiet'), h('button', { type: 'submit', class: 'btn primary', text }), next);
  function show(n) {
    step = n; s.say(''); s.body.textContent = '';
    const tab = (t, i) => again && steps[i] !== temple && i !== n ? h('button', { type: 'button', text: t, onclick: () => show(i) }) : t;          // later on, one goes straight to what one wants to change
    s.body.append(h('ol', { class: 'st-steps' + (again ? ' many' : '') }, [...names.values()].map((t, i) => h('li', { class: i === n ? 'on' : i < n ? 'was' : '' }, tab(t, i)))), steps[n]());
    s.el.scrollTop = 0; s.body.querySelector('input,textarea')?.focus({ preventScroll: true });
  }
  const form = (go, ...kids) => { const f = h('form', { class: 'st-form', onsubmit: async e => { e.preventDefault(); if (busy) return; busy = true; try { await during(s, f.querySelector('[type=submit]'), go); } finally { busy = false; } } }, ...kids); return f; };
  async function enter() { await ask('/x/begin/done', {}); location.hash = made && state.world.framework !== 'clean' ? '#/temple/' + made : '#/hall'; location.reload(); }

  function world() {
    const w = state.world, name = h('input', { class: 'field plain', value: w.name, maxlength: 60, placeholder: 'Philosopher’s Stone', autocomplete: 'off' });
    const pick = (value, title, text) => h('label', { class: 'st-card' }, h('input', { type: 'radio', name: 'framework', value, checked: w.framework === value }), h('b', { text: title }), h('span', { text }));
    const gates = Object.entries({ library: 'The Grand Library', forge: 'The Forge', dojo: 'The Dojo', einstein: 'Einstein’s Country', tesla: 'Tesla’s Laboratory', cave: 'Plato’s Cave', thoth: 'Thoth’s River', musichall: 'The Music Hall', celina: 'Celina’s Palace of the Moon' }).map(([id, t]) => h('label', { class: 'st-check' }, h('input', { type: 'checkbox', name: 'realm', value: id, checked: w.realms.includes(id) }), t));
    const f = form(async () => {
      const v = new FormData(f); state = await ask('/x/begin/world', { name: name.value, framework: v.get('framework'), realms: v.getAll('realm') });
      if (JSON.stringify(w) !== JSON.stringify(state.world)) refreshOnClose();
      after(world);
    }, !again && h('p', { class: 'st-lede', text: INTRO }), !again && helper(), !again && h('p', { class: 'st-lede', text: 'Or go through it here yourself. It takes a few minutes.' }), label('What is your world called?', name),
    h('fieldset', {}, h('legend', { text: 'What should stand there on the first day?' }),
      h('div', { class: 'st-cards' }, pick('realms', 'Our realms', 'A hall at blue hour, and a temple with chapels and gardens for everybody who lives there.'), pick('clean', 'A clean ground', 'Open land, a light for everybody, your stones. You and your agent build the rest.')),
      h('div', { class: 'st-row' }, h('span', { text: 'Open' }), gates), h('small', { text: 'Both ways, your own talks make the ground grow. You can change your mind at any time.' })), nav());
    return f;
  }

  let link = ''; function updates() { return updatesPage(s, { realm(l) { link = l; show(steps.indexOf(realms)); } }); } function realms() { const l = link; link = ''; return realmsPage(s, { link: l, changed: refreshOnClose }); }

  function ai() {
    const a = state.ai, url = h('input', { class: 'field plain', value: a.base_url, placeholder: 'http://127.0.0.1:1234/v1', autocomplete: 'off', spellcheck: 'false', inputmode: 'url' });
    const key = h('input', { class: 'field plain', type: 'password', autocomplete: 'off', placeholder: a.has_key ? KEPT : 'most at home need none' });
    const model = h('select', { class: 'field plain' }), own = h('input', { class: 'field plain', placeholder: 'The model’s name', 'aria-label': 'The model’s name', autocomplete: 'off', spellcheck: 'false', hidden: true }), note = h('small', {}), what = h('select', { class: 'field plain' }, ANSWERS.map(([v, t]) => h('option', { value: v, text: t, selected: v === a.session }))), seen = h('p', { class: 'st-check-line' });
    let all = [];
    const named = () => (model.value === '?' ? own.value.trim() : model.value) || 'auto';
    const models = (names, now) => {                                                    // "auto" first, then what the server has, then a name of one's own
      now = now || 'auto'; const rest = names.includes(now) || now === 'auto' ? names : [now, ...names];
      model.replaceChildren(h('option', { value: 'auto', text: 'Auto' }), ...rest.filter(m => m !== 'auto').map(m => h('option', { value: m, text: m })), h('option', { value: '?', text: 'Write a name …' })); model.value = now; own.hidden = true; say();
    };
    const say = () => { const m = meant(all, url.value); note.textContent = model.value !== 'auto' ? '' : m?.kind === 'service' && !m.auto ? 'A service has many models, at different prices. Press “Try it” with your key, then choose one here.' : m?.auto ? 'The service chooses one for every question.' : 'The one that is loaded there, or the first that can talk.'; };
    model.addEventListener('change', () => { own.hidden = model.value !== '?'; if (!own.hidden) own.focus(); say(); });
    const wants = (m, f) => {
      const sidecar = m?.id === 'angelx';
      if (sidecar) { key.value = ''; what.value = ''; }
      key.disabled = what.disabled = sidecar;
      key.placeholder = sidecar ? 'no key for the local bridge' : a.has_key && url.value === a.base_url ? KEPT : m?.kind === 'service' || m?.kind === 'harness' || f?.key ? 'it needs one: see below' : 'most at home need none';
    };
    const help = keyHelp(), which = h('select', { class: 'field plain' }, h('option', { value: '', text: 'Choose a program or a service …' }));
    const put = (m, f) => { url.value = f ? f.base_url : m.url; what.value = (f ? f.session : m.session) || ''; which.value = m?.id || ''; models(f ? f.models : []); help.show(m && (!f || f.key || m.kind !== 'home') ? m : null, !!f); wants(m, f); s.say(''); };
    which.addEventListener('change', () => { const m = all.find(x => x.id === which.value); if (m) { put(m); (m.kind === 'service' ? key : url).focus(); } else help.show(null); });
    const search = finder('mind', f => { put(all.find(x => x.id === f.who) || null, f); (f.key ? key : f.words ? url : model).focus({ preventScroll: !f.key }); }, { inside: state.inside });
    programs().then(d => { all = d.minds; which.append(...KINDS.map(([k, t]) => h('optgroup', { label: t }, all.filter(m => m.kind === k).map(m => h('option', { value: m.id, text: m.name }))))); const m = meant(all, url.value); if (m) { which.value = m.id; if (m.kind !== 'home') help.show(m); if (m.id === 'angelx') wants(m); } say(); }).catch(e => s.say(e.message, true));
    const tell = () => { const c = state.check; models(c.models, state.ai.model); seen.className = 'st-check-line ' + (c.ok ? 'good' : ''); seen.textContent = c.ok ? `It answers: ${c.model}.` : state.ai.base_url ? c.words : ''; };
    if (!ANSWERS.some(([v]) => v === a.session)) what.append(h('option', { value: a.session, text: `Something that wants the header ${a.session}`, selected: true }));
    url.addEventListener('change', () => { const m = meant(all, url.value); which.value = m?.id || ''; if (m?.session) what.value = m.session; help.show(m && m.kind !== 'home' ? m : null); wants(m); say(); });
    const hold = h('input', { type: 'checkbox', checked: state.hold_out }), [night, learn, recall] = ['at_night', 'learn', 'recall'].map(k => h('input', { type: 'checkbox', checked: again ? state[k] : true }));
    const save = async () => { state = await ask('/x/begin/ai', { base_url: url.value, model: named(), key: key.value, session: what.value, hold_out: hold.checked, at_night: night.checked, learn: learn.checked, recall: recall.checked }); key.value = ''; tell(); };
    const f = form(async () => { await save(); if (state.check.ok) after(ai); else s.say('It is kept, but nobody answers there yet. Change the address, or go on and do it later.', true); },
      h('p', { class: 'st-lede', text: 'Choose angelX for a local harness deployed with Docker Compose, or Hermes to connect an existing gateway. You can also use a model or service directly.' }),
      search.el, label('Or say what it is', which),
      label('Its address', url, 'It usually ends in /v1.'), label('Its key', key, 'Kept in a file only you can read, and sent to this address only.'), help.el, h('div', { class: 'st-two top' }, h('div', { class: 'st-l' }, label('The model', model), own, note), label('What answers there?', what)),
      h('fieldset', {}, h('legend', { text: 'How they look for the philosopher’s stone with you' }), h('label', { class: 'st-check' }, hold, 'In a talk they hold a thought out to you when it deserves it'), h('label', { class: 'st-check' }, night, 'At night they turn the day over and question your stones; each asks the model twice'),
        h('label', { class: 'st-check' }, learn, 'At night they also learn from answers that went wrong; that is at most nine questions more'), h('label', { class: 'st-check' }, recall, 'In a talk they look up what you have said to each other before')), seen, nav(null, 'Try it', 'Later'));
    tell(); if (!a.base_url) search.look(['here']); return f;                             // the first time it looks at this computer by itself; at the network only when asked
  }

  function voice() {
    const box = h('div', {}, h('p', { class: 'st-lede', text: 'One moment…' }));
    ask('/x/voice?fresh=1').then(v => {
      const page = voices(s, v), was = v.speak || v.listen;
      const f = form(async () => {
        const now = await page.save(), on = ['speak', 'listen'].filter(k => now[k]), silent = on.filter(k => !now.parts[k].ok && now.parts[k].state !== 'waking');
        if (silent.length) s.say('It is kept, but nobody answers there yet. ' + now.parts[silent[0]].words, true);
        else if (on.includes('speak') && !now.personas.some(p => p.kind && p.kind !== 'described')) s.say('It is kept. Now give somebody a voice, or go on and do it later.');
        else if (on.length) s.say('It is kept, and it answers.'); else after(voice);
      }, page.el, nav(h('button', { type: 'button', class: 'btn', text: 'Go on', onclick: () => after(voice) }), 'Save'));
      if (!was && !again) f.querySelector('.st-nav:last-child').prepend(button('Without voices', () => after(voice), 'quiet'));
      box.replaceWith(f);
    }).catch(e => s.say(e.message, true));
    return box;
  }

  function books() {
    const box = h('div', {}, h('p', { class: 'st-lede', text: 'One moment…' }));
    Promise.all([ask('/x/library/vault'), ask('/x/tidy')]).then(([v, d]) => { const page = vault(s, v, again ? null : d); if (again) box.after(orderPart(s, d)); box.replaceWith(form(async () => { const now = await page.save(); if (!again || now.own) { after(books); if (!now.own) s.say(holds(now), !now.notes); } else s.say(`It is kept. ${now.notes ? 'Its books stand on the shelves now.' : 'No note was found there yet.'}`, !now.notes); }, page.el, nav(again && h('button', { type: 'button', class: 'btn', text: 'Go on', onclick: () => after(books) }), again ? 'Save' : 'Go on'))); }).catch(e => s.say(e.message, true));
    return h('div', {}, box);
  }

  function backup() {
    const box = h('div', {}, h('p', { class: 'st-lede', text: 'One moment…' }));
    ask('/x/backup').then(d => { const page = backupPage(s, d, again); box.replaceWith(form(async () => { const now = await page.save(); if (!again) after(backup); else s.say(now.trouble || (now.every ? 'It is kept. The first one is made in the next minute, if there is something new.' : 'It is kept.'), !!now.trouble); }, page.el, nav(again && h('button', { type: 'button', class: 'btn', text: 'Go on', onclick: () => after(backup) }), again ? 'Save' : 'Go on', again ? '' : 'Later'))); }).catch(e => s.say(e.message, true));
    return h('div', {}, box);
  }

  function agents() {
    const box = h('div', {}, h('p', { class: 'st-lede', text: 'One moment…' }));
    ask('/x/door').then(d => { const page = door(d); box.replaceWith(form(async () => { await page.save(); after(agents); }, page.el, nav())); }).catch(e => s.say(e.message, true));
    return box;
  }

  function art() {
    const box = h('div', {}, h('p', { class: 'st-lede', text: 'One moment…' }));
    ask('/x/art').then(d => { const a = artist(s, d); box.replaceChildren(form(async () => { await a.save(); after(art); }, a.el, nav(null, 'Go on', 'Later'))); }).catch(e => { s.say(e.message, true); box.replaceChildren(nav(button('Go on', () => after(art), 'primary'))); });
    return box;
  }

  function persona() {
    const field = (k, more = {}) => h('input', { class: 'field plain', value: draft[k], autocomplete: 'off', oninput: e => { draft[k] = e.target.value; }, ...more });
    const words = h('textarea', { class: 'field plain', rows: 7, maxlength: 20000, placeholder: 'You are a gardener who has never hurried. You ask before you answer…', oninput: e => { draft.words = e.target.value; } }); words.value = draft.words;
    const files = h('ul', { class: 'st-files' }), list = () => files.replaceChildren(...draft.corpus.map((c, i) => h('li', {}, `${c.name} (${Math.max(1, Math.round(c.text.length / 1000))} thousand letters)`, h('button', { type: 'button', 'aria-label': 'Take out ' + c.name, text: '×', onclick: () => { draft.corpus.splice(i, 1); list(); } }))));
    const take = async all => { for (const f of all) { if (!/\.(txt|md)$/i.test(f.name)) { s.say(`${f.name}: only .txt and .md files, please.`, true); continue; } draft.corpus = draft.corpus.filter(c => c.name !== f.name); draft.corpus.push({ name: f.name, text: await f.text() }); } list(); };
    const origin = h('select', { class: 'field plain', onchange: e => { draft.origin = e.target.value; } }, ORIGIN.map(([v, t]) => h('option', { value: v, text: t, selected: v === draft.origin })));
    const lives = ([pack, text]) => { const box = h('input', { type: 'checkbox', checked: state.world.packs.includes(pack) }); box.addEventListener('change', () => during(s, box, async () => { state = await ask('/x/begin/world', { packs: box.checked ? [...new Set([...state.world.packs, pack])] : state.world.packs.filter(p => p !== pack) }); refreshOnClose(); })); return h('label', { class: 'st-check' }, box, text); };
    list();
    const f = form(async () => { if (draft.name.trim().length < 1) throw new Error('What are they called?'); if (draft.words.trim().length < 20) throw new Error('Say a little more about who they are: a few sentences.'); after(persona); },
      h('p', { class: 'st-lede', text: 'Who will you talk with? Write a few sentences about them, as if you were telling them who they are. Texts of theirs help: what fits a question is read to them before they answer.' }),
      h('div', { class: 'st-two' }, label('Their name', field('name', { maxlength: 60 })), label('In a few words', field('title', { maxlength: 80, placeholder: 'the Gardener' }))), label('Who they are', words),
      h('label', { class: 'st-drop', ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); take(e.dataTransfer.files); } }, h('span', { text: 'Texts of theirs (.txt or .md), if there are any: choose them or drop them here' }), h('input', { type: 'file', multiple: true, accept: '.txt,.md', onchange: e => { take(e.target.files); } })), files,
      reading(),
      label('Where does this voice come from?', origin, 'Only you see this. It matters when you give a persona to others.'),
      lives(COMPANIONS),
      state.world.packs.includes('starter') && lives(['starter', 'Keep the legacy starter pack (Tobren and Ivenna). Turning it off hides their talks without deleting them.']),
      h('p', { class: 'st-why' }, 'All of them are fictional, for entertainment and education. Plato, Einstein and Tesla are depictions, not the people themselves. ', h('a', { href: '/credits', target: '_blank', rel: 'noopener', text: 'About the figures' })), nav(null, 'Go on', 'Without a new one'));
    return f;
  }

  function temple() {
    const swatch = h('span', { class: 'st-hue' }), paint = () => { swatch.style.background = `hsl(${draft.hue * 360} 62% 58%)`; };
    const hue = h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: draft.hue, oninput: e => { draft.hue = Number(e.target.value); paint(); } }); paint();
    const cards = state.archs.map(a => h('label', { class: 'st-card' }, h('input', { type: 'radio', name: 'arch', value: a, checked: a === draft.arch, onchange: () => { draft.arch = a; } }), h('b', { text: a }), h('span', { text: ARCH[a] || '' })));
    const greeting = h('input', { class: 'field plain', value: draft.greeting, maxlength: 400, placeholder: 'You are early. Good.', oninput: e => { draft.greeting = e.target.value; } });
    return form(async () => {
      if (!made) { const r = await ask('/x/begin/persona', { name: draft.name, title: draft.title, greeting: draft.greeting, words: draft.words, origin: { kind: draft.origin }, look: { hue: draft.hue, arch: draft.arch }, corpus: draft.corpus }); made = r.made; }
      await enter();
    }, h('p', { class: 'st-lede', text: `How should the temple of ${draft.name.trim()} look from the hall?` }), h('div', { class: 'st-cards three' }, cards), label('Their colour', h('span', { class: 'st-range' }, hue, swatch)), label('What they say when you come', greeting), nav(null, 'Go in'));
  }
  show(Math.max(0, [...names.values()].indexOf(at)));
}
