// War Room parts: parametric builders for a dusk dojo, composed from the kit's geometry toolkit (geo.js) and the
// named materials.  Every builder returns plain geometry lists or Parts so they can be promoted into the kit later.
//   roofSides / hipRoof   curved, tiled hip roofs (Japanese "sori": concave, tip curling up, hips lifted at the corners)
//   buildHall             the double-roofed timber hall on its stone platform (local frame, faces +Z, floor = F)
//   buildTorii / buildToro / buildWall / buildMaple / buildRock / buildOperative / buildPiece
//   rakeMaterial          a gravel material with raked lines and rings around stones (kit material + a small patch)
//   makeTableGlass / makePetals / makeFlares / makeTaskLines   the live effects (all soft, round, fog-aware)
import { THREE } from '../core/engine.js';
import { mergeVertices } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { MeshBuilder, Profile, lathe, sweepLine, merge, place, prep, box, cyl, groundOcc, setWeather, fixWinding, TAU, mulberry32 } from '../core/geo.js';
import { softDisc } from '../core/textures.js';
import { fogSunUniform } from '../core/glsl.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** A welded icosphere (smooth normals once displaced; three's own is unindexed and would shade flat). */
function ico(detail) { let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g, 1e-4); }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// --------------------------------------------------------------------------------------------- roofs
/** Four curved slopes of a hip roof (plan half sizes a (x) and b (z) at the eave line, inset `dmax` at the top).
 *  Returns { tile, fascia, hips[], eaveY(x,z) }; geometry is built into `mb` (tiles) and `fb` (fascia band). */
export function roofSides(mb, fb, o) {
  const { a, b, y0, dmax, rise, pw = 1.55, tip = 0.45, lift = 0.7, T = 0.5, A = 0.045, course = 0.46, res = 5, stepD = 0.05, fascia = 0.34 } = o;
  const sides = [
    { hl: a, f: (s, d) => [s, b - d], out: [0, 1] },
    { hl: a, f: (s, d) => [-s, -(b - d)], out: [0, -1] },
    { hl: b, f: (s, d) => [a - d, -s], out: [1, 0] },
    { hl: b, f: (s, d) => [-(a - d), s], out: [-1, 0] },
  ];
  const Q = (sd, s, d) => {
    const t = d / dmax;
    const body = rise * Math.pow(t, pw);
    const tp = tip * Math.pow(Math.max(0, 1 - t / 0.09), 2);
    const eu = Math.min(1, Math.abs(s) / Math.max(1e-3, sd.hl - d));
    const lf = lift * Math.pow(Math.max(0, (eu - 0.7) / 0.3), 2) * Math.pow(1 - Math.min(1, t * 1.8), 2);
    const w = Math.sin(s / T * TAU);
    const relief = A * (w > 0 ? w : 0.3 * w);
    const cph = d / course, saw = cph - Math.floor(cph);
    const [x, z] = sd.f(s, d);
    return V(x, y0 + body + tp + lf + relief + stepD * Math.pow(1 - saw, 2) * Math.min(1, d * 6), z);
  };
  for (const sd of sides) {
    const nu = Math.max(8, Math.round(2 * sd.hl / T * res)), nv = Math.max(4, Math.round(dmax / course * 3));
    mb.grid(nu, nv, (u, v) => {
      const d = v * dmax, sFull = -sd.hl + u * 2 * sd.hl, lim = sd.hl - d;
      const s = Math.max(-lim, Math.min(lim, sFull));
      const p = Q(sd, s, d);
      const e = 0.004, ds = 0.012 * dmax;
      const pS = Q(sd, sFull + e, d).sub(Q(sd, sFull - e, d)), pD = Q(sd, sFull, Math.min(dmax, d + ds)).sub(Q(sd, sFull, Math.max(0, d - ds)));
      const n = pS.cross(pD).normalize(); if (n.y < 0) n.negate();
      const cph = d / course, fr = cph - Math.floor(cph);
      return { p, n, occ: 0.38 * (1 - smooth(0, 0.28, fr)) * (d > 0.05 ? 1 : 0.4), wea: 0.4 };
    });
    // eave fascia: a vertical band under the tip line (rounded tile ends read as a dark lip)
    const m = Math.max(24, Math.round(2 * sd.hl / 0.35));
    const base = fb.count;
    for (let i = 0; i <= m; i++) {
      const s = -sd.hl + i / m * 2 * sd.hl, p = Q(sd, s, 0);
      const ox = sd.out[0], oz = sd.out[1];
      fb.v(p.x, p.y + 0.02, p.z, ox, 0.3, oz, 0.05, 0.2); fb.v(p.x, p.y - fascia, p.z, ox, 0, oz, 0.35, 0.2);
    }
    for (let i = 0; i < m; i++) { const k = base + i * 2; fb.quad(k, k + 2, k + 3, k + 1); }
  }
  const hips = [];
  for (const [sd, sg] of [[sides[0], 1], [sides[0], -1], [sides[1], 1], [sides[1], -1]]) {
    const pts = [];
    for (let i = 0; i <= 28; i++) { const d = i / 28 * dmax; pts.push(Q(sd, sg * (sd.hl - d), d)); }
    hips.push(pts);
  }
  return { hips, Q: (x, z) => 0, sides, QQ: Q };
}

/** Tapered tube along a polyline (bark, hips, ridge poles).  r0 -> r1 along the path. */
export function taperedTube(pts, r0, r1, radial = 7, { occ = 0, wea = 0, rough = 0 } = {}) {
  const mb = new MeshBuilder(), n = pts.length;
  const up = V(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    let s = new THREE.Vector3().crossVectors(up, t); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize();
    const u = new THREE.Vector3().crossVectors(t, s).normalize();
    const r = r0 + (r1 - r0) * (i / (n - 1));
    for (let k = 0; k <= radial; k++) {
      const a = k / radial * TAU, cx = Math.cos(a), cy = Math.sin(a);
      const nrm = s.clone().multiplyScalar(cx).addScaledVector(u, cy);
      const rr = r * (1 + rough * Math.sin(a * 5 + i * 1.7));
      mb.v(pts[i].x + nrm.x * rr, pts[i].y + nrm.y * rr, pts[i].z + nrm.z * rr, nrm.x, nrm.y, nrm.z, occ, wea);
    }
  }
  const W = radial + 1;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < radial; k++) { const a = i * W + k; mb.quad(a, a + 1, a + W + 1, a + W); }
  return fixWinding(mb.build());
}

