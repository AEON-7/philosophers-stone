// Sheets: cloth and hair as particles, our own small XPBD solver for physics version 1 (docs/FIGURE.md, "Cloth and hair as particles").
// A sheet is an ordinary SKINNED mesh of the figure file with one extra vertex attribute, _PIN (0..1): 1 follows its
// skinned place exactly, 0 is free, between is a soft pull toward the skinned place. An optional _MASS (> 0, relative,
// 1 when absent) makes a particle heavier in the edge and bend solves (a weighted hem). The constraints come from the
// mesh's own triangles: one distance constraint per edge, one bending constraint per pair of triangles sharing an
// edge (kind "hair" also keeps each vertex's second ring of neighbours, so a ribbon keeps its width and does not
// twist or fold). The skinned pose is always there: it is the pins, the tether (how far a free vertex may stray),
// and what is drawn at a tier that does not simulate.
//
//   validateSheets(desc)                     -> errors[]  (desc = scene.extras.ct_physics, version 1)
//   inspectSheets(scene, desc)               -> { errors[], vertices, sheets: [{ name, vertices }] }  (the meshes)
//   const S = createSheets(desc, { root, nodes, frame, tier, ground, onWarn })
//     root: the figure's scene (the drawn copies are added to it); nodes: Map key -> bone; frame: her Object3D (her space);
//     ground(x, z) -> y (or null: the floor under her only). The ground is taken to be fixed (her realm's floor):
//     it is asked once per 2 cm lattice point and remembered (S.reset() forgets it).
//     grip: how much the floor holds this set's cloth (none: friction.floor);  follow: a train lies down over steps instead of standing straight out behind her (followFloor)
//   each frame, after the skeleton (chains included) is posed and its matrixWorld is current:
//     S.update(dt, floorY)                   skin on the processor, step, write the drawn copies
//   S.setTier('high'|'med'|'low'|'still')    substeps per tier from the file; 0 or "still" draws the skinned original
//   S.setWind([x, y, z])                     the realm's air velocity, m/s (each sheet takes its `wind` share)
//   S.reset()                                re-seat every sheet on its skinned pose at the next update
//   S.check()                                { finite, vertices, simulated, tetherShare, capShare, carries, reseats, steps, asleep, quiet }
//   S.budget                                  { ms, level, mean, stops, falls }: the time budget at work (see "The budget")
//   S.forgetFloor()                          the floor under her is another one now (a place with floors over floors)
//   S.footprint()                            { x, z, r } of cloth lying near the floor (for the contact shadow), or null
//   S.dispose()
//
// Each frame (docs/FIGURE.md, "Sheets 2"):
// 1. skinned positions of every particle on the processor;
// 2. her hips' motion since the last frame is split: what a body could feel (up to feelSpeed m/s and feelTurn rad/s)
//    the cloth feels; the rest (a teleport, a set-down, a spin, a jump of the floor) is carried rigidly with her, so
//    nothing is left behind and nothing swings out to its tether;
// 3. the broad phase: particles live in patches of about 32 neighbours (numbered together at load); each patch's box
//    is met against the sheet's colliders (swept over the frame), so a substep tests each particle against the few
//    colliders that can reach it, and the floor only where a patch is near it;
// 4. n substeps (n = the tier's count; a frame longer than 1/30 s adds substeps, at most 3x): hard pins on their
//    skinned path, integration (gravity, air, damping of the motion relative to hers, a speed cap), soft pins, edges
//    (two Gauss-Seidel passes, root to tip), bends, long-range attachments, then colliders and the floor;
// 5. the floor is a height field: under it by at most stepLift is a contact (lifted, with friction); deeper is a
//    step's riser, a wall: the particle goes back along its move to the riser's face (a hem drapes over a step's edge
//    and hangs against its face, it never sinks into it); a particle pushed toward the floor by a collider (a foot on
//    the hem) is pushed aside along the floor instead, never squeezed under it;
// 6. the tether, then one more collision pass for what it moved;
// 7. a sheet that has been still (and her with it) for quietAfter s steps once a frame; one still for sleepAfter s
//    sleeps: it rides on its skinned pose (keeping its offsets) until the pose moves by wakeMove or she moves; it
//    wakes with its own speed, without a pop;
// 8. normals, the drawn copy in her space; a non-finite value re-seats the sheet.
//
// The budget (createSheets' `budget`, ms a frame; none: everything is always solved in full, as the tests of the cloth
// itself need it). Hard within a frame: once the frame's time is spent, what is left of a sheet's frame is taken in one
// last substep. And over frames she falls back by herself, one level at a time, before the picture suffers:
//   0 full: the tier's substeps, more on a long frame      1 no more substeps on a long frame than on a short one
//   2 half rate: the sheets take turns, a sheet whose turn it is not coasts on its own speed
//   3 fewer particles: the hair is no longer solved (it is drawn on its bones), the cloth at half rate with half the substeps
//   4 springs: nothing is solved; every sheet is drawn on its bones, moved by the file's chains (physics.js) where it has them
// Back up a level after `hold` seconds well inside the budget; each time that fails she waits twice as long.
import * as THREE from '../../vendor/three/three.module.js';
import { keyOf } from './rig.js';

const G = 9.81;
export const SHEET_LIMITS = { sheets: 32, vertices: 12000, substeps: 16, radius: 0.1, tether: 2 };
/** The fixed numbers behind a sheet's 0..1 values (docs/FIGURE.md, "Cloth and hair as particles", "Tuning"). */
export const SHEET_TUNING = {
  stretch: (s) => Math.pow(10, -4 - 4 * s),        // edge compliance (m/N per unit mass): 1 -> 1e-8 (rigid), 0.5 -> 1e-6, 0 -> 1e-4
  bend: (b) => Math.pow(10, -1 - 4 * b),           // bending compliance: 0 -> 0.1 (limp), 0.5 -> 1e-3, 1 -> 1e-5 (stiff)
  pin: (p) => Math.pow(10, -1 - 4 * p),            // soft pin compliance for 0 < _PIN < 1 (a spring toward the skinned place)
  damping: (d) => 10 * d,                          // 1/s: decay of the motion relative to her own (0.2 -> halves in 0.35 s)
  drag: (d) => 6 * d,                              // 1/s: air on the surface normal; along the surface a share of it
  dragAlong: { cloth: 0.12, hair: 0.35 },
  friction: { cloth: 0.3, hair: 0, floor: 0.6 },   // Coulomb, against colliders / the floor (hair slides)
  maxSpeed: 7,                                      // m/s relative to her skinned motion
  jump: 0.5, jumpTurn: 1.22,                        // m / rad of her hips in one frame: carried whole, not felt
  feelSpeed: 3, feelTurn: 4.5, feelOver: 0.4,       // m/s, rad/s of her hips' motion the cloth feels; faster, it feels feelOver of those; the rest is carried rigidly
  maxFrame: 0.1,                                    // s: a longer frame is simulated as this
  stepSpan: 1,                                      // a substep may span up to this many of its nominal 1/(60 n) s. 2 made a 1/30 s frame
                                                    // cost no more, but on her file legs came through the skirt in 56-63% of 30 fps frames
  hardPin: 0.999,                                   // _PIN at or above: follows exactly
  low: 'solve2',                                    // the low tier's cloth: 'solve2' (at least two substeps), 'solve' (the file's count), 'skin' (its skinned pose pushed out of her and the floor)
  stepLift: 0.03,                                   // m: under the floor by at most this is a contact; deeper is a riser (a wall)
  floorLift: Infinity,                              // m a substep a particle under the floor is lifted by (all of it)
  riserClimb: 3,                                    // a particle dragged into a riser's face goes up it this much for each metre the face stops
  // (`follow`, below) m: the floor is averaged over a cross this wide either way; 1/s: how fast it takes hold as she comes to a step; full up to the first height over the floor, none from
  // the second; no floor further than this from hers; m behind her where it begins, and over how much; the cloth this many times limper there; riserClimb with it; m wider
  followSpan: 0.04, followRate: 8, followHeight: [0.12, 0.7], followDeep: 0.4, followBack: [0, 0.12], followSoft: 6, followClimb: 1, followWide: 0.022,
  // there the train is held to its place by this much less give (its spring's compliance times 1 + it); up a flight, from the first distance behind her on and over the second, the end hangs down the
  // steps' faces and is held closer still: it goes up each step with her and does not trail over the one below
  followPin: -0.4, followHang: [0.2, 0.15], followHold: -0.96,
  floorBand: 0.6,                                   // m over her floor: no floor test above it
  floorCell: 0.02,                                  // m: the floor's lattice; a cell that is not flat (or a plane) asks the ground itself
  bendEvery: 1,                                     // bending is solved every n-th substep (compliance scaled to match)
  edgePasses: 2,                                    // Gauss-Seidel passes over the edges in a substep (1 is unstable)
  recollide: true,                                  // after the tether moved a vertex, push it out of her again
  tetherAt: 0.98,                                   // a vertex beyond this share of its tether counts as "at the tether"
  patch: 32,                                        // particles per patch (broad phase)
  quietSpeed: 0.08, quietRms: 0.02, quietSkin: 0.25, quietAfter: 0.6,   // m/s relative to her (largest, rms), m/s of her skin, s: then one substep a frame
  budgetWindow: 12, budgetSpike: 3, budgetEase: 0.5, budgetHold: 6, budgetTries: 5, springFade: 0.4,   // frames a judgement is made over; times the budget that fall at once; the share
                                                    // of it she must stay under to climb; s before the first climb; climbs that may fail before she stays; s a sheet eases onto its bones
  sleepAfter: 2, wakeMove: 0.01, wakeWind: 0.15,    // s quiet before it sleeps; m the skinned pose may move, m/s the wind may change, before it wakes
};
const TIERS = ['high', 'med', 'low'];
const NUM01 = ['stretch', 'bend', 'damping', 'gravity', 'drag', 'wind'];

/** Check the sheets of a physics description (version 1). Every field is required; returns errors[]. */
export function validateSheets(desc) {
  const errors = [];
  if (!desc || desc.sheets === undefined) return errors;
  const sheets = desc.sheets;
  if (!Array.isArray(sheets)) return ['sheets must be a list'];
  if (sheets.length > SHEET_LIMITS.sheets) errors.push('too many sheets');
  const groups = new Set((Array.isArray(desc.colliders) ? desc.colliders : []).map(c => c && String(c.group || '')));
  const names = new Set(), meshes = new Set();
  sheets.forEach((s, i) => {
    const at = `sheet ${i}`;
    if (!s || typeof s !== 'object') { errors.push(at + ': not an object'); return; }
    if (typeof s.name !== 'string' || !s.name || s.name.length > 64) errors.push(at + ': name');
    else if (names.has(s.name)) errors.push(at + ': name used twice'); else names.add(s.name);
    if (typeof s.mesh !== 'string' || !s.mesh) errors.push(at + ': mesh');
    else if (meshes.has(s.mesh)) errors.push(at + ': mesh used by two sheets'); else meshes.add(s.mesh);
    if (s.kind !== 'cloth' && s.kind !== 'hair') errors.push(at + ': kind');
    for (const k of NUM01) if (!(typeof s[k] === 'number' && s[k] >= 0 && s[k] <= 1)) errors.push(at + ': ' + k);
    if (!(typeof s.radius === 'number' && s.radius >= 0 && s.radius <= SHEET_LIMITS.radius)) errors.push(at + ': radius');
    if (!(typeof s.tether === 'number' && s.tether > 0 && s.tether <= SHEET_LIMITS.tether)) errors.push(at + ': tether');
    if (!Array.isArray(s.colliders) || s.colliders.some(g => typeof g !== 'string')) errors.push(at + ': colliders');
    else for (const g of s.colliders) if (!groups.has(g)) errors.push(at + ': no collider group ' + g.slice(0, 32));
    const st = s.substeps;
    if (!st || typeof st !== 'object') errors.push(at + ': substeps');
    else for (const t of TIERS) if (!(Number.isInteger(st[t]) && st[t] >= 0 && st[t] <= SHEET_LIMITS.substeps)) errors.push(at + ': substeps.' + t);
  });
  return errors;
}

