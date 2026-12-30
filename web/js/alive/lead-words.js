// In a talk of several he asks them to walk with him: "Take a walk with us", "Tesla, lead us to the terrace", "Take us to Plato's cave", "Stop" (docs/CIRCLE.md, "They walk with you").
// Read strictly, sentence by sentence, as wish.js does: a tale, a doubt, a wish for later moves nobody.  Pure: no page, no world; tests/js/lead-words.test.mjs.
//
//   leadWords(text, { people, walking })   -> null, or
//        { do: 'stop', only }              only while they walk: it ends at once.  only: he has said nothing else
//        { do: 'on', only }                "walk on", while they stand at a stop
//        { do: 'walk', who, to, foot, sure, any }
//             who: whom he wants to lead (an id), or null: nobody named      to: his words for the goal ('the terrace'), or ''
//             foot: he said walk or lead, not only go or take                 sure: a walk is meant whatever the goal is called ("take a walk to clear our heads");
//             any: "somewhere beautiful": where is theirs to say             else a goal that nobody knows means that these were only words ("lead us to a conclusion")
//             there / back: "take us there", "take us back"
//   goalIn(words, list)                    -> the entry of list ({ id, title, also? }) whose name these words begin with, or null
//   people: whoever is here, [{ id, name, short, called: [] }]
import { clauses, fold, LATER } from './wish.js';
import { pickName } from './acts.js';
import { forms } from '../ui/circle-words.js';

