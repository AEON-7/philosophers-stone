// The Grounds: every conversation a visitor has with a persona grows a place in that persona's world.
// Here they become a dusk landscape around the temple: a promenade ring with lanterns, paved walks out
// to gardens, parks, small cities, columned halls and stepped tholoi, each composed from its recipe
// (form, features, mood, hue, density, seed, radius) and grown by its visits.  Meadow, groves and mist
// fill the rest, out to a soft horizon.
//
//   const g = await buildGrounds(ctx, persona, { clear: 46 })
//   → { object, colliders, occluders, interactables, pois, ground(x,z), bounds, update(t,dt,camera), dispose(), onRoute(sub) }
//
// Options: clear (46), horizon (true: two K.range ridges), mistColor; bare (false): only the places, their walks and lanterns, on a land somebody
// else lays (web/js/world/temples/): no promenade, groves, woods, tufts, meadow, ridges or mist; lights: at most so many. Place labels hide while the visitor is focused
// on a place or keepsake here; behind walls they hide by line of sight (`occluders`, core/sight.js).
// Everything stays outside radius `clear` (the temple stands inside).  Repeated pieces are instanced
// once across all places (one InstancedMesh per piece and material) with a near / far detail swap;
// one-off ground pieces (terraces, lawns, hedges, walks) are merged per material.
import { THREE } from '../core/engine.js';
import { lathe, merge, place as placeGeo, prep, Profile, sweepLine, fixWinding, TAU } from '../core/geo.js';
import { mulberry32, hashStr, toWorld, hitProxy } from './place.js';
import { placeOccluders } from '../core/sight.js';
import { createGroundsParts } from './grounds-parts.js';

const FORM_HUE = { garden: 0.31, park: 0.24, city: 0.08, building: 0.6, temple: 0.12 };
const FORM_LABEL = { garden: 'garden', park: 'park', city: 'city centre', building: 'building', temple: 'temple' };
const WHITE = new THREE.Color(1, 1, 1);
const OLIVE_TINT = new THREE.Color(1.75, 1.95, 1.6);   // olive leaves are silvery against the dark cypress
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

// ------------------------------------------------------------------------------------------ noise
function valueNoise(seed) {
  const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const s = t => t * t * (3 - 2 * t);
  return (x, z) => { const i = Math.floor(x), j = Math.floor(z), fx = s(x - i), fz = s(z - j);
    const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; };
}