/** The skinned mesh a sheet names (its glTF node name), or an error string. */
function findSheetMesh(scene, name) {
  let node = null;
  scene.traverse(o => { if (!node && o.userData && o.userData.name === name) node = o; });
  if (!node) { const k = keyOf(name); scene.traverse(o => { if (!node && o.name === k) node = o; }); }
  if (!node) return 'no mesh ' + name.slice(0, 40);
  const found = [];
  node.traverse(o => { if (o.isMesh) found.push(o); });
  if (found.length !== 1) return 'mesh ' + name.slice(0, 40) + ' must be one primitive';
  const m = found[0];
  if (!m.isSkinnedMesh) return 'mesh ' + name.slice(0, 40) + ' is not skinned';
  const g = m.geometry;
  if (!g.attributes.position || !g.attributes.skinIndex || !g.attributes.skinWeight) return 'mesh ' + name.slice(0, 40) + ': no skin';
  if (!(g.attributes._pin || g.attributes._PIN)) return 'mesh ' + name.slice(0, 40) + ': no _PIN';
  const ms = g.attributes._mass || g.attributes._MASS;
  if (ms) for (let i = 0; i < ms.count; i++) { const q = ms.getX(i); if (!(q > 0 && q <= 100)) return 'mesh ' + name.slice(0, 40) + ': _MASS outside (0, 100]'; }
  if (g.morphAttributes && g.morphAttributes.position && g.morphAttributes.position.length) return 'mesh ' + name.slice(0, 40) + ': a sheet carries no shapes';
  if (g.index ? g.index.count % 3 : g.attributes.position.count % 3) return 'mesh ' + name.slice(0, 40) + ': not triangles';
  return m;
}

/** Check the meshes the sheets name, and the vertex budget. -> { errors[], vertices, sheets } */
export function inspectSheets(scene, desc) {
  const errors = [], out = [];
  let total = 0;
  for (const s of (desc && desc.sheets) || []) {
    const m = findSheetMesh(scene, s.mesh);
    if (typeof m === 'string') { errors.push('sheet ' + s.name + ': ' + m); continue; }
    const n = m.geometry.attributes.position.count;
    const pin = m.geometry.attributes._pin || m.geometry.attributes._PIN;
    let bad = 0; for (let i = 0; i < pin.count; i++) { const p = pin.getX(i); if (!(p >= 0 && p <= 1)) bad++; }
    if (bad) errors.push('sheet ' + s.name + ': _PIN outside 0..1 on ' + bad + ' vertices');
    total += n; out.push({ name: s.name, vertices: n });
  }
  if (total > SHEET_LIMITS.vertices) errors.push('sheets: ' + total + ' simulated vertices (at most ' + SHEET_LIMITS.vertices + ')');
  return { errors, vertices: total, sheets: out };
}

// ------------------------------------------------------------------ building a sheet
/** A binary heap of (key, value) pairs in typed arrays, smallest key first. */
function heapPush(h, key, val) {
  let i = h.n++; h.k[i] = key; h.v[i] = val;
  while (i > 0) { const p = (i - 1) >> 1; if (h.k[p] <= key) break; h.k[i] = h.k[p]; h.v[i] = h.v[p]; i = p; }
  h.k[i] = key; h.v[i] = val;
}
function heapPop(h) {
  const top = h.v[0]; h.key = h.k[0]; h.n--;
  if (h.n > 0) {
    const key = h.k[h.n], val = h.v[h.n]; let i = 0;
    for (;;) { const l = 2 * i + 1, r = l + 1; let m = i, mk = key; if (l < h.n && h.k[l] < mk) { m = l; mk = h.k[l]; } if (r < h.n && h.k[r] < mk) m = r; if (m === i) break; h.k[i] = h.k[m]; h.v[i] = h.v[m]; i = m; }
    h.k[i] = key; h.v[i] = val;
  }
  return top;
}

/** Neighbour lists in CSR form (offsets, flat list) from an edge list. */
function csr(nP, ea, eb) {
  const deg = new Int32Array(nP + 1);
  for (let e = 0; e < ea.length; e++) { deg[ea[e] + 1]++; deg[eb[e] + 1]++; }
  for (let p = 0; p < nP; p++) deg[p + 1] += deg[p];
  const fill = deg.slice(0, nP), list = new Int32Array(deg[nP]);
  for (let e = 0; e < ea.length; e++) { list[fill[ea[e]]++] = eb[e]; list[fill[eb[e]]++] = ea[e]; }
  for (let p = 0; p < nP; p++) list.subarray(deg[p], deg[p + 1]).sort();
  return { off: deg, list };
}

function buildSheet(spec, mesh, colliders) {
  const T = SHEET_TUNING, g = mesh.geometry, P = g.attributes.position, nV = P.count;
  const pinA = g.attributes._pin || g.attributes._PIN, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const massA = g.attributes._mass || g.attributes._MASS || null;
  const index = g.index ? g.index.array : Uint32Array.from({ length: nV }, (_, i) => i);
  // weld: one particle per distinct bind position (UV and normal seams of an export split vertices)
  const bind = mesh.bindMatrix, v = new THREE.Vector3();
  const map = new Map(), w2p = new Int32Array(nV), first0 = [], pos0 = [];
  for (let i = 0; i < nV; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(bind);
    const key = Math.round(v.x * 1e5) + ',' + Math.round(v.y * 1e5) + ',' + Math.round(v.z * 1e5);
    let p = map.get(key);
    if (p === undefined) { p = first0.length; map.set(key, p); first0.push(i); pos0.push(v.x, v.y, v.z); }
    w2p[i] = p;
  }
  const nP = first0.length;
  // triangles in welded numbers (degenerate ones after welding are dropped), and the edges
  const tris0 = [], rtris = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = w2p[index[t]], b = w2p[index[t + 1]], c = w2p[index[t + 2]];
    if (a === b || b === c || a === c) continue;
    tris0.push(a, b, c); rtris.push(index[t], index[t + 1], index[t + 2]);
  }
  const ekey = (a, b) => (a < b ? a * nP + b : b * nP + a);
  const edgeOf0 = new Map(), ea0 = [], eb0 = [];
  for (let t = 0; t < tris0.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = tris0[t + k], b = tris0[t + (k + 1) % 3], key = ekey(a, b);
    if (!edgeOf0.has(key)) { edgeOf0.set(key, ea0.length); ea0.push(Math.min(a, b)); eb0.push(Math.max(a, b)); }
  }
  // patches: about T.patch neighbours each, grown breadth first over the mesh from the lowest unassigned particle; the
  // particles are numbered patch by patch (a patch is a contiguous run: the broad phase and the caches like it)
  const nb0 = csr(nP, ea0, eb0), perm = new Int32Array(nP).fill(-1), patchStart = [0];
  { let next = 0, seed = 0; const queue = new Int32Array(nP);
    while (next < nP) {
      while (perm[seed] >= 0) seed++;
      let qh = 0, qt = 0, size = 0; queue[qt++] = seed; perm[seed] = next++; size++;
      while (qh < qt && size < T.patch) {
        const p = queue[qh++];
        for (let k = nb0.off[p]; k < nb0.off[p + 1] && size < T.patch; k++) { const q = nb0.list[k]; if (perm[q] < 0) { perm[q] = next++; size++; queue[qt++] = q; } }
      }
      patchStart.push(next);
    } }
  const nPatch = patchStart.length - 1;
  const r2p = new Int32Array(nV); for (let i = 0; i < nV; i++) r2p[i] = perm[w2p[i]];
  const first = new Int32Array(nP), base = new Float64Array(nP * 3);
  for (let p = 0; p < nP; p++) { const q = perm[p]; first[q] = first0[p]; base[q * 3] = pos0[p * 3]; base[q * 3 + 1] = pos0[p * 3 + 1]; base[q * 3 + 2] = pos0[p * 3 + 2]; }
  const tri = new Int32Array(tris0.length); for (let t = 0; t < tris0.length; t++) tri[t] = perm[tris0[t]];
  const rtri = Uint32Array.from(rtris);
  const ea = new Int32Array(ea0.length), eb = new Int32Array(ea0.length);
  for (let e = 0; e < ea0.length; e++) { const a = perm[ea0[e]], b = perm[eb0[e]]; ea[e] = Math.min(a, b); eb[e] = Math.max(a, b); }
  const edgeOf = new Map(); for (let e = 0; e < ea.length; e++) edgeOf.set(ekey(ea[e], eb[e]), e);
  const nb = csr(nP, ea, eb);
  // pins, masses
  const pin = new Float32Array(nP);
  for (let i = 0; i < nV; i++) { const p = r2p[i], q = Math.min(1, Math.max(0, pinA.getX(i) || 0)); if (q > pin[p]) pin[p] = q; }
  const mass = new Float32Array(nP).fill(1);
  if (massA) { mass.fill(0); for (let i = 0; i < nV; i++) { const p = r2p[i], q = massA.getX(i); if (q > mass[p]) mass[p] = q; } }
  // skin: up to four bones a particle, renumbered to the bones this sheet uses
  const skel = mesh.skeleton, used = new Map(), bones = [], inv = [];
  const sIdx = new Uint16Array(nP * 4), sW = new Float32Array(nP * 4);
  for (let p = 0; p < nP; p++) {
    const i = first[p];
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const w = SW.getComponent(i, k); if (!(w > 0)) continue;
      const b = SI.getComponent(i, k);
      let u = used.get(b);
      if (u === undefined) { u = bones.length; used.set(b, u); bones.push(skel.bones[b]); inv.push(skel.boneInverses[b]); }
      sIdx[p * 4 + k] = u; sW[p * 4 + k] = w; sum += w;
    }
    if (sum > 0 && Math.abs(sum - 1) > 1e-6) for (let k = 0; k < 4; k++) sW[p * 4 + k] /= sum;
  }
  const hard = (p) => pin[p] >= T.hardPin;
  const w = new Float32Array(nP); for (let p = 0; p < nP; p++) w[p] = hard(p) ? 0 : 1 / mass[p];
  let unitMass = true; for (let p = 0; p < nP; p++) if (mass[p] !== 1) { unitMass = false; break; }
  const dist = (a, b) => { const x = base[a * 3] - base[b * 3], y = base[a * 3 + 1] - base[b * 3 + 1], z = base[a * 3 + 2] - base[b * 3 + 2]; return Math.sqrt(x * x + y * y + z * z); };
  // the distance along the cloth from the nearest hard pin (multi-source Dijkstra): it orders the constraints root to
  // tip (Gauss-Seidel then carries a pull down a hanging sheet in one pass) and gives each free particle its
  // long-range attachment
  const geo = new Float64Array(nP).fill(Infinity), anchor = new Int32Array(nP).fill(-1);
  const heap = { n: 0, k: new Float64Array(nb.list.length + nP + 1), v: new Int32Array(nb.list.length + nP + 1), key: 0 };
  for (let p = 0; p < nP; p++) if (hard(p)) { geo[p] = 0; anchor[p] = p; heapPush(heap, 0, p); }
  while (heap.n) {
    const p = heapPop(heap), d = heap.key;
    if (d > geo[p]) continue;
    for (let k = nb.off[p]; k < nb.off[p + 1]; k++) { const q = nb.list[k], nd = d + dist(p, q); if (nd < geo[q] - 1e-12) { geo[q] = nd; anchor[q] = anchor[p]; heapPush(heap, nd, q); } }
  }
  const depth = (p) => (Number.isFinite(geo[p]) ? geo[p] : 1e3);
  // distance constraints, one per edge (not between two hard pins), root to tip
  const edges = []; for (let e = 0; e < ea.length; e++) if (w[ea[e]] + w[eb[e]] > 0) edges.push([ea[e], eb[e]]);
  edges.sort((e, f) => Math.min(depth(e[0]), depth(e[1])) - Math.min(depth(f[0]), depth(f[1])));
  // bending: the two far corners of every pair of triangles sharing an edge; hair also its second ring
  const opp = new Int32Array(ea.length * 2).fill(-1);
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const e = edgeOf.get(ekey(tri[t + k], tri[t + (k + 1) % 3])), c = tri[t + (k + 2) % 3];
    if (opp[e * 2] < 0) opp[e * 2] = c; else if (opp[e * 2 + 1] < 0) opp[e * 2 + 1] = c;
  }
  const bendSet = new Set(), bends = [];
  const addBend = (a, b) => { if (a === b || w[a] + w[b] === 0) return; const key = ekey(a, b); if (edgeOf.has(key) || bendSet.has(key)) return; bendSet.add(key); bends.push([Math.min(a, b), Math.max(a, b)]); };
  for (let e = 0; e < ea.length; e++) if (opp[e * 2 + 1] >= 0) addBend(opp[e * 2], opp[e * 2 + 1]);
  if (spec.kind === 'hair') for (let p = 0; p < nP; p++) for (let k = nb.off[p]; k < nb.off[p + 1]; k++) { const q = nb.list[k]; for (let m = nb.off[q]; m < nb.off[q + 1]; m++) { const r = nb.list[m]; if (r > p) addBend(p, r); } }
  bends.sort((e, f) => Math.min(depth(e[0]), depth(e[1])) - Math.min(depth(f[0]), depth(f[1])));
  // packed: constraints touching a hard pin first (they sit at the root anyway), then those between two free particles
  // (with _MASS every constraint takes the weighted path, in the same order)
  const pack = (all) => {
    const pinned = all.filter(([a, b]) => w[a] === 0 || w[b] === 0), list = [...pinned, ...all.filter(([a, b]) => w[a] > 0 && w[b] > 0)];
    const A = new Int32Array(list.length), B = new Int32Array(list.length), L = new Float64Array(list.length), W = new Float32Array(list.length * 2);
    list.forEach(([a, b], i) => { A[i] = a * 3; B[i] = b * 3; L[i] = dist(a, b); W[i * 2] = w[a]; W[i * 2 + 1] = w[b]; });
    return { A, B, L, W, n: list.length, np: unitMass ? pinned.length : list.length };
  };
  // long-range attachments, free particles only, root to tip
  const lraList = [];
  for (let p = 0; p < nP; p++) if (w[p] > 0 && anchor[p] >= 0 && Number.isFinite(geo[p])) lraList.push(p);
  lraList.sort((a, b) => geo[a] - geo[b]);
  const lra = { P: Int32Array.from(lraList), A: Int32Array.from(lraList.map(p => anchor[p])), L: Float64Array.from(lraList.map(p => geo[p])), n: lraList.length };
  // soft pins
  const softList = []; for (let p = 0; p < nP; p++) if (pin[p] > 0 && pin[p] < T.hardPin) softList.push(p);
  const soft = { P: Int32Array.from(softList), A: Float64Array.from(softList.map(p => T.pin(pin[p]))), n: softList.length };
  const free = [], pinned = []; for (let p = 0; p < nP; p++) (w[p] > 0 ? free : pinned).push(p);
  const cols = []; colliders.forEach((c, i) => { if (spec.colliders.includes(c.group)) cols.push(i); });
  return {
    name: spec.name, kind: spec.kind, spec, mesh, nV, nP, r2p, first, base, pin, w, sIdx, sW, bones, inv, tri, rtri,
    edges: pack(edges), bends: pack(bends), lra, soft, free: Int32Array.from(free), nFree: free.length, pinned: Int32Array.from(pinned),
    cols, radius: +spec.radius, tether: +spec.tether, substeps: { ...spec.substeps },
    aStretch: T.stretch(spec.stretch), aBend: T.bend(spec.bend), dampRate: T.damping(spec.damping), airN: T.drag(spec.drag),
    airT: T.drag(spec.drag) * T.dragAlong[spec.kind], gravity: spec.gravity, windShare: spec.wind, mu: T.friction[spec.kind],
    x: new Float64Array(nP * 3), p: new Float64Array(nP * 3), v: new Float64Array(nP * 3), sk: new Float64Array(nP * 3),
    sk0: new Float64Array(nP * 3), vs: new Float64Array(nP * 3), nw: new Float64Array(nP * 3), fl: new Float64Array(nP),
    bm: new Float64Array(bones.length * 12), loc: new Float32Array(nP * 3), nl: new Float32Array(nP * 3),
    // broad phase: patch runs, their boxes, the colliders each may meet this frame, and whether the floor is near
    nPatch, pS: Int32Array.from(patchStart), pBox: new Float64Array(nPatch * 6), pCol: new Int32Array(nPatch * Math.max(1, cols.length)), pColN: new Int32Array(nPatch), pFloor: new Uint8Array(nPatch), mask: new Uint32Array(nP),
    // asleep: the offsets from the skinned pose it rides on, and the pose it fell asleep in
    off: null, skSleep: null, quietFor: 0, quiet: false, asleep: false, wakes: 0,
    fresh: true, steps: 0, tetherHits: 0, capHits: 0, reseats: 0, contacts: 0, tetherShare: 0, capShare: 0,
    ms: { skin: 0, prep: 0, solve: 0, tether: 0, normals: 0, write: 0, frames: 0 },
  };
}

