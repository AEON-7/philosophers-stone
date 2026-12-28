// The words of a talk of several (docs/CIRCLE.md): what he means when he asks somebody to join, and what the page says to him.  Pure: no page, no network; tests/js/circle.test.mjs.
//
//   invitation(text, people)   -> { who: [ids], only } | null      `only`: the sentence is the invitation and nothing else, so nothing is left to be said to anybody
//   farewell(text, people)     -> id | EVERYBODY | null            "send Nikola home", "Nikola, you may go home"; "thank you, you may all go home"
//   people: [{ id, name, short, called: [] }]
//   endingOf(close, names)     -> { text, go }                     why they stopped, in plain words; go: the word on the button that lets them go on, or ''
//   lampOf(...)                                                    what the little lamp beside a name says
//   readingTime(letters)                                           s: how long somebody reads a line, when no voice sets the pace

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/Æ/g, 'Ae').replace(/æ/g, 'ae').toLowerCase();
/** Every way he may call one of them, the longest first. */
export function forms(p) {
  const l = [p.name, p.short, ...(p.called || [])].filter(Boolean).map(fold), first = fold(p.name).split(' ');
  if (first.length > 1 && first[0].length > 2) l.push(first[0]); return [...new Set(l)].sort((a, b) => b.length - a.length);
}
const names = people => { const all = []; for (const p of people) for (const f of forms(p)) all.push([f, p.id]); return all.sort((a, b) => b[0].length - a[0].length); };

const PLEASE = "(?:please |now |ok(?:ay)?,? |so,? |and |then |well,? |yes,? |oh,? )*", LET = "(?:let's |let us |shall we |can we |could we |could you |can you |would you |will you |i(?:'d| would) like to |i want to |we should |why don't we )?";
const TO = "(?: (?:to (?:join|come|talk|sit|be|speak)|join|joins|in|over|here|too|as well|into)\\b[^.?!]*)?";
export function invitation(text, people) {
  const t = fold(text).replace(/\s+/g, ' ').trim(); if (!t || t.length > 400) return null;
  const all = names(people); if (!all.length) return null;
  const one = `(?:${all.map(([f]) => esc(f)).join('|')})`, list = `(${one}(?:(?:, | and |, and | & )${one})*)(?![\\p{L}\\p{N}'])`, US = '(?:us|me)(?![\\p{L}\\p{N}])';
  const ways = [
    `${LET}invite ${list}${TO}`,                                                            // invite Tesla (to join us)
    `${LET}(?:bring|fetch|call|get) ${list} (?:in|over|here|too|to us|into (?:this|the) (?:talk|room|conversation|circle))`,      // bring Nikola in
    `${LET}(?:ask|tell) ${list} (?:to (?:join|come|sit)|in|over)\\b[^.?!]*`,               // ask Plato to join us
    `(?:let|have) ${list} (?:join|come|sit)\\b[^.?!]*`,                                     // let Tesla join us
    `(?:can|could|may|might|shall|should) ${list} (?:please )?(?:join|come (?:in|over|to us|and join))\\b[^.?!]*`,                // can Tesla join us?
    `${list},? (?:please |do |will you |would you |can you |could you |won't you |why don't you )*(?:come (?:and )?|come over and |sit down and )?join ${US}[^.?!]*`,   // Nikola, join us
    `${list},? (?:please )?come (?:in|over|here|to us)(?: please)?`,
    `(?:please )?(?:come (?:and )?)?join ${US},? ${list}`,                                   // join us, Nikola
  ];
  for (const s of t.split(/(?<=[.!?…])\s+/)) for (const w of ways) {
    const m = new RegExp(`^${PLEASE}${w}[,.!?… ]*(?:please|thank you|thanks)?[,.!?… ]*$`, 'u').exec(s); if (!m) continue;
    const found = m.slice(1).find(g => g && all.some(([f]) => g.includes(f))); let rest = found; const who = [];
    for (const [f, id] of all) { const r = new RegExp(`(?<![\\p{L}\\p{N}])${esc(f)}(?![\\p{L}\\p{N}])`, 'u'), k = r.exec(rest); if (k) { who.push([k.index, id]); rest = rest.slice(0, k.index) + ' '.repeat(f.length) + rest.slice(k.index + f.length); } }
    const ids = [...new Set(who.sort((a, b) => a[0] - b[0]).map(x => x[1]))];
    if (ids.length) return { who: ids, only: t.split(/(?<=[.!?…])\s+/).filter(x => /[\p{L}\p{N}]/u.test(x) && !/^(?:please|thank you|thanks)[.!]*$/.test(x)).length === 1 };
  }
  return null;
}
export const EVERYBODY = '*';
const ALL_GO = (() => {
  const all = '(?:all of (?:you|them)|both of (?:you|them)|the (?:two|three|four|five|six|seven|eight) of (?:you|them)|all|both|everybody|everyone|gentlemen|(?:my )?friends|them|them all)', thanks = '(?:(?:thank you|thanks|goodbye|good night|bye)(?: so much| very much)?(?:,? (?:to )?(?:you )?' + all + ')?[,.!]* )*';
  return new RegExp(`^${PLEASE}${thanks}(?:(?:and |now )*(?:send ${all}(?: back)? home|let ${all} go(?: home)?|${all},? (?:you )?(?:can|may) (?:all |both )?(?:go|leave)|you (?:can|may) (?:all|both|all of you) (?:go|leave)|you are (?:all|both) (?:free to go|dismissed)|(?:you're|you are) dismissed|(?:let's |let us )?(?:end|close|dissolve) (?:the|this|our) (?:gathering|circle|council|meeting|talk)|(?:the|this|our) (?:gathering|circle|council|meeting) is over)(?: (?:home|now|then|here|for (?:today|tonight|now)))*|(?:goodbye|good night|bye),? (?:to )?(?:you )?${all})(?:[,.!]* (?:please|thank you|thanks)(?: ${all})?)?[.! ]*$`, 'u');
})();
export function farewell(text, people) {
  const t = fold(text).replace(/\s+/g, ' ').trim(); if (!t || t.length > 120) return null; if (ALL_GO.test(t)) return EVERYBODY;
  for (const [f, id] of names(people)) {
    const n = esc(f); if (new RegExp(`^${PLEASE}(?:send ${n} home|let ${n} go home|say goodbye to ${n}|(?:thank you|thanks|goodbye|good night|bye),? ${n},? (?:you (?:can|may) (?:go|leave)|that is all|that's all)(?: (?:home|now))*|${n},? you (?:can|may) (?:go|leave)(?: (?:home|now))*|${n},? go home(?: now)?)(?: please)?[.! ]*$`, 'u').test(t)) return id;
  }
  return null;
}

