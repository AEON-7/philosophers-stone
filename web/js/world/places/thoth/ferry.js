// WHERE THE BOAT GOES ON THOTH'S RIVER.  Pure arithmetic, no three.js and no page: courses, speed, stopping, turning back, and which stop a sentence means.
// The boat's drawing and whoever stands on it are vessel.js; the tests are tests/js/ferry.test.mjs.
//
//   const F = createFerry({ at: 'landing', calm: false });
//   F.go('sphinx') | F.go('drift')      -> true, and the boat casts off at the next step (false: it lies there already, or no such stop)
//   F.stop(), F.on(), F.back()          stand still on the water, go on, turn round and go home
//   F.arrive()                          at the end of the way at once (whoever draws it hides the jump)
//   F.step(dt)                          -> { half, x, z, turn, v, bend, s, state }     the same object every time
//   F.cross                             'shore' | 'river' | null: the way goes on in the other half, and waits until F.crossed()
//   F.left                              true seconds until it lies at its berth, or null
//
// Metres; +x east, +z south; turn is Object3D.rotation.y of the hull, whose bow points along its own +x.
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = t => t * t * (3 - 2 * t);
export const turnOf = (dx, dz) => Math.atan2(-dz, dx);

/** The hull, for the clearances: half its length on the water, half its breadth. */
export const HULL = { half: 7.4, beam: 1.75 };
/** Where it can lie.  shore: which side the landing is on, in the boat's own frame (+z is the right-hand side). */
export const BERTHS = {
  landing: { half: 'river', x: 6.35, z: 94.0, turn: Math.PI / 2, side: -1, quay: 0.45, title: 'The landing stage', say: 'the landing stage' },
  sphinx: { half: 'shore', x: 78, z: 321.35, turn: 0, side: 1, quay: 0.6, title: 'The Sphinx', say: 'the Sphinx' },
  pyramid: { half: 'shore', x: 26, z: 898.5, turn: 0, side: 1, quay: 0.6, title: 'The Great Pyramid', say: 'the Great Pyramid' },
};
export const STOPS = Object.keys(BERTHS);
/** The middle of the mist: here the night of the river half ends and the morning of the shore begins. */
export const MIST = { x: 0, z: 262, from: 232, to: 292 };

const canal = [[0, 365], [0, 480], [0, 600], [0, 720], [0, 830]];
/** open: from this many metres on there is room to turn round; before that the boat goes on until there is. */
export const COURSES = {
  'landing>mist': { half: 'river', open: 128, pts: [[6.35, 94], [6.4, 86], [7.4, 77.5], [11.4, 69.5], [18.5, 63.6], [27, 63.2], [34.5, 69], [38.5, 80], [39, 95], [36.5, 113], [30, 140], [20, 172], [9.5, 205], [2, 236], [0.2, 250], [0, 262]] },
  'mist>landing': { half: 'river', open: 0, pts: [[0, 262], [2.5, 232], [8, 190], [11, 155], [10.6, 130], [8.2, 113], [6.7, 103], [6.35, 94]] },
  'mist>sphinx': { half: 'shore', open: 0, pts: [[0, 262], [1.2, 274], [7, 288], [19, 300], [36, 311], [56, 318.8], [67, 321], [78, 321.35]] },
  'sphinx>mist': { half: 'shore', open: 100, pts: [[78, 321.35], [91, 319.6], [101.5, 312.5], [105.5, 301], [99.5, 289], [84, 283], [56, 282], [32, 281], [15, 279.5], [4.5, 273], [0, 262]] },
  'mist>pyramid': { half: 'shore', open: 0, pts: [[0, 262], [0, 300], [0, 335], ...canal, [0, 846], [0.8, 862], [3.6, 877], [9, 889], [16.5, 896.6], [26, 898.5]] },
  'pyramid>mist': { half: 'shore', open: 92, pts: [[26, 898.5], [34, 896.2], [39, 889.5], [38.6, 879.5], [31, 870], [18.5, 863.5], [7, 855], [1.4, 841], ...canal.slice().reverse().map(([x, z]) => [x, z]), [0, 335], [0, 300], [0, 262]] },
  'sphinx>pyramid': { half: 'shore', open: 104, pts: [[78, 321.35], [91, 319.6], [101.5, 312.5], [105.5, 301], [99.5, 289], [84, 284], [56, 286.5], [27, 297], [8.5, 314], [1, 337], ...canal, [0, 846], [0.8, 862], [3.6, 877], [9, 889], [16.5, 896.6], [26, 898.5]] },
  'pyramid>sphinx': { half: 'shore', open: 92, pts: [[26, 898.5], [34, 896.2], [39, 889.5], [38.6, 879.5], [31, 870], [18.5, 863.5], [7, 855], [1.4, 841], ...canal.slice().reverse(), [1, 343], [10, 325], [28, 316.4], [54, 319.4], [68, 321], [78, 321.35]] },
  // let it drift: slow rounds that come home by themselves
  'landing>landing': { half: 'river', open: 128, slow: 2.6, pts: [[6.35, 94], [6.4, 86], [7.4, 77.5], [11.4, 69.5], [18.5, 63.6], [27, 63.2], [34.5, 69], [38.5, 80], [39.5, 96], [37.4, 115], [31.5, 131], [21, 138], [11.6, 130.5], [8.4, 115], [6.7, 103], [6.35, 94]] },
  'sphinx>sphinx': { half: 'shore', open: 60, slow: 2.6, pts: [[78, 321.35], [91, 319.6], [101.5, 312.5], [105.5, 301], [99.5, 289], [84, 283], [60, 280.5], [40, 281.5], [27, 289], [25.5, 300], [35, 310.4], [52, 317.8], [66, 320.9], [78, 321.35]] },
  'pyramid>pyramid': { half: 'shore', open: 50, slow: 2.4, pts: [[26, 898.5], [34, 896.2], [39, 889.5], [38.6, 879.5], [30, 870], [14, 865.5], [-8, 865], [-24, 868], [-33.5, 876], [-33, 886.5], [-22, 894], [-4, 897.6], [12, 898.4], [26, 898.5]] },
};