/** The drawn copy: the sheet's own geometry with positions, normals (and tangents) written each frame. */
function makeDrawn(S, root) {
  const src = S.mesh.geometry, g = new THREE.BufferGeometry();
  if (src.index) g.setIndex(src.index);
  const skip = new Set(['position', 'normal', 'tangent', 'skinIndex', 'skinWeight', '_pin', '_PIN', '_mass', '_MASS']);
  for (const k in src.attributes) if (!skip.has(k)) g.setAttribute(k, src.attributes[k]);
  const pos = new THREE.BufferAttribute(new Float32Array(S.nV * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const nrm = new THREE.BufferAttribute(new Float32Array(S.nV * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos); g.setAttribute('normal', nrm);
  if (src.attributes.tangent && src.attributes.uv) {
    const t = new THREE.BufferAttribute(new Float32Array(S.nV * 4), 4).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < S.nV; i++) t.array[i * 4 + 3] = src.attributes.tangent.getW(i) < 0 ? -1 : 1;
    g.setAttribute('tangent', t);
    S.tan = new Float32Array(S.nV * 3);
  }
  for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2);
  const mat = Array.isArray(S.mesh.material) ? S.mesh.material.map(m => m.clone()) : S.mesh.material.clone();
  const d = new THREE.Mesh(g, mat);
  d.name = (S.mesh.name || S.name) + '_sheet'; d.userData.sheet = S.name;
  d.castShadow = false; d.receiveShadow = S.mesh.receiveShadow; d.renderOrder = S.mesh.renderOrder;
  d.visible = false; d.raycast = () => {};
  root.add(d);
  S.draw = d; S.gPos = pos; S.gNrm = nrm; S.gTan = g.attributes.tangent || null; S.uv = src.attributes.uv || null;
}

/** The floor as a height field, remembered on a lattice (the realm's floor does not move): where the four corners of a
 *  cell are level, or lie on one plane, the lattice answers; elsewhere (a step's edge crosses the cell) the ground
 *  itself is asked. */
function makeFloor(ground) {
  const N = 256, M = N - 1, tagI = new Int32Array(N * N).fill(-0x7fffffff), tagJ = new Int32Array(N * N), H = new Float64Array(N * N);
  let g = SHEET_TUNING.floorCell, calls = 0;
  function node(i, j) {
    const s = (i & M) * N + (j & M);
    if (tagI[s] !== i || tagJ[s] !== j) { tagI[s] = i; tagJ[s] = j; const y = ground(i * g, j * g); calls++; H[s] = Number.isFinite(y) ? y : NaN; }
    return H[s];
  }
  const at = (x, z, fallback) => {
    const fx = x / g, fz = z / g, i = Math.floor(fx), j = Math.floor(fz);
    const a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1);
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    if (hi - lo < 0.0005) return a;
    if (hi - lo < 0.05 && Math.abs(a + d - b - c) < 0.001) { const u = fx - i, t = fz - j; return a + (b - a) * u + (c - a) * t + (a + d - b - c) * u * t; }
    const y = ground(x, z); calls++;
    return Number.isFinite(y) ? y : fallback;
  };
  at.forget = () => { tagI.fill(-0x7fffffff); g = SHEET_TUNING.floorCell; };
  at.calls = () => calls;
  return at;
}

function readColliders(desc, node, warn = () => {}) {
  const out = [];
  for (const c of desc.colliders || []) {
    const b = node(c.bone);
    if (!b) { warn('collider ' + (c.name || c.bone) + ': no bone ' + c.bone); continue; }
    out.push({ group: String(c.group || ''), bone: b, cap: c.shape === 'capsule', o: new THREE.Vector3().fromArray(c.offset || [0, 0, 0]),
      t: c.shape === 'capsule' ? new THREE.Vector3().fromArray(c.tail) : null, r: +c.radius });
  }
  return out;
}

/** The sheets' long part (particles, constraints, their order: it needs the file alone) made ahead for a parsed file,
 *  one sheet after each `wait()`, until `stop()` says so: host.js does it while the temple is being built, so that
 *  createSheets, on the temple's own path to its opening, only takes them. A bad file is left to createSheets to refuse. */
const prebuilt = new WeakMap();             // sheet mesh -> its built sheet, until createSheets takes it
export async function prebuildSheets(root, { wait = () => new Promise(r => setTimeout(r, 0)), stop = () => false } = {}) {
  const desc = root.userData && root.userData.ct_physics;
  if (!desc || desc.version !== 1 || !Array.isArray(desc.sheets) || validateSheets(desc).length) return 0;
  const bones = new Map(); root.traverse(o => { if (o.isBone) bones.set(keyOf(o.name), o); });
  const colliders = readColliders(desc, (n) => bones.get(keyOf(n)) || null);
  let n = 0;
  for (const spec of desc.sheets) {
    const m = findSheetMesh(root, spec.mesh); if (typeof m === 'string') return n;
    await wait(); if (stop()) return n;
    const tb = performance.now();
    prebuilt.set(m, buildSheet(spec, m, colliders)); n++;
    try { performance.measure('fig:sheet ' + spec.name, { start: tb }); } catch (e) { /* no user timing */ }
  }
  return n;
}

