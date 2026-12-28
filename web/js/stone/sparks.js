// SPARKS: thoughts that are held out to the person, by a persona in a talk, by a dream or by an agent at the door (server/sparks.py, docs/STONES.md).
// A card shows one; whoever sees it keeps it, says it better first, or lets it go.  Nothing becomes a stone in any other way.
import { h, ask, button, label, during } from './ui.js';
import { TIERS, SURE, who, folk, worth, showStone } from './keep.js';

const mark = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.9 5 3.6 7.9 8.5 9.5-4.9 1.6-7.6 4.5-8.5 9.5-.9-5-3.6-7.9-8.5-9.5 4.9-1.6 7.6-4.5 8.5-9.5z"/></svg>';
const TITLE = {
  stone: (n, x) => x.from === 'dream' ? `From a dream of ${n}` : `A thought from ${x.from === 'agent' ? x.by || 'an agent' : n}`,
  doubt: (n, x) => `${x.from === 'agent' ? x.by || 'An agent' : n} doubts one of your stones`,
  better: (n, x) => `${x.from === 'agent' ? x.by || 'An agent' : n} would say it better`,
  melt: (n, x) => `${x.from === 'agent' ? x.by || 'An agent' : n} sees one thought in ${x.stones.length === 2 ? 'two' : x.stones.length} of your stones`,
};
const ASK = { stone: ['Keep it', 'Let it go'], melt: ['Melt them into one', 'Leave them'], better: ['Take these words', 'Leave it as it is'] };

/** One spark as a card.  `said(text, bad)` tells what goes wrong; `done(answer)` when it was decided. */
export function card(ctx, x, people, { say = () => {}, done = () => {} } = {}) {
  const name = who(people, x.persona), s = { say }, el = h('div', { class: 'st-spark', 'data-spark': x.id }), acts = h('div', { class: 'st-acts' });
  const head = h('small', { class: 'st-from' }); head.innerHTML = mark; head.append(TITLE[x.kind](name, x));
  const decide = async body => {
    const r = await ask('/x/sparks/' + x.id, body), made = r.stone;
    if (!made) el.replaceChildren(h('small', { text: x.kind === 'doubt' || x.kind === 'better' ? 'Your stone stays as it is.' : 'Let go.' }));
    else if (made.state === 'shattered') el.replaceChildren(h('small', { text: 'It broke. Its shards are kept, with the reason.' }));
    else el.replaceChildren(h('small', { text: body.do === 'held' ? 'It held, and it has grown.' : body.do === 'open' ? 'It is a question again.' : made.strongest ? 'It is the strongest stone of your world. It stands in the middle now.' : `It is kept, with ${who(people, made.persona)}.` }), h('p', { text: made.claim }), worth(made), h('div', { class: 'st-acts' }, button('Show me', () => { el.closest('dialog')?.close(); showStone(ctx, made); }, 'quiet')));
    el.classList.add('done'); dispatchEvent(new CustomEvent('stone-sparks')); done(r);
  };
  const act = (text, body, cls = 'quiet') => button(text, e => during(s, e.currentTarget, () => decide(body)), cls);
  const words = () => {
    const f = h('textarea', { class: 'field plain', rows: 3, maxlength: 600, 'aria-label': 'In your words' }); f.value = x.claim;
    const pick = (rows, at) => h('select', { class: 'field plain' }, rows.map(([v, t], i) => h('option', { value: v, text: t, selected: i === at }))), tier = pick(TIERS, x.kind === 'melt' ? 2 : 1), sure = pick(SURE, 1);
    const go = button(ASK[x.kind][0], e => during(s, e.currentTarget, () => decide({ do: 'keep', words: f.value, ...(x.kind === 'better' ? {} : { tier: tier.value, confidence: Number(sure.value) }) })), 'primary');
    el.querySelector('.st-claim')?.remove();
    acts.replaceChildren(h('div', { class: 'st-ask' }, f, x.kind !== 'better' && h('div', { class: 'st-two' }, label('How much does it matter?', tier), label('How sure are you?', sure)), go)); f.focus();
  };
  if (x.kind === 'doubt') acts.append(act('My stone holds', { do: 'held' }, 'primary'), act('It is a question again', { do: 'open' }), act('It broke', { do: 'shatter' }), act('That is no doubt', { do: 'let go' }));
  else acts.append(act(ASK[x.kind][0], { do: 'keep' }, 'primary'), button('Say it better', words, 'quiet'), act(ASK[x.kind][1], { do: 'let go' }));
  const of = x.kind !== 'stone' && x.of && h('ul', { class: 'st-of' }, x.of.map(o => h('li', { text: o.claim })));
  el.append(head, ...[of, h('p', { class: 'st-claim', text: x.claim }), x.why && h('small', { text: x.why })].filter(Boolean), acts);
  return el;
}

/** In a talk: the cards stand under the answer they came with. */
export function inTalk(ctx, log) {
  let people = null;
  const near = () => log.scrollHeight - log.scrollTop - log.clientHeight < 160, top = el => { log.scrollTop = Math.min(log.scrollHeight, el.offsetTop - log.offsetTop - 10); };      // on a phone the talk is low: the thought must be seen, not only its buttons
  const add = async x => {
    people ||= await folk(ctx);
    if (log.querySelector(`[data-spark="${CSS.escape(x.id)}"]`)) return;
    const el = card(ctx, x, people, { say: (text, bad) => { let p = el.querySelector('.st-say'); if (!p) el.append(p = h('p', { class: 'st-say', role: 'status' })); p.textContent = text; p.classList.toggle('bad', !!bad); } }), stay = near();
    log.append(el); el.addEventListener('click', () => setTimeout(() => { if (el.offsetHeight > log.clientHeight) top(el); }, 60)); if (stay) { log.scrollTop = log.scrollHeight; setTimeout(() => { if (el.isConnected && near()) top(el); }, 350); }
  };
  return { add, async again(persona, session) { if (session) for (const x of (await ask('/x/sparks?persona=' + encodeURIComponent(persona)).catch(() => ({ sparks: [] }))).sparks.filter(x => x.session === session).reverse()) await add(x); } };
}

/** The tab in "The work". */
export async function sparksPage(ctx, s, page, people) {
  const all = (await ask('/x/sparks')).sparks;
  page.replaceChildren(h('p', { class: 'st-lede', text: all.length ? 'Thoughts that are held out to you. A spark becomes a stone only when you keep it.' : 'Nothing waits for you just now. Somebody holds a thought out when it deserves it: in a talk, after a dream, or an agent at the door.' }),
    h('div', { class: 'st-sparks' }, all.map(x => card(ctx, x, people, { say: s.say }))));
}