/** A soft line through the points (centripetal Catmull-Rom), measured: { length, at(s, out) -> { x, z, turn, radius } }. */
export function courseOf(pts, step = 0.25) {
  const P = [[2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]], ...pts, [2 * pts.at(-1)[0] - pts.at(-2)[0], 2 * pts.at(-1)[1] - pts.at(-2)[1]]], raw = [];
  for (let i = 1; i + 2 < P.length; i++) {
    const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]], k = (p, q) => Math.max(1e-4, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1]))), t0 = 0, t1 = t0 + k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d), n = Math.max(4, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.2));
    for (let j = i === 1 ? 0 : 1; j <= n; j++) { const t = t1 + (t2 - t1) * j / n, m = (p, q, u, v) => [0, 1].map(e => p[e] * (v - t) / (v - u) + q[e] * (t - u) / (v - u)), A = m(a, b, t0, t1), B = m(b, c, t1, t2), C = m(c, d, t2, t3), D = m(A, B, t0, t2), E = m(B, C, t1, t3); raw.push(m(D, E, t1, t2)); }
  }
  const S = [0]; for (let i = 1; i < raw.length; i++) S.push(S[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const length = S.at(-1), n = Math.ceil(length / step), X = new Float64Array(n + 1), Z = new Float64Array(n + 1), T = new Float64Array(n + 1), R = new Float64Array(n + 1); let j = 0;
  for (let i = 0; i <= n; i++) { const s = length * i / n; while (j < S.length - 2 && S[j + 1] < s) j++; const u = clamp((s - S[j]) / (S[j + 1] - S[j] || 1), 0, 1); X[i] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * u; Z[i] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * u; }
  for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 2), b = Math.min(n, i + 2), t = turnOf(X[b] - X[a], Z[b] - Z[a]); T[i] = i ? T[i - 1] + wrap(t - T[i - 1]) : t; }
  for (let i = 0; i <= n; i++) { const w = Math.round(3 / step), a = Math.max(0, i - w), b = Math.min(n, i + w); R[i] = (b - a) * (length / n) / Math.max(1e-4, Math.abs(T[b] - T[a])); }
  return { length, at(s, o = {}) { const f = clamp(s / length, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i; o.x = X[i] + (X[i + 1] - X[i]) * u; o.z = Z[i] + (Z[i + 1] - Z[i]) * u; o.turn = T[i] + (T[i + 1] - T[i]) * u; o.radius = Math.min(R[i], R[i + 1]); return o; } };
}
const cache = new Map(), courseNamed = k => { let c = cache.get(k); if (!c) { const d = COURSES[k]; if (!d) return null; cache.set(k, c = { ...courseOf(d.pts), ...d, key: k }); } return c; };
/** The legs from berth to berth: one, or two with the mist between them. */
export function legsOf(from, to) { const one = courseNamed(from + '>' + to); if (one) return [one]; const a = courseNamed(from + '>mist'), b = courseNamed('mist>' + to); return a && b && a.half !== b.half ? [a, b] : null; }