export function createSheets(desc, { root, nodes, frame, tier = 'high', ground = null, onWarn = null, defer = false, budget = 0, clock = null, grip = null, follow = false, between = true } = {}) {
  const errs = validateSheets(desc);
  if (errs.length) throw new Error('sheets: ' + errs.slice(0, 3).join('; '));
  const T = SHEET_TUNING, floorGrip = grip ?? T.friction.floor;        // (`grip`: how much the floor holds the cloth, for this set alone)
  const warn = (m) => { if (onWarn) onWarn(m); };
  const now = clock || (() => performance.now());
  const node = (n) => nodes.get(keyOf(n)) || null;
  // colliders, as physics.js reads them (offsets and tails in the bone's own space)
  const colliders = readColliders(desc, node, warn);
  const nC = colliders.length;
  const C0 = new Float64Array(nC * 6), C1 = new Float64Array(nC * 6);       // a, b at the last frame and now
  const CF = new Float64Array(nC * 6);
  const CR = Float64Array.from(colliders.map(c => c.r));
  const sheets = [];
  // the meshes are checked now (a bad file refuses here); the sheets are built now, or with `defer` one a task after
  // this call (S.ready resolves when all are in; until a sheet is built its skinned mesh is drawn; `defer` may be the
  // caller's own wait before each sheet, a function returning a promise): the build is
  // 35-90 ms of processor on her figure, which in one task is a visible stall while she arrives
  const meshes = (desc.sheets || []).map(spec => { const m = findSheetMesh(root, spec.mesh); if (typeof m === 'string') throw new Error('sheet ' + spec.name + ': ' + m); return [spec, m]; });
  let disposed = false;
  const buildOne = ([spec, m]) => { const S = prebuilt.get(m) || buildSheet(spec, m, colliders); prebuilt.delete(m); makeDrawn(S, root); S.beat = 0; S.owed = 0; S.springT = 0; S.sprung = false; sheets.push(S); };
  // (what prebuildSheets has made already costs next to nothing: taken at once, the order of the file kept)
  while (meshes.length && (!defer || prebuilt.has(meshes[0][1]))) buildOne(meshes.shift());
  // (`follow`: the cloth finds every step a little wider than it is: its points lie outside the stone, but a triangle between one on the tread and one before the riser cuts the edge off, and the stone looked through)
  const passes = between ? 3 : 2;                    // (`between`: a point two colliders push into each other is laid in the middle; without it the last one has its way, as in v0.6.0)
  const W = T.followWide, wide = follow && ground ? (x, z) => { let y = ground(x, z); if (!Number.isFinite(y)) return y; for (let k = 0; k < 8; k++) { const q = ground(x + W * Math.cos(k * Math.PI / 4), z + W * Math.sin(k * Math.PI / 4)); if (q > y && q - y < 0.5) y = q; } return y; } : ground;
  const floorAt = ground ? makeFloor(wide) : null;
  // her hips: what the cloth's felt motion is measured on (her frame jumps when her floor does; her hips do not)
  const hips = node('root') || frame;
  const wind = new THREE.Vector3();
  let curTier = tier, steps = 0, carries = 0, partCarries = 0, framesSeen = 0, colFresh = true;
  const last = { m: new THREE.Matrix4(), has: false }, _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _id = new THREE.Quaternion();
  const CM = new Float64Array(12);           // this frame's carry: x -> R x + t (row-major 3x4); CM_has
  let carried = false, carryWhole = false;
  // the collider loop's per-substep table: a, axis, 1/|axis|^2, r, box, the motion of each end over the substep
  const CD = new Float64Array(Math.max(1, nC) * 20), CMOVE = new Float64Array(32), PC = new Float64Array(32 * 8);

  const subOf = (S) => (curTier === 'still' || S.sprung ? 0 : S.substeps[curTier] || 0);
  // the budget (see the head of this file)
  const B = { ms: budget > 0 ? budget : 0, level: 0, mean: 0, n: 0, sum: 0, spikes: 0, stops: 0, falls: 0, climbs: 0, since: 0, hold: T.budgetHold, tries: 0, climbedAt: -1, t: 0 };
  function show() { for (const S of sheets) { const on = subOf(S) > 0; S.mesh.visible = !on; S.draw.visible = on; if (!on) S.fresh = true; } }
  show();
  const ready = !defer ? Promise.resolve() : (async () => {
    for (const sm of meshes) { await (typeof defer === 'function' ? defer() : new Promise(r => setTimeout(r, 0))); if (disposed) return; const tb = performance.now(); buildOne(sm); show(); try { performance.measure('fig:sheet ' + sm[0].name, { start: tb }); } catch (e) { /* no user timing */ } }
  })();

  function placeColliders() {
    for (let i = 0; i < nC; i++) {
      const c = colliders[i], e = c.bone.matrixWorld.elements, o = c.o, k = i * 6;
      for (let j = 0; j < 6; j++) C0[k + j] = C1[k + j];
      C1[k] = e[0] * o.x + e[4] * o.y + e[8] * o.z + e[12]; C1[k + 1] = e[1] * o.x + e[5] * o.y + e[9] * o.z + e[13]; C1[k + 2] = e[2] * o.x + e[6] * o.y + e[10] * o.z + e[14];
      if (c.cap) { const t = c.t; C1[k + 3] = e[0] * t.x + e[4] * t.y + e[8] * t.z + e[12]; C1[k + 4] = e[1] * t.x + e[5] * t.y + e[9] * t.z + e[13]; C1[k + 5] = e[2] * t.x + e[6] * t.y + e[10] * t.z + e[14]; }
      else { C1[k + 3] = C1[k]; C1[k + 4] = C1[k + 1]; C1[k + 5] = C1[k + 2]; }
    }
    if (colFresh) { C0.set(C1); colFresh = false; }
  }
  /** Skinned positions of every particle (world), from the bones' current matrixWorld. */
  function skin(S) {
    const bm = S.bm, nb = S.bones.length;
    for (let b = 0; b < nb; b++) {
      _m.multiplyMatrices(S.bones[b].matrixWorld, S.inv[b]);
      const e = _m.elements, k = b * 12;
      bm[k] = e[0]; bm[k + 1] = e[4]; bm[k + 2] = e[8]; bm[k + 3] = e[12];
      bm[k + 4] = e[1]; bm[k + 5] = e[5]; bm[k + 6] = e[9]; bm[k + 7] = e[13];
      bm[k + 8] = e[2]; bm[k + 9] = e[6]; bm[k + 10] = e[10]; bm[k + 11] = e[14];
    }
    const base = S.base, out = S.sk, sI = S.sIdx, sW = S.sW, n = S.nP;
    for (let p = 0; p < n; p++) {
      const x = base[p * 3], y = base[p * 3 + 1], z = base[p * 3 + 2];
      let ox = 0, oy = 0, oz = 0;
      for (let k = 0; k < 4; k++) {
        const wt = sW[p * 4 + k]; if (wt === 0) continue;
        const j = sI[p * 4 + k] * 12;
        ox += wt * (bm[j] * x + bm[j + 1] * y + bm[j + 2] * z + bm[j + 3]);
        oy += wt * (bm[j + 4] * x + bm[j + 5] * y + bm[j + 6] * z + bm[j + 7]);
        oz += wt * (bm[j + 8] * x + bm[j + 9] * y + bm[j + 10] * z + bm[j + 11]);
      }
      out[p * 3] = ox; out[p * 3 + 1] = oy; out[p * 3 + 2] = oz;
    }
  }
  /** On a flight of steps (`follow`): where a train wants to lie is told by the floor under each of its points, not by one level floor under her. Its skinned place is straight out behind her and drawn to and fro by her
   *  thighs: over steps it hung in the air past the edge, folded and turned over. On a level floor nothing is changed. */
  const NEAR = [[0, 0], [T.followSpan, 0], [-T.followSpan, 0], [0, T.followSpan], [0, -T.followSpan]];
  let rough = 0;
  // up a flight: the floor behind her in lines a hand apart, and how long the way over it is, down every step's face as well as along the treads: a train is as long as it is, so over an edge it lies the shorter
  const LAID = { y: 0, short: 0, dx: 0, dz: 0 }, COLS = 19, CELLS = 16, CELL = 0.04, COL = 0.05, lines = new Float32Array(COLS * (CELLS + 1) * 2), lineOf = new Uint8Array(COLS);   // 0 not looked at, 1 level or higher behind her, 2 goes down
  function laid(S, bm, hb, bx, bz, plane, D) {
    const c = Math.max(0, Math.min(COLS - 1, Math.round(bx / COL) + (COLS >> 1))), o = c * (CELLS + 1) * 2; if (lineOf[c] === 1) return false;
    const ux = -bm[hb + 2], uz = -bm[hb + 10];
    if (!lineOf[c]) {
      const cx = (c - (COLS >> 1)) * COL, x0 = bm[hb] * cx + bm[hb + 1] * 0.05 + bm[hb + 3], z0 = bm[hb + 8] * cx + bm[hb + 9] * 0.05 + bm[hb + 11]; let f = 0, a = 0, down = false;
      for (let n = 0; n <= CELLS; n++) { const y = Math.max(plane - D, Math.min(plane + D, floorAt(x0 + ux * n * CELL, z0 + uz * n * CELL, floorY))); if (n) { a += CELL; if (y < f - 0.02) { a += f - y; down = true; } } f = y; lines[o + n * 2] = a; lines[o + n * 2 + 1] = y; }
      lineOf[c] = down ? 2 : 1; if (!down) return false;
    }
    const w = -bz; let n = 1; while (n < CELLS && lines[o + n * 2] < w) n++;
    const a0 = lines[o + n * 2 - 2], a1 = lines[o + n * 2], u = Math.max(0, Math.min(1, (w - a0) / (a1 - a0))), at = (n - 1 + u) * CELL; if (w - at < 1e-3) return false;
    LAID.y = lines[o + n * 2 - 1] + (lines[o + n * 2 + 1] - lines[o + n * 2 - 1]) * u; LAID.short = w - at; LAID.dx = -ux; LAID.dz = -uz; return true;
  }
  function followFloor(S, dt) {
    if (!follow || !floorAt || !(floorY > -1e8)) return;
    let lo = floorY, hi = floorY; for (let k = 0; k < 12; k++) { const r = k < 6 ? 0.35 : 0.75, a = k * Math.PI / 3, y = floorAt(hipX + Math.cos(a) * r, hipZ + Math.sin(a) * r, floorY); if (y < lo) lo = y; if (y > hi) hi = y; }
    rough += ((hi - lo > 0.02 && hi - lo < 1 ? 1 : 0) - rough) * (1 - Math.exp(-dt * T.followRate)); if (rough < 1e-3) { S.loose = null; return; }
    (S.loose = S.loose || S.looseOf || (S.looseOf = new Float32Array(S.nP))).fill(0);
    const hb = S.bones.indexOf(hips) * 12; if (hb < 0) return;
    if (S.hipRest === undefined) S.hipRest = _m.copy(S.inv[hb / 12]).invert().elements[13];
    const base = S.base, sk = S.sk, bm = S.bm, plane = hips.matrixWorld.elements[13] - S.hipRest, [h0, h1] = T.followHeight, [z0, z1] = T.followBack, D = T.followDeep;
    lineOf.fill(0);
    for (let i = 0; i < S.nP; i++) {
      const j = i * 3, bx = base[j], by = base[j + 1], bz = base[j + 2]; if (by > h1 || bz > z0 || S.w[i] === 0) continue;
      let k = by <= h0 ? 1 : (h1 - by) / (h1 - h0); k *= k * (3 - 2 * k) * rough; const b = (z0 - bz) / z1; if (b < 1) k *= b * b * (3 - 2 * b);
      // (behind her hips, not behind her knees: a thigh lifted onto the next step drew the train a hand's breadth to and fro)
      const x = bm[hb] * bx + bm[hb + 1] * by + bm[hb + 2] * bz + bm[hb + 3], z = bm[hb + 8] * bx + bm[hb + 9] * by + bm[hb + 10] * bz + bm[hb + 11];
      let g = 0, px = x, pz = z, hold = T.followPin; for (const [a, c] of NEAR) g += Math.max(plane - D, Math.min(plane + D, floorAt(x + a, z + c, floorY))); g /= NEAR.length;
      if (-bz > T.followHang[0] && laid(S, bm, hb, bx, bz, plane, D)) {
        let q = Math.min(1, (-bz - T.followHang[0]) / T.followHang[1]); q *= q * (3 - 2 * q);
        px += LAID.dx * LAID.short * q; pz += LAID.dz * LAID.short * q; g += (LAID.y - g) * q; hold += (T.followHold - hold) * q;
      }
      S.loose[i] = k * hold;
      sk[j] += k * (px - sk[j]); sk[j + 1] += k * (g + by - sk[j + 1]); sk[j + 2] += k * (pz - sk[j + 2]);
    }
  }
  function seat(S) {
    S.x.set(S.sk); S.p.set(S.sk); S.sk0.set(S.sk); S.v.fill(0); S.vs.fill(0); S.fl.fill(floorY);
    if (!S.normalsOnce) { normals(S); S.normalsOnce = true; }
    S.fresh = false; S.asleep = false; S.quiet = false; S.quietFor = 0;
  }
  /** Carry the state rigidly by this frame's carry CM: positions, last positions, the skinned start; velocities turned. */
  function carry(S) {
    const e = CM, n = S.nP * 3, x = S.x, p = S.p, s0 = S.sk0, v = S.v;
    const r0 = e[0], r1 = e[1], r2 = e[2], t0 = e[3], r4 = e[4], r5 = e[5], r6 = e[6], t1 = e[7], r8 = e[8], r9 = e[9], r10 = e[10], t2 = e[11];
    for (let i = 0; i < n; i += 3) {
      let a = x[i], b = x[i + 1], c = x[i + 2];
      x[i] = r0 * a + r1 * b + r2 * c + t0; x[i + 1] = r4 * a + r5 * b + r6 * c + t1; x[i + 2] = r8 * a + r9 * b + r10 * c + t2;
      a = p[i]; b = p[i + 1]; c = p[i + 2];
      p[i] = r0 * a + r1 * b + r2 * c + t0; p[i + 1] = r4 * a + r5 * b + r6 * c + t1; p[i + 2] = r8 * a + r9 * b + r10 * c + t2;
      a = s0[i]; b = s0[i + 1]; c = s0[i + 2];
      s0[i] = r0 * a + r1 * b + r2 * c + t0; s0[i + 1] = r4 * a + r5 * b + r6 * c + t1; s0[i + 2] = r8 * a + r9 * b + r10 * c + t2;
      a = v[i]; b = v[i + 1]; c = v[i + 2];
      v[i] = r0 * a + r1 * b + r2 * c; v[i + 1] = r4 * a + r5 * b + r6 * c; v[i + 2] = r8 * a + r9 * b + r10 * c;
    }
    if (S.asleep) { const k = S.skSleep; for (let i = 0; i < n; i += 3) { const a = k[i], b = k[i + 1], c = k[i + 2]; k[i] = r0 * a + r1 * b + r2 * c + t0; k[i + 1] = r4 * a + r5 * b + r6 * c + t1; k[i + 2] = r8 * a + r9 * b + r10 * c + t2; }
      const o = S.off; for (let i = 0; i < n; i += 3) { const a = o[i], b = o[i + 1], c = o[i + 2]; o[i] = r0 * a + r1 * b + r2 * c; o[i + 1] = r4 * a + r5 * b + r6 * c; o[i + 2] = r8 * a + r9 * b + r10 * c; } }
  }
  /** This frame's carry from her hips' motion (last -> now): the part beyond what the cloth may feel, or all of it. */
  function carryOf(dts) {
    const a = last.m.elements, b = hips.matrixWorld.elements;
    const ox = a[12], oy = a[13], oz = a[14], dx = b[12] - ox, dy = b[13] - oy, dz = b[14] - oz, moved = Math.hypot(dx, dy, dz);
    // the rotation from last to now (her hips carry no scale)
    _m.copy(last.m).invert().premultiply(hips.matrixWorld);
    _q.setFromRotationMatrix(_m);
    const ang = 2 * Math.acos(Math.min(1, Math.abs(_q.w)));
    let fl = 0, fr = 0;
    if (moved > T.jump || ang > T.jumpTurn) { fl = 1; fr = 1; carryWhole = true; }
    else if (dts > 0) {
      // her own motion (her clips: hips up to 1.9 m/s and 4.2 rad/s) is felt whole; past feelSpeed / feelTurn it is no
      // walk or turn of hers (a set-down, a spin) and only feelOver of it is felt
      fl = moved > T.feelSpeed * dts ? 1 - T.feelOver * T.feelSpeed * dts / moved : 0;
      fr = ang > T.feelTurn * dts ? 1 - T.feelOver * T.feelTurn * dts / ang : 0;
    }
    if (fl <= 0 && fr <= 0) return false;
    _q2.copy(_id).slerp(_q, fr);                 // the share of the turn carried
    _m.makeRotationFromQuaternion(_q2);
    const e = _m.elements;
    // x -> o + R (x - o) + fl * d   (turned about her hips where they were)
    CM[0] = e[0]; CM[1] = e[4]; CM[2] = e[8]; CM[4] = e[1]; CM[5] = e[5]; CM[6] = e[9]; CM[8] = e[2]; CM[9] = e[6]; CM[10] = e[10];
    CM[3] = ox - (e[0] * ox + e[4] * oy + e[8] * oz) + fl * dx;
    CM[7] = oy - (e[1] * ox + e[5] * oy + e[9] * oz) + fl * dy;
    CM[11] = oz - (e[2] * ox + e[6] * oy + e[10] * oz) + fl * dz;
    return true;
  }
  function carryColliders() {
    const e = CM;
    for (let k = 0; k < nC * 6; k += 3) { const a = C0[k], b = C0[k + 1], c = C0[k + 2]; C0[k] = e[0] * a + e[1] * b + e[2] * c + e[3]; C0[k + 1] = e[4] * a + e[5] * b + e[6] * c + e[7]; C0[k + 2] = e[8] * a + e[9] * b + e[10] * c + e[11]; }
  }

  /** One Gauss-Seidel pass over distance constraints E with compliance alpha (already divided by h²): those touching
   *  a hard pin (weights from E.W), then those between two free particles (weights 1). */
  function pairs(E, alpha, x) {
    const A = E.A, B = E.B, L = E.L, W = E.W, ne = E.n, np = E.np, k2 = 1 / (2 + alpha);
    for (let e = 0; e < np; e++) {
      const ja = A[e], jb = B[e], wa = W[e * 2], wb = W[e * 2 + 1];
      const dx = x[jb] - x[ja], dy = x[jb + 1] - x[ja + 1], dz = x[jb + 2] - x[ja + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      const s = (d - L[e]) / ((wa + wb + alpha) * d);
      x[ja] += wa * s * dx; x[ja + 1] += wa * s * dy; x[ja + 2] += wa * s * dz;
      x[jb] -= wb * s * dx; x[jb + 1] -= wb * s * dy; x[jb + 2] -= wb * s * dz;
    }
    for (let e = np; e < ne; e++) {
      const ja = A[e], jb = B[e];
      const dx = x[jb] - x[ja], dy = x[jb + 1] - x[ja + 1], dz = x[jb + 2] - x[ja + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      const s = (d - L[e]) * k2 / d, sx = s * dx, sy = s * dy, sz = s * dz;
      x[ja] += sx; x[ja + 1] += sy; x[ja + 2] += sz;
      x[jb] -= sx; x[jb + 1] -= sy; x[jb + 2] -= sz;
    }
  }
  function substep(S, k, n, h, t = (k + 1) / n, share = 1 / n) {
    const x = S.x, p = S.p, v = S.v, sk = S.sk, s0 = S.sk0, vs = S.vs, nw = S.nw;
    const gy = -G * S.gravity * h, damp = Math.exp(-S.dampRate * h), cn = Math.min(1, S.airN * h), ct = Math.min(1, S.airT * h);
    const Wx = wind.x * S.windShare, Wy = wind.y * S.windShare, Wz = wind.z * S.windShare;
    const vmax = T.maxSpeed, vmax2 = vmax * vmax, h2 = h * h;
    // hard pins: where the skinned pose is at this substep
    const PN = S.pinned;
    for (let q = 0; q < PN.length; q++) {
      const j = PN[q] * 3;
      x[j] = s0[j] + (sk[j] - s0[j]) * t; x[j + 1] = s0[j + 1] + (sk[j + 1] - s0[j + 1]) * t; x[j + 2] = s0[j + 2] + (sk[j + 2] - s0[j + 2]) * t;
    }
    // integrate the free: gravity, air on the surface (toward the wind), damping of the motion relative to hers, a speed cap
    let caps = 0;
    const F = S.free, nf = S.nFree;
    for (let f = 0; f < nf; f++) {
      const j = F[f] * 3;
      let vx = v[j], vy = v[j + 1] + gy, vz = v[j + 2];
      const rx = Wx - vx, ry = Wy - vy, rz = Wz - vz, nx = nw[j], ny = nw[j + 1], nz = nw[j + 2], rn = (rx * nx + ry * ny + rz * nz) * cn;
      vx += rn * nx + ct * rx; vy += rn * ny + ct * ry; vz += rn * nz + ct * rz;
      const ux = vs[j], uy = vs[j + 1], uz = vs[j + 2];
      let dx = (vx - ux) * damp, dy = (vy - uy) * damp, dz = (vz - uz) * damp;
      const q = dx * dx + dy * dy + dz * dz;
      if (q > vmax2) { const c = vmax / Math.sqrt(q); dx *= c; dy *= c; dz *= c; caps++; }
      p[j] = x[j]; p[j + 1] = x[j + 1]; p[j + 2] = x[j + 2];
      x[j] += (ux + dx) * h; x[j + 1] += (uy + dy) * h; x[j + 2] += (uz + dz) * h;
    }
    S.capHits += caps;
    // soft pins: a spring toward the skinned place (XPBD, compliance from _PIN)
    { const P = S.soft.P, A = S.soft.A, ns = S.soft.n;
      for (let s = 0; s < ns; s++) {
        const i = P[s], j = i * 3, c = 1 / (1 + A[s] * (S.loose ? 1 + S.loose[i] : 1) / h2);
        x[j] += (s0[j] + (sk[j] - s0[j]) * t - x[j]) * c; x[j + 1] += (s0[j + 1] + (sk[j + 1] - s0[j + 1]) * t - x[j + 1]) * c; x[j + 2] += (s0[j + 2] + (sk[j + 2] - s0[j + 2]) * t - x[j + 2]) * c;
      } }
    // edges: Gauss-Seidel passes root to tip. One pass a substep gains energy with stiff edges at small steps (a
    // skirt on a still pose shook itself apart at 6 substeps in the tests, the error growing 1.4 times a substep);
    // two passes settle it at any count
    for (let it = 0; it < T.edgePasses; it++) pairs(S.edges, S.aStretch / h2, x);
    // bends: every be-th substep, ending on the last, as one step of be·h
    { const be = Math.min(T.bendEvery, n);
      if ((n - 1 - k) % be === 0) pairs(S.bends, S.aBend * (follow ? 1 + (T.followSoft - 1) * rough : 1) / (h2 * be * be), x); }
    // long-range attachments: never further from the nearest hard pin than along the cloth
    { const P = S.lra.P, A = S.lra.A, L = S.lra.L, nl = S.lra.n;
      for (let s = 0; s < nl; s++) {
        const j = P[s] * 3, a = A[s] * 3;
        const dx = x[j] - x[a], dy = x[j + 1] - x[a + 1], dz = x[j + 2] - x[a + 2], d2 = dx * dx + dy * dy + dz * dz, l = L[s];
        if (d2 > l * l) { const c = l / Math.sqrt(d2); x[j] = x[a] + dx * c; x[j + 1] = x[a + 1] + dy * c; x[j + 2] = x[a + 2] + dz * c; }
      } }
    // colliders (where they are at this substep) and the floor; then the velocities
    collide(S, t, share, 1 / h, false);
  }

  /** Colliders of the sheet where they are at fraction t of the frame, into CD (dtFrac: a substep's share of the frame). */
  function placeAt(S, t, dtFrac) {
    const cols = S.cols, R0 = S.radius;
    for (let c = 0; c < cols.length; c++) {
      const i = cols[c] * 6, o = cols[c] * 20, r = CR[cols[c]] + R0;
      const ax = C0[i] + (C1[i] - C0[i]) * t, ay = C0[i + 1] + (C1[i + 1] - C0[i + 1]) * t, az = C0[i + 2] + (C1[i + 2] - C0[i + 2]) * t;
      const bx = C0[i + 3] + (C1[i + 3] - C0[i + 3]) * t, by = C0[i + 4] + (C1[i + 4] - C0[i + 4]) * t, bz = C0[i + 5] + (C1[i + 5] - C0[i + 5]) * t;
      const ex = bx - ax, ey = by - ay, ez = bz - az, L2 = ex * ex + ey * ey + ez * ez;
      CD[o] = ax; CD[o + 1] = ay; CD[o + 2] = az; CD[o + 3] = ex; CD[o + 4] = ey; CD[o + 5] = ez; CD[o + 6] = L2 > 1e-12 ? 1 / L2 : 0; CD[o + 7] = r;
      CD[o + 8] = Math.min(ax, bx) - r; CD[o + 9] = Math.max(ax, bx) + r; CD[o + 10] = Math.min(ay, by) - r; CD[o + 11] = Math.max(ay, by) + r; CD[o + 12] = Math.min(az, bz) - r; CD[o + 13] = Math.max(az, bz) + r;
      CD[o + 14] = (C1[i] - C0[i]) * dtFrac; CD[o + 15] = (C1[i + 1] - C0[i + 1]) * dtFrac; CD[o + 16] = (C1[i + 2] - C0[i + 2]) * dtFrac;
      CD[o + 17] = (C1[i + 3] - C0[i + 3]) * dtFrac; CD[o + 18] = (C1[i + 4] - C0[i + 4]) * dtFrac; CD[o + 19] = (C1[i + 5] - C0[i + 5]) * dtFrac;
    }
  }

  let floorY = -1e9, hipX = 0, hipZ = 0;
  /** keep: positions only (after the tether): no friction, no velocities. */
  function collide(S, t, dtFrac, invH, keep) {
    placeAt(S, t, dtFrac);
    const x = S.x, p = S.p, v = S.v, w = S.w, R0 = S.radius, mu = S.mu, fl = S.fl, muF = floorGrip, lift = T.stepLift;
    const pS = S.pS, pCol = S.pCol, pColN = S.pColN, pFloor = S.pFloor, stride = Math.max(1, S.cols.length), nPatch = S.nPatch, mask = S.mask;
    const fa = floorAt, fb = floorY;
    let contacts = 0;
    for (let q = 0; q < nPatch; q++) {
      const i0 = pS[q], i1 = pS[q + 1], nc = pColN[q], cb = q * stride, nearFloor = pFloor[q] === 1;
      if (nc === 0 && !nearFloor) {
        if (!keep) for (let i = i0; i < i1; i++) { if (w[i] === 0) continue; const j = i * 3; v[j] = (x[j] - p[j]) * invH; v[j + 1] = (x[j + 1] - p[j + 1]) * invH; v[j + 2] = (x[j + 2] - p[j + 2]) * invH; }
        continue;
      }
      for (let i = i0; i < i1; i++) {
        if (w[i] === 0) continue;
        const j = i * 3;
        let px = x[j], py = x[j + 1], pz = x[j + 2];
        // on the floor at the start of this substep: a collider may push it aside along the floor, never down into it
        const onFloor = nearFloor && p[j + 1] <= fl[i] + R0 + 0.004;
        const m0 = nc > 0 ? mask[i] : 0;
        for (let pass = 0; pass < passes && m0 !== 0; pass++) {
          let hit = false, mm = m0, nIn = 0, sx = 0, sy = 0, sz = 0;
          while (mm !== 0) {
            const low = mm & -mm, cbit = 31 - Math.clz32(low); mm ^= low;
            const o = pCol[cb + cbit] * 20;
            if (px < CD[o + 8] || px > CD[o + 9] || py < CD[o + 10] || py > CD[o + 11] || pz < CD[o + 12] || pz > CD[o + 13]) continue;
            let k = ((px - CD[o]) * CD[o + 3] + (py - CD[o + 1]) * CD[o + 4] + (pz - CD[o + 2]) * CD[o + 5]) * CD[o + 6];
            k = k < 0 ? 0 : k > 1 ? 1 : k;
            const qx = CD[o] + CD[o + 3] * k, qy = CD[o + 1] + CD[o + 4] * k, qz = CD[o + 2] + CD[o + 5] * k;
            let dx = px - qx, dy = py - qy, dz = pz - qz;
            const r = CD[o + 7], d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= r * r) continue;
            const d = Math.sqrt(d2);
            if (d > 1e-9) { dx /= d; dy /= d; dz /= d; } else { dx = px - hipX; dy = 0; dz = pz - hipZ; const l = Math.sqrt(dx * dx + dz * dz) || 1; dx /= l; dz /= l; }
            const depth = r - (d > 1e-9 ? d : 0);
            if (onFloor && dy < 0) {
              // a foot coming down on the hem: aside along the floor, as far as the capsule there reaches
              let hx = dx, hz = dz, hl = Math.sqrt(hx * hx + hz * hz);
              if (hl < 0.2) { hx = px - hipX; hz = pz - hipZ; hl = Math.sqrt(hx * hx + hz * hz) || 1; }
              hx /= hl; hz /= hl;
              const ox = px - qx, oz = pz - qz, oy = py - qy, along = ox * hx + oz * hz, rest = r * r - oy * oy - (ox * ox + oz * oz - along * along);
              const s = (rest > 0 ? Math.sqrt(rest) : 0) - along;
              px += hx * Math.max(0, s); pz += hz * Math.max(0, s);
              dx = hx; dy = 0; dz = hz;
            } else { px = qx + dx * r; py = qy + dy * r; pz = qz + dz * r; }
            if (!keep) {
              // the collider's own motion at the contact in this substep
              const mx = CD[o + 14] + (CD[o + 17] - CD[o + 14]) * k, my = CD[o + 15] + (CD[o + 18] - CD[o + 15]) * k, mz = CD[o + 16] + (CD[o + 19] - CD[o + 16]) * k;
              // no faster out of the surface than the surface moves: a push out of a deeper overlap (the cloth held in
              // the body by its pins or its neighbours) moves the vertex but gives it no speed (else it is flung)
              const mn = mx * dx + my * dy + mz * dz, out = (px - p[j]) * dx + (py - p[j + 1]) * dy + (pz - p[j + 2]) * dz, lim0 = mn > 0 ? mn : 0;
              if (out > lim0) { const e = out - lim0; p[j] += e * dx; p[j + 1] += e * dy; p[j + 2] += e * dz; }
              if (mu > 0) {                        // friction against the collider's own motion at the contact
                let tx = px - p[j] - mx, ty = py - p[j + 1] - my, tz = pz - p[j + 2] - mz;
                const tn = tx * dx + ty * dy + tz * dz; tx -= tn * dx; ty -= tn * dy; tz -= tn * dz;
                const tl = Math.sqrt(tx * tx + ty * ty + tz * tz), lim = mu * depth;
                const kf = tl <= lim ? 1 : lim / tl;
                px -= tx * kf; py -= ty * kf; pz -= tz * kf;
              }
            }
            hit = true; contacts++; if (pass === 2) { nIn++; sx += px; sy += py; sz += pz; }
          }
          // still pushed from one into another (two thighs crossing in a turn): the middle of where they want it, without speed, not the last one's whole say
          if (nIn > 1) { sx = sx / nIn - px; sy = sy / nIn - py; sz = sz / nIn - pz; px += sx; py += sy; pz += sz; if (!keep) { p[j] += sx; p[j + 1] += sy; p[j + 2] += sz; } }
          if (!hit || (m0 & (m0 - 1)) === 0) break;          // a second pass only where two colliders may disagree
        }
        // the floor: a height field. Under it by at most `lift`: a contact. Deeper: a step's riser, a wall
        if (nearFloor) {
          let f = fa ? fa(px, pz, fb) : fb;
          if (py < f + R0) {
            if (f + R0 - py > lift && fa) {
              const sx = p[j], sz = p[j + 2], top = py - R0 + lift;
              if (fa(sx, sz, fb) <= top) {
                // it came from lower floor: back along its move to the riser's face (bisection on the move)
                let lo = 0, hi = 1;
                for (let it = 0; it < 7; it++) { const m = (lo + hi) * 0.5; if (fa(sx + (px - sx) * m, sz + (pz - sz) * m, fb) <= top) lo = m; else hi = m; }
                // the face is a wall it climbs as it is dragged: what the wall took of its move goes up the face
                const bx = (px - sx) * (1 - lo), bz = (pz - sz) * (1 - lo);
                py = Math.min(py + Math.sqrt(bx * bx + bz * bz) * (follow ? T.followClimb : T.riserClimb), f + R0);
                px = sx + (px - sx) * lo; pz = sz + (pz - sz) * lo;
              } else {
                // it was already in the step at the start of the substep (pushed by the pose, a collider or the
                // tether): out toward its skinned place where the floor there is low enough, else up onto it
                const kx = S.sk[j], kz = S.sk[j + 2]; let found = -1;
                for (let it = 1; it <= 8; it++) { const m = it / 8; if (fa(px + (kx - px) * m, pz + (kz - pz) * m, fb) <= top) { found = m; break; } }
                if (found > 0) { let lo = found - 0.125, hi = found; for (let it = 0; it < 5; it++) { const m = (lo + hi) * 0.5; if (fa(px + (kx - px) * m, pz + (kz - pz) * m, fb) <= top) hi = m; else lo = m; } px += (kx - px) * hi; pz += (kz - pz) * hi; }
                else { const up = f + R0 - py; py += up; if (!keep) p[j + 1] += up; }   // up onto it, without speed
              }
              f = fa(px, pz, fb);
            }
            if (py < f + R0) {
              const dep = Math.min(f + R0 - py, T.floorLift); py += dep;
              if (!keep) { const tx = px - p[j], tz = pz - p[j + 2], tl = Math.sqrt(tx * tx + tz * tz), lim = muF * dep;
                if (tl <= lim) { px = p[j]; pz = p[j + 2]; } else { px -= tx * lim / tl; pz -= tz * lim / tl; } }
            }
          }
          fl[i] = f;
        }
        x[j] = px; x[j + 1] = py; x[j + 2] = pz;
        if (!keep) { v[j] = (px - p[j]) * invH; v[j + 1] = (py - p[j + 1]) * invH; v[j + 2] = (pz - p[j + 2]) * invH; }
      }
    }
    if (!keep) S.contacts = contacts;
  }

  /** Once a frame: the skinned velocity, each patch's box (grown by how far its particles and the colliders can go in
   *  the frame), the colliders that box meets, and whether the floor is near it. */
  let SW = new Float64Array(0);
  function prepareFrame(S, dts) {
    const x = S.x, v = S.v, sk = S.sk, s0 = S.sk0, vs = S.vs, n = S.nP, inv = dts > 0 ? 1 / dts : 0;
    for (let j = 0; j < n * 3; j++) vs[j] = (sk[j] - s0[j]) * inv;
    const cols = S.cols, nc = cols.length, pS = S.pS, box = S.pBox, pCol = S.pCol, pColN = S.pColN, pFloor = S.pFloor, stride = Math.max(1, nc), R0 = S.radius, mask = S.mask, mw = S.w;
    const band = floorY + T.floorBand;
    // each collider swept over the frame, once for all patches: the box round both ends then and now, how far an end goes, its axis and its radius
    if (SW.length < nc * 12) SW = new Float64Array(nc * 12);
    for (let c = 0; c < nc; c++) {
      const i = cols[c] * 6, r = CR[cols[c]], b = c * 12;
      for (let a = 0; a < 3; a++) { SW[b + a * 2] = Math.max(C0[i + a], C0[i + 3 + a], C1[i + a], C1[i + 3 + a]) + r; SW[b + a * 2 + 1] = Math.min(C0[i + a], C0[i + 3 + a], C1[i + a], C1[i + 3 + a]) - r; }
      const m0x = C1[i] - C0[i], m0y = C1[i + 1] - C0[i + 1], m0z = C1[i + 2] - C0[i + 2], m1x = C1[i + 3] - C0[i + 3], m1y = C1[i + 4] - C0[i + 4], m1z = C1[i + 5] - C0[i + 5];
      const ma = Math.sqrt(m0x * m0x + m0y * m0y + m0z * m0z), mb = Math.sqrt(m1x * m1x + m1y * m1y + m1z * m1z), ex = C1[i + 3] - C1[i], ey = C1[i + 4] - C1[i + 1], ez = C1[i + 5] - C1[i + 2];
      SW[b + 6] = ma > mb ? ma : mb; SW[b + 7] = ex; SW[b + 8] = ey; SW[b + 9] = ez; SW[b + 10] = ex * ex + ey * ey + ez * ez; SW[b + 11] = r;
    }
    for (let q = 0; q < S.nPatch; q++) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, sp = 0;
      for (let i = pS[q]; i < pS[q + 1]; i++) {
        const j = i * 3, a = x[j], b = x[j + 1], c = x[j + 2];
        if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; if (c < z0) z0 = c; if (c > z1) z1 = c;
        const s = v[j] * v[j] + v[j + 1] * v[j + 1] + v[j + 2] * v[j + 2], u = vs[j] * vs[j] + vs[j + 1] * vs[j + 1] + vs[j + 2] * vs[j + 2];
        if (s > sp) sp = s; if (u > sp) sp = u;
      }
      const reach = (Math.sqrt(sp) * 1.5 + 0.5) * dts + 0.02 + R0;
      // (the ball round the patch: a capsule further from its middle than the ball and all reaches together meets none of its particles, whatever the boxes say)
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2; let br = 0;
      for (let j = pS[q] * 3, e = pS[q + 1] * 3; j < e; j += 3) { const a = x[j] - mx, b = x[j + 1] - my, c = x[j + 2] - mz, d = a * a + b * b + c * c; if (d > br) br = d; }
      br = Math.sqrt(br) + 1e-4;
      x0 -= reach; y0 -= reach; z0 -= reach; x1 += reach; y1 += reach; z1 += reach;
      const o = q * 6; box[o] = x0; box[o + 1] = y0; box[o + 2] = z0; box[o + 3] = x1; box[o + 4] = y1; box[o + 5] = z1;
      let m = 0, mv = 0;
      for (let c = 0; c < nc && m < 32; c++) {
        const b = c * 12;
        if (SW[b] < x0 || SW[b + 1] > x1 || SW[b + 2] < y0 || SW[b + 3] > y1 || SW[b + 4] < z0 || SW[b + 5] > z1) continue;
        const mm = SW[b + 6], ex = SW[b + 7], ey = SW[b + 8], ez = SW[b + 9], L2 = SW[b + 10], i = cols[c] * 6, qx = mx - C1[i], qy = my - C1[i + 1], qz = mz - C1[i + 2];
        let k = L2 > 1e-12 ? (qx * ex + qy * ey + qz * ez) / L2 : 0; k = k < 0 ? 0 : k > 1 ? 1 : k;
        const dx = qx - ex * k, dy = qy - ey * k, dz = qz - ez * k, far = br + SW[b + 11] + reach + mm; if (dx * dx + dy * dy + dz * dz > far * far) continue;
        CMOVE[m] = mm; if (mm > mv) mv = mm;
        pCol[q * stride + m++] = cols[c];
      }
      // each free particle: the bits of the patch's candidates it can meet (its distance to the capsule now, within
      // the patch's reach and how far that capsule goes in the frame)
      for (let c = 0; c < m; c++) {
        const k0 = pCol[q * stride + c] * 6, o = c * 8, ax = C1[k0], ay = C1[k0 + 1], az = C1[k0 + 2], ex = C1[k0 + 3] - ax, ey = C1[k0 + 4] - ay, ez = C1[k0 + 5] - az, L2 = ex * ex + ey * ey + ez * ez;
        const rr = CR[pCol[q * stride + c]] + reach + CMOVE[c];
        PC[o] = ax; PC[o + 1] = ay; PC[o + 2] = az; PC[o + 3] = ex; PC[o + 4] = ey; PC[o + 5] = ez; PC[o + 6] = L2 > 1e-12 ? 1 / L2 : 0; PC[o + 7] = rr * rr;
      }
      for (let i = pS[q]; i < pS[q + 1]; i++) {
        if (mw[i] === 0) { mask[i] = 0; continue; }
        const j = i * 3, px = x[j], py = x[j + 1], pz = x[j + 2];
        let bits = 0;
        for (let c = 0; c < m; c++) {
          const o = c * 8, rx = px - PC[o], ry = py - PC[o + 1], rz = pz - PC[o + 2];
          let k = (rx * PC[o + 3] + ry * PC[o + 4] + rz * PC[o + 5]) * PC[o + 6]; k = k < 0 ? 0 : k > 1 ? 1 : k;
          const dx = rx - PC[o + 3] * k, dy = ry - PC[o + 4] * k, dz = rz - PC[o + 5] * k;
          if (dx * dx + dy * dy + dz * dz < PC[o + 7]) bits |= 1 << c;
        }
        mask[i] = bits;
      }
      pColN[q] = m;
      pFloor[q] = y0 < band ? 1 : 0;
      if (!pFloor[q]) for (let i = pS[q]; i < pS[q + 1]; i++) S.fl[i] = floorY;
    }
  }
  /** Normals per particle (world, area-weighted), into S.nw. */
  function normals(S) {
    const x = S.x, tri = S.tri, nw = S.nw, nP = S.nP;
    nw.fill(0);
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
      const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      nw[a] += nx; nw[a + 1] += ny; nw[a + 2] += nz; nw[b] += nx; nw[b + 1] += ny; nw[b + 2] += nz; nw[c] += nx; nw[c + 1] += ny; nw[c + 2] += nz;
    }
    for (let i = 0; i < nP * 3; i += 3) { const a = nw[i], b = nw[i + 1], c = nw[i + 2], l = Math.sqrt(a * a + b * b + c * c); if (l > 1e-12) { nw[i] = a / l; nw[i + 1] = b / l; nw[i + 2] = c / l; } else { nw[i] = 0; nw[i + 1] = 0; nw[i + 2] = 1; } }
  }

  /** Write the drawn copy: positions and normals in its parent's space (her space), tangents where the mesh has them. */
  function write(S, x = S.x) {
    const parent = S.draw.parent;
    _inv.copy(parent ? parent.matrixWorld : frame.matrixWorld).invert();
    const e = _inv.elements, nw = S.nw, loc = S.loc, nl = S.nl, nP = S.nP;
    let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity, ok = true;
    for (let i = 0; i < nP * 3; i += 3) {
      const a = x[i], b = x[i + 1], c = x[i + 2];
      const lx = e[0] * a + e[4] * b + e[8] * c + e[12], ly = e[1] * a + e[5] * b + e[9] * c + e[13], lz = e[2] * a + e[6] * b + e[10] * c + e[14];
      if (!(lx === lx && ly === ly && lz === lz)) ok = false;
      loc[i] = lx; loc[i + 1] = ly; loc[i + 2] = lz;
      if (lx < mnx) mnx = lx; if (lx > mxx) mxx = lx; if (ly < mny) mny = ly; if (ly > mxy) mxy = ly; if (lz < mnz) mnz = lz; if (lz > mxz) mxz = lz;
      const na = nw[i], nb = nw[i + 1], nc = nw[i + 2];
      nl[i] = e[0] * na + e[4] * nb + e[8] * nc; nl[i + 1] = e[1] * na + e[5] * nb + e[9] * nc; nl[i + 2] = e[2] * na + e[6] * nb + e[10] * nc;
    }
    if (!ok) return false;
    const r2p = S.r2p, P = S.gPos.array, N = S.gNrm.array, nV = S.nV;
    for (let i = 0; i < nV; i++) { const q = r2p[i] * 3, o = i * 3; P[o] = loc[q]; P[o + 1] = loc[q + 1]; P[o + 2] = loc[q + 2]; N[o] = nl[q]; N[o + 1] = nl[q + 1]; N[o + 2] = nl[q + 2]; }
    if (S.gTan) tangents(S);
    S.gPos.needsUpdate = true; S.gNrm.needsUpdate = true;
    const bs = S.draw.geometry.boundingSphere;
    bs.center.set((mnx + mxx) / 2, (mny + mxy) / 2, (mnz + mxz) / 2); bs.radius = Math.hypot(mxx - mnx, mxy - mny, mxz - mnz) / 2 + S.radius + 0.01;
    return true;
  }
  /** Tangents from the UVs, per drawn vertex (so seams with mirrored UVs keep their own), made orthogonal to the normal. */
  function tangents(S) {
    const Tn = S.tan, uv = S.uv.array, rt = S.rtri, P = S.gPos.array, N = S.gNrm.array, out = S.gTan.array, nV = S.nV;
    Tn.fill(0);
    for (let t = 0; t < rt.length; t += 3) {
      const a = rt[t], b = rt[t + 1], c = rt[t + 2];
      const x1 = P[b * 3] - P[a * 3], y1 = P[b * 3 + 1] - P[a * 3 + 1], z1 = P[b * 3 + 2] - P[a * 3 + 2];
      const x2 = P[c * 3] - P[a * 3], y2 = P[c * 3 + 1] - P[a * 3 + 1], z2 = P[c * 3 + 2] - P[a * 3 + 2];
      const s1 = uv[b * 2] - uv[a * 2], t1 = uv[b * 2 + 1] - uv[a * 2 + 1], s2 = uv[c * 2] - uv[a * 2], t2 = uv[c * 2 + 1] - uv[a * 2 + 1];
      const den = s1 * t2 - s2 * t1; if (Math.abs(den) < 1e-14) continue;
      const r = 1 / den, tx = (t2 * x1 - t1 * x2) * r, ty = (t2 * y1 - t1 * y2) * r, tz = (t2 * z1 - t1 * z2) * r;
      Tn[a * 3] += tx; Tn[a * 3 + 1] += ty; Tn[a * 3 + 2] += tz; Tn[b * 3] += tx; Tn[b * 3 + 1] += ty; Tn[b * 3 + 2] += tz; Tn[c * 3] += tx; Tn[c * 3 + 1] += ty; Tn[c * 3 + 2] += tz;
    }
    for (let i = 0; i < nV; i++) {
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
      let tx = Tn[i * 3], ty = Tn[i * 3 + 1], tz = Tn[i * 3 + 2];
      const d = tx * nx + ty * ny + tz * nz; tx -= nx * d; ty -= ny * d; tz -= nz * d;
      let l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (l < 1e-12) { tx = ny; ty = nz; tz = nx; const d2 = tx * nx + ty * ny + tz * nz; tx -= nx * d2; ty -= ny * d2; tz -= nz * d2; l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; }
      out[i * 4] = tx / l; out[i * 4 + 1] = ty / l; out[i * 4 + 2] = tz / l;
    }
    S.gTan.needsUpdate = true;
  }

  /** Settling: a sheet still (relative to her) and on a still pose for quietAfter s steps once a frame; for sleepAfter s
   *  it sleeps, riding on its skinned pose. Returns the substeps to take (0: asleep). */
  function settle(S, dts, nWant) {
    if (S.fresh || carryWhole) { S.quietFor = 0; S.quiet = false; return nWant; }
    const x = S.x, v = S.v, vs = S.vs, F = S.free, nf = S.nFree;
    let rel = 0, own = 0, sum = 0;
    for (let f = 0; f < nf; f++) {
      const j = F[f] * 3, ax = v[j] - vs[j], ay = v[j + 1] - vs[j + 1], az = v[j + 2] - vs[j + 2], a = ax * ax + ay * ay + az * az, b = vs[j] * vs[j] + vs[j + 1] * vs[j + 1] + vs[j + 2] * vs[j + 2];
      if (a > rel) rel = a; if (b > own) own = b; sum += a;
    }
    const PN = S.pinned; for (let q = 0; q < PN.length; q++) { const j = PN[q] * 3, b = vs[j] * vs[j] + vs[j + 1] * vs[j + 1] + vs[j + 2] * vs[j + 2]; if (b > own) own = b; }
    S.relMax = Math.sqrt(rel); S.relRms = Math.sqrt(sum / Math.max(1, nf)); S.skinMax = Math.sqrt(own);
    const still = rel < T.quietSpeed * T.quietSpeed && sum < T.quietRms * T.quietRms * nf && own < T.quietSkin * T.quietSkin;
    if (!still) { S.quietFor = 0; S.quiet = false; return nWant; }
    S.quietFor += dts;
    S.quiet = S.quietFor >= T.quietAfter;
    if (S.quietFor >= T.sleepAfter && !S.asleep) {
      S.asleep = true;
      if (!S.off) { S.off = new Float64Array(S.nP * 3); S.skSleep = new Float64Array(S.nP * 3); }
      for (let i = 0; i < S.nP * 3; i++) S.off[i] = x[i] - S.sk[i];
      S.skSleep.set(S.sk); S.windSleep = wind.clone();
      return 0;
    }
    return S.quiet ? 1 : nWant;
  }
  /** Asleep: still on the pose it fell asleep in (within wakeMove)? Then ride on it. Else wake (with its own speed). */
  function ride(S, dts) {
    const sk = S.sk, k = S.skSleep, n = S.nP * 3, lim = T.wakeMove * T.wakeMove;
    let far = 0;
    for (let i = 0; i < n; i += 3) { const a = sk[i] - k[i], b = sk[i + 1] - k[i + 1], c = sk[i + 2] - k[i + 2], d = a * a + b * b + c * c; if (d > far) far = d; }
    if (far > lim || wind.distanceToSquared(S.windSleep) > T.wakeWind * T.wakeWind) { S.asleep = false; S.quietFor = 0; S.quiet = false; S.wakes++; return false; }
    const x = S.x, p = S.p, v = S.v, o = S.off, s0 = S.sk0, inv = dts > 0 ? 1 / dts : 0;
    for (let i = 0; i < n; i++) { const nx = sk[i] + o[i]; p[i] = nx; v[i] = (sk[i] - s0[i]) * inv; x[i] = nx; }
    return true;
  }

  // ---- the budget
  /** A sheet whose turn it is not (level 2 and 3): drawn where its own speed has carried it since it was last solved. */
  function coast(S) {
    const x = S.x, v = S.v, vs = S.vs, w = S.w, n = S.nP, a = S.owed;
    if (!S.xc) S.xc = new Float64Array(n * 3);
    const c = S.xc;
    for (let i = 0; i < n; i++) { const j = i * 3, u = w[i] === 0 ? vs : v; c[j] = x[j] + u[j] * a; c[j + 1] = x[j + 1] + u[j + 1] * a; c[j + 2] = x[j + 2] + u[j + 2] * a; }
    if (!write(S, c)) S.fresh = true;
  }
  /** Which sheets are solved at a level, and on which of two beats (the heavier ones apart). */
  function setLevel(l) {
    B.level = l; B.n = 0; B.sum = 0; B.spikes = 0; B.since = 0;
    const load = [0, 0];
    for (const S of [...sheets].sort((a, b) => b.nP - a.nP)) {
      const springs = l >= 4 || (l === 3 && S.kind === 'hair');
      if (springs) { if (!S.sprung && !S.springT) S.springT = 1e-6; } else { S.springT = 0; if (S.sprung) { S.sprung = false; S.fresh = true; } S.beat = load[0] <= load[1] ? 0 : 1; load[S.beat] += S.nP; }
    }
    show();
  }
  /** Easing onto its bones (the skinned pose the file draws): what it strayed from it goes, then the original is drawn. */
  function easeOut(S, dts) {
    skin(S);
    if (!S.off) { S.off = new Float64Array(S.nP * 3); S.skSleep = new Float64Array(S.nP * 3); }
    const x = S.x, sk = S.sk, o = S.off;
    if (S.springT <= 1e-6) for (let i = 0; i < S.nP * 3; i++) o[i] = x[i] - S.sk0[i];
    S.springT += dts;
    const u = Math.min(1, S.springT / T.springFade), k = 1 - u * u * (3 - 2 * u);
    for (let i = 0; i < S.nP * 3; i++) x[i] = sk[i] + o[i] * k;
    normals(S); write(S);
    if (u >= 1) { S.springT = 0; S.sprung = true; show(); }
  }
  /** After a frame that took `ms`: fall a level when the budget is not kept, climb one when it has long been easy. */
  function judge(ms, dt) {
    B.t += dt; B.since += dt; B.n++; B.sum += ms;
    if (ms > B.ms * T.budgetSpike) B.spikes++;
    if (sheets.some(S => S.springT > 0)) { B.n = 0; B.sum = 0; B.spikes = 0; return; }        // (easing out is not the level's own cost)
    if (B.spikes >= 3 || B.n >= T.budgetWindow) {
      const mean = B.sum / B.n; B.mean = mean;
      if (B.level < 4 && (mean > B.ms || B.spikes >= 3)) {
        // (a climb that did not hold: the next one waits twice as long, and after some she stays where she is)
        if (B.climbedAt >= 0 && B.t - B.climbedAt < 10) { B.tries++; B.hold = Math.min(120, B.hold * 2); }
        B.climbedAt = -1; B.falls++;
        setLevel(B.level >= 3 ? 4 : Math.min(3, B.level + (mean > B.ms * 2.5 ? 2 : 1)));      // (the cloth is given up last, and only after level 3 was tried)
        return;
      }
      B.n = 0; B.sum = 0; B.spikes = 0;
      if (mean > B.ms * T.budgetEase) B.since = 0;
      else if (B.level > 0 && B.since > B.hold && B.tries < T.budgetTries) { B.climbs++; B.climbedAt = B.t; setLevel(B.level - 1); }
    }
  }

  const api = {
    sheets, colliders, ready, budget: B, forgetFloor() { if (floorAt) floorAt.forget(); }, get tier() { return curTier; },
    get active() { return sheets.some(S => subOf(S) > 0); },
    setTier(name) { if (name !== curTier) { curTier = name; B.hold = T.budgetHold; B.tries = 0; B.climbedAt = -1; if (B.level) setLevel(0); show(); } },
    setWind(a) { if (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) wind.fromArray(a); else if (a && a.isVector3) wind.copy(a); },
    reset() { for (const S of sheets) S.fresh = true; colFresh = true; last.has = false; if (floorAt) floorAt.forget(); },
    /** dt: seconds since the last call; floorY: the floor under her (world y). The skeleton's matrixWorld must be current. */
    update(dt, floorY_ = null) {
      if (!api.active) { if (B.level === 4 && curTier !== 'still' && dt > 0) judge(0, Math.min(dt, T.maxFrame)); return 0; }     // (all on their bones: now and then she tries again)
      if (!(dt >= 0)) dt = 0;
      framesSeen++;
      floorY = Number.isFinite(floorY_) ? floorY_ : -1e9;
      frame.updateWorldMatrix(true, false);
      if (dt > 0.25) { api.reset(); dt = 1 / 60; }
      const dts = Math.min(dt, T.maxFrame);
      hipX = hips.matrixWorld.elements[12]; hipZ = hips.matrixWorld.elements[14];
      // her hips' motion: what is beyond feeling is carried
      carried = false; carryWhole = false;
      if (last.has && dts > 0) { carried = carryOf(dts); if (carried) { if (carryWhole) carries++; else partCarries++; } }
      if (last.has && dts === 0) { const a = last.m.elements, b = hips.matrixWorld.elements; if (Math.hypot(b[12] - a[12], b[13] - a[13], b[14] - a[14]) > T.jump) { carried = carryOf(1 / 60); carryWhole = true; carries++; } }
      last.m.copy(hips.matrixWorld); last.has = true;
      placeColliders();
      if (carried) { if (carryWhole) C0.set(C1); else carryColliders(); }
      if (B.ms) CF.set(C0);                 // (sheets that take turns sweep the colliders from where each last met them)
      let total = 0;
      const began = now(), until = B.ms ? began + B.ms : Infinity, frameDt = dts, halves = B.level === 2 || B.level === 3;
      for (const S of sheets) {
        let sub = subOf(S), dts = frameDt;
        if (sub <= 0) continue;
        if (S.springT > 0) { S.sk0.set(S.sk); easeOut(S, dts); continue; }
        if (halves) {
          // (a sheet takes its turn at once when it is new, asleep, or was moved from outside)
          if ((framesSeen & 1) !== S.beat && !S.fresh && !S.asleep && !carried && dts > 0) { S.owed += dts; coast(S); continue; }
        }
        if (B.level >= 2 || S.owed > 0) {
          C0.set(S.owed > 0 && S.c0 && !carried ? S.c0 : CF);
          if (S.owed > 0) { dts = Math.min(dts + S.owed, T.maxFrame); S.owed = 0; }
        }
        if (curTier === 'low' && T.low === 'solve2' && S.kind === 'cloth') sub = Math.max(sub, 2);
        S.sk0.set(S.sk);
        const t0 = now();
        skin(S); followFloor(S, dts);
        const t1 = now();
        if (S.fresh) { seat(S); S.reseats++; }
        else if (carried) carry(S);
        let n = 0, asleep = false;
        if (S.asleep && dts > 0) asleep = ride(S, dts);
        const tp = now();
        if (curTier === 'low' && T.low === 'skin' && S.kind === 'cloth') {
          // the low tier: the skinned pose with a light correction (out of her legs and the floor, positions only)
          const x = S.x, p = S.p, v = S.v, sk = S.sk, vs = S.vs, inv = dts > 0 ? 1 / dts : 0;
          p.set(x); x.set(sk);
          for (let j = 0; j < x.length; j++) vs[j] = (sk[j] - S.sk0[j]) * inv;
          v.set(vs);
          prepareFrame(S, dts);
          collide(S, 1, 0, 0, true);
          S.asleep = false; asleep = true;
          S.ms.prep += now() - tp;
        }
        if (!asleep) {
          prepareFrame(S, dts);
          S.ms.prep += now() - tp;
          if (dts > 0) {
            const nWant = B.level === 0 ? Math.max(sub, Math.min(Math.ceil(dts * 60 * sub / T.stepSpan - 1e-6), 3 * sub))
              : B.level === 3 ? Math.max(1, Math.ceil(sub / 2)) : sub;
            n = settle(S, dts, nWant);
            if (n > 0) {
              const h = dts / n;
              const t2 = now();
              for (let k = 0; k < n; k++) {
                substep(S, k, n, h);
                // the frame's time is spent: the rest of it in one last substep
                if (k < n - 2 && now() > until) { const rest = h * (n - 1 - k); substep(S, n - 1, n, rest, 1, rest / dts); n = k + 2; B.stops++; }
              }
              S.ms.solve += now() - t2;
            } else ride(S, dts);
          } else { const x = S.x, sk = S.sk; for (let i = 0; i < S.nP; i++) if (S.w[i] === 0) { const j = i * 3; x[j] = sk[j]; x[j + 1] = sk[j + 1]; x[j + 2] = sk[j + 2]; } }
        }
        // the tether, a last safety: no free vertex further than `tether` from its skinned place
        const tt = now();
        const x = S.x, sk = S.sk, vs = S.vs;
        let hits = 0, moved = 0; const Tt = S.tether, T2 = Tt * Tt, F = S.free, v = S.v, at2 = (Tt * T.tetherAt) ** 2;
        if (!asleep) for (let f = 0; f < S.nFree; f++) {
          const j = F[f] * 3;
          const dx = x[j] - sk[j], dy = x[j + 1] - sk[j + 1], dz = x[j + 2] - sk[j + 2], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > at2) hits++;
          if (d2 > T2) {
            const d = Math.sqrt(d2), k = Tt / d, ux = dx / d, uy = dy / d, uz = dz / d;
            x[j] = sk[j] + dx * k; x[j + 1] = sk[j + 1] + dy * k; x[j + 2] = sk[j + 2] + dz * k; moved++;
            const out = (v[j] - vs[j]) * ux + (v[j + 1] - vs[j + 1]) * uy + (v[j + 2] - vs[j + 2]) * uz;
            if (out > 0) { v[j] -= out * ux; v[j + 1] -= out * uy; v[j + 2] -= out * uz; }
          }
        }
        if (moved && n && T.recollide) collide(S, 1, 0, 0, true);      // the tether may have pulled a vertex into her or the floor: out again
        S.tetherHits = hits; S.tetherShare = S.nFree ? hits / S.nFree : 0; S.ms.tether += now() - tt;
        S.capShare = S.nFree && n ? S.capHits / (S.nFree * n) : 0; S.capHits = 0;
        const t3 = now();
        normals(S);
        const t4 = now();
        S.ms.skin += t1 - t0; S.ms.normals += t4 - t3; S.ms.frames++;
        if (!write(S)) { S.fresh = true; S.reseats++; skin(S); seat(S); normals(S); write(S); }
        S.ms.write += now() - t4;
        S.steps += n; total += n;
        if (halves) { if (!S.c0) S.c0 = new Float64Array(nC * 6); S.c0.set(C1); }
      }
      steps += total;
      if (B.ms && frameDt > 0) judge(now() - began, frameDt);
      return total;
    },
    check() {
      let finite = true, vertices = 0, sim = 0, th = 0, cap = 0, free = 0, reseats = 0, asleep = 0, quiet = 0, wakes = 0;
      for (const S of sheets) {
        vertices += S.nV;
        for (let i = 0; i < S.x.length; i++) if (!Number.isFinite(S.x[i])) { finite = false; break; }
        reseats += S.reseats; wakes += S.wakes;
        if (subOf(S) > 0) { sim += S.nV; th += S.tetherHits; cap += (S.capShare || 0) * S.nFree; free += S.nFree; if (S.asleep) asleep++; else if (S.quiet) quiet++; }
      }
      return { finite, sheets: sheets.length, vertices, simulated: sim, tetherShare: free ? th / free : 0, capShare: free ? cap / free : 0, carries, partCarries, reseats, steps, frames: framesSeen, asleep, quiet, wakes, floorCalls: floorAt ? floorAt.calls() : 0 };
    },
    /** Where cloth lies near the floor: centre and mean radius in plan (world), for the contact shadow. */
    footprint(floorY) {
      let n = 0, cx = 0, cz = 0;
      for (const S of sheets) { if (S.kind !== 'cloth' || !S.draw.visible) continue; const x = S.x; for (let i = 0; i < S.nP; i++) if (x[i * 3 + 1] - floorY < 0.08) { cx += x[i * 3]; cz += x[i * 3 + 2]; n++; } }
      if (n < 8) return null;
      cx /= n; cz /= n;
      let r = 0;
      for (const S of sheets) { if (S.kind !== 'cloth' || !S.draw.visible) continue; const x = S.x; for (let i = 0; i < S.nP; i++) if (x[i * 3 + 1] - floorY < 0.08) { const a = x[i * 3] - cx, b = x[i * 3 + 2] - cz; r += Math.sqrt(a * a + b * b); } }
      return { x: cx, z: cz, r: r / n };
    },
    dispose() {
      disposed = true;
      for (const S of sheets) { if (S.draw) { S.draw.removeFromParent(); S.draw.geometry.dispose(); for (const m of Array.isArray(S.draw.material) ? S.draw.material : [S.draw.material]) m.dispose(); } }
      sheets.length = 0;
    },
  };
  return api;
}
