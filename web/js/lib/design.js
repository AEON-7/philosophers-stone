// Design tokens (temple/design@1) — loader + PURE resolvers (no THREE, no DOM) so the
// value law can be unit-tested in node: stone parameters depend only on the server-computed value
// record (templelib/value.py), the persona hue and quality — never on claim text.
export const FALLBACK = {
  spec: 'temple/design@1', version: 'fallback',
  quality: {
    high: { particles: 400, emanations: true, threads: true }, med: { particles: 160, emanations: true, threads: true },
    low: { particles: 40, emanations: false, threads: true }, still: { particles: 0, emanations: false, threads: true },
  },
  materials: {
    ore: { geometry: 'icosa-4', hsl: [0.07, 0.18, 0.30], coreLight: 0.45, facet: 0.15, lump: 0.35, glow: 0, iridescence: 0, sparkle: 0, personaTint: 0, emanations: ['dust'] },
    cut: { geometry: 'icosa-1', hsl: [0.09, 0.55, 0.42], coreLight: 0.62, facet: 0.85, lump: 0.06, glow: 0.12, iridescence: 0, sparkle: 0.3, personaTint: 0.5, emanations: ['warm-ray', 'sigil'] },
    crystal: { geometry: 'bipyramid', hsl: [0.53, 0.45, 0.50], coreLight: 0.75, facet: 1, lump: 0, glow: 0.35, iridescence: 0, sparkle: 0.8, personaTint: 0.5, emanations: ['prism-glints', 'sigil'] },
    radiant: { geometry: 'dodeca', hsl: [0.12, 0.85, 0.50], coreLight: 0.70, facet: 1, lump: 0, glow: 0.45, iridescence: 0.15, sparkle: 1, personaTint: 0, emanations: ['aura', 'motes', 'sigil'] },
    transcendent: { geometry: 'compound-star', hsl: [0.76, 0.50, 0.55], coreLight: 0.80, facet: 1, lump: 0, glow: 0.55, iridescence: 1, sparkle: 1, personaTint: 0, emanations: ['aura', 'motes', 'halo-rings', 'sigil'] },
  },
  sizeFromValue: { min: 0.32, span: 0.42 },
  modifiers: { held: { max: 3, unlocks: { at: 3, emanation: 'rings' } } },
  emanations: {
    dust: { minStage: 'ore', quality: ['high', 'med'], cost: { particles: 18 }, enabled: true, scale: 1, color: '#c8a27a' },
    'warm-ray': { minStage: 'cut', quality: ['high', 'med', 'low', 'still'], cost: { particles: 0 }, enabled: true, scale: 1, color: '#ffd9a0' },
    'prism-glints': { minStage: 'crystal', quality: ['high', 'med'], cost: { particles: 6 }, enabled: true, scale: 1, color: '#bff3ff' },
    aura: { minStage: 'cut', quality: ['high', 'med', 'low', 'still'], cost: { particles: 0 }, enabled: true, scale: 1, color: null },
    motes: { minStage: 'radiant', quality: ['high', 'med'], cost: { particles: 40 }, enabled: true, scale: 1, color: null },
    rings: { minStage: 'crystal', quality: ['high', 'med', 'low'], cost: { particles: 0 }, enabled: true, scale: 1, color: '#ffe7a8' },
    'halo-rings': { minStage: 'transcendent', quality: ['high', 'med'], cost: { particles: 0 }, enabled: true, scale: 1, color: null },
    sigil: { minStage: 'cut', quality: ['high', 'med', 'low'], cost: { particles: 0 }, enabled: true, scale: 1, color: null },
  },
  // v0.4.2: the sacred figure drawn in light beneath a stone. A pure function of the VALUE stage (not overridable).
  sigils: { cut: 'vesica', crystal: 'seed-of-life', radiant: 'metatron', transcendent: 'flower-of-life' },
  threads: {
    supports: { color: '#ffd27a', width: 0.05, flow: 0.6, arc: 0.35 },
    contradicts: { color: '#ff5a7a', width: 0.05, flow: -0.9, arc: 0.55 },
    refines: { color: '#8fe3ff', width: 0.04, flow: 0.35, arc: 0.25 },
  },
  threadView: { nearDist: 10, farDist: 48, maxGrow: 3.2, maxBright: 1.8, beads: true, proposedAlpha: 0.55 },
  usageHalo: { enabled: true, color: '#cfe8ff', maxOpacity: 0.5, recentHours: 24 },
  resonance: { enabled: true, color: '#c9d8ff', maxOpacity: 0.3 },
  pavement: { enabled: true, color: null, opacity: 0.6, maxSeeds: 233, inner: 11, outer: 31 },
  gloryArc: { enabled: true, color: null, opacity: 0.55 },
  processional: { enabled: true, color: null, opacity: 0.5, tiles: 13, bands: true },
  genesis: { enabled: true, color: null, opacity: 0.6 },
  growthRings: { enabled: true, color: null, opacity: 0.55, max: 7 },
  seasonWheel: { enabled: true, opacity: 0.9, year: true },
  domeRose: { enabled: true, color: null, opacity: 0.5 },
  roomRose: { enabled: true, color: null, opacity: 0.5 },
  roseRays: { enabled: true, color: null, opacity: 0.45 },
  keplerCrown: { enabled: true, color: null, opacity: 0.5 },
  columnLamps: { enabled: true, color: null, opacity: 0.6 },
  goldenSpiral: { enabled: true, color: null, opacity: 0.45 },
  hallYear: { enabled: true, color: null, opacity: 0.55 },
  moonCourse: { enabled: true, color: null, opacity: 0.55 },
  roomLamps: { enabled: true, color: null, opacity: 0.6 },
  archKeys: { enabled: true, color: null, opacity: 0.6 },
  libraryShelves: { enabled: true, color: null, opacity: 0.6 },
  mirrorDepths: { enabled: true, color: null, opacity: 0.6 },
  cavernGeodes: { enabled: true, color: null, opacity: 0.6 },
  gardenBlossoms: { enabled: true, color: null, opacity: 0.6 },
  forgeSeals: { enabled: true, color: null, opacity: 0.6 },
  plinthStars: { enabled: true, color: null, opacity: 0.6 },
  stageWalk: { enabled: true, color: null, opacity: 0.6, sanctum: true },
  placeVestments: { enabled: true, eyes: true, color: null, opacity: 0.6 },
  lifecycle: { recentHours: 72, forming: { secs: 2.6 }, downshift: { secs: 3.2 }, shatter: { secs: 2.4 } },
  glory: [{ min: 0, name: 'Foundation', ornament: 'none' }, { min: 0.5, name: 'Hall', ornament: 'gilded-trim' }, { min: 1.0, name: 'Sanctuary', ornament: 'oculus-light' },
    { min: 1.6, name: 'Basilica', ornament: 'light-banners' }, { min: 2.3, name: 'Radiant Temple', ornament: 'orbiting-sigils' }, { min: 3.0, name: 'Celestial Temple', ornament: 'crown' }],
};
export const STAGE_ORDER = ['ore', 'cut', 'crystal', 'radiant', 'transcendent'];
const rank = (s) => Math.max(0, STAGE_ORDER.indexOf(s));

let TOKENS = FALLBACK;
export function tokens() { return TOKENS; }
export function setTokens(t) { TOKENS = (t && t.spec === FALLBACK.spec && t.materials) ? t : FALLBACK; return TOKENS; }
export async function loadTokens(fetcher) {
  try { const t = await fetcher('/api/design'); return setTokens(t); } catch { return setTokens(null); }
}

/** Material parameters for a stone. Inputs: the value record, an optional persona hue, kind. Pure. */
export function stoneParams(value, { hue = null, kind = 'stone', t = TOKENS } = {}) {
  const v = value || { value: 0.15, stage: 'ore', held: 0 };
  const stage = kind === 'spark' ? 'ore' : (t.materials[v.stage] ? v.stage : 'ore');
  const M = t.materials[stage] || FALLBACK.materials[stage];
  const tint = hue != null ? (M.personaTint || 0) : 0;
  const h = M.hsl[0] * (1 - tint) + (hue ?? 0) * tint;
  const sz = t.sizeFromValue || FALLBACK.sizeFromValue;
  const vv = Math.max(0, Math.min(1, Number(v.value) || 0));
  const heldMax = t.modifiers?.held?.max ?? 3;
  return {
    stage, geometry: M.geometry,
    color: [h, M.hsl[1], M.hsl[2]], core: [h + 0.02, Math.min(1, M.hsl[1] + 0.2), M.coreLight],
    facet: M.facet, lump: M.lump, glow: M.glow * (0.6 + 0.6 * vv), iridescence: M.iridescence, sparkle: M.sparkle,
    crack: v.unresolved ? 1 : 0, dim: v.downshifted ? 1 : 0, held: Math.min(heldMax, v.held || 0), modified: !!v.modified,
    radius: (sz.min + sz.span * vv) * (kind === 'spark' ? 0.6 : 1),
  };
}

/** Which emanations a stone shows at a quality level (and how strong). Pure; obeys budgets via `budget`. */
export function emanationsFor(value, quality = 'high', { kind = 'stone', t = TOKENS } = {}) {
  const v = value || { value: 0.15, stage: 'ore', held: 0 };
  const stage = kind === 'spark' ? 'ore' : (t.materials[v.stage] ? v.stage : 'ore');
  const q = t.quality?.[quality] || FALLBACK.quality.med;
  const ids = [...(t.materials[stage]?.emanations || [])];
  const unlock = t.modifiers?.held?.unlocks;
  if (unlock && (v.held || 0) >= unlock.at && !ids.includes(unlock.emanation)) ids.push(unlock.emanation);
  const out = [];
  for (const id of ids) {
    const e = t.emanations?.[id]; if (!e || e.enabled === false) continue;
    if (rank(stage) < rank(e.minStage || 'ore')) continue;
    if (!(e.quality || []).includes(quality)) continue;
    if (!q.emanations && (e.cost?.particles || 0) > 0) continue;
    const from = e.intensityFrom === 'held' ? Math.min(1, (v.held || 0) / 3 + 0.35) : Math.max(0, Math.min(1, Number(v.value) || 0));
    const em = { id, intensity: from * (e.scale ?? 1), color: e.color || null, particles: Math.round((e.cost?.particles || 0) * (quality === 'high' ? 1 : 0.5)) };
    if (id === 'sigil') { em.figure = sigilFigure(stage, t); if (!em.figure) continue; }
    out.push(em);
  }
  return out;
}

/** v0.4.2: sacred-geometry figure for a value stage (vesica -> seed of life -> Metatron's cube -> flower of life).
 *  Ore has none: an unrefined idea has not yet found its place in the order. Pure. */
export const SIGIL_FIGURES = ['vesica', 'seed-of-life', 'metatron', 'flower-of-life'];
export function sigilFigure(stage, t = TOKENS) {
  const f = (t.sigils || FALLBACK.sigils)[stage];
  return SIGIL_FIGURES.includes(f) ? f : null;
}

/** v0.5.18 glory ladder: the sacred figure laid in light on a temple's Hall shrine floor.
 *  Input: the /api/personas summary of one temple. The figure is the sigil of its BEST displayed stone's value
 *  stage; each refined stage the temple has reached (cut, crystal, radiant, transcendent) adds one concentric
 *  ring, so a shrine floor grows more glorious as its stones mature. Never depends on claim text. Hosts may
 *  dim / recolour / disable it through the same `emanations.sigil` token as stone sigils. Pure. */
export const REFINED_STAGES = ['cut', 'crystal', 'radiant', 'transcendent'];
const STAGE_FLOORS = [[0.84, 'transcendent'], [0.66, 'radiant'], [0.48, 'crystal'], [0.30, 'cut']];   // mirrors templelib/value.py
export function stageOfValue(v) {
  const x = Number(v) || 0;
  for (const [lo, s] of STAGE_FLOORS) if (x >= lo) return s;
  return 'ore';
}
export function shrineSigil(summary, { quality = 'high', t = TOKENS } = {}) {
  if (!summary) return null;
  const e = t.emanations?.sigil || FALLBACK.emanations.sigil;
  if (!e || e.enabled === false || !(e.quality || []).includes(quality)) return null;
  const best = Math.max(0, Math.min(1, Number(summary.best) || 0));
  const stage = STAGE_ORDER.includes(summary.best_stage) ? summary.best_stage : stageOfValue(best);
  const figure = sigilFigure(stage, t);
  if (!figure) return null;
  const counts = summary.stages && typeof summary.stages === 'object' ? summary.stages : { [stage]: 1 };
  const rings = REFINED_STAGES.filter(s => Number(counts[s]) > 0).length;
  const M = t.materials?.[stage] || FALLBACK.materials[stage];
  const scale = Number.isFinite(Number(e.scale)) ? Math.max(0, Math.min(2, Number(e.scale))) : 1;
  const intensity = best * scale;
  return { figure, stage, rings, intensity, color: e.color || null, hsl: M.hsl.slice(0, 3),
           opacity: Math.min(0.75, 0.22 + 0.45 * intensity), spin: 0.025 + 0.035 * Math.min(1, intensity) };
}

/** v0.5.19 place crowns: how a conversation place grows more glorious over time.
 *  - figure + rings: the shrineSigil of the stones LINKED to the place (value only: best stone's stage figure,
 *    one ring per refined stage reached). A place with no refined stone has no figure.
 *  - tend: faint usage-coloured "tending" circles at the apron edge, one per doubling of conversations held there
 *    (2, 4, 8, 16). Like usageHalo it is drawn beside the value, never in it, and never changes the figure.
 *  - gilded: the dreamer refined the place (an earned refinement), a thin gold rim.
 *  Inputs are counts and the server-computed value record only; titles, summaries and claims are ignored. Pure. */
export function placeCrown(place, { quality = 'high', t = TOKENS } = {}) {
  if (!place || typeof place !== 'object') return null;
  if (quality === 'still') return null;
  const sigil = place.crown ? shrineSigil(place.crown, { quality, t }) : null;
  const conv = Math.max(0, Math.floor(Number(place.conversations) || 0));
  const rings = conv >= 2 ? Math.min(4, Math.floor(Math.log2(conv))) : 0;
  const u = { ...FALLBACK.usageHalo, ...(t.usageHalo || {}) };
  const tend = u.enabled && rings ? { rings, color: u.color, opacity: Math.min(u.maxOpacity, 0.1 + 0.05 * rings) } : null;
  const gilded = !!place.refined;
  const ghost = resonanceGhost(place.resonance, { quality, t });
  if (!sigil && !tend && !gilded && !ghost) return null;
  return { sigil, tend, gilded, ghost };
}
/** v0.5.20 resonance ghost: Commons stones the dreamer PROPOSES for a place (not yet set there by a human).
 *  The proposed stones' value figure (same stage -> figure law, same rings), but faint, cool and still: it does not
 *  spin and it is capped well below an earned crown, so a proposal never reads as glory. Value only; pure. */
export function resonanceGhost(summary, { quality = 'high', t = TOKENS } = {}) {
  if (!summary || quality === 'still') return null;
  const r = { ...FALLBACK.resonance, ...(t.resonance || {}) };
  if (!r.enabled) return null;
  const s = shrineSigil(summary, { quality, t });
  if (!s) return null;
  const cap = Math.max(0, Math.min(0.6, Number(r.maxOpacity) || 0));
  const n = Math.max(1, Math.min(12, Math.floor(Number(summary.n) || 1)));
  return { figure: s.figure, stage: s.stage, rings: s.rings, n, color: r.color || '#c9d8ff',
           opacity: Math.min(cap, s.opacity * 0.4), spin: 0 };
}
/** Stable key so a place mesh is rebuilt only when its crown actually changes. */
export function crownKey(c) {
  if (!c) return '-';
  return `${c.sigil ? `${c.sigil.figure}:${c.sigil.rings}:${c.sigil.opacity.toFixed(2)}` : '0'}|${c.tend ? c.tend.rings : 0}|${c.gilded ? 1 : 0}|${c.ghost ? `${c.ghost.figure}:${c.ghost.rings}:${c.ghost.n}` : 0}`;
}

