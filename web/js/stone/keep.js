// STONES AND TASKS.  A thought worth keeping becomes a stone: from a talk ("Keep a stone" in the conversation) or by hand.  Here they are kept,
// tested, said better, melted into one, and let go.  A task is handed to a persona and worked on while you walk about.
import { h, ask, sheet, button, label, during } from './ui.js';

export const TIERS = [['ordinary', 'It is nice to know'], ['significant', 'I will use it'], ['profound', 'It changes how I see something'], ['life_changing', 'It changes what I do'], ['transcendent', 'Everything else leans on it']];
export const SURE = [[0.45, 'a hunch'], [0.6, 'likely'], [0.75, 'fairly sure'], [0.88, 'sure'], [0.97, 'as sure as I get']];
const STAGE = { ore: 'Ore', cut: 'Cut', crystal: 'Crystal', radiant: 'Radiant', transcendent: 'Philosopher’s stone' };
export const who = (people, id) => (people.find(p => p.persona === id) || {}).display_name || id;

export const folk = async ctx => (await ctx.once('personas', () => ctx.api.personas(), true).catch(() => [])).filter(p => p.persona !== 'commons');
/** Shows a stone where it stands: the realm is raised again, so that it is there. */
export function showStone(ctx, s) { ctx.chat?.close?.(); history.replaceState(null, '', `#/temple/${s.persona}/stone/${s.id}`); window.__empyrean.realms.refresh(); }

/** The words a stone could be made of: what is marked in the talk, or else the last whole sentence that was said. */
function offered() {
  const sel = String(getSelection() || '').replace(/\s+/g, ' ').trim(), log = document.querySelector('.ch-log');
  if (sel.length > 5 && log && log.contains(getSelection().anchorNode)) return sel.slice(0, 2000);
  const last = [...document.querySelectorAll('.ch-log .ch-msg.persona')].pop(), all = (last ? last.textContent : '').replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]+/g) || [];
  return (all.map(x => x.trim()).filter(x => x.length > 12 && !x.endsWith('?')).pop() || '').slice(0, 400);
}

export async function keep(ctx, { persona, session = '', claim, melt = [], pair, chamber, source } = {}) {
  const words = claim ?? offered(), people = await folk(ctx), temple = persona ? await ctx.api.temple(persona).catch(() => null) : null;
  if (source && !source.open) return;
  let saved = false;
  const s = sheet(pair ? 'Hieros Gamos · The third thought' : melt.length ? 'Melt them into one' : 'Keep a stone', {
    onclose: () => chamber?.light(saved ? { step: 'third', born: true, one: 1, dawn: 1 } : undefined),
  });
  chamber?.light({ step: 'take', sun: 1, moon: 1, one: 0 });
  const text = h('textarea', { class: 'field plain', rows: 4, maxlength: 2000, required: true }); text.value = words;
  const whom = h('select', { class: 'field plain' }, people.map(p => h('option', { value: p.persona, text: p.display_name, selected: p.persona === persona })));
  const room = h('select', { class: 'field plain' }, h('option', { value: '', text: 'let it find its place' }), ((temple && temple.rooms) || []).map(r => h('option', { value: r.id, text: r.name })));
  const tier = h('select', { class: 'field plain' }, TIERS.map(([v, t], i) => h('option', { value: v, text: t, selected: i === (melt.length ? 2 : 1) }))), sure = h('select', { class: 'field plain' }, SURE.map(([v, t], i) => h('option', { value: v, text: t, selected: i === (melt.length ? 2 : 1) })));
  const open = h('input', { type: 'checkbox' }), go = h('button', { type: 'submit', class: 'btn primary', text: melt.length ? 'Melt them' : 'Keep it' });
  const combine = pair?.every(x => x.id) && h('input', { type: 'checkbox', onchange: e => { go.textContent = e.target.checked ? 'Melt both into one' : 'Keep it'; } });
  s.body.append(h('form', { class: 'st-form', onsubmit: e => { e.preventDefault(); during(s, go, async () => {
    const sources = combine?.checked ? pair : melt;
    const made = await ask('/x/stones', { persona: whom.value || persona, session: whom.value === persona ? session : '', claim: text.value, room: room.value, tier: tier.value, confidence: Number(sure.value), unresolved: open.checked, melt: sources.map(m => m.id), melt_claims: sources.map(m => m.claim) });
    saved = true;
    s.body.replaceChildren(h('p', { class: 'st-lede', text: made.strongest ? 'It is the strongest stone of your world. It stands in the middle now.' : `It is kept, with ${who(people, made.persona)}.` }), worth(made), h('div', { class: 'st-nav' }, button('Go on talking', s.close, 'quiet'), h('span', { class: 'grow' }), button('Show me', () => { s.close(); showStone(ctx, made); }, 'primary')));
  }); } },
  pair || melt.length ? h('ul', { class: 'st-melt' }, (pair || melt).map(m => h('li', { text: m.claim }))) : h('p', { class: 'st-lede', text: 'One thought, in one sentence, that you would like to find again. Change the words until they are yours.' }),
  label(pair || melt.length ? 'What do they say together?' : 'The thought', text), !session && label('Who keeps it?', whom), h('div', { class: 'st-two' }, label('How much does it matter?', tier), label('How sure are you?', sure)), session && temple && temple.rooms.length > 1 && label('Where does it belong?', room),
  combine && h('label', { class: 'st-check' }, combine, 'Melt both originals into this stone. They will leave their places but stay in its history.'),
  h('label', { class: 'st-check' }, open, 'It is still an open question'), h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), go)));
  text.focus(); if (pair) s.say('Edit the new thought here. Closing without saving leaves your stones unchanged.');
  else if (!words) s.say('Mark some words in the talk first, or write it yourself.');
}

