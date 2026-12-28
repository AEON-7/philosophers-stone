// Parts for the Sanctum (a persona's temple), written to the kit's Part contract so they can be
// promoted into the kit later:
//   sanctumHall   Pantheon-type rotunda whose drum is carved with round-headed exedra chapels (apses)
//   chapelApse    the lining of one chapel: alabaster walls on a nero dado, lapis conch with gilt ribs,
//                 barrel vault, archivolt, impost course, raised polished floor
//   motifDressing the discipline's furnishing inside a chapel (library, forge, garden, observatory…)
//   personaFigure a robed, statue-like figure in the persona's colours
//   banner        a hanging velvet banner on a gilt rod
// All local frames: y = 0 is the floor the Part stands on.
import { THREE } from '../core/engine.js';
import { MeshBuilder, Profile, lathe, sweepLine, merge, place, prep, box, cyl, groundOcc, setWeather, fixWinding, TAU, mulberry32 } from '../core/geo.js';
import { mergeVertices } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';

const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

/** A faceted, broken rock (unit size, base near y = -0.8): shared vertices jittered, then split for flat facets. */
export function rockGeo(rnd, { detail = 1, squash = 0.8, rough = 0.45 } = {}) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, sx = 0.8 + rnd() * 0.4, sz = 0.8 + rnd() * 0.4;
  // a few cleaving planes give it broken faces; per-vertex jitter breaks the regularity
  const planes = []; for (let k = 0; k < 3; k++) { const n = new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.6, rnd() - 0.5).normalize(); planes.push([n, 0.55 + rnd() * 0.3]); }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).multiplyScalar(1 - rough * 0.5 + rnd() * rough);
    for (const [n, d] of planes) { const e = v.dot(n) - d; if (e > 0) v.addScaledVector(n, -e); }
    p.setXYZ(i, v.x * sx, Math.max(-0.8, v.y * squash), v.z * sz);
  }
  g = g.toNonIndexed(); g.computeVertexNormals();
  return groundOcc(prep(g), -0.8, 0.7, 0.5);
}

// ====================================================================== the hall
/**
 * opts: radius (interior Ri), thickness, floorY, springY, domeHeight, oculus, extBase, podiumSteps, podiumApron,
 *       columns {count, radius, height, order, capital}, door {width, height} (at +Z),
 *       chapels [{angle, width, height, depth}] (exedrae cut into the drum, centred on bays),
 *       statueNiches (true: fill the remaining bays with aedicule niches), mirror, detail, floorPattern
 * Part extras: info { Ri, Ro, F, spring, domeTop, oculusTop, podiumR, columns, door, chapels, niches, chord(angle,width) }
 */