/** A square-section beam swept along a path (curved kasagi, tie beams).  w across, h tall. */
export function beamSweep(path, w, h, { wea = 0, occ = 0 } = {}) {
  const mb = new MeshBuilder(), n = path.length;
  const fr = path.map((p, i) => {
    const t = path[Math.min(n - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
    const side = new THREE.Vector3().crossVectors(V(0, 1, 0), t).normalize();
    const up = new THREE.Vector3().crossVectors(t, side).normalize();
    return { p, t, side, up };
  });
  const C = (f, sx, sy) => f.p.clone().addScaledVector(f.side, sx * w / 2).addScaledVector(f.up, sy * h / 2);
  const faces = [[[-1, 1], [1, 1], f => f.up.clone()], [[1, -1], [-1, -1], f => f.up.clone().negate()], [[1, 1], [1, -1], f => f.side.clone()], [[-1, -1], [-1, 1], f => f.side.clone().negate()]];
  for (const [c0, c1, nf] of faces) {
    const base = mb.count;
    for (const f of fr) { const nn = nf(f); mb.vv(C(f, ...c0), nn, occ, wea); mb.vv(C(f, ...c1), nn, occ, wea); }
    for (let i = 0; i < n - 1; i++) { const k = base + i * 2; mb.quad(k, k + 1, k + 3, k + 2); }
  }
  for (const [f, sg] of [[fr[0], -1], [fr[n - 1], 1]]) {
    const nn = f.t.clone().multiplyScalar(sg), base = mb.count;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mb.vv(C(f, sx, sy), nn, occ, wea);
    mb.quad(base, base + 1, base + 2, base + 3);
  }
  return fixWinding(mb.build());
}

// --------------------------------------------------------------------------------------------- the hall
/** Double-roofed timber hall on a stone platform.  Local frame: centred on the plan, faces +Z, y = 0 is the ground, floor at F.
 *  mats: { timber, timberDark, plaster, stone, tile, trim, paper, ink, lacquer, bronze, floorBase }.
 *  Returns a Part plus .info { F, ax, bz, ix, iz, ... } and .floorMeshes (to hide from the planar mirror). */
export function buildHall(ctx, o = {}) {
  const { K, M, tier, mats } = ctx;
  const F = o.F ?? 1.5;
  const detail = tier.detail;
  const AX = 13, BZ = 8, IX = 11.5, IZ = 6.5, COLH = 4.5, INH = 9.3, PR = 0.3;
  const G = { stone: [], timber: [], timberDark: [], plaster: [], tile: [], fascia: [], trim: [], paper: [], ink: [], lacquer: [], bronze: [], gold: [] };
  const colliders = [], slots = [];
  const grp = new THREE.Group();

  // ---- platform (kidan): stone base with a molded cap, front steps added by the caller
  const PX = 15.6, PZ = 10.8;
  G.stone.push(place(box(PX * 2, F - 0.18, PZ * 2, { occBottom: 0.45, wea: 0.5 }), [0, 0, 0]));
  G.stone.push(place(box(PX * 2 + 0.34, 0.18, PZ * 2 + 0.34, { wea: 0.4 }), [0, F - 0.18, 0]));
  groundOcc(G.stone[0], 0, 0.7, 0.4);
  // tamped-earth skirt of fine gravel is the court's job; here only the dark footing line
  G.ink.push(place(box(PX * 2 + 0.5, 0.1, PZ * 2 + 0.5), [0, 0, 0]));

  // ---- outer columns with stone plinths, and the skirt-roof beam ring
  const bayX = [-13, -7.8, -2.6, 2.6, 7.8, 13], bayZ = [-8, -2.667, 2.667, 8];
  const outer = [];
  for (const x of bayX) { outer.push([x, -8], [x, 8]); }
  for (const z of [-2.667, 2.667]) { outer.push([-13, z], [13, z]); }
  const postGeo = (h, r0, r1, segs = 14) => lathe([[r0 * 1.0, 0, 0.1], [r0, 0.02], [r0 * 0.995, h * 0.3], [(r0 + r1) / 2 * 1.012, h * 0.62], [r1, h - 0.04], [r1 * 1.05, h - 0.02, 0.1], [r1 * 1.05, h, 0.1]], segs, { wea: 0.1, capTop: true });
  for (const [x, z] of outer) {
    G.timber.push(place(postGeo(COLH, 0.25, 0.22), [x, F + 0.2, z]));
    const pl = new THREE.CylinderGeometry(0.36, 0.42, 0.2, 16); pl.translate(0, 0.1, 0); prep(pl, 0.2, 0.3); G.stone.push(place(pl, [x, F, z]));
    colliders.push({ type: 'circle', x, z, r: 0.36 });
    // bracket complex (tokyo): three stepped blocks and projecting arms
    const y = F + 0.2 + COLH;
    G.timberDark.push(place(box(0.95, 0.2, 0.95), [x, y, z]));
    const ya = y + 0.2;
    G.timberDark.push(place(box(2.5, 0.22, 0.42), [x, ya, z]), place(box(0.42, 0.22, 2.5), [x, ya, z]));
    G.timberDark.push(place(box(1.1, 0.2, 1.1), [x, ya + 0.22, z]));
    G.timberDark.push(place(box(3.7, 0.2, 0.36), [x, ya + 0.42, z]), place(box(0.36, 0.2, 3.7), [x, ya + 0.42, z]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) G.timberDark.push(place(box(0.34, 0.34, 0.34), [x + sx * 1.35, ya + 0.22, z + sz * 0.0]), place(box(0.34, 0.34, 0.34), [x, ya + 0.22, z + sz * 1.35]));
  }
  // ring beam (nageshi + kamoi) between outer columns
  const yb = F + 0.2 + COLH - 0.5;
  for (const z of [-8, 8]) { G.timber.push(place(box(26.8, 0.34, 0.42), [0, yb, z])); G.timberDark.push(place(box(26.8, 0.18, 0.5), [0, yb + 0.34, z])); }
  for (const x of [-13, 13]) { G.timber.push(place(box(0.42, 0.34, 16.8), [x, yb, 0])); G.timberDark.push(place(box(0.5, 0.18, 16.8), [x, yb + 0.34, 0])); }
  // lower tie beams
  for (const z of [-8, 8]) G.timber.push(place(box(26.8, 0.22, 0.34), [0, F + 0.2 + 2.9, z]));
  for (const x of [-13, 13]) G.timber.push(place(box(0.34, 0.22, 16.8), [x, F + 0.2 + 2.9, 0]));

  // ---- inner posts carrying the upper tier
  const innerPos = [];
  for (const x of [-IX, -5.75, 5.75, IX]) for (const z of [-IZ, IZ]) innerPos.push([x, z]);
  for (const [x, z] of innerPos) {
    G.timber.push(place(postGeo(INH, 0.3, 0.26, 16), [x, F + 0.2, z]));
    const pl = new THREE.CylinderGeometry(0.42, 0.5, 0.2, 16); pl.translate(0, 0.1, 0); prep(pl, 0.2, 0.3); G.stone.push(place(pl, [x, F, z]));
    colliders.push({ type: 'circle', x, z, r: 0.42 });
  }
  const yi = F + 0.2 + INH;
  for (const z of [-IZ, IZ]) { G.timber.push(place(box(IX * 2 + 1.2, 0.5, 0.5), [0, yi - 0.6, z])); G.timberDark.push(place(box(IX * 2 + 1.4, 0.2, 0.6), [0, yi - 0.1, z])); }
  for (const x of [-IX, IX]) { G.timber.push(place(box(0.5, 0.5, IZ * 2 + 1.2), [x, yi - 0.6, 0])); G.timberDark.push(place(box(0.6, 0.2, IZ * 2 + 1.4), [x, yi - 0.1, 0])); }
  // great tie beams across the nave (visible from the table), slightly arched
  for (const x of [-IX, -5.75, 0, 5.75, IX]) G.timber.push(place(box(0.46, 0.62, IZ * 2 + 0.6), [x, yi - 1.3, 0]));
  // coffered ceiling grid + panels
  const cy = yi - 0.5;
  const cyb0 = F + 0.2 + INH - 2.5;
  for (let k = 0; k <= 6; k++) G.timber.push(place(box(IX * 2, 0.4, 0.32), [0, cy - 0.22, -IZ + k * IZ * 2 / 6]));
  for (let k = 0; k <= 8; k++) G.timber.push(place(box(0.32, 0.4, IZ * 2), [-IX + k * IX * 2 / 8, cy - 0.22, 0]));
  G.lacquer.push(place(box(IX * 2, 0.06, IZ * 2), [0, cy, 0]));
  // gilt bosses at the coffer centres
  for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) {
    const bs = new THREE.CylinderGeometry(0.28, 0.34, 0.07, 12); bs.translate(0, 0.035, 0); prep(bs);
    G.gold.push(place(bs, [-IX + (i + 0.5) * IX * 2 / 8, cy - 0.04, -IZ + (j + 0.5) * IZ * 2 / 6]));
  }
  // the inner rectangle closed below the clerestory (dark panelled wall above the aisle ceiling)
  {
    const y0 = F + 0.2 + COLH - 0.25, hh = cyb0 - y0;
    for (const z of [-IZ, IZ]) G.timberDark.push(place(box(IX * 2, hh, 0.3), [0, y0, z]));
    for (const x of [-IX, IX]) G.timberDark.push(place(box(0.3, hh, IZ * 2), [x, y0, 0]));
  }
  // aisle ceilings (flat planks) around the nave, under the skirt roof
  const ya0 = F + 0.2 + COLH - 0.25;
  G.lacquer.push(place(box(26.4, 0.06, 1.35), [0, ya0, 7.33]), place(box(26.4, 0.06, 1.35), [0, ya0, -7.33]), place(box(1.35, 0.06, 13.0), [12.33, ya0, 0]), place(box(1.35, 0.06, 13.0), [-12.33, ya0, 0]));

  // ---- walls
  // back wall: plaster with timber battens, between the outer columns
  G.plaster.push(place(box(26, COLH - 0.2, 0.3, { occBottom: 0.3, wea: 0.2 }), [0, F + 0.2, -BZ + 0.05]));
  colliders.push({ type: 'seg', x1: -13, z1: -BZ, x2: 13, z2: -BZ, t: 0.3 });
  for (const x of [-10.4, -5.2, 5.2, 10.4]) G.timber.push(place(box(0.2, COLH - 0.4, 0.14), [x, F + 0.3, -BZ + 0.24]));
  // lit lattice windows (shoji): side walls full height, front end bays
  const lattice = (w, h, cell = 0.52, thick = 0.07, dep = 0.1) => {
    const g = [];
    const nx = Math.max(1, Math.round(w / cell)), ny = Math.max(1, Math.round(h / (cell * 1.4)));
    for (let i = 0; i <= nx; i++) g.push(place(box(thick, h, dep), [-w / 2 + i * w / nx, 0, 0]));
    for (let j = 0; j <= ny; j++) g.push(place(box(w, thick, dep), [0, -0.0 + j * (h - thick) / ny, 0]));
    return g;
  };
  const shoji = (cx, cz, rot, w, h, y0) => {   // a lit paper panel with a timber lattice in front (inside + outside)
    const pg = place(box(w, h, 0.05), [0, 0, 0]);
    place(pg, [cx, y0, cz], rot); G.paper.push(pg);
    for (const sgn of [1, -1]) for (const g of lattice(w, h, 0.52, 0.07, 0.08)) { place(g, [0, 0, sgn * 0.07]); place(g, [cx, y0, cz], rot); G.timberDark.push(g); }
    // frame
    for (const [fw, fh, fx, fy] of [[w + 0.2, 0.14, 0, -0.07], [w + 0.2, 0.14, 0, h - 0.07], [0.14, h + 0.1, -w / 2 - 0.0, -0.05], [0.14, h + 0.1, w / 2, -0.05]]) {
      const g = box(fw, fh, 0.24); place(g, [fx, fy, 0]); place(g, [cx, y0, cz], rot); G.timber.push(g);
    }
  };
  const wallH = COLH - 0.9, wy = F + 0.2 + 0.7;
  // side walls (E/W): three bays each, dado of plaster below
  for (const sx of [-1, 1]) {
    G.plaster.push(place(box(0.3, 0.7, 16, { occBottom: 0.25 }), [sx * AX, F + 0.2, 0]));
    colliders.push({ type: 'seg', x1: sx * AX, z1: -BZ, x2: sx * AX, z2: BZ, t: 0.3 });
    for (const zc of [-5.333, 0, 5.333]) shoji(sx * AX, zc, Math.PI / 2, 5.0, wallH, wy);
  }
  // front: the two end bays closed (shoji), the three central bays open
  for (const sx of [-1, 1]) {
    G.plaster.push(place(box(5.2, 0.7, 0.3, { occBottom: 0.25 }), [sx * 10.4, F + 0.2, BZ]));
    shoji(sx * 10.4, BZ, 0, 5.0, wallH, wy);
    colliders.push({ type: 'seg', x1: sx * 7.8, z1: BZ, x2: sx * 13, z2: BZ, t: 0.3 });
  }
  // clerestory (upper tier): plaster dado + lit lattice, all four sides on the inner rectangle
  const cyb = F + 0.2 + INH - 2.5;   // base of the clerestory
  const uw = (cx, cz, rot, len) => {
    G.plaster.push((() => { const g = box(len, 0.6, 0.34); return place(g, [cx, cyb, cz], rot); })());
    const n = Math.max(1, Math.round(len / 4.1));
    for (let i = 0; i < n; i++) {
      const off = (i + 0.5) * len / n - len / 2, c = Math.cos(rot), s = Math.sin(rot);
      shoji(cx + off * c, cz - off * s, rot, len / n - 0.3, 1.6, cyb + 0.65);
    }
  };
  uw(0, -IZ, 0, IX * 2); uw(0, IZ, 0, IX * 2); uw(-IX, 0, Math.PI / 2, IZ * 2); uw(IX, 0, Math.PI / 2, IZ * 2);

  // ---- roofs
  const lowY = F + 0.2 + COLH + 0.62;
  const upY = F + 0.2 + INH + 0.15;
  const res = detail >= 2 ? 5 : detail === 1 ? 4 : 3;
  const mbL = new MeshBuilder(), fbL = new MeshBuilder();
  const low = roofSides(mbL, fbL, { a: 16.4, b: 11.4, y0: lowY, dmax: 4.9, rise: 2.55, pw: 1.35, tip: 0.5, lift: 0.8, T: 0.5, A: 0.04, course: 0.46, res, fascia: 0.36 });
  const mbU = new MeshBuilder(), fbU = new MeshBuilder();
  const upr = roofSides(mbU, fbU, { a: 14.0, b: 8.95, y0: upY, dmax: 8.95, rise: 6.4, pw: 1.75, tip: 0.6, lift: 1.1, T: 0.5, A: 0.045, course: 0.5, res, fascia: 0.4 });
  G.tile.push(fixWinding(mbL.build()), fixWinding(mbU.build()));
  G.fascia.push(fixWinding(fbL.build()), fixWinding(fbU.build()));
  // hips and ridge (verdigris bronze)
  for (const r of [low, upr]) for (const pts of r.hips) G.trim.push(taperedTube(pts.map(p => p.clone().add(V(0, 0.07, 0))), 0.25, 0.2, 8));
  const ridgeY = upY + 6.4 + 0.08, ridgeL = 14.0 - 8.95;
  G.trim.push(taperedTube([V(-ridgeL, ridgeY, 0), V(0, ridgeY + 0.02, 0), V(ridgeL, ridgeY, 0)], 0.3, 0.3, 10));
  // ridge-end finials: a gilt horn curling outward (oni-gawara, abstracted)
  for (const sx of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(V(sx * (ridgeL + 0.1 + 0.9 * Math.pow(t, 1.7)), ridgeY + 0.1 + 1.45 * Math.sin(t * Math.PI * 0.5), 0)); }
    G.gold.push(taperedTube(pts, 0.34, 0.03, 8));
    const bulb = new THREE.SphereGeometry(0.42, 14, 10); bulb.scale(1.1, 0.8, 0.8); prep(bulb); G.gold.push(place(bulb, [sx * (ridgeL + 0.05), ridgeY + 0.15, 0]));
  }
  // lower-roof / upper-wall junction band
  for (const z of [-IZ, IZ]) G.timberDark.push(place(box(IX * 2 + 0.7, 0.34, 0.5), [0, lowY + 2.55 - 0.1, z]));
  for (const x of [-IX, IX]) G.timberDark.push(place(box(0.5, 0.34, IZ * 2 + 0.7), [x, lowY + 2.55 - 0.1, 0]));
  // rafter ends under both eaves (a row of square tips) + soffit planks
  const rafters = (a, b, y, len, step) => {
    const list = [];
    for (let x = -a + 0.5; x <= a - 0.4; x += step) { list.push(place(box(0.12, 0.16, len), [x, y, b - len / 2]), place(box(0.12, 0.16, len), [x, y, -b + len / 2])); }
    for (let z = -b + 0.5; z <= b - 0.4; z += step) { list.push(place(box(len, 0.16, 0.12), [a - len / 2, y, z]), place(box(len, 0.16, 0.12), [-a + len / 2, y, z])); }
    return list;
  };
  G.timberDark.push(...rafters(16.0, 11.0, lowY - 0.46, 3.0, 0.62));
  G.timberDark.push(...rafters(13.6, 8.55, upY - 0.45, 2.6, 0.62));
  const soff = (a, b, ia, ib, y) => { const g = []; g.push(place(box(2 * a, 0.05, b - ib), [0, y, (b + ib) / 2]), place(box(2 * a, 0.05, b - ib), [0, y, -(b + ib) / 2]), place(box(a - ia, 0.05, 2 * ib), [(a + ia) / 2, y, 0]), place(box(a - ia, 0.05, 2 * ib), [-(a + ia) / 2, y, 0])); return g; };
  G.lacquer.push(...soff(16.2, 11.2, 13.1, 8.1, lowY - 0.3), ...soff(13.8, 8.75, IX + 0.1, IZ + 0.1, upY - 0.28));

  // ---- slots for wall hangings (the back wall)
  for (const sx of [-1, 1]) slots.push({ kind: 'wall', pos: [sx * 7.8, F + 2.9, -BZ + 0.22], normal: [0, 0, 1], w: 3.8, h: 3.0 });   // flank the board, never behind it

  // ---- assemble meshes
  const add = (geos, mat, name, cast = true) => { const g = merge(geos); if (!g) return null; const m = K.mesh(g, mat, { name, cast }); grp.add(m); return m; };
  add(G.stone, mats.stone, 'hall-stone');
  add(G.ink, mats.ink, 'hall-footing', false);
  add(G.timber, mats.timber, 'hall-timber');
  add(G.timberDark, mats.timberDark, 'hall-timber-dark');
  add(G.plaster, mats.plaster, 'hall-plaster');
  add(G.lacquer, mats.lacquer, 'hall-ceiling');
  add(G.tile, mats.tile, 'hall-tile');
  add(G.fascia, mats.timberDark, 'hall-fascia');
  add(G.trim, mats.trim, 'hall-trim');
  add(G.gold, mats.gold, 'hall-gilt');
  const paper = add(G.paper, mats.paper, 'hall-paper', false);

  // platform ground + colliders (edge segments leave the stair gap open)
  const stepsW = 9;
  for (const sx of [-1, 1]) colliders.push({ type: 'seg', x1: sx * stepsW / 2, z1: PZ, x2: sx * PX, z2: PZ, t: 0.1 }, { type: 'seg', x1: sx * PX, z1: PZ, x2: sx * PX, z2: -PZ, t: 0.1 });
  colliders.push({ type: 'seg', x1: -PX, z1: -PZ, x2: PX, z2: -PZ, t: 0.1 });
  const ground = (x, z) => (Math.abs(x) <= PX && Math.abs(z) <= PZ) ? F + 0.2 * 0 : 0;
  // what hides a label (core/sight.js): the plaster back wall, the paper side walls and the two closed front bays
  // (the three middle bays stand open), and the roof as two slabs: the skirt over the whole plan, the upper storey above it
  const wy0 = F + 0.2, wy1 = lowY;
  const occluders = [
    { type: 'seg', x1: -AX, z1: -BZ, x2: AX, z2: -BZ, t: 0.15, y0: wy0, y1: wy1 },
    ...[-1, 1].flatMap(sx => [
      { type: 'seg', x1: sx * AX, z1: -BZ, x2: sx * AX, z2: BZ, t: 0.15, y0: wy0, y1: wy1 },
      { type: 'seg', x1: sx * 7.8, z1: BZ, x2: sx * AX, z2: BZ, t: 0.15, y0: wy0, y1: wy1 }]),
    { type: 'seg', x1: -16.4, z1: 0, x2: 16.4, z2: 0, t: 11.4, y0: lowY, y1: lowY + 0.5 },
    { type: 'seg', x1: -IX, z1: 0, x2: IX, z2: 0, t: IZ, y0: lowY + 0.5, y1: upY + 3 },
  ];
  const part = K.part(grp, colliders, slots, ground, occluders);
  part.info = { F, AX, BZ, IX, IZ, COLH, INH, PX, PZ, stepsW, ridgeY, cy, paper };
  return part;
}

// --------------------------------------------------------------------------------------------- torii
export function buildTorii(ctx, o = {}) {
  const { K, mats } = ctx;
  const span = o.span ?? 3.9, H = o.height ?? 8.4;
  const red = [], black = [], stone = [], dark = [];
  for (const sx of [-1, 1]) {
    const col = lathe([[0.56, 0, 0.1], [0.56, 0.02], [0.535, 1.2], [0.5, H * 0.5], [0.47, H - 0.1], [0.5, H]], 20, { wea: 0.1, capTop: true });
    red.push(place(col, [sx * span, 0.35, 0]));
    const sk = lathe([[0.6, 0, 0.2], [0.6, 0.02], [0.57, 1.05], [0.57, 1.05, 0, true], [0.545, 1.12]], 20, { wea: 0.1, capTop: true });
    black.push(place(sk, [sx * span, 0.35, 0]));
    const ks = new THREE.CylinderGeometry(0.78, 0.9, 0.4, 20); ks.translate(0, 0.2, 0); prep(ks, 0.3, 0.5); stone.push(place(ks, [sx * span, 0, 0]));
  }
  const yN = 0.35 + H * 0.74, yS = 0.35 + H - 0.25;
  red.push(beamSweep([V(-span - 1.15, yN, 0), V(span + 1.15, yN, 0)], 0.5, 0.44));
  red.push(beamSweep([V(-span - 0.9, yS, 0), V(span + 0.9, yS, 0)], 0.62, 0.5));
  const path = []; for (let i = 0; i <= 24; i++) { const x = -span - 2.5 + i / 24 * (span + 2.5) * 2; const k = Math.abs(x) / (span + 2.5); path.push(V(x, yS + 0.5 + 0.8 * Math.pow(k, 3.2), 0)); }
  black.push(beamSweep(path, 1.0, 0.5, { wea: 0.2 }));
  red.push(place(box(0.34, yS - yN - 0.1, 0.42), [0, yN + 0.22, 0]));
  dark.push(place(box(1.5, 1.7, 0.1), [0, yN + 0.55, 0.3]));
  const grp = new THREE.Group();
  const add = (g, mat, name) => { const m = merge(g); if (m) grp.add(K.mesh(m, mat, { name })); };
  add(red, mats.vermilion, 'torii-red'); add(black, mats.ink, 'torii-black'); add(stone, mats.stone, 'torii-stone'); add(dark, mats.timberDark, 'torii-plaque');
  return K.part(grp, [{ type: 'circle', x: -span, z: 0, r: 0.7 }, { type: 'circle', x: span, z: 0, r: 0.7 }]);
}

// --------------------------------------------------------------------------------------------- stone lantern (toro)
export function toroGeometry(h = 2.7) {
  const stone = [], glow = [];
  const hex = (r0, r1, hh, y, occ = 0.15) => { const g = new THREE.CylinderGeometry(r1, r0, hh, 6, 1); g.rotateY(Math.PI / 6); g.translate(0, y + hh / 2, 0); return prep(g, occ, 0.4); };
  const s = h / 2.7;
  stone.push(hex(0.5 * s, 0.4 * s, 0.22 * s, 0));
  stone.push(hex(0.3 * s, 0.16 * s, 0.34 * s, 0.22 * s));            // flared foot
  stone.push(hex(0.145 * s, 0.14 * s, 0.82 * s, 0.56 * s));          // post
  const nb = new THREE.TorusGeometry(0.155 * s, 0.045 * s, 6, 6); nb.rotateX(Math.PI / 2); stone.push(place(prep(nb), [0, 1.0 * s, 0]));
  stone.push(hex(0.2 * s, 0.5 * s, 0.14 * s, 1.38 * s));             // flaring platform
  stone.push(hex(0.5 * s, 0.52 * s, 0.07 * s, 1.52 * s));
  // fire box with four lit windows
  stone.push(hex(0.33 * s, 0.33 * s, 0.1 * s, 1.59 * s));
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 3 + Math.PI / 6;
    const post = new THREE.BoxGeometry(0.1 * s, 0.4 * s, 0.1 * s); prep(post, 0.1); place(post, [Math.cos(a) * 0.3 * s, 1.74 * s, -Math.sin(a) * 0.3 * s], a); stone.push(post);
  }
  const core = new THREE.CylinderGeometry(0.255 * s, 0.255 * s, 0.38 * s, 6); core.rotateY(Math.PI / 6); core.translate(0, 1.74 * s, 0); glow.push(prep(core));
  stone.push(hex(0.4 * s, 0.4 * s, 0.07 * s, 1.93 * s));
  // roof: six-sided with upturned eaves, then a jewel
  const rf = new Profile(0.0, 0, 3); rf.to(0.78 * s, 0).up(0.05 * s).to(0.66 * s, 0.15 * s).to(0.2 * s, 0.4 * s).to(0.07 * s, 0.5 * s);
  const roof = lathe(rf, 6, { wea: 0.3, capBottom: true }); roof.rotateY(Math.PI / 6); place(roof, [0, 2.0 * s, 0]); stone.push(roof);
  const jw = new THREE.SphereGeometry(0.1 * s, 10, 8); jw.scale(1, 1.3, 1); stone.push(place(prep(jw), [0, 2.55 * s, 0]));
  stone.push(place(prep(new THREE.CylinderGeometry(0.03 * s, 0.1 * s, 0.1 * s, 6)), [0, 2.48 * s, 0]));
  return { stone: merge(stone), glow: merge(glow), h };
}