export async function buildGrounds(ctx, persona, opts = {}) {
  const clear = opts.clear ?? 46;
  const { M, K, F, engine } = ctx;
  const tier = ctx.tier || engine.tier, shadows = tier.shadows > 0;
  const hiDetail = tier.detail >= 1 ? 1 : 0;
  // far detail by tier: LOD switch distances shrink, the far woods thin out and the meadow mesh coarsens
  const tierDetail = tier.detail ?? 1;
  const lodK = tierDetail >= 2 ? 1 : tierDetail >= 1 ? 0.75 : 0.55;
  const P = createGroundsParts(K, M);
  const MAT = P.MAT;
  const root = new THREE.Group(); root.name = 'grounds';
  const colliders = [], interactables = [], pois = [], groundFns = [], glows = [], anchors = [], placeInfo = new Map();
  const occluders = [];                 // what hides a label: the halls and tholoi of the places (core/sight.js)
  const labelHandles = [], disposers = [];
  let disposed = false;

  // ------------------------------------------------------------------ data
  let data = null;
  try { data = await ctx.api.world(persona); } catch (e) { data = null; }
  const placesRaw = (data && Array.isArray(data.places)) ? data.places : [];
  const places = placesRaw.filter(p => p && p.id && Array.isArray(p.pos) && Number.isFinite(p.pos[0]) && Number.isFinite(p.pos[1]) && Math.hypot(p.pos[0], p.pos[1]) > clear + 10);
  const byId = new Map(places.map(p => [p.id, p]));
  const extent = Math.max(110, Number(data && data.extent) || 0, ...places.map(p => Math.hypot(p.pos[0], p.pos[1]) + (p.r || 8) + 6));
  const meadowR = extent + 60;
  const ringR = clear + 8, ringW = 3.4;
  const pname = persona ? persona[0].toUpperCase() + persona.slice(1) : 'this persona';

  // ------------------------------------------------------------------ batching: merged statics + instanced templates
  const batch = new Map();
  const bake = (geo, mat) => { if (!geo) return; if (!batch.has(mat)) batch.set(mat, []); batch.get(mat).push(geo); };
  const roleOf = m => m === MAT.globe ? 'glow' : (m === MAT.cloth || m === MAT.petal) ? 'hue' : (m === MAT.leaf || m === MAT.hedge || m === MAT.flowerLeaf) ? 'leaf'
    : (m.name === 'travertine' || m.name === 'alabaster' || m.name === 'paving') ? 'stone' : 'plain';
  /** far detail: fold the minor stones and gilding into one stone draw (they are a few pixels at that range) */
  const farMat = m => (m === MAT.ashlar || m === MAT.pale || m === MAT.door || m === MAT.gold) ? MAT.stone : m;
  function flatten(part, simplify = false) {
    part.object.updateMatrixWorld(true);
    const by = new Map(), tmp = new THREE.Matrix4(), im = new THREE.Matrix4();
    part.object.traverse(o => {
      if (!o.isMesh || !o.material || o.material.isShaderMaterial) return;
      const mk = simplify ? farMat(o.material) : o.material;
      const list = by.get(mk) || []; by.set(mk, list);
      if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); list.push(o.geometry.clone().applyMatrix4(tmp.multiplyMatrices(o.matrixWorld, im))); } }
      else list.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
    });
    const out = [];
    for (const [mat, geos] of by) { const g = merge(geos); if (g) { g.computeBoundingSphere(); out.push({ geo: g, mat, role: roleOf(mat) }); } }
    return out;
  }
  const T = new Map();
  /** Register a template once: hi detail builder, optional far builder (null = hide when far), switch distance.
   *  `levels` may instead be a list of builders with a list of switch distances (near → far, three levels). */
  function tpl(key, hi, lo, lodDist = 0, keepNear = false) {
    if (T.has(key)) return T.get(key);
    let levels, dists;
    if (Array.isArray(hi)) { levels = hi.map((b, i) => b ? flatten(b(), i === hi.length - 1 && i > 0) : []); dists = lo; }
    else if (lo === undefined) { levels = [flatten(hi())]; dists = []; }
    else { levels = [flatten(hi()), lo ? flatten(lo()) : []]; dists = [lodDist]; }
    // the near switch of the landmarks stays (you stand at them); every other switch shrinks by tier
    dists = dists.map((d, i) => (keepNear && i === 0) ? d : d * lodK);
    const t = { key, levels, dists, inst: [] };
    T.set(key, t);
    return t;
  }
  const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  function put(t, x, y, z, rotY = 0, scale = 1, colors = null) {
    _q.setFromAxisAngle(_up, rotY);
    if (Array.isArray(scale)) _s.set(scale[0], scale[1], scale[2]); else _s.set(scale, scale, scale);
    t.inst.push({ m: new THREE.Matrix4().compose(_v.set(x, y, z), _q, _s), x, y, z, c: colors });
  }

  // ------------------------------------------------------------------ templates
  const D = hiDetail;
  const TP = {
    pavilion: () => tpl('pavilion', [() => P.pavilion({ detail: D }), () => P.pavilion({ detail: 0 }), () => P.pavilion({ detail: -1 })], [21, 55], 0, true),
    tholos: () => tpl('tholos', [() => P.tholosTemple({ detail: D }), () => P.tholosTemple({ detail: 0 }), () => P.tholosTemple({ detail: -1 })], [22, 62], 0, true),
    hall: () => tpl('hall', [() => P.hall({ detail: D }), () => P.hall({ detail: 0 }), () => P.hall({ detail: -1 })], [22, 60], 0, true),
    tower: () => tpl('tower', () => P.tower({ detail: D })),
    fountain: () => tpl('fountain', () => P.fountain({ detail: D })),
    stall: () => tpl('stall', () => P.stall()),
    bench: () => tpl('bench', () => P.bench(), null, 90),
    lamp: () => tpl('lamp', () => P.lamp(), () => P.lamp({ far: true }), 50),
    lantern: () => tpl('lantern', () => P.lantern()),
    stele: () => tpl('stele', () => P.stele(), () => P.stele({ far: true }), 28),
    bell: () => tpl('bell', () => P.bellFrame()),
    easel: () => tpl('easel', () => P.easel()),
    urn: () => tpl('urn', () => P.urn(), null, 80),
    plinth: () => tpl('plinth', () => K.plinth({ w: 0.7, h: 1.05 })),
    banner: () => tpl('banner', () => P.banner(), () => P.banner({ far: true }), 50),
    obelisk: () => tpl('obelisk', () => K.obelisk({ height: 8, base: 0.8 })),
    flowers: () => tpl('flowers', () => P.flowers({ seed: 4 }), () => P.flowers({ far: true }), 45),
    tuft: () => tpl('tuft', () => P.tuft({ seed: 21 }), null, 34),
    cypress: () => tpl('cypress', [() => P.tree({ kind: 'cypress', seed: 3 }), () => P.tree({ kind: 'cypress', seed: 3, lo: true }), () => P.tree({ kind: 'cypress', seed: 3, far: true })], [55, 125]),
    olive: () => tpl('olive', [() => P.tree({ kind: 'olive', seed: 9 }), () => P.tree({ kind: 'olive', seed: 9, lo: true }), () => P.tree({ kind: 'olive', seed: 9, far: true })], [36, 100]),
    farCypress: () => tpl('farCypress', () => P.tree({ kind: 'cypress', seed: 5, far: true })),
    farOlive: () => tpl('farOlive', () => P.tree({ kind: 'olive', seed: 13, far: true })),
    orb: () => tpl('orb', () => K.part(K.mesh(prep(new THREE.SphereGeometry(0.42, 20, 14)), MAT.globe))),
    hedge: () => tpl('hedge', () => K.part(K.mesh(sweepLine(P.hedgeProfile(1, 0.8), 1, { caps: true }), MAT.hedge))),
    lowHedge: () => tpl('lowHedge', () => K.part(K.mesh(sweepLine(P.hedgeProfile(1, 0.42, 0.12), 1, { caps: true }), MAT.hedge)), null, 90),
  };
  // hall dome / annex share the hall's frame
  const hallInfo = P.hall({ detail: 0 }).info;
  TP.hallDome = () => tpl('hallDome', [() => P.hallDome({ baseY: hallInfo.roofY - 0.4, z: -1, detail: D }), () => P.hallDome({ baseY: hallInfo.roofY - 0.4, z: -1, detail: -1 })], [60]);
  TP.hallAnnex = () => tpl('hallAnnex', () => P.hallAnnex({}));
  const PROTO = {};
  const proto = (key, mk) => PROTO[key] || (PROTO[key] = mk());
  const infoOf = (key, mk) => proto(key, mk).info;

  // ------------------------------------------------------------------ paths: ring promenade, spokes, links
  const paths = [];
  const gates = new Map(places.map(p => [p.id, []]));        // world angles of incident walks; main entry first
  function routePath(S, E, avoid) {
    const L = Math.hypot(E[0] - S[0], E[1] - S[1]), n = Math.max(2, Math.ceil(L / 2.4));
    let pts = []; for (let i = 0; i <= n; i++) pts.push([S[0] + (E[0] - S[0]) * i / n, S[1] + (E[1] - S[1]) * i / n]);
    const push = () => { for (let i = 1; i < n; i++) { const p = pts[i]; for (const o of avoid) { const dx = p[0] - o.x, dz = p[1] - o.z, d = Math.hypot(dx, dz); if (d < o.r) { const k = (o.r) / (d || 1e-3); p[0] = o.x + dx * k; p[1] = o.z + dz * k; } } } };
    for (let it = 0; it < 7; it++) {
      push();
      for (let s = 0; s < 2; s++) { const q = pts.map(p => p.slice()); for (let i = 1; i < n; i++) { q[i][0] = (pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4; q[i][1] = (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4; } pts = q; }
    }
    push();
    return pts;
  }
  const discOf = (p, pad) => ({ x: p.pos[0], z: p.pos[1], r: (p.r || 8) + pad });
  // the ring promenade (closed)
  if (!opts.bare) { const pts = []; const n = 220; for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push([Math.cos(a) * ringR, Math.sin(a) * ringR]); } paths.push({ pts, w: ringW, closed: true, kind: 'ring' }); }
  // two short links from the forecourt, flanking the axis (the return gate stands between them)
  if (!opts.bare) for (const s of [-1, 1]) { const a = Math.PI / 2 + s * 0.24; paths.push({ pts: [[Math.cos(a) * (clear + 0.3), Math.sin(a) * (clear + 0.3)], [Math.cos(a) * (ringR - ringW / 2 + 0.2), Math.sin(a) * (ringR - ringW / 2 + 0.2)]], w: 3.0, kind: 'fore' }); }
  const roots = places.filter(p => p.parent === 'temple' || !byId.has(p.parent));
  for (const p of roots) {
    const a = Math.atan2(p.pos[1], p.pos[0]);
    const S = [Math.cos(a) * (ringR + ringW / 2 - 0.25), Math.sin(a) * (ringR + ringW / 2 - 0.25)];
    const C = p.pos, d = Math.hypot(S[0] - C[0], S[1] - C[1]);
    const E = [C[0] + (S[0] - C[0]) / d * (p.r + 0.35), C[1] + (S[1] - C[1]) / d * (p.r + 0.35)];
    const avoid = places.filter(q => q !== p).map(q => discOf(q, 2.6)).concat([{ x: 0, z: 0, r: ringR + 2.2 }]);
    const pts = routePath(S, E, avoid);
    paths.push({ pts, w: 2.6, kind: 'spoke', a: null, b: p.id });
  }
  const linked = new Set();
  const linkKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
  function linkPlaces(A, B, w, kind) {
    const k = linkKey(A.id, B.id); if (linked.has(k)) return; linked.add(k);
    const dx = B.pos[0] - A.pos[0], dz = B.pos[1] - A.pos[1], d = Math.hypot(dx, dz) || 1;
    if (d - A.r - B.r < 1.5) return;
    const S = [A.pos[0] + dx / d * (A.r + 0.35), A.pos[1] + dz / d * (A.r + 0.35)], E = [B.pos[0] - dx / d * (B.r + 0.35), B.pos[1] - dz / d * (B.r + 0.35)];
    const avoid = places.filter(q => q !== A && q !== B).map(q => discOf(q, 2.4)).concat([{ x: 0, z: 0, r: ringR + 3 }]);
    paths.push({ pts: routePath(S, E, avoid), w, kind, a: A.id, b: B.id });
  }
  for (const p of places) if (p.parent !== 'temple' && byId.has(p.parent)) linkPlaces(byId.get(p.parent), p, 2.3, 'link');
  for (const p of places) for (const rid of (p.related || [])) {
    const q = byId.get(rid); if (!q) continue;
    if (Math.hypot(q.pos[0] - p.pos[0], q.pos[1] - p.pos[1]) - p.r - q.r < 46) linkPlaces(p, q, 1.7, 'walk');
  }
  // gates: the direction each walk leaves a place (main entry = its parent / spoke)
  for (const pa of paths) {
    if (pa.closed) continue;
    const ends = [];
    if (pa.b) ends.push([pa.b, pa.pts[pa.pts.length - 1], pa.pts[pa.pts.length - 2]]);
    if (pa.a) ends.push([pa.a, pa.pts[0], pa.pts[1]]);
    for (const [id, end] of ends) {
      const p = byId.get(id); if (!p) continue;
      const ga = Math.atan2(end[1] - p.pos[1], end[0] - p.pos[0]);
      const main = (pa.kind === 'spoke') || (pa.kind === 'link' && pa.b === id);
      if (main) gates.get(id).unshift(ga); else gates.get(id).push(ga);
    }
  }

  // empty grounds still get three seed plots off the promenade (their walks are part of the network)
  const seedPlots = [];
  if (!places.length) for (let k = 0; k < 3; k++) {
    const a = Math.PI / 2 + (k - 1) * 0.55 + 0.08, rr = ringR + 14;
    seedPlots.push({ a, rr, x: Math.cos(a) * rr, z: Math.sin(a) * rr });
    paths.push({ pts: [[Math.cos(a) * (ringR + ringW / 2 - 0.2), Math.sin(a) * (ringR + ringW / 2 - 0.2)], [Math.cos(a) * (rr - 2.6), Math.sin(a) * (rr - 2.6)]], w: 1.8, kind: 'walk' });
  }
  // a coarse grid of walk segments: distance queries for kerb junctions, lanterns and groves
  const segGrid = new Map(), GS = 24;
  paths.forEach((pa, pi) => {
    const n = pa.closed ? pa.pts.length : pa.pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pa.pts[i], b = pa.pts[(i + 1) % pa.pts.length];
      const sg = { ax: a[0], az: a[1], bx: b[0], bz: b[1], w: pa.w, pi };
      const x0 = Math.floor(Math.min(a[0], b[0]) / GS) - 1, x1 = Math.floor(Math.max(a[0], b[0]) / GS) + 1, z0 = Math.floor(Math.min(a[1], b[1]) / GS) - 1, z1 = Math.floor(Math.max(a[1], b[1]) / GS) + 1;
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const k = gx + ',' + gz; if (!segGrid.has(k)) segGrid.set(k, []); segGrid.get(k).push(sg); }
    }
  });
  /** distance from a point to the nearest walk's paved edge (negative inside); `self` excludes one walk */
  const pathDist = (x, z, self = -1) => {
    const l = segGrid.get(Math.floor(x / GS) + ',' + Math.floor(z / GS)); if (!l) return 1e9;
    let best = 1e9;
    for (const sg of l) { if (sg.pi === self) continue; const ex = sg.bx - sg.ax, ez = sg.bz - sg.az, L2 = ex * ex + ez * ez || 1e-6; const k = clamp(((x - sg.ax) * ex + (z - sg.az) * ez) / L2, 0, 1); const d = Math.hypot(x - sg.ax - ex * k, z - sg.az - ez * k) - sg.w / 2; if (d < best) best = d; }
    return best;
  };

  // path ribbons with kerbs, into the batch
  const pathMat = M.get('paving', { pattern: { kind: 'grid', w: 0.9, d: 0.56 }, tint: 0xf0e4d2, scale: 1.4 });
  const kerbMat = M.get('travertine', { scale: 1.2, tint: 0xc4b6a2 });
  function ribbon(pts, w, y, closed, kerb, self = -1) {
    const pos = [], nor = [], occ = [], idx = [];
    const n = pts.length, frames = [];
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      frames.push([-tz, tx]);
    }
    const strip = (o0, o1, y0, y1, nx, ny, oc) => {   // a band between lateral offsets o0..o1 at heights y0..y1 (normal per vertex)
      const base = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const [px, pz] = pts[i], [lx, lz] = frames[i];
        pos.push(px + lx * o0, y0, pz + lz * o0, px + lx * o1, y1, pz + lz * o1);
        const nX = lx * nx, nZ = lz * nx;
        nor.push(nX, ny, nZ, nX, ny, nZ); occ.push(oc[0], 0, oc[1], 0);
      }
      const m = closed ? n : n - 1;
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % n;
        if (kerb && self >= 0) { const mx = (pos[(base + i * 2) * 3] + pos[(base + j * 2 + 1) * 3]) / 2, mz = (pos[(base + i * 2) * 3 + 2] + pos[(base + j * 2 + 1) * 3 + 2]) / 2; if (pathDist(mx, mz, self) < 0.25) continue; }
        const a = base + i * 2, b = base + i * 2 + 1, c = base + j * 2 + 1, d = base + j * 2; idx.push(a, b, c, a, c, d);
      }
    };
    if (!kerb) strip(-w / 2, w / 2, y, y, 0, 1, [0.12, 0.12]);
    else {
      const kw = 0.17, kh = 0.05;
      for (const s of [-1, 1]) {
        const i0 = s * w / 2, i1 = s * (w / 2 + kw);
        strip(i0, i1, y + kh, y + kh, 0, 1, [0, 0]);                       // top
        strip(i1, i1, -0.06, y + kh, s, 0, [0.4, 0]);                      // outer face
        strip(i0, i0, y + kh, y - 0.01, -s, 0, [0, 0.3]);                  // inner face
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aOcc', new THREE.Float32BufferAttribute(occ, 2));
    g.setIndex(idx); fixWinding(g);
    return g;
  }
  const pathY = { ring: 0.05, fore: 0.05, spoke: 0.042, link: 0.036, walk: 0.032 };
  paths.forEach((pa, pi) => {
    const y = pathY[pa.kind] ?? 0.04;
    bake(ribbon(pa.pts, pa.w, y, !!pa.closed, false), pathMat);
    bake(ribbon(pa.pts, pa.w, y, !!pa.closed, true, pi), kerbMat);
  });
  // lanterns along every walk (alternating sides), kept off places and the ends
  const LANT = TP.lantern(), lanternGlow = new THREE.Color(1.0, 0.7, 0.4);
  const lanternC = { glow: lanternGlow, stone: WHITE };
  const allDiscs = places.map(p => discOf(p, 1.2));
  paths.forEach((pa, pi) => {
    const spacing = pa.kind === 'ring' ? 15.5 : pa.kind === 'walk' ? 17 : 13.5;
    const pts = pa.pts, segs = pa.closed ? pts.length : pts.length - 1;
    let acc = spacing * 0.5, side = 1, total = 0;
    const lens = []; for (let i = 0; i < segs; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; lens.push(Math.hypot(b[0] - a[0], b[1] - a[1])); total += lens[i]; }
    let run = 0;
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], L = lens[i];
      while (acc <= L) {
        const t = acc / L, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, at = run + acc;
        if (pa.closed || (at > 3.5 && at < total - 3.5)) {
          const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, off = pa.w / 2 + 0.62;
          const lx = x - tz * off * side, lz = z + tx * off * side;
          const r = Math.hypot(lx, lz);
          if (r > clear + 1.5 && pathDist(lx, lz, pi) > 0.6 && !allDiscs.some(o => Math.hypot(lx - o.x, lz - o.z) < o.r)) {
            put(LANT, lx, 0, lz, Math.atan2(tx, tz), 1, lanternC);
            colliders.push({ type: 'circle', x: lx, z: lz, r: 0.2 });
            glows.push({ x: lx, y: 1.15, z: lz, c: lanternGlow, s: 0.8, k: 0.42 });
          }
          side = -side;
        }
        acc += spacing;
      }
      acc -= L; run += L;
    }
  });

  // ------------------------------------------------------------------ the places
  const lawnMat = M.get('grass', { color: 0x3d5a2c, scale: 1.3 });
  const gardenLawnMat = M.get('grass', { color: 0x456b33, scale: 1.6 });
  const terraceMat = M.get('paving', { pattern: { kind: 'grid', w: 1.25, d: 0.82 }, tint: 0xf2e8da });
  const gravelMat = M.get('paving', { pattern: { kind: 'grid', w: 0.55, d: 0.42 }, tint: 0xe6d6bc, scale: 1.6 });
  function disc(R, y, segs = 48, inner = 0) {
    const g = inner > 0 ? new THREE.RingGeometry(inner, R, segs, 1) : new THREE.CircleGeometry(R, segs);
    g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return prep(g, 0.05);
  }
  function kerbRing(R, arcs, h = 0.14, wd = 0.3) {
    const pr = new Profile(R + wd / 2, -0.04, 2); pr.up(h + 0.04).ovolo(0.04, -0.04).to(R - wd / 2, pr.y).to(R - wd / 2, -0.04);
    const geos = []; for (const [a0, a1] of arcs) geos.push(lathe(pr, Math.max(4, Math.round(64 * (a1 - a0) / TAU)), { a0, a1, wea: 0.4 }));
    return merge(geos);
  }
  /** arcs of a circle that avoid the given local gate angles (half-width in metres at radius R) */
  function arcsAvoiding(R, angles, halfW) {
    if (!angles.length) return [[0, TAU]];
    const h = Math.asin(Math.min(0.95, halfW / R));
    const g = angles.map(a => { const c = ((a % TAU) + TAU) % TAU; return [c - h, c + h]; }).sort((p, q) => p[0] - q[0]);
    const out = []; for (let k = 0; k < g.length; k++) { const a0 = g[k][1], a1 = g[(k + 1) % g.length][0] + (k === g.length - 1 ? TAU : 0); if (a1 - a0 > 0.05) out.push([a0, a1]); }
    return out;
  }
  const xform = (geo, t, y = 0) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(t.x, y, t.z), new THREE.Quaternion().setFromAxisAngle(_up, t.rot), new THREE.Vector3(1, 1, 1)); return geo.applyMatrix4(m); };

  function moodColors(p) {
    // banner / awning dye: a real dark dye (albedo ~0.05-0.2); a lighter one washes to pale grey-violet under the
    // moon key and the lamps once tone-mapped
    const r = p.recipe || {}, mood = r.mood || 'serene', hue = r.hue ?? FORM_HUE[p.form] ?? 0.12;
    const rnd = mulberry32((p.seed || hashStr(p.id)) ^ 0x9e37);
    const c = {
      stone: new THREE.Color(1.0, 0.99, 0.97), leaf: new THREE.Color(0.9 + rnd() * 0.2, 1.0, 0.85 + rnd() * 0.2),
      hue: new THREE.Color().setHSL(hue, 0.75, 0.13), glow: new THREE.Color(1.0, 0.7, 0.4).lerp(new THREE.Color().setHSL(hue, 0.7, 0.62), 0.18),
      petal: (j) => rnd() < 0.18 ? new THREE.Color(0.95, 0.9, 0.78) : new THREE.Color().setHSL(hue + (rnd() - 0.5) * 0.16 * (j || 1), 0.55, 0.48 + (rnd() - 0.5) * 0.2),
      glowK: 1, lamps: 1, mood,
    };
    if (mood === 'luminous') { c.glow.multiplyScalar(1.3); c.glowK = 1.45; c.lamps = 1.6; c.stone.setRGB(1.04, 1.0, 0.95); }
    if (mood === 'solemn') { c.stone.setRGB(0.8, 0.84, 0.92); c.leaf.setRGB(0.72, 0.84, 0.86); c.hue.setHSL(hue, 0.2, 0.14); c.glow.setRGB(0.78, 0.84, 1.0); c.glowK = 0.75; c.petal = () => new THREE.Color().setHSL(hue, 0.12, 0.78); c.lamps = 0.7; }
    if (mood === 'vivid') { c.leaf.setRGB(0.85, 1.18, 0.72); c.hue.setHSL(hue, 0.85, 0.18); c.petal = (j) => new THREE.Color().setHSL(hue + (rnd() - 0.5) * 0.2 * (j || 1), 0.85, 0.52); }
    if (mood === 'stormy') { c.stone.setRGB(0.4, 0.4, 0.46); c.leaf.setRGB(0.6, 0.68, 0.68); c.hue.setHSL(hue, 0.2, 0.15); c.glow.setRGB(0.62, 0.72, 1.0); c.glowK = 0.6; c.lamps = 0.6; }
    if (mood === 'playful') { c.petal = () => new THREE.Color().setHSL(rnd(), 0.75, 0.55); c.hue.setHSL(hue, 0.7, 0.19); c.lamps = 1.2; }
    return c;
  }
  const growthOf = v => clamp(Math.log2(1 + (v || 0)) / Math.log2(36), 0, 1);

  for (const p of places) buildPlace(p);

  function buildPlace(p) {
    const R = clamp(p.r || 8, 4.5, 14), cx = p.pos[0], cz = p.pos[1];
    const rec = p.recipe || {}, feats = new Set(rec.features || []), dens = clamp(rec.density ?? 0.6, 0.2, 1);
    const form = FORM_HUE[p.form] !== undefined ? p.form : (FORM_HUE[p.base] !== undefined ? p.base : 'garden');
    const seed = (p.seed >>> 0) || hashStr(p.id), rnd = mulberry32(seed);
    const g = growthOf(p.visits);
    const col = moodColors(p);
    const gws = gates.get(p.id) || [];
    const entryA = gws.length ? gws[0] : Math.atan2(-cz, -cx);
    const rot = Math.atan2(Math.cos(entryA), Math.sin(entryA));
    const TR = { x: cx, z: cz, rot };
    const W = (lx, lz) => toWorld(lx, lz, TR);
    const gateL = gws.map(a => wrap(a + rot));                     // local angles (entry = +pi/2)
    const occ = [];                                                // local occupancy circles
    const corridors = gateL.map(a => [Math.cos(a) * (R + 1), Math.sin(a) * (R + 1)]);
    const corrHalf = 1.35;
    const inCorridor = (x, z, rad) => corridors.some(([gx, gz]) => {
      const L2 = gx * gx + gz * gz, k = clamp((x * gx + z * gz) / L2, 0, 1), qx = gx * k, qz = gz * k;
      return Math.hypot(x - qx, z - qz) < corrHalf + rad;
    });
    const free = (x, z, rad, corr = true) => !(corr && inCorridor(x, z, rad)) && !occ.some(o => Math.hypot(x - o.x, z - o.z) < o.r + rad);
    const claim = (x, z, rad) => occ.push({ x, z, r: rad });
    const colorsBase = { stone: col.stone, leaf: col.leaf, hue: col.hue, glow: col.glow };
    function add(t, lx, lz, { rl = 0, s = 1, y = 0, c = colorsBase } = {}) { const [x, z] = W(lx, lz); put(t, x, y, z, rot + rl, s, c); return [x, z]; }
    function addColl(list, lx, lz, rl = 0, s = 1) {
      const t2 = { x: lx, z: lz, rot: rl, scale: s };
      for (const c of list) {
        if (c.type === 'circle') { const [a, b] = toWorld(c.x, c.z, t2); const [x, z] = W(a, b); colliders.push({ type: 'circle', x, z, r: c.r * s }); }
        else if (c.type === 'seg') { const [a1, b1] = toWorld(c.x1, c.z1, t2), [a2, b2] = toWorld(c.x2, c.z2, t2); const [x1, z1] = W(a1, b1), [x2, z2] = W(a2, b2); colliders.push({ type: 'seg', x1, z1, x2, z2, t: c.t }); }
        else if (c.type === 'ring') { const [a, b] = toWorld(c.x || 0, c.z || 0, t2); const [x, z] = W(a, b); colliders.push({ type: 'ring', x, z, r: c.r * s, t: c.t, gaps: (c.gaps || []).map(([a0, a1]) => [a0 - rl - rot, a1 - rl - rot]) }); }
      }
    }
    function addOcc(list, lx, lz, rl = 0, s = 1) { occluders.push(...placeOccluders(placeOccluders(list, { x: lx, z: lz, rot: rl, scale: s }), TR)); }
    function addGround(fn, lx, lz, s, rad) {
      const [x, z] = W(lx, lz), c = Math.cos(rot), sn = Math.sin(rot);
      groundFns.push({ x, z, r: rad, fn: (wx, wz) => { const dx = wx - cx, dz = wz - cz; const qx = dx * c - dz * sn, qz = dx * sn + dz * c; return fn((qx - lx) / s, (qz - lz) / s) * s; } });
    }
    const lampsAt = [];
    function lamp(lx, lz, h = 1, corr = true) { if (!free(lx, lz, 0.35, corr)) return false; const [x, z] = add(TP.lamp(), lx, lz, { s: h }); claim(lx, lz, 0.35); colliders.push({ type: 'circle', x, z, r: 0.22 }); const ly = 3.58 * h; glows.push({ x, y: ly, z, c: col.glow, s: 0.85 * col.glowK, k: 0.42 * col.glowK }); lampsAt.push([x, ly, z]); return true; }
    function tree(kind, lx, lz, s) {
      if (!free(lx, lz, kind === 'cypress' ? 0.7 : 1.4)) return false;
      const t = kind === 'cypress' ? TP.cypress() : TP.olive();
      const sc = kind === 'cypress' ? [s * 0.8, s * (0.85 + 0.35 * g), s * 0.8] : [s, s * (0.9 + 0.25 * g), s];
      const [x, z] = add(t, lx, lz, { rl: rnd() * TAU, s: sc, c: { leaf: kind === 'olive' ? col.leaf.clone().multiply(OLIVE_TINT) : col.leaf, stone: WHITE } });
      claim(lx, lz, kind === 'cypress' ? 0.8 : 1.6); colliders.push({ type: 'circle', x, z, r: 0.45 });
      return true;
    }
    function banners(dist) {
      for (const sx of [-1, 1]) { const lx = sx * 2.9, lz = dist; const [x, z] = add(TP.banner(), lx, lz, { c: { hue: col.hue, stone: WHITE } }); colliders.push({ type: 'circle', x, z, r: 0.16 }); }
    }
    function bench(lx, lz, faceTo = [0, 0]) {
      if (!free(lx, lz, 1.0)) return false;
      const rl = Math.atan2(faceTo[0] - lx, faceTo[1] - lz);
      const [x, z] = add(TP.bench(), lx, lz, { rl }); claim(lx, lz, 1.0); colliders.push({ type: 'circle', x, z, r: 0.62 });
      return true;
    }
    const ringAngles = (n, r, phase = 0) => { const out = []; for (let k = 0; k < n; k++) { const a = phase + k / n * TAU; out.push([Math.cos(a) * r, Math.sin(a) * r, a]); } return out; };

    let top = 4, landmarkR = R * 0.5, lookY = 2.5, eggSpots = [];
    const terrace = (rad) => { bake(xform(disc(rad, 0.06, 64), TR), terraceMat); bake(xform(kerbRing(rad, arcsAvoiding(rad, gateL, 1.6), 0.12, 0.34), TR), kerbMat); };

    if (form === 'temple') {
      terrace(R + 0.4);
      const s = clamp(R / 11, 0.66, 1.08) * (0.95 + 0.08 * g);
      const tp = proto('tholos', () => P.tholosTemple({ detail: 0 })), info = tp.info;
      const oz = -0.06 * R;
      add(TP.tholos(), 0, oz, { s, c: { stone: col.stone, glow: col.glow } });
      addColl(tp.colliders, 0, oz, 0, s); addOcc(tp.occluders, 0, oz, 0, s);
      addGround(tp.ground, 0, oz, s, info.radius * s + 0.5);
      claim(0, oz, info.radius * s + 0.2);
      top = info.top * s; landmarkR = info.radius * s; lookY = top * 0.42;
      // the warm altar inside glows through the door
      { const [x, z] = W(0, oz - 0.2 * s); glows.push({ x, y: (info.floor + 0.7) * s, z, c: col.glow, s: 2.2 * s, k: 0.55 * col.glowK }); }
      const front = oz + info.radius * s + 0.9;
      if (feats.has('braziers') || col.mood === 'luminous') for (const sx of [-1, 1]) {
        const lx = sx * 2.6, lz = Math.min(R - 0.9, front);
        if (free(lx, lz, 0.8, false)) { const b = K.brazier({ scale: 0.95, light: 0 }); const [x, z] = W(lx, lz); b.object.position.set(x, 0, z); b.object.updateMatrix(); b.object.updateMatrixWorld(true); root.add(b.object); colliders.push({ type: 'circle', x, z, r: 0.6 }); claim(lx, lz, 0.8); lampsAt.push([x, 1.6, z]); }
      }
      if (feats.has('obelisk') || feats.has('stepped')) {
        const lz = oz - info.radius * s - 1.6;
        const [x, z] = add(TP.obelisk(), 0, lz, { s: 0.9 + 0.3 * g, c: { stone: col.stone } }); colliders.push({ type: 'circle', x, z, r: 1.0 }); claim(0, lz, 1.3);
      }
      const nl = Math.round((2 + 4 * g) * col.lamps);
      for (const [lx, lz] of ringAngles(Math.max(2, nl), R - 0.7, 0.4)) lamp(lx, lz);
      banners(R + 0.8);
      for (const a of [0.55, -0.55, 0.95, -0.95, 1.35, -1.35, 2.2, -2.2]) { const rr = Math.min(R - 1.2, landmarkR + 1.1); eggSpots.push([Math.cos(Math.PI / 2 + a) * rr, Math.sin(Math.PI / 2 + a) * rr]); }
    } else if (form === 'building') {
      terrace(R + 0.4);
      const s = clamp(R / 11.5, 0.64, 1.05) * (0.95 + 0.08 * g);
      const oz = -1.2 * s;
      const hp = proto('hall', () => P.hall({ detail: 0 }));
      add(TP.hall(), 0, oz, { s, c: { stone: col.stone } });
      addColl(hp.colliders, 0, oz, 0, s); addOcc(hp.occluders, 0, oz, 0, s);
      addGround(hp.ground, 0, oz, s, 12 * s);
      claim(0, oz, 0); // occupancy for the hall rectangle (approximate by circles)
      for (const z of [-6, -2, 2, 6]) for (const x of [-3, 0, 3]) claim(x * s, oz + z * s, 2.4 * s);
      claim(0, oz + 8.6 * s, 2.0 * s);
      top = hp.info.top * s; landmarkR = 7.6 * s; lookY = 4.6 * s;
      if (feats.has('dome')) { add(TP.hallDome(), 0, oz, { s, c: { stone: col.stone } }); top = infoOf('hallDome', () => P.hallDome({ baseY: hallInfo.roofY - 0.4 })).top * s; }
      if (feats.has('annex') && R > 8) { add(TP.hallAnnex(), 0, oz, { s, c: { stone: col.stone } }); addColl(proto('annex', () => P.hallAnnex({})).colliders, 0, oz, 0, s); addOcc(proto('annex', () => P.hallAnnex({})).occluders, 0, oz, 0, s); for (const z of [-4, 0]) claim(7.6 * s, oz + z * s, 3.2 * s); }
      const fz = oz + hp.info.front * s;
      lamp(-3.9 * s - 0.4, Math.min(R - 0.6, fz + 0.4), 1, false); lamp(3.9 * s + 0.4, Math.min(R - 0.6, fz + 0.4), 1, false);
      const nl = Math.round((1 + 3 * g) * col.lamps);
      for (const [lx, lz] of ringAngles(Math.max(1, nl), R - 0.6, -0.6)) lamp(lx, lz);
      for (const sx of [-1, 1]) tree('cypress', sx * (5.6 * s + 0.6), oz - 7.6 * s - 0.4, 0.75 + 0.2 * g);
      for (const sx of [-1, 1]) bench(sx * (5.2 * s + 1.4), oz + 2 * s, [sx * 30, oz + 2 * s]);
      banners(R + 0.8);
      for (const a of [0.42, -0.42, 0.75, -0.75, 1.1, -1.1]) { const rr = R - 1.4; eggSpots.push([Math.cos(Math.PI / 2 + a) * rr, Math.sin(Math.PI / 2 + a) * rr]); }
    } else if (form === 'park') {
      bake(xform(disc(R, 0.05, 64), TR), lawnMat);
      bake(xform(kerbRing(R, arcsAvoiding(R, gateL, 1.4), 0.1, 0.28), TR), kerbMat);
      const rw = 0.64 * R;
      bake(xform(disc(rw + 0.85, 0.07, 72, rw - 0.85), TR), gravelMat);
      for (const a of gateL) { const g0 = new THREE.PlaneGeometry(1.8, R - rw + 1.0); g0.rotateX(-Math.PI / 2); g0.translate(0, 0.072, (R + rw) / 2 + 0.1); g0.rotateY(Math.PI / 2 - a); bake(xform(prep(g0, 0.05), TR), gravelMat); }
      const hasPav = feats.has('pavilion') || rec.props?.some(q => q.kind === 'pavilion');
      if (hasPav) {
        const s = clamp(R / 10, 0.75, 1.1) * (0.95 + 0.1 * g);
        const pp = proto('pavilion', () => P.pavilion({ detail: 0 }));
        add(TP.pavilion(), 0, 0, { s, c: { stone: col.stone } });
        addColl(pp.colliders, 0, 0, 0, s); addGround(pp.ground, 0, 0, s, pp.info.radius * s + 0.3);
        claim(0, 0, pp.info.radius * s + 0.2);
        top = pp.info.top * s; landmarkR = pp.info.radius * s; lookY = 3.2 * s;
        const g1 = new THREE.PlaneGeometry(1.6, rw - pp.info.radius * s + 0.2); g1.rotateX(-Math.PI / 2); g1.translate(0, 0.073, (rw + pp.info.radius * s) / 2); bake(xform(prep(g1, 0.05), TR), gravelMat);
      } else {
        const [x, z] = add(TP.urn(), 0, 0, { c: { stone: col.stone } }); colliders.push({ type: 'circle', x, z, r: 0.6 }); claim(0, 0, 0.9); top = 3; landmarkR = 1.5; lookY = 1.2;
      }
      const nb = Math.round(2 + 4 * dens);
      for (const [lx, lz] of ringAngles(nb, rw - 1.25, 0.3 + rnd())) bench(lx, lz, [0, 0]);
      const nl = Math.round((2 + 5 * g) * col.lamps);
      for (const [lx, lz] of ringAngles(nl, rw + 1.15, 0.1 + rnd())) lamp(lx, lz, 0.95);
      const nt = Math.round((feats.has('trees') ? 6 : 3) + 6 * dens);
      for (const cl of (rec.layout?.clusters || [])) { const a = cl.a, rr = clamp(cl.r, 0.75, 0.95) * R; tree('olive', Math.cos(a) * rr, Math.sin(a) * rr, 0.8 + 0.4 * (cl.s || 0.6)); }
      for (let k = 0, tries = 0; k < nt && tries < 40; tries++) { const a = rnd() * TAU, rr = (0.78 + rnd() * 0.17) * R; if (tree(rnd() < 0.3 ? 'cypress' : 'olive', Math.cos(a) * rr, Math.sin(a) * rr, 0.7 + rnd() * 0.45)) k++; }
      banners(R + 0.7);
      for (const a of [0.8, -0.8, 1.3, -1.3, 2.0, -2.0, 2.6]) { const rr = rw - 1.9; eggSpots.push([Math.cos(Math.PI / 2 + a) * rr, Math.sin(Math.PI / 2 + a) * rr]); }
    } else if (form === 'city') {
      terrace(R + 0.4);
      const fs = clamp(R / 12, 0.7, 1.05);
      if (feats.has('fountain') || !feats.has('towers')) {
        const fp = proto('fountain', () => P.fountain({ detail: 0 }));
        add(TP.fountain(), 0, 0, { s: fs, c: { stone: col.stone } }); addColl(fp.colliders, 0, 0, 0, fs); claim(0, 0, 3.4 * fs);
        { const [x, z] = W(0, 0); glows.push({ x, y: 2.2 * fs, z, c: col.glow, s: 1.6, k: 0.25 * col.glowK }); }
      } else { const [x, z] = add(TP.obelisk(), 0, 0, { s: 1.1, c: { stone: col.stone } }); colliders.push({ type: 'circle', x, z, r: 1.0 }); claim(0, 0, 1.4); }
      const nT = feats.has('towers') ? (R > 10 ? 3 : 2) : 1;
      const tAng = nT === 3 ? [-Math.PI / 2 - 0.8, -Math.PI / 2, -Math.PI / 2 + 0.8] : nT === 2 ? [-Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6] : [-Math.PI / 2];
      top = 6;
      for (const a of tAng) {
        const rr = R * 0.7, lx = Math.cos(a) * rr, lz = Math.sin(a) * rr; if (!free(lx, lz, 2.4)) continue;
        const ht = (0.85 + rnd() * 0.3) * (0.92 + 0.22 * g);
        add(TP.tower(), lx, lz, { rl: rnd() < 0.5 ? 0 : Math.PI / 2, s: [1, ht, 1], c: { stone: col.stone } });
        const [x, z] = W(lx, lz); colliders.push({ type: 'circle', x, z, r: 2.2 }); claim(lx, lz, 2.6);
        const ti = infoOf('tower', () => P.tower({ detail: 0 }));
        top = Math.max(top, ti.top * ht);
        glows.push({ x, y: ti.belfry * ht, z, c: col.glow, s: 2.2, k: 0.32 * col.glowK });
      }
      landmarkR = R * 0.6; lookY = 6;
      if (feats.has('market')) { for (const a of [-0.35, 0.15, 0.65]) { const rr = R * 0.66, lx = Math.cos(a) * rr, lz = Math.sin(a) * rr; if (!free(lx, lz, 1.4)) continue; add(TP.stall(), lx, lz, { rl: Math.atan2(-lx, -lz), c: { hue: col.hue, stone: col.stone } }); const [x, z] = W(lx, lz); colliders.push({ type: 'circle', x, z, r: 1.3 }); claim(lx, lz, 1.5); } }
      const nl = Math.round((3 + 4 * g) * col.lamps * (feats.has('lamps') ? 1.2 : 0.8));
      for (const [lx, lz] of ringAngles(nl, R - 0.8, 0.2)) lamp(lx, lz);
      for (const [lx, lz] of ringAngles(4, 4.6 * fs, Math.PI / 4)) bench(lx, lz, [0, 0]);
      banners(R + 0.8);
      for (const a of [0.7, -0.7, 1.2, -1.2, 2.4, -2.4]) { const rr = 4.6 * fs + 0.2; eggSpots.push([Math.cos(Math.PI / 2 + a) * rr, Math.sin(Math.PI / 2 + a) * rr]); }
    } else {
      // garden: a lawn inside a clipped hedge (round, octagonal or square by seed), gravel walks along the
      // gates and the cross axis, curved walks from the recipe, a pool or a centrepiece, an arbor, beds, trees
      const hasPond = feats.has('pond'), hasHedge = feats.has('hedges') || !feats.size, hasArbor = feats.has('arbor'), hasFlowers = feats.has('flowers'), hasTrees = feats.has('trees');
      const NS = [0, 8, 4][seed % 3], rh = R - 0.55;
      const ph0 = Math.PI / 2 + (NS ? Math.PI / NS : 0);                   // a gate falls in the middle of a side
      const polyR = (a, Rc) => NS ? Rc * Math.cos(Math.PI / NS) / Math.cos(((((a - ph0) % (TAU / NS)) + TAU / NS) % (TAU / NS)) - Math.PI / NS) : Rc;
      const rIn = NS ? rh * Math.cos(Math.PI / NS) : rh;                  // inscribed radius of the enclosure
      { const sh = new THREE.Shape(); const n = NS || 64; for (let k = 0; k <= n; k++) { const a = NS ? ph0 + k / NS * TAU : k / n * TAU, rr = NS ? (R + 0.15) / Math.cos(Math.PI / NS) * Math.cos(Math.PI / NS) : R; const x = Math.cos(a) * (NS ? (R + 0.1) : rr), z = Math.sin(a) * (NS ? (R + 0.1) : rr); if (k === 0) sh.moveTo(x, -z); else sh.lineTo(x, -z); }
        const lg = new THREE.ShapeGeometry(sh); lg.rotateX(-Math.PI / 2); lg.translate(0, 0.05, 0); bake(xform(prep(lg, 0.05), TR), gardenLawnMat); }
      const pr = hasPond ? clamp(0.22 * rIn, 1.6, 2.9) : 0;
      const walkA = [...new Set([...gateL, 0, Math.PI].map(a => +wrap(a).toFixed(3)))];
      for (const a of walkA) { const isGate = gateL.some(ga => Math.abs(wrap(ga - a)) < 0.01); const L = isGate ? R + 0.6 : polyR(a, rh) - 0.4; const g0 = new THREE.PlaneGeometry(1.6, L); g0.rotateX(-Math.PI / 2); g0.translate(0, 0.07, L / 2); g0.rotateY(Math.PI / 2 - a); bake(xform(prep(g0, 0.05), TR), gravelMat); }
      bake(xform(disc(Math.max(pr + 1.5, 2.2), 0.071, 48), TR), gravelMat);
      if (hasPond) {
        const pool = K.pool({ radius: pr });
        for (const m of pool.object.children) bake(xform(m.geometry.clone(), TR, 0.02), m.material);
        const [x, z] = W(0, 0); colliders.push({ type: 'circle', x, z, r: pr + 0.45 }); claim(0, 0, pr + 0.5);
        landmarkR = pr;
      } else {
        const pick = (seed >>> 3) % 3;
        if (pick === 2 && hasTrees) { tree('olive', 0, 0, 1.0 + 0.3 * g); claim(0, 0, 1.6); }
        else if (pick === 1) { const [x, z] = add(TP.obelisk(), 0, 0, { s: 0.42, c: { stone: col.stone } }); colliders.push({ type: 'circle', x, z, r: 0.5 }); claim(0, 0, 0.9); }
        else { const [x, z] = add(TP.urn(), 0, 0, { c: { stone: col.stone } }); colliders.push({ type: 'circle', x, z, r: 0.6 }); claim(0, 0, 0.9); }
        landmarkR = 1.5;
      }
      top = 3.2; lookY = 1.0;
      // the clipped hedge, broken at every gate
      if (hasHedge) {
        const hh = 1.15 + 0.45 * g, hc = { leaf: col.leaf };
        const nSeg = NS ? NS * Math.max(2, Math.round(TAU * rIn / NS / 1.7)) : Math.ceil(TAU * rh / 1.7);
        for (let k = 0; k < nSeg; k++) {
          const a0 = (NS ? ph0 : 0) + k / nSeg * TAU, a1 = (NS ? ph0 : 0) + (k + 1) / nSeg * TAU, am = (a0 + a1) / 2;
          const r0 = polyR(a0 + 1e-4, rh), r1 = polyR(a1 - 1e-4, rh), rm = polyR(am, rh);
          if (gateL.some(ga => Math.abs(wrap(am - ga)) * rm < 1.5 + Math.PI / nSeg * rm * 0.6)) continue;
          const x0 = Math.cos(a0) * r0, z0 = Math.sin(a0) * r0, x1 = Math.cos(a1) * r1, z1 = Math.sin(a1) * r1;
          const L = Math.hypot(x1 - x0, z1 - z0) + 0.14;
          add(TP.hedge(), (x0 + x1) / 2, (z0 + z1) / 2, { rl: Math.atan2(-(z1 - z0), x1 - x0), s: [L, hh, 1], c: hc });
          const [wx0, wz0] = W(x0, z0), [wx1, wz1] = W(x1, z1); colliders.push({ type: 'seg', x1: wx0, z1: wz0, x2: wx1, z2: wz1, t: 0.4 });
        }
        for (let k = 0; k < 32; k++) { const a = k / 32 * TAU, rr = polyR(a, rh); claim(Math.cos(a) * rr, Math.sin(a) * rr, 0.7); }
        // a ring on the inscribed circle with the same gates: click-to-walk routes through a gate instead of
        // stopping at the hedge (nav.route), and the hedge corners inside stay planted
        { const [x, z] = W(0, 0), gh = 1.45 / rIn; colliders.push({ type: 'ring', x, z, r: rIn, t: 0.4, gaps: gateL.map(a => [a - gh - rot, a + gh - rot]) }); }
        top = Math.max(top, hh + 0.5);
      }
      // the arbor: a pergola over the back walk, from the centre toward the hedge
      const bedIn = Math.max(pr + 1.6, 2.4), bedOut = rIn - (hasHedge ? 1.35 : 0.8);
      if (hasArbor) {
        const backA = gateL.some(a => Math.abs(wrap(a + Math.PI / 2)) < 0.5) ? 0 : -Math.PI / 2;
        const r0 = Math.max(pr + 1.2, 1.8), r1 = polyR(backA, rh) - 1.05, L = Math.max(2.2, r1 - r0), rm = (r0 + r1) / 2;
        const lx = Math.cos(backA) * rm, lz = Math.sin(backA) * rm, rl = -backA;
        const n = Math.max(2, Math.round(L / 2.2) + 1);
        const pg = P.pergola({ length: L, seed: seed & 255 });
        for (const m of pg.object.children) { const gg = m.geometry.clone(); placeGeo(gg, [lx, 0, lz], rl); bake(xform(gg, TR), m.material); }
        addColl(pg.colliders, lx, lz, rl, 1);
        for (let i = 0; i < n; i++) claim(Math.cos(backA) * (r0 + i * L / (n - 1)), Math.sin(backA) * (r0 + i * L / (n - 1)), 1.8);
        top = Math.max(top, 3.6); lookY = 1.6;
      }
      // curved gravel walks from the recipe's layout (each garden's own pattern)
      const arcs = [];
      if (bedOut - bedIn > 2.2) for (const lp of (rec.layout?.paths || []).slice(0, 3)) {
        const ra = clamp(lp.r * rIn, bedIn + 0.9, bedOut - 0.9); let a0 = lp.a0, a1 = lp.a1; if (a1 < a0) [a0, a1] = [a1, a0];
        if (a1 - a0 < 0.3) continue;
        const pts = []; const n = Math.max(4, Math.round((a1 - a0) * ra / 1.2));
        for (let k = 0; k <= n; k++) { const t = a0 + (a1 - a0) * k / n; const [wx, wz] = W(Math.cos(t) * ra, Math.sin(t) * ra); pts.push([wx, wz]); }
        bake(ribbon(pts, 1.1, 0.068, false, false), gravelMat);
        arcs.push({ ra, a0, a1 });
      }
      const onArc = (x, z, pad) => { const rr = Math.hypot(x, z), an = Math.atan2(z, x); return arcs.some(o => Math.abs(rr - o.ra) < 0.55 + pad && wrap(an - o.a0) >= -0.05 && wrap(an - o.a0) <= o.a1 - o.a0 + 0.05); };
      // keepsakes stand in niches at the inner edge of the beds, on the diagonals: reserved before the beds are
      // planted so the box edging, flowers and trees leave room round them (not wedged against the pool coping)
      {
        const nE = Math.min(4, Array.isArray(p.eggs) ? p.eggs.length : 0), rE = bedOut - bedIn > 1.2 ? bedIn + 0.6 : Math.max(pr + 1.5, 2.1);
        [Math.PI / 4, -Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4].forEach((a, k) => {
          const ex = Math.cos(Math.PI / 2 + a) * rE, ez = Math.sin(Math.PI / 2 + a) * rE; eggSpots.push([ex, ez]);
          if (k < nE) occ.push({ x: ex, z: ez, r: 0.8, egg: true });
        });
      }
      // flower beds between the walks, edged by low box hedges
      if (bedOut - bedIn > 1.2) {
        const phc = { leaf: col.leaf };
        for (let q = 0; q < 4; q++) {
          const a0 = q * Math.PI / 2, a1 = a0 + Math.PI / 2;
          for (const rr of [bedIn, bedOut]) {
            const n = Math.max(2, Math.round((a1 - a0) * rr / 1.4));
            for (let k = 0; k < n; k++) {
              const b0 = a0 + (k / n) * (a1 - a0), b1 = a0 + ((k + 1) / n) * (a1 - a0), bm = (b0 + b1) / 2;
              const mx = Math.cos(bm) * rr, mz = Math.sin(bm) * rr;
              if (inCorridor(mx, mz, 0.5) || onArc(mx, mz, 0.3) || walkA.some(w => Math.abs(wrap(bm - w)) * rr < 1.3) || !free(mx, mz, 0.2, false)) continue;
              const x0 = Math.cos(b0) * rr, z0 = Math.sin(b0) * rr, x1 = Math.cos(b1) * rr, z1 = Math.sin(b1) * rr;
              add(TP.lowHedge(), mx, mz, { rl: Math.atan2(-(z1 - z0), x1 - x0), s: [Math.hypot(x1 - x0, z1 - z0) + 0.1, 0.5, 1], c: phc });
            }
          }
          if (hasFlowers || !hasTrees) {
            const step = 1.25 - 0.3 * dens;
            for (let rr = bedIn + 0.6; rr < bedOut - 0.4; rr += step) {
              const n = Math.max(1, Math.floor((a1 - a0) * rr / step));
              for (let k = 0; k < n; k++) {
                const b = a0 + (k + 0.5 + (rnd() - 0.5) * 0.4) / n * (a1 - a0);
                if (walkA.some(w => Math.abs(wrap(b - w)) * rr < 1.25)) continue;
                const fx = Math.cos(b) * rr, fz = Math.sin(b) * rr;
                if (inCorridor(fx, fz, 0.3) || onArc(fx, fz, 0.1) || !free(fx, fz, 0.25, false)) continue;
                if (rnd() > 0.55 + 0.45 * dens) continue;
                add(TP.flowers(), fx, fz, { rl: rnd() * TAU, s: 0.8 + rnd() * 0.5, c: { leaf: col.leaf, hue: col.petal(q % 2 ? 1.6 : 1) } });
              }
            }
          }
        }
      }
      // trees: cypress sentinels on the diagonals, olives at the recipe's clusters
      if (hasTrees || !hasFlowers) {
        for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, rr = rIn - 1.0; tree('cypress', Math.cos(a) * rr, Math.sin(a) * rr, 0.62 + 0.22 * g + rnd() * 0.1); }
        for (const cl of (rec.layout?.clusters || [])) { const rr = clamp(cl.r * rIn, bedIn + 0.8, rIn - 1.6); const x = Math.cos(cl.a) * rr, z = Math.sin(cl.a) * rr; if (!onArc(x, z, 0.8)) tree('olive', x, z, 0.62 + 0.3 * (cl.s || 0.6)); }
      }
      if (hasArbor) { const backA = gateL.some(a => Math.abs(wrap(a + Math.PI / 2)) < 0.5) ? 0 : -Math.PI / 2; const r1 = polyR(backA, rh) - 1.0; bench(Math.cos(backA) * r1 * 0.94, Math.sin(backA) * r1 * 0.94, [0, 0]); }
      const nl = Math.round((2 + 4 * g) * col.lamps);
      lamp(-1.3, polyR(Math.PI / 2, rh) - 0.6, 0.85, false); lamp(1.3, polyR(Math.PI / 2, rh) - 0.6, 0.85, false);
      for (const [lx, lz] of ringAngles(Math.max(0, nl - 2), Math.max(pr + 1.1, 1.9), Math.PI / 4)) lamp(lx, lz, 0.8);
      banners(polyR(Math.PI / 2, rh) + 1.3);
    }

    // luminous places hang an extra ring of lanterns at their edge
    if (col.mood === 'luminous') {
      const n = Math.round(6 + 6 * g);
      for (let k = 0; k < n; k++) {
        const a = (k + 0.5) / n * TAU, lx = Math.cos(a) * (R + 1.0), lz = Math.sin(a) * (R + 1.0);
        if (inCorridor(lx, lz, 0.5)) continue;
        const [x, z] = add(LANT, lx, lz, { rl: -a, c: { glow: col.glow, stone: col.stone } });
        colliders.push({ type: 'circle', x, z, r: 0.2 }); glows.push({ x, y: 1.15, z, c: col.glow, s: 1.15, k: 0.6 });
      }
    }
    // a crown for the most visited
    if (p.crown || (p.visits || 0) >= 8) {
      const [x, z] = W(0, form === 'building' ? -1.2 : 0);
      const y = top + 0.8 + 0.4 * g;
      put(TP.orb(), x, y, z, 0, 0.35 + 0.25 * g, { glow: new THREE.Color(1.0, 0.7, 0.36) });
      glows.push({ x, y, z, c: new THREE.Color(1, 0.74, 0.4), s: 1.6 + 1.2 * g, k: 0.32 });
      top = y + 0.6;
    }

    // eggs
    const eggs = Array.isArray(p.eggs) ? p.eggs : [];
    for (let i = occ.length - 1; i >= 0; i--) if (occ[i].egg) occ.splice(i, 1);   // the reservations become the eggs
    eggs.forEach((e, i) => buildEgg(p, e, i, { W, rot, free, claim, eggSpots, col, TR }));

    // light anchor: centroid of the place's lamps (real lights go to the nearest few)
    if (lampsAt.length) { let ax = 0, ay = 0, az = 0; for (const [x, y, z] of lampsAt) { ax += x; ay += y; az += z; } const [ex, ez] = W(0, R * 0.62); const n = lampsAt.length; anchors.push({ x: (ax / n + ex) / 2, y: Math.max(2.6, ay / n - 0.4), z: (az / n + ez) / 2, c: col.glow.clone(), k: col.glowK, R }); }

    // the place itself: interactable, poi, label
    const title = p.title || `A ${FORM_LABEL[form] || form}`;
    const label = p.form_label || FORM_LABEL[form] || form;
    const v = p.visits || 0;
    const sub = `${label} · ${v} ${v === 1 ? 'visit' : 'visits'}`;
    const [fx, fz] = W(0, R + 6.5), [lx, lz] = W(0, 0);
    const focus = { pos: [fx, 1.65, fz], look: [lx, lookY, lz], fov: 60 };
    const pdata = { id: p.id, persona, form: label, visits: v, conversations: p.conversations ?? '', eggs: eggs.length, summary: p.summary || '', title, mood: rec.mood, features: rec.features || [], place: p };
    const proxy = hitProxy({ kind: 'place', id: p.id, title, sub, data: pdata, focus }, { w: Math.max(2.4, landmarkR * 1.7), h: Math.max(2.5, top * 0.8), round: true, pos: [lx, Math.max(2.5, top * 0.8) / 2, lz] });
    proxy.updateMatrixWorld(true);
    root.add(proxy); interactables.push(proxy);
    pois.push({ id: p.id, title, kind: 'place', pos: [cx, cz], focus });
    const lh = ctx.labels?.add ? ctx.labels.add({ pos: [lx, top + 1.0, lz], text: title, sub, kind: 'title', far: 72, priority: Math.min(12, v) }) : null;
    if (lh) labelHandles.push({ h: lh, pos: [lx, top + 1.0, lz] });
    placeInfo.set(p.id, { proxy, label: lh, focus, R, top });
  }

  // ------------------------------------------------------------------ eggs: steles, objects, bells, paintings
  const artTextures = [];
  /** A clear standing spot in front of something at (x,z): the facing ry0 first, then turning either way and
   *  stepping a little nearer or farther.  Clear = the walker (r 0.38) fits, the ground is flat meadow (not a
   *  podium or step) and no trunk, column or hedge stands between the spot and the thing. → { ry, d } */
  function viewFrom(x, z, ry0) {
    const near = colliders.filter(c => c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.r + 5
      : c.type === 'seg' ? Math.min(Math.hypot(c.x1 - x, c.z1 - z), Math.hypot(c.x2 - x, c.z2 - z), Math.hypot((c.x1 + c.x2) / 2 - x, (c.z1 + c.z2) / 2 - z)) < 6
      : c.type === 'ring' ? Math.abs(Math.hypot(c.x - x, c.z - z) - c.r) < 5 : false);
    const segD = (px, pz, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-6, k = clamp(((px - ax) * ex + (pz - az) * ez) / L2, 0, 1); return Math.hypot(px - ax - ex * k, pz - az - ez * k); };
    const cross = (ax, az, bx, bz, c) => { const dx = bx - ax, dz = bz - az, ex = c.x2 - c.x1, ez = c.z2 - c.z1, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return false;
      const u = ((c.x1 - ax) * ez - (c.z1 - az) * ex) / den, v = ((c.x1 - ax) * dz - (c.z1 - az) * dx) / den; return u > 0 && u < 1 && v > 0 && v < 1; };
    const clearAt = (fx, fz) => {
      for (const c of near) {
        if (c.type === 'circle') { if (Math.hypot(fx - c.x, fz - c.z) < c.r + 0.45) return false; if (c.r > 0.15 && Math.hypot(c.x - x, c.z - z) > 0.7 && segD(c.x, c.z, x, z, fx, fz) < c.r * 0.8) return false; }
        else if (c.type === 'seg') { if (segD(fx, fz, c.x1, c.z1, c.x2, c.z2) < (c.t ?? 0.25) + 0.45 || cross(x, z, fx, fz, c)) return false; }
        else if (c.type === 'ring') { if (Math.abs(Math.hypot(fx - c.x, fz - c.z) - c.r) < (c.t ?? 0.6) + 0.45) return false; }
      }
      for (const g of groundFns) { if (Math.abs(fx - g.x) > g.r || Math.abs(fz - g.z) > g.r) continue; if ((g.fn(fx, fz) || 0) > 0.05) return false; }
      return true;
    };
    for (const da of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.75, -1.75]) for (const d of [2.5, 2.15, 2.9, 3.3]) {
      const ry = ry0 + da; if (clearAt(x + Math.sin(ry) * d, z + Math.cos(ry) * d)) return { ry, d };
    }
    return { ry: ry0, d: 2.5 };
  }
  function buildEgg(p, e, i, L) {
    let spot = null;
    for (const sp of L.eggSpots) if (L.free(sp[0], sp[1], 0.9, false)) { spot = sp; break; }
    if (!spot) { for (let k = 0; k < 12 && !spot; k++) { const a = Math.PI / 2 + (k % 2 ? 1 : -1) * (0.6 + 0.25 * k), rr = (p.r || 8) * 0.55; const sp = [Math.cos(a) * rr, Math.sin(a) * rr]; if (L.free(sp[0], sp[1], 0.9)) spot = sp; } }
    if (!spot) return;
    L.claim(spot[0], spot[1], 1.0);
    const kind = e.kind || 'inscription';
    const [x, z] = L.W(spot[0], spot[1]);
    // face the visitor who walks in along the main axis (local +Z), turned a little toward the centre; when that
    // viewing spot is taken (a pool, a bench, a lamp, a hedge in the way) turn to the nearest free one
    const rl0 = Math.atan2(-spot[0], 6 - spot[1]) * 0.5;
    const view = viewFrom(x, z, L.rot + rl0);
    const ry = view.ry, fdist = view.d;
    const fwd = [Math.sin(ry), Math.cos(ry)];
    let y = 1.2, interact;
    const where = p.title || 'this place';
    if (kind === 'music') {
      put(TP.bell(), x, 0, z, ry, 1, { stone: L.col.stone });
      glows.push({ x: x - fwd[0] * 0.1, y: 1.95, z: z - fwd[1] * 0.1, c: new THREE.Color(1.0, 0.78, 0.42), s: 0.95, k: 0.24, pulse: 1 });   // soft: you stand 2.5 m from it
      y = 1.8;
      const mode = e.mode || 'dorian', tempo = e.tempo || 72;
      interact = { kind: 'music', id: e.id || `${p.id}-egg-${i}`, title: e.title || `A bell in the ${mode} mode`, sub: `music · ${mode}${e.tempo ? ' · ' + tempo + ' bpm' : ''}`,
        data: { kind: 'music', mode, tempo, seed: e.seed, title: e.title || '', caption: e.text || `Struck, it answers in ${mode}. Left in ${where}.` },
        act: () => { try { ctx.audio?.chime?.({ mode, tempo, seed: e.seed || 1 }); } catch (err) { /* sound optional */ } } };
      colliders.push({ type: 'circle', x, z, r: 0.95 });
    } else if (kind === 'object') {
      put(TP.plinth(), x, 0, z, ry, 1, { stone: L.col.stone });
      const shape = buildShape(e.shape, e.seed || 1); shape.position.set(x, 1.05, z); shape.rotation.y = ry; shape.updateMatrix(); shape.updateMatrixWorld(true);
      for (const m of shape.children) { bake(m.geometry.clone().applyMatrix4(m.matrixWorld), m.material); m.geometry.dispose(); }
      glows.push({ x, y: 1.45, z, c: new THREE.Color(1.0, 0.85, 0.6), s: 1.1, k: 0.25 });
      y = 1.35;
      interact = { kind: 'object', id: e.id || `${p.id}-egg-${i}`, title: e.title || `A ${e.shape || 'keepsake'}`, sub: `left in ${where}`, data: { kind: 'object', shape: e.shape || '', caption: e.text || 'A keepsake left behind by a conversation.' } };
      colliders.push({ type: 'circle', x, z, r: 0.5 });
    } else if (kind === 'artwork') {
      put(TP.easel(), x, 0, z, ry, 1);
      const fr = K.frame({ w: 1.15, h: 0.86, frame: 0.08 });
      fr.object.position.set(x + fwd[0] * 0.26, 1.42, z + fwd[1] * 0.26); fr.object.rotation.set(-0.12, ry, 0, 'YXZ'); fr.object.updateMatrix(); fr.object.updateMatrixWorld(true);
      root.add(fr.object);
      if (e.art && typeof e.art === 'string') {
        const url = e.art.startsWith('/') ? e.art : '/' + e.art;
        const tex = new THREE.TextureLoader().load(url, t => { t.needsUpdate = true; }, undefined, () => {});
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; artTextures.push(tex);
        fr.picture.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 });
      }
      y = 1.42;
      interact = { kind: 'painting', id: e.id || `${p.id}-egg-${i}`, title: e.title || 'A painting', sub: `left in ${where}`, data: { kind: 'painting', caption: e.text || '' } };
      colliders.push({ type: 'circle', x, z, r: 0.55 });
    } else {
      put(TP.stele(), x, 0, z, ry, 1, { stone: L.col.stone });
      y = 1.1;
      interact = { kind: 'inscription', id: e.id || `${p.id}-egg-${i}`, title: e.title || 'An inscription', sub: `carved in ${where}`,
        data: { kind: 'inscription', text: e.text || 'The words are sealed. Only the one who spoke here may read them.' } };
      colliders.push({ type: 'circle', x, z, r: 0.5 });
    }
    interact.focus = { pos: [x + fwd[0] * fdist, 1.65, z + fwd[1] * fdist], look: [x, y, z], fov: 55 };
    const pr = hitProxy(interact, { w: 1.2, h: 2.4, d: 1.2, pos: [x, 1.2, z] }); pr.rotation.y = ry; pr.updateMatrixWorld(true);
    root.add(pr); interactables.push(pr);
  }
  function buildShape(shape, seed) {
    const grp = new THREE.Group(); grp.matrixAutoUpdate = false;
    const s = String(shape || '').toLowerCase();
    if (s.includes('crystal') || s.includes('gem')) {
      const g = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.13, 0.22), new THREE.Vector2(0.13, 0.36), new THREE.Vector2(0, 0.62)], 6).toNonIndexed(); g.computeVertexNormals();
      grp.add(K.mesh(prep(g), M.get('crystal', { glow: 0.6, glowColor: 0xd8c8ff })));
    } else if (s.includes('key')) {
      const ring = new THREE.TorusGeometry(0.09, 0.022, 8, 20); ring.translate(0, 0.42, 0);
      const shaft = new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8); shaft.translate(0, 0.19, 0);
      const bit = new THREE.BoxGeometry(0.08, 0.035, 0.02); bit.translate(0.04, 0.06, 0); const bit2 = bit.clone(); bit2.translate(0, 0.06, 0);
      grp.add(K.mesh(merge([prep(ring), prep(shaft), prep(bit), prep(bit2)]), MAT.gold));
      const cr = new THREE.CylinderGeometry(0.16, 0.18, 0.03, 24); grp.add(K.mesh(prep(cr), MAT.bronze));
    } else if (s.includes('compass')) {
      const ring = new THREE.TorusGeometry(0.2, 0.025, 8, 32); ring.rotateX(Math.PI / 2); ring.translate(0, 0.05, 0);
      const face = new THREE.CylinderGeometry(0.19, 0.19, 0.03, 32); face.translate(0, 0.04, 0);
      const needle = new THREE.ConeGeometry(0.03, 0.34, 4); needle.rotateZ(Math.PI / 2); needle.translate(0, 0.07, 0);
      grp.add(K.mesh(merge([prep(ring), prep(needle)]), MAT.gold), K.mesh(prep(face), MAT.pale));
    } else {
      const g = new THREE.IcosahedronGeometry(0.2, 3); g.translate(0, 0.22, 0);
      grp.add(K.mesh(prep(g), MAT.gold));
    }
    grp.children.forEach(m => { m.castShadow = false; });
    grp.userData.seed = seed;
    return grp;
  }

  // ------------------------------------------------------------------ empty state: seed plots awaiting their first place
  if (!places.length) {
    const st = TP.stele(), ol = TP.olive();
    const a0 = Math.PI / 2 + 0.24 + 0.16;
    const [sx, sz] = [Math.cos(a0) * (ringR + 5.5), Math.sin(a0) * (ringR + 5.5)];
    const ry = Math.atan2(-sx, -sz);
    put(st, sx, 0, sz, ry, 1.15);
    colliders.push({ type: 'circle', x: sx, z: sz, r: 0.6 });
    const msg = `No conversation has grown a place here yet. Speak with ${pname}, and a garden will rise beside this path.`;
    const it = { kind: 'inscription', id: 'grounds-awaiting', title: 'The grounds await', sub: 'an empty meadow', data: { kind: 'inscription', text: msg },
      focus: { pos: [sx - Math.sin(ry) * -2.6, 1.65, sz - Math.cos(ry) * -2.6], look: [sx, 1.2, sz] } };
    const pr = hitProxy(it, { w: 1.2, h: 2.4, d: 1.2, pos: [sx, 1.2, sz] }); root.add(pr); interactables.push(pr);
    pois.push({ id: it.id, title: it.title, kind: 'inscription', pos: [sx, sz], focus: it.focus });
    const lh = ctx.labels?.add?.({ pos: [sx, 2.9, sz], text: 'The grounds await', sub: 'speak, and a place will grow', kind: 'hint', far: 40 }); if (lh) labelHandles.push({ h: lh, pos: [sx, 2.9, sz] });
    // three empty seed plots: a kerbed bed with a sapling and a lantern each
    for (const sp of seedPlots) {
      const { a, x, z } = sp;
      bake(xform(kerbRing(2.4, [[0, TAU]], 0.16, 0.3), { x, z, rot: 0 }), kerbMat);
      bake(xform(disc(2.3, 0.04, 32), { x, z, rot: 0 }), MAT.soil);
      put(ol, x, 0, z, a, 0.35, { leaf: OLIVE_TINT });
      colliders.push({ type: 'circle', x, z, r: 2.5 });
      const FL = TP.flowers(), fr = mulberry32(hashStr(persona || 'x') + sp.rr + Math.round(a * 100));
      for (let k = 0; k < 14; k++) { const b = k / 14 * TAU + fr() * 0.2, rr = 1.55 + fr() * 0.45; put(FL, x + Math.cos(b) * rr, 0, z + Math.sin(b) * rr, fr() * TAU, 0.75 + fr() * 0.4, { leaf: WHITE, hue: new THREE.Color().setHSL(0.72 + fr() * 0.12, 0.45, 0.62) }); }
      const lx = x + Math.cos(a + 1.2) * 3.2, lz = z + Math.sin(a + 1.2) * 3.2;
      put(LANT, lx, 0, lz, a, 1, lanternC); glows.push({ x: lx, y: 1.15, z: lz, c: lanternGlow, s: 1.0, k: 0.5 });
      colliders.push({ type: 'circle', x: lx, z: lz, r: 0.2 });
    }
  }

  // ------------------------------------------------------------------ groves, avenue sentinels and the far woods
  const seedW = hashStr(persona || 'grounds');
  const nA = valueNoise(seedW), nB = valueNoise(seedW + 17), nC = valueNoise(seedW + 41);
  const groveField = (x, z) => nA(x * 0.016, z * 0.016) * 0.7 + nB(x * 0.05, z * 0.05) * 0.3;
  if (!opts.bare) {
    const rnd = mulberry32(seedW ^ 0x51ed), CY = TP.cypress(), OL = TP.olive();
    const leafC = { leaf: new THREE.Color(0.95, 1.0, 0.92), stone: WHITE }, oliveC = { leaf: OLIVE_TINT.clone(), stone: WHITE };
    const cell = 6.2;
    for (let x = -meadowR; x <= meadowR; x += cell) for (let z = -meadowR; z <= meadowR; z += cell) {
      const px = x + (rnd() - 0.5) * cell * 0.9, pz = z + (rnd() - 0.5) * cell * 0.9, r = Math.hypot(px, pz);
      const f = groveField(px, pz);
      const keep = rnd();
      if (r > meadowR || r < ringR + 13) continue;
      const specimen = keep < 0.025;                                    // a few lone trees in the open meadow
      if (!specimen && (f < 0.6 || keep > clamp((f - 0.6) * 6, 0, 0.95))) continue;
      if (places.some(p => Math.hypot(px - p.pos[0], pz - p.pos[1]) < p.r + 5.5)) continue;
      if (pathDist(px, pz) < 3.6) continue;
      const cyp = nC(px * 0.03, pz * 0.03) > 0.55;
      const s = 0.75 + rnd() * 0.5;
      if (cyp) put(CY, px, 0, pz, rnd() * TAU, [s * 0.85, s * (0.85 + rnd() * 0.4), s * 0.85], leafC);
      else put(OL, px, 0, pz, rnd() * TAU, [s, s * (0.85 + rnd() * 0.3), s], oliveC);
      colliders.push({ type: 'circle', x: px, z: pz, r: 0.45 });
    }
    // sentinel cypresses flank every walk where it leaves the promenade, and the forecourt links
    for (const pa of paths) {
      if (pa.kind !== 'spoke' && pa.kind !== 'fore') continue;
      if (pa.kind === 'spoke' && ((byId.get(pa.b) || {}).visits || 0) < 5) continue;
      const [a, b] = pa.kind === 'fore' ? [pa.pts[1], pa.pts[0]] : [pa.pts[0], pa.pts[1]];
      const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
      const ox = -tz / l, oz = tx / l;
      const base = pa.kind === 'fore' ? [a[0] - tx / l * 2.6, a[1] - tz / l * 2.6] : [a[0] + tx / l * 3.4, a[1] + tz / l * 3.4];
      if (pa.kind === 'fore') continue;
      for (const sd of [-1, 1]) {
        const x = base[0] + ox * sd * (pa.w / 2 + 1.7), z = base[1] + oz * sd * (pa.w / 2 + 1.7);
        if (places.some(p => Math.hypot(x - p.pos[0], z - p.pos[1]) < p.r + 1.5)) continue;
        put(CY, x, 0, z, rnd() * TAU, [0.8, 0.95 + rnd() * 0.1, 0.8], leafC); colliders.push({ type: 'circle', x, z, r: 0.45 });
      }
    }
    // the far woods: silhouettes beyond the meadow, out into the haze
    const FC = TP.farCypress(), FO = TP.farOlive();
    const nWoods = tierDetail >= 2 ? 900 : tierDetail >= 1 ? 560 : 360;
    for (let k = 0; k < nWoods; k++) {
      const a = rnd() * TAU, r = meadowR + 10 + Math.pow(rnd(), 0.8) * 520;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (groveField(x * 0.6, z * 0.6) < 0.5) continue;
      const s = 0.9 + rnd() * 0.7;
      put(rnd() < 0.45 ? FC : FO, x, 0, z, rnd() * TAU, [s, s * (0.8 + rnd() * 0.5), s], leafC);
    }
  }

  // ------------------------------------------------------------------ grass tufts along the walks and round the places (near detail only)
  if (!opts.bare) {
    const TF = TP.tuft(), rnd = mulberry32(seedW ^ 0x7f4a);
    const green = new THREE.Color(0.9, 1.1, 0.78), dryC = new THREE.Color(1.3, 1.18, 0.74);
    const tuftAt = (x, z) => {
      if (Math.hypot(x, z) < clear + 1 || pathDist(x, z) < 0.25) return;
      if (places.some(p => Math.hypot(x - p.pos[0], z - p.pos[1]) < p.r + 0.6)) return;
      const c = green.clone().lerp(dryC, clamp(nC(x * 0.05, z * 0.05) * 1.6 - 0.4, 0, 1)).multiplyScalar(0.8 + rnd() * 0.4);
      const s = 0.7 + rnd() * 0.8;
      put(TF, x, -0.04, z, rnd() * TAU, [s, s * (0.7 + rnd() * 0.6), s], { leaf: c });
    };
    for (const pa of paths) {
      const n = pa.closed ? pa.pts.length : pa.pts.length - 1;
      for (let i = 0; i < n; i++) {
        const a = pa.pts[i], b = pa.pts[(i + 1) % pa.pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue;
        const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
        for (let d = rnd() * 0.8; d < L; d += 0.45 + rnd() * 0.6) for (const sd of [-1, 1]) {
          const off = pa.w / 2 + 0.25 + Math.pow(rnd(), 1.4) * 4.0;
          tuftAt(a[0] + tx * d - tz * off * sd, a[1] + tz * d + tx * off * sd);
        }
      }
    }
    for (const p of places) {
      const n = Math.round(TAU * p.r / 0.9);
      for (let k = 0; k < n; k++) { const a = rnd() * TAU, rr = p.r + 0.7 + Math.pow(rnd(), 1.5) * 3.5; tuftAt(p.pos[0] + Math.cos(a) * rr, p.pos[1] + Math.sin(a) * rr); }
    }
  }

  // ------------------------------------------------------------------ the meadow: one broad ground with tone variation
  if (!opts.bare) {
    const rings = [clear - 1.5]; while (rings[rings.length - 1] < 1650) { const r = rings[rings.length - 1]; rings.push(r + Math.max(2.4, r * 0.04)); }
    const na = tierDetail >= 2 ? 256 : tierDetail >= 1 ? 192 : 144, pos = [], nor = [], occ = [], colr = [], idx = [];
    const cA = new THREE.Color(), lush = new THREE.Color(0.86, 1.16, 0.8), dry = new THREE.Color(1.1, 1.05, 0.7), dark = new THREE.Color(0.62, 0.74, 0.62), worn = new THREE.Color(1.2, 1.12, 0.92);
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      for (let j = 0; j < na; j++) {
        const a = j / na * TAU + (i % 2) * (0.5 / na) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
        pos.push(x, -0.03, z); nor.push(0, 1, 0);
        const t1 = nB(x * 0.02 + 3, z * 0.02 - 7), t2 = nC(x * 0.007, z * 0.007), t3 = nA(x * 0.09, z * 0.09);
        cA.copy(lush).lerp(dry, clamp((t2 - 0.5) * 2.0, 0, 1) * 0.45).multiplyScalar(0.9 + 0.14 * t1 + 0.06 * t3);
        const gf = groveField(x, z); if (gf > 0.6 && r < meadowR) cA.lerp(dark, clamp((gf - 0.6) * 5, 0, 0.8));
        const pd = r < meadowR + 10 ? pathDist(x, z) : 1e9; if (pd < 2.2) cA.lerp(worn, (1 - pd / 2.2) * 0.45);
        colr.push(cA.r, cA.g, cA.b);
        occ.push(0, 0);
      }
    }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < na; j++) {
      const a = i * na + j, b = i * na + (j + 1) % na, c = (i + 1) * na + (j + 1) % na, d = (i + 1) * na + j;
      idx.push(a, d, c, a, c, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aOcc', new THREE.Float32BufferAttribute(occ, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    g.setIndex(idx); fixWinding(g); g.computeBoundingSphere();
    const gm = M.get('grass', { color: 0x29452a, groundsMeadow: 1 }); gm.vertexColors = true;
    const ground = new THREE.Mesh(g, gm); ground.receiveShadow = shadows; ground.matrixAutoUpdate = false; ground.updateMatrix(); ground.name = 'meadow';
    root.add(ground);
  }
  if (opts.horizon !== false && !opts.bare) {
    const r1 = K.range({ radius: 1380, height: 290, seed: 5 + (seedW % 5) }), r2 = K.range({ radius: 840, height: 115, seed: 11 + (seedW % 3) });
    root.add(r1.object, r2.object);
  }
  const mist = opts.bare ? new THREE.Group() : F.mist({ inner: clear + 4, outer: meadowR + 160, y: 0.32, layers: 3, color: new THREE.Color(opts.mistColor ?? 0x8c86aa), opacity: 0.075 });
  root.add(mist);
  const mistBase = []; mist.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.uOp) mistBase.push([o.material.uniforms.uOp, o.material.uniforms.uOp.value]); });

  // ------------------------------------------------------------------ build the batches and the instanced sets
  for (const [mat, geos] of batch) {
    const g = merge(geos); if (!g) continue; g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = shadows; m.castShadow = false; m.matrixAutoUpdate = false; m.updateMatrix();
    root.add(m);
  }
  // paths and terraces sit a hair above the meadow: keep them from shimmering at distance
  for (const m of [pathMat, terraceMat, gravelMat, lawnMat, gardenLawnMat]) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
  // Large sets are split into four quadrants about the temple so whole quadrants behind the visitor are
  // frustum-culled; every set's bounding sphere follows the instances it currently holds.
  const lods = [];
  const quadOf = it => (it.x >= 0 ? 0 : 1) + (it.z >= 0 ? 0 : 2);
  for (const t of T.values()) {
    const n = t.inst.length; if (!n) continue;
    const nq = n > 400 ? 4 : 1;
    const sets = t.levels.map(entries => { const qs = []; for (let q = 0; q < nq; q++) qs.push(entries.map(e => {
      const im = new THREE.InstancedMesh(e.geo, e.mat, n);
      im.castShadow = false; im.receiveShadow = false; im.matrixAutoUpdate = false; im.name = 'g-' + t.key;
      // the colour attribute exists from the start, even on a level that holds no instance yet: setColorAt would
      // otherwise add it on the first LOD swap that fills the level, a new shader variant mid-walk (USE_INSTANCING_COLOR)
      if (e.role !== 'plain') im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
      root.add(im);
      return { im, role: e.role };
    })); return qs; });
    const L = { t, sets, nq };
    if (sets.length === 1) placeIn(L, [t.inst]); else lods.push(L);
  }
  function placeIn(L, perLevel) {
    L.sets.forEach((qs, k) => {
      const list = perLevel[k] || [];
      if (L.nq === 1) { fill(qs[0], list); return; }
      const b = [[], [], [], []]; for (const it of list) b[quadOf(it)].push(it);
      qs.forEach((set, q) => fill(set, b[q]));
    });
  }
  function fill(set, list) {
    for (const e of set) {
      for (let k = 0; k < list.length; k++) { e.im.setMatrixAt(k, list[k].m); if (e.role !== 'plain') e.im.setColorAt(k, (list[k].c && list[k].c[e.role]) || WHITE); }
      e.im.count = list.length; e.im.visible = list.length > 0; e.im.instanceMatrix.needsUpdate = true; if (e.im.instanceColor) e.im.instanceColor.needsUpdate = true;
      if (list.length) e.im.computeBoundingSphere();
    }
  }
  const lodCam = new THREE.Vector3(1e9, 0, 0);
  function refreshLod(cam) {
    for (const L of lods) {
      const d2 = L.t.dists.map(d => d * d), buckets = L.sets.map(() => []);
      for (const it of L.t.inst) {
        const dx = it.x - cam.x, dy = it.y - cam.y, dz = it.z - cam.z, q = dx * dx + dy * dy * 0.5 + dz * dz;
        let k = 0; while (k < d2.length && q >= d2[k]) k++;
        buckets[k].push(it);
      }
      placeIn(L, buckets);
    }
    lodCam.copy(cam);
  }
  refreshLod(new THREE.Vector3(0, 1.65, clear - 12));

  // ------------------------------------------------------------------ halos: one instanced, camera-facing additive layer
  let glowMesh = null;
  if (glows.length) {
    const quad = new THREE.PlaneGeometry(2, 2);
    const ig = new THREE.InstancedBufferGeometry();
    ig.index = quad.index; ig.setAttribute('position', quad.attributes.position);
    const cen = new Float32Array(glows.length * 3), cs = new Float32Array(glows.length * 4), ph = new Float32Array(glows.length * 2);
    glows.forEach((g, i) => { cen.set([g.x, g.y, g.z], i * 3); cs.set([g.c.r * g.k, g.c.g * g.k, g.c.b * g.k, g.s], i * 4); ph.set([(i * 0.618) % 1 * TAU, g.pulse ? 1 : 0], i * 2); });
    ig.setAttribute('aC', new THREE.InstancedBufferAttribute(cen, 3)); ig.setAttribute('aCol', new THREE.InstancedBufferAttribute(cs, 4)); ig.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 2));
    ig.instanceCount = glows.length;
    const gmat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uFog: { value: 0.0042 } },
      vertexShader: /* glsl */`
        attribute vec3 aC; attribute vec4 aCol; attribute vec2 aPh; uniform float uTime, uFog;
        varying vec2 vUv; varying vec3 vCol;
        void main(){
          vec4 mv = viewMatrix * vec4( aC, 1.0 );
          float d = max( -mv.z, 0.01 );
          float breathe = 1.0 + 0.06 * sin( uTime * 1.3 + aPh.x ) + aPh.y * 0.35 * ( 0.5 + 0.5 * sin( uTime * 2.2 + aPh.x ) );
          float sz = aCol.a * breathe * ( 1.0 + d * 0.006 );
          mv.xy += position.xy * sz * 0.5;
          mv.z += min( sz * 0.5, d * 0.5 );
          vUv = position.xy;
          float fade = exp( - d * uFog ) * smoothstep( 0.6, 3.0, d );
          vCol = aCol.rgb * fade * breathe;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec3 vCol;
        void main(){
          float r2 = dot( vUv, vUv ); if ( r2 > 1.0 ) discard;
          float a = exp( - r2 * 5.0 ) * ( 1.0 - r2 ) + exp( - r2 * 60.0 ) * 0.9;
          gl_FragColor = vec4( vCol * a, 1.0 );
          #include <tonemapping_fragment>
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    glowMesh = new THREE.Mesh(ig, gmat); glowMesh.frustumCulled = false; glowMesh.renderOrder = 9; glowMesh.name = 'grounds-halos';
    root.add(glowMesh);
  }

  // ------------------------------------------------------------------ practicals: the nearest few places get real light
  // every point light costs every lit fragment on screen (three.js does not cull lights per fragment)
  const nLights = Math.min(opts.lights ?? 4, tier.name === 'still' ? 0 : tier.name === 'low' ? 2 : tier.name === 'med' ? 3 : 4);
  const lights = [];
  for (let k = 0; k < nLights; k++) { const L = new THREE.PointLight(0xffc890, 0, 26, 1.5); L.position.set(0, -50, 0); root.add(L); lights.push({ L, want: 0, anchor: null }); }
  // A fixed pool: the lights are created once above and never added, removed, hidden or given shadows (any of
  // those changes the light count in every lit shader's program key and recompiles it mid-walk). Each light is
  // MOVED to one of the nearest anchors and faded with intensity. A light only moves once it has faded out, so a
  // lamp never jumps across the grounds, and a lit anchor keeps its light until another is clearly nearer
  // (hysteresis in the ranking and at the range limit), so two lamps at the same distance do not trade it back and forth.
  function assignLights(cam) {
    if (!lights.length) return;
    const lit = new Set(lights.map(l => l.anchor).filter(Boolean));
    const ranked = anchors.map(a => { const d = Math.hypot(a.x - cam.x, a.z - cam.z); return { a, d, r: lit.has(a) ? d - 6 : d }; })
      .filter(o => o.r < 75).sort((p, q) => p.r - q.r).slice(0, lights.length);
    const keep = new Set(ranked.map(o => o.a));
    for (const l of lights) if (l.anchor && !keep.has(l.anchor)) { l.anchor = null; l.want = 0; }
    for (const o of ranked) {
      if (lights.some(l => l.anchor === o.a)) { const l = lights.find(l2 => l2.anchor === o.a); l.want = 9 * o.a.k * clamp(1.4 - o.d / 60, 0, 1); continue; }
      const l = lights.find(l2 => !l2.anchor && l2.L.intensity < 0.05); if (!l) continue;   // the rest wait for a light to fade out
      l.anchor = o.a; l.L.position.set(o.a.x, o.a.y, o.a.z); l.L.color.copy(o.a.c).multiplyScalar(1 / Math.max(o.a.c.r, o.a.c.g, o.a.c.b, 1e-3)); l.L.distance = 18 + o.a.R * 1.2;
      l.want = 9 * o.a.k * clamp(1.4 - o.d / 60, 0, 1);
    }
  }

  // ------------------------------------------------------------------ dreams per place (overlay scopes that exist)
  const scopeParts = [];
  try {
    const ov = await ctx.once('overlay', () => ctx.api.x.overlay());
    const keys = Object.keys((ov && ov.scopes) || {}).filter(k => k.startsWith('place:' + persona + ':'));
    if (keys.length && !disposed) {
      const mod = await import('./builder.js');
      for (const k of keys) {
        const id = k.slice(('place:' + persona + ':').length), p = byId.get(id), inf = placeInfo.get(id);
        if (!p || !inf || !mod.buildScope) continue;
        const R = p.r || 8, a = Math.atan2(-p.pos[1], -p.pos[0]);
        const side = a + Math.PI / 2, ex = p.pos[0] + Math.cos(side) * (R + 3.2), ez = p.pos[1] + Math.sin(side) * (R + 3.2);
        const nx = Math.cos(a), nz = Math.sin(a);
        const slots = [{ kind: 'wall', pos: [ex, 1.55, ez], normal: [nx, 0, nz], w: 1.4, h: 1.0 }, { kind: 'plinth', pos: [p.pos[0] + Math.cos(side) * -(R + 3.2), 1.05, p.pos[1] + Math.sin(side) * -(R + 3.2)], normal: [0, 1, 0], w: 0.8, h: 0.8 }];
        // free ground round the place, away from every walk and every other place, behind it first
        const lots = [];
        for (const rr of [R + 7, R + 11, R + 15]) for (let k = 0; k < 16; k++) {
          const da = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (TAU / 16), b = a + Math.PI + da;
          const x = p.pos[0] + Math.cos(b) * rr, z = p.pos[1] + Math.sin(b) * rr;
          if (pathDist(x, z) < 5.5 || Math.hypot(x, z) < ringR + 8 || places.some(q => Math.hypot(x - q.pos[0], z - q.pos[1]) < q.r + 6)) continue;
          if (lots.some(l => Math.hypot(l.pos[0] - x, l.pos[1] - z) < 9)) continue;
          lots.push({ pos: [x, z], r: 4, rot: Math.atan2(p.pos[0] - x, p.pos[1] - z) });
          if (lots.length >= 4) break;
        }
        try {
          const b = await mod.buildScope(ctx, k, { slots, lots });
          if (b && b.object) { root.add(b.object); colliders.push(...(b.colliders || [])); occluders.push(...(b.occluders || [])); interactables.push(...(b.interactables || [])); pois.push(...(b.pois || [])); scopeParts.push(b); }
        } catch (e) { console.warn('grounds: dream scope failed', k, e); }
      }
    }
  } catch (e) { /* the builder is optional */ }

  // ------------------------------------------------------------------ live data: titles and visits restyle in place
  let pollTimer = null, pollAbort = false;
  const lastRev = data && data.rev;
  async function poll() {
    if (disposed || pollAbort) return;
    let d = null; try { d = await ctx.api.world(persona); } catch (e) { d = null; }
    if (disposed || !d || !Array.isArray(d.places) || d.rev === lastRev) return;
    for (const q of d.places) {
      const inf = placeInfo.get(q.id); if (!inf) continue;
      const it = inf.proxy.userData.interact;
      const v = q.visits || 0, lbl = q.form_label || FORM_LABEL[q.form] || q.form;
      const title = q.title || it.title, sub = `${lbl} · ${v} ${v === 1 ? 'visit' : 'visits'}`;
      if (title !== it.title || sub !== it.sub) {
        it.title = title; it.sub = sub; Object.assign(it.data, { title, visits: v, summary: q.summary || '', conversations: q.conversations ?? '' });
        inf.label?.set(title, sub);
        const poi = pois.find(o => o.id === q.id); if (poi) poi.title = title;
      }
    }
  }
  pollTimer = setInterval(poll, 45000);

  // ------------------------------------------------------------------ the grounds
  shadowsDirty(engine);
  const groundFn = (x, z) => { let y = 0; for (const g of groundFns) { if (Math.abs(x - g.x) > g.r || Math.abs(z - g.z) > g.r) continue; const v = g.fn(x, z); if (v > y) y = v; } return y; };
  let tick = 0, labelsHidden = false, focusMine = false;
  const myIds = new Set(interactables.map(o => o.userData.interact && o.userData.interact.id).filter(Boolean));
  const LABEL_AWAY = [0, -9999, 0];
  const camP = new THREE.Vector3();
  const grounds = {
    object: root, colliders, occluders, interactables, pois, extent, meadowR,
    bounds: { r: meadowR - 4 },
    ground: groundFn,
    places: placeInfo,
    update(t, dt, camera) {
      if (glowMesh) glowMesh.material.uniforms.uTime.value = t;
      if (camera) { const k = clamp(1.25 - camera.position.y / 40, 0.25, 1); for (const [u, v] of mistBase) u.value = v * k; }
      for (const s of scopeParts) s.update?.(t, dt, camera);
      if (!camera) return;
      camP.copy(camera.position);
      // The place titles hide while the visitor has stepped up to a place or a keepsake here: its card names it, and
      // the other places' titles would only print across the landmark being looked at. (Walls hide them by line of
      // sight now, the temple hall's included: see `occluders` and core/sight.js.)
      if (tick === 0 || labelsHidden) { let f = null; try { f = ctx.nav?.state?.focused; } catch (e) { f = null; } focusMine = !!(f && f.id && myIds.has(f.id)); }
      const hide = focusMine;
      if (hide !== labelsHidden) { labelsHidden = hide; for (const l of labelHandles) { try { l.h.move(hide ? LABEL_AWAY : l.pos); } catch (e) { /* label layer cleared */ } } }
      tick += dt;
      if (tick > 0.25) {
        tick = 0;
        if (camP.distanceTo(lodCam) > 6) refreshLod(camP);
        assignLights(camP);
      }
      const k = 1 - Math.exp(-3 * dt);
      for (const l of lights) { l.L.intensity += (l.want - l.L.intensity) * k; if (!l.anchor && l.L.intensity < 0.02) l.L.intensity = 0; }
    },
    onRoute(sub) {
      const m = /^place\/([A-Za-z0-9_-]+)/.exec(sub || '');
      if (!m) return false;
      const inf = placeInfo.get(m[1]); if (!inf) return false;
      ctx.nav?.focus?.(inf.focus, inf.proxy.userData.interact);
      return true;
    },
    dispose() {
      disposed = true; pollAbort = true;
      if (pollTimer) clearInterval(pollTimer);
      for (const { h } of labelHandles) { try { h.remove(); } catch (e) { /* label layer cleared */ } }
      for (const tx of artTextures) tx.dispose();
      for (const s of scopeParts) { try { s.dispose?.(); } catch (e) { /* builder */ } }
      for (const d of disposers) { try { d(); } catch (e) { /* */ } }
    },
  };
  return grounds;
}

function shadowsDirty(engine) { try { engine.renderer.shadowMap.needsUpdate = true; } catch (e) { /* no renderer */ } }