export function sanctumHall(K, M, o = {}) {
  const Ri = o.radius ?? 15, T = o.thickness ?? 6.5, Ro = Ri + T, F = o.floorY ?? 1.5;
  const spring = o.springY ?? Ri * 0.92, dh = o.domeHeight ?? Ri * 1.08, extBase = o.extBase ?? 2.4;
  const col = { count: 16, radius: Ri - 4.6, height: Ri * 0.62, order: 'corinthian', capital: 'gold', ...(o.columns || {}) };
  const door = { angle: Math.PI / 2, width: 5.2, height: 9, ...(o.door || {}) };
  const chapels = (o.chapels || []).map(c => ({ ...c }));
  const N = col.count;
  const grp = new THREE.Group(); const colliders = []; const slots = [];
  const add = (p, y = 0) => { p.object.position.y += y; p.object.updateMatrix(); grp.add(p.object); slots.push(...(p.slots || []).map(s => ({ ...s, pos: [s.pos[0], s.pos[1] + y, s.pos[2]] }))); return p; };

  // statue niches in the bays left free by the door and the chapels
  const niches = [];
  if (o.statueNiches !== false) {
    for (let i = 0; i < N; i++) {
      const a = i * TAU / N;
      const near = (b, w) => Math.abs(wrapA(a - b)) < Math.asin(Math.min(0.99, (w / 2 + 1.6) / Ri));
      if (near(door.angle, door.width) || chapels.some(c => near(c.angle, c.width))) continue;
      niches.push({ angle: a, width: 2.3, height: Math.min(4.6, spring * 0.36), sill: 0.95, depth: 1.05 });
    }
  }
  // podium
  const apron = o.podiumApron ?? 4, nSteps = o.podiumSteps ?? 6, rise = F / nSteps, run = 0.42;
  const pr = Ro + apron;
  const pod = new Profile(pr + nSteps * run, 0, 2);
  for (let k = 0; k < nSteps; k++) { pod.up(rise, k === 0 ? 0.35 : 0.12); pod.out(-run); }
  pod.to(Ri + 0.2, F);
  add(K.part(K.mesh(lathe(pod, 192, { wea: 0.5 }), 'paving', { name: 'podium' })));
  // interior floor: polished nero with the Seed-of-Life inlay, stylobate ring under the colonnade
  const floorPart = K.floor({ radius: Ri + 0.15, y: F + 0.002, pattern: { seed: 3.1, sectileIn: col.radius * 0.5, sectileOut: col.radius * 0.84, cells: 24, styIn: col.radius - 0.85, styOut: col.radius + 0.85, slabs: N * 2, ringStep: 1.6, inlay: 0.7, ...(o.floorPattern || {}) }, mirror: o.mirror, segs: 160 });
  add(floorPart);
  // main threshold: it laps 0.3 m onto the polished floor (top F + 0.002), so it stands 4 mm proud of it; flush, the
  // two surfaces z-fought along the door
  { const ax = [Math.cos(door.angle), Math.sin(door.angle)]; const L = T + 0.6; const b = box(door.width + 0.02, 0.05, L); place(b, [ax[0] * (Ri + L / 2 - 0.3), F - 0.044, ax[1] * (Ri + L / 2 - 0.3)], -door.angle + Math.PI / 2); add(K.part(K.mesh(b, 'paving', { cast: false }))); }
  // drum: main door through the wall; chapels and statue niches cut into its inner face
  const cuts = [...chapels.map(c => ({ angle: c.angle, width: c.width, height: c.height, sill: 0, depth: c.depth })), ...niches];
  const wallStone = o.wallStone || M.get('travertine', { tint: 0xb4a898, ashlar: { radial: true, course: 1.1, block: 2.4, joint: 0.003, strength: 0.35 } });
  const drum = K.drum({ radius: Ri, thickness: T, height: spring + extBase, doors: [door], niches: cuts, detail: o.detail, stone: wallStone,
    outerStone: o.outerStone || M.get('travertine', { ashlar: { radial: true, course: 0.9, block: 2.2, joint: 0.005, strength: 0.5 } }) });
  // the drum's niche slots: keep only the statue niches (chapels supply their own)
  drum.slots = drum.slots.slice(chapels.length);
  add(drum, F);
  // moldings
  const openings = [door, ...chapels];
  const gapArcs = (R, list, margin = 0.02) => {
    const gaps = list.map(d => { const h = Math.asin(Math.min(0.99, d.width / 2 / R)) + margin; return [d.angle - h, d.angle + h]; }).sort((a, b) => a[0] - b[0]);
    if (!gaps.length) return null;
    const arcs = []; for (let k = 0; k < gaps.length; k++) { const a0 = gaps[k][1], a1 = gaps[(k + 1) % gaps.length][0] + (k === gaps.length - 1 ? TAU : 0); arcs.push([a0, a1]); }
    return arcs;
  };
  const pIn = new Profile(Ri, 0, 3); pIn.to(Ri - 0.12, 0).up(0.22, 0.4).cyma(0.08, 0.1, true).to(Ri, pIn.y);
  add(K.ringMolding(pIn.pts, { arcs: gapArcs(Ri, openings), stone: 'travertine' }), F);
  const cor = new Profile(Ri, -1.0, 4); cor.to(Ri - 0.05, -1.0).up(0.3).out(-0.04).up(0.25).ovolo(0.12, -0.12).up(0.08).out(-0.35).up(0.18).cyma(0.12, -0.1).to(Ri, cor.y);
  add(K.ringMolding(cor.pts, { stone: 'alabaster', segs: 192 }), F + spring);
  const attic0 = col.height * 1.2 + 0.05, atticH = spring - 1.0 - attic0;
  if (atticH > 0.6) {
    const geos = [];
    for (let i = 0; i < N * 2; i++) { const a = (i + 0.5) * TAU / (N * 2); const b = box(0.62, atticH, 0.16); place(b, [Math.cos(a) * (Ri - 0.06), attic0, Math.sin(a) * (Ri - 0.06)], -a + Math.PI / 2); geos.push(b); }
    add(K.part(K.mesh(merge(geos), 'travertine')), F);
    const ab = new Profile(Ri, attic0 - 0.25, 3); ab.to(Ri - 0.2, ab.y).up(0.25).cyma(0.1, 0.15).to(Ri, ab.y);
    add(K.ringMolding(ab.pts, { stone: 'travertine', segs: 192 }), F);
  }
  if (niches.length) {
    const geos = [];
    for (const n of niches) {
      const ax = new THREE.Vector3(Math.cos(n.angle), 0, Math.sin(n.angle)), tg = new THREE.Vector3(-Math.sin(n.angle), 0, Math.cos(n.angle));
      const hw = n.width / 2 + 0.28, d = Math.sqrt(Ri * Ri - hw * hw) - 0.12;
      for (const s of [-1, 1]) { const b = box(0.34, n.sill + n.height + 0.1, 0.28); const c = ax.clone().multiplyScalar(d).addScaledVector(tg, s * hw); place(b, [c.x, 0, c.z], -n.angle + Math.PI / 2); geos.push(b); }
      const top = n.sill + n.height + 0.1, L = n.width + 1.0;
      const lint = sweepLine(new Profile(0.0, 0, 3).to(0.18, 0).up(0.3).ovolo(0.08, 0.08).up(0.06).out(0.06).up(0.1).to(-0.15, 0.54).to(-0.15, 0).pts.map(p => [p[0], p[1], p[2], p[3]]), L);
      const c = ax.clone().multiplyScalar(d + 0.02); place(lint, [c.x, top, c.z], -n.angle - Math.PI / 2); geos.push(lint);
      const tri = new THREE.Shape(); tri.moveTo(-L / 2, 0); tri.lineTo(L / 2, 0); tri.lineTo(0, 0.6); tri.lineTo(-L / 2, 0);
      const pg = new THREE.ExtrudeGeometry(tri, { depth: 0.32, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }); prep(pg);
      pg.translate(0, 0, -0.16); place(pg, [c.x, top + 0.54, c.z], -n.angle - Math.PI / 2); geos.push(pg);
    }
    add(K.part(K.mesh(merge(geos), 'travertine')), F);
  }
  // inner colonnade (columns on the bay boundaries, so every chapel opens between two of them)
  const ring = K.colonnadeRing({ ...col, phase: Math.PI / N, detail: o.detail, stone: col.stone || 'travertine', entStone: 'travertine' });
  add(ring, F);
  // dome
  const dome = K.dome({ radius: Ri, height: dh, springY: spring, oculus: o.oculus ?? Ri * 0.19, wall: T, extBase, drumOuter: Ro, rings: o.rings ?? 5, coffers: o.coffers ?? (N === 12 ? 24 : 28), detail: o.detail, ribStone: 'alabaster',
    outer: o.domeStone || M.get('travertine', { tint: 0xe8e2da, ashlar: { radial: true, course: 0.95, block: 2.3, joint: 0.006, strength: 0.55 } }) });
  add(dome, F);
  // exterior moldings
  const eb = new Profile(Ro + 0.45, 0, 3); eb.up(0.35, 0.3).cyma(0.18, -0.2, true).up(0.12).to(Ro, eb.y);
  add(K.ringMolding(eb.pts, { arcs: gapArcs(Ro, [door]), stone: 'travertine', wea: 1 }), F);
  const strY = spring * 0.72;
  const st = new Profile(Ro, strY - 0.4, 3); st.out(0.12).up(0.2).ovolo(0.15, 0.18).up(0.15).to(Ro, st.y);
  add(K.ringMolding(st.pts, { stone: 'travertine', wea: 1, segs: 192 }), F);
  const tc = new Profile(Ro, spring + extBase - 1.4, 4); tc.out(0.1).up(0.5).out(0.08).up(0.3).ovolo(0.12, 0.15).up(0.1).out(0.5).up(0.24).cyma(0.18, 0.16).up(0.05).to(Ro - 0.3, tc.y);
  add(K.ringMolding(tc.pts, { stone: 'travertine', wea: 1, segs: 192 }), F);

  // colliders: inner face open at the door and every chapel mouth, outer face open at the door only
  const gapsOf = (R, list, inset) => list.map(d => { const h = Math.max(0.01, Math.asin(Math.min(0.99, (d.width / 2 - inset) / R))); return [d.angle - h, d.angle + h]; });
  colliders.push({ type: 'ring', x: 0, z: 0, r: Ri, t: 0.5, gaps: gapsOf(Ri, openings, 0.15) });
  colliders.push({ type: 'ring', x: 0, z: 0, r: Ro, t: 0.5, gaps: gapsOf(Ro, [door], 0.1) });
  // door passage jambs (between the two faces)
  { const ax = [Math.cos(door.angle), Math.sin(door.angle)], tg = [-Math.sin(door.angle), Math.cos(door.angle)], hw = door.width / 2 + 0.25;
    for (const s of [-1, 1]) colliders.push({ type: 'seg', x1: ax[0] * Ri + tg[0] * s * hw, z1: ax[1] * Ri + tg[1] * s * hw, x2: ax[0] * Ro + tg[0] * s * hw, z2: ax[1] * Ro + tg[1] * s * hw, t: 0.25 }); }
  colliders.push(...ring.colliders);
  const ground = (x, z) => { const r = Math.hypot(x, z); if (r < Ro + apron) return F; const k = Math.floor((pr + nSteps * run - r) / run); return Math.max(0, Math.min(nSteps, k)) * rise; };
  // sight: the drum in two bands. The inner one is as deep as the chapels and opens at each of them (up to its
  // arch) and at the door; behind them the wall is whole but for the door. Above both, the dome's shell.
  const top = F + spring + extBase, doorGap = { angle: door.angle, width: door.width, top: F + door.height };
  const cd = Math.min(T - 0.4, chapels.reduce((m, c) => Math.max(m, c.depth || 0), 0));
  const occluders = cd > 0.2
    ? [{ type: 'ring', x: 0, z: 0, r: Ri + cd / 2, t: cd / 2, y0: 0, y1: top, doors: [doorGap, ...chapels.map(c => ({ angle: c.angle, width: c.width, top: F + c.height }))] },
       { type: 'ring', x: 0, z: 0, r: (Ri + cd + Ro) / 2, t: (Ro - Ri - cd) / 2, y0: 0, y1: top, doors: [doorGap] }]
    : [{ type: 'ring', x: 0, z: 0, r: (Ri + Ro) / 2, t: T / 2, y0: 0, y1: top, doors: [doorGap] }];
  occluders.push(...dome.occluders.map(d => ({ ...d, y: d.y + F })));
  const p = K.part(grp, colliders, slots, ground, occluders);
  const chord = (angle, width) => Math.sqrt(Math.max(0, Ri * Ri - (width / 2) * (width / 2)));
  p.info = { Ri, Ro, F, T, spring, domeTop: dome.info.yIn + F, oculusTop: dome.info.yOut + F, podiumR: pr + nSteps * run, columns: col, door, chapels, niches, chord, floorMesh: floorPart.object };
  return p;
}