const list = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
export const listed = list;
/** What somebody was about to do with a tool: "Tesla wanted to ...". */
export const toolWords = n => ({ terminal: 'work at the computer\u2019s command line', send_message: 'send a message', write_file: 'write a file', patch: 'change a file', delegate_task: 'give work to other agents', cronjob: 'set a clock that starts work later', image_generate: 'have a picture made', browser: 'open a web browser' })[String(n || '')] || `use the tool \u201c${String(n || '?').replace(/[_-]+/g, ' ')}\u201d`;

/** close: { why, left, who?, tool? }.  mode: 'say' | 'talk' | 'work' | 'page'. */
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']; export const count = n => COUNT[n] || String(n);
export function endingOf({ why, left = 0, who = '', tool = '' }, { mode = 'say', turns = null } = {}) {
  const more = left > 0 ? `${left} ${left === 1 ? 'turn is' : 'turns are'} left.` : '', own = mode === 'talk' || mode === 'work', again = left > 0 ? 'Go on' : mode === 'work' ? 'Work on' : 'Talk on';
  switch (why) {
    case 'wait': return { text: who ? `${who} is waiting for you.` : '', go: '' };
    case 'quiet': return own ? { text: 'Nobody has anything to add. It is quiet until you say something.', go: '' } : { text: '', go: '' };
    case 'spent': return { text: mode === 'page' ? '' : `Their ${count((turns && turns[mode]) || (mode === 'work' ? 12 : 8))} turns are over.`, go: mode === 'page' ? '' : again };
    case 'stopped': return { text: own ? `They have stopped and are listening to you. ${more}`.trim() : '', go: own ? again : '' };
    case 'tool': return { text: `${who || 'Somebody'} wanted to ${toolWords(tool)}, and you had not asked for it. That was ended at once, and the group has stopped; what had already begun may have happened. If you want it, ask ${who || 'them'} for it yourself.`, go: own ? again : '' };
    case 'odd': return { text: `${who || 'Somebody'} went on writing in your name, as if you had said something. That part was thrown away, nobody else was given it, and the group has stopped. You can let them go on.`, go: again };
    case 'slow': return { text: 'They waited a long time for the voice and have stopped.', go: own ? again : '' };
    case 'busy': return { text: 'The model is busy with something else. Try again in a moment.', go: own ? again : '' };
    case 'not_reached': return { text: who ? `${who} cannot be reached just now.` : 'Nobody could be reached just now.', go: own ? again : '' };
    case 'lost': return { text: 'The connection was lost. What was said is kept.', go: own ? again : '' };
    default: return { text: '', go: '' };
  }
}
/** How a line ended, where that is not plain from its words. */
export const howOf = how => ({ cut: 'broken off', stopped: 'stopped before the first sentence', failed: 'could not answer', not_reached: 'could not be reached', silent: 'said nothing', unheard: 'nobody heard this' })[how] || '';

/** One persona's lamp: speaks, thinks, ready (the answer is there, and another's voice is still speaking), passed, waits (for him), away, listens. */
export function lampOf(p, { speaking = null, thinking = null, ready = [], passed = [], waits = null, away = [] } = {}) {
  return p === speaking ? 'speaks' : p === thinking ? 'thinks' : ready.includes(p) ? 'ready' : waits === p ? 'waits' : away.includes(p) ? 'away' : passed.includes(p) ? 'passed' : 'listens';
}
export const LAMPS = { speaks: 'speaks', thinks: 'thinks', ready: 'has an answer', passed: 'nothing to add', waits: 'waits for you', away: 'not reached', listens: 'listens' };

export const readingTime = letters => Math.min(24, Math.max(1.6, 0.8 + letters / 19));