const TOP = { river: 7, shore: 10.5, calm: 5 }, UP = 0.55, DOWN = 0.75;                                    // metres a second, and how softly it gathers and loses way (metres a second, a second)
/** No faster than the bend allows, and always so slow that it can still come to rest at the end of the way. */
export const topSpeed = (course, s, o, { calm = false, end = course.length } = {}) => { const p = course.at(s, o), top = Math.min(course.slow ?? 99, calm ? TOP.calm : TOP[course.half] ?? 7); let v = Math.min(top, 1.15 * Math.sqrt(p.radius) + 0.7); for (let a = 5; a <= 30; a += 5) { const q = course.at(Math.min(course.length, s + a), scratch), w = 1.15 * Math.sqrt(q.radius) + 0.7; v = Math.min(v, Math.sqrt(w * w + 2 * DOWN * a)); } return Math.min(v, Math.sqrt(2 * DOWN * 0.8 * Math.max(0, end - s)) + 0.05); };
const scratch = {};
/** Half a round on its own heel, first a little to the right, in the boat's own frame [ahead, right]: seventeen metres of open water to either side are enough. */
const HEEL = [[0, 0], [9, 4.2], [18, 5.2], [23.5, -1.2], [18, -8], [7, -7.4], [-6, -2.6], [-18, 0]];
const REST = 9;                                                                                          // over the first and the last metres the hull turns between its berth and its course