// ====================================================================== a chapel (apse) lining
/**
 * Local frame: the mouth is the plane z = 0, the apse runs toward -Z, floor at y = 0.
 * opts: width, height (crown of the arch), depth, wallStone (spandrel face), floorRise=0.16
 * Part extras: info { hw, s, hv, rise, back (z of the apse back), centre (z of the semicircle centre) }
 */
export function chapelApse(K, M, o = {}) {
  const w = o.width ?? 4.4, hc = o.height ?? 8, dep = o.depth ?? 4.8, rise = o.floorRise ?? 0.16;
  const hw = w / 2, hv = hc - hw, s = Math.max(0.6, dep - hw), segs = 28;
  const grp = new THREE.Group();
  const walls = new MeshBuilder(), dado = new MeshBuilder(), vault = new MeshBuilder();
  const dadoH = 1.05;
  // straight side walls (normals inward)
  for (const sx of [-1, 1]) {
    const x = sx * hw * 0.999, n = new THREE.Vector3(-sx, 0, 0);
    const q = (mb, y0, y1, occ0, occ1) => mb.flat(new THREE.Vector3(x, y0, 0), new THREE.Vector3(x, y0, -s), new THREE.Vector3(x, y1, -s), new THREE.Vector3(x, y1, 0), [occ0, occ0, occ1, occ1], 0, n);
    q(dado, 0, dadoH, 0.45, 0.05); q(walls, dadoH, hv, 0.1, 0.0);
  }
  // semicircular wall behind
  const curved = (mb, y0, y1, occ0, occ1) => mb.grid(segs, 1, (u, v) => { const a = Math.PI + u * Math.PI, y = y0 + (y1 - y0) * v; return { p: new THREE.Vector3(Math.cos(a) * hw, y, -s + Math.sin(a) * hw), n: new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)), occ: occ0 + (occ1 - occ0) * v }; });
  curved(dado, 0, dadoH, 0.45, 0.05); curved(walls, dadoH, hv, 0.1, 0.05);
  // conch: quarter sphere, inward normals
  vault.grid(segs, 10, (u, v) => { const a = Math.PI + u * Math.PI, ph = v * Math.PI / 2; const c = Math.cos(ph);
    return { p: new THREE.Vector3(Math.cos(a) * hw * c, hv + hw * Math.sin(ph), -s + Math.sin(a) * hw * c), n: new THREE.Vector3(-Math.cos(a) * c, -Math.sin(ph), -Math.sin(a) * c), occ: 0.25 * (1 - v) }; });
  // barrel vault over the straight run
  vault.grid(segs, 2, (u, v) => { const th = u * Math.PI; return { p: new THREE.Vector3(Math.cos(th) * hw, hv + Math.sin(th) * hw, -v * s), n: new THREE.Vector3(-Math.cos(th), -Math.sin(th), 0), occ: 0.1 }; });
  const gW = fixWinding(walls.build()), gD = fixWinding(dado.build()), gV = fixWinding(vault.build());
  grp.add(K.mesh(gW, M.get('alabaster', { tint: 0xeee0cc, scale: 1.7, bump: 1.4 }), { name: 'chapel-walls' }));
  grp.add(K.mesh(gD, M.get('nero', { roughness: 0.14 }), { name: 'chapel-dado' }));
  grp.add(K.mesh(gV, M.get('lapis', { tint: 0xd8dcff }), { name: 'chapel-conch' }));
  // gilt work: conch ribs, dado fillet, impost course, archivolt
  const gold = [];
  const ribN = 7;
  for (let k = 1; k <= ribN; k++) {
    const a = Math.PI + k / (ribN + 1) * Math.PI, pts = [];
    for (let j = 0; j <= 12; j++) { const ph = j / 12 * Math.PI / 2 * 0.97, rr = hw * 0.985; pts.push(new THREE.Vector3(Math.cos(a) * rr * Math.cos(ph), hv + rr * Math.sin(ph), -s + Math.sin(a) * rr * Math.cos(ph))); }
    gold.push(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.04, 5, false)));
  }
  // fillet at the dado top + impost at the vault springing (curved + straight runs)
  const band = (y, h, d) => {
    const p = new Profile(hw, y, 3); p.to(hw - d, y).up(h).to(hw, y + h);
    const curvedG = lathe(p.pts.map(q => [q[0], q[1], q[2], q[3]]).reverse(), segs, { a0: Math.PI, a1: TAU }); curvedG.translate(0, 0, -s);
    const out = [curvedG];
    for (const sx of [-1, 1]) { const b = box(d, h, s); place(b, [sx * (hw - d / 2), y, -s / 2]); out.push(b); }
    return out;
  };
  gold.push(...band(dadoH, 0.06, 0.04));
  // gilt panel frames on the walls: one tall panel per straight run, three on the curve
  {
    const y0 = dadoH + 0.3, y1 = hv - 0.62, t = 0.035, dpt = 0.025;
    const strip = (x0, z0, x1, z1, nx, nz, yA, yB) => {   // a thin vertical gilt bead on a wall point
      const g = box(t, yB - yA, dpt); place(g, [0, 0, 0]); g.lookAt(new THREE.Vector3(nx, 0, nz)); g.translate(x0, yA, z0); return g; };
    if (s > 1.0) for (const sx of [-1, 1]) {
      const x = sx * (hw - 0.012), za = -0.35, zb = -s + 0.25, nx = -sx;
      gold.push(strip(x, za, 0, 0, nx, 0, y0, y1), strip(x, zb, 0, 0, nx, 0, y0, y1));
      for (const y of [y0, y1 - t]) { const g = box(dpt, t, Math.abs(zb - za)); g.translate(x, y, (za + zb) / 2); gold.push(g); }
    }
    const pans = [[Math.PI + 0.14, Math.PI + 0.98], [Math.PI + 1.12, TAU - 1.12], [TAU - 0.98, TAU - 0.14]];
    for (const [pa, pb] of pans) {
      for (const aa of [pa, pb]) { const x = Math.cos(aa) * (hw - 0.012), z = -s + Math.sin(aa) * (hw - 0.012); gold.push(strip(x, z, 0, 0, -Math.cos(aa), -Math.sin(aa), y0, y1)); }
      for (const y of [y0, y1 - t]) { const pr = new Profile(hw - 0.0, y, 2); pr.to(hw - dpt, y).up(t).to(hw, y + t); const g = lathe(pr.pts.map(q => [q[0], q[1], q[2], q[3]]).reverse(), 12, { a0: pa, a1: pb }); g.translate(0, 0, -s); gold.push(g); }
    }
  }
  const impost = [];
  impost.push(...band(hv - 0.28, 0.28, 0.1));
  // archivolt: a molded semicircular frame on the mouth (lathe around Z)
  {
    const p = new Profile(hw + 0.02, 0, 3); p.to(hw + 0.02, -0.08).to(hw + 0.16, -0.08).ovolo(0.05, 0.05).to(hw + 0.32, -0.13).to(hw + 0.36, -0.06).to(hw + 0.42, -0.06).to(hw + 0.42, 0.0);
    const g = lathe(p.pts.map(q => [q[0], q[1], q[2], q[3]]), 48, { a0: 0, a1: Math.PI });
    g.rotateX(-Math.PI / 2); g.translate(0, hv, 0.0);
    gold.push(g);
    // jamb pilasters below the springing
    for (const sx of [-1, 1]) {
      const b = box(0.42, hv - 0.62, 0.12); place(b, [sx * (hw + 0.21), 0.34, 0.04]); impost.push(b);
      const base = merge([box(0.54, 0.22, 0.2, { occBottom: 0.4 }), place(box(0.48, 0.1, 0.17), [0, 0.22, 0])]); place(base, [sx * (hw + 0.21), 0.0, 0.05]); impost.push(base);
      const capt = merge([box(0.46, 0.08, 0.15), place(box(0.56, 0.12, 0.21), [0, 0.08, 0]), place(box(0.6, 0.06, 0.24), [0, 0.2, 0])]); place(capt, [sx * (hw + 0.21), hv - 0.28, 0.05]); impost.push(capt);
    }
  }
  grp.add(K.mesh(merge(gold), 'gold', { name: 'chapel-gilt' }));
  grp.add(K.mesh(merge(impost), M.get('alabaster', { tint: 0xf3ebe0 }), { name: 'chapel-impost' }));
  // spandrels: fill the rectangular cut above the arch (the drum niche is w x hc)
  {
    const sh = new THREE.Shape();
    sh.moveTo(-hw - 0.02, hv); sh.absarc(0, hv, hw + 0.02, Math.PI, 0, true); sh.lineTo(hw + 0.02, hc + 0.05); sh.lineTo(-hw - 0.02, hc + 0.05); sh.lineTo(-hw - 0.02, hv);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.45, bevelEnabled: false, curveSegments: 24 }); prep(g); g.translate(0, 0, -0.45);
    grp.add(K.mesh(g, o.wallStone || 'travertine', { name: 'chapel-spandrel' }));
  }
  // raised floor with a front step
  {
    const sh = new THREE.Shape();
    sh.moveTo(-hw, -0.32); sh.lineTo(hw, -0.32); sh.lineTo(hw, s); sh.absarc(0, s, hw, 0, Math.PI, false); sh.lineTo(-hw, -0.32);
    const g = new THREE.ExtrudeGeometry(sh, { depth: rise, bevelEnabled: false, curveSegments: 32 }); g.rotateX(-Math.PI / 2); prep(g);
    groundOcc(g, 0, rise, 0.4);
    grp.add(K.mesh(g, M.get('nero', { roughness: 0.24 }), { name: 'chapel-floor' }));
    const lip = lathe([[hw - 0.05, rise + 0.002, 0, true], [hw - 0.13, rise + 0.002, 0, true]], 32, { a0: Math.PI, a1: TAU }); lip.translate(0, 0, -s);
    grp.add(K.mesh(lip, 'gold', { cast: false }));
  }
  // colliders (local): side walls, the curve as a polyline
  const colliders = [];
  for (const sx of [-1, 1]) colliders.push({ type: 'seg', x1: sx * hw, z1: 0.05, x2: sx * hw, z2: -s, t: 0.2 });
  for (let k = 0; k < 8; k++) { const a0 = Math.PI + k / 8 * Math.PI, a1 = Math.PI + (k + 1) / 8 * Math.PI; colliders.push({ type: 'seg', x1: Math.cos(a0) * hw, z1: -s + Math.sin(a0) * hw, x2: Math.cos(a1) * hw, z2: -s + Math.sin(a1) * hw, t: 0.2 }); }
  const ground = (x, z) => (Math.abs(x) < hw && z < 0.0 && (z > -s || Math.hypot(x, z + s) < hw)) ? rise : undefined;
  const p = K.part(grp, colliders, [], ground);
  p.info = { hw, s, hv, hc, rise, back: -s - hw, centre: -s };
  return p;
}

