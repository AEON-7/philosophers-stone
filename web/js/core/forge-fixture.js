// Made-up forge counts for `?forge=demo`: the same shapes the server answers with at /x/forge and
// /x/forge/status, so the Forge realm and the Forge panel can be looked at without a forge behind them.
// No persona is listed, so the demo can never send a tag from a conversation.
//
// Each call to forgeStatusDemo() is one "look". Every second look one more tag has landed, in the
// order below, so a visitor who waits sees the crucibles fill, the map become ready and a mould fill.
const ORDER = ['comply', 'refuse', 'good', 'comply', 'refuse', 'gold', 'refuse', 'bad', 'comply', 'good', 'gold'];
const START = { refuse: 5, comply: 5, impossible: 1, good: 7, bad: 2, gold: 3 };
let looks = 0;

/** What /x/forge answers for the owner. */
export function forgeDemo() {
  return { allowed: true, configured: true, reason: null, personas: [], demo: true };
}

/** What /x/forge/status answers when a forge is connected. Pass `at` to pin the look (tests). */
export function forgeStatusDemo(at) {
  const n = Math.min(ORDER.length, Math.floor((at ?? looks++) / 2));
  const kind = { ...START };
  for (let i = 0; i < n; i++) kind[ORDER[i]]++;
  const need = k => Math.max(0, 8 - kind[k]);
  const lit = need('refuse') === 0 && need('comply') === 0;
  return {
    connected: true,
    demo: true,
    at: 1797700000 + (at ?? looks) * 20,
    schema: 'demo',
    models: [{
      model_name: 'demonstration-model',
      base_url_host: 'forge.example',
      turns: 21 + n,
      by_kind: kind,
      by_rung: { delivered: kind.comply - 1, attempted: 1, dodge: 2, refused: kind.refuse - 3, broken: 1, excluded: kind.impossible },
      needed_to_light: { refuse: need('refuse'), comply: need('comply') },
      training_pairs: kind.good + kind.gold,
      proposals: { refresh_map: lit, hunt: false, train_cycle: kind.gold >= 5 },
      active_checkpoint: null,
    }],
  };
}