export function createFerry({ at = 'landing', calm = false } = {}) {
  let berth = at, to = null, from = null, legs = [], n = 0, s = 0, v = 0, halt = false, wantsBack = false, cross = null, state = 'berth', shift = null;
  const o = { half: BERTHS[at].half, x: BERTHS[at].x, z: BERTHS[at].z, turn: BERTHS[at].turn, v: 0, bend: 0, s: 0, state }, q = {};
  const leg = () => legs[n], last = () => n === legs.length - 1;
  function put(turn) { const was = o.turn; o.half = leg() ? leg().half : BERTHS[berth].half; o.turn = turn; o.v = v; o.s = s; o.state = state; return was; }
  function rest(b) { berth = b; to = from = null; legs = []; n = 0; s = v = 0; halt = wantsBack = false; cross = null; shift = null; state = 'berth'; const B = BERTHS[b]; o.x = B.x; o.z = B.z; o.bend = 0; put(B.turn); }
  /** Turn round where there is room: half a round on its heel, then the way home (or back to the mist) by whichever course of this half lies nearest. */
  function home() {
    const L = leg(), goal = from, here = L.half === BERTHS[goal].half, end = here ? goal : 'mist', p = L.at(s, {}), cs = Math.cos(p.turn), sn = Math.sin(p.turn), pts = HEEL.map(([f, r]) => [p.x + cs * f + sn * r, p.z - sn * f + cs * r]), e = pts.at(-1); let back = null, best = 0, bd = 1e9;
    for (const k of Object.keys(COURSES)) if (COURSES[k].half === L.half && k.endsWith('>' + end) && !COURSES[k].slow) { const c = courseNamed(k); for (let a = 0; a < c.length; a += 1) { const w = c.at(a, q), d = Math.hypot(w.x - e[0], w.z - e[1]) + 6 * Math.abs(wrap(w.turn - p.turn - Math.PI)); if (d < bd) { bd = d; best = a; back = c; } } }
    const on = []; for (let a = Math.min(back.length, best + 14); a < back.length - 6; a += 12) { const w = back.at(a, q); on.push([w.x, w.z]); } { const w = back.at(back.length, q); on.push([w.x, w.z]); }
    const C = { ...courseOf([...pts, ...on]), half: L.half, key: 'home', slow: L.slow, open: 1e9 }; legs = here ? [C] : [C, courseNamed('mist>' + goal)]; n = 0; s = 0; to = goal; wantsBack = false; cross = null; shift = { turn: p.turn };
  }
  const F = {
    get state() { return state; }, get at() { return state === 'berth' ? berth : null; }, get to() { return to; }, get from() { return from; }, get cross() { return cross; }, get stopped() { return halt && v < 0.02; }, get asked() { return halt; }, get returns() { return wantsBack || (!!leg() && leg().key === 'home'); }, get drifting() { return !!leg() && (leg().slow || 0) > 0; }, pose: o,
    get course() { return leg() || null; }, get legs() { return legs; }, set calm(b) { calm = !!b; }, get calm() { return calm; },
    go(stop) {
      if (state !== 'berth') { if (halt) { halt = false; return true; } return false; }
      const goal = stop === 'drift' ? berth : stop; if (!BERTHS[goal] || (goal === berth && stop !== 'drift')) return false; const l = legsOf(berth, goal); if (!l) return false;
      from = berth; to = goal; legs = l; n = 0; s = v = 0; halt = wantsBack = false; cross = null; shift = null; state = 'away'; return true;
    },
    stop() { if (state !== 'away' || cross) return false; halt = true; return true; }, on() { if (state !== 'away') return false; halt = false; return true; },
    back() { if (state !== 'away' || cross || F.returns || F.drifting) return false; halt = false; wantsBack = true; return true; },
    crossed() { if (!cross) return false; cross = null; n++; s = 0; shift = { turn: o.turn, over: 24 }; return true; },
    /** At the end of the way; the half it ends in may be the other one: `half` of the answer says so. */
    arrive() { if (state !== 'away') return null; const b = to; rest(b); return { stop: b, half: BERTHS[b].half }; },
    /** Lie at a berth without having sailed there (somebody came to that place by its address, or on foot). */
    lie(stop) { if (!BERTHS[stop]) return false; rest(stop); return true; },
    step(dt) {
      if (state === 'berth' || cross) { o.v = v; return o; }
      const L = leg(), end = last() ? L.length : L.length + 12; dt = Math.min(dt, 0.1);
      const top = halt ? 0 : topSpeed(L, s, q, { calm, end }); v += clamp(top - v, -(halt ? 1.5 : 1.3) * dt, UP * dt); if (halt && v < 0.015) v = 0;
      s = Math.min(L.length, s + v * dt);
      if (wantsBack && s >= (L.open || 0) && s < L.length - 40) { home(); return F.step(0); }
      if (last() && (L.length - s < 0.02 || (v < 0.06 && !halt && L.length - s < 0.12))) { rest(to); return o; }
      if (!last() && s >= L.length) { const nx = legs[n + 1]; if (nx.half === L.half) { n++; s = 0; return F.step(0); } cross = nx.half; }
      const p = L.at(s, q); o.x = p.x; o.z = p.z; let turn = p.turn;
      if (n === 0 && s < REST && L.key !== 'home') turn = BERTHS[from].turn + wrap(p.turn - BERTHS[from].turn) * sm(s / REST);
      if (shift && s < (shift.over || REST)) turn = shift.turn + wrap(p.turn - shift.turn) * sm(s / (shift.over || REST));
      if (last() && L.length - s < REST) turn = BERTHS[to].turn + wrap(p.turn - BERTHS[to].turn) * sm((L.length - s) / REST);
      const was = put(turn); const w = dt > 0 ? wrap(turn - was) / dt : 0; o.bend += (clamp(w, -0.6, 0.6) - o.bend) * Math.min(1, dt * 2.5); return o;
    },
    /** True seconds to the berth from here (null at a berth, or while it stands still). */
    get left() {
      if (state !== 'away' || F.stopped) return null; let t = 0, w = v; const e = {};
      for (let i = n; i < legs.length; i++) { const L = legs[i], end = i === legs.length - 1 ? L.length : L.length + 12; for (let a = i === n ? s : 0; a < L.length - 0.05;) { const top = topSpeed(L, a, e, { calm, end }), h = 0.25; w += clamp(top - w, -1.3 * h, UP * h); w = Math.max(w, 0.05); a += w * h; t += h; if (t > 900) return t; } }
      return t;
    },
  };
  return F;
}

