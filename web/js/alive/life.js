// What a figure does at home while nobody speaks with her (docs/ALIVE-HOME.md, "Her life between turns").
//
// A quiet rule, not a thought: every twenty minutes the hour, the place and what her body can do pick one thing for her. The same
// place at the same minute gives the same thing on every device, without a word between them. She does only what she can: a pose her
// body does not have yet is not picked, so she never says she reads while she stands.
//
//   pick({ persona, date, spots, can, mood })   -> { do, at, title, key }      pure
//   phrase(choice)                               -> 'on her bed with a book'   what is true to say of it once she is there
//   const life = createLife({ persona, spots, body, clock })
//   life.where({ place, d, t })                  -> the id of the place she goes to next, or null: she stays (figure.js `lives`)
//   life.now(state)                              -> { do, at, title, says } only while she really is there; { going, title } on the way; or null
//   life.line(state)                             the words under her name: 'walking', what she does, or the spot she stands at; '' when it is none of hers
//   life.feel({ longing: 0.6 })                  what she told of herself weighs for half an hour
const SLOT = 20 * 60e3, BEAT = 5 * 60e3, FELT = 30 * 60e3, NEAR = 7, PAUSE = 45;

/** What an hour asks for, in the order of the design; `at`: which spots suit it, by their names. */
const HOURS = [
  { from: 5, to: 11, ways: [{ do: 'stand', at: /window|balcony|rail|threshold/ }, { do: 'stroll' }, { do: 'pour' }] },
  { from: 11, to: 17, ways: [{ do: 'stroll' }, { do: 'admire' }, { do: 'paint' }, { do: 'sit' }] },
  { from: 17, to: 22, ways: [{ do: 'stand', at: /receive|home|welcome|threshold/ }, { do: 'stroll' }, { do: 'lean' }, { do: 'admire' }] },
  { from: 22, to: 29, ways: [{ do: 'read' }, { do: 'write' }, { do: 'admire', at: /balcony|rail|window|sea|vault|altar/ }, { do: 'lie' }] },
];
/** What a mood asks for before the hour does. */
const FEELS = {
  longing: [{ do: 'lean' }, { do: 'admire', at: /balcony|rail|window|sea/ }], playful: [{ do: 'dance' }, { do: 'stroll' }], joy: [{ do: 'dance' }, { do: 'stroll' }],
  thoughtful: [{ do: 'write' }, { do: 'read' }, { do: 'admire' }], sad: [{ do: 'lean' }, { do: 'sit' }], wonder: [{ do: 'admire' }], calm: [{ do: 'read' }, { do: 'admire' }],
};
/** On her feet, at any spot she can stand at: these need no pose of their own. */
const FEET = new Set(['stand', 'stroll', 'admire']);

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; }

/** spots: [{ id, title, pose }] (pose 'stand' when it says nothing); can: the things her body has. */
export function pick({ persona = '', date, spots = [], can = ['stand', 'stroll', 'admire'], mood = null }) {
  const have = new Set(can), t = date.getTime(), local = t - date.getTimezoneOffset() * 60e3, slot = Math.floor(local / SLOT), beat = Math.floor(local / BEAT);
  const seed = persona + '|' + spots.map(s => s.id).join(',') + '|';
  const feet = spots.filter(s => FEET.has(s.pose || 'stand'));
  const fit = w => {
    if (!have.has(w.do)) return [];
    const all = FEET.has(w.do) ? feet : spots.filter(s => s.pose === w.do);
    return w.at ? all.filter(s => w.at.test(s.id)) : all;
  };
  const hour = date.getHours() + (date.getHours() < 5 ? 24 : 0), ways = HOURS.find(h => hour >= h.from && hour < h.to).ways;
  const felt = mood && Object.entries(mood).filter(([, k]) => k >= 0.3).sort((a, b) => b[1] - a[1])[0];
  const open = l => l.filter(w => fit(w).length);
  let list = felt && FEELS[felt[0]] ? open(FEELS[felt[0]]).slice(0, 1) : [];
  if (!list.length) list = open(ways);
  if (!list.length) list = open([{ do: 'stand' }]);
  if (!list.length) return null;
  const way = list[hash(seed + slot) % list.length], at = fit(way);
  // a stroll goes on from spot to spot; on her feet at one place she does not stand for twenty minutes; at a book she stays
  const s = way.do === 'stroll' ? at[(hash(seed + slot) + beat) % at.length] : at[hash(seed + (FEET.has(way.do) ? beat : slot) + 'at') % at.length];
  return { do: way.do, at: s.id, title: s.title || '', key: slot + ':' + s.id };
}

const DOING = { sit: 'sitting', lean: 'leaning on the rail', lie: 'lying down', read: 'reading', write: 'writing', paint: 'painting', pour: 'pouring', dance: 'dancing' };
/** The words for it: where she stands, or what she does. A title that is no place in words ("her dais") gets its "at". */
export function phrase(c) {
  if (!c) return '';
  if (!FEET.has(c.do)) return DOING[c.do] || '';
  const t = (c.title || '').trim();
  return /^(her|his|their|the|an?)\s/i.test(t) ? 'at ' + t : t;
}

export function createLife({ persona, spots, body = null, clock = () => new Date() }) {
  let mood = null, until = 0, near = null, last = null;
  const can = () => (body ? [...FEET, ...Object.keys(body.can().things || {})] : [...FEET]);
  const choose = () => { if (mood && clock().getTime() > until) mood = null; return pick({ persona, date: clock(), spots, can: can(), mood }); };
  return {
    feel(m) { mood = m && Object.keys(m).length ? { ...m } : null; until = clock().getTime() + FELT; },
    where({ place, d = Infinity, t = 0 }) {
      // he has just come near: she stays a moment with him; if he says nothing she goes on with her day
      if (d < NEAR) { near ??= t; if (t - near < PAUSE) return null; } else if (d > NEAR + 2) near = null;
      last = choose();
      if (!last) return null;
      if (last.at !== place) return last.at;
      if (!FEET.has(last.do) && body) body.act({ do: 'be', name: last.do, target: last.at });
      return null;
    },
    now(st) {
      if (!last || !st) return null;
      if (st.goal) return { going: true, at: st.goal.id, title: st.goal.title || '' };
      if (st.place !== last.at || (st.mode !== 'idle' && st.mode !== 'wait')) return null;
      if (!FEET.has(last.do) && !(st.pose === last.do)) return null;           // she stands beside the bed: she does not read
      return { do: last.do, at: last.at, title: last.title, says: phrase(last) };
    },
    line(st) {
      if (!st) return '';
      if (st.goal || st.mode === 'walk') return 'walking';
      const s = st.mode === 'idle' || st.mode === 'wait' ? spots.find(x => x.id === st.place) : null;
      return (this.now(st) || {}).says || (s ? phrase({ do: 'stand', title: s.title }) : '');
    },
  };
}