// --------------------------------------------------------------------------------------------- courtyard wall (plaster, timber posts, tiled cap)
export function wallGeometry(len, o = {}) {
  const H = o.height ?? 4.3, plaster = [], timber = [], tile = [], stone = [];
  stone.push(place(box(len, 0.6, 1.2, { occBottom: 0.4, wea: 0.6 }), [0, 0, 0]));
  plaster.push(place(box(len, H - 0.6, 0.86, { occBottom: 0.25, wea: 0.5 }), [0, 0.6, 0]));
  const n = Math.max(1, Math.round(len / 5.0));
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + i * len / n;
    timber.push(place(box(0.42, H - 0.55, 1.0), [x, 0.6, 0]));
  }
  timber.push(place(box(len, 0.34, 1.02), [0, H - 0.8, 0]), place(box(len, 0.24, 1.02), [0, 0.7, 0]));
  // tiled cap: a low gable with a dark ridge
  const prof = [[-0.92, 0], [0.92, 0], [0.92, 0.2], [0.55, 0.42, 0, true], [0.0, 0.78], [-0.55, 0.42, 0, true], [-0.92, 0.2], [-0.92, 0]];
  const cap = sweepLine(prof.map(p => [p[0], p[1], p[2] || 0, p[3] || false]), len, { wea: 0.5 });
  tile.push(place(cap, [0, H - 0.1, 0]));
  return { plaster: merge(plaster), timber: merge(timber), tile: merge(tile), stone: merge(stone) };
}