export const worth = s => { const bar = h('i'); bar.style.setProperty('width', Math.round(s.value.value * 100) + '%'); return h('div', { class: 'st-worth ' + s.value.stage }, h('b', { text: STAGE[s.value.stage] }), h('span', { class: 'bar' }, bar), h('span', { text: s.held ? `held ${s.held} ${s.held === 1 ? 'time' : 'times'}` : 'not tested yet' })); };

export async function stones(ctx, { tab = 'stones', world } = {}) {
  const s = sheet('The work', { wide: true }), people = await folk(ctx), chosen = new Map(), waiting = async () => (await ask('/x/sparks').catch(() => ({ sparks: [] }))).sparks.length;
  const tabs = h('div', { class: 'st-tabs', role: 'tablist' }), page = h('div', {}); s.body.append(tabs, page);
  const count = async () => { const [n, w] = await Promise.all([waiting(), ask('/x/waiting').catch(() => ({ lessons: 0 }))]); for (const [id, text, k] of [['sparks', 'Sparks', n], ['lessons', 'Lessons', w.lessons]]) { const b = tabs.querySelector(`[data-tab=${id}]`); if (b) b.textContent = k ? `${text} (${k})` : text; } };
  const sparks = async () => (await import('./sparks.js')).sparksPage(ctx, s, page, people), dreams = async () => (await import('./dreams.js')).dreamsPage(ctx, s, page, people, () => tab === 'dreams'), lessons = async () => (await import('./lessons.js')).lessonsPage(ctx, s, page, people, () => tab === 'lessons'), art = async () => (await import('./art.js')).artPage(ctx, s, page, people, world);
  const open = async t => { tab = t; s.say(''); s.el.scrollTop = 0; tabs.replaceChildren(...[['stones', 'Stones'], ['sparks', 'Sparks'], ['dreams', 'Dreams'], ['lessons', 'Lessons'], ['art', 'Art'], ['talks', 'Talks'], ['tasks', 'Tasks']].map(([id, text]) => h('button', { type: 'button', role: 'tab', 'data-tab': id, 'aria-selected': String(id === t), text, onclick: () => open(id).catch(e => s.say(e.message, true)) })), h('span', { class: 'grow' }), h('button', { type: 'button', text: 'Your world…', onclick: () => { s.close(); world(); } })); count(); await { stones: list, sparks, dreams, lessons, art, talks, tasks }[t](); };
  addEventListener('stone-sparks', count); s.el.addEventListener('close', () => removeEventListener('stone-sparks', count));

  async function list() {
    const all = (await ask('/x/stones?all=1')).stones, stand = all.filter(x => x.state === 'stands').sort((a, b) => b.value.value - a.value.value), gone = all.filter(x => x.state !== 'stands'), melt = button('Melt them into one', () => { s.close(); keep(ctx, { persona: [...chosen.values()][0].persona, claim: '', melt: [...chosen.values()] }); }, 'primary');
    chosen.clear(); melt.hidden = true;
    const join = button('Hieros Gamos · Unite ideas', async () => {
      const { union } = await import('./union.js');
      s.close(); union(ctx, [...chosen.values()]);
    });
    const act = (x, act, words) => async e => { await during(s, e.currentTarget, async () => { await ask('/x/stones/' + x.id, { do: act, words }); await list(); }); };
    const asks = (x, act, question, value = '') => e => { const box = e.currentTarget.closest('li'), f = h('textarea', { class: 'field plain', rows: 2, maxlength: 2000 }); f.value = value; box.querySelector('.st-ask')?.remove(); const go = button('Do it', ev => during(s, ev.currentTarget, async () => { await ask('/x/stones/' + x.id, { do: act, words: f.value }); await list(); })); box.append(h('div', { class: 'st-ask' }, label(question, f), go)); f.focus(); };
    page.replaceChildren(...[
      h('p', { class: 'st-lede', text: stand.length ? 'A stone grows when it matters, when you are sure of it, and when it holds against a challenge. The strongest stands in the middle of your world. When one matters most, is sure and has held three times, it is a philosopher’s stone.' : 'No stone yet. Talk with somebody. When a thought deserves it, they hold it out to you, or you press “Keep a stone” in the conversation yourself.' }),
      h('div', { class: 'st-nav' }, join, h('small', { text: 'Two thoughts, questions or stones' })),
      h('ul', { class: 'st-stones' }, stand.map((x, i) => h('li', { class: i ? '' : 'first' }, h('div', { class: 'st-top' }, h('input', { type: 'checkbox', 'aria-label': 'Choose for union or melting', onchange: e => { e.target.checked ? chosen.set(x.id, x) : chosen.delete(x.id); melt.hidden = chosen.size < 2; join.disabled = chosen.size > 2; } }), h('p', { text: x.claim })),
        h('small', { text: who(people, x.persona) + (x.unresolved ? ' · still an open question' : '') }), worth(x),
        h('div', { class: 'st-acts' }, button('It held', asks(x, 'held', 'Against what did it hold?'), 'quiet'), button('Say it better', asks(x, 'word', 'In better words', x.claim), 'quiet'), button(x.unresolved ? 'It is settled' : 'It is a question again', act(x, x.unresolved ? 'settle' : 'open'), 'quiet'), button('It broke', asks(x, 'shatter', 'What broke it? The shards are kept.'), 'quiet'), button('Show me', () => { s.close(); showStone(ctx, x); }, 'quiet'))))),
      h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), melt), !!gone.length && h('details', {}, h('summary', { text: `${gone.length} that do not stand any more` }), h('ul', { class: 'st-gone' }, gone.map(x => h('li', { text: `${x.claim} (${x.state === 'melted' ? 'melted into stone ' + x.into : 'shattered: ' + (x.events[x.events.length - 1].detail || 'no reason given')})` }))))].filter(Boolean));
  }

  async function talks() {
    const all = (await Promise.all(people.map(async p => ((await ask('/x/talks/' + p.persona)).talks || []).map(t => ({ ...t, persona: p.persona }))))).flat().sort((a, b) => b.last - a.last);
    page.replaceChildren(h('p', { class: 'st-lede', text: all.length ? 'Every talk has a place in the ground. Take one up again and its place grows.' : 'No talk yet. Walk up to somebody and speak.' }),
      h('ul', { class: 'st-stones' }, all.slice(0, 60).map(t => h('li', {}, h('p', { text: t.first.length > 160 ? t.first.slice(0, 160) + '…' : t.first }), h('small', { text: `${who(people, t.persona)} · ${t.turns} ${t.turns === 1 ? 'turn' : 'turns'} · ${new Date(t.last * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` }),
        h('div', { class: 'st-acts' }, button('Take it up again', () => { s.close(); ctx.chat.open(t.persona, { session: t.id }); }, 'quiet'))))));
  }

  async function tasks() {
    const [rows, door, art, { piece }] = await Promise.all([ask('/x/tasks').then(r => r.tasks), ask('/x/door').catch(() => ({ seen: {} })), ask('/x/art').then(r => r.pieces).catch(() => []), import('./art.js')]), guests = door.open ? Object.keys(door.seen) : [], words = h('textarea', { class: 'field plain', rows: 3, maxlength: 8000, placeholder: 'Read my three stones about time and tell me where they disagree.' }), whom = h('select', { class: 'field plain' }, people.map(p => h('option', { value: p.persona, text: p.display_name })));
    const go = h('button', { type: 'submit', class: 'btn primary', text: 'Hand it over' }), by = h('select', { class: 'field plain' }, h('option', { value: '', text: 'they do, here' }), h('option', { value: 'door', text: `an agent at the door (${guests.slice(0, 2).join(', ')})` }));
    page.replaceChildren(h('form', { class: 'st-form', onsubmit: e => { e.preventDefault(); during(s, go, async () => { await ask('/x/tasks', { persona: whom.value, words: words.value, by: guests.length ? by.value : '' }); await tasks(); }); } },
      h('p', { class: 'st-lede', text: 'Give somebody a piece of work and walk on. The answer waits here.' }), guests.length ? h('div', { class: 'st-two' }, label('For whom?', whom), label('Who does the work?', by)) : label('For whom?', whom), label('What is to be done?', words), h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), go)),
    h('ul', { class: 'st-stones' }, rows.map(t => h('li', {}, h('p', { text: t.words }), h('small', { text: `${who(people, t.persona)} · ${{ waiting: t.by === 'door' ? 'waits at the door' : 'waiting', working: 'at work', done: 'done', failed: 'it failed' }[t.state] || t.state}${t.worker ? ' · ' + t.worker : ''}` }), t.answer && h('details', { open: t === rows[0] }, h('summary', { text: 'The answer' }), h('div', { class: 'st-answer', text: t.answer.replace(/(\*{1,3})(\S[^*\n]*)\1/g, '$2') }), t.state === 'done' && button('Keep a stone from it', () => { s.close(); keep(ctx, { persona: t.persona, claim: '' }); }, 'quiet')), art.filter(x => (t.art || []).includes(x.id)).map(x => piece(x, people, { say: s.say }))))));
    if (rows.some(t => t.state === 'waiting' || t.state === 'working')) setTimeout(() => { if (s.el.isConnected && tab === 'tasks' && !words.value) tasks().catch(() => {}); }, 2500);
  }
  await open(tab).catch(e => s.say(e.message, true));
}
