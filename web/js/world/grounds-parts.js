// The Grounds' architecture and garden pieces: parametric builders that return kit Parts
//   { object, colliders, slots, ground(x,z) }   (see docs/KIT.md, Part contract)
// Every piece is built at human scale in its own local frame (faces +Z, y = 0 is its ground), merged
// per material, and is instanced across all conversation places by grounds.js.  Written so any of
// them can be promoted into core/kit-props.js unchanged.
import { THREE } from '../core/engine.js';
import { Profile, lathe, sweepLine, merge, place, prep, box, cyl, groundOcc, setWeather, TAU, mulberry32 } from '../core/geo.js';
import { columnGeometry } from '../core/kit-column.js';

/** What hides a label behind a building: one of its solid masses as a box x0..x1, z0..z1, y0..y1 (core/sight.js). */
const mass = (x0, z0, x1, z1, y0, y1) => ({ type: 'seg', x1: x0, z1: (z0 + z1) / 2, x2: x1, z2: (z0 + z1) / 2, t: Math.abs(z1 - z0) / 2, y0, y1 });

export function createGroundsParts(K, M) {
  // the grounds' palette (shared, cached materials; colour per place comes from instance colours)
  const MAT = {
    stone: M.get('travertine'),
    ashlar: M.get('travertine', { ashlar: { course: 0.52, block: 1.25, joint: 0.004, strength: 0.55 } }),
    pale: M.get('alabaster', { roughness: 0.45 }),
    gold: M.get('gold'),
    bronze: M.get('bronze'),
    roof: M.get('verdigris', { scale: 4.0 }),
    leaf: M.get('foliage'),
    hedge: M.get('foliage', { color: 0x1d2c16, bump: 1.25, scale: 1.6 }),
    bark: M.get('bark'),
    cloth: M.get('velvet', { color: 0xffffff, side: 'double' }),
    globe: M.get('alabaster', { color: 0xffffff, glow: 1.7, roughness: 0.5 }),
    petal: M.get('alabaster', { color: 0xffffff, roughness: 0.7, glow: 0.12 }),
    flowerLeaf: M.get('foliage', { color: 0x2c4a22, bump: 0.8 }),
    water: M.get('water'),
    door: M.get('bronze', { roughness: 0.55, color: 0x4a3420 }),
    soil: M.get('grass', { color: 0x2a2119, scale: 2.0 }),
    tuftMat: M.get('grass', { color: 0x5d7240, scale: 3.0 }),
  };
  // banner cloth: the persona hue in a deep dye, with a soft (not silvery) sheen
  // (a strong sheen is added on top of the dye and washes it to grey-blue beside the lamps)
  MAT.cloth.sheen = 0.1; MAT.cloth.sheenColor.setRGB(0.42, 0.34, 0.26); MAT.cloth.sheenRoughness = 0.75; MAT.cloth.roughness = 0.92;
  if ('envMapIntensity' in MAT.cloth) MAT.cloth.envMapIntensity = 0.45;
  const mesh = (g, m) => K.mesh(g, m, { cast: false });
  const grp = (pairs) => { const g = new THREE.Group(); for (const [geos, m] of pairs) { const mg = merge(geos.filter(Boolean)); if (mg) g.add(mesh(mg, m)); } return g; };
  const colGeo = new Map();
  /** column geometry; detail < 0 is a far stand-in (tapered octagonal shaft, block base and abacus, ~60 triangles) */
  function column(o) {
    const key = JSON.stringify(o);
    if (colGeo.has(key)) return colGeo.get(key);
    let g;
    if ((o.detail ?? 1) < 0) {
      const H = o.height ?? 6, Dm = o.diameter ?? H / 9;
      const sh = cyl(Dm * 0.42, Dm * 0.5, H * 0.9, 8); place(sh, [0, H * 0.04, 0]);
      g = { stone: merge([place(box(Dm * 1.3, H * 0.04, Dm * 1.3), [0, 0, 0]), sh, place(box(Dm * 1.25, H * 0.06, Dm * 1.25), [0, H * 0.94, 0])]), capital: null, D: Dm };
    } else g = columnGeometry(o);
    colGeo.set(key, g);
    return g;
  }
  const segsFor = (det, hi, lo, far) => det >= 1 ? hi : det === 0 ? lo : far;
  /** entablature: kit moulded version, or for far detail a plain architrave / frieze / cornice block */
  function entab(o, det) {
    if (det >= 0) return K.entablature({ ...o, detail: det, dentils: det >= 1 }).object.geometry.clone();
    const h = o.height, w = o.width;
    const p = new Profile(0, 0, 2); p.to(w / 2, 0).up(h * 0.55).out(0.04 * h).up(h * 0.2).out(0.16 * h).up(h * 0.25).to(0, h);
    const half = p.pts.map(q => [q[0], q[1], 0, true]);
    if (o.radius) { const R = o.radius; const ring = half.map(q => [R + q[0], q[1], 0, true]); const inner = half.slice().reverse().map(q => [R - q[0], q[1], 0, true]); return lathe([...ring, ...inner.slice(1)], 28); }
    const full = [...half, ...half.slice().reverse().map(q => [-q[0], q[1], 0, true]).slice(1)];
    return sweepLine(full.map(q => [q[0], q[1], 0, true]), o.length);
  }
  /** profile helper: round stepped base (outer radius R0, n steps) closed to the centre */
  function roundSteps(R0, n, rise, run, wea = 0.5, segs = 64) {
    const p = new Profile(R0, 0, 2);
    for (let k = 0; k < n; k++) { p.up(rise, k === 0 ? 0.35 : 0.12); p.out(-run); }
    p.to(0, p.y);
    return lathe(p, segs, { wea });
  }
  const radialGround = (R0, n, rise, run) => (x, z) => { const r = Math.hypot(x, z); const k = Math.floor((R0 - r) / run) + 1; return Math.max(0, Math.min(n, k)) * rise; };
  /** gilt finial: ball and spike */
  function finial(s = 1, segs = 20) { return lathe(new Profile(0.22 * s, 0, segs > 12 ? 3 : 2).ovolo(0.12 * s, 0.1 * s).up(0.05 * s).torus(0.34 * s, 0.2 * s).to(0.05 * s, 0.62 * s).to(0, 1.05 * s), segs); }

  const P = { MAT };

  /** Open monopteros pavilion: round stylobate, a ring of Ionic columns, ring entablature, verdigris dome.
   *  opts: radius=2.6 (column ring), columns=8, height=4.0, detail=1 */
  P.pavilion = function (o = {}) {
    const R = o.radius ?? 2.6, n = o.columns ?? 8, H = o.height ?? 4.0, det = o.detail ?? 1;
    const nS = 3, rise = 0.18, run = 0.42, R0 = R + 0.55 + nS * run, y0 = nS * rise;
    const stone = [roundSteps(R0, nS, rise, run, 0.5, segsFor(det, 72, 32, 20))], gold = [], roof = [], pale = [];
    const fl = new THREE.CircleGeometry(R + 0.3, segsFor(det, 48, 20, 12)); fl.rotateX(-Math.PI / 2); fl.translate(0, y0 + 0.004, 0); pale.push(prep(fl));
    const cg = column({ height: H, order: 'ionic', detail: det, flutes: det ? 20 : 0 });
    const colliders = [];
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) / n * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R;
      stone.push(place(cg.stone.clone(), [x, y0, z], -a)); if (cg.capital) stone.push(place(cg.capital.clone(), [x, y0, z], -a));
      colliders.push({ type: 'circle', x, z, r: cg.D * 0.75 });
    }
    const eH = H * 0.17;
    stone.push(place(entab({ radius: R, height: eH, width: cg.D * 1.0 }, det), [0, y0 + H, 0]));
    // soffit ring and the dome
    const yT = y0 + H + eH;
    const sf = new THREE.RingGeometry(0.2, R + cg.D * 0.5, segsFor(det, 48, 20, 12)); sf.rotateX(Math.PI / 2); sf.translate(0, y0 + H + 0.02, 0); pale.push(prep(sf));
    const dp = new Profile(R + cg.D * 0.62, yT, 2); dp.up(0.16).to(R + 0.12, yT + 0.16);
    const Rb = R + 0.12, Hd = R * 0.62, nd = segsFor(det, 12, 6, 4);
    for (let k = 1; k <= nd; k++) { const a = k / nd * Math.PI / 2; dp._push(Rb * Math.cos(a) + 0.001, yT + 0.16 + Hd * Math.sin(a)); }
    roof.push(lathe(dp, segsFor(det, 48, 20, 14), { wea: 0.8 }));
    gold.push(place(finial(0.8, segsFor(det, 20, 10, 6)), [0, yT + 0.16 + Hd - 0.05, 0]));
    const g = grp([[stone, MAT.stone], [pale, MAT.pale], [roof, MAT.roof], [gold, MAT.gold]]);
    const p = K.part(g, colliders, [], radialGround(R0, nS, rise, run));
    p.info = { top: yT + Hd + 1.0, radius: R0 };
    return p;
  };

  /** Stepped tholos temple: five round steps, a Corinthian peristyle, a cella with a door facing +Z,
   *  a glowing altar inside, ring entablature and a stepped dome with a gilt finial.
   *  opts: radius=4.0 (peristyle), columns=12, height=5.6, detail=1 */
  P.tholosTemple = function (o = {}) {
    const R = o.radius ?? 4.0, n = o.columns ?? 10, H = o.height ?? 5.6, det = o.detail ?? 1;
    const nS = 5, rise = 0.24, run = 0.45, R0 = R + 0.8 + nS * run, y0 = nS * rise;
    const segs = segsFor(det, 72, 32, 20);
    const stone = [roundSteps(R0, nS, rise, run, 0.6, segs)], ash = [], gold = [], glow = [], pale = [];
    const cg = column({ height: H, order: 'corinthian', detail: det, flutes: det ? 20 : 0 });
    const colliders = [];
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) / n * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R;
      stone.push(place(cg.stone.clone(), [x, y0, z], -a)); if (cg.capital) gold.push(place(cg.capital.clone(), [x, y0, z], -a));
      colliders.push({ type: 'circle', x, z, r: cg.D * 0.75 });
    }
    // cella wall with a door gap toward +Z (angle pi/2)
    const rc = R - 1.15, t = 0.2, dw = 1.7, dh = 3.5, gapH = Math.asin(dw / 2 / rc);
    const wall = new Profile(rc + t, y0, 2); wall.up(H).to(rc - t, y0 + H).to(rc - t, y0);
    ash.push(lathe(wall, segs, { a0: Math.PI / 2 + gapH, a1: Math.PI / 2 - gapH + TAU, wea: 0.5 }));
    const lint = new Profile(rc + t, y0 + dh, 2); lint.up(H - dh).to(rc - t, y0 + H).to(rc - t, y0 + dh).to(rc + t, y0 + dh);
    ash.push(lathe(lint, 8, { a0: Math.PI / 2 - gapH, a1: Math.PI / 2 + gapH }));
    for (const s of [-1, 1]) { const a = Math.PI / 2 + s * gapH; const j = box(0.16, dh, t * 2 + 0.08); place(j, [Math.cos(a) * rc, y0, Math.sin(a) * rc], -a + Math.PI / 2); gold.push(j); }
    gold.push(place(box(dw + 0.3, 0.16, t * 2 + 0.1), [0, y0 + dh, rc]));
    colliders.push({ type: 'ring', x: 0, z: 0, r: rc, t: t + 0.05, gaps: [[Math.PI / 2 - gapH * 0.8, Math.PI / 2 + gapH * 0.8]] });
    // inner altar glowing softly through the door
    glow.push(place(cyl(0.32, 0.38, 0.9, 16), [0, y0, -0.2]));
    pale.push(place(cyl(0.55, 0.6, 0.12, 20), [0, y0, -0.2]));
    // entablature + roof ring + drum + stepped dome
    const eH = H * 0.18;
    stone.push(place(entab({ radius: R, height: eH, width: cg.D }, det), [0, y0 + H, 0]));
    const yT = y0 + H + eH;
    const sf = new THREE.RingGeometry(rc, R + cg.D * 0.5, segs); sf.rotateX(Math.PI / 2); sf.translate(0, y0 + H + 0.02, 0); pale.push(prep(sf));
    const dp = new Profile(R + cg.D * 0.6, yT, 2);
    dp.up(0.24).to(rc + 0.45, yT + 0.24).up(0.9).out(0.14).up(0.16).to(rc + 0.42, yT + 1.3);
    let ry = yT + 1.3, rr = rc + 0.42;
    for (let k = 0; k < 2; k++) { dp.up(0.24); dp.out(-0.3); ry += 0.24; rr -= 0.3; }
    const Hd = rr * 0.72, nd = segsFor(det, 12, 6, 4);
    for (let k = 1; k <= nd; k++) { const a = k / nd * Math.PI / 2; dp._push(rr * Math.cos(a) + 0.001, ry + Hd * Math.sin(a)); }
    stone.push(lathe(dp, segs, { wea: 0.9 }));
    gold.push(place(finial(1.1, segsFor(det, 20, 10, 6)), [0, ry + Hd - 0.06, 0]));
    const g = grp([[stone, MAT.stone], [ash, MAT.ashlar], [pale, MAT.pale], [gold, MAT.gold], [glow, MAT.globe]]);
    const rg = radialGround(R0, nS, rise, run);
    const p = K.part(g, colliders, [], rg, [{ type: 'circle', x: 0, z: 0, r: rc + t, y0: 0, y1: ry + Hd * 0.5 }]);   // sight: the cella and the lower dome
    p.info = { top: ry + Hd + 1.2, radius: R0, floor: y0, door: [0, rc + 0.5] };
    return p;
  };

  /** Columned hall on a podium (peripteral, faces +Z): front steps, Ionic peristyle, ashlar cella with
   *  gilt-framed bronze doors, entablature, pediment and verdigris gable roof.
   *  opts: width=10, depth=15, podium=1.2, height=6, detail=1 */
  P.hall = function (o = {}) {
    const W = o.width ?? 10, Dp = o.depth ?? 15, Hp = o.podium ?? 1.2, H = o.height ?? 6, det = o.detail ?? 1;
    const stone = [], ash = [], gold = [], roof = [], bronze = [];
    const colliders = [];
    // podium with base and crown mouldings
    stone.push(place(box(W, Hp, Dp, { occBottom: 0.35, wea: 0.6 }), [0, 0, 0]));
    stone.push(place(box(W + 0.3, 0.22, Dp + 0.3, { occBottom: 0.4 }), [0, 0, 0]));
    stone.push(place(box(W + 0.24, 0.14, Dp + 0.24), [0, Hp - 0.14, 0]));
    const nSt = Math.max(3, Math.round(Hp / 0.2)), rise = Hp / nSt, run = 0.4, Ws = W * 0.66;
    const st = K.steps({ width: Ws, count: nSt, rise, run, wea: 0.5 });
    const zc = Dp / 2 + run * nSt / 2;
    stone.push(place(st.object.geometry.clone(), [0, 0, zc]));
    // podium edges (stairs open)
    const hw = W / 2 + 0.15, hd = Dp / 2 + 0.15;
    colliders.push({ type: 'seg', x1: -hw, z1: -hd, x2: hw, z2: -hd }, { type: 'seg', x1: -hw, z1: -hd, x2: -hw, z2: hd }, { type: 'seg', x1: hw, z1: -hd, x2: hw, z2: hd },
      { type: 'seg', x1: -hw, z1: hd, x2: -Ws / 2, z2: hd }, { type: 'seg', x1: Ws / 2, z1: hd, x2: hw, z2: hd });
    // peristyle
    const cg = column({ height: H, order: 'ionic', detail: det, flutes: det ? 20 : 0 });
    const inset = 0.95, xs = W / 2 - inset, zs = Dp / 2 - inset;
    const pos = [];
    const nF = 4; for (let i = 0; i < nF; i++) { const x = -xs + i * (2 * xs / (nF - 1)); pos.push([x, zs], [x, -zs]); }
    const nSd = Math.max(2, Math.round(2 * zs / (2 * xs / (nF - 1)))); for (let i = 1; i < nSd; i++) { const z = -zs + i * (2 * zs / nSd); pos.push([-xs, z], [xs, z]); }
    for (const [x, z] of pos) { stone.push(place(cg.stone.clone(), [x, Hp, z])); if (cg.capital) stone.push(place(cg.capital.clone(), [x, Hp, z])); colliders.push({ type: 'circle', x, z, r: cg.D * 0.75 }); }
    // cella (ashlar), door on the front face
    const cw = W - 2 * (inset + 1.45), cz0 = -zs + 1.3, cz1 = zs - 2.7, cd = cz1 - cz0;
    ash.push(place(box(cw, H, cd, { wea: 0.4 }), [0, Hp, (cz0 + cz1) / 2]));
    stone.push(place(box(cw + 0.18, 0.32, cd + 0.18, { occBottom: 0.3 }), [0, Hp, (cz0 + cz1) / 2]));
    colliders.push({ type: 'seg', x1: -cw / 2, z1: cz0, x2: cw / 2, z2: cz0, t: 0.1 }, { type: 'seg', x1: -cw / 2, z1: cz1, x2: cw / 2, z2: cz1, t: 0.1 },
      { type: 'seg', x1: -cw / 2, z1: cz0, x2: -cw / 2, z2: cz1, t: 0.1 }, { type: 'seg', x1: cw / 2, z1: cz0, x2: cw / 2, z2: cz1, t: 0.1 });
    const dw = Math.min(2.0, cw * 0.4), dh = Math.min(3.9, H * 0.64);
    for (const s of [-1, 1]) { const leaf = box(dw / 2 - 0.02, dh, 0.08); place(leaf, [s * dw / 4, Hp, cz1 + 0.04]); bronze.push(leaf); for (const ty of [0.25, 0.55, 0.82]) bronze.push(place(box(dw / 2 - 0.22, 0.06, 0.12), [s * dw / 4, Hp + dh * ty, cz1 + 0.06])); }
    const fp = new Profile(0, 0, 3); fp.to(0.05, 0).up(0.08).ovolo(0.05, 0.04).up(0.1).cyma(0.06, 0.04).up(0.08).to(0, 0.36);
    const fr = K.frameGeometry(dw, dh, fp.pts.map(q => [q[0], q[1], q[2], q[3]]), 0.36); place(fr, [0, Hp + dh / 2, cz1 + 0.02]); gold.push(fr);
    // entablature around
    const eH = H * 0.2, eW = cg.D * 1.02, yE = Hp + H;
    const eFront = entab({ length: 2 * xs + eW, height: eH, width: eW }, det);
    stone.push(place(eFront.clone(), [0, yE, zs]), place(eFront.clone(), [0, yE, -zs], Math.PI));
    const eSide = entab({ length: 2 * zs - eW, height: eH, width: eW }, det);
    stone.push(place(eSide.clone(), [xs, yE, 0], Math.PI / 2), place(eSide.clone(), [-xs, yE, 0], -Math.PI / 2));
    const yR = yE + eH;
    stone.push(place(box(2 * xs + eW * 0.6, 0.3, 2 * zs + eW * 0.6), [0, yR - 0.3, 0]));
    // pediment + gable roof
    const pedH = W * 0.19, hwP = xs + eW * 0.5;
    const tri = new THREE.Shape(); tri.moveTo(-hwP, 0); tri.lineTo(hwP, 0); tri.lineTo(0, pedH); tri.lineTo(-hwP, 0);
    const tg = new THREE.ExtrudeGeometry(tri, { depth: 2 * zs + eW * 0.5, bevelEnabled: false }); prep(tg, 0, 0.8);
    place(tg, [0, yR, -zs - eW * 0.25]); stone.push(tg);
    const slope = Math.atan2(pedH, hwP), roofL = Math.hypot(hwP + 0.35, pedH) + 0.1;
    for (const sx of [-1, 1]) {
      const b = box(roofL, 0.22, 2 * zs + eW * 0.9); b.translate(0, -0.11, 0);
      b.applyMatrix4(new THREE.Matrix4().makeRotationZ(sx > 0 ? -slope : slope));
      place(b, [sx * (hwP + 0.35) / 2, yR + pedH / 2 + 0.2, 0]); roof.push(b);
    }
    for (const [x, y, z] of [[0, yR + pedH + 0.25, zs + eW * 0.35], [0, yR + pedH + 0.25, -zs - eW * 0.35], [-hwP, yR + 0.1, zs + eW * 0.35], [hwP, yR + 0.1, zs + eW * 0.35]]) {
      const a = new THREE.ConeGeometry(0.22, 0.7, 6); a.translate(0, 0.35, 0); place(a, [x, y, z]); gold.push(prep(a));
    }
    const g = grp([[stone, MAT.stone], [ash, MAT.ashlar], [roof, MAT.roof], [gold, MAT.gold], [bronze, MAT.door]]);
    const stG = st.ground;
    const ground = (x, z) => {
      if (Math.abs(x) <= W / 2 && Math.abs(z) <= Dp / 2) return Hp;
      const s = stG(x, z - zc); return s > 0 ? s : 0;
    };
    // sight: the cella, and the roof over the whole peristyle (half the gable's height stands in for its slopes)
    const p = K.part(g, colliders, [], ground, [mass(-cw / 2, cz0, cw / 2, cz1, 0, yR), mass(-xs, -zs, xs, zs, yR - 0.3, yR + pedH * 0.5)]);
    p.info = { top: yR + pedH + 1.0, roofY: yR, ridge: yR + pedH, front: Dp / 2 + run * nSt, cella: { cw, cz0, cz1 } };
    return p;
  };

  /** Drum and dome rising from a hall's roof (same local frame as P.hall).  opts: radius=2.4, baseY, z=-1 */
  P.hallDome = function (o = {}) {
    const R = o.radius ?? 2.4, y0 = o.baseY ?? 8.4, zc = o.z ?? -1, det = o.detail ?? 1, segs = segsFor(det, 56, 24, 14);
    const ash = [], stone = [], roof = [], gold = [];
    const dr = new Profile(R, y0, 2); dr.up(3.0); ash.push(lathe(dr, segs, { wea: 0.5 }));
    const cor = new Profile(R, y0 + 3.0, 3); cor.out(0.12).up(0.14).ovolo(0.12, 0.14).up(0.08).to(R - 0.02, y0 + 3.34);
    stone.push(lathe(cor, segs, { wea: 0.8 }));
    const yb = y0 + 3.34, Hd = R * 0.95, nd = segsFor(det, 12, 6, 4);
    const dp = new Profile(R + 0.02, yb, 2); for (let k = 1; k <= nd; k++) { const a = k / nd * Math.PI / 2; dp._push((R + 0.02) * Math.cos(a) + 0.001, yb + Hd * Math.sin(a)); }
    roof.push(lathe(dp, segs, { wea: 0.9 }));
    // ribs
    for (let k = 0; k < (det >= 0 ? 12 : 0); k++) {
      const a = k / 12 * TAU, pts = [];
      for (let i = 0; i <= nd; i++) { const t = i / nd * Math.PI / 2 * 0.92; pts.push(new THREE.Vector3(Math.cos(a) * (R + 0.06) * Math.cos(t), yb + Hd * Math.sin(t), Math.sin(a) * (R + 0.06) * Math.cos(t))); }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), det ? 12 : 6, 0.06, 4, false); stone.push(prep(tube));
    }
    const lan = new Profile(0.5, yb + Hd - 0.12, 2); lan.up(0.5).out(0.1).up(0.08).to(0, yb + Hd + 0.5); stone.push(lathe(lan, 16));
    gold.push(place(finial(0.8), [0, yb + Hd + 0.48, 0]));
    // the arcade of windows round the drum: gilt-framed dark panels
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; const w = box(0.55, 1.3, 0.06); place(w, [Math.cos(a) * (R + 0.01), y0 + 1.0, Math.sin(a) * (R + 0.01)], -a + Math.PI / 2); gold.push(w); }
    const g = grp([[ash, MAT.ashlar], [stone, MAT.stone], [roof, MAT.roof], [gold, MAT.gold]]);
    g.children.forEach(m => { m.position.z = zc; m.updateMatrix(); });
    const p = K.part(g);
    p.info = { top: yb + Hd + 1.4 };
    return p;
  };

  /** A lower side wing (annex) beside a hall, at +X.  opts: x=7.6, z=-2, w=5, d=7, h=4.2 */
  P.hallAnnex = function (o = {}) {
    const x = o.x ?? 7.6, z = o.z ?? -2, w = o.w ?? 5, d = o.d ?? 7, h = o.h ?? 4.2;
    const ash = [], stone = [], gold = [];
    stone.push(place(box(w + 0.4, 0.5, d + 0.4, { occBottom: 0.35, wea: 0.6 }), [x, 0, z]));
    ash.push(place(box(w, h, d, { wea: 0.5 }), [x, 0.5, z]));
    for (let i = 0; i < 4; i++) { const zz = z - d / 2 + 0.6 + i * (d - 1.2) / 3; stone.push(place(box(0.36, h - 0.2, 0.2), [x + w / 2 + 0.05, 0.5, zz]), place(box(0.36, h - 0.2, 0.2), [x - w / 2 - 0.05, 0.5, zz])); }
    const ent = K.entablature({ length: d + 0.3, height: 0.8, width: 0.6, sides: 2, detail: 0, dentils: false }).object.geometry;
    stone.push(place(ent.clone(), [x + w / 2 - 0.1, 0.5 + h, z], Math.PI / 2), place(ent.clone(), [x - w / 2 + 0.1, 0.5 + h, z], -Math.PI / 2));
    stone.push(place(box(w + 0.5, 0.35, d + 0.5), [x, 0.5 + h + 0.6, z]));
    // windows (gilt grilles)
    for (let i = 0; i < 3; i++) { const zz = z - d / 2 + 1.4 + i * (d - 2.8) / 2; gold.push(place(box(0.06, 1.5, 0.8), [x + w / 2 + 0.02, 1.9, zz])); }
    const g = grp([[ash, MAT.ashlar], [stone, MAT.stone], [gold, MAT.gold]]);
    const hw = w / 2 + 0.2, hd = d / 2 + 0.2;
    return K.part(g, [{ type: 'seg', x1: x - hw, z1: z - hd, x2: x + hw, z2: z - hd }, { type: 'seg', x1: x - hw, z1: z + hd, x2: x + hw, z2: z + hd },
      { type: 'seg', x1: x + hw, z1: z - hd, x2: x + hw, z2: z + hd }, { type: 'seg', x1: x - hw, z1: z - hd, x2: x - hw, z2: z + hd }],
      [], null, [mass(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, 0.5 + h + 0.9)]);
  };

  /** Square campanile: plinth, ashlar shaft, string courses, an open arched belfry with a gilt bell,
   *  cornice and verdigris pyramid roof.  opts: side=3, height=16, detail=1 */
  P.tower = function (o = {}) {
    const S = o.side ?? 3, Ht = o.height ?? 16, det = o.detail ?? 1;
    const ash = [], stone = [], roof = [], gold = [];
    const yB = Ht * 0.7, yC = yB + 3.1;
    stone.push(place(box(S + 0.7, 0.7, S + 0.7, { occBottom: 0.4, wea: 0.6 }), [0, 0, 0]));
    stone.push(place(box(S + 0.36, 0.2, S + 0.36), [0, 0.7, 0]));
    ash.push(place(box(S, yB - 0.7, S, { wea: 0.8 }), [0, 0.7, 0]));
    for (const y of [Ht * 0.36, yB - 0.25]) stone.push(place(box(S + 0.26, 0.25, S + 0.26), [0, y, 0]));
    // belfry: four corner piers + an arch on each face
    const ps = 0.62, span = S - 2 * ps;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) stone.push(place(box(ps, 3.1, ps, { wea: 0.6 }), [sx * (S / 2 - ps / 2), yB, sz * (S / 2 - ps / 2)]));
    for (let f = 0; f < 4; f++) {
      const sh = new THREE.Shape(), r = span / 2, hw = S / 2;
      sh.moveTo(-hw, 0); sh.lineTo(-r, 0); sh.absarc(0, 0, r, Math.PI, 0, true); sh.lineTo(hw, 0); sh.lineTo(hw, r + 0.45); sh.lineTo(-hw, r + 0.45); sh.lineTo(-hw, 0);
      const ag = new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false, curveSegments: det ? 16 : 8 }); prep(ag, 0, 0.6);
      ag.translate(0, 0, S / 2 - 0.4); place(ag, [0, yB + 3.1 - r - 0.45, 0], f * Math.PI / 2); stone.push(ag);
    }
    // inner floor + the bell
    stone.push(place(box(S - 0.1, 0.2, S - 0.1), [0, yB, 0]));
    const bp = new Profile(0.05, 0, 3); bp.to(0.5, 0).ovolo(0.1, -0.06).cyma(0.55, -0.2, true).to(0.12, 0.85).to(0, 0.9);
    gold.push(place(lathe(bp, det ? 24 : 12), [0, yB + 1.0, 0]));
    // cornice and roof
    stone.push(place(box(S + 0.5, 0.3, S + 0.5), [0, yC, 0]), place(box(S + 0.7, 0.18, S + 0.7), [0, yC + 0.3, 0]));
    const py = new THREE.ConeGeometry((S + 0.5) * Math.SQRT1_2, S * 1.15, 4, 1); py.rotateY(Math.PI / 4); py.translate(0, yC + 0.48 + S * 0.575, 0); roof.push(prep(py, 0, 0.8));
    gold.push(place(finial(0.9), [0, yC + 0.48 + S * 1.15 - 0.1, 0]));
    const g = grp([[ash, MAT.ashlar], [stone, MAT.stone], [roof, MAT.roof], [gold, MAT.gold]]);
    const p = K.part(g, [{ type: 'circle', x: 0, z: 0, r: (S + 0.7) * 0.62 }]);
    p.info = { top: yC + 0.48 + S * 1.15 + 1.0, belfry: yB + 1.6 };
    return p;
  };

  /** Two-tier fountain: moulded basin with still water, a baluster pedestal, an upper bowl and a gilt finial.
   *  opts: radius=2.8 */
  P.fountain = function (o = {}) {
    const R = o.radius ?? 2.8, det = o.detail ?? 1;
    const pool = K.pool({ radius: R });
    const stone = [], water = [], gold = [];
    for (const m of pool.object.children) (m.material.name === 'water' ? water : stone).push(m.geometry.clone());
    const ped = new Profile(0.55, 0, 3); ped.up(0.2).cyma(0.2, -0.2, true).to(0.28, 0.4).up(0.55).ovolo(0.18, 0.22).up(0.1).to(0.3, 1.43).cavetto(0.2, 0.75).up(0.12).to(1.0, 1.75).to(0.9, 1.75).to(0.9, 1.66).to(0, 1.66);
    stone.push(lathe(ped, det ? 40 : 20, { wea: 0.6 }));
    const w2 = new THREE.CircleGeometry(0.9, 32); w2.rotateX(-Math.PI / 2); w2.translate(0, 1.71, 0); water.push(prep(w2));
    const top = new Profile(0.2, 1.66, 3); top.up(0.3).torus(0.16, 0.08).up(0.2).ovolo(0.12, 0.1).to(0, 2.5); stone.push(lathe(top, 20));
    gold.push(place(finial(0.5), [0, 2.48, 0]));
    const g = grp([[stone, MAT.stone], [water, MAT.water], [gold, MAT.gold]]);
    return K.part(g, [{ type: 'circle', x: 0, z: 0, r: R + 0.45 }]);
  };

  /** Market stall: counter, four bronze posts and a sloped cloth awning (hue from instance colour). */
  P.stall = function () {
    const stone = [], bronze = [], cloth = [];
    stone.push(place(box(2.2, 0.95, 0.8, { occBottom: 0.3 }), [0, 0, 0.25]));
    stone.push(place(box(2.34, 0.08, 0.92), [0, 0.95, 0.25]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bronze.push(place(cyl(0.035, 0.045, sz > 0 ? 2.2 : 2.6, 8), [sx * 1.15, 0, sz * 0.75]));
    const aw = box(2.6, 0.04, 1.85); aw.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.22)); place(aw, [0, 2.36, 0]); cloth.push(aw);
    for (let k = 0; k < 9; k++) { const v = box(0.26, 0.24, 0.02); place(v, [-1.17 + k * 0.29, 2.04, 0.92]); cloth.push(v); }
    const g = grp([[stone, MAT.stone], [bronze, MAT.bronze], [cloth, MAT.cloth]]);
    return K.part(g, [{ type: 'circle', x: 0, z: 0.1, r: 1.25 }]);
  };

  /** Garden bench: a travertine slab on two scrolled supports, facing +Z. */
  P.bench = function () {
    const st = [];
    st.push(place(box(1.8, 0.1, 0.5), [0, 0.42, 0]));
    for (const sx of [-0.66, 0.66]) { st.push(place(box(0.12, 0.34, 0.4), [sx, 0.08, 0]), place(box(0.18, 0.08, 0.5, { occBottom: 0.4 }), [sx, 0, 0]), place(box(0.16, 0.06, 0.46), [sx, 0.36, 0])); }
    st.push(place(box(1.7, 0.06, 0.06), [0, 0.86, -0.22]), place(box(0.06, 0.4, 0.06), [-0.8, 0.5, -0.22]), place(box(0.06, 0.4, 0.06), [0.8, 0.5, -0.22]));
    const g = grp([[st, MAT.stone]]);
    return K.part(g, [{ type: 'circle', x: 0, z: 0, r: 0.6 }]);
  };

  /** Park lamp: bronze post with a moulded base and a cage holding a glowing alabaster globe (glow from instance colour). */
  P.lamp = function (o = {}) {
    const Hh = o.height ?? 3.3, br = [], gl = [], far = !!o.far;
    if (far) {
      br.push(place(cyl(0.05, 0.08, Hh, 5), [0, 0, 0]));
      const glb = new THREE.IcosahedronGeometry(0.22, 0); glb.translate(0, Hh + 0.28, 0); gl.push(prep(glb));
    } else {
      const b = new Profile(0.2, 0, 2); b.up(0.08).cyma(0.18, -0.08, true).up(0.04).to(0.055, 0.32).up(0.05).to(0.045, 0.4); br.push(lathe(b, 10));
      br.push(place(cyl(0.04, 0.05, Hh - 0.4, 6), [0, 0.4, 0]));
      const cg = new Profile(0.0, Hh - 0.02, 2); cg.to(0.12, Hh - 0.02).to(0.16, Hh + 0.05).to(0, Hh + 0.05); br.push(lathe(cg, 8));
      const cap = new Profile(0.24, Hh + 0.52, 2); cap.to(0.05, Hh + 0.7).to(0, Hh + 0.75); br.push(lathe(cap, 8)); br.push(place(box(0.5, 0.03, 0.03), [0, Hh + 0.5, 0]));
      const glb = new THREE.SphereGeometry(0.21, 10, 7); glb.translate(0, Hh + 0.28, 0); gl.push(prep(glb));
    }
    const g = grp([[br, MAT.bronze], [gl, MAT.globe]]);
    const p = K.part(g, [{ type: 'circle', x: 0, z: 0, r: 0.22 }]);
    p.info = { light: [0, Hh + 0.28, 0] };
    return p;
  };

  /** Path lantern: a low travertine post carrying an alabaster lantern under a bronze cap. */
  P.lantern = function () {
    const st = [], br = [], gl = [];
    st.push(place(box(0.34, 0.1, 0.34, { occBottom: 0.4 }), [0, 0, 0]), place(box(0.22, 0.86, 0.22), [0, 0.1, 0]), place(box(0.3, 0.06, 0.3), [0, 0.96, 0]));
    gl.push(place(box(0.2, 0.26, 0.2), [0, 1.02, 0]));
    const cap = new THREE.ConeGeometry(0.22, 0.16, 4); cap.rotateY(Math.PI / 4); cap.translate(0, 1.36, 0); br.push(prep(cap));
    br.push(place(box(0.27, 0.03, 0.27), [0, 1.28, 0]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) br.push(place(box(0.025, 0.28, 0.025), [sx * 0.11, 1.0, sz * 0.11]));
    const g = grp([[st, MAT.stone], [br, MAT.bronze], [gl, MAT.globe]]);
    const p = K.part(g, [{ type: 'circle', x: 0, z: 0, r: 0.2 }]);
    p.info = { light: [0, 1.15, 0] };
    return p;
  };

  /** Pergola (arbor): two rows of slender Tuscan posts, beams and rafters, a vine canopy.  Runs along X.
   *  opts: length=5, width=2.6, height=2.7, seed */
  P.pergola = function (o = {}) {
    const L = o.length ?? 5, Wd = o.width ?? 2.6, Hh = o.height ?? 2.7, rnd = mulberry32(o.seed ?? 3);
    const st = [], bark = [], leaf = [];
    const n = Math.max(2, Math.round(L / 2.2) + 1), colliders = [];
    const cg = column({ height: Hh, order: 'doric', detail: 0, diameter: 0.26 });
    for (let i = 0; i < n; i++) { const x = -L / 2 + i * L / (n - 1); for (const sz of [-1, 1]) { st.push(place(cg.stone.clone(), [x, 0, sz * Wd / 2])); colliders.push({ type: 'circle', x, z: sz * Wd / 2, r: 0.22 }); } }
    for (const sz of [-1, 1]) bark.push(place(box(L + 0.6, 0.18, 0.14), [0, Hh, sz * Wd / 2]));
    const nr = Math.round(L / 0.45);
    for (let i = 0; i <= nr; i++) bark.push(place(box(0.08, 0.12, Wd + 0.7), [-L / 2 - 0.2 + i * (L + 0.4) / nr, Hh + 0.18, 0]));
    for (let k = 0; k < Math.round(L * 1.6); k++) {
      const s = new THREE.IcosahedronGeometry(1, 1); const r = 0.45 + rnd() * 0.35;
      s.scale(r * 1.4, r * 0.55, r); s.translate(-L / 2 + rnd() * L, Hh + 0.42 + rnd() * 0.12, (rnd() - 0.5) * Wd * 1.1); leaf.push(prep(s, 0.2));
    }
    for (const sz of [-1, 1]) for (let i = 0; i < n; i += Math.max(1, n - 1)) {
      const x = -L / 2 + i * L / (n - 1); const v = new THREE.IcosahedronGeometry(1, 1); v.scale(0.28, Hh * 0.45, 0.28); v.translate(x, Hh * 0.5, sz * Wd / 2); leaf.push(prep(v, 0.3));
    }
    const g = grp([[st, MAT.stone], [bark, MAT.bark], [leaf, MAT.leaf]]);
    return K.part(g, colliders);
  };

  /** Inscription stele: base, alabaster slab with a moulded cap and a small pediment. Faces +Z. */
  P.stele = function (o = {}) {
    const st = [], pale = [], gold = [];
    st.push(place(box(0.95, 0.22, 0.55, { occBottom: 0.4 }), [0, 0, 0]), place(box(0.8, 0.08, 0.42), [0, 0.22, 0]));
    pale.push(place(box(0.66, 1.35, 0.16), [0, 0.3, 0]));
    st.push(place(box(0.78, 0.1, 0.24), [0, 1.65, 0]));
    const tri = new THREE.Shape(); tri.moveTo(-0.4, 0); tri.lineTo(0.4, 0); tri.lineTo(0, 0.26); tri.lineTo(-0.4, 0);
    const tg = new THREE.ExtrudeGeometry(tri, { depth: 0.22, bevelEnabled: false }); prep(tg); tg.translate(0, 1.75, -0.11); st.push(tg);
    gold.push(place(box(0.5, 0.03, 0.01), [0, 1.42, 0.085]), place(box(0.5, 0.03, 0.01), [0, 0.5, 0.085]));
    // lines of incised lettering between the gilt rules (dark bronze set into the face), so it reads as words
    const cut = [], lr = mulberry32(37);
    if (!o.far) for (let row = 0; row < 10; row++) {
      const y = 1.33 - row * 0.078; let x = -0.235 + lr() * 0.02;
      while (x < 0.22) { const w = 0.012 + lr() * 0.03; if (x + w > 0.235) break; cut.push(place(prep(new THREE.PlaneGeometry(w, 0.024)), [x + w / 2, y, 0.0815])); x += w + 0.009 + (lr() < 0.22 ? 0.026 : 0); }
    }
    const g = grp([[st, MAT.stone], [pale, MAT.pale], [gold, MAT.gold], [cut, MAT.bronze]]);
    return K.part(g, [{ type: 'circle', x: 0, z: 0, r: 0.5 }], [{ kind: 'floor', pos: [0, 0, 0.6], normal: [0, 0, 1], w: 1, h: 2 }]);
  };

  /** Bell frame for a music egg: low platform, two bronze posts, a beam and a hanging gilt bell. Faces +Z. */
  P.bellFrame = function () {
    const st = [], br = [], gold = [];
    st.push(place(box(1.9, 0.16, 0.9, { occBottom: 0.4 }), [0, 0, 0]));
    for (const sx of [-0.75, 0.75]) { br.push(place(cyl(0.06, 0.08, 2.3, 10), [sx, 0.16, 0])); br.push(place(box(0.22, 0.12, 0.22), [sx, 0.16, 0])); }
    br.push(place(box(1.8, 0.14, 0.14), [0, 2.4, 0]));
    const bp = new Profile(0.04, 0, 3); bp.to(0.42, 0).ovolo(0.08, -0.05).cyma(0.45, -0.17, true).to(0.1, 0.68).to(0, 0.72);
    gold.push(place(lathe(bp, 24), [0, 1.55, 0]));
    gold.push(place(cyl(0.02, 0.02, 0.2, 6), [0, 2.27, 0]));
    const g = grp([[st, MAT.stone], [br, MAT.bronze], [gold, MAT.gold]]);
    const p = K.part(g, [{ type: 'circle', x: 0, z: 0, r: 0.9 }]);
    p.info = { bell: [0, 1.85, 0] };
    return p;
  };

  /** Painter's easel (bronze), holding a picture at about 1.5 m.  Faces +Z. */
  P.easel = function () {
    const br = [];
    for (const sx of [-1, 1]) { const l = cyl(0.025, 0.035, 2.1, 6); l.applyMatrix4(new THREE.Matrix4().makeRotationZ(sx * 0.12)); place(l, [sx * 0.42, 0, 0.12]); br.push(l); }
    const back = cyl(0.025, 0.035, 2.0, 6); back.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.38)); place(back, [0, 0, -0.55]); br.push(back);
    br.push(place(box(1.3, 0.05, 0.12), [0, 0.86, 0.2]));
    const g = grp([[br, MAT.bronze]]);
    return K.part(g, [{ type: 'circle', x: 0, z: 0, r: 0.55 }], [{ kind: 'wall', pos: [0, 1.55, 0.24], normal: [0, 0, 1], w: 1.2, h: 1.0 }]);
  };

  /** Banner on a pole: bronze mast, crossbar and gilt finial, a softly waving cloth (hue from instance colour). */
  P.banner = function (o = {}) {
    const Hh = o.height ?? 4.2, far = !!o.far, br = [], cloth = [], gold = [];
    br.push(place(cyl(0.04, 0.055, Hh, far ? 4 : 6), [0, 0, 0]));
    if (!far) br.push(place(box(0.26, 0.1, 0.26), [0, 0, 0]));
    br.push(place(box(0.86, 0.035, 0.035), [0, Hh - 0.32, 0.05]));
    gold.push(place(finial(0.3, far ? 5 : 10), [0, Hh - 0.02, 0]));
    const cw = 0.72, ch = 1.85, pg = new THREE.PlaneGeometry(cw, ch, far ? 1 : 4, far ? 2 : 7), pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), t = (ch / 2 - y) / ch;
      pp.setZ(i, Math.sin(x * 4.2 + t * 2.4) * 0.045 * (0.3 + t));
      if (y < -ch / 2 + 0.01) pp.setY(i, y + (Math.abs(x) / (cw / 2)) * 0.0 - (1 - Math.abs(x) / (cw / 2)) * 0.28);
    }
    pg.computeVertexNormals(); pg.translate(0, Hh - 0.34 - ch / 2, 0.08); cloth.push(prep(pg));
    // gilt hem along the top and a fringe line near the foot
    gold.push(place(box(cw + 0.04, 0.05, 0.03), [0, Hh - 0.37, 0.08]));
    if (!far) gold.push(place(box(cw - 0.06, 0.025, 0.02), [0, Hh - 0.34 - ch + 0.22, 0.1]));
    const g = grp([[br, MAT.bronze], [cloth, MAT.cloth], [gold, MAT.gold]]);
    return K.part(g, [{ type: 'circle', x: 0, z: 0, r: 0.16 }]);
  };

  /** Grass tuft: a few slender bent blades (leaf colour from instance colour). */
  P.tuft = function (o = {}) {
    const rnd = mulberry32(o.seed ?? 21), pos = [], idx = [];
    const nb = o.blades ?? 16;
    for (let k = 0; k < nb; k++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.28, h = 0.1 + rnd() * 0.2, w = 0.018 + rnd() * 0.014, lean = 0.05 + rnd() * 0.12, ra = rnd() * TAU;
      const bx = Math.cos(a) * r, bz = Math.sin(a) * r, dx = Math.cos(ra), dz = Math.sin(ra), px = -dz, pz = dx;
      const base = pos.length / 3;
      pos.push(bx - px * w, 0, bz - pz * w, bx + px * w, 0, bz + pz * w, bx + dx * lean * 0.5 - px * w * 0.5, h * 0.6, bz + dz * lean * 0.5 - pz * w * 0.5, bx + dx * lean * 0.5 + px * w * 0.5, h * 0.6, bz + dz * lean * 0.5 + pz * w * 0.5, bx + dx * lean, h, bz + dz * lean);
      idx.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4, base, base + 3, base + 1, base, base + 2, base + 3, base + 2, base + 4, base + 3);
    }
    // both windings, all normals up: blades take the light like the meadow from either side (no dark back faces)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const nrm = new Float32Array(pos.length); for (let i = 0; i < nrm.length; i += 3) { nrm[i] = 0; nrm[i + 1] = 1; nrm[i + 2] = 0; }
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    prep(g, 0); const oc = g.attributes.aOcc, pp = g.attributes.position; for (let i = 0; i < oc.count; i++) oc.setX(i, 0.35 * (1 - Math.min(1, pp.getY(i) / 0.25)));
    return K.part(grp([[[g], MAT.tuftMat]]));
  };

  /** Flower clump: a low leafy mound with blossoms (blossom hue from instance colour). */
  P.flowers = function (o = {}) {
    const rnd = mulberry32(o.seed ?? 11), leaf = [], petal = [];
    if (o.far) { const f = new THREE.IcosahedronGeometry(0.34, 0); f.scale(1, 0.45, 1); f.translate(0, 0.14, 0); petal.push(prep(f)); return K.part(grp([[petal, MAT.petal]])); }
    for (let k = 0; k < 3; k++) { const m = new THREE.IcosahedronGeometry(0.16 + rnd() * 0.08, 0); m.scale(1, 0.7, 1); const a = rnd() * TAU, r = rnd() * 0.16; m.translate(Math.cos(a) * r, 0.1, Math.sin(a) * r); leaf.push(prep(m, 0.3)); }
    for (let k = 0; k < 14; k++) {
      const s = new THREE.TetrahedronGeometry(0.035 + rnd() * 0.025, 0); const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.3;
      s.translate(Math.cos(a) * r, 0.2 + rnd() * 0.16 - r * 0.25, Math.sin(a) * r); petal.push(prep(s));
    }
    return K.part(grp([[leaf, MAT.flowerLeaf], [petal, MAT.petal]]));
  };

  /** Clipped hedge cross-section (rounded top) for sweepLine: [x(out), y] from the right foot over the top to the left foot. */
  P.hedgeProfile = function (h = 1.2, t = 0.8, rc = 0.18) {
    const pts = [[t / 2, 0, 0.45, true], [t / 2, h - rc, 0.05, false]];
    for (let k = 1; k <= 3; k++) { const a = k / 3 * Math.PI / 2; pts.push([t / 2 - rc + rc * Math.cos(a), h - rc + rc * Math.sin(a), 0, false]); }
    for (let k = 0; k <= 3; k++) { const a = k / 3 * Math.PI / 2; pts.push([-t / 2 + rc - rc * Math.sin(a), h - rc + rc * Math.cos(a), 0, false]); }
    pts.push([-t / 2, 0, 0.45, true]);
    return pts;
  };

  /** Cypress (columnar) or olive (broad, gnarled) with a resolution switch for far LOD.
   *  opts: kind, height (cypress 12 / olive 5), seed, lo=false */
  P.tree = function (o = {}) {
    const kind = o.kind ?? 'cypress', rnd = mulberry32(o.seed ?? 7), lo = !!o.lo || !!o.far;
    const bark = [], leaf = [];
    if (o.far) {
      // a few pixels tall at Oracle range or in the far woods: a tapered spire or two soft lumps, ~30 triangles
      const soft = (g, lift) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = new Float32Array(p.count * 3); g.computeBoundingBox(); const c = new THREE.Vector3(); g.boundingBox.getCenter(c);
        for (let i = 0; i < p.count; i++) { const x = p.getX(i) - c.x, y = (p.getY(i) - c.y) * lift, z = p.getZ(i) - c.z, l = Math.hypot(x, y + 0.3, z) || 1; n[i * 3] = x / l; n[i * 3 + 1] = (y + 0.3) / l; n[i * 3 + 2] = z / l; }
        g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return prep(g, 0.1); };
      if (kind === 'cypress') {
        const Hh = o.height ?? 12;
        bark.push(cyl(0.12, 0.2, 1.4, 4));
        const sp = new THREE.CylinderGeometry(0.02, Hh * 0.068, Hh * 0.82, 6, 2); const sp2 = sp.attributes.position;
        for (let i = 0; i < sp2.count; i++) { const y = sp2.getY(i); if (Math.abs(y) < 1e-3) { sp2.setX(i, sp2.getX(i) * 1.25); sp2.setZ(i, sp2.getZ(i) * 1.25); } }
        sp.translate(0, 0.9 + Hh * 0.41, 0); leaf.push(soft(sp, 0.25));
      } else {
        const Hh = o.height ?? 5;
        bark.push(cyl(0.13, 0.3, Hh * 0.56, 4));
        for (let k = 0; k < 2; k++) { const s = new THREE.IcosahedronGeometry(1, 0); s.scale(1.5 - k * 0.3, 0.85, 1.4 - k * 0.2); s.translate((k ? 0.6 : -0.4), Hh * 0.68 + k * 0.5, (k ? -0.3 : 0.2)); leaf.push(soft(s, 1)); }
      }
      return K.part(grp([[bark, MAT.bark], [leaf, MAT.leaf]]), [{ type: 'circle', x: 0, z: 0, r: kind === 'cypress' ? 0.5 : 0.45 }]);
    }
    if (kind === 'cypress') {
      const Hh = o.height ?? 12;
      bark.push(cyl(0.12, 0.2, 1.5, lo ? 5 : 8));
      const g = new THREE.SphereGeometry(1, lo ? 6 : 12, lo ? 8 : 24);
      const p = g.attributes.position, ph = rnd() * 10, ph2 = rnd() * 10;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const t = Math.acos(Math.max(-1, Math.min(1, -y))) / Math.PI;
        const prof = (0.55 + 0.45 * Math.sin(Math.min(1, t / 0.18) * Math.PI / 2)) * (1 - Math.pow(t, 2.4)) + 0.02;
        const a = Math.atan2(z, x);
        const nn = lo ? 1 + 0.06 * Math.sin(t * 13 + ph + a * 3) : 1 + 0.16 * Math.sin(t * 31 + ph + a * 4) * Math.sin(a * 3 + t * 7 + ph2) + 0.09 * Math.sin(t * 67 + a * 9) + 0.05 * Math.sin(t * 140 + a * 17);
        const rr = Math.hypot(x, z) || 1, R = prof * Hh * 0.072 * nn;
        p.setXYZ(i, x / rr * R * Math.min(1, rr * 4), 0.9 + t * Hh, z / rr * R * Math.min(1, rr * 4));
      }
      g.computeVertexNormals(); prep(g, 0, 0);
      const o2 = g.attributes.aOcc; for (let i = 0; i < p.count; i++) o2.setX(i, 0.5 * Math.max(0, 1 - (p.getY(i) - 0.9) / (Hh * 0.35)));
      leaf.push(g);
    } else {
      const Hh = o.height ?? 5;
      const tr = cyl(0.13, 0.3, Hh * 0.56, lo ? 5 : 8), tp = tr.attributes.position;
      for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + Math.sin(y * 1.7 + 1) * 0.14); tp.setZ(i, tp.getZ(i) + Math.sin(y * 1.3) * 0.1); }
      tr.computeVertexNormals(); bark.push(tr);
      for (let k = 0; k < (lo ? 5 : 13); k++) {
        const s = new THREE.IcosahedronGeometry(1, lo ? 0 : 1); const r = (lo ? 0.85 : 0.55) + rnd() * (lo ? 0.6 : 0.45);
        // soft crown normals (the lump's own ellipsoid, lifted toward the sky) instead of flat facets: the
        // canopy reads as a leafy mass in lamp light, not as cut stone
        const pp = s.attributes.position, nrm = new Float32Array(pp.count * 3);
        for (let i = 0; i < pp.count; i++) {
          const ux = pp.getX(i), uy = pp.getY(i), uz = pp.getZ(i);
          const f = 1 + 0.28 * Math.sin(ux * 9 + k * 1.7) * Math.sin(uz * 8 + uy * 6) + 0.12 * Math.sin(uy * 13 + k);
          pp.setXYZ(i, ux * f, uy * f * 0.6, uz * f);
          const nx = ux, ny = uy / 0.6 + 0.45, nz = uz, nl = Math.hypot(nx, ny, nz) || 1;
          nrm[i * 3] = nx / nl; nrm[i * 3 + 1] = ny / nl; nrm[i * 3 + 2] = nz / nl;
        }
        s.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); s.scale(r, r, r); const a = rnd() * TAU, d = (lo ? 1.4 : 1.9) * Math.sqrt(rnd());
        s.translate(Math.cos(a) * d, Hh * 0.6 + rnd() * Hh * 0.36 - d * 0.12, Math.sin(a) * d); leaf.push(prep(s, 0.15));
      }
    }
    return K.part(grp([[bark, MAT.bark], [leaf, MAT.leaf]]), [{ type: 'circle', x: 0, z: 0, r: kind === 'cypress' ? 0.5 : 0.45 }]);
  };

  /** Plinth for object eggs (K.plinth) and the urn that crowns empty garden centres. */
  P.urn = function () {
    const pl = K.plinth({ w: 0.8, h: 1.0 });
    const st = [pl.object.geometry.clone()];
    const u = new Profile(0.16, 1.0, 3); u.up(0.06).to(0.08, 1.12).up(0.06).cyma(0.25, 0.22, true).ovolo(0.1, 0.02).to(0.24, 1.6).to(0.2, 1.62).to(0.2, 1.52).to(0, 1.5);
    st.push(lathe(u, 16, { wea: 0.4 }));
    return K.part(grp([[st, MAT.stone]]), [{ type: 'circle', x: 0, z: 0, r: 0.6 }]);
  };

  /** Round flower bed edging (a low travertine kerb ring) is drawn per place; this is the soil disc helper. */
  P.MAT = MAT;
  return P;
}