// --------------------------------------------------------------------------------------------- rocks
export function rockGeometry(r, seed) {
  const rnd = mulberry32(seed), g = ico(4);
  const p = g.attributes.position, ph = [rnd() * 9, rnd() * 9, rnd() * 9];
  const sx = 0.8 + rnd() * 0.5, sz = 0.8 + rnd() * 0.5;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.18 * Math.sin(x * 3.1 + ph[0]) * Math.cos(z * 2.7 + ph[1]) + 0.1 * Math.sin(y * 5 + x * 4 + ph[2]) + 0.05 * Math.sin(x * 11 + z * 9);
    x *= n * sx * r; z *= n * sz * r; y = (y < 0 ? y * 0.35 : y * 0.95) * n * r;
    p.setXYZ(i, x, y + r * 0.2, z);
  }
  g.computeVertexNormals(); prep(g, 0, 0.3); groundOcc(g, 0, r * 0.4, 0.5);
  return g;
}

// --------------------------------------------------------------------------------------------- maple trees
export function mapleGeometry(seed, H = 7, lod = 2) {
  const rnd = mulberry32(seed), bark = [], leaves = [];
  const lean = (rnd() - 0.5) * 0.9, lean2 = (rnd() - 0.5) * 0.9;
  const trunkPts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; trunkPts.push(V(Math.sin(t * 3 + seed) * 0.18 + lean * t * t, t * H * 0.4, Math.cos(t * 2.4 + seed) * 0.15 + lean2 * t * t)); }
  bark.push(taperedTube(trunkPts, 0.26, 0.15, 7, { rough: 0.08, occ: 0.1, wea: 0.2 }));
  const top = trunkPts[trunkPts.length - 1];
  const limbs = 5 + Math.floor(rnd() * 3);
  const base = ico(lod);
  const pad = (c, rx, ry) => {
    const g = base.clone(), p = g.attributes.position, ph = [rnd() * 9, rnd() * 9];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 1 + 0.16 * Math.sin(x * 4.4 + ph[0]) * Math.sin(z * 3.9 + y * 3 + ph[1]) + 0.07 * Math.sin(x * 11 + z * 9 + ph[0]);
      p.setXYZ(i, c.x + x * rx * n, c.y + (y < 0 ? y * 0.55 : y * 0.95) * ry * n, c.z + z * rx * n);
    }
    g.computeVertexNormals(); prep(g, 0, 0); const o = g.attributes.aOcc;
    for (let i = 0; i < p.count; i++) o.setX(i, 0.55 * Math.max(0, 1 - (p.getY(i) - c.y + ry) / (ry * 1.5)));
    leaves.push(g);
  };
  const cluster = (c, rx, ry) => {
    pad(c, rx, ry);
    const sat = lod >= 2 ? 4 : 3;
    for (let k = 0; k < sat; k++) { const a = rnd() * TAU, d = rx * (0.55 + rnd() * 0.3); pad(V(c.x + Math.cos(a) * d, c.y - ry * 0.1 + (rnd() - 0.4) * ry * 0.5, c.z + Math.sin(a) * d), rx * (0.42 + rnd() * 0.18), ry * (0.5 + rnd() * 0.2)); }
  };
  for (let k = 0; k < limbs; k++) {
    const a = k / limbs * TAU + rnd() * 0.6, spread = H * (0.28 + rnd() * 0.22), up = H * (0.14 + rnd() * 0.3);
    const end = V(top.x + Math.cos(a) * spread, top.y + up, top.z + Math.sin(a) * spread);
    const mid = V(top.x + Math.cos(a) * spread * 0.45, top.y + up * 0.35 + 0.3, top.z + Math.sin(a) * spread * 0.45);
    bark.push(taperedTube([top.clone(), mid, end], 0.12, 0.035, 5, { occ: 0.1 }));
    cluster(end.clone().add(V(0, 0.35, 0)), H * (0.2 + rnd() * 0.08), H * (0.105 + rnd() * 0.035));
    if (rnd() < 0.7) cluster(end.clone().lerp(top, 0.4).add(V(0, 0.8, 0)), H * 0.18, H * 0.09);
  }
  cluster(top.clone().add(V(0, H * 0.3, 0)), H * 0.22, H * 0.12);
  return { bark: merge(bark), leaves: merge(leaves), H };
}

