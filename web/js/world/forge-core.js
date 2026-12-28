// What the Forge shows, in plain words (no three.js).  `look` turns the server's counts into the handful of numbers the hall draws,
// `strikes` says which of them rose between two looks, `words` writes every label and card.  Nothing here invents a count.
//
// In this edition the forge is a mirror, not a machine: it shows the model your personas speak through and what your talks have left
// behind.  Nothing is trained here.  The hall has two crucibles, a map between them, three moulds, four racks and a hearth; this file
// says what each stands for:
//   the anvil     the model            the hearth   every turn that was spoken
//   crucible west talks                crucible east stones kept          (each is full at eight; the vessels keep their old keys, `refuse` and `comply`)
//   the map       lights when both are full: enough lies here to look back on
//   the racks     stones by their stage, and talks that led to a stone     the moulds   what could be done next, by you or your agent
export const NEED = 8;                                    // talks and stones that fill a crucible
export const SHOWN = 60;                                  // ingots a rack can hold; the label says the true number

const MOULDS = ['refresh_map', 'hunt', 'train_cycle'];
export const MOULD_NAMES = { refresh_map: 'Look back', hunt: 'Open questions', train_cycle: 'The empty mould' };
const RACK_NAMES = { gold: 'Radiant stones', good: 'Crystals', bad: 'Ore and cut', pairs: 'Fruitful talks' };
const VESSEL = { refuse: 'refuse', comply: 'comply', good: 'racks', bad: 'racks', gold: 'racks', pairs: 'racks', refresh_map: 'moulds', hunt: 'moulds', train_cycle: 'moulds', turns: 'hearth' };

const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const count = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const left = v => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(NEED, NEED - Math.ceil(v))) : 0);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

const blank = state => ({ state, demo: false, reason: '', detail: '', model: '', host: '', checkpoint: null, turns: 0, talks: 0, stones: 0, questions: 0,
  refuse: { have: 0, of: NEED }, comply: { have: 0, of: NEED }, mapReady: false, ingots: { good: 0, bad: 0, gold: 0 }, pairs: 0, kinds: {}, rungs: {},
  moulds: { refresh_map: false, hunt: false, train_cycle: false }, others: [] });

/** `forge` is the answer of api.x.forge(), `status` of api.x.forgeStatus() (server/counts.py).  sealed: not this visitor's · cold: no model set, or it does not answer · lit: counts */
export function look(forge, status, opts = {}) {
  if (!forge || forge.allowed !== true) return blank('sealed');
  const st = obj(status);
  if (st.connected !== true) {
    const L = blank('cold'); L.reason = text(st.reason, 40) || (forge.configured === false ? text(forge.reason, 40) || 'not configured' : 'unreachable'); L.detail = text(st.detail, 200); return L;
  }
  const L = blank('lit'); L.demo = !!(opts.demo || st.demo);
  const models = (Array.isArray(st.models) ? st.models : []).filter(m => m && typeof m === 'object' && !Array.isArray(m)).slice(0, 16);
  if (!models.length) return L;
  let m = models[0]; for (const x of models) if (count(x.turns) > count(m.turns)) m = x;
  const stage = obj(m.by_stage), kind = obj(m.by_kind), need = obj(m.needed_to_light), has = k => m[k] !== undefined;
  L.model = text(m.model_name, 120); L.host = text(m.base_url_host, 120); L.turns = count(m.turns); L.talks = count(m.talks); L.stones = count(m.stones); L.questions = count(m.questions);
  L.pairs = count(m.pairs ?? m.training_pairs);
  L.ingots = has('by_stage') ? { gold: count(stage.radiant) + count(stage.transcendent), good: count(stage.crystal), bad: count(stage.ore) + count(stage.cut) } : { gold: count(kind.gold), good: count(kind.good), bad: count(kind.bad) };
  L.kinds = { refuse: L.talks, comply: L.stones, ...L.ingots };
  L.refuse.have = has('talks') ? Math.min(NEED, L.talks) : left(need.refuse); L.comply.have = has('stones') ? Math.min(NEED, L.stones) : left(need.comply);
  L.mapReady = L.refuse.have === NEED && L.comply.have === NEED;
  L.moulds = has('talks') ? { refresh_map: L.mapReady, hunt: L.questions > 0, train_cycle: false } : Object.fromEntries(MOULDS.map(k => [k, obj(m.proposals)[k] === true]));
  L.others = models.filter(x => x !== m).map(x => ({ model: text(x.model_name, 120), turns: count(x.turns), pairs: count(x.pairs), checkpoint: null })).sort((a, b) => b.turns - a.turns);
  return L;
}

/** The hall before the server has said anything. */
export function waiting() { return blank('waiting'); }