/** v0.5.21 golden pavement: the Hall plaza remembers every stone the temples hold.
 *  Each displayed stone in every temple lays one seed of light on the plaza around the Commons, placed by the
 *  golden angle (phyllotaxis, as in a sunflower head) with the most refined stages nearest the centre. A seed's
 *  polygon, size and brightness follow only its VALUE stage (ore a dim triangle ember: not yet in the order; cut a
 *  square, crystal a hexagon, radiant an octagon, transcendent a dodecagon). Each completed Fibonacci shell
 *  (8, 13, 21 ... seeds) lays a faint gold ring, and the next shell waits as a fainter guide, so the plaza visibly
 *  grows more glorious as the corpus matures. Inputs: the per-stage counts of /api/personas only (no names, no
 *  claims, order-independent). 0 particles; off at `still`. Pure. */
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const FIB_SHELLS = [8, 13, 21, 34, 55, 89, 144, 233, 377, 610];
const SEED_LOOK = { ore: [3, 0.16, 0.22], cut: [4, 0.26, 0.55], crystal: [6, 0.32, 0.72], radiant: [8, 0.40, 0.86], transcendent: [12, 0.48, 1] };
export function goldenPavement(personas, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || !Array.isArray(personas)) return null;
  const P = { ...FALLBACK.pavement, ...(t.pavement || {}) };
  if (!P.enabled) return null;
  const num = (x, d, lo, hi) => { const v = Number(x); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  const max = Math.floor(num(P.maxSeeds, 233, 1, 610));
  const inner = num(P.inner, 11, 0, 60), outer = Math.max(inner + 1, num(P.outer, 31, 1, 64));
  const alpha = num(P.opacity, 0.6, 0, 1);
  const counts = Object.fromEntries(STAGE_ORDER.map(s => [s, 0]));
  for (const r of personas) {
    const st = r && typeof r.stages === 'object' && r.stages ? r.stages : null;
    if (!st) continue;
    for (const s of STAGE_ORDER) { const c = Number(st[s]); if (Number.isFinite(c) && c > 0) counts[s] += Math.floor(c); }
  }
  const total = STAGE_ORDER.reduce((a, s) => a + counts[s], 0);
  if (!total) return null;
  const order = STAGE_ORDER.slice().reverse();   // transcendent first: the most refined sit nearest the Commons
  const seeds = [];
  for (const s of order) {
    const M = t.materials?.[s] || FALLBACK.materials[s];
    const [sides, size, bright] = SEED_LOOK[s];
    for (let k = 0; k < counts[s] && seeds.length < max; k++) {
      const i = seeds.length, theta = i * GOLDEN_ANGLE, r = inner + (outer - inner) * Math.sqrt((i + 0.5) / max);
      seeds.push({ stage: s, sides, size, x: Math.cos(theta) * r, z: Math.sin(theta) * r, theta,
                   hsl: M.hsl.slice(0, 3), opacity: +(alpha * bright).toFixed(4) });
    }
  }
  const n = seeds.length;
  const shellR = (f) => inner + (outer - inner) * Math.sqrt(Math.min(f, max) / max);
  const shells = FIB_SHELLS.filter(f => f <= n && f <= max).map(f => ({ count: f, radius: shellR(f) }));
  const nextF = FIB_SHELLS.find(f => f > n && f <= max);
  const guide = nextF ? { count: nextF, radius: shellR(nextF), opacity: +(alpha * 0.18).toFixed(4) } : null;
  return { seeds, n, total, lit: seeds.filter(x => x.stage !== 'ore').length, counts, shells, guide,
           shellOpacity: +(alpha * 0.4).toFixed(4), color: P.color || null };
}

/** Drop the lowest-value stones' particle effects first until the room fits its quality budget. */
export function fitBudget(entries, quality = 'high', t = TOKENS) {
  const cap = t.quality?.[quality]?.particles ?? 160;
  const sorted = [...entries].sort((a, b) => (b.value || 0) - (a.value || 0));
  let used = 0;
  for (const en of sorted) {
    en.emanations = en.emanations.filter(e => { if (!e.particles) return true; if (used + e.particles > cap) return false; used += e.particles; return true; });
  }
  return { used, cap };
}

export function gloryTier(glory, t = TOKENS) {
  const ladder = (t.glory || FALLBACK.glory).slice().sort((a, b) => a.min - b.min);
  let tier = ladder[0], idx = 0;
  ladder.forEach((x, i) => { if (glory >= x.min) { tier = x; idx = i; } });
  const next = ladder[idx + 1] || null;
  return { ...tier, index: idx, next: next ? { name: next.name, min: next.min } : null };
}

/** v0.6.6 glory arc: each temple shows how far it has grown toward its next glory tier.
 *  A thin gold arc of light on the floor around the shrine (and the Commons rotunda) sweeps from the front, clockwise,
 *  as far as the temple's glory (sum of value^1.5 of its displayed stones) has come from its tier's threshold toward the
 *  next one, over a faint dodecagon of 12 ticks; ticks the arc has passed are lit. A Celestial Temple (top tier) closes
 *  the ring and lights all twelve. Value only: the input is the server's glory number, never names, claims or usage.
 *  Unbuilt temples (glory 0) draw nothing; off at `still`. Pure. */