// ====================================================================== discipline furnishings
/**
 * Inside a chapel, local frame as chapelApse (mouth at z = 0, apse toward -Z, floor at y = rise).
 * Returns { object, colliders, update?(t,dt), stoneRing? } — the altar itself is placed by the realm.
 */
export function motifDressing(K, M, motif, ap, { seed = 1, shadows = false } = {}) {
  const { hw, s, hv, rise } = ap;
  const grp = new THREE.Group(); const colliders = []; const rnd = mulberry32(seed);
  let update = null; const perches = [];   // cavern: rock peaks a small stone can rest on (local frame)
  const at = (obj, x, z, y = rise, rotY = 0) => { obj.position.set(x, y, z); obj.rotation.y = rotY; obj.updateMatrix(); obj.updateMatrixWorld(true); grp.add(obj); return obj; };
  const backZ = -s - hw;
  switch (motif) {
    case 'library': {
      // book walls along both straight runs and the flanks of the curve
      const shelves = [], books = { velvet: [], lapis: [], bark: [] };
      const run = (x0, z0, x1, z1, inward) => {
        const L = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
        for (let r = 0; r < 4; r++) {
          const y = rise + 0.35 + r * 0.72;
          const sh = box(L, 0.05, 0.34); place(sh, [0, y, 0]); sh.applyMatrix4(new THREE.Matrix4().makeRotationY(-ang)); sh.translate((x0 + x1) / 2 + inward[0] * 0.17, 0, (z0 + z1) / 2 + inward[1] * 0.17); shelves.push(sh);
          let u = 0.04;
          while (u < L - 0.06) {
            const bw = 0.035 + rnd() * 0.05, bh = 0.42 + rnd() * 0.2, bd = 0.22 + rnd() * 0.06, tilt = rnd() < 0.06 ? 0.22 : 0;
            const b = box(bw, bh, bd); if (tilt) b.applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt));
            const t = u / L; const x = x0 + (x1 - x0) * t + inward[0] * 0.16, z = z0 + (z1 - z0) * t + inward[1] * 0.16;
            place(b, [0, 0, 0]); b.applyMatrix4(new THREE.Matrix4().makeRotationY(-ang)); b.translate(x, y + 0.05, z);
            const pick = rnd(); (pick < 0.45 ? books.velvet : pick < 0.75 ? books.bark : books.lapis).push(b);
            u += bw + 0.006 + (rnd() < 0.04 ? 0.12 : 0);
          }
        }
        // uprights
        for (const t of [0, 1]) { const b = box(0.06, 2.95, 0.36); b.applyMatrix4(new THREE.Matrix4().makeRotationY(-ang)); b.translate(x0 + (x1 - x0) * t + inward[0] * 0.18, rise, z0 + (z1 - z0) * t + inward[1] * 0.18); shelves.push(b); }
      };
      run(-hw + 0.01, -0.35, -hw + 0.01, -s, [1, 0]);
      run(hw - 0.01, -s, hw - 0.01, -0.35, [-1, 0]);
      grp.add(K.mesh(merge(shelves), M.get('nero', { roughness: 0.35 })));
      if (books.velvet.length) grp.add(K.mesh(merge(books.velvet), M.get('velvet', { color: 0x5a1820 })));
      if (books.bark.length) grp.add(K.mesh(merge(books.bark), M.get('velvet', { color: 0x3a2a1a })));
      if (books.lapis.length) grp.add(K.mesh(merge(books.lapis), M.get('velvet', { color: 0x1a2650 })));
      for (const sx of [-1, 1]) colliders.push({ type: 'seg', x1: sx * (hw - 0.2), z1: -0.3, x2: sx * (hw - 0.2), z2: -s, t: 0.2 });
      break;
    }
    case 'forge': {
      const b = K.brazier({ scale: 0.9, light: shadows ? 3.5 : 0, distance: 6 });
      at(b.object, -hw * 0.55, -s * 0.35);
      colliders.push({ type: 'circle', x: -hw * 0.55, z: -s * 0.35, r: 0.55 });
      // bronze anvil on a block of travertine
      const blk = box(0.6, 0.55, 0.45, { occBottom: 0.4 }); place(blk, [hw * 0.55, rise, -s * 0.35]);
      const an = merge([place(box(0.62, 0.12, 0.26), [0, 0.55, 0]), place(box(0.34, 0.14, 0.2), [0, 0.67, 0]), place(box(0.78, 0.16, 0.3), [0.05, 0.81, 0])]);
      an.translate(hw * 0.55, rise, -s * 0.35);
      grp.add(K.mesh(blk, 'travertine')); grp.add(K.mesh(an, 'bronze'));
      colliders.push({ type: 'circle', x: hw * 0.55, z: -s * 0.35, r: 0.45 });
      // bronze shields on the curve
      const discs = [];
      for (const a of [Math.PI * 1.22, Math.PI * 1.78]) { const d = new THREE.CylinderGeometry(0.42, 0.42, 0.05, 32); d.rotateX(Math.PI / 2); prep(d); d.lookAt(new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a))); d.translate(Math.cos(a) * (hw - 0.06), hv - 1.3, -s + Math.sin(a) * (hw - 0.06)); discs.push(d); }
      grp.add(K.mesh(merge(discs), 'bronze'));
      break;
    }
    case 'garden': {
      const olive = K.tree({ kind: 'olive', height: Math.min(3.4, hv * 0.62), seed: 11 + seed % 7 });
      const planters = [];
      for (const sx of [-1, 1]) {
        const x = sx * (hw - 0.62), z = -s * 0.42;
        const pl = new Profile(0.5, 0, 3); pl.up(0.08, 0.3).out(-0.05).up(0.45).ovolo(0.06, 0.06).up(0.04).to(0.44, 0.63).to(0, 0.6);
        const g = lathe(pl, 32); g.translate(x, rise, z); planters.push(g);
        const t = olive.object.clone(); t.scale.setScalar(0.55); at(t, x, z, rise + 0.6, rnd() * 6);
        colliders.push({ type: 'circle', x, z, r: 0.58 });
      }
      grp.add(K.mesh(merge(planters), 'travertine'));
      // a low basin before the altar
      const pool = K.pool({ radius: 0.55 });
      at(pool.object, 0, -s * 0.05 + 0.05, rise);
      colliders.push({ type: 'circle', x: 0, z: -s * 0.05 + 0.05, r: 1.0 });
      break;
    }
    case 'observatory': {
      // armillary rings turn around the altar stone (the realm places the stone inside)
      const rings = new THREE.Group();
      const g1 = new THREE.TorusGeometry(0.82, 0.022, 8, 96), g2 = new THREE.TorusGeometry(0.72, 0.018, 8, 96), g3 = new THREE.TorusGeometry(0.92, 0.03, 8, 96);
      const r1 = K.mesh(prep(g1), 'gold'), r2 = K.mesh(prep(g2), 'gold'), r3 = K.mesh(prep(g3), 'bronze');
      for (const m of [r1, r2, r3]) { m.matrixAutoUpdate = true; rings.add(m); }
      r3.rotation.x = Math.PI / 2; r3.rotation.y = 0.41;
      rings.userData.armillary = true;
      grp.add(rings);
      update = (t) => { r1.rotation.set(t * 0.11, 0.6, 0); r2.rotation.set(1.2, t * -0.17, 0.4); };
      grp.userData.armillary = rings;
      // a gilt star map on the curve
      const stars = [];
      for (let k = 0; k < 40; k++) { const a = Math.PI + 0.15 + rnd() * (Math.PI - 0.3), y = hv * 0.45 + rnd() * hv * 0.45; const st = new THREE.OctahedronGeometry(0.03 + rnd() * 0.03, 0); prep(st); st.translate(Math.cos(a) * (hw - 0.03), y, -s + Math.sin(a) * (hw - 0.03)); stars.push(st); }
      grp.add(K.mesh(merge(stars), M.get('gold', { emissive: 0xffd9a0, emissiveIntensity: 1.6 }), { cast: false }));
      break;
    }
    case 'mirror-hall': {
      const panels = [], frames = [];
      for (const a of [Math.PI * 1.2, Math.PI * 1.38, Math.PI * 1.62, Math.PI * 1.8]) {
        const pw = 0.62, ph = hv - 1.6;
        const pg = box(pw, ph, 0.04); place(pg, [0, 0, 0]); pg.lookAt(new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)));
        pg.translate(Math.cos(a) * (hw - 0.05), rise + 1.2, -s + Math.sin(a) * (hw - 0.05)); panels.push(pg);
        const fg = K.frameGeometry(pw, ph, [[0, 0], [0.03, 0.03], [0.06, 0.02], [0.06, 0]], 1); prep(fg);
        fg.lookAt(new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)));
        fg.translate(Math.cos(a) * (hw - 0.09), rise + 1.2 + ph / 2, -s + Math.sin(a) * (hw - 0.09)); frames.push(fg);
      }
      for (const sx of [-1, 1]) { const pg = box(0.04, hv - 1.6, s * 0.8); pg.translate(sx * (hw - 0.05), rise + 1.2, -s * 0.5); panels.push(pg); }
      grp.add(K.mesh(merge(panels), M.get('obsidian', { roughness: 0.03 })));
      grp.add(K.mesh(merge(frames), 'gold'));
      break;
    }
    case 'cavern': {
      // raw, broken stone heaped along the curve and the flanks, with a few pale crystals growing from it
      const rocks = [], crystals = [];
      for (let k = 0; k < 11; k++) {
        const a = Math.PI + 0.1 + (k / 10) * (Math.PI - 0.2), side = k % 2;
        const g = rockGeo(rnd, { squash: 0.75 });
        const sc = 0.28 + rnd() * 0.42; g.scale(sc * 1.1, sc * (0.8 + rnd() * 0.9), sc);
        g.rotateY(rnd() * TAU);
        const rr = hw - 0.25 - rnd() * 0.25;
        g.translate(Math.cos(a) * rr, rise + sc * 0.55, -s + Math.sin(a) * rr + (side ? 0.1 : 0)); rocks.push(g);
        { const p = g.attributes.position; let top = 0; for (let i = 1; i < p.count; i++) if (p.getY(i) > p.getY(top)) top = i;
          if (sc > 0.36 && k % 3 !== 1) perches.push({ x: p.getX(top), y: p.getY(top), z: p.getZ(top), a }); }
        if (k % 3 === 1) for (let j = 0; j < 3; j++) { const c = new THREE.OctahedronGeometry(1, 0); c.scale(0.06 + j * 0.015, 0.22 + rnd() * 0.18, 0.06 + j * 0.015); c.rotateZ((rnd() - 0.5) * 0.9); c.rotateX((rnd() - 0.5) * 0.6); c.translate(Math.cos(a) * rr * 0.84 + (j - 1) * 0.09, rise + sc * 1.05, -s + Math.sin(a) * rr * 0.84); crystals.push(prep(c)); }
      }
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const g = rockGeo(rnd, { squash: 0.9 }); const sc = 0.3 + rnd() * 0.3; g.scale(sc, sc * 1.4, sc); g.rotateY(rnd() * TAU); g.translate(sx * (hw - 0.3), rise + sc * 0.9, -0.6 - k * (s / 3)); rocks.push(g); }
      grp.add(K.mesh(merge(rocks), M.get('travertine', { tint: 0x8a8076, roughness: 0.92, bump: 1.6 })));
      if (crystals.length) grp.add(K.mesh(merge(crystals), M.get('crystal', { glow: 0.6, glowColor: 0xa8d8ff }), { cast: false }));
      for (const sx of [-1, 1]) colliders.push({ type: 'seg', x1: sx * (hw - 0.35), z1: -0.4, x2: sx * (hw - 0.35), z2: -s, t: 0.3 });
      break;
    }
    case 'arches': {
      // a blind arcade: one round-headed arch inside each gilt panel of the curve, on slender colonnettes,
      // lapis in the opening and a gilt archivolt (the altar stone stands before the middle arch)
      const stoneG = [], giltG = [], lapisG = [];
      const base = 1.05 + 0.42, w2 = Math.min(0.5, hw * 0.19), top = hv - 0.62 - 0.22, spr = top - w2, d = 0.05;
      for (const aa of [Math.PI + 0.56, Math.PI * 1.5, TAU - 0.56]) {
        const loc = [];
        for (const sx of [-1, 1]) {
          const c = cyl(0.04, 0.05, spr - base - 0.16, 12); c.translate(sx * w2, base + 0.08, 0.06); loc.push(['s', c]);
          loc.push(['s', place(box(0.15, 0.08, 0.12, { occBottom: 0.3 }), [sx * w2, base, 0.06])]);
          loc.push(['s', place(box(0.17, 0.08, 0.13), [sx * w2, spr - 0.08, 0.06])]);
        }
        const tor = new THREE.TorusGeometry(w2, 0.042, 8, 28, Math.PI); prep(tor); tor.translate(0, spr, 0.06); loc.push(['g', tor]);
        const key = box(0.07, 0.12, 0.09); key.translate(0, spr + w2 - 0.03, 0.08); loc.push(['g', key]);
        const sh = new THREE.Shape(); const iw = w2 - 0.04;
        sh.moveTo(-iw, base); sh.lineTo(iw, base); sh.lineTo(iw, spr); sh.absarc(0, spr, iw, 0, Math.PI, false); sh.lineTo(-iw, base);
        const ty = new THREE.ShapeGeometry(sh, 16); prep(ty); ty.translate(0, 0, 0.004); loc.push(['l', ty]);
        const n = [-Math.cos(aa), -Math.sin(aa)], th = Math.atan2(n[0], n[1]);
        const m4 = new THREE.Matrix4().makeRotationY(th).setPosition(Math.cos(aa) * (hw - d), rise, -s + Math.sin(aa) * (hw - d));
        for (const [k, g] of loc) { g.applyMatrix4(m4); (k === 's' ? stoneG : k === 'g' ? giltG : lapisG).push(g); }
      }
      grp.add(K.mesh(merge(stoneG), M.get('alabaster', { tint: 0xf3ebe0 })));
      grp.add(K.mesh(merge(giltG), 'gold', { cast: false }));
      grp.add(K.mesh(merge(lapisG), M.get('lapis', { tint: 0xc8d0ff }), { cast: false }));
      break;
    }
    default: { // columns
      for (const sx of [-1, 1]) {
        const c = K.column({ height: Math.min(hv * 0.78, 4.4), order: 'ionic', detail: 1, stone: 'alabaster', capital: 'gold' });
        const x = sx * (hw - 0.55), z = -s - hw * 0.15;
        at(c.object, x, z);
        colliders.push({ type: 'circle', x, z, r: 0.35 });
      }
    }
  }
  grp.traverse(m => { if (m.isMesh) { m.castShadow = m.castShadow && shadows; } });
  return { object: grp, colliders, update, perches };
}