/** Which counts rose between two looks: [{ key, by, vessel }]. */
export function strikes(prev, next) {
  if (!prev || !next || prev.state !== 'lit' || next.state !== 'lit' || prev.model !== next.model) return [];
  const out = [], rose = (key, a, b) => { if (b > a) out.push({ key, by: b - a, vessel: VESSEL[key] || 'anvil' }); };
  for (const k of ['refuse', 'comply', 'good', 'bad', 'gold']) rose(k, count(obj(prev.kinds)[k]), count(obj(next.kinds)[k]));
  rose('pairs', count(prev.pairs), count(next.pairs));
  for (const k of MOULDS) rose(k, obj(prev.moulds)[k] === true ? 1 : 0, obj(next.moulds)[k] === true ? 1 : 0);
  rose('turns', count(prev.turns), count(next.turns));
  return out;
}

const WHY = {
  'not configured': 'No model is set yet. The first-start page asks for one; settings.toml holds it.',
  unreachable: 'The model did not answer. The program or machine it runs on may be off or out of reach.',
  refused: 'The model’s server turned the key away.',
  'bad answer': 'Something answered at that address, but not like a model server.',
};

export function subtitle(L) {
  if (!L || L.state === 'sealed') return 'sealed';
  if (L.state === 'waiting') return 'no word yet';
  if (L.state === 'cold') return 'waiting for a model';
  if (L.demo) return 'a demonstration, not live counts';
  return L.model || 'no model yet';
}

/** Every label and card of the hall: { text, sub, data } by the thing it belongs to. */
export function words(L) {
  const W = { subtitle: subtitle(L), racks: {}, moulds: {} };
  if (!L || L.state === 'sealed') { W.anvil = { text: 'The Forge', sub: 'sealed', data: { note: 'The Forge is sealed.' } }; return W; }
  if (L.state === 'waiting') { W.anvil = { text: 'The Forge', sub: 'no word yet', data: { note: 'The server has not answered yet.' } }; return W; }
  if (L.state === 'cold') { W.anvil = { text: 'The forge is cold', sub: L.reason, data: { note: WHY[L.reason] || 'The model could not be reached.', reason: L.reason, detail: L.detail || null } }; return W; }
  const demo = L.demo ? 'A demonstration: these counts are made up.' : '';
  W.anvil = { text: L.model || 'No model yet', sub: L.host || '', data: { note: demo || 'The model your personas speak through. It is not changed by anything in this hall.', model: L.model || null, served_from: L.host || null,
    turns: String(L.turns), talks: String(L.talks), stones: String(L.stones), other_models: L.others.length ? L.others.map(o => `${o.model || 'unnamed'} (${plural(o.turns, 'turn')})`).join(' · ') : null } };
  for (const [k, name, n, note] of [['refuse', 'Talks', L.talks, 'Every conversation is poured here.'], ['comply', 'Stones', L.stones, 'Every stone you kept is poured here.']]) {
    const h = L[k].have, more = NEED - h;
    W[k] = { text: `${name} · ${h} of ${NEED}`, sub: more ? `${more} more to fill it` : 'full', data: { note: demo || note, held: `${h} of ${NEED}`, in_all: String(n) } };
  }
  W.map = { text: 'The Map', sub: L.mapReady ? 'lit' : 'dark', data: { note: L.mapReady ? 'Both crucibles are full: enough lies here to look back on. Ask a persona what your stones have in common.' : 'It stays dark until both crucibles are full.', talks: `${L.refuse.have} of ${NEED}`, stones: `${L.comply.have} of ${NEED}` } };
  const M = { refresh_map: ['Look back over your stones with a persona.', L.moulds.refresh_map ? 'ready' : 'when the map is lit'], hunt: ['Stones that still carry an open question.', L.questions ? plural(L.questions, 'open question') : 'none yet'],
    train_cycle: ['Training a model is not part of this edition. The mould stays empty.', 'nothing is trained here'] };
  for (const k of MOULDS) W.moulds[k] = { text: MOULD_NAMES[k], sub: M[k][1], data: { note: M[k][0] } };
  const rack = { gold: L.ingots.gold, good: L.ingots.good, bad: L.ingots.bad, pairs: L.pairs };
  for (const k of Object.keys(rack)) W.racks[k] = { text: `${RACK_NAMES[k]} · ${rack[k]}`, sub: rack[k] > SHOWN ? `${SHOWN} shown` : '' };
  W.racks.data = { note: demo || 'Your stones by their stage, and the talks that led to one. A rack holds sixty; the numbers here are the true ones.', radiant: String(rack.gold), crystals: String(rack.good), ore_and_cut: String(rack.bad), fruitful_talks: String(rack.pairs) };
  W.hearth = { text: 'The hearth', sub: plural(L.turns, 'turn') + ' spoken', data: { note: 'Every turn of every talk is ore on this heap.', turns: String(L.turns) } };
  return W;
}