// --------------------------------------------------------------------------------------------- operatives and pieces
/** A robed figure (faces +Z): robe lathe, folded sleeves, obi, hat and a faintly glowing eye slit.  Heights vary by seed. */
export function operativeGeometry(seed = 1) {
  const rnd = mulberry32(seed * 7919 + 3), k = 0.95 + rnd() * 0.1;
  const robe = [], dark = [], glow = [];
  const rb = lathe([[0.37, 0.02, 0.3], [0.36, 0.3], [0.3, 0.66], [0.215, 0.99], [0.2, 1.13], [0.23, 1.33], [0.2, 1.46], [0.08, 1.53], [0.075, 1.58]], 24, { capTop: true, capBottom: true });
  robe.push(rb);
  // folded sleeves across the belly + shoulders
  const arm = new THREE.CylinderGeometry(0.1, 0.12, 0.66, 12); arm.rotateZ(Math.PI / 2); prep(arm, 0.1); robe.push(place(arm, [0, 1.12, 0.2]));
  for (const sx of [-1, 1]) { const ua = new THREE.CylinderGeometry(0.1, 0.13, 0.46, 12); ua.translate(0, -0.23, 0); ua.rotateX(-0.45); ua.rotateZ(sx * 0.12); prep(ua, 0.1); robe.push(place(ua, [sx * 0.23, 1.4, 0.0])); }
  const obi = new THREE.TorusGeometry(0.222, 0.04, 8, 28); obi.rotateX(Math.PI / 2); dark.push(place(prep(obi), [0, 0.99, 0]));
  const head = new THREE.SphereGeometry(0.108, 16, 12); head.scale(0.94, 1.08, 1); dark.push(place(prep(head), [0, 1.63, 0]));
  const hat = lathe([[0.0, 0.0], [0.4, -0.02, 0, true], [0.41, 0.0], [0.3, 0.07], [0.12, 0.17], [0.0, 0.2]], 28, {});
  dark.push(place(hat, [0, 1.7, 0]));
  const slit = new THREE.BoxGeometry(0.15, 0.02, 0.012); glow.push(place(prep(slit), [0, 1.635, 0.108]));
  const all = { robe: merge(robe), dark: merge(dark), glow: merge(glow) };
  for (const g of Object.values(all)) g.scale(1, k, 1);
  return all;
}