// ====================================================================== the persona
/**
 * Robed figure, ~2.05 m on a 0.35 m round plinth, facing +Z.  opts: hue (0..1), color (THREE.Color for the robe)
 * Part extras: info { height, headY, nimbus (sprite slot position) }
 */
export function personaFigure(K, M, o = {}) {
  const grp = new THREE.Group();
  const col = o.color || new THREE.Color().setHSL(o.hue ?? 0.6, 0.45, 0.32);
  // a statue: the robe, sleeves, face and hands are carved alabaster; the persona's colour is the velvet mantle,
  // stole and veil laid over it, so it reads as sculpture dressed in the persona's colours
  const robeM = M.get('alabaster', { tint: 0xf1e9dc, scale: 2.2, bump: 0.8 });
  const clothM = M.get('velvet', { color: col.getHex(), side: 'double' });
  const stoneM = M.get('alabaster', { tint: 0xf5efe6 });
  const skinM = M.get('alabaster', { tint: 0xfaf4ea, glow: 0.1, glowColor: 0xffe6c8 });
  // plinth
  const pl = K.plinth({ w: 1.15, h: 0.3, round: true, stone: M.get('nero', { roughness: 0.12 }) });
  grp.add(pl.object);
  const y0 = 0.3;
  // robe: hem, knees, hips, girdled waist, chest, shoulders — long vertical folds below the girdle
  const R = [[0.0, 0.0], [0.47, 0.0], [0.45, 0.07], [0.39, 0.32], [0.32, 0.7], [0.265, 0.98], [0.225, 1.1], [0.25, 1.22], [0.27, 1.34], [0.255, 1.44], [0.2, 1.5], [0.1, 1.54], [0.0, 1.55]];
  const robe = new THREE.LatheGeometry(R.map(([r, y]) => new THREE.Vector2(r, y)), 72);
  {
    const p = robe.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-4) continue;
      const a = Math.atan2(z, x), fall = Math.max(0, 1 - y / 1.08);
      const fold = 1 + fall * (0.075 * Math.sin(a * 9) + 0.035 * Math.sin(a * 17 + 1.3));
      const flat = y > 1.15 ? 1 - 0.18 * Math.pow(Math.sin(a), 2) : 1;        // shoulders wider than deep
      const train = Math.max(0, -Math.sin(a)) * fall * fall * 0.16;
      p.setXYZ(i, x * fold, y, z * fold * flat - train);
    }
    robe.computeVertexNormals(); prep(robe); groundOcc(robe, 0, 0.5, 0.4);
  }
  robe.translate(0, y0, 0);
  grp.add(K.mesh(robe, robeM, { name: 'persona-robe' }));
  // wide sleeves from the shoulders, meeting at the clasped hands
  const tube = (A, B, r0, r1) => { const d = new THREE.Vector3().subVectors(B, A), L = d.length(); const g = new THREE.CylinderGeometry(r1, r0, L, 20, 1, true); g.translate(0, L / 2, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))); g.translate(A.x, A.y, A.z); return prep(g); };
  const sleeves = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Vector3(sx * 0.25, y0 + 1.42, -0.01), el = new THREE.Vector3(sx * 0.27, y0 + 1.14, 0.09), wr = new THREE.Vector3(sx * 0.1, y0 + 1.06, 0.27);
    sleeves.push(tube(sh, el, 0.075, 0.09), tube(el, wr, 0.09, 0.13));
    const cap = new THREE.SphereGeometry(0.078, 16, 10); prep(cap); cap.translate(sh.x, sh.y, sh.z); sleeves.push(cap);
    const elb = new THREE.SphereGeometry(0.09, 16, 10); prep(elb); elb.translate(el.x, el.y, el.z); sleeves.push(elb);
  }
  grp.add(K.mesh(merge(sleeves), M.get('alabaster', { tint: 0xf1e9dc, scale: 2.2, bump: 0.8, side: 'double' })));
  // velvet mantle over the shoulders, falling down the back to the hem
  const mantle = [];
  {
    const p = new Profile(0.0, 1.57, 4); p.to(0.12, 1.555).to(0.27, 1.47).to(0.31, 1.38).to(0.3, 1.3);
    mantle.push(lathe(p.pts.map(q => [q[0], q[1], q[2], q[3]]), 48));
    const back = new Profile(0.3, 1.3, 3); back.to(0.33, 0.9).to(0.42, 0.35).to(0.49, 0.03);
    mantle.push(lathe(back.pts.map(q => [q[0], q[1], q[2], q[3]]), 32, { a0: Math.PI * 1.1, a1: Math.PI * 1.9 }));
  }
  // stole: two bands falling from the shoulders down the front, over the folds
  const stole = [];
  for (const [b0, b1] of [[Math.PI / 2 - 0.46, Math.PI / 2 - 0.24], [Math.PI / 2 + 0.24, Math.PI / 2 + 0.46]]) {
    const pts = [];
    for (let j = 0; j <= 14; j++) { const y = 1.44 - j / 14 * 1.06; let r = 0; for (let q = 0; q < R.length - 1; q++) if (y >= R[q][1] && y <= R[q + 1][1]) { const t = (y - R[q][1]) / (R[q + 1][1] - R[q][1]); r = R[q][0] + (R[q + 1][0] - R[q][0]) * t; }
      const fall = Math.max(0, 1 - y / 1.08); pts.push([r * (1 + 0.13 * fall) + 0.012, y, 0, false]); }
    stole.push(lathe(pts.reverse(), 6, { a0: b0, a1: b1 }));
  }
  mantle.push(...stole);
  const mg2 = merge(mantle); mg2.translate(0, y0, 0);
  grp.add(K.mesh(mg2, clothM, { name: 'persona-mantle' }));
  // head, neck, veil
  const headY = y0 + 1.75;
  // a carved head, bowed a little: flatter face, a nose, the chin drawn in
  const head = new THREE.SphereGeometry(0.105, 32, 24); head.scale(0.86, 1.14, 0.94);
  { const p = head.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (z > 0 && y < 0) p.setZ(i, z * (1 - 0.18 * (-y / 0.12))); } }
  const nose = new THREE.ConeGeometry(0.016, 0.05, 4); nose.rotateX(Math.PI / 2 + 0.25); nose.translate(0, -0.012, 0.094);
  const head2 = merge([prep(head), prep(nose)]); head2.rotateX(0.14); head2.translate(0, headY, 0.012);
  const neck = cyl(0.05, 0.06, 0.16, 16); neck.translate(0, y0 + 1.53, 0);
  const veil = new THREE.SphereGeometry(0.14, 32, 24, Math.PI * 0.68, Math.PI * 1.64, 0, Math.PI * 0.78); veil.scale(1, 1.2, 1.05); prep(veil);
  veil.rotateX(-0.12); veil.translate(0, headY + 0.005, -0.03);
  const veilFall = new THREE.CylinderGeometry(0.14, 0.24, 0.42, 32, 1, true, Math.PI * 0.2, Math.PI * 1.6); prep(veilFall); veilFall.translate(0, headY - 0.26, -0.03);
  grp.add(K.mesh(merge([head2, neck]), skinM, { name: 'persona-face' }));
  grp.add(K.mesh(merge([veil, veilFall]), clothM));
  // gilt hem, girdle, collar, diadem; clasped hands
  const gilt = [];
  for (const [r, y, t] of [[0.465, 0.04, 0.026], [0.228, 1.1, 0.022], [0.12, 1.56, 0.018]]) { const g = new THREE.TorusGeometry(r, t, 6, 64); g.rotateX(Math.PI / 2); prep(g); g.translate(0, y0 + y, 0); gilt.push(g); }
  { const g = new THREE.TorusGeometry(0.105, 0.012, 6, 48, Math.PI * 1.2); g.rotateX(Math.PI / 2); g.rotateY(-Math.PI * 0.1 - Math.PI / 2); prep(g); g.translate(0, headY + 0.09, -0.01); gilt.push(g); }
  const hands = new THREE.SphereGeometry(0.06, 16, 12); hands.scale(1.5, 0.85, 0.9); prep(hands); hands.translate(0, y0 + 1.05, 0.29);
  grp.add(K.mesh(merge(gilt), 'gold'));
  grp.add(K.mesh(hands, skinM));
  void stoneM;
  const p = K.part(grp, [{ type: 'circle', x: 0, z: 0, r: 0.7 }], [], () => y0);
  p.info = { height: headY + 0.2, headY, nimbus: [0, headY + 0.05, -0.18] };
  return p;
}