export const ARC_TICKS = 12;
export function gloryArc(glory, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const A = { ...FALLBACK.gloryArc, ...(t.gloryArc || {}) };
  if (!A.enabled) return null;
  const g = Number(glory);
  if (!Number.isFinite(g) || g <= 0) return null;
  const tier = gloryTier(g, t);
  const top = !tier.next;
  const span = top ? 1 : Math.max(1e-6, tier.next.min - tier.min);
  const frac = top ? 1 : Math.max(0, Math.min(1, (g - tier.min) / span));
  const a = Number(A.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.55;
  return { tier: tier.name, index: tier.index, next: top ? null : tier.next.name, frac: +frac.toFixed(4), top,
           ticks: ARC_TICKS, lit: top ? ARC_TICKS : Math.floor(frac * ARC_TICKS + 1e-9), sweep: +(frac * Math.PI * 2).toFixed(5),
           color: A.color || null, opacity: +(alpha * (0.55 + 0.45 * frac)).toFixed(4), guideOpacity: +(alpha * 0.22).toFixed(4) };
}

/** v0.7.1 vesica processional: the floor path from the Commons to each persona temple is laid with vesica piscis
 *  tiles (the lens two circles share: the bridge between two worlds). Light enters each path from BOTH ends, as a pure
 *  function of glory: from the Commons end by the Commons' own place on the glory ladder (it is shared by every
 *  temple), and from the shrine end by that temple's place. Each side can light at most half the tiles; when both
 *  temples are Celestial the two lights meet and the centre tile becomes the joined lens. Unlit tiles wait as a faint
 *  guide, so every path shows how far it has yet to grow. Ladder place = tier index + progress toward the next tier,
 *  normalised to 0..1 (Celestial = 1). Inputs: the two server glory numbers only; off at `still`. Pure. */
export function gloryLadder(glory, t = TOKENS) {
  const g = Number(glory);
  if (!Number.isFinite(g) || g <= 0) return 0;
  const tier = gloryTier(g, t), top = (t.glory || FALLBACK.glory).length - 1;
  if (!tier.next || top <= 0) return 1;
  const frac = Math.max(0, Math.min(1, (g - tier.min) / Math.max(1e-6, tier.next.min - tier.min)));
  return Math.max(0, Math.min(1, (tier.index + frac) / top));
}
/** v0.7.3: the light of each glory tier on the processional (index = tier index; fixed, not overridable: the
 *  band is value, and a host can still recolour the whole path with `processional.color`). */
export const BAND_LIGHT = ['#b8916a', '#e2b25e', '#ffd47a', '#ffae96', '#fff1b8', '#dccbff'];
export const JOINED_LIGHT = '#ffffff';
export function processional(commonsGlory, templeGlory, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const P = { ...FALLBACK.processional, ...(t.processional || {}) };
  if (!P.enabled) return null;
  const nt = Number(P.tiles); let n = Number.isFinite(nt) ? Math.floor(Math.max(3, Math.min(21, nt))) : 13;
  if (n % 2 === 0) n += 1;                                // odd: one centre tile where the two lights meet
  const a = Number(P.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.5;
  const lc = gloryLadder(commonsGlory, t), lt = gloryLadder(templeGlory, t), half = (n - 1) / 2;
  const top = Math.max(1, (t.glory || FALLBACK.glory).length - 1), bands = P.bands !== false && !P.color;
  const fromCommons = Math.floor(lc * half + 1e-9), fromTemple = Math.floor(lt * half + 1e-9);
  const joined = lc >= 1 && lt >= 1;
  const tiles = [];
  for (let k = 0; k < n; k++) {                          // k = 0 at the Commons end, n - 1 at the shrine
    const u = (k + 0.5) / n, mid = k === half;
    const src = k < fromCommons ? 'commons' : (n - 1 - k) < fromTemple ? 'temple' : (mid && joined) ? 'joined' : null;
    const l = src === 'commons' ? lc : src === 'temple' ? lt : src === 'joined' ? 1 : 0;
    // v0.7.3 tier bands: a lit lens wears the light of the glory tier its source had reached when it lit (its step
    // from that end), so each path keeps the temple's growth like the rings of a tree: sandstone, gilt, sun gold, rose
    // gold, white gold, celestial. Step j of `half` from an end lights at ladder place j/half; its band is the tier at
    // that place. Off with `processional.bands: false` or under a host `processional.color` (one tint wins).
    const step = src === 'commons' ? k + 1 : src === 'temple' ? n - k : 0;
    const band = src === 'joined' ? top : src ? Math.max(0, Math.min(top, Math.floor((step / half) * top + 1e-9))) : null;
    const bandColor = src && bands ? (src === 'joined' ? JOINED_LIGHT : BAND_LIGHT[Math.min(band, BAND_LIGHT.length - 1)]) : null;
    tiles.push({ k, u: +u.toFixed(4), lit: !!src, src, mid, band, bandColor,
                 opacity: +(src ? alpha * (0.5 + 0.5 * l) * (mid && joined ? 1.25 : 1) : alpha * 0.16).toFixed(4) });
  }
  if (!fromCommons && !fromTemple) return { tiles, n, lit: 0, fromCommons, fromTemple, joined, color: P.color || null, bands, guideOnly: true };
  return { tiles, n, lit: tiles.filter(x => x.lit).length, fromCommons, fromTemple, joined, color: P.color || null, bands, guideOnly: false };
}

/** v0.7.4 genesis circles: an unbuilt temple that already holds ore (sparks the dreamer has not refined yet) lays the
 *  Genesis sequence on its floor, the way the Seed of Life is drawn: day one a single circle, day two a second circle
 *  through its centre (the vesica), then one more circle around the first for each further ore, stepping 60 degrees
 *  from the shrine's front. Ore can bring at most six days; the seventh circle, which closes the Seed of Life, waits as
 *  a faint guide and only comes with the temple's first refined stone, when the earned floor sigil takes over and the
 *  genesis circles go. Sandstone (the Foundation band), still (no spin), faint: potential, not glory. Inputs: the
 *  stone and spark counts only. Off at `still`; `genesis.enabled|color|opacity` overridable. Pure. */
export const GENESIS_DAYS = 6;
export function genesis(summary, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || !summary || typeof summary !== 'object') return null;
  const G = { ...FALLBACK.genesis, ...(t.genesis || {}) };
  if (!G.enabled) return null;
  const stones = Number(summary.stones), sparks = Number(summary.sparks);
  if ((Number.isFinite(stones) && stones > 0) || !Number.isFinite(sparks) || sparks < 1) return null;
  const days = Math.min(GENESIS_DAYS, Math.floor(sparks));
  const a = Number(G.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const at = (k) => k === 0 ? { x: 0, z: 0 } : { x: +Math.cos(Math.PI / 2 + (k - 1) * Math.PI / 3).toFixed(5), z: +Math.sin(Math.PI / 2 + (k - 1) * Math.PI / 3).toFixed(5) };
  const circles = Array.from({ length: days }, (_, k) => at(k));
  const guide = at(days);   // the next day; at six days this is the seventh, which only a refined stone brings
  return { days, of: GENESIS_DAYS + 1, circles, guide, sparks: Math.floor(sparks), color: G.color || BAND_LIGHT[0],
           opacity: +(alpha * (0.45 + 0.55 * days / GENESIS_DAYS)).toFixed(4), guideOpacity: +(alpha * 0.2).toFixed(4) };
}

/** v0.7.5 growth rings: a temple keeps its growth like a tree. For each day of the last fortnight on which its glory rose
 *  (the server's glory journal; `growth.days` = one glory number per day, oldest first, today last), one thin ring is
 *  laid round the shrine beyond its glory arc, oldest innermost, in the light of the glory tier the temple had reached
 *  that day (the processional's band lights), the newest brightest. At most `max` (7) rings: the most recent rises.
 *  Inputs: the journal's glory numbers only (value), never names, claims or usage. Still; off at `still`. Pure. */
export function growthRings(growth, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || !growth || typeof growth !== 'object' || !Array.isArray(growth.days)) return null;
  const G = { ...FALLBACK.growthRings, ...(t.growthRings || {}) };
  if (!G.enabled) return null;
  const days = growth.days.slice(-60).map(Number);
  if (days.length < 2 || !days.every(Number.isFinite)) return null;
  const a = Number(G.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.55;
  const mx = Math.max(1, Math.min(12, Math.floor(Number(G.max) || 7)));
  const top = BAND_LIGHT.length - 1, n = days.length;
  const rises = [];
  for (let i = 1; i < n; i++) {
    const gain = days[i] - days[i - 1];
    if (gain > 0.0005) rises.push({ age: n - 1 - i, glory: +days[i].toFixed(3), gain: +gain.toFixed(3), band: Math.min(top, gloryTier(days[i], t).index) });
  }
  if (!rises.length) return null;
  const kept = rises.slice(-mx);
  const rings = kept.map((r, k) => ({ ...r, k, color: G.color || BAND_LIGHT[r.band],
    opacity: +(alpha * (0.35 + 0.65 * (1 - r.age / Math.max(1, n - 1)))).toFixed(4) }));
  return { rings, rose: rises.length, window: n, delta: +(days[n - 1] - days[0]).toFixed(3) };
}

/** v0.7.7 the season wheel: the glory journal's longer view, drawn in the temple drawer as a calendar of light.
 *  Outer ring: thirteen arcs, one per week of the last season (13 weeks = 91 days: thirteen moons make a year), the
 *  oldest at the top and going clockwise, each in the band light of the glory tier the temple had reached at the end
 *  of that week; a week in which its glory rose burns bright, a still week is a faint ember, a week before the temple
 *  was built is only a guide. Inner ring: twenty-eight points, one per day of the last lunar month, lit on the days the
 *  glory rose. Between them a {13/5} star joins the week arcs, its light the share of the season's weeks that grew.
 *  Inputs: the journal's glory numbers only (growth.season.weeks, growth.month.days), never names, claims or usage.
 *  Colours are fixed band lights (value); `seasonWheel.enabled|opacity|year` are overridable. Pure; null when the temple
 *  has never held glory in the season, or the data are missing. */
export const SEASON_WEEKS = 13, MONTH_DAYS = 28, YEAR_MONTHS = 13;
export function seasonWheel(growth, { t = TOKENS } = {}) {
  const W = { ...FALLBACK.seasonWheel, ...(t.seasonWheel || {}) };
  if (!W.enabled || !growth || typeof growth !== 'object') return null;
  const nums = (v) => (Array.isArray(v) ? v : []).map(Number).filter(Number.isFinite).map(x => Math.max(0, x));
  const wk = nums(growth.season?.weeks).slice(-(SEASON_WEEKS + 1)), md = nums(growth.month?.days).slice(-(MONTH_DAYS + 1));
  if (wk.length < 2 || md.length < 2 || !(Math.max(...wk, ...md) > 0)) return null;
  const a = Number(W.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.9;
  const top = BAND_LIGHT.length - 1, band = (g) => Math.min(top, gloryTier(g, t).index);
  const TAU = Math.PI * 2, seg = TAU / SEASON_WEEKS, gap = seg * 0.12;
  // pad a short history at the old end so the newest week always sits just before the top, closing the circle
  const wpad = Array(Math.max(0, SEASON_WEEKS + 1 - wk.length)).fill(wk[0]).concat(wk);
  const weeks = [];
  for (let i = 0; i < SEASON_WEEKS; i++) {
    const g0 = wpad[i], g1 = wpad[i + 1], gain = g1 - g0, rose = gain > 0.0005;
    weeks.push({ i, glory: +g1.toFixed(3), gain: +gain.toFixed(3), rose, band: band(g1), color: BAND_LIGHT[band(g1)],
      a0: +(i * seg + gap / 2).toFixed(5), a1: +((i + 1) * seg - gap / 2).toFixed(5),
      opacity: +(alpha * (g1 <= 0 ? 0.08 : rose ? 1 : 0.28)).toFixed(4) });
  }
  const dpad = Array(Math.max(0, MONTH_DAYS + 1 - md.length)).fill(md[0]).concat(md);
  const moons = [];
  for (let i = 0; i < MONTH_DAYS; i++) {
    const g1 = dpad[i + 1], rose = g1 - dpad[i] > 0.0005;
    moons.push({ i, rose, band: band(g1), color: BAND_LIGHT[band(g1)], angle: +((i + 0.5) * TAU / MONTH_DAYS).toFixed(5),
      opacity: +(alpha * (g1 <= 0 ? 0.08 : rose ? 1 : 0.22)).toFixed(4) });
  }
  const roseWeeks = weeks.filter(w => w.rose).length, now = wpad[SEASON_WEEKS];
  // v0.7.8 the year ring: 13 lunar months (28 days each) as faint arcs outside the weeks, oldest at the top, clockwise,
  // each in the band light of the tier reached that month; a month that grew glows, a still one is a faint ember.
  // Off with seasonWheel.year = false or when the server sends no year (an older server).
  const yr = nums(growth.year?.months).slice(-(YEAR_MONTHS + 1));
  let year = null;
  if (W.year !== false && yr.length >= 2) {
    const ypad = Array(Math.max(0, YEAR_MONTHS + 1 - yr.length)).fill(yr[0]).concat(yr);
    const yseg = TAU / YEAR_MONTHS, ygap = yseg * 0.08, months = [];
    for (let i = 0; i < YEAR_MONTHS; i++) {
      const g0 = ypad[i], g1 = ypad[i + 1], rose = g1 - g0 > 0.0005;
      months.push({ i, glory: +g1.toFixed(3), rose, band: band(g1), color: BAND_LIGHT[band(g1)],
        a0: +(i * yseg + ygap / 2).toFixed(5), a1: +((i + 1) * yseg - ygap / 2).toFixed(5),
        opacity: +(alpha * (g1 <= 0 ? 0.05 : rose ? 0.7 : 0.18)).toFixed(4) });
    }
    year = { months, rose: months.filter(m => m.rose).length, delta: +(ypad[YEAR_MONTHS] - ypad[0]).toFixed(3) };
  }
  return { weeks, moons, roseWeeks, roseDays: moons.filter(m => m.rose).length, year,
    seasonDelta: +(now - wpad[0]).toFixed(3), monthDelta: +(dpad[MONTH_DAYS] - dpad[0]).toFixed(3),
    star: { step: 5, opacity: +(alpha * (0.12 + 0.6 * roseWeeks / SEASON_WEEKS)).toFixed(4), color: BAND_LIGHT[band(now)] },
    tier: gloryTier(now, t).name, color: BAND_LIGHT[band(now)] };
}

/** v0.7.12 the dome rose: inside a temple, the open dome over the sanctum fills with a Flower of Life drawn in light,
 *  circle by circle as the temple's glory rises. Each glory tier completes one figure of the unfolding: Foundation the
 *  first circle, Hall the vesica (a second circle through its centre), Sanctuary the Seed of Life (7), Basilica the
 *  crowned seed (13: the six points of the second ring), Radiant the Flower of Life (19), Celestial the full rose (37)
 *  closed by its frame circle. Between tiers the next figure's circles wait as faint guides and light one by one, from
 *  the front and clockwise, as the temple's progress toward the next tier grows (the glory arc's fraction). Circles sit
 *  on the hexagonal lattice of the Flower (unit radius; the renderer scales). All circles wear the band light of the
 *  tier reached. Input: the server's glory number only (value), never names, claims or usage. Unbuilt temples (glory 0)
 *  draw nothing; still (no spin), no particles; off at `still`; `domeRose.enabled|color|opacity` overridable. Pure. */
export const ROSE_COUNTS = [1, 2, 7, 13, 19, 37];
export const ROSE_FIGURES = ['the first circle', 'the vesica', 'the Seed of Life', 'the crowned seed', 'the Flower of Life', 'the full rose'];
let ROSE_LATTICE = null;
export function roseLattice() {
  if (ROSE_LATTICE) return ROSE_LATTICE;
  const S3 = Math.sqrt(3), out = [{ x: 0, z: 0, ring: 0 }];
  // axial hex coords up to distance 3; the lattice spacing equals the circle radius (each circle passes through its
  // neighbours' centres, as in the Flower of Life). Angle 0 is the shrine's front (+z), increasing clockwise from above.
  const rest = [];
  for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
    const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    if (!d || d > 3) continue;
    const x = r * S3 / 2, z = q + r / 2;      // pointy toward the front: ring 1 starts straight ahead
    const dist = Math.hypot(x, z), ang = ((Math.atan2(x, z) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // ring 2 splits into its six points (distance 2) before its six edges (distance sqrt 3): the crowned seed
    const order = d === 2 ? (Math.abs(dist - 2) < 1e-6 ? 2 : 2.5) : d;
    rest.push({ x: +x.toFixed(5), z: +z.toFixed(5), ring: d, order, ang: +ang.toFixed(6) });
  }
  rest.sort((a, b) => a.order - b.order || a.ang - b.ang);
  ROSE_LATTICE = out.concat(rest.map(({ x, z, ring }) => ({ x, z, ring })));
  return ROSE_LATTICE;
}
export function domeRose(glory, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const R = { ...FALLBACK.domeRose, ...(t.domeRose || {}) };
  if (!R.enabled) return null;
  const g = Number(glory);
  if (!Number.isFinite(g) || g <= 0) return null;
  const tier = gloryTier(g, t), last = ROSE_COUNTS.length - 1;
  const idx = Math.max(0, Math.min(last, tier.index));
  const top = idx === last || !tier.next;
  const frac = top ? 1 : Math.max(0, Math.min(1, (g - tier.min) / Math.max(1e-6, tier.next.min - tier.min)));
  const have = ROSE_COUNTS[idx], next = top ? have : ROSE_COUNTS[Math.min(last, idx + 1)];
  const lit = top ? have : have + Math.floor(frac * (next - have) + 1e-9);
  const lat = roseLattice();
  const circles = lat.slice(0, next).map((c, k) => ({ ...c, k, lit: k < lit }));
  const a = Number(R.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.5;
  const color = (typeof R.color === 'string' && /^#[0-9a-f]{6}$/i.test(R.color)) ? R.color : BAND_LIGHT[Math.min(BAND_LIGHT.length - 1, idx)];
  return { tier: tier.name, index: idx, figure: ROSE_FIGURES[idx], nextFigure: top ? null : ROSE_FIGURES[idx + 1],
           circles, lit, total: next, top, frac: +frac.toFixed(4), frame: top ? { radius: 4, lit: true } : null,
           extent: top ? 4 : +Math.max(1, ...circles.map(c => Math.hypot(c.x, c.z) + 1)).toFixed(3),
           color, opacity: +(alpha * (0.55 + 0.45 * idx / last)).toFixed(4), guideOpacity: +(alpha * 0.18).toFixed(4) };
}

/** v0.7.13 the room rose: each room answers to its own stones the way the sanctum dome answers to the temple. Over a
 *  room's pedestal hangs a small figure of the same Flower of Life, chosen by the most refined VALUE stage among the
 *  room's stones (altar + niches): cut the vesica (2), crystal the Seed of Life (7), radiant the Flower of Life (19),
 *  transcendent the full rose (37) closed by its frame. A room of ore only (or empty) draws nothing: it is not yet in
 *  the order. Every further refined stone in the room lights one waiting circle of the next figure, but the next figure
 *  only completes when a stone actually reaches the next stage (lit stays below its total), so a room grows more
 *  glorious both by refining one stone and by gathering many. Colour: the best stage's material light (or the token
 *  colour). Inputs: value stages only (never claims, names or usage). Still, no particles, off at `still`;
 *  `roomRose.enabled|color|opacity` overridable, the figure law is not. Pure. */
export const ROOM_ROSE_FIGURE = { cut: 1, crystal: 2, radiant: 4, transcendent: 5 };      // index into ROSE_COUNTS / ROSE_FIGURES
export function roomRose(stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const R = { ...FALLBACK.roomRose, ...(t.roomRose || {}) };
  if (!R.enabled) return null;
  const stages = (Array.isArray(stones) ? stones : []).map(s => (s && typeof s === 'object' ? (s.value && typeof s.value === 'object' ? s.value.stage : s.stage) : null))
    .filter(st => REFINED_STAGES.includes(st));
  if (!stages.length) return null;
  const best = stages.reduce((a, b) => (rank(b) > rank(a) ? b : a));
  const idx = ROOM_ROSE_FIGURE[best], top = best === 'transcendent';
  const order = Object.values(ROOM_ROSE_FIGURE), nextIdx = top ? idx : order[order.indexOf(idx) + 1];
  const have = ROSE_COUNTS[idx], next = ROSE_COUNTS[nextIdx];
  const lit = top ? have : Math.min(next - 1, have + stages.length - 1);
  const circles = roseLattice().slice(0, next).map((c, k) => ({ ...c, k, lit: k < lit }));
  const a = Number(R.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.5;
  const color = (typeof R.color === 'string' && /^#[0-9a-f]{6}$/i.test(R.color)) ? R.color : null;
  const M = (t.materials && t.materials[best]) || FALLBACK.materials[best];
  return { stage: best, figure: ROSE_FIGURES[idx], nextFigure: top ? null : ROSE_FIGURES[nextIdx], refined: stages.length,
           circles, lit, total: next, top, frame: top ? { radius: 4, lit: true } : null,
           extent: top ? 4 : +Math.max(1, ...circles.map(c => Math.hypot(c.x, c.z) + 1)).toFixed(3),
           color, hsl: (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3),
           opacity: +(alpha * (0.5 + 0.5 * rank(best) / 4)).toFixed(4), guideOpacity: +(alpha * 0.16).toFixed(4) };
}

/** v0.7.14 rose rays: the rooms answer the dome. Every room that wears a room rose (a refined stone) sends its light up
 *  to the dome's entablature ring in the room's direction, as a braid of strands: one strand for cut, two for crystal,
 *  three for radiant, four for transcendent (the room's best value stage, the same stage that picks its rose), in that
 *  stage's material light, a little brighter for every further refined stone in the room. When every room of a temple
 *  of at least three rooms wears a rose, the rays' feet on the dome ring are joined into a closed polygon, the concord
 *  of the rooms, in the light of its LEAST refined room (the ring is only as bright as its weakest room). Inputs: value
 *  stages only (never claims, names or usage). Still, no particles, off at `still`; `roseRays.enabled|color|opacity`
 *  overridable, the strand law and the concord rule are not. Pure. Input: one stone list per room, in room order. */
export function roseRays(rooms, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const R = { ...FALLBACK.roseRays, ...(t.roseRays || {}) };
  if (!R.enabled || !Array.isArray(rooms) || !rooms.length) return null;
  const a = Number(R.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.45;
  const color = (typeof R.color === 'string' && /^#[0-9a-f]{6}$/i.test(R.color)) ? R.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const rays = [];
  rooms.forEach((stones, i) => {
    const rr = roomRose(stones, { quality: 'high', t: { ...t, roomRose: { ...FALLBACK.roomRose, ...(t.roomRose || {}), enabled: true } } });
    if (!rr) return;
    const strands = REFINED_STAGES.indexOf(rr.stage) + 1;
    rays.push({ i, stage: rr.stage, strands, refined: rr.refined, hsl: hslOf(rr.stage),
                opacity: +(alpha * Math.min(1, 0.45 + 0.12 * strands + 0.04 * Math.min(5, rr.refined - 1))).toFixed(4) });
  });
  if (!rays.length) return null;
  const concord = rooms.length >= 3 && rays.length === rooms.length;
  const weakest = concord ? rays.reduce((x, y) => (rank(y.stage) < rank(x.stage) ? y : x)).stage : null;
  return { rays, lit: rays.length, total: rooms.length, color,
           concord: concord ? { stage: weakest, hsl: hslOf(weakest), opacity: +(alpha * (0.5 + 0.12 * rank(weakest))).toFixed(4) } : null };
}

/** v0.7.15 Kepler's crown: the oculus holds the Platonic solids. Above the altar, in the open oculus of the dome, the
 *  temple's most refined stone opens a crown of nested Platonic solids in Kepler's order (Mysterium Cosmographicum),
 *  from the outside in: the cube (earth) and the tetrahedron (fire) when the first stone is cut, the dodecahedron
 *  (ether) at crystal, the icosahedron (water) at radiant, the octahedron (air) at transcendent: the full crown of five.
 *  Each solid wears the light of the stage that opened it; every further refined stone anywhere in the temple
 *  (sanctum, altars, niches) makes the whole crown a little brighter, up to eight. A temple of ore only draws nothing:
 *  the crown is earned by refinement, never by usage. Inputs: value stages only (never claims, names or usage). Still
 *  (no spin), no particles, off at `still`; `keplerCrown.enabled|color|opacity` overridable, the solid law is not.
 *  Pure. Input: every stone in the temple (nulls and junk rows are skipped). Radii are unit (the renderer scales). */
export const KEPLER_SOLIDS = [
  { name: 'cube', element: 'earth', faces: 6, stage: 'cut', r: 1 },
  { name: 'tetrahedron', element: 'fire', faces: 4, stage: 'cut', r: 0.8 },
  { name: 'dodecahedron', element: 'ether', faces: 12, stage: 'crystal', r: 0.62 },
  { name: 'icosahedron', element: 'water', faces: 20, stage: 'radiant', r: 0.47 },
  { name: 'octahedron', element: 'air', faces: 8, stage: 'transcendent', r: 0.34 },
];
export function keplerCrown(stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const R = { ...FALLBACK.keplerCrown, ...(t.keplerCrown || {}) };
  if (!R.enabled) return null;
  const stages = (Array.isArray(stones) ? stones : []).map(s => (s && typeof s === 'object' ? (s.value && typeof s.value === 'object' ? s.value.stage : s.stage) : null))
    .filter(st => REFINED_STAGES.includes(st));
  if (!stages.length) return null;
  const best = stages.reduce((a, b) => (rank(b) > rank(a) ? b : a));
  const k = rank(best) + 1;                                     // cut 2, crystal 3, radiant 4, transcendent 5
  const a = Number(R.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.5;
  const color = (typeof R.color === 'string' && /^#[0-9a-f]{6}$/i.test(R.color)) ? R.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const glow = Math.min(1, 0.6 + 0.05 * Math.min(8, stages.length - 1));
  const solids = KEPLER_SOLIDS.slice(0, k).map((x, j) => ({ ...x, j, hsl: hslOf(x.stage),
    opacity: +(alpha * glow * (0.7 + 0.3 * rank(x.stage) / 4)).toFixed(4) }));
  const next = k < KEPLER_SOLIDS.length ? KEPLER_SOLIDS[k] : null;
  return { stage: best, refined: stages.length, solids, n: k, total: KEPLER_SOLIDS.length, top: !next,
           next: next ? { name: next.name, element: next.element, stage: next.stage } : null, color };
}

/** v0.7.16 the column lamps: the sanctum's twelve columns keep the temple's season. Each column holds one of the last
 *  twelve weeks of the glory journal (growth.season.weeks: the glory at the season's eve and at the end of each week,
 *  oldest first): a week in which the temple's glory rose hangs a lamp of light over its column's capital, in the band
 *  light of the glory tier the temple had reached by the end of that week (brighter for the higher tiers); a still week
 *  keeps only a faint ember; a week before the temple held any glory stays dark. The newest week stands beside the front
 *  door and the older weeks go round the ring behind it. When all twelve weeks rose, the lamps are joined by a ring of
 *  light round the entablature: the zodiac is closed, in the light of the tier the temple holds now. Time is earned by
 *  value: only rising glory lights a lamp, never usage. Inputs: the journal's glory numbers only (never names, claims or
 *  usage). Still (no flicker), no particles, off at `still`; `columnLamps.enabled|color|opacity` overridable, the week
 *  law and the closing rule are not. Pure; null when the data are missing or the temple never held glory. */
export const COLUMN_WEEKS = 12;
export function columnLamps(growth, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || !growth || typeof growth !== 'object') return null;
  const C = { ...FALLBACK.columnLamps, ...(t.columnLamps || {}) };
  if (!C.enabled) return null;
  const wk = (Array.isArray(growth.season?.weeks) ? growth.season.weeks : []).map(Number);
  if (wk.length < 2 || !wk.every(Number.isFinite)) return null;
  const w = wk.slice(-(COLUMN_WEEKS + 1)).map(x => Math.max(0, x));
  if (!(Math.max(...w) > 0)) return null;
  const pad = Array(Math.max(0, COLUMN_WEEKS + 1 - w.length)).fill(w[0]).concat(w);
  const a = Number(C.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const top = BAND_LIGHT.length - 1, band = (g) => Math.min(top, gloryTier(g, t).index);
  const lamps = [];
  for (let k = 0; k < COLUMN_WEEKS; k++) {           // k = 0 the oldest week, 11 this week
    const g0 = pad[k], g1 = pad[k + 1], rose = g1 - g0 > 0.0005, b = band(g1);
    const state = g1 <= 0 ? 'dark' : rose ? 'lamp' : 'ember';
    lamps.push({ k, age: COLUMN_WEEKS - 1 - k, glory: +g1.toFixed(3), gain: +(g1 - g0).toFixed(3), state, band: b,
      color: color || BAND_LIGHT[b],
      opacity: +(state === 'lamp' ? alpha * (0.6 + 0.4 * b / top) : state === 'ember' ? alpha * 0.16 : 0).toFixed(4) });
  }
  const lit = lamps.filter(l => l.state === 'lamp').length, now = pad[COLUMN_WEEKS], nb = band(now);
  return { lamps, lit, total: COLUMN_WEEKS, embers: lamps.filter(l => l.state === 'ember').length, tier: gloryTier(now, t).name,
           closed: lit === COLUMN_WEEKS ? { color: color || BAND_LIGHT[nb], opacity: +(alpha * (0.5 + 0.5 * nb / top)).toFixed(4) } : null };
}

/** v0.7.16 week k (0 = oldest, n-1 = newest) -> the angle of its sanctum column (temple.js columnRing: phase pi/12,
 *  x = cos a, z = sin a, the front door at +z). The newest stands just beside the door, the oldest across it. */
const COLUMN_PHASE = Math.PI / 12;
export function columnLampAngle(k, n = 12) {                   // week k (0 = oldest, n-1 = newest) -> its column's angle
  const front = Math.round((Math.PI / 2 - COLUMN_PHASE) / (Math.PI * 2 / n));     // the column just beside +z
  return COLUMN_PHASE + (((front - 1 - k) % n + n) % n) * (Math.PI * 2 / n);   // newest beside the door, oldest across it
}

/** v0.7.19 the moon course: the colonnade keeps the temple's year. Above the twelve week lamps, round the sanctum's
 *  colonnade, hangs a course of thirteen moons, one for each lunar month (28 days) of the last year of the glory journal
 *  (growth.year.months: the glory at the year's eve and at the end of each month, oldest first). A month in which the
 *  temple's glory rose holds a full moon, an upright circle drawn as a stroke with a smaller face inside it, in the band
 *  light of the tier the temple had reached by the end of that month (brighter for the higher tiers); a still month
 *  keeps a faint new-moon ring; a month before the temple held glory, or before the journal began, stays dark (a short
 *  history is padded dark at its old end, never with borrowed embers). The newest month hangs over the front door and
 *  the older months go round the colonnade the way the weeks do. Thirteen moons over twelve columns: the year outruns
 *  the zodiac by one moon, so the course never lines up with the columns. When all thirteen months rose, a double ring
 *  of light joins the moons: the year is whole, in the light of the tier the temple holds now. Only rising glory lights
 *  a moon, never usage. Inputs: the journal's glory numbers only. Still (no phase motion), no particles, off at `still`;
 *  `moonCourse.enabled|color|opacity` overridable, the month law and the closing rule are not. Pure; null when the data
 *  are missing or the temple never held glory in the year. */
export const MOON_MONTHS = 13;
export function moonCourse(growth, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || !growth || typeof growth !== 'object') return null;
  const C = { ...FALLBACK.moonCourse, ...(t.moonCourse || {}) };
  if (!C.enabled) return null;
  const raw = Array.isArray(growth.year?.months) ? growth.year.months : [];
  if (raw.length < 2 || !raw.every(x => typeof x === 'number' && Number.isFinite(x))) return null;
  const w = raw.slice(-(MOON_MONTHS + 1)).map(x => Math.max(0, x));
  if (!(Math.max(...w) > 0)) return null;
  const known = MOON_MONTHS + 1 - w.length;                  // months padded at the old end (before the journal) stay dark
  const pad = Array(Math.max(0, known)).fill(null).concat(w);
  const a = Number(C.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.55;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const top = BAND_LIGHT.length - 1, band = (g) => Math.min(top, gloryTier(g, t).index);
  const moons = [];
  for (let k = 0; k < MOON_MONTHS; k++) {             // k = 0 the oldest month, 12 this month
    const g0 = pad[k], g1 = pad[k + 1];
    const recorded = g0 !== null && g1 !== null;
    const rose = recorded && g1 - g0 > 0.0005, b = band(g1 ?? 0);
    const state = !recorded || g1 <= 0 ? 'dark' : rose ? 'full' : 'new';
    moons.push({ k, age: MOON_MONTHS - 1 - k, glory: recorded ? +g1.toFixed(3) : null, gain: recorded ? +(g1 - g0).toFixed(3) : null,
      state, band: b, color: color || BAND_LIGHT[b],
      opacity: +(state === 'full' ? alpha * (0.6 + 0.4 * b / top) : state === 'new' ? alpha * 0.18 : 0).toFixed(4) });
  }
  const full = moons.filter(m => m.state === 'full').length, now = pad[MOON_MONTHS], nb = band(now);
  return { moons, full, total: MOON_MONTHS, newMoons: moons.filter(m => m.state === 'new').length, recorded: MOON_MONTHS - Math.max(0, known),
           tier: gloryTier(now, t).name,
           closed: full === MOON_MONTHS ? { color: color || BAND_LIGHT[nb], opacity: +(alpha * (0.5 + 0.5 * nb / top)).toFixed(4) } : null };
}

/** v0.7.19 month k (0 = oldest, 12 = newest) -> its moon's angle round the colonnade (x = cos a, z = sin a, the front
 *  door at +z = pi/2). The newest hangs over the door; older months go round the way the week lamps do. */
export function moonCourseAngle(k, n = MOON_MONTHS) {
  return Math.PI / 2 + (((n - 1 - k) % n + n) % n) * (Math.PI * 2 / n);
}

/** v0.7.19 the moon course in words (temple drawer). Numbers only. */
export function moonCourseWords(c) {
  if (!c || !Number.isFinite(c.full) || !Number.isFinite(c.total)) return '';
  if (c.closed) return `The year is whole: all ${c.total} moons over the colonnade are full, one for each of the last ${c.total} lunar months, every one of which the temple grew.`;
  const rec = c.recorded < c.total ? ` (the journal holds ${c.recorded} of them so far)` : '';
  if (!c.full) return `The ${c.total} moons over the colonnade keep the year${rec}: none is full yet, for the temple's glory has not risen in a month of it.`;
  return `${c.full} of the ${c.total} moons over the colonnade ${c.full === 1 ? 'is' : 'are'} full: the lunar month${c.full === 1 ? '' : 's'} of the last year in which the temple's glory rose${rec}; the year is whole when every month grows.`;
}

/** v0.7.20 the room lamps: a room's colonnade keeps its own refinement. A room whose motif raises a colonnade (the
 *  `columns` motif: ten doric columns; the `observatory`: six ionic ones) hangs a lamp over one column capital for
 *  every refined stone in the room (cut, crystal, radiant, transcendent), the most refined over the columns behind the
 *  altar and the rest filling toward the room's door, each in its stone's material light, brighter for the higher
 *  stages. A stone still of ore keeps a faint ember over the next column (it waits to be refined); a column with no
 *  stone stays dark. When every column holds a lamp, a double ring joins the capitals: the colonnade is whole, in the
 *  light of its least refined lamp (only as bright as its weakest stone). More refined stones than columns: only the
 *  most refined are hung. Inputs: value stages and values only (never claims, names or usage). Still, no particles,
 *  off at `still`; `roomLamps.enabled|color|opacity` overridable, the stone law and the closing rule are not. Pure. */
export const COLONNADES = { columns: { n: 10, height: 4.2 }, observatory: { n: 6, height: 3.6 } };
/** v0.7.27 (T107): a room holds at most nine stones (its altar and eight niches; layout.py MAX_NICHES), so a ten-column
 *  colonnade could never be whole. The colonnade now closes when every stone place holds a refined stone's lamp; the
 *  column(s) past the stone places (the `columns` motif's tenth, nearest the door) then light as the door lamp, in the
 *  light of the least refined lamp. */
export const ROOM_PLACES = 9;
export function roomLamps(motif, stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || typeof motif !== 'string' || !Object.hasOwn(COLONNADES, motif)) return null;
  const C = { ...FALLBACK.roomLamps, ...(t.roomLamps || {}) };
  if (!C.enabled) return null;
  const { n, height } = COLONNADES[motif];
  const rows = (Array.isArray(stones) ? stones : []).filter(s => s && typeof s === 'object').map(s => {
    const v = s.value && typeof s.value === 'object' ? s.value : s;
    const val = Number(v.value);
    return { stage: STAGE_ORDER.includes(v.stage) ? v.stage : null, value: Number.isFinite(val) ? val : 0 };
  }).filter(r => r.stage);
  if (!rows.length) return null;
  rows.sort((x, y) => rank(y.stage) - rank(x.stage) || y.value - x.value);
  const refined = rows.filter(r => REFINED_STAGES.includes(r.stage)), ore = rows.filter(r => r.stage === 'ore');
  const a = Number(C.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const lamps = [];
  for (let k = 0; k < n; k++) {                     // k = 0 the column behind the altar, n-1 the last toward the door
    const r = k < refined.length ? refined[k] : ore[k - refined.length];
    const state = !r ? 'dark' : r.stage === 'ore' ? 'ember' : 'lamp';
    lamps.push({ k, state, stage: r ? r.stage : null, color, hsl: r ? hslOf(r.stage) : null,
      opacity: +(state === 'lamp' ? alpha * (0.5 + 0.5 * rank(r.stage) / 4) : state === 'ember' ? alpha * 0.16 : 0).toFixed(4) });
  }
  const hung = Math.min(n, refined.length), least = hung ? lamps[hung - 1] : null;
  const closed = hung >= Math.min(n, ROOM_PLACES) ? { color, hsl: least.hsl, stage: least.stage, opacity: +(alpha * (0.5 + 0.5 * rank(least.stage) / 4)).toFixed(4) } : null;
  let door = 0;
  if (closed) for (let k = hung; k < n; k++) { lamps[k] = { k, state: 'lamp', door: true, stage: closed.stage, color, hsl: closed.hsl, opacity: closed.opacity }; door++; }
  return { motif, lamps, lit: hung + door, total: n, height, embers: lamps.filter(l => l.state === 'ember').length,
           refined: refined.length, hung, door, top: refined.length ? refined[0].stage : null, closed };
}

/** v0.7.20 lamp k (0 = the column behind the altar) -> its column's angle in the room's frame (arch.js columnRing:
 *  phase 0, x = cos a, z = sin a; the room faces the sanctum, so the door is at +z = pi/2 and the altar's back wall at
 *  -z = 3pi/2). The columns are taken nearest the back first, alternating sides, so the lamps fill toward the door. */
export function roomLampAngle(k, n = 10) {
  const step = Math.PI * 2 / n, back = Math.PI * 1.5;
  const order = Array.from({ length: n }, (_, i) => i).map(i => {
    const ang = i * step, d = Math.atan2(Math.sin(ang - back), Math.cos(ang - back));
    return { ang, d: +Math.abs(d).toFixed(9), side: d < 0 ? 0 : 1 };
  }).sort((x, y) => x.d - y.d || x.side - y.side);
  return order[((k % n) + n) % n].ang;
}

/** v0.7.20 the room lamps in words (temple drawer, per room). Numbers only. */
export function roomLampsWords(c) {
  if (!c || !Number.isFinite(c.lit) || !Number.isFinite(c.total)) return '';
  if (c.closed) return `colonnade whole: all ${c.total} columns hold a lamp${c.door ? ` (${c.door === 1 ? 'the door column' : `${c.door} door columns`} in the light of the least refined)` : ''}${c.refined > c.total ? ` (the ${c.total} most refined of ${c.refined} refined stones)` : ''}`;
  const emb = c.embers ? `, ${c.embers} ember${c.embers === 1 ? '' : 's'} waiting` : '';
  return `colonnade: ${c.lit} of ${c.total} columns hold a lamp${emb}; whole when every column holds a refined stone's light`;
}

/** v0.7.21 the arch keystones: an arcade keeps its own refinement. A room of the `arches` motif (eight niche arches
 *  round its wall) lights the keystone at the crown of one arch for every refined stone in the room (cut, crystal,
 *  radiant, transcendent), the most refined over the arches behind the altar and the rest filling toward the room's
 *  door, alternating sides, each in its stone's material light, brighter for the higher stages. A stone still of ore
 *  keeps a faint ember keystone (it waits to be refined); an arch with no stone keeps its crown dark. When every arch
 *  holds a lit keystone, the eight-pointed star {8/3} joins the keystones across the room at the crowns' height: the
 *  arcade is whole, in the light of its least refined keystone (only as bright as its weakest stone). More refined
 *  stones than arches: only the most refined are lit. Inputs: value stages and values only (never claims, names or
 *  usage). Still, no particles, off at `still`; `archKeys.enabled|color|opacity` overridable, the stone law and the
 *  closing rule are not. Pure. */
export const ARCADES = { arches: { n: 8, crown: 4.5, step: 3 } };
export function archKeys(motif, stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || typeof motif !== 'string' || !Object.hasOwn(ARCADES, motif)) return null;
  const C = { ...FALLBACK.archKeys, ...(t.archKeys || {}) };
  if (C.enabled !== true) return null;
  const { n, crown, step } = ARCADES[motif];
  const rows = (Array.isArray(stones) ? stones : []).filter(s => s && typeof s === 'object').map(s => {
    const v = s.value && typeof s.value === 'object' ? s.value : s;
    const val = typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : 0;
    return { stage: typeof v.stage === 'string' && STAGE_ORDER.includes(v.stage) ? v.stage : null, value: val };
  }).filter(r => r.stage);
  if (!rows.length) return null;
  rows.sort((x, y) => rank(y.stage) - rank(x.stage) || y.value - x.value);
  const refined = rows.filter(r => REFINED_STAGES.includes(r.stage)), ore = rows.filter(r => r.stage === 'ore');
  const a = typeof C.opacity === 'number' ? C.opacity : NaN; const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const keys = [];
  for (let k = 0; k < n; k++) {                     // k = 0 the arch behind the altar, n-1 the last toward the door
    const r = k < refined.length ? refined[k] : ore[k - refined.length];
    const state = !r ? 'dark' : r.stage === 'ore' ? 'ember' : 'lit';
    keys.push({ k, state, stage: r ? r.stage : null, color, hsl: r ? hslOf(r.stage) : null,
      opacity: +(state === 'lit' ? alpha * (0.5 + 0.5 * rank(r.stage) / 4) : state === 'ember' ? alpha * 0.16 : 0).toFixed(4) });
  }
  const lit = Math.min(n, refined.length), least = lit ? keys[lit - 1] : null;
  return { motif, keys, lit, total: n, crown, step, embers: keys.filter(x => x.state === 'ember').length,
           refined: refined.length, top: refined.length ? refined[0].stage : null,
           closed: lit === n ? { color, hsl: least.hsl, stage: least.stage, opacity: +(alpha * (0.5 + 0.5 * rank(least.stage) / 4)).toFixed(4) } : null };
}

/** v0.7.21 the arch keystones in words (temple drawer, per room). Numbers only. */
export function archKeysWords(c) {
  if (!c || !Number.isFinite(c.lit) || !Number.isFinite(c.total)) return '';
  if (c.closed) return `arcade whole: all ${c.total} keystones lit, the eight-pointed star joins them${c.refined > c.total ? ` (the ${c.total} most refined of ${c.refined} refined stones)` : ''}`;
  const emb = c.embers ? `, ${c.embers} ember${c.embers === 1 ? '' : 's'} waiting` : '';
  return `arcade: ${c.lit} of ${c.total} keystones lit${emb}; whole when every arch holds a refined stone's light`;
}

/** v0.7.22 the library shelves: a library keeps its own refinement. A room of the `library` motif (seven bookcases
 *  round its wall, open at the door) lights the spines of one bookcase for every refined stone in the room (cut,
 *  crystal, radiant, transcendent), the most refined on the bookcase behind the altar and the rest filling toward the
 *  door, alternating sides. On a lit bookcase the middle column of spines lights from the lowest shelf up, one shelf
 *  per stage of refinement (cut one, crystal two, radiant three, transcendent all four): the more refined the stone,
 *  the higher its learning climbs. Each spine is in the stone's material light, brighter for the higher stages. A
 *  stone still of ore keeps a faint ember spine on the lowest shelf (it waits to be refined); a bookcase with no stone
 *  stays dark. When every bookcase holds a lit spine, a double cornice joins their tops, the library whole, in the
 *  light of its least refined bookcase (only as bright as its weakest stone). More refined stones than bookcases: only
 *  the most refined are lit. Inputs: value stages and values only (never claims, names or usage). Still, no particles,
 *  off at `still`; `libraryShelves.enabled|color|opacity` overridable, the stone law and the closing rule are not. Pure. */
export const LIBRARIES = { library: { n: 7, rows: 4, top: 3.2 } };
/** The bookcase angle of the k-th lit place (room frame): the library's seven bookcases (arch.js decorateMotif) sit at
 *  π/2 + 0.15π + (i / 6) · 1.7π, open toward the door (+z); k = 0 is the one behind the altar (i = 3, at 1.5π), then
 *  alternating sides toward the door (i = 2, 4, 1, 5, 0, 6). Returns { i, angle }. */
export function libraryShelfAngle(k) {
  const order = [3, 2, 4, 1, 5, 0, 6], i = order[((Math.trunc(Number(k) || 0) % 7) + 7) % 7];
  return { i, angle: Math.PI * 0.15 + (i / 6) * Math.PI * 1.7 + Math.PI / 2 };
}
export function libraryShelves(motif, stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || typeof motif !== 'string' || !Object.hasOwn(LIBRARIES, motif)) return null;
  const C = { ...FALLBACK.libraryShelves, ...(t.libraryShelves || {}) };
  if (C.enabled !== true) return null;
  const { n, rows: R, top } = LIBRARIES[motif];
  const rows = (Array.isArray(stones) ? stones : []).filter(s => s && typeof s === 'object').map(s => {
    const v = s.value && typeof s.value === 'object' ? s.value : s;
    const val = typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : 0;
    return { stage: typeof v.stage === 'string' && STAGE_ORDER.includes(v.stage) ? v.stage : null, value: val };
  }).filter(r => r.stage);
  if (!rows.length) return null;
  rows.sort((x, y) => rank(y.stage) - rank(x.stage) || y.value - x.value);
  const refined = rows.filter(r => REFINED_STAGES.includes(r.stage)), ore = rows.filter(r => r.stage === 'ore');
  const a = typeof C.opacity === 'number' ? C.opacity : NaN; const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const shelves = [];
  for (let k = 0; k < n; k++) {
    const r = k < refined.length ? refined[k] : ore[k - refined.length];
    const state = !r ? 'dark' : r.stage === 'ore' ? 'ember' : 'lit';
    const { i, angle } = libraryShelfAngle(k);
    shelves.push({ k, i, angle, state, stage: r ? r.stage : null, color, hsl: r ? hslOf(r.stage) : null,
      spines: state === 'lit' ? Math.min(R, rank(r.stage)) : state === 'ember' ? 1 : 0,
      opacity: +(state === 'lit' ? alpha * (0.5 + 0.5 * rank(r.stage) / 4) : state === 'ember' ? alpha * 0.16 : 0).toFixed(4) });
  }
  const lit = Math.min(n, refined.length), least = lit ? shelves[lit - 1] : null;
  return { motif, shelves, lit, total: n, rows: R, top, embers: shelves.filter(x => x.state === 'ember').length,
           refined: refined.length, top_stage: refined.length ? refined[0].stage : null,
           spines: shelves.reduce((s, x) => s + (x.state === 'lit' ? x.spines : 0), 0),
           closed: lit === n ? { color, hsl: least.hsl, stage: least.stage, opacity: +(alpha * (0.5 + 0.5 * rank(least.stage) / 4)).toFixed(4) } : null };
}

/** v0.7.22 the library shelves in words (temple drawer, per room). Numbers only. */
export function libraryShelvesWords(c) {
  if (!c || !Number.isFinite(c.lit) || !Number.isFinite(c.total)) return '';
  const sp = Number.isFinite(c.spines) ? c.spines : 0;
  if (c.closed) return `library whole: all ${c.total} bookcases hold lit spines (${sp} of ${c.total * c.rows}), the cornice joins them${c.refined > c.total ? ` (the ${c.total} most refined of ${c.refined} refined stones)` : ''}`;
  const emb = c.embers ? `, ${c.embers} ember${c.embers === 1 ? '' : 's'} waiting` : '';
  return `library: ${c.lit} of ${c.total} bookcases hold lit spines${c.lit ? ` (${sp} spine${sp === 1 ? '' : 's'})` : ''}${emb}; whole when every bookcase holds a refined stone's light`;
}

/** v0.7.23 the mirror depths: a mirror hall keeps its own refinement. A room of the `mirror-hall` motif (nine tall
 *  mirrors round its wall, arch.js decorateMotif) shows one reflection per refined stone in the room (cut, crystal,
 *  radiant, transcendent): on its mirror, nested frames, one per stage of refinement (cut one, crystal two, radiant
 *  three, transcendent four), each set deeper into the glass than the last, so the more refined the stone, the deeper
 *  its reflection goes. The most refined on the mirror nearest behind the altar, the rest filling outward toward the
 *  door by angle. Each frame is in the stone's material light, brighter for the higher stages. A stone still of ore
 *  keeps one faint ember frame at the glass's edge (it waits to be refined); a mirror with no stone stays dark. When
 *  every mirror holds a reflection (nine: the altar and all eight niches refined), the enneagram joins the nine mirrors
 *  above their heads (its circle, the triangle 3-6-9 and the hexad 1-4-2-8-5-7): the hall is whole, in the light of its
 *  least refined mirror (only as bright as its weakest stone). Inputs: value stages and values only (never claims,
 *  names or usage). Still, no particles, off at `still`; `mirrorDepths.enabled|color|opacity` overridable, the stone
 *  law and the closing rule are not. Pure. */
export const MIRROR_HALLS = { 'mirror-hall': { n: 9, frames: 4, top: 3.7, y: 1.9 } };
// the nine mirrors stand at (i / 9) * 2pi in the room frame; behind the altar is 1.5pi (-z), the door pi/2 (+z).
// Ordered by their angle from behind the altar (10, 30, 50, .. 170 degrees), the nearest first.
export const MIRROR_ORDER = [7, 6, 8, 5, 0, 4, 1, 3, 2];
/** The mirror of the k-th reflection: { i, angle } (room frame). */
export function mirrorDepthAngle(k) {
  const i = MIRROR_ORDER[((Math.trunc(Number(k) || 0) % 9) + 9) % 9];
  return { i, angle: (i / 9) * Math.PI * 2 };
}
/** The enneagram's chords as pairs of mirror indices i (point 9 is mirror 0): the triangle 3-6-9 and the hexad
 *  1-4-2-8-5-7-1. */
export const ENNEAGRAM = [[3, 6], [6, 0], [0, 3], [1, 4], [4, 2], [2, 8], [8, 5], [5, 7], [7, 1]];
export function mirrorDepths(motif, stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || typeof motif !== 'string' || !Object.hasOwn(MIRROR_HALLS, motif)) return null;
  const C = { ...FALLBACK.mirrorDepths, ...(t.mirrorDepths || {}) };
  if (C.enabled !== true) return null;
  const { n, frames: F, top, y } = MIRROR_HALLS[motif];
  const rows = (Array.isArray(stones) ? stones : []).filter(s => s && typeof s === 'object').map(s => {
    const v = s.value && typeof s.value === 'object' ? s.value : s;
    const val = typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : 0;
    return { stage: typeof v.stage === 'string' && STAGE_ORDER.includes(v.stage) ? v.stage : null, value: val };
  }).filter(r => r.stage);
  if (!rows.length) return null;
  rows.sort((x, y2) => rank(y2.stage) - rank(x.stage) || y2.value - x.value);
  const refined = rows.filter(r => REFINED_STAGES.includes(r.stage)), ore = rows.filter(r => r.stage === 'ore');
  const a = typeof C.opacity === 'number' ? C.opacity : NaN; const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const mirrors = [];
  for (let k = 0; k < n; k++) {
    const r = k < refined.length ? refined[k] : ore[k - refined.length];
    const state = !r ? 'dark' : r.stage === 'ore' ? 'ember' : 'lit';
    const { i, angle } = mirrorDepthAngle(k);
    mirrors.push({ k, i, angle, state, stage: r ? r.stage : null, color, hsl: r ? hslOf(r.stage) : null,
      frames: state === 'lit' ? Math.min(F, rank(r.stage)) : state === 'ember' ? 1 : 0,
      opacity: +(state === 'lit' ? alpha * (0.5 + 0.5 * rank(r.stage) / 4) : state === 'ember' ? alpha * 0.16 : 0).toFixed(4) });
  }
  const lit = Math.min(n, refined.length), least = lit ? mirrors[lit - 1] : null;
  return { motif, mirrors, lit, total: n, frames: F, top, y, embers: mirrors.filter(x => x.state === 'ember').length,
           refined: refined.length, top_stage: refined.length ? refined[0].stage : null,
           depth: mirrors.reduce((s, x) => s + (x.state === 'lit' ? x.frames : 0), 0),
           closed: lit === n ? { color, hsl: least.hsl, stage: least.stage, opacity: +(alpha * (0.5 + 0.5 * rank(least.stage) / 4)).toFixed(4) } : null };
}

/** v0.7.23 the mirror depths in words (temple drawer, per room). Numbers only. */
export function mirrorDepthsWords(c) {
  if (!c || !Number.isFinite(c.lit) || !Number.isFinite(c.total)) return '';
  const d = Number.isFinite(c.depth) ? c.depth : 0;
  if (c.closed) return `mirror hall whole: all ${c.total} mirrors hold a reflection (${d} of ${c.total * c.frames} frames deep), the enneagram joins them${c.refined > c.total ? ` (the ${c.total} most refined of ${c.refined} refined stones)` : ''}`;
  const emb = c.embers ? `, ${c.embers} ember${c.embers === 1 ? '' : 's'} waiting` : '';
  return `mirror hall: ${c.lit} of ${c.total} mirrors hold a reflection${c.lit ? ` (${d} frame${d === 1 ? '' : 's'} deep)` : ''}${emb}; whole when every mirror holds a refined stone's light`;
}

/** v0.7.24 the cavern geodes: a cavern keeps its own refinement. A room of the `cavern` motif (eighteen rough rocks
 *  round its wall, arch.js decorateMotif) lets nine of them, every other rock, hold a stone's place. On the inner face
 *  of a rock that holds a refined stone (cut, crystal, radiant, transcendent) a geode opens: a cluster of crystal
 *  points, one per stage of refinement (cut one, crystal two, radiant three, transcendent four), growing out of the
 *  rock toward the room, each a hexagonal point drawn as strokes in the stone's material light, brighter for the higher
 *  stages: the more refined the stone, the more the rock gives up its crystal. The most refined on the rock nearest
 *  behind the altar, the rest filling outward toward the door by angle. A stone still of ore keeps one small faint
 *  ember crystal (it waits to be refined); a rock with no stone stays dark rock. When every geode is open (nine: the
 *  altar and all eight niches refined), veins of light climb from each geode to the vault and the nine-pointed star
 *  {9/4} closes under the cavern's roof: the cavern whole, in the light of its least refined geode (only as bright as
 *  its weakest stone). More refined stones than geodes: only the most refined open one. Inputs: value stages and
 *  values only (never claims, names or usage). Still, no particles, off at `still`;
 *  `cavernGeodes.enabled|color|opacity` overridable, the stone law and the closing rule are not. Pure. */
export const CAVERNS = { cavern: { n: 9, rocks: 18, crystals: 4, vault: 3.6 } };
// the eighteen rocks stand at (i / 18) * 2pi in the room frame; the geodes are the even rocks (0, 40, .. 320 degrees).
// Ordered by their angle from behind the altar (1.5pi, -z): 10, 30, 50, .. 170 degrees, the nearest first.
export const CAVERN_ORDER = [14, 12, 16, 10, 0, 8, 2, 6, 4];
/** The rock of the k-th geode: { i, angle } (room frame). */
export function cavernGeodeAngle(k) {
  const i = CAVERN_ORDER[((Math.trunc(Number(k) || 0) % 9) + 9) % 9];
  return { i, angle: (i / 18) * Math.PI * 2 };
}
/** The scale of cavern rock i, exactly as arch.js decorateMotif draws it (0.55 .. 1.35): the geode sits on its face. */
export function cavernRockSize(i) {
  const r = (Math.sin((Number(i) + 1) * 12.9898) * 43758.5453) % 1;
  return 0.55 + Math.abs(Number.isFinite(r) ? r : 0) * 0.8;
}
/** The {9/4} star under the vault as pairs of geode places k (in angular order round the room, not rank order):
 *  every point joined to the fourth after it, one closed stroke through all nine. */
export const NONAGRAM = Array.from({ length: 9 }, (_, j) => [(j * 4) % 9, ((j + 1) * 4) % 9]);
export function cavernGeodes(motif, stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || typeof motif !== 'string' || !Object.hasOwn(CAVERNS, motif)) return null;
  const C = { ...FALLBACK.cavernGeodes, ...(t.cavernGeodes || {}) };
  if (C.enabled !== true) return null;
  const { n, crystals: X, vault } = CAVERNS[motif];
  const rows = (Array.isArray(stones) ? stones : []).filter(s => s && typeof s === 'object').map(s => {
    const v = s.value && typeof s.value === 'object' ? s.value : s;
    const val = typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : 0;
    return { stage: typeof v.stage === 'string' && STAGE_ORDER.includes(v.stage) ? v.stage : null, value: val };
  }).filter(r => r.stage);
  if (!rows.length) return null;
  rows.sort((x, y) => rank(y.stage) - rank(x.stage) || y.value - x.value);
  const refined = rows.filter(r => REFINED_STAGES.includes(r.stage)), ore = rows.filter(r => r.stage === 'ore');
  const a = typeof C.opacity === 'number' ? C.opacity : NaN; const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const geodes = [];
  for (let k = 0; k < n; k++) {
    const r = k < refined.length ? refined[k] : ore[k - refined.length];
    const state = !r ? 'dark' : r.stage === 'ore' ? 'ember' : 'lit';
    const { i, angle } = cavernGeodeAngle(k);
    geodes.push({ k, i, angle, size: +cavernRockSize(i).toFixed(4), state, stage: r ? r.stage : null, color, hsl: r ? hslOf(r.stage) : null,
      crystals: state === 'lit' ? Math.min(X, rank(r.stage)) : state === 'ember' ? 1 : 0,
      opacity: +(state === 'lit' ? alpha * (0.5 + 0.5 * rank(r.stage) / 4) : state === 'ember' ? alpha * 0.16 : 0).toFixed(4) });
  }
  const lit = Math.min(n, refined.length), least = lit ? geodes[lit - 1] : null;
  return { motif, geodes, lit, total: n, max_crystals: X, vault, embers: geodes.filter(x => x.state === 'ember').length,
           refined: refined.length, top_stage: refined.length ? refined[0].stage : null,
           crystals: geodes.reduce((s, x) => s + (x.state === 'lit' ? x.crystals : 0), 0),
           closed: lit === n ? { color, hsl: least.hsl, stage: least.stage, opacity: +(alpha * (0.5 + 0.5 * rank(least.stage) / 4)).toFixed(4) } : null };
}

/** v0.7.24 the cavern geodes in words (temple drawer, per room). Numbers only. */
export function cavernGeodesWords(c) {
  if (!c || !Number.isFinite(c.lit) || !Number.isFinite(c.total)) return '';
  const x = Number.isFinite(c.crystals) ? c.crystals : 0, mx = Number.isFinite(c.max_crystals) ? c.max_crystals : 4;
  if (c.closed) return `cavern whole: all ${c.total} geodes open (${x} of ${c.total * mx} crystals), veins climb to the nine-pointed star under the vault${c.refined > c.total ? ` (the ${c.total} most refined of ${c.refined} refined stones)` : ''}`;
  const emb = c.embers ? `, ${c.embers} ember${c.embers === 1 ? '' : 's'} waiting` : '';
  return `cavern: ${c.lit} of ${c.total} geodes open${c.lit ? ` (${x} crystal${x === 1 ? '' : 's'})` : ''}${emb}; whole when every geode holds a refined stone's light`;
}

/** v0.7.25 the garden blossoms: a garden keeps its own refinement. A room of the `garden` motif (twelve trees round
 *  its wall, arch.js decorateMotif) has more trees than a room has stones (the altar and eight niches), so nine trees
 *  hold a stone's place and the three by the door are its gate. On the crown of a tree that holds a refined stone
 *  (cut, crystal, radiant, transcendent) blossoms open facing the room: one five-petalled rose per stage of refinement
 *  (cut one, crystal two, radiant three, transcendent four), each a ring round a pentagram {5/2}, in the stone's
 *  material light and brighter for the higher stages: the more refined the stone, the more the tree flowers. The most
 *  refined on the tree nearest behind the altar, the rest filling outward toward the gate by angle. A stone still of
 *  ore keeps one small faint bud (it waits to be refined); a tree with no stone stays green. The closing rule is not
 *  "every tree": when all nine stone trees are in blossom, the three gate trees flower too (one rose each) and the
 *  twelve-pointed star {12/5} is drawn on the garden floor, one closed stroke through all twelve trunks (each joined
 *  to the fifth after it): the garden whole, in the light of its least refined tree. More refined stones than trees:
 *  only the most refined bloom. Inputs: value stages and values only (never claims, names or usage). Still, no
 *  particles, off at `still`; `gardenBlossoms.enabled|color|opacity` overridable, the stone law and the closing rule
 *  are not. Pure. */
export const GARDENS = { garden: { n: 9, trees: 12, blossoms: 4, gate: 3, ring: 0.8, crown: 1.6, crownR: 0.75 } };
// the twelve trees stand at (i / 12) * 2pi + 0.2 in the room frame (radius ROOM_R - 0.8). Ordered by their angle from
// behind the altar (1.5pi, -z), the nearest first; the last three, nearest the door (+z), are the gate.
const GARDEN_TREE_ANGLE = (i) => (i / 12) * Math.PI * 2 + 0.2;
export const GARDEN_ORDER = [9, 8, 10, 7, 11, 6, 0, 5, 1];
export const GARDEN_GATE = [4, 2, 3];
/** The tree of the k-th stone place: { i, angle } (room frame). */
export function gardenTreeAngle(k) {
  const i = GARDEN_ORDER[((Math.trunc(Number(k) || 0) % 9) + 9) % 9];
  return { i, angle: GARDEN_TREE_ANGLE(i) };
}
/** The {12/5} star on the garden floor as pairs of tree indices i (angular order round the room): one closed stroke,
 *  every tree twice, each joined to the fifth after it. */
export const DODECAGRAM = Array.from({ length: 12 }, (_, j) => [(j * 5) % 12, ((j + 1) * 5) % 12]);
export function gardenBlossoms(motif, stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || typeof motif !== 'string' || !Object.hasOwn(GARDENS, motif)) return null;
  const C = { ...FALLBACK.gardenBlossoms, ...(t.gardenBlossoms || {}) };
  if (C.enabled !== true) return null;
  const G = GARDENS[motif], { n, blossoms: X } = G;
  const rows = (Array.isArray(stones) ? stones : []).filter(s => s && typeof s === 'object').map(s => {
    const v = s.value && typeof s.value === 'object' ? s.value : s;
    const val = typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : 0;
    return { stage: typeof v.stage === 'string' && STAGE_ORDER.includes(v.stage) ? v.stage : null, value: val };
  }).filter(r => r.stage);
  if (!rows.length) return null;
  rows.sort((x, y) => rank(y.stage) - rank(x.stage) || y.value - x.value);
  const refined = rows.filter(r => REFINED_STAGES.includes(r.stage)), ore = rows.filter(r => r.stage === 'ore');
  const a = typeof C.opacity === 'number' ? C.opacity : NaN; const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const glow = (st) => +(alpha * (0.5 + 0.5 * rank(st) / 4)).toFixed(4);
  const trees = [];
  for (let k = 0; k < n; k++) {
    const r = k < refined.length ? refined[k] : ore[k - refined.length];
    const state = !r ? 'dark' : r.stage === 'ore' ? 'bud' : 'lit';
    const { i, angle } = gardenTreeAngle(k);
    trees.push({ k, i, angle, state, stage: r ? r.stage : null, color, hsl: r ? hslOf(r.stage) : null,
      blossoms: state === 'lit' ? Math.min(X, rank(r.stage)) : 0,
      opacity: state === 'lit' ? glow(r.stage) : state === 'bud' ? +(alpha * 0.16).toFixed(4) : 0 });
  }
  const lit = Math.min(n, refined.length), least = lit ? trees[lit - 1] : null;
  const closed = lit === n ? { color, hsl: least.hsl, stage: least.stage, opacity: glow(least.stage),
    gate: GARDEN_GATE.map(i => ({ i, angle: GARDEN_TREE_ANGLE(i), blossoms: 1 })) } : null;
  return { motif, trees, lit, total: n, max_blossoms: X, ring: G.ring, crown: G.crown, crown_r: G.crownR,
           buds: trees.filter(x => x.state === 'bud').length, refined: refined.length, top_stage: refined.length ? refined[0].stage : null,
           blossoms: trees.reduce((s, x) => s + x.blossoms, 0), closed };
}

/** v0.7.25 the garden blossoms in words (temple drawer, per room). Numbers only. */
export function gardenBlossomsWords(c) {
  if (!c || !Number.isFinite(c.lit) || !Number.isFinite(c.total)) return '';
  const x = Number.isFinite(c.blossoms) ? c.blossoms : 0, mx = Number.isFinite(c.max_blossoms) ? c.max_blossoms : 4;
  if (c.closed) return `garden whole: all ${c.total} trees in blossom (${x} of ${c.total * mx} roses), the three gate trees flower and the twelve-pointed star joins every tree${c.refined > c.total ? ` (the ${c.total} most refined of ${c.refined} refined stones)` : ''}`;
  const bud = c.buds ? `, ${c.buds} bud${c.buds === 1 ? '' : 's'} waiting` : '';
  return `garden: ${c.lit} of ${c.total} trees in blossom${c.lit ? ` (${x} rose${x === 1 ? '' : 's'})` : ''}${bud}; whole when every tree holds a refined stone's light`;
}

/** v0.7.26 the forge seals: a forge keeps its own refinement. A room of the `forge` motif (one brazier at
 *  (0.55 R, 0, 0) in the room frame, arch.js decorateMotif) has no wall of things to light, so its stones' places are
 *  nine seals set in a ring on the floor round the brazier, one per stone place (the altar and eight niches). On the
 *  seal of a refined stone (cut, crystal, radiant, transcendent) the alchemical sign of fire is struck, an upward
 *  triangle inside a ring, once per stage of refinement, nested inward (cut one, crystal two, radiant three,
 *  transcendent four): a stone tempered again and again. In the stone's material light, brighter for the higher stages.
 *  The most refined on the seal nearest the altar (toward the room's centre), the rest filling round the brazier toward
 *  the wall by angle. A stone still of ore keeps one small faint ember; a seal with no stone stays cold. When all nine
 *  seals are struck, the three fires close: the nine seals are joined by three great triangles {9/3} (salt, sulphur
 *  and mercury, the tria prima of the athanor) with a ring through every seal, in the light of the least refined seal.
 *  More refined stones than seals: only the most refined are struck. Inputs: value stages and values only (never
 *  claims, names or usage). Still, no particles, off at `still`; `forgeSeals.enabled|color|opacity` overridable, the
 *  stone law and the closing rule are not. Pure. */
export const FORGES = { forge: { n: 9, signs: 4, at: 0.55, ring: 1.2, sealR: 0.24, y: 0.04 } };
// the nine seals stand round the brazier at (i / 9) * 2pi + pi / 9 (brazier frame: 0 toward the wall, +x). Ordered by
// their angle from the room's centre (pi, -x from the brazier), the nearest first.
const FORGE_SEAL_ANGLE = (i) => (i / 9) * Math.PI * 2 + Math.PI / 9;
export const FORGE_ORDER = [4, 5, 3, 6, 2, 7, 1, 8, 0];
/** The seal of the k-th stone place: { i, angle } (brazier frame). */
export function forgeSealAngle(k) {
  const i = FORGE_ORDER[((Math.trunc(Number(k) || 0) % 9) + 9) % 9];
  return { i, angle: FORGE_SEAL_ANGLE(i) };
}
/** The three fires {9/3}: three closed triangles through the nine seals (each joined to the third after it). */
export const TRIA_PRIMA = [0, 1, 2].flatMap(s => [[s, s + 3], [s + 3, s + 6], [s + 6, s]]);
export function forgeSeals(motif, stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || typeof motif !== 'string' || !Object.hasOwn(FORGES, motif)) return null;
  const C = { ...FALLBACK.forgeSeals, ...(t.forgeSeals || {}) };
  if (C.enabled !== true) return null;
  const G = FORGES[motif], { n, signs: X } = G;
  const rows = (Array.isArray(stones) ? stones : []).filter(s => s && typeof s === 'object').map(s => {
    const v = s.value && typeof s.value === 'object' ? s.value : s;
    const val = typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : 0;
    return { stage: typeof v.stage === 'string' && STAGE_ORDER.includes(v.stage) ? v.stage : null, value: val };
  }).filter(r => r.stage);
  if (!rows.length) return null;
  rows.sort((x, y) => rank(y.stage) - rank(x.stage) || y.value - x.value);
  const refined = rows.filter(r => REFINED_STAGES.includes(r.stage)), ore = rows.filter(r => r.stage === 'ore');
  const a = typeof C.opacity === 'number' ? C.opacity : NaN; const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const glow = (st) => +(alpha * (0.5 + 0.5 * rank(st) / 4)).toFixed(4);
  const seals = [];
  for (let k = 0; k < n; k++) {
    const r = k < refined.length ? refined[k] : ore[k - refined.length];
    const state = !r ? 'cold' : r.stage === 'ore' ? 'ember' : 'struck';
    const { i, angle } = forgeSealAngle(k);
    seals.push({ k, i, angle, state, stage: r ? r.stage : null, color, hsl: r ? hslOf(r.stage) : null,
      signs: state === 'struck' ? Math.min(X, rank(r.stage)) : 0,
      opacity: state === 'struck' ? glow(r.stage) : state === 'ember' ? +(alpha * 0.16).toFixed(4) : 0 });
  }
  const lit = Math.min(n, refined.length), least = lit ? seals[lit - 1] : null;
  const closed = lit === n ? { color, hsl: least.hsl, stage: least.stage, opacity: glow(least.stage) } : null;
  return { motif, seals, lit, total: n, max_signs: X, at: G.at, ring: G.ring, seal_r: G.sealR, y: G.y,
           embers: seals.filter(x => x.state === 'ember').length, refined: refined.length, top_stage: refined.length ? refined[0].stage : null,
           signs: seals.reduce((s, x) => s + x.signs, 0), closed };
}

/** v0.7.26 the forge seals in words (temple drawer, per room). Numbers only. */
export function forgeSealsWords(c) {
  if (!c || !Number.isFinite(c.lit) || !Number.isFinite(c.total)) return '';
  const x = Number.isFinite(c.signs) ? c.signs : 0, mx = Number.isFinite(c.max_signs) ? c.max_signs : 4;
  if (c.closed) return `forge whole: all ${c.total} seals struck (${x} of ${c.total * mx} fire signs), the three fires join every seal round the brazier${c.refined > c.total ? ` (the ${c.total} most refined of ${c.refined} refined stones)` : ''}`;
  const emb = c.embers ? `, ${c.embers} ember${c.embers === 1 ? '' : 's'} waiting` : '';
  return `forge: ${c.lit} of ${c.total} seals struck${c.lit ? ` (${x} fire sign${x === 1 ? '' : 's'})` : ''}${emb}; whole when every seal holds a refined stone's light`;
}

/** v0.7.16 the column lamps in words (temple drawer). Numbers only. */
export function columnLampsWords(c) {
  if (!c || !Number.isFinite(c.lit) || !Number.isFinite(c.total)) return '';
  if (c.closed) return `The zodiac is closed: all ${c.total} columns hold a lamp, one for each of the last ${c.total} weeks, every one of which the temple grew.`;
  if (!c.lit) return `The ${c.total} columns keep the season: no lamp yet, for the temple's glory has not risen in the last ${c.total} weeks.`;
  if (c.lit === 1) return `1 of the ${c.total} columns holds a lamp: the one week of the last ${c.total} in which the temple's glory rose; the zodiac closes when every week grows.`;
  return `${c.lit} of the ${c.total} columns hold a lamp: the weeks of the last ${c.total} in which the temple's glory rose; the zodiac closes when every week grows.`;
}

/** v0.7.17 the golden spiral: the sanctum floor keeps the temple's count of refinement. Laid on the sanctum floor
 *  round the altar, the Fibonacci (golden) spiral of eight quarter-arcs, radii 1, 1, 2, 3, 5, 8, 13, 21, each arc in
 *  its own Fibonacci square, so the spiral widens by the golden ratio as it goes. Every refined stone in the temple
 *  (sanctum, altars, niches) counts its steps of refinement: cut 1, crystal 2, radiant 3, transcendent 4. Arc k
 *  lights when the temple's steps reach the k-th Fibonacci number (1, 2, 3, 5, 8, 13, 21, 34), so the first arcs come
 *  quickly and each later one asks for as much refinement as the two before it together: the temple grows more
 *  glorious only by refining, never by usage. Counting the stones best-first, each lit arc wears the material light
 *  of the stone whose steps reached it (the spiral is as bright as the stones that carry it). The next arc waits as a
 *  faint guide. When all eight are lit, the golden rectangle closes round the spiral in the light of the temple's
 *  most refined stone. A temple of ore only draws nothing. Inputs: value stages only (never claims, names or usage).
 *  Still, no particles, off at `still`; `goldenSpiral.enabled|color|opacity` overridable, the count law is not.
 *  Pure. Geometry is unit (the spiral's bounding rectangle is centred on the origin with half-diagonal 1). */
export const SPIRAL_STEPS = { cut: 1, crystal: 2, radiant: 3, transcendent: 4 };
export const SPIRAL_AT = [1, 2, 3, 5, 8, 13, 21, 34];          // steps that light arc k
export const SPIRAL_RADII = [1, 1, 2, 3, 5, 8, 13, 21];        // arc k's Fibonacci square
export function spiralGeometry() {
  // arc k turns a quarter about its centre, from angle k*pi/2; each centre is placed so arc k+1 starts where arc k
  // ended, on the same radius line (so the join is smooth), which is the Fibonacci spiral.
  const arcs = []; let cx = 0, cy = 0;
  for (let k = 0; k < SPIRAL_RADII.length; k++) {
    const r = SPIRAL_RADII[k], a0 = k * Math.PI / 2, a1 = a0 + Math.PI / 2;
    if (k) { const ex = arcs[k - 1].cx + SPIRAL_RADII[k - 1] * Math.cos(a0), ey = arcs[k - 1].cy + SPIRAL_RADII[k - 1] * Math.sin(a0);
      cx = ex - r * Math.cos(a0); cy = ey - r * Math.sin(a0); }
    arcs.push({ k, cx, cy, r, a0, a1 });
  }
  // the Fibonacci squares' bounding rectangle: each arc's square spans its centre to the arc's two ends
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const a of arcs) for (const [x, y] of [[a.cx, a.cy], [a.cx + a.r * Math.cos(a.a0), a.cy + a.r * Math.sin(a.a0)],
    [a.cx + a.r * Math.cos(a.a1), a.cy + a.r * Math.sin(a.a1)], [a.cx + a.r * (Math.cos(a.a0) + Math.cos(a.a1)), a.cy + a.r * (Math.sin(a.a0) + Math.sin(a.a1))]]) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, s = 1 / Math.hypot((x1 - x0) / 2, (y1 - y0) / 2);
  const round = (v) => +v.toFixed(6);
  return { arcs: arcs.map(a => ({ ...a, cx: round((a.cx - mx) * s), cy: round((a.cy - my) * s), r: round(a.r * s) })),
           eye: { x: round(-mx * s), y: round(-my * s) },
           rect: { w: round((x1 - x0) * s), h: round((y1 - y0) * s) } };
}
export function goldenSpiral(stones, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const R = { ...FALLBACK.goldenSpiral, ...(t.goldenSpiral || {}) };
  if (!R.enabled) return null;
  const stages = (Array.isArray(stones) ? stones : []).map(s => (s && typeof s === 'object' ? (s.value && typeof s.value === 'object' ? s.value.stage : s.stage) : null))
    .filter(st => REFINED_STAGES.includes(st)).sort((a, b) => rank(b) - rank(a));
  if (!stages.length) return null;
  const a = Number(R.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.45;
  const color = (typeof R.color === 'string' && /^#[0-9a-f]{6}$/i.test(R.color)) ? R.color : null;
  const hslOf = (st) => { const M = (t.materials && t.materials[st]) || FALLBACK.materials[st]; return (M && Array.isArray(M.hsl) ? M.hsl : [0.12, 0.6, 0.5]).slice(0, 3); };
  const geo = spiralGeometry();
  let steps = 0; const reach = [];                // reach[j] = the stage of the stone whose steps reached SPIRAL_AT[j]
  for (const st of stages) { steps += SPIRAL_STEPS[st]; while (reach.length < SPIRAL_AT.length && steps >= SPIRAL_AT[reach.length]) reach.push(st); }
  const op = (st) => +(alpha * (0.7 + 0.3 * rank(st) / 4)).toFixed(4);
  const arcs = reach.map((st, k) => ({ ...geo.arcs[k], stage: st, hsl: hslOf(st), opacity: op(st) }));
  const n = arcs.length, total = SPIRAL_AT.length;
  const guide = n < total ? { ...geo.arcs[n], opacity: +(alpha * 0.16).toFixed(4), hsl: hslOf(stages[0]) } : null;
  return { steps, lit: n, total, arcs, guide, next: n < total ? SPIRAL_AT[n] : null, best: stages[0], refined: stages.length,
           closed: n === total ? { stage: stages[0], hsl: hslOf(stages[0]), opacity: op(stages[0]), rect: geo.rect } : null,
           eye: geo.eye, color };
}

/** v0.7.18 the Hall's year ring: the plaza keeps the realm's year. Round the Hall, between the persona ring and the realm
 *  portals, lie thirteen arcs, one per lunar month (28 days) of the last year of the glory journal (13 x 28 = 364 days),
 *  the oldest beginning at the far side (north) and going clockwise, so the newest month ends just before it. A month
 *  in which some temple's glory rose burns in the band light of the highest tier any temple held at its end, brighter
 *  the larger the share of the temples then holding glory that grew in it; each month that grew also sends one short
 *  radial ray outward per temple that grew (at most seven, then one longer ray), so a busy month reads at a glance; a
 *  still month (glory held, nothing rose) keeps a faint ember; a month before any temple held glory is only a guide.
 *  When every one of the thirteen months grew, a thin full circle closes inside the arcs (the year is whole). The
 *  ring grows more glorious only as temples are refined over the months: inputs are the journal's glory numbers
 *  (growth.year.months of each /api/personas row, the Commons included), never names, claims or usage. Still, no
 *  particles, off at `still`; `hallYear.enabled|color|opacity` overridable, the month law and closing rule are not.
 *  Pure. Angles are radians clockwise from north (the renderer maps them to the floor). */
export const HALL_YEAR_MONTHS = 13;
export function hallYear(personas, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const Y = { ...FALLBACK.hallYear, ...(t.hallYear || {}) };
  if (!Y.enabled) return null;
  const nums = (v) => (Array.isArray(v) ? v : []).map(Number).filter(Number.isFinite).map(x => Math.max(0, x));
  const M = HALL_YEAR_MONTHS, series = [];
  for (const p of (Array.isArray(personas) ? personas : [])) {
    if (!p || typeof p !== 'object') continue;
    const yr = nums(p.growth?.year?.months).slice(-(M + 1));
    if (yr.length < 2 || !(Math.max(...yr) > 0)) continue;
    series.push(Array(Math.max(0, M + 1 - yr.length)).fill(yr[0]).concat(yr));
  }
  if (!series.length) return null;
  const a = Number(Y.opacity); const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.55;
  const color = (typeof Y.color === 'string' && /^#[0-9a-f]{6}$/i.test(Y.color)) ? Y.color : null;
  const top = BAND_LIGHT.length - 1, band = (g) => Math.min(top, gloryTier(g, t).index);
  const TAU = Math.PI * 2, seg = TAU / M, gap = seg * 0.1;
  const months = [];
  for (let i = 0; i < M; i++) {
    let held = 0, rose = 0, best = 0;
    for (const s of series) { const g0 = s[i], g1 = s[i + 1]; if (g1 > 0) { held++; best = Math.max(best, band(g1)); } if (g1 - g0 > 0.0005) rose++; }
    const share = held ? rose / held : 0;
    months.push({ i, held, rose, share: +share.toFixed(4), band: best, color: color || BAND_LIGHT[best],
      a0: +(i * seg + gap / 2).toFixed(5), a1: +((i + 1) * seg - gap / 2).toFixed(5),
      rays: Math.min(7, rose), long: rose > 7,
      opacity: +(alpha * (!held ? 0.2 : !rose ? 0.38 : 0.6 + 0.4 * share)).toFixed(4) });
  }
  const grew = months.filter(m => m.rose).length, last = months[M - 1];
  const busiest = months.reduce((b, m) => (m.rose > b.rose ? m : b), months[0]);
  return { months, grew, total: M, temples: series.length, held: months.filter(m => m.held).length,
    busiest: { i: busiest.i, rose: busiest.rose, held: busiest.held },
    closed: grew === M ? { color: color || BAND_LIGHT[last.band], opacity: +(alpha * 0.8).toFixed(4) } : null, color };
}

/** v0.7.18 the Hall's year ring in words (Hall drawer). Numbers only. */
export function hallYearWords(y) {
  if (!y || !Number.isFinite(y.grew) || !Number.isFinite(y.total) || !Number.isFinite(y.temples)) return '';
  const tm = (n) => `${n} temple${n === 1 ? '' : 's'}`;
  if (y.closed) return `The year ring round the plaza is whole: in every one of the last ${y.total} lunar months some temple grew; the busiest month saw ${tm(y.busiest.rose)} grow.`;
  if (!y.grew) return `The year ring round the plaza waits: ${tm(y.temples)} hold glory, and no month of the last ${y.total} has yet seen one grow.`;
  return `The year ring round the plaza: ${y.grew} of the last ${y.total} lunar months saw some temple's glory rise (the busiest, ${tm(y.busiest.rose)} of ${y.busiest.held}); the ring closes when every month grows.`;
}

/** v0.7.17 the golden spiral in words (temple drawer). Numbers only. */
export function goldenSpiralWords(g) {
  if (!g || !Number.isFinite(g.lit) || !Number.isFinite(g.steps) || !Number.isFinite(g.total)) return '';
  const steps = `${g.steps} step${g.steps === 1 ? '' : 's'} of refinement`;
  if (g.closed) return `The golden spiral on the sanctum floor is whole: all ${g.total} arcs lit by ${steps}, closed by its golden rectangle.`;
  return `The golden spiral on the sanctum floor: ${g.lit} of ${g.total} arcs lit by ${steps} (a cut stone counts 1, a transcendent stone 4); the next arc lights at ${g.next}.`;
}

/** v0.7.15 Kepler's crown in words (temple drawer). Fixed solid names and numbers only. */
export function keplerCrownWords(c) {
  if (!c || !Array.isArray(c.solids) || !Number.isFinite(c.refined)) return '';
  const names = c.solids.map(x => x.name).join(', ');
  const from = `${c.refined} refined stone${c.refined === 1 ? '' : 's'}`;
  if (c.top) return `The oculus holds Kepler's full crown: all ${c.total} Platonic solids nested (${names}), from ${from}.`;
  return `The oculus holds ${c.n} of ${c.total} Platonic solids in Kepler's order (${names}), from ${from}; the ${c.next.name} (${c.next.element}) opens at the first ${c.next.stage} stone.`;
}

/** v0.7.14 rose rays in words (temple drawer). Numbers only. */
export function roseRaysWords(r) {
  if (!r || !Number.isFinite(r.lit) || !Number.isFinite(r.total)) return '';
  if (r.concord) return `Concord: all ${r.total} rooms send rose light to the dome, and the ring of the rooms is closed.`;
  const verb = r.lit === 1 ? 'sends' : 'send';
  const tail = r.total >= 3 ? '; the ring of the rooms closes when every room wears a rose' : '';
  return `${r.lit} of ${r.total} room${r.total === 1 ? '' : 's'} ${verb} rose light to the dome${tail}.`;
}

/** v0.7.13 the room rose in a few words (temple drawer, per room). Fixed figure names and numbers only. */
export function roomRoseWords(r) {
  if (!r || !Number.isFinite(r.lit) || !Number.isFinite(r.total)) return '';
  return r.top ? `rose: ${r.figure}, closed by its frame` : `rose: ${r.figure} (${r.lit} of ${r.total} circles toward ${r.nextFigure})`;
}

/** v0.7.12 the dome rose in words (temple drawer). Numbers and fixed figure names only. */
export function domeRoseWords(r) {
  if (!r || !Number.isFinite(r.lit) || !Number.isFinite(r.total)) return '';
  if (r.top) return `The dome holds ${r.figure}: all ${r.total} circles lit and closed by its frame.`;
  const left = r.total - r.lit;
  return `The dome holds ${r.figure} (${r.lit} of ${r.total} circles lit); ${left} more light${left === 1 ? 's' : ''} as the temple grows toward ${r.nextFigure}.`;
}

export function threadStyle(kind, t = TOKENS) { return t.threads?.[kind] || FALLBACK.threads[kind] || FALLBACK.threads.supports; }

// v0.4.1: lineage must read from the overview. 0 at nearDist → 1 at farDist (smoothstep), mapped to
// a radial grow factor (1..maxGrow) and a brightness factor (1..maxBright).
export function threadBoost(dist, t = TOKENS) {
  const v = { ...FALLBACK.threadView, ...(t.threadView || {}) };
  const x = Math.max(0, Math.min(1, (dist - v.nearDist) / Math.max(1e-6, v.farDist - v.nearDist)));
  const k = x * x * (3 - 2 * x);
  return { k, grow: 1 + (v.maxGrow - 1) * k, bright: 1 + (v.maxBright - 1) * k, beads: v.beads !== false, proposedAlpha: v.proposedAlpha };
}

// v0.4.1: usage is NOT value. It never touches the stone's material; it draws a faint floor halo whose
// opacity grows with log(recall count) and that breathes when the stone was recalled recently.
export function usageHalo(usage, nowSec, t = TOKENS) {
  const v = { ...FALLBACK.usageHalo, ...(t.usageHalo || {}) };
  const n = Number(usage?.injected || 0);
  if (!v.enabled || n <= 0) return null;
  const opacity = Math.min(v.maxOpacity, v.maxOpacity * Math.log2(1 + n) / Math.log2(1 + 64));
  const recent = !!(usage.last_injected && nowSec - usage.last_injected < v.recentHours * 3600);
  return { opacity: Math.max(0.06, opacity), recent, color: v.color, count: n };
}

/** v0.7.27 the plinth stars: a temple counts its whole rooms on its plinth. Every room motif now keeps its stones'
 *  refinement in its own idiom and closes when every stone place holds a refined stone's light (the colonnade's
 *  lamps, the arcade's keystones, the library's spines, the mirror hall's depths, the cavern's geodes, the garden's
 *  blossoms, the forge's seals). On the lower step of each shrine's plinth in the Hall (and round the Commons
 *  rotunda) twelve stations stand, one per room a temple may raise (layout.py MAX_ROOMS); each room of the temple takes
 *  one, filling from the front (toward the Commons) and alternating sides. A whole room sets a six-pointed star {6/2}
 *  (two interlaced triangles, the seal of a union completed) on its station, in the light of the room's least refined
 *  stone (the light its idiom closed in); a room not yet whole keeps a faint ring; an unused station stays bare. The
 *  whole rooms come first, the most refined closing first. When every room of the temple is whole, a ring joins the
 *  stations round the plinth: the temple whole, in the light of its least refined whole room. Wholeness is read from
 *  the rooms' own idioms at 'high' with each idiom's token forced on (a host may hide an idiom without un-making the
 *  room's wholeness). Inputs: each room's motif and its stones' value stages and values only (never claims, names or
 *  usage). Still, no particles, off at `still`; `plinthStars.enabled|color|opacity` overridable, the closing rules are
 *  not. Pure. */
export const PLINTH_STATIONS = 12;
export const ROOM_IDIOMS = {
  columns: ['roomLamps', roomLamps], observatory: ['roomLamps', roomLamps], arches: ['archKeys', archKeys],
  library: ['libraryShelves', libraryShelves], 'mirror-hall': ['mirrorDepths', mirrorDepths], cavern: ['cavernGeodes', cavernGeodes],
  garden: ['gardenBlossoms', gardenBlossoms], forge: ['forgeSeals', forgeSeals],
};
/** Is a room whole? Its idiom's closing light ({stage, hsl}) or null. */
export function roomWhole(motif, stones, t = TOKENS) {
  if (typeof motif !== 'string' || !Object.hasOwn(ROOM_IDIOMS, motif)) return null;
  const [key, fn] = ROOM_IDIOMS[motif], tt = t && typeof t === 'object' ? t : FALLBACK;
  const c = fn(motif, Array.isArray(stones) ? stones : [], { quality: 'high', t: { ...tt, [key]: { ...(tt[key] || {}), enabled: true } } });
  return c && c.closed && STAGE_ORDER.includes(c.closed.stage) ? { stage: c.closed.stage, hsl: c.closed.hsl } : null;
}
/** Station k (0 = the front, toward the Commons): its angle on the plinth (shrine frame, pi/2 the front, as the glory
 *  arc and the growth rings' gate), filling alternately to either side. */
export function plinthStarAngle(k) {
  const kk = ((Math.trunc(Number(k) || 0) % PLINTH_STATIONS) + PLINTH_STATIONS) % PLINTH_STATIONS;
  const step = Math.PI * 2 / PLINTH_STATIONS, off = kk === 0 ? 0 : (kk % 2 ? 1 : -1) * Math.ceil(kk / 2);
  return Math.PI / 2 + off * step;
}
export function plinthStars(rooms, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still') return null;
  const C = { ...FALLBACK.plinthStars, ...(t.plinthStars || {}) };
  if (C.enabled !== true) return null;
  const list = (Array.isArray(rooms) ? rooms : []).filter(r => r && typeof r === 'object' && typeof r.motif === 'string' && Object.hasOwn(ROOM_IDIOMS, r.motif)).slice(0, PLINTH_STATIONS);
  if (!list.length) return null;
  const a = typeof C.opacity === 'number' ? C.opacity : NaN; const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const glow = (st) => +(alpha * (0.5 + 0.5 * rank(st) / 4)).toFixed(4);
  const rows = list.map((r, j) => { const w = roomWhole(r.motif, r.stones, t); return { j, motif: r.motif, stage: w ? w.stage : null, hsl: w ? w.hsl : null }; });
  rows.sort((x, y) => (y.stage ? 1 : 0) - (x.stage ? 1 : 0) || rank(y.stage) - rank(x.stage) || x.j - y.j);
  const stars = rows.map((r, k) => ({ k, angle: plinthStarAngle(k), motif: r.motif, state: r.stage ? 'star' : 'wait', stage: r.stage, color,
    hsl: r.hsl, opacity: r.stage ? glow(r.stage) : +(alpha * 0.2).toFixed(4) }));
  const whole = stars.filter(x => x.state === 'star').length, least = whole ? stars[whole - 1] : null;
  const closed = whole === stars.length ? { color, hsl: least.hsl, stage: least.stage, opacity: glow(least.stage) } : null;
  return { stars, whole, rooms: stars.length, total: PLINTH_STATIONS, top_stage: whole ? stars[0].stage : null, closed };
}

/** v0.7.27 the plinth stars in words (Hall drawer, per temple). Numbers and motif names only. */
export function plinthStarsWords(c) {
  if (!c || !Number.isFinite(c.whole) || !Number.isFinite(c.rooms)) return '';
  if (c.closed) return `${c.rooms === 1 ? 'its one room is' : `all ${c.rooms} rooms are`} whole: ${c.rooms === 1 ? 'a star stands' : `${c.rooms} stars stand`} on the plinth and the ring joins them`;
  if (!c.whole) return `0 of ${c.rooms} room${c.rooms === 1 ? '' : 's'} whole`;
  return `${c.whole} of ${c.rooms} rooms whole (${c.stars.filter(x => x.state === 'star').map(x => x.motif).join(', ')}): ${c.whole === 1 ? 'a star stands on the plinth for it' : 'a star on the plinth for each'}`;
}

/** v0.7.28 the stage walk: each stone walks the five stages of value as a pentagon {5} drawn on the floor before its
 *  place (round the room altar's pedestal, before each niche). Station i is stage i (ore, cut, crystal, radiant,
 *  transcendent), station 0 toward the visitor and the rest round counter-clockwise; the edges a stone has walked
 *  (one per stage it has passed) are lit in its material light, the edge it is walking now is lit as far as its value
 *  has come toward the next stage, the rest of the way stays a faint outline. A transcendent stone has walked them all:
 *  the pentagon closes and the pentagram {5/2} shines within. Input: the stone's value record ({stage, value}) only.
 *  Still, no particles, off at `still`; `stageWalk.enabled|color|opacity` overridable, the stage law is not. Pure. */
export const STAGE_BOUNDS = [0, 0.30, 0.48, 0.66, 0.84, 1.0];   // mirrors templelib/value.py STAGES
export const STAGE_STATIONS = 5;
/** Station i's angle on the walk (local frame, `front` the direction toward the visitor). */
export function stageWalkAngle(i, front = Math.PI / 2) {
  const ii = ((Math.trunc(Number(i) || 0) % STAGE_STATIONS) + STAGE_STATIONS) % STAGE_STATIONS;
  const f = Number.isFinite(front) ? front : Math.PI / 2;
  return f + ii * (Math.PI * 2 / STAGE_STATIONS);
}
/** The pentagram {5/2}: each station joined to the second after it. */
export const PENTAGRAM = [0, 1, 2, 3, 4].map(i => [i, (i + 2) % 5]);
export function stageWalk(value, { quality = 'high', t = TOKENS } = {}) {
  if (quality === 'still' || !value || typeof value !== 'object') return null;
  const C = { ...FALLBACK.stageWalk, ...((t && t.stageWalk) || {}) };
  if (C.enabled !== true) return null;
  const stage = typeof value.stage === 'string' && STAGE_ORDER.includes(value.stage) ? value.stage : null;
  if (!stage) return null;
  const k = STAGE_ORDER.indexOf(stage), v = typeof value.value === 'number' && Number.isFinite(value.value) ? value.value : STAGE_BOUNDS[k];
  const lo = STAGE_BOUNDS[k], hi = STAGE_BOUNDS[k + 1];
  const progress = +Math.max(0, Math.min(1, (v - lo) / (hi - lo))).toFixed(3);
  const a = typeof C.opacity === 'number' ? C.opacity : NaN; const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0.6;
  const color = (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : null;
  const M = (t && t.materials && t.materials[stage]) || FALLBACK.materials[stage];
  const hsl = (M && Array.isArray(M.hsl) && M.hsl.length >= 3 && M.hsl.every(Number.isFinite) ? M.hsl : FALLBACK.materials[stage].hsl).slice(0, 3);
  const closed = k === STAGE_STATIONS - 1;
  const edges = [];
  for (let i = 0; i < STAGE_STATIONS; i++) {           // edge i joins station i to station i + 1 (the last closes the walk)
    const state = i < k || closed ? 'walked' : i === k ? 'walking' : 'ahead';
    edges.push({ i, from: i, to: (i + 1) % STAGE_STATIONS, state, frac: state === 'walked' ? 1 : state === 'walking' ? progress : 0 });
  }
  return { stage, k, value: +v.toFixed(3), progress, next: closed ? null : STAGE_ORDER[k + 1], edges, color, hsl,
           opacity: +(alpha * (0.5 + 0.5 * k / 4)).toFixed(4), faint: +(alpha * 0.14).toFixed(4),
           stations: Array.from({ length: STAGE_STATIONS }, (_, i) => ({ i, stage: STAGE_ORDER[i], reached: i <= k })),
           star: closed ? PENTAGRAM : null, closed };
}

/** v0.7.29 the sanctum walk: the stone on the sanctum altar (the one the persona holds highest) walks its five stages
 *  on the altar's top step, under the stone, by the same law as every stage walk; a transcendent sanctum stone closes
 *  the pentagram inside a circle (the pentacle, `ring`). `stageWalk.sanctum` (overridable, true/false) switches only
 *  this walk; `stageWalk.enabled` switches every walk; off at `still`. Input: the stone's value record only. Pure. */
export const SANCTUM_RING_SEGMENTS = 40;
export function sanctumWalk(value, { quality = 'high', t = TOKENS } = {}) {
  const C = { ...FALLBACK.stageWalk, ...((t && t.stageWalk) || {}) };
  if (C.sanctum !== true) return null;
  const w = stageWalk(value, { quality, t });
  if (!w) return null;
  return { ...w, sanctum: true, ring: w.closed ? SANCTUM_RING_SEGMENTS : 0 };
}

/** v0.7.28 the stage walk in words (stone inspector). Numbers and stage names only. */
export function stageWalkWords(w) {
  if (!w || !Number.isFinite(w.k) || typeof w.stage !== 'string') return '';
  if (w.closed) return 'transcendent: all five stages walked, the pentagon closed and the pentagram shining within';
  const pct = Math.round((Number.isFinite(w.progress) ? w.progress : 0) * 100);
  return `${w.stage}: ${w.k} of 4 steps walked, ${pct}% of the way to ${w.next}`;
}

/** v0.7.31 the place vestments: a conversation place dresses its landmark in the stone its linked stones have earned.
 *  Stage law (the best linked stone's VALUE stage, from the server's crown record; not overridable):
 *    none/ore     native   the place's own hue laid over a veined stone (places.js), no gold, no eyes
 *    cut          marble   veined white marble; gold trim only once the dreamer refined the place
 *    crystal      marble   white marble with gold trim and golden arches; six watchful eyes round each opening
 *    radiant      lapis    deep royal lapis lazuli (gold flecks), marble columns, golden arches, a golden gateway at
 *                          the front of the pad; eight eyes round each opening
 *    transcendent lapis    as radiant, twelve eyes, brighter
 *  "Openings" are the dome's rim and the inside of each arch. `placeVestments.enabled|eyes|color|opacity` are
 *  overridable; titles, summaries and claims are never read. Pure. */
export const VESTMENT_LAW = {
  cut: { stone: 'marble', column: 'marble', trim: 'stone', arch: 'stone', eyes: 0, archEyes: 0, gate: false },
  crystal: { stone: 'marble', column: 'marble', trim: 'gold', arch: 'gold', eyes: 6, archEyes: 3, gate: false },
  radiant: { stone: 'lapis', column: 'marble', trim: 'gold', arch: 'gold', eyes: 8, archEyes: 5, gate: true },
  transcendent: { stone: 'lapis', column: 'marble', trim: 'gold', arch: 'gold', eyes: 12, archEyes: 7, gate: true },
};
export const VESTMENT_EYE_COLOR = '#ffe7a8';
export function placeVestment(place, { quality = 'high', t = TOKENS } = {}) {
  if (!place || typeof place !== 'object') return null;
  const C = { ...FALLBACK.placeVestments, ...((t && t.placeVestments) || {}) };
  if (C.enabled !== true) return null;
  const cr = place.crown && typeof place.crown === 'object' ? place.crown : null;
  if (!cr) return null;
  const best = Number(cr.best);
  const stage = STAGE_ORDER.includes(cr.best_stage) ? cr.best_stage : (Number.isFinite(best) ? stageOfValue(best) : 'ore');
  const law = VESTMENT_LAW[stage];
  if (!law) return null;
  const k = STAGE_ORDER.indexOf(stage);
  const a = typeof C.opacity === 'number' && Number.isFinite(C.opacity) ? Math.max(0, Math.min(1, C.opacity)) : 0.6;
  const eyesOn = C.eyes === true && quality !== 'still';
  const trim = law.trim === 'gold' || place.refined === true ? 'gold' : law.trim;
  return { stage, k, stone: law.stone, column: law.column, trim, arch: law.arch, gate: law.gate,
           eyes: eyesOn ? law.eyes : 0, archEyes: eyesOn ? law.archEyes : 0,
           eyeColor: (typeof C.color === 'string' && /^#[0-9a-f]{6}$/i.test(C.color)) ? C.color : VESTMENT_EYE_COLOR,
           eyeOpacity: +(a * (0.55 + 0.1 * k)).toFixed(4) };
}
export function vestmentKey(v) {
  return v ? `${v.stage}:${v.stone}:${v.trim}:${v.arch}:${v.eyes}:${v.archEyes}:${v.gate ? 1 : 0}:${v.eyeColor}:${v.eyeOpacity}` : '-';
}
