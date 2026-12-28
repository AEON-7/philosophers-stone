// The mood a reply has when she wrote none: a short list of words, no model.  It is small and passes; a [[feel ...]] of hers always wins, and what is
// guessed here is never told to her as her own feeling.  Never sad, stern, longing or shy by rule.
//
//   const g = createGuess();  g.begin();  const f = g.hear(words so far) -> { joy: 0.4 } | null;  g.own()  (she wrote one herself)
const RULES = [
  ['concerned', 0.4, /\b(i['’]m sorry|i am sorry|careful|take care|be gentle)\b/i],
  ['tender', 0.4, /\b(remember|dear|my friend)\b/i],
  ['wonder', 0.4, /\b(look at|stars?|how beautiful|the sea|the moon)\b/i],
  ['joy', 0.4, /\bwonderful\b|![\s"”’)]|!$/i],
  ['thoughtful', 0.3, /\?[\s"”’)]|\?$/],
];
export const EVERY = 6, LASTS = 20;

export function guess(text) { for (const [m, k, re] of RULES) if (re.test(String(text || ''))) return { [m]: k }; return null; }

export function createGuess({ clock = () => performance.now() / 1000 } = {}) {
  let done = false, was = '', before = '', at = -99;
  return {
    begin() { before = was; was = ''; done = false; },
    own() { done = true; was = ''; },
    /** Whole sentences only: half a word says nothing yet.  At most one change in a reply, never the same in two replies running. */
    hear(said) {
      if (done) return null;
      const end = Math.max(...['.', '!', '?', '\n'].map(c => String(said).lastIndexOf(c))); if (end < 8 || clock() - at < EVERY) return null;
      const f = guess(String(said).slice(0, end + 1)); if (!f) return null;
      const m = Object.keys(f)[0]; if (m === before) return null;
      done = true; was = m; at = clock(); return f;
    },
  };
}