// ====================================================================== banner
/** Hanging velvet banner on a gilt rod.  opts: w=1.4, h=6, color (THREE.Color), hem (gold band).  Local: top centre at origin, faces +Z. */
export function banner(K, M, o = {}) {
  const w = o.w ?? 1.4, h = o.h ?? 6, col = o.color || new THREE.Color(0x3a1a50);
  const grp = new THREE.Group();
  const nx = 14, ny = 24, mb = new MeshBuilder();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny, x = (u - 0.5) * w;
    // swallow-tail hem
    const tail = v > 0.9 ? Math.abs(u - 0.5) * 2 : 1;
    const y = -v * h * (v > 0.9 ? 0.9 + 0.1 * tail : 1);
    const z = 0.05 * Math.sin(u * Math.PI * 4) * (0.4 + v) ;
    mb.v(x, y, z, -0.05 * Math.cos(u * Math.PI * 4) * (0.4 + v) * 4 * Math.PI / w * 0.05, 0, 1, 0, 0);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; mb.quad(a, a + nx + 1, a + nx + 2, a + 1); }
  const cloth = fixWinding(mb.build()); cloth.computeVertexNormals();
  grp.add(K.mesh(cloth, M.get('velvet', { color: col.getHex(), side: 'double' }), { cast: false }));
  // gilt rod with finials and a hem band
  const rod = cyl(0.03, 0.03, w + 0.3, 12); rod.rotateZ(Math.PI / 2); rod.translate((w + 0.3) / 2, 0.02, 0.0);
  const fin = [];
  for (const sx of [-1, 1]) { const f = new THREE.SphereGeometry(0.06, 12, 8); prep(f); f.translate(sx * (w / 2 + 0.17), 0.02, 0); fin.push(f); }
  const hem = box(w * 0.92, 0.06, 0.02); hem.translate(0, -h * 0.84, 0.05);
  const sig = new THREE.TorusGeometry(w * 0.22, 0.018, 6, 48); prep(sig); sig.translate(0, -h * 0.34, 0.06);
  const sig2 = new THREE.TorusGeometry(w * 0.11, 0.014, 6, 32); prep(sig2); sig2.translate(0, -h * 0.34, 0.06);
  grp.add(K.mesh(merge([rod, ...fin, hem, sig, sig2]), 'gold', { cast: false }));
  return K.part(grp);
}