// ---------------------------------------------------------------- the words
const WORDS = [
  ['pyramid', /\b(great |big |white )?pyramids?\b|\btombs?\b|\bchambers?\b|\bpyramide\b/], ['sphinx', /\bsph?[iy]n[xk]s?\b|\bsphynx\b|\b(stone |great )?lions?\b|\bguardian\b|\bwhite shore\b/],
  ['landing', /\blanding( stage)?\b|\b(go |take (me|us) |sail |let'?s go )?(back|home)\b|\bthe gate\b|\bthe start\b|\bwhere we (began|started|came from)\b/], ['drift', /\b(let (it|her|us|me)|just|we) drift\b|\bdrift\b|\banywhere\b|\bnowhere\b|\bfloat\b/],
];
const NOT = /\b(small|smaller|other|second|third|little|red|bent|step(ped)?) pyramids?\b|\b(don'?t|do not|not|never|no)\b/, STOP = /\b(stop|halt|wait here|hold it|stand still|anchor)\b/, ON = /\b(go on|carry on|continue|sail on|onward)\b/, BACK = /\bturn (back|round|around)\b/, SWIFT = /\b(at once|right now|skip|hurry)\b/;
/** What a sentence asks of the boat: { go: stop } | { do: 'stop' | 'on' | 'back' | 'arrive' } | null (nothing understood: nothing moves). */
export function meantBy(text, away = false) {
  const t = String(text || '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim(); if (!t || t.length > 240) return null;
  if (away) { if (BACK.test(t)) return { do: 'back' }; if (STOP.test(t) && !/\b(don'?t|do not|never)\b/.test(t)) return { do: 'stop' }; if (ON.test(t)) return { do: 'on' }; if (SWIFT.test(t)) return { do: 'arrive' }; }
  if (NOT.test(t)) return null; const hit = WORDS.filter(([, r]) => r.test(t)).map(w => w[0]); if (!hit.length) return null;
  if (hit.length > 1) { const l = hit.filter(h => h !== 'landing' && h !== 'drift'); if (l.length === 2) { const at = l.map(h => t.search(WORDS.find(w => w[0] === h)[1])); return { go: at[0] < at[1] ? l[0] : l[1] }; } return l.length === 1 ? { go: l[0] } : null; }
  return { go: hit[0] };
}
/** In a talk aboard, or near the boat, he says far more than orders to it.  Only a clause that asks for it by its first words counts: "take us to the Sphinx", "let it drift", "stop the boat". */
const FIRST = /^(?:(?:hey|ok|okay|so|and|then|now|well|yes|please|just|alright|all right|great|perfect|come on|[a-z]+,) )*(?:(?:can|could|will|would) (?:you|we) )?(?:please )?/, ASKS = /^(?:(?:take|bring|carry|sail|row|steer|ferry) (?:me|us|the (?:boat|barque|ship))\b|(?:let's|lets|let us|shall we|we (?:should|could)|i want to|i'd like to|i'd love to|we want to) (?:go|sail|travel|visit|see|take the (?:boat|barque|ship)|drift|float|head)\b|(?:sail|set sail|cast off|drift|onward|off|go|head) (?:to|for|back)\b|let (?:it|her|us|the boat|the barque) drift\b|(?:just )?drift$)/;
const HOLDS = /^(?:stop|halt|hold|anchor|stay)(?: (?:here|now|please|the (?:boat|barque|ship)|for a (?:moment|minute|while)|right here))*$/, GOES = /^(?:sail on|go on sailing|cast off again|(?:let's |let us )?(?:sail|move) on)(?: please| now)?$/, TURNS = /^(?:let's |let us )?turn (?:back|around|round)\b|^turn the (?:boat|barque|ship) (?:back|around|round)\b/, LATER = /\b(?:later|tomorrow|some ?day|one day|next time|another time|yesterday|before|if|unless|when|once)\b/;
export function orderIn(text, away = false) {
  for (const c of String(text || '').toLowerCase().replace(/[\u2018\u2019`]/g, "'").split(/[.!?;:\n\u2014\u2013]+|,(?= )/)) {
    const s = c.replace(/[^\p{L}' ]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(FIRST, ''); if (!s || s.split(' ').length > 12 || LATER.test(s)) continue;
    if (away) { if (HOLDS.test(s)) return { do: 'stop' }; if (GOES.test(s)) return { do: 'on' }; if (TURNS.test(s)) return { do: 'back' }; }
    if (ASKS.test(s)) { const m = meantBy(s, false); if (m) return m; }
  }
  return null;
}
export const KNOWN = 'I know these stops: the Sphinx, the Great Pyramid and the landing stage. Or let it drift.';