export function pieceGeometry(tall = 1) {
  const base = [], body = [], gem = [];
  const hex = (r0, r1, hh, y) => { const g = new THREE.CylinderGeometry(r1, r0, hh, 6, 1); g.translate(0, y + hh / 2, 0); return prep(g, 0.1, 0); };
  base.push(hex(0.2, 0.17, 0.04, 0), hex(0.15, 0.12, 0.09 * tall, 0.04));
  const rr = new THREE.TorusGeometry(0.13, 0.014, 6, 6); rr.rotateX(Math.PI / 2); base.push(place(prep(rr), [0, 0.04 + 0.09 * tall, 0]));
  const y0 = 0.04 + 0.09 * tall;
  gem.push(place(prep(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.085, 0.045), new THREE.Vector2(0.085, 0.12 * tall + 0.02), new THREE.Vector2(0, 0.25 * tall + 0.06)], 6)), [0, y0, 0]));
  return { base: merge(base), gem: merge(gem), top: y0 + 0.25 * tall + 0.06 };
}

// --------------------------------------------------------------------------------------------- gravel with raked lines (kit material + a small patch)
/** centers: [[x, z, r]] stones the rake flows around; the rest of the yard is raked in straight lines along X. */
export function rakeMaterial(M, { color = 0xb09e82, centers = [], ringW = 3.4 } = {}) {
  const key = 'wr-' + centers.map(c => c.join(',')).join(';');
  const m = M.get('travertine', { color, scale: 6.5, roughness: 1, bump: 1.7, rake: key });
  if (m.userData.raked) return m;
  m.userData.raked = true;
  const prev = m.onBeforeCompile;
  const arr = []; for (let i = 0; i < 8; i++) { const c = centers[i] || [1e4, 1e4, 0]; arr.push(new THREE.Vector3(c[0], c[1], c[2])); }
  m.onBeforeCompile = (sh) => {
    prev(sh);
    sh.uniforms.uRake = { value: arr };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRake[8];')
      .replace('ldCav = cav;', `
        {
          vec2 q = vWPos.xz; float dmin = 1e5; vec2 cdir = vec2( 1.0, 0.0 );
          for ( int i = 0; i < 8; i++ ){ vec3 c = uRake[i]; vec2 dv = q - c.xy; float dl = length( dv ); float d = dl - c.z; if ( d < dmin ){ dmin = d; cdir = dv / max( dl, 1e-3 ); } }
          float inRing = 1.0 - smoothstep( ${ringW.toFixed(2)} - 0.5, ${ringW.toFixed(2)}, dmin );
          float lam = 0.19;
          float coord = mix( q.y / lam, dmin / lam, inRing );
          vec2 gd = normalize( mix( vec2( 0.0, 1.0 ), cdir, inRing ) + 1e-4 );
          float k = smoothstep( 0.05, 0.45, dmin );
          float aa = 1.0 - smoothstep( 0.1, 0.4, fwidth( coord ) );
          float s = sin( coord * 6.2831853 ), cs = cos( coord * 6.2831853 );
          grad += vec3( gd.x, 0.0, gd.y ) * cs * 0.5 * k * aa;
          diffuseColor.rgb *= 1.0 + ( s * 0.05 - 0.02 ) * k * aa;
          bump = max( bump, 0.4 );
        }
        ldCav = cav;`);
  };
  m.customProgramCacheKey = () => 'wr-rake-v1';
  m.needsUpdate = true;
  return m;
}