const US = '(?:us|me)(?: both| all| two| three)?(?: together)?', END = "(?![\\p{L}'])", re = s => new RegExp(`^(?:${s})${END}`, 'u');
/** What may stand before the thing itself in a sentence that asks for it. */
const BEFORE = new RegExp(`^(?:hey|hi|hello|ok|okay|so|and|then|now|well|oh|ah|yes|yeah|sure|please|just|alright|all right|great|good|perfect|wonderful|come on|come|first|next|maybe|perhaps|friends|my friends|gentlemen|everybody|everyone|dear|my dear|my love|actually|let's|lets|let us|(?:would|do) you (?:like|care|want) to|shall we|how about|what about|why don't (?:we|you)|(?:can|could|may|might|shall|should|will|would) (?:we|i|you|one of you|somebody|someone|any of you|the \\w+ of you)|(?:i|we)(?:'d| would) (?:like|love)(?: (?:you|us|one of you|somebody))?(?: all| both)? to|(?:i|we) (?:want|wanna|need)(?: (?:you|us|one of you|somebody))?(?: all| both)?(?: to)?|it(?:'s| is) time (?:to|for)|time for|one of you|somebody|someone|go ahead and|to|all|both|both of us|all of us|you|you two|together|also|again|quickly|finally|have|let)${END} ?`, 'u');
const WALK = '(?:walk|stroll|wander|tour|promenade|ramble|little walk)', ADJ = "(?:(?:little|short|long|nice|quick|slow|quiet|evening|morning|night|lovely|good|real|proper|small|guided|relaxing|leisurely) )*";
/** A walk by its name. */
const NOUN = re(`(?:(?:take|have|make|do|go|going|taking|having) (?:${US} )?(?:(?:for|on|out for) )?)?(?:a|another|one more|our) ${ADJ}${WALK}|give ${US} (?:a|the) ${ADJ}tour|(?:walk|stroll|wander) (?:with ${US}|together|around|about|a bit|a little)|show ${US} (?:around|round|about)|(?:walk|guide) ${US} (?:around|round|about)`);
/** Somebody goes ahead. */
const AHEAD = re(`(?:lead|show ${US}|you lead|show) (?:the|your) way|lead on|(?:go|walk) (?:on )?ahead(?: of ${US})?|(?:lead|guide) ${US}(?= *$)|(?:take|be in) the lead|lead(?= *$)`);
/** On foot to somewhere. */
const FOOT = re(`(?:lead|guide|walk|escort) ${US}|walk|stroll|wander`);
/** By whatever way there is. */
const TAKE = re(`(?:take|bring) ${US}|show ${US}|go|head|move`);
const SHOWS = re(`show ${US}`);
// An activity only starts a walk when its target matches an actual local
// stop. "Play a song" and "use your imagination" are ordinary conversation.
const ACTIVITY = /^(?:play|use|demonstrate|stand (?:by|at|beside)|sit (?:by|at|on)|dance (?:by|at|on)) (.+)$/;
/** Behind it, and it changes nothing. */
const SMALL = re(`with (?:${US}|you|you all|them)|together|all together|all|both|now|please|then|a bit|a little|a while|for a (?:while|bit|moment|little|walk)|around(?: here)?|round|here|outside|out|again|first|today|tonight|this evening|my friends?|friends|everybody|everyone|if you (?:like|want|please|will)|thank you|thanks|on|instead`);
const TOWARD = re('(?:(?:over|down|up|out|back|on|along|in|off|straight|right) )*(?:to|into|towards?|toward|through|around|round|along|past|across|inside|in|at|of)'), LOOSE = /^(?:(?:over|down|up|out|back|on|along|in|off) )*(?:through|around|round|along|past|across|in|at|of)(?![\p{L}'])/u;
const SOMEWHERE = /^(?:some ?where|some ?place|any ?where|where ?ver|(?:a|one of your|your)(?: (?:most|very))?(?: (?:favou?rite|beautiful|special|secret|nice|cool|quiet|magical|good))+ (?:place|spot|room|corner)s?)(?![\p{L}'])/u;
const STOP = /^(?:(?:please|ok|okay|now|hey|oh) )*(?:(?:let's|let us|we|can we|could we) )?(?:just )?(?:stop(?: (?:here|there|walking|it|the walk|leading))?|end the walk|wait(?: here| there| up)?|halt|hold (?:on|up)|hang on|stay(?: here| there)?|stand still|pause(?: here)?|(?:one|a|just a) (?:moment|second|minute)|not so fast|(?:that's|that is) (?:enough|far enough|far)|enough(?: walking)?|rest(?: here)?|(?:it's|it is) (?:good|nice|fine) here)(?: (?:please|now|here|everybody|everyone|all|friends|my friends|a (?:moment|minute|second)|for (?:me|us)|for a (?:moment|minute|second|while|bit)|thank you|thanks))*$/;
const ON = /^(?:(?:please|ok|okay|now|and|then|so|well|good) )*(?:(?:let's|let us|we can|shall we) )?(?:(?:walk|lead|move) (?:on|along)|keep (?:walking|going|moving)|(?:go|carry) on walking|continue (?:the walk|walking)|where (?:next|to next)|next)(?: (?:please|now|then|together))*$/;
/** Said of a walk, not asked for. */
const TALE = /^(?:not|never|don't|do not)(?![\p{L}'])/u;

const tidy = s => s.replace(/\s+/g, ' ').trim();
export function leadWords(text, { people = [], walking = false } = {}) {
  const t = String(text || ''); if (!t.trim() || t.length > 400) return null;
  const all = people.flatMap(p => forms(p).map(f => [f, p.id])).sort((a, b) => b[0].length - a[0].length), ends = /^(?:[ ']|$)/;
  const name = s => all.find(([f]) => s.startsWith(f) && ends.test(s.slice(f.length)) && !s.slice(f.length).startsWith("'"));
  const said = clauses(fold(t.toLowerCase())).map(fold), rest = []; let who = null, stops = false, on = false;
  /** Names and small words are taken off the front; the first name is the one he speaks to. */
  const bare = (s, met) => { for (let i = 0; i < 24 && s; i++) { const n = name(s); if (n) { met.who ||= n[1]; s = s.slice(n[0].length).trim(); if (/^(?:and|or) /.test(s) && name(s.replace(/^(?:and|or) /, ''))) s = s.replace(/^(?:and|or) /, ''); continue; } const m = BEFORE.exec(s); if (!m) break; if (/^(?:all|both|you|together|to|have|let|go|come)$/.test(m[0].trim()) && !s.slice(m[0].length).trim()) break; s = s.slice(m[0].length).trim(); } return s; };
  let found = null;
  for (const c of said) {
    const met = { who: null };
    if (walking) { let q = c; for (;;) { const n = name(q); if (!n) break; met.who ||= n[1]; q = q.slice(n[0].length).trim(); } if (!q) { who ||= met.who; continue; } if (STOP.test(q)) { stops = true; continue; } if (ON.test(q)) { on = true; continue; } const w = /^(?:(?:now|then|and|ok|okay|please|yes) )*(?:over )?(?:to|towards?) (.+)$/.exec(q), g = w && goal('to ' + w[1]); if (g && g.to) { found = { who: met.who, foot: true, sure: false, ...g }; continue; } }
    // "follow Tesla", "Tesla leads (the way)", "let Tesla lead"
    { const f = /^(?:(?:let's|let us|shall we|we|i|can we|please|and|then|now) )*follow (?:the |professor |dr )?/.exec(c), n = f && name(c.slice(f[0].length)); if (n) { found ||= {}; found.who ||= n[1]; const s = c.slice(f[0].length + n[0].length).trim(), g = goal(s); if (g === null) { if (Object.keys(found).length === 1) found = null; rest.push(c); continue; } Object.assign(found, { foot: true, sure: !s || !g.to }, g); continue; } }
    let s = bare(c, met); if (!s) { if (met.who) who ||= met.who; else rest.push(c); continue; }              // (a name by itself: "Tesla, …", "…, Tesla")
    if (TALE.test(s) || LATER.test(c.replace(/\bif you (?:like|want|please|will|can|would)\b/g, ' '))) { rest.push(c); continue; }
    const activity = ACTIVITY.exec(s);
    if (activity) {
      found ||= { who: met.who, to: activity[1], activity: true };
      continue;
    }
    if (met.who) s = s.replace(/^(leads|takes|guides|walks) /, (m, v) => ({ leads: 'lead', takes: 'take', guides: 'guide', walks: 'walk' })[v] + ' ').replace(/^leads$/, 'lead');
    const noun = NOUN.exec(s), ahead = !noun && AHEAD.exec(s), foot = !noun && !ahead && FOOT.exec(s), take = !noun && !ahead && !foot && TAKE.exec(s), m = noun || ahead || foot || take; let g = m && goal(s.slice(m[0].length).trim(), !!take);
    if (ahead && /^lead$/.test(ahead[0]) && !met.who && g && !g.to) g = null;                                  // ("lead" by itself is a metal as well)
    if (!g || (take && !(g.to || g.any || g.there || g.back)) || (foot && /^(?:walk|stroll|wander)$/.test(foot[0]) && !(g.to || g.any) && !/^(?:let's|lets|let us|shall we|can we|could we|(?:i|we)(?:'d| would)|how about|why don't)/.test(c))) { rest.push(c); continue; }
    const f = { who: met.who, foot: !take, sure: !!noun || !!ahead && !g.to, ...g, ...(SHOWS.test(m[0]) && take ? { shows: true } : {}) };
    if (!found || (f.to && !found.to)) found = { ...f, who: f.who || (found && found.who) || null }; else found.who ||= f.who;
  }
  if (stops && !found) return { do: 'stop', only: !rest.length };
  if (!found) return on ? { do: 'on', only: !rest.length } : null;
  return { do: 'walk', who: found.who || who || null, to: found.to || '', foot: !!found.foot, sure: !!found.sure, ...(found.activity ? { activity: true } : {}), ...(found.any ? { any: true } : {}), ...(found.there ? { there: true } : {}), ...(found.back ? { back: true } : {}), ...(found.shows ? { shows: true } : {}) };
}
/** What stands behind the verb: { to } the goal, { any }, { there }, { back }, {} nothing more, null: something else, and it was no walk he meant. */
function goal(s, go = false) {
  for (let i = 0; i < 12 && s; i++) {
    if (/^there(?![\p{L}'])/u.test(s)) return { there: true }; if (/^back(?: (?:there|again|please|now|where we were|to where we were))*$/.test(s)) return { back: true };
    if (SOMEWHERE.test(s)) return { any: true };
    const t = TOWARD.exec(s); if (t) { const g = tidy(s.slice(t[0].length)); if (SOMEWHERE.test(g)) return { any: true }; if (/^(?:here|us|me|you)?$/.test(g)) return {}; if (!(SMALL.test(s) && /^(?:around|round|in|on|out|along) ?(?:here|together|for|with|a|please|now)?$/.test(s))) return { to: g, ...(LOOSE.test(t[0]) ? { loose: true } : {}) }; }
    const m = SMALL.exec(s); if (m) { s = tidy(s.slice(m[0].length)); continue; }
    if (/^(?:and|so|but|while|as|because|for|before) /.test(s)) return {}; if (/^(?:the|a|your|his|her|my|our|\p{L}+'s) /u.test(s) && go) return { to: s };
    return null;
  }
  return {};
}

const NEXT = new Set('and or with please now then again together so for where that which at in on from by near under beside there here because while as if to too first instead is thank thanks'.split(' '));
/** The longest beginning of his words that names one of them; what follows must not make something else of it ("the library card"). */
export function goalIn(words, list) {
  const w = tidy(fold(String(words || '').toLowerCase()).replace(/[^\p{L}\p{N}' -]+/gu, ' ')).replace(/^(?:(?:the|a|an|your|our|my|his|her|that|this) )+/, '').split(' ').filter(Boolean);
  for (let k = Math.min(8, w.length); k > 0; k--) { if (k < w.length && !NEXT.has(w[k])) continue; const s = w.slice(0, k).join(' '); if (s.replace(/[^\p{L}]/gu, '').length < 3) return null; const r = pickName(s, list); if (r) return r; }
  return null;
}
