// She has offered to take him somewhere, and he answers in words: is that a yes?  (docs/ALIVE.md, "He is never carried off")
// Strict on purpose.  Only a sentence that says nothing but yes, or that plainly says "take me there", moves him; anything more, anything
// else, another place's name, a question or a doubt leaves the offer where it is, with its buttons.
const flat = s => ' ' + String(s || '').toLowerCase().replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/[^\p{L}\p{N}'?.!,;]+/gu, ' ').replace(/([?.!,;])/g, ' $1 ').replace(/\s+/g, ' ').trim() + ' ';
const DOUBT = /\b(?:no|nope|not|don't|dont|won't|can't|cannot|never|wait|later|stop|before|first|instead|but|until|unless|if|other|else|another|rather|stay|here|back|tomorrow|soon|maybe|perhaps|someday|almost|already|been|was|were)\b/;
const ASKS = /\b(?:shall we|(?:can|could|will|would) (?:we go|you (?:take|bring|lead) (?:me|us)))\b/;
// every one of these is a yes by itself; the longer ones first
const YES = [
  /\bwhat are we waiting for\b/g, /\bi(?:'d| would) (?:really )?(?:love|like) (?:that|to (?:see (?:it|that)|come(?: along)?(?: with you)?|go(?: there)?(?: with you)?|follow you))\b/g, /\bi(?:'d| would) (?:really )?(?:love|like) to\b/g,
  /\bi (?:want to|wanna) (?:go(?: there)?|see (?:it|that)|come(?: along)?)\b/g, /\b(?:can|could|will|would) you (?:please )?(?:take|bring|lead) (?:me|us)\b/g, /\b(?:please )?(?:take|bring|lead) (?:me|us)\b/g,
  /\bshow (?:me|us)(?: (?:it|that))?\b/g, /\b(?:shall|can|could) we(?: go)?\b/g, /\b(?:let's|lets|let us) (?:go|do (?:it|that)|see(?: it)?)\b/g, /\bi(?:'ll| will) (?:come|follow)(?: along)?(?: with)?(?: you)?\b/g,
  /\bi(?:'m| am) (?:coming|ready|right behind you)\b/g, /\bsounds (?:good|great|lovely|wonderful|perfect|beautiful|amazing|nice)\b/g, /\b(?:lead (?:the way|on)|after you|go ahead|on we go|with pleasure|of course|why not|do it|do that|all right|i'm in)\b/g,
  /\b(?:yes|yeah|yea|yep|yup|aye|sure|ok|okay|absolutely|definitely|certainly|gladly|alright|please)\b/g,
];
const WITH = /\b(?:thank you|thanks|with you|my (?:dear|friend)|right away|right now)\b/g;
const SMALL = new Set("oh ah aah ooh mm mmm mhm hm hmm well now then and so there the a to your it that together dear great good wonderful perfect beautiful lovely amazing nice right yes".split(' '));
const plain = w => w.replace(/'s$/, '');

/** `place`: the words by which the offered place may be called; `who`: her name. */
export function consents(text, { place = [], who = '' } = {}) {
  let s = flat(text); const named = new Set([...place, who].flatMap(p => String(p || '').toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, ' ').split(/[\s-]+/)).filter(w => w.length > 2).map(plain));
  if (s.length > 160) return false;
  const doubts = s.replace(/\bwhy not\b/g, ' yes ').replace(/\b(?:here (?:i|we) (?:come|go))\b/g, ' yes ');
  if (DOUBT.test(doubts) || (s.includes('?') && !ASKS.test(s) && !/\b(?:why not|what are we waiting for)\b/.test(s))) return false;
  s = doubts; let said = 0;
  for (const y of YES) s = s.replace(y, () => { said++; return ' '; });
  if (!said) return false;
  const left = s.replace(WITH, ' ').replace(/[?.!,;]/g, ' ').trim().split(/\s+/).filter(Boolean);
  return left.every(w => SMALL.has(w) || named.has(plain(w)));
}

/** A plain no: the offer goes. */
export const declines = text => /^ (?:(?:oh|ah|hm+|well|sorry|thank you|thanks) ?,? ?)*(?:no|nope|nah|not (?:now|yet|today|tonight|really)|(?:maybe )?later|another time|(?:let's|lets|let us) stay|stay|wait|i(?:'d| would) (?:rather|like to|love to|prefer to) stay|i want to stay)\b/.test(flat(text));
