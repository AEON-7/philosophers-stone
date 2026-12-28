// Kit, part 2: portico, tholos (+ instanced ring), arch, obelisk / beacon, brazier, gilt frame,
// pool, trees, monumental gate.  Installed onto K by createKit().
import { THREE } from './engine.js';
import { MeshBuilder, Profile, lathe, sweepLine, merge, place, prep, box, cyl, groundOcc, setWeather, fixWinding, TAU, mulberry32 } from './geo.js';
import { columnGeometry } from './kit-column.js';

export function addProps(K, ctx) {
  const { M, mesh, part, D, shadows, geoCache, entProfile } = ctx;
  const fx = () => ctx.F || K.fx || null;

  /** Portico: platform + front steps, columns (front row + second row at the ends), entablature, pediment, bronze roof,
   *  transitional block with the main door.  Local frame: faces +Z, block face at z=0, block reaches back to z=-blockDepth.
   *  opts: width=32, columns=8, height=11, depth=12, floorY=1.5, pediment=true, doorWidth=5.6, doorHeight=10.5, blockDepth=6, steps */
  K.portico = function (o = {}) {
    const W = o.width ?? 32, n = o.columns ?? 8, H = o.height ?? 11, dep = o.depth ?? 12, F = o.floorY ?? 1.5;
    const dw = o.doorWidth ?? 5.6, dhh = o.doorHeight ?? 10.5, bd = o.blockDepth ?? 6, det = D(o.detail);
    const g = columnGeometry({ height: H, order: o.order ?? 'corinthian', detail: det });
    const entH = H * 0.2, Dm = g.D;
    const grp = new THREE.Group(), stone = [], gold = [], colliders = [], slots = [];
    const margin = Dm * 0.9, s = (W - 2 * margin) / (n - 1);
    const zFront = dep - Dm * 0.9;
    const pos = [];
    for (let i = 0; i < n; i++) pos.push([-W / 2 + margin + i * s, zFront]);
    for (const i of [0, 1, n - 2, n - 1]) pos.push([-W / 2 + margin + i * s, zFront - s]);
    for (const i of [0, n - 1]) pos.push([-W / 2 + margin + i * s, zFront - 2 * s]);
    const mkI = (geo, mat) => {
      const im = new THREE.InstancedMesh(geo, M.get(mat), pos.length); const m4 = new THREE.Matrix4();
      pos.forEach(([x, z], k) => { m4.makeTranslation(x, F, z); im.setMatrixAt(k, m4); });
      im.castShadow = shadows; im.receiveShadow = shadows; im.computeBoundingSphere(); grp.add(im);
    };
    mkI(g.stone, 'travertine'); if (g.capital) mkI(g.capital, o.capital || 'travertine');
    for (const [x, z] of pos) colliders.push({ type: 'circle', x, z, r: Dm * 0.75 });
    // platform + steps
    const nSt = o.steps ?? Math.round(F / 0.25), rise = F / nSt, run = 0.42;
    stone.push(place(box(W + 1.2, F, dep + 0.6, { wea: 0.6 }), [0, 0, dep / 2 - 0.3]));
    for (let k = 0; k < nSt; k++) stone.push(place(box(W * 0.78 + k * 0.0, rise * (nSt - k), run, { occBottom: 0.2, wea: 0.6 }), [0, 0, dep + 0.3 + run * (k + 0.5)]));
    // entablature: front + returns along the sides
    const prof = entProfile(entH, Dm * 0.95, { sides: 2, res: det >= 2 ? 4 : 2 });
    const front = sweepLine(prof, W + Dm * 0.6); place(front, [0, F + H, zFront]); stone.push(front);
    for (const sx of [-1, 1]) { const side = sweepLine(prof, zFront + 0.4); place(side, [sx * (W / 2 - margin), F + H, (zFront - 0.4) / 2], Math.PI / 2); stone.push(side); }
    const topY = F + H + entH;
    // ceiling and the blocking course
    stone.push(place(box(W - 2 * margin + Dm, 0.5, zFront + 0.4), [0, topY - 0.55, zFront / 2]));
    // pediment
    const pedH = W * 0.21, slope = Math.atan2(pedH, W / 2 + 0.6);
    if (o.pediment !== false) {
      const tri = new THREE.Shape(); const hw = W / 2 + Dm * 0.25;
      tri.moveTo(-hw, 0); tri.lineTo(hw, 0); tri.lineTo(0, pedH); tri.lineTo(-hw, 0);
      const tg = new THREE.ExtrudeGeometry(tri, { depth: zFront + 0.3 + Dm * 0.45, bevelEnabled: false }); prep(tg, 0, 1);
      place(tg, [0, topY, -0.3]); stone.push(tg);
      // raking cornices
      const cp = new Profile(0, -0.5, 3); cp.to(0.15, -0.5).up(0.12).ovolo(0.1, 0.12).up(0.06).out(0.35).up(0.22).cyma(0.18, 0.16).up(0.04).to(-0.1, cp.y).to(-0.1, -0.5);
      const rl = Math.hypot(hw, pedH) + 0.6;
      for (const sx of [-1, 1]) {
        const r = sweepLine(cp.pts.map(p => [p[0], p[1], p[2], p[3]]), rl, { wea: 1 });
        r.applyMatrix4(new THREE.Matrix4().makeRotationZ(sx > 0 ? -slope : slope));
        place(r, [sx * hw / 2, topY + pedH / 2, zFront + 0.02]);
        stone.push(r);
      }
      // roof: two bronze slopes running front to back
      const roofL = Math.hypot(hw + 0.4, pedH) + 0.2;
      for (const sx of [-1, 1]) {
        const b = box(roofL, 0.3, zFront + 0.9); b.translate(0, -0.15, 0);
        b.applyMatrix4(new THREE.Matrix4().makeRotationZ(sx > 0 ? -slope : slope));
        place(b, [sx * (hw + 0.4) / 2, topY + pedH / 2 + 0.75, zFront / 2 - 0.05]);
        gold.push(b); // bronze list (reused name)
      }
      // acroteria
      const acro = [];
      for (const [x, y] of [[0, topY + pedH + 0.95], [-hw, topY + 0.6], [hw, topY + 0.6]]) { const a = new THREE.ConeGeometry(0.45, 1.3, 6); a.translate(0, 0.65, 0); place(a, [x, y, zFront + 0.2]); acro.push(prep(a)); }
      grp.add(mesh(merge(acro), 'gold'));
    }
    // transitional block with the main door opening
    const bw = W * 0.84, bh = topY + pedH * 0.55;
    const side = (bw - dw) / 2;
    for (const sx of [-1, 1]) { stone.push(place(box(side, bh, bd + 0.4, { wea: 1 }), [sx * (dw / 2 + side / 2), 0, -bd / 2 + 0.2])); colliders.push({ type: 'seg', x1: sx * dw / 2, z1: 0.4, x2: sx * bw / 2, z2: 0.4 }); }
    stone.push(place(box(dw + 0.02, bh - F - dhh, bd + 0.4, { wea: 1 }), [0, F + dhh, -bd / 2 + 0.2]));
    stone.push(place(box(dw + 0.04, F, bd + 0.4), [0, 0, -bd / 2 + 0.2]));
    // door frame (gilt bronze architrave) on the block face
    {
      const fw = 0.55, fz = 0.42;
      const fp = new Profile(0, 0, 3); fp.to(0.06, 0).up(0.12).ovolo(0.06, 0.05).up(0.18).cyma(0.08, 0.06).up(0.12).to(0, 0.56);
      const pp = fp.pts.map(p => [p[0], p[1], p[2], p[3]]);
      const fr = K.frameGeometry(dw, dhh, pp, fw);
      place(fr, [0, F + dhh / 2, fz]);
      grp.add(mesh(fr, 'gold'));
      // the bronze doors, swung open into the passage
      const leaf = merge([box(dw / 2 - 0.05, dhh - 0.1, 0.18), ...[0.2, 0.45, 0.7].map(t => place(box(dw / 2 - 0.5, 0.12, 0.26), [0, (dhh - 0.1) * t, 0]))]);
      for (const sx of [-1, 1]) {
        const l = leaf.clone(); l.translate(-sx * (dw / 4 - 0.025), 0, 0);
        l.applyMatrix4(new THREE.Matrix4().makeRotationY(sx * 1.25));
        place(l, [sx * dw / 2, F + 0.02, -0.6]);
        grp.add(mesh(l, 'bronze'));
      }
    }
    slots.push({ kind: 'wall', pos: [-(dw / 2 + side / 2), F + 4.5, 0.42], normal: [0, 0, 1], w: side * 0.7, h: 6 });
    slots.push({ kind: 'wall', pos: [(dw / 2 + side / 2), F + 4.5, 0.42], normal: [0, 0, 1], w: side * 0.7, h: 6 });
    const st = merge(stone); setWeather(st, 1);
    grp.add(mesh(st, 'travertine', { name: 'portico' }));
    if (gold.length) grp.add(mesh(merge(gold), 'verdigris'));
    const ground = (x, z) => {
      if (Math.abs(x) <= W / 2 + 0.6 && z >= -bd && z <= dep) return F;
      if (Math.abs(x) <= W * 0.39 && z > dep && z < dep + 0.3 + run * nSt) { const k = Math.floor((z - dep - 0.3) / run); return rise * (nSt - Math.min(nSt, Math.max(0, k))); }
      return 0;
    };
    // sight: the block either side of the door and over its head, and the roof (two steps stand in for the gable)
    const box3 = (x0, x1, z0, z1, y0, y1) => ({ type: 'seg', x1: x0, z1: (z0 + z1) / 2, x2: x1, z2: (z0 + z1) / 2, t: (z1 - z0) / 2, y0, y1 });
    const occluders = [box3(-bw / 2, -dw / 2, -bd, 0.4, 0, bh), box3(dw / 2, bw / 2, -bd, 0.4, 0, bh), box3(-dw / 2, dw / 2, -bd, 0.4, F + dhh, bh),
      box3(-W / 2, W / 2, -0.3, zFront + 0.4, topY - 0.55, topY + (o.pediment !== false ? pedH * 0.3 : 0)), ...(o.pediment !== false ? [box3(-W / 4, W / 4, -0.3, zFront + 0.4, topY, topY + pedH * 0.72)] : [])];
    const p = part(grp, colliders, slots, ground, occluders);
    p.info = { zFront, topY, pedH, slope, W };
    return p;
  };

  /** Rectangular gilt frame geometry around a w x h opening; profile [[d(out), z(depth)]...] swept with mitred corners. */
  K.frameGeometry = function (w, h, profile, scale = 1) {
    const pts = profile.map(p => [p[0] * scale / 0.56 * 0.56, p[1] * scale / 0.56 * 0.56, p[2] || 0]);
    const mb = new MeshBuilder();
    const corners = d => [[-w / 2 - d, -h / 2 - d], [w / 2 + d, -h / 2 - d], [w / 2 + d, h / 2 + d], [-w / 2 - d, h / 2 + d]];
    const outs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let s = 0; s < 4; s++) {
      const base = mb.count;
      for (let k = 0; k < pts.length; k++) {
        const [dd, zz, oc] = pts[k];
        const prev = pts[Math.max(0, k - 1)], next = pts[Math.min(pts.length - 1, k + 1)];
        const td = next[0] - prev[0], tz = next[1] - prev[1]; const l = Math.hypot(td, tz) || 1;
        const nd = -tz / l, nz = td / l;                 // left normal of the (outward, depth) tangent: faces the viewer on top
        // profile runs from the opening edge outward; its normal should face the viewer (+z) on top
        const cs = corners(dd); const A = cs[s], B = cs[(s + 1) % 4];
        const nx = outs[s][0] * nd, ny = outs[s][1] * nd;
        mb.v(A[0], A[1], zz, nx, ny, nz, oc); mb.v(B[0], B[1], zz, nx, ny, nz, oc);
      }
      for (let k = 0; k < pts.length - 1; k++) mb.quad(base + k * 2, base + k * 2 + 1, base + k * 2 + 3, base + k * 2 + 2);
    }
    const g = mb.build(); fixWinding(g);
    return g;
  };

  /** Gilt picture frame with a picture plane (uv'd) you can texture later.  opts: w=2, h=1.4, frame=0.16, mat='gold'.
   *  Part.picture is the plane mesh; local frame faces +Z, centred at origin. */
  K.frame = function (o = {}) {
    const w = o.w ?? 2, h = o.h ?? 1.4, fw = o.frame ?? 0.16;
    const p = new Profile(0, 0.0, 3); p.to(0.0, 0.04).ovolo(0.05, 0.03).cyma(0.06, 0.04, true).up(0.02).torus(0.04, 0.02).to(0.16, p.y).to(0.16, 0);
    const g = K.frameGeometry(w, h, p.pts.map(q => [q[0] * fw / 0.16, q[1] * fw / 0.16, q[2], q[3]]), 1);
    const grp = new THREE.Group();
    grp.add(mesh(g, o.mat || 'gold'));
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), o.pictureMaterial || new THREE.MeshStandardMaterial({ color: 0x1a1622, roughness: 0.6 }));
    pic.position.z = 0.01; pic.receiveShadow = shadows; grp.add(pic);
    const pt = part(grp, [], [{ kind: 'wall', pos: [0, 0, 0.01], normal: [0, 0, 1], w, h }]);
    pt.picture = pic;
    return pt;
  };

  /** Tholos geometry (shared by K.tholos and K.tholosRing). */
  function tholosGeo(o) {
    const R = o.radius ?? 4, nC = o.columns ?? 10, H = o.height ?? 6, det = Math.min(D(o.detail ?? 0), o.detail ?? 0);
    const key = JSON.stringify(['tholos', R, nC, H, det, o.roof]);
    if (geoCache.has(key)) return geoCache.get(key);
    const stone = [], gold = [];
    const base = new Profile(R + 1.5, 0, 2); for (let k = 0; k < 3; k++) { base.up(0.25, k === 0 ? 0.3 : 0.1); base.out(-0.4); } base.to(0, base.y);
    stone.push(lathe(base, 48, { wea: 0.6 }));
    const y0 = base.y;
    const cg = columnGeometry({ height: H, order: 'ionic', detail: det, flutes: det ? 16 : 0, base: det > 0 });
    for (let k = 0; k < nC; k++) { const a = k / nC * TAU; const s = cg.stone.clone(); place(s, [Math.cos(a) * R, y0, Math.sin(a) * R], -a); stone.push(s); if (cg.capital) { const c = cg.capital.clone(); place(c, [Math.cos(a) * R, y0, Math.sin(a) * R], -a); stone.push(c); } }
    const eh = H * 0.18; const ep = entProfile(eh, cg.D, { sides: 2, res: 2 }).map(p => [R + p[0], p[1], p[2], p[3]]);
    stone.push(place(lathe(ep, 48), [0, y0 + H, 0]));
    // cella with a dark doorway
    stone.push(place(cyl(R * 0.62, R * 0.62, H, 32), [0, y0, 0]));
    // roof
    const ry = y0 + H + eh;
    if ((o.roof ?? 'dome') === 'dome') {
      const rp = new Profile(R + 0.5, ry, 2); rp.up(0.3).to(R * 0.9, rp.y);
      const nd = 10; for (let k = 1; k <= nd; k++) { const a = k / nd * Math.PI / 2; rp._push(R * 0.9 * Math.cos(a) + 0.001, rp.y + 0 + (R * 0.75) * Math.sin(a) - (k > 1 ? (R * 0.75) * Math.sin((k - 1) / nd * Math.PI / 2) : 0) + 0); }
      stone.push(lathe(rp, 48, { wea: 1 }));
    } else {
      stone.push(place(new THREE.ConeGeometry(R + 0.6, R * 0.9, 32, 1, true), [0, ry + R * 0.45, 0]));
    }
    const top = ry + 0.3 + R * 0.75;
    const fin = lathe(new Profile(0.35, 0, 3).ovolo(0.25, 0.1).up(0.6).torus(0.2, 0.1).to(0.06, 1.3).to(0, 1.6), 24);
    place(fin, [0, top - 0.05, 0]); gold.push(fin);
    const res = { stone: merge(stone.map(g => prep(g))), gold: merge(gold), orbY: top + 1.95, R, top };
    setWeather(res.stone, 0.6);
    geoCache.set(key, res);
    return res;
  }

  /** Small round temple.  opts: radius=4, columns=10, height=6, roof='dome'|'cone', hue (orb), detail=0 */
  K.tholos = function (o = {}) {
    const g = tholosGeo(o); const grp = new THREE.Group();
    grp.add(mesh(g.stone, 'travertine')); grp.add(mesh(g.gold, 'gold'));
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(o.hue ?? 0.12, 0.7, 0.6).multiplyScalar(4) }));
    orb.position.y = g.orbY; grp.add(orb);
    return part(grp, [{ type: 'circle', x: 0, z: 0, r: g.R + 1.6 }], [{ kind: 'floor', pos: [0, g.top, 0], normal: [0, 1, 0], w: 2, h: 2 }]);
  };

  /** Ring of instanced tholoi (persona shrines at distance).  opts: radius=110 (ring), templeRadius=4, count=8, phase, hues:[...], + tholos opts */
  K.tholosRing = function (o = {}) {
    const g = tholosGeo({ ...o, radius: o.templeRadius ?? 4 }), n = o.count ?? 8, R = o.radius ?? 110, ph = o.phase ?? 0;
    const grp = new THREE.Group(); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    const mats = [];
    for (let i = 0; i < n; i++) { const a = ph + i / n * TAU; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2); mats.push(m4.clone().compose(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R), q, new THREE.Vector3(1, 1, 1))); }
    for (const [geo, mat] of [[g.stone, 'travertine'], [g.gold, 'gold']]) {
      const im = new THREE.InstancedMesh(geo, M.get(mat), n); mats.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = shadows; im.receiveShadow = shadows; im.computeBoundingSphere(); grp.add(im);
    }
    const orb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    mats.forEach((m, i) => { const mm = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, g.orbY, 0)); orb.setMatrixAt(i, mm); orb.setColorAt(i, new THREE.Color().setHSL((o.hues?.[i]) ?? i / n, 0.75, 0.62).multiplyScalar(5)); });
    grp.add(orb);
    const colliders = mats.map(m => { const p = new THREE.Vector3().setFromMatrixPosition(m); return { type: 'circle', x: p.x, z: p.z, r: g.R + 1.6 }; });
    const pt = part(grp, colliders, []);
    pt.orbs = orb; pt.positions = mats.map(m => new THREE.Vector3().setFromMatrixPosition(m)); pt.orbY = g.orbY;
    return pt;
  };

  /** Round arch on two piers.  opts: span=4, height=6 (to the crown), depth=1.2, pier=0.9 */
  K.arch = function (o = {}) {
    const span = o.span ?? 4, Hh = o.height ?? 6, dp = o.depth ?? 1.2, pw = o.pier ?? 0.9, r = span / 2, spring = Hh - r;
    const geos = [];
    for (const sx of [-1, 1]) { geos.push(place(box(pw, spring, dp, { occBottom: 0.4, wea: 0.6 }), [sx * (r + pw / 2), 0, 0])); geos.push(place(box(pw + 0.2, 0.25, dp + 0.2), [sx * (r + pw / 2), spring - 0.25, 0])); }
    const sh = new THREE.Shape(); const R2 = r + pw * 0.8;
    sh.moveTo(-R2, 0); sh.lineTo(-r, 0); sh.absarc(0, 0, r, Math.PI, 0, true); sh.lineTo(R2, 0); sh.lineTo(R2, R2 + 0.3); sh.lineTo(-R2, R2 + 0.3); sh.lineTo(-R2, 0);
    const ag = new THREE.ExtrudeGeometry(sh, { depth: dp, bevelEnabled: false, curveSegments: 32 }); prep(ag); ag.translate(0, spring, -dp / 2); geos.push(ag);
    const key = place(box(0.5, 0.9, dp + 0.12), [0, Hh - 0.25, 0]); geos.push(key);
    const g = merge(geos); setWeather(g, o.wea ?? 0.6);
    return part(mesh(g, o.stone || 'travertine'), [{ type: 'circle', x: -(r + pw / 2), z: 0, r: pw * 0.7 }, { type: 'circle', x: r + pw / 2, z: 0, r: pw * 0.7 }]);
  };

  /** Obelisk; with `beacon` it becomes a luminous pylon (emissive crown + glow + optional light).
   *  opts: height=14, base=1.4, beacon=false, hue=0.1, light=false */
  K.obelisk = function (o = {}) {
    const Hh = o.height ?? 14, b = o.base ?? 1.4, grp = new THREE.Group();
    const ped = K.plinth({ w: b * 1.9, h: b * 1.5 });
    grp.add(ped.object);
    const y0 = b * 1.5;
    const shaft = new THREE.CylinderGeometry(b * 0.36, b * 0.5, Hh, 4, 6); shaft.rotateY(Math.PI / 4); shaft.translate(0, y0 + Hh / 2, 0);
    prep(shaft, 0, 0.8);
    grp.add(mesh(shaft, o.stone || 'travertine'));
    const pyr = new THREE.ConeGeometry(b * 0.36 * Math.SQRT1_2 * 1.414, b * 0.7, 4); pyr.rotateY(Math.PI / 4); pyr.translate(0, y0 + Hh + b * 0.35, 0);
    grp.add(mesh(prep(pyr), 'gold'));
    if (o.beacon) {
      const col = new THREE.Color().setHSL(o.hue ?? 0.1, 0.7, 0.6);
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(b * 0.32, 0), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(6) }));
      crown.position.y = y0 + Hh + b * 1.05; crown.scale.y = 1.6; grp.add(crown);
      const F = fx();
      if (F) { const gl = F.glow({ color: col, size: b * 5, intensity: 1.0 }); gl.position.copy(crown.position); grp.add(gl); }
      if (o.light) { const L = new THREE.PointLight(col, o.light, 30, 1.6); L.position.copy(crown.position); grp.add(L); }
    }
    return part(grp, [{ type: 'circle', x: 0, z: 0, r: b * 1.2 }]);
  };

  /** Bronze tripod brazier with fire and (optionally) a warm point light.  opts: scale=1, light=intensity|0, distance=14 */
  K.brazier = function (o = {}) {
    const s = o.scale ?? 1, grp = new THREE.Group();
    const bowl = new Profile(0.0, 1.05 * s, 4); bowl.to(0.12 * s, 1.0 * s).ovolo(0.25 * s, 0.45 * s).up(0.04 * s).out(0.06 * s).up(0.05 * s).to(0.5 * s, bowl.y).to(0.0, bowl.y - 0.12 * s);
    const geos = [lathe(bowl, 32)];
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * TAU; const leg = new THREE.CylinderGeometry(0.035 * s, 0.05 * s, 1.15 * s, 8); leg.translate(0, 0.575 * s, 0);
      leg.applyMatrix4(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), -0.22));
      place(leg, [Math.cos(a) * 0.32 * s, 0, Math.sin(a) * 0.32 * s]); geos.push(prep(leg));
      const foot = new THREE.SphereGeometry(0.08 * s, 10, 8); place(foot, [Math.cos(a) * 0.45 * s, 0.05 * s, Math.sin(a) * 0.45 * s]); geos.push(prep(foot));
    }
    const ring = new THREE.TorusGeometry(0.3 * s, 0.025 * s, 6, 24); ring.rotateX(Math.PI / 2); ring.translate(0, 0.45 * s, 0); geos.push(prep(ring));
    grp.add(mesh(merge(geos), o.mat || 'bronze'));
    const F = fx();
    const top = new THREE.Vector3(0, 1.3 * s, 0);
    if (F) { const f = F.fire({ size: 0.9 * s }); f.position.set(0, 1.18 * s, 0); grp.add(f); }
    if (o.light) {
      const L = new THREE.PointLight(0xff9a4a, o.light, o.distance ?? 14, 1.7); L.position.set(0, 1.7 * s, 0); grp.add(L);
      grp.userData.light = L;
    }
    return part(grp, [{ type: 'circle', x: 0, z: 0, r: 0.6 * s }], [], null);
  };

  /** Circular basin with a molded curb and still water.  opts: radius=3, depth=0.5 */
  K.pool = function (o = {}) {
    const R = o.radius ?? 3, grp = new THREE.Group();
    const curb = new Profile(R + 0.45, 0, 3); curb.up(0.3, 0.3).ovolo(0.1, 0.06).up(0.06).to(R, curb.y).up(-0.01).to(R, -0.4);
    grp.add(mesh(lathe(curb, 96, { wea: 0.6 }), o.stone || 'travertine'));
    const w = new THREE.CircleGeometry(R, 64); w.rotateX(-Math.PI / 2); w.translate(0, 0.32, 0);
    grp.add(mesh(prep(w), o.water || 'water', { cast: false }));
    return part(grp, [{ type: 'circle', x: 0, z: 0, r: R + 0.45 }]);
  };

  /** Tree.  opts: kind='cypress'|'olive', height, seed */
  K.tree = function (o = {}) {
    const kind = o.kind ?? 'cypress', rnd = mulberry32(o.seed ?? 7), grp = new THREE.Group();
    if (kind === 'cypress') {
      const Hh = o.height ?? 12;
      grp.add(mesh(cyl(0.12, 0.2, 1.5, 8), 'bark'));
      const g = new THREE.SphereGeometry(1, 18, 36);
      const p = g.attributes.position; const ph = rnd() * 10, ph2 = rnd() * 10;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const t = Math.acos(Math.max(-1, Math.min(1, -y))) / Math.PI;   // 0 bottom .. 1 top, even in latitude
        const prof = (0.55 + 0.45 * Math.sin(Math.min(1, t / 0.18) * Math.PI / 2)) * (1 - Math.pow(t, 2.4)) + 0.02;
        const a = Math.atan2(z, x);
        const n = 1 + 0.16 * Math.sin(t * 31 + ph + a * 4) * Math.sin(a * 3 + t * 7 + ph2) + 0.09 * Math.sin(t * 67 + a * 9) + 0.05 * Math.sin(t * 140 + a * 17);
        const rr = Math.hypot(x, z) || 1;
        const R = prof * Hh * 0.072 * n;
        p.setXYZ(i, x / rr * R * Math.min(1, rr * 4), 0.9 + t * Hh, z / rr * R * Math.min(1, rr * 4));
      }
      g.computeVertexNormals(); prep(g, 0, 0);
      const o2 = g.attributes.aOcc; for (let i = 0; i < p.count; i++) o2.setX(i, 0.5 * Math.max(0, 1 - (p.getY(i) - 0.9) / (Hh * 0.35)));
      grp.add(mesh(g, 'foliage'));
      return part(grp, [{ type: 'circle', x: 0, z: 0, r: 0.6 }]);
    }
    // olive / broadleaf: gnarled trunk + clustered canopy blobs
    const Hh = o.height ?? 5;
    const trunk = cyl(0.14, 0.28, Hh * 0.55, 8); grp.add(mesh(trunk, 'bark'));
    const blobs = [];
    for (let k = 0; k < 7; k++) {
      const s = new THREE.IcosahedronGeometry(1, 2); const r = 0.9 + rnd() * 0.9;
      const pp = s.attributes.position; for (let i = 0; i < pp.count; i++) { const f = 1 + 0.18 * Math.sin(pp.getX(i) * 7 + k) * Math.sin(pp.getZ(i) * 6 + pp.getY(i) * 4); pp.setXYZ(i, pp.getX(i) * f, pp.getY(i) * f * 0.75, pp.getZ(i) * f); }
      s.computeVertexNormals(); s.scale(r, r, r); const a = rnd() * TAU, d = rnd() * 1.4;
      s.translate(Math.cos(a) * d, Hh * 0.6 + rnd() * Hh * 0.35, Math.sin(a) * d); blobs.push(prep(s));
    }
    grp.add(mesh(merge(blobs), 'foliage'));
    return part(grp, [{ type: 'circle', x: 0, z: 0, r: 0.5 }]);
  };

  /** Distant ridge line closing the horizon: a ring of low hills that the height fog turns into
   *  layered silhouettes.  opts: radius=1100, height=55, seed=5, segments=256, material='grass' */
  K.range = function (o = {}) {
    const R = o.radius ?? 1100, Hh = o.height ?? 55, n = o.segments ?? 512, rnd = mulberry32(o.seed ?? 5);
    const ph = [rnd() * 10, rnd() * 10, rnd() * 10, rnd() * 10];
    const mb = new MeshBuilder();
    // ridged sum of sines: sharp crests, soft valleys, a few dominant peaks
    const rid = x => 1 - Math.abs(Math.sin(x));
    const hAt = a => { const v = 0.32 + 0.22 * Math.sin(a * 2 + ph[0]) + 0.16 * Math.sin(a * 5 + ph[1]) + 0.14 * rid(a * 9 + ph[2]) * (0.6 + 0.4 * Math.sin(a * 3 + ph[3])) + 0.06 * rid(a * 23 + ph[3]) + 0.025 * Math.sin(a * 61);
      return Math.max(0.04, Math.pow(Math.max(v, 0), 1.3)) * Hh; };
    for (let i = 0; i <= n; i++) {
      // the slope faces the centre: foot nearer, crest farther
      const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), h = hAt(a), r0 = R - Math.max(60, h * 2.4);
      mb.v(c * r0, -2, s * r0, -c * 0.3, 0.95, -s * 0.3, 0, 0); mb.v(c * R, h, s * R, -c * 0.6, 0.8, -s * 0.6, 0, 0);
    }
    for (let i = 0; i < n; i++) { const a = i * 2; mb.quad(a, a + 2, a + 3, a + 1); }
    const g = fixWinding(mb.build());
    const m = mesh(g, o.material || 'grass', { cast: false, receive: false });
    return part(m);
  };

  /** Monumental gate: two battered pylons, a corniced lintel and a luminous veil.  opts: width=6, height=10, hue=0.6 */
  K.gate = function (o = {}) {
    const W = o.width ?? 6, Hh = o.height ?? 10, hue = o.hue ?? 0.6, grp = new THREE.Group();
    const geos = [];
    for (const sx of [-1, 1]) {
      const py = new THREE.CylinderGeometry(0.95, 1.35, Hh, 4, 4); py.rotateY(Math.PI / 4); py.translate(sx * (W / 2 + 1.2), Hh / 2, 0); geos.push(prep(py, 0, 0.8));
      geos.push(place(box(2.4, 0.4, 2.4), [sx * (W / 2 + 1.2), Hh, 0]));
    }
    geos.push(place(box(W + 4.4, 1.1, 1.8), [0, Hh - 1.1, 0]));
    const cor = sweepLine(new Profile(0, 0, 3).to(0.95, 0).up(0.2).ovolo(0.2, 0.3).up(0.25).to(-0.95, 0.65).to(-0.95, 0).pts.map(p => [p[0], p[1], p[2], p[3]]), W + 5.2);
    place(cor, [0, Hh, 0]); geos.push(cor);
    const g = merge(geos); groundOcc(g, 0, 0.8, 0.4);
    grp.add(mesh(g, o.stone || 'travertine'));
    const F = fx();
    if (F && F.veil) { const v = F.veil({ width: W, height: Hh - 1.1, hue }); grp.add(v); }
    return part(grp, [{ type: 'circle', x: -(W / 2 + 1.2), z: 0, r: 1.4 }, { type: 'circle', x: W / 2 + 1.2, z: 0, r: 1.4 }]);
  };
}
