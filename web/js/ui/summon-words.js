// The few words that call somebody, keep them or send them home, said in a talk or typed after "/" (docs/SUMMON.md).
// Pure; tests/js/summon-words.test.mjs.  Only short sentences are read: a story in which somebody says "come here" calls nobody.
//
//   wordsFor('Celina, come here', known) -> { do: 'summon' | 'dismiss' | 'follow' | 'stay', who: 'celina' | null, also?: ['tesla'] }  | null
//   lineFor('summon celina', known)      -> the same for a typed line ("/summon celina", "/dismiss", "/follow")
//   known: [{ id, names: [..] }]
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim();
const SUMMON = /^(?:come|come (?:here|over|over here|by|to me|(?:and )?join (?:me|us)|to where i am|to my side|on over|and see me)|come (?:and )?(?:sit|sit down|stand|walk) (?:with|beside|by|next to) me|join (?:me|us)(?: here)?|sit with me|summon|i summon you|appear|(?:take a |go for a )?walk (?:with me|together)|be here with me|meet me here|i (?:want|need) you here)$/;
const FOLLOW = /^(?:come with me(?: (?:to|into|through) .{2,40})?|come along(?: with me)?|follow me|go together|walk along with me)$/;
const STAY = /^(?:stay|stay here|wait here|wait for me(?: here)?|don't follow(?: me)?|do not follow(?: me)?|stop following(?: me)?)$/;
const HOME = /^(?:that is all|that's all|that will be all|that'll be all|you (?:may|can) (?:go|leave)(?: home)?|go (?:back )?home|goodbye for now|leave me)$/;
// "lead the way", "take me for a walk", "show me around", and with a goal: "take me to the sea", "lead the way to the honeycomb hall"
const LEAD = /^(?:(?:lead|show me) the way|lead on|take me (?:for|on) a (?:little |short |long )?walk|(?:go for|take) a (?:little |short |long )?walk(?: with me)?|show me around(?: here)?|give me a tour|guide me|walk me around)$/;
const LEAD_TO = /^(?:(?:lead|show me) the way to|lead me to|take me to|walk me to|walk with me to|guide me to) (.{3,48})$/;
// a small word before such a sentence, or a small ending after it, changes nothing: "ok", "yes", "come on" … "for a moment", "now please"
const BEFORE = /^(?:hey|hi|hello|dear|my dear|oh|ok|okay|yes|yeah|so|well|now|and|please|come on|let's|let us|(?:can|could|would|will) you|thank you(?: so much| very much)?|thanks) /;
const AFTER = / (?:please|now|right now|then|for a (?:moment|minute|second|while|bit)|for now|for today|dear|my (?:dear|friend|love)|if you (?:like|want|please)|thank you|thanks)$/;
const SAID = [['lead', LEAD], ['follow', FOLLOW], ['stay', STAY], ['dismiss', HOME], ['summon', SUMMON]];
/** The sentence itself, or what is left of it when one small word after another is taken off either end. */
function meant(t) { const m = SAID.find(([, re]) => re.test(t)); if (m) return { do: m[0], to: null }; for (const re of [BEFORE, AFTER]) if (re.test(t)) { const r = meant(t.replace(re, '')); if (r) return r; } const w = LEAD_TO.exec(t); return w ? { do: 'lead', to: w[1] } : null; }

function named(text, known) {
  let best = null;
  for (const k of known || []) for (const n0 of [k.id, ...(k.names || [])]) {
    const n = plain(n0); if (n.length < 2) continue;
    if ((' ' + text + ' ').includes(' ' + n + ' ') && (!best || n.length > best.n.length)) best = { id: k.id, n };
  }
  return best;
}
export function wordsFor(said, known = []) {
  if (String(said || '').length > 90) return null;
  const all = plain(said); if (!all) return null;
  // the names taken out (two may be called in one breath): what is left must be one of the sentences, whole
  let rest = all; const who = []; for (let k = 0; k < 2; k++) { const n = named(rest, known); if (!n) break; who.push(n.id); rest = plain((' ' + rest + ' ').replace(' ' + n.n + ' ', ' ')); }
  const act = meant(rest); return act ? { do: act.do, who: who[0] || null, ...(act.do === 'lead' ? { to: act.to } : {}), ...(who[1] && who[1] !== who[0] ? { also: [who[1]] } : {}) } : null;
}
export function lineFor(line, known = []) {
  const t = plain(String(line || '').replace(/^\s*\/+/, '')), m = /^(summon|call|ask|dismiss|send home|follow|stay)(?: (.*))?$/.exec(t);
  if (m) {
    const act = { summon: 'summon', call: 'summon', ask: 'summon', dismiss: 'dismiss', 'send home': 'dismiss', follow: 'follow', stay: 'stay' }[m[1]], rest = (m[2] || '').trim();
    if (!rest) return { do: act, who: null, rest: '' };
    const exact = named(rest, known); if (exact) return { do: act, who: exact.id, rest };
    const starts = (known || []).filter(k => [k.id, ...(k.names || [])].some(n => plain(n).split(' ').some(w => w.startsWith(rest))));
    return { do: act, who: starts.length ? starts[0].id : null, rest, maybe: starts.map(k => k.id) };
  }
  return null;
}