// --------------------------------------------------------------------------------------------- live effects
const TABLE_VS = 'varying vec2 vP; varying vec3 vW; void main(){ vP = position.xz; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const TABLE_FS = /* glsl */`
uniform float uTime, uState, uR; uniform vec3 uTint; uniform sampler2D uNoiseA;
uniform vec3 uTP[16]; uniform vec3 uTC[16]; uniform int uN;
varying vec2 vP; varying vec3 vW;
float ln( float d, float w ){ float aa = fwidth( d ) * 1.1 + 1e-4; return 1.0 - smoothstep( w * 0.5, w * 0.5 + aa, abs( d ) ); }
void main(){
  float r = length( vP ), ang = atan( vP.y, vP.x );
  vec3 col = vec3( 0.010, 0.008, 0.012 );
  // light from beneath: a broad ember glow that breathes, brighter when the room is engaged
  float nz = texture2D( uNoiseA, vP * 0.09 + uTime * 0.004 ).r;
  float under = ( 0.16 + 0.55 * uState ) * ( 0.45 + 0.55 * smoothstep( uR, 0.0, r ) ) * ( 0.75 + 0.5 * nz );
  col += uTint * under * mix( 0.62, 0.22, uState );
  // inset grid, rings and eight-fold spokes: the board of a game older than anyone present
  vec2 g = abs( fract( vP / 0.4 + 0.5 ) - 0.5 ) * 0.4;
  float grid = max( ln( g.x, 0.008 ), ln( g.y, 0.008 ) ) * smoothstep( uR - 0.1, uR - 0.45, r );
  float rings = 0.0; for ( int i = 1; i < 5; i++ ) rings = max( rings, ln( r - float( i ) * uR * 0.2, 0.014 ) );
  float sp = abs( fract( ang / 6.2831853 * 16.0 + 0.5 ) - 0.5 ) * r * 6.2831853 / 16.0;
  float spokes = ln( sp, 0.01 ) * smoothstep( 0.35, 0.6, r ) * smoothstep( uR - 0.1, uR - 0.5, r );
  // an ink-brush enso with a gap: breath of the room at rest
  float ea = mod( ang + 2.1, 6.2831853 ); float eg = smoothstep( 0.0, 0.6, ea ) * smoothstep( 6.2831853, 5.5, ea );
  float ew = 0.05 + 0.07 * ea / 6.2831853 + 0.02 * ( nz - 0.5 );
  float enso = ( 1.0 - smoothstep( ew * 0.5, ew * 0.5 + 0.02, abs( r - uR * 0.43 ) ) ) * eg;
  float lineK = 0.24 + 0.1 * uState;
  col += uTint * ( grid * 0.55 + rings * 0.9 + spokes * 0.5 ) * lineK * 2.0;
  col += vec3( 0.55, 0.38, 0.22 ) * enso * ( 0.2 + 0.06 * sin( uTime * 0.4 ) ) * ( 1.0 - 0.5 * uState );
  // bronze rim fall-off
  col *= smoothstep( uR, uR - 0.06, r );
  // pools of light under each piece
  for ( int i = 0; i < 16; i++ ){
    if ( i >= uN ) break;
    vec2 d = vP - uTP[i].xy; float dd = dot( d, d ), rr = uTP[i].z;
    col += uTC[i] * ( exp( - dd / ( rr * rr ) ) * 0.55 + ln( length( d ) - rr * 1.9, 0.02 ) * ( 0.5 + 0.5 * sin( uTime * 1.6 + float( i ) ) ) );
  }
  // glass: a cold sheen of the sky skimming the surface
  vec3 v = normalize( cameraPosition - vW );
  float fres = pow( 1.0 - clamp( v.y, 0.0, 1.0 ), 4.0 );
  col += vec3( 0.5, 0.25, 0.2 ) * fres * 0.22 * smoothstep( uR, 0.2, r );
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
}`;
export function makeTableGlass(M, R) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uState: { value: 0 }, uR: { value: R }, uTint: { value: new THREE.Color(0xff7a3a) }, uNoiseA: { value: M.noise.A },
      uTP: { value: Array.from({ length: 16 }, () => new THREE.Vector3(0, 0, 0.3)) }, uTC: { value: Array.from({ length: 16 }, () => new THREE.Vector3()) }, uN: { value: 0 } },
    vertexShader: TABLE_VS, fragmentShader: TABLE_FS, fog: false,
  });
  const geo = new THREE.CircleGeometry(R, 96); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat); mesh.userData.noAO = true;
  return { mesh, mat };
}

/** Petals: soft elliptical sprites falling and swaying in a box around the yard (all motion on the GPU). */
export function makePetals(engine, { count = 900, area = [90, 70], cx = 0, cz = 0, h = 16, fx = 1 } = {}) {
  const n = Math.max(40, Math.round(count * fx)), rnd = mulberry32(777);
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { pos.set([cx + (rnd() - 0.5) * area[0], rnd() * h, cz + (rnd() - 0.5) * area[1]], i * 3); seed.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const uni = { uTime: { value: 0 }, uH: { value: h }, uScale: { value: 800 }, uCam: { value: new THREE.Vector3() }, fogColor: { value: new THREE.Color() }, fogNear: { value: 0 }, fogFar: { value: 0 }, fogSunP: fogSunUniform };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, fog: true, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uH, uScale; varying vec4 vS; varying float vA;
      #include <fog_pars_vertex>
      void main(){
        vec3 p = position; float t = uTime;
        float fall = 0.35 + aSeed.x * 0.5;
        p.y = mod( p.y - t * fall, uH );
        p.x += sin( t * ( 0.4 + aSeed.y ) + aSeed.z * 40.0 ) * 0.9 + t * 0.35;   // a slow drift across the yard
        p.z += cos( t * ( 0.3 + aSeed.w ) + aSeed.y * 30.0 ) * 0.7;
        p.x = mod( p.x + 60.0, 120.0 ) - 60.0;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        float sz = ( 0.09 + aSeed.w * 0.06 );
        gl_PointSize = clamp( sz * uScale / - mv.z, 1.5, 14.0 );
        vA = smoothstep( 0.0, 0.8, p.y ) * smoothstep( uH, uH - 3.0, p.y ) * min( 1.0, sz * uScale / - mv.z * 0.8 );
        vS = aSeed;
        #ifdef USE_FOG
          vFogDepth = - mv.z; vFogWorld = ( mv.xyz - viewMatrix[3].xyz ) * mat3( viewMatrix );
        #endif
      }`,
    fragmentShader: /* glsl */`
      varying vec4 vS; varying float vA;
      #include <fog_pars_fragment>
      void main(){
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float a = vS.x * 6.283 + vS.z * 3.0; float ca = cos( a ), sa = sin( a );
        vec2 q = vec2( ca * c.x + sa * c.y, - sa * c.x + ca * c.y );
        float d = length( vec2( q.x * 0.8, q.y * 1.6 ) );
        float m = 1.0 - smoothstep( 0.55, 1.0, d );
        vec3 col = mix( vec3( 0.95, 0.42, 0.45 ), vec3( 0.85, 0.16, 0.12 ), vS.y ) * mix( 0.8, 1.35, vS.w );
        gl_FragColor = vec4( col * 0.8, m * vA * 0.95 );
        #include <fog_fragment>
      }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 7; pts.userData.noAO = true;
  pts.userData.update = (t, camera, fog) => {
    uni.uTime.value = t;
    const h = engine.renderHeight || engine.renderer.domElement.height || 900;
    uni.uScale.value = h * 0.5 / Math.tan(THREE.MathUtils.degToRad((camera?.fov ?? 60) / 2));
    if (fog) { uni.fogColor.value.copy(fog.color); uni.fogNear.value = fog.near; uni.fogFar.value = fog.far; }
  };
  return pts;
}

/** Findings as flares: soft additive points rising from each target and fading.  Slots are set with setFlares(). */
export function makeFlares(engine, max = 96) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), par = new Float32Array(max * 4);   // par: size, speed, phase, flag
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); g.setAttribute('aPar', new THREE.BufferAttribute(par, 4));
  g.setDrawRange(0, 0);
  const uni = { uTime: { value: 0 }, uScale: { value: 800 }, uMap: { value: softDisc(64) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute vec3 aColor; attribute vec4 aPar; uniform float uTime, uScale; varying vec3 vC; varying float vA;
      void main(){
        vec3 p = position; float cyc = fract( uTime * aPar.y * 0.12 + aPar.z );
        p.y += cyc * ( 0.9 + aPar.w * 1.2 );
        p.x += sin( uTime * 1.3 + aPar.z * 20.0 ) * 0.04 * cyc;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        float life = sin( cyc * 3.14159 ); float tw = 0.75 + 0.25 * sin( uTime * 7.0 + aPar.z * 50.0 );
        float sz = aPar.x * ( 0.5 + 0.8 * life ) * ( 1.0 + aPar.w * 0.4 );
        gl_PointSize = clamp( sz * uScale / - mv.z, 2.0, 70.0 );
        vA = life * tw; vC = aColor * ( 1.0 + 0.5 * aPar.w );
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'uniform sampler2D uMap; varying vec3 vC; varying float vA; void main(){ float a = texture2D( uMap, gl_PointCoord ).a; gl_FragColor = vec4( vC * a * vA * 1.2, 1.0 ); }',
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 13; pts.userData.noAO = true;
  pts.userData.set = (list) => {
    const k = Math.min(max, list.length);
    for (let i = 0; i < k; i++) {
      const f = list[i];
      pos.set([f.x, f.y, f.z], i * 3); col.set([f.color.r, f.color.g, f.color.b], i * 3); par.set([f.size, f.speed, f.phase, f.flag ? 1 : 0], i * 4);
    }
    g.setDrawRange(0, k); g.attributes.position.needsUpdate = g.attributes.aColor.needsUpdate = g.attributes.aPar.needsUpdate = true;
  };
  pts.userData.update = (t, camera) => {
    uni.uTime.value = t;
    const h = engine.renderHeight || engine.renderer.domElement.height || 900;
    uni.uScale.value = h * 0.5 / Math.tan(THREE.MathUtils.degToRad((camera?.fov ?? 60) / 2));
  };
  return pts;
}

/** A thin arc of light from an operative's station to a target piece, with dashes flowing toward the target. */
export function makeTaskLine(from, to, color, lift = 0.55) {
  const mid = from.clone().lerp(to, 0.5); mid.y += lift + from.distanceTo(to) * 0.12;
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  const geo = new THREE.TubeGeometry(curve, 48, 0.012, 5, false);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform float uTime; uniform vec3 uC; varying vec2 vUv; void main(){ float d = fract( vUv.x * 14.0 - uTime * 0.7 ); float a = 0.25 + 0.75 * smoothstep( 0.0, 0.5, d ) * smoothstep( 1.0, 0.55, d ); a *= smoothstep( 0.0, 0.06, vUv.x ) * smoothstep( 1.0, 0.94, vUv.x ); gl_FragColor = vec4( uC * a * 1.5, 1.0 ); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 12; m.frustumCulled = false; m.userData.noAO = true;
  return m;
}
