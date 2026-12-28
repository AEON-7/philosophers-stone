// Domes and drums: coffered ellipsoidal dome with real stepped recesses (lapis panels, gold
// rosettes), oculus throat, exterior shell with step rings; drum wall with true door openings,
// parallel jambs, soffits and rectangular niches cut through the inner face.
import { THREE } from './engine.js';
import { MeshBuilder, Profile, lathe, merge, place, prep, box, groundOcc, fixWinding, TAU } from './geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * Coffered dome geometry (interior surface faces inward).
 * a: horizontal radius, b: vertical semi-axis, y0: springline height.
 * Returns { shell, panels, rosettes, exterior, oculusLip, phiTop }.
 */
export function domeGeometry(o = {}) {
  const a = o.radius ?? 18, b = o.height ?? a, y0 = o.springY ?? 0;
  const rows = o.rings ?? 5, cols = o.coffers ?? 28, ocR = o.oculus ?? 3.5;
  const steps = o.steps ?? 3, detail = o.detail ?? 2, shellT = o.thickness ?? 1.6;
  const coffered = (o.shell ?? 'coffered') === 'coffered';
  const phiTop = Math.acos(Math.min(0.999, ocR / a));
  const phi0 = o.cofferStart ?? 0.1, phi1 = o.cofferEnd ?? Math.min(phiTop - 0.18, 1.12);
  const P = (th, ph, d = 0) => V((a + d) * Math.cos(ph) * Math.cos(th), y0 + (b + d) * Math.sin(ph), (a + d) * Math.cos(ph) * Math.sin(th));
  const Nin = (th, ph) => V(-Math.cos(ph) * Math.cos(th) / a, -Math.sin(ph) / b, -Math.cos(ph) * Math.sin(th) / a).normalize();
  const shell = new MeshBuilder(), panels = new MeshBuilder(), ros = [];
  const sub = detail >= 2 ? 3 : 2;
  // smooth bands: below the coffers and above them to the oculus
  const band = (pa, pb, nv) => shell.grid(cols * 4, nv, (u, v) => { const th = u * TAU, ph = pa + (pb - pa) * v; return { p: P(th, ph), n: Nin(th, ph), occ: 0 }; }, 0, true);
  if (!coffered) { band(0, phiTop, 24); }
  else {
    band(0, phi0, 2);
    band(phi1, phiTop, 6);
    const dTh = TAU / cols, dPh = (phi1 - phi0) / rows;
    const rib = o.rib ?? 0.34, stepW = o.stepW ?? 0.16, depth = o.depth ?? 0.22;
    // surface patch on the ellipsoid at depth d over [t0,t1]x[p0,p1]
    const patch = (mb, t0, t1, p0, p1, d, occ) => mb.grid(sub, sub, (u, v) => { const th = t0 + (t1 - t0) * u, ph = p0 + (p1 - p0) * v; return { p: P(th, ph, d), n: Nin(th, ph), occ }; }, 0, true);
    for (let r = 0; r < rows; r++) {
      const pa = phi0 + r * dPh, pb = pa + dPh;
      const pm = (pa + pb) / 2, arc = a * Math.cos(pm); // horizontal metres per radian at row middle
      const vScale = Math.hypot(a * Math.sin(pm), b * Math.cos(pm)); // metres per radian vertically
      for (let c = 0; c < cols; c++) {
        const ta = c * dTh, tb = ta + dTh;
        // rect k: angular insets
        const rect = k => {
          const ih = (rib / 2 + k * stepW) / arc, iv = (rib / 2 + k * stepW) / vScale;
          const lift = (k * stepW * 0.45) / vScale; // perspective correction: recess drifts up toward the oculus
          return [ta + ih, tb - ih, pa + iv + lift, pb - iv + lift * 0.4];
        };
        const R0 = rect(0);
        // ribs (frame between the cell boundary and rect0) at the surface
        patch(shell, ta, tb, pa, R0[2], 0, 0); patch(shell, ta, tb, R0[3], pb, 0, 0);
        patch(shell, ta, R0[0], R0[2], R0[3], 0, 0); patch(shell, R0[1], tb, R0[2], R0[3], 0, 0);
        for (let k = 0; k < steps; k++) {
          const Ra = rect(k), Rb = rect(k + 1), da = k * depth, db = (k + 1) * depth;
          const oa = 0.15 + 0.2 * k, ob = 0.3 + 0.2 * k;
          // risers around Ra going from depth da to db (normals face the coffer centre)
          const ctr = P((Ra[0] + Ra[1]) / 2, (Ra[2] + Ra[3]) / 2, da);
          const edges = [[Ra[0], Ra[2], Ra[1], Ra[2]], [Ra[1], Ra[2], Ra[1], Ra[3]], [Ra[1], Ra[3], Ra[0], Ra[3]], [Ra[0], Ra[3], Ra[0], Ra[2]]];
          for (const [t0, p0, t1, p1] of edges) {
            for (let s = 0; s < sub; s++) {
              const u0 = s / sub, u1 = (s + 1) / sub;
              const A = P(t0 + (t1 - t0) * u0, p0 + (p1 - p0) * u0, da), B = P(t0 + (t1 - t0) * u1, p0 + (p1 - p0) * u1, da);
              const C = P(t0 + (t1 - t0) * u1, p0 + (p1 - p0) * u1, db), D = P(t0 + (t1 - t0) * u0, p0 + (p1 - p0) * u0, db);
              const mid = A.clone().add(C).multiplyScalar(0.5);
              shell.flat(A, B, C, D, [oa, oa, ob, ob], 0, ctr.clone().sub(mid));
            }
          }
          // ledge from Ra to Rb at depth db (the last level is the lapis panel)
          if (k < steps - 1) {
            patch(shell, Ra[0], Ra[1], Ra[2], Rb[2], db, ob); patch(shell, Ra[0], Ra[1], Rb[3], Ra[3], db, ob);
            patch(shell, Ra[0], Rb[0], Rb[2], Rb[3], db, ob); patch(shell, Rb[1], Ra[1], Rb[2], Rb[3], db, ob);
          } else {
            patch(panels, Ra[0], Ra[1], Ra[2], Ra[3], db, 0.25);
            ros.push({ th: (Ra[0] + Ra[1]) / 2, ph: (Ra[2] + Ra[3]) / 2, d: db, size: Math.min((Ra[1] - Ra[0]) * arc, (Ra[3] - Ra[2]) * vScale) });
          }
        }
      }
    }
  }
  // rosettes: eight-pointed gilt stars, slightly proud of the lapis panel
  let rosettes = null;
  if (ros.length) {
    const star = new THREE.Shape(); const n = 8;
    for (let k = 0; k <= n * 2; k++) { const ang = k / (n * 2) * TAU, rr = k % 2 ? 0.42 : 1.0; const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr; if (k === 0) star.moveTo(x, y); else star.lineTo(x, y); }
    const sg = new THREE.ExtrudeGeometry(star, { depth: 0.04, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
    prep(sg, 0, 0);
    const list = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (const r of ros) {
      const g = sg.clone(); const s = r.size * 0.2;
      const p = P(r.th, r.ph, r.d - 0.03), n = Nin(r.th, r.ph);
      q.setFromUnitVectors(V(0, 0, 1), n);
      m4.compose(p, q, V(s, s, s)); g.applyMatrix4(m4); list.push(g);
    }
    rosettes = merge(list); sg.dispose();
  }
  // oculus throat (from the inner surface up through the shell) and its gilt lip
  const yIn = y0 + b * Math.sin(phiTop), yOut = yIn + shellT;
  const throat = lathe([[ocR, yIn, 0.1, false], [ocR, yOut, 0.3, false]], 64);
  // flip to face inward (toward the axis)
  { const n = throat.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), n.getY(i), -n.getZ(i)); fixWinding(throat); }
  const oculusLip = lathe([[ocR + 0.02, yIn + 0.25, 0.2, true], [ocR - 0.06, yIn + 0.25, 0.2, true], [ocR - 0.06, yIn - 0.18, 0, true], [ocR + 0.7, yIn - 0.04, 0, true]], 96);
  const outerLip = lathe(new Profile(ocR + 1.1, yOut, 4).torus(0.35, 0.12).to(ocR, yOut + 0.35).to(ocR, yOut), 96, { wea: 1 });
  // exterior shell: an ellipsoid cap from the drum top with step rings at its base
  let exterior = null;
  if (o.exterior !== false) {
    const A = a + (o.wall ?? 5) * 0.9, Bv = yOut - y0, ext = new MeshBuilder();
    const Hd = y0 + (o.extBase ?? 2.5), Rd = o.drumOuter ?? (a + (o.wall ?? 5));
    const rCap = y => A * Math.sqrt(Math.max(0, 1 - ((y - y0) / Bv) ** 2));
    const capStart = Math.asin(Math.min(0.99, (Hd - y0) / Bv));
    const phT = Math.acos(Math.min(0.999, (ocR + 0.9) / A));
    ext.grid(cols * 4, 28, (u, v) => {
      const th = u * TAU, ph = capStart + (phT - capStart) * v;
      const p = V(A * Math.cos(ph) * Math.cos(th), y0 + Bv * Math.sin(ph), A * Math.cos(ph) * Math.sin(th));
      const n = V(Math.cos(ph) * Math.cos(th) / A, Math.sin(ph) / Bv, Math.cos(ph) * Math.sin(th) / A).normalize();
      return { p, n, occ: 0, wea: 1 };
    }, 1);
    const top = ext.build(); fixWinding(top);
    const ring = lathe([[A * Math.cos(phT), y0 + Bv * Math.sin(phT), 0, true], [ocR + 1.1, yOut, 0, true]], 96, { wea: 1 });
    // stepped rings (Pantheon) wrapping the haunch, each hugging the cap a little closer
    const sr = new Profile(Rd - 0.3, Hd, 3); const ns = o.stepRings ?? 5, sh = o.stepRise ?? 0.75;
    for (let k = 0; k < ns; k++) {
      sr.up(sh, 0.15);
      const yk = sr.y, rn = k < ns - 1 ? Math.min(sr.r - 0.3, rCap(yk) + 0.15 + 0.7 * (ns - 1 - k) / ns) : rCap(yk) - 0.05;
      sr.to(rn, yk);
    }
    const steps_ = lathe(sr, 128, { wea: 1 });
    exterior = merge([top, ring, steps_, outerLip]);
  }
  return { shell: fixWinding(shell.build()), panels: panels.count ? fixWinding(panels.build()) : null, rosettes, oculusLip, throat, exterior, yIn, yOut, phiTop };
}

/**
 * Drum wall with door openings and niches.
 * radius: inner radius, thickness, height.
 * doors: [{ angle, width, height }] (angle = atan2(z,x) of the door axis)
 * niches: [{ angle, width, height, sill, depth }]
 */
export function drumGeometry(o = {}) {
  const Ri = o.radius ?? 18, T = o.thickness ?? 5, H = o.height ?? 16, Ro = Ri + T;
  const doors = o.doors ?? [], niches = o.niches ?? [];
  const detail = o.detail ?? 2, step = (detail >= 2 ? 1.25 : 2.5) * Math.PI / 180;
  const inner = new MeshBuilder(), outer = new MeshBuilder();
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  // breakpoints for the inner and outer circles
  const featIn = [], featOut = [];
  for (const d of doors) {
    const hw = d.width / 2;
    featIn.push({ kind: 'door', a: d.angle, h0: wrap(d.angle - Math.asin(hw / Ri)), h1: wrap(d.angle + Math.asin(hw / Ri)), y0: 0, y1: d.height, src: d });
    featOut.push({ kind: 'door', a: d.angle, h0: wrap(d.angle - Math.asin(hw / Ro)), h1: wrap(d.angle + Math.asin(hw / Ro)), y0: 0, y1: d.height, src: d });
  }
  for (const n of niches) {
    const hw = n.width / 2;
    featIn.push({ kind: 'niche', a: n.angle, h0: wrap(n.angle - Math.asin(hw / Ri)), h1: wrap(n.angle + Math.asin(hw / Ri)), y0: n.sill ?? 0.9, y1: (n.sill ?? 0.9) + n.height, src: n });
  }
  const ys = [0, 0.35, 1.2, 2.6, H * 0.5, H - 0.6, H];
  function wall(mb, R, feats, sign, wea) {
    // angular stations: regular steps + every feature edge
    const st = new Set();
    for (let a = -Math.PI; a < Math.PI - 1e-9; a += step) st.add(+a.toFixed(6));
    for (const f of feats) { st.add(+f.h0.toFixed(6)); st.add(+f.h1.toFixed(6)); }
    const A = [...st].sort((x, y) => x - y); A.push(A[0] + TAU);
    for (let k = 0; k < A.length - 1; k++) {
      const a0 = A[k], a1 = A[k + 1], am = wrap((a0 + a1) / 2);
      const f = feats.find(f => { const lo = f.h0, hi = f.h1; return lo < hi ? am > lo && am < hi : am > lo || am < hi; });
      const holes = f ? [[f.y0, f.y1]] : [];
      let yl = ys.slice();
      if (f) { yl.push(f.y0, f.y1); yl = [...new Set(yl.map(v => +v.toFixed(5)))].sort((x, y) => x - y).filter(y => !(y > f.y0 + 1e-5 && y < f.y1 - 1e-5)); }
      for (let j = 0; j < yl.length - 1; j++) {
        const y0 = yl[j], y1 = yl[j + 1];
        if (holes.some(([h0, h1]) => y0 >= h0 - 1e-5 && y1 <= h1 + 1e-5)) continue;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const oc = y => 0.5 * Math.pow(Math.max(0, 1 - y / 1.4), 2);
        const i0 = mb.v(R * c0, y0, R * s0, sign * c0, 0, sign * s0, oc(y0), wea), i1 = mb.v(R * c1, y0, R * s1, sign * c1, 0, sign * s1, oc(y0), wea);
        const i2 = mb.v(R * c1, y1, R * s1, sign * c1, 0, sign * s1, oc(y1), wea), i3 = mb.v(R * c0, y1, R * s0, sign * c0, 0, sign * s0, oc(y1), wea);
        mb.quad(i0, i1, i2, i3);
      }
    }
  }
  wall(inner, Ri, featIn, -1, 0);
  wall(outer, Ro, featOut, 1, 1);
  const reveals = new MeshBuilder();
  // door jambs (parallel) and soffit, running through the wall
  for (const d of doors) {
    const ax = V(Math.cos(d.angle), 0, Math.sin(d.angle)), tg = V(-Math.sin(d.angle), 0, Math.cos(d.angle));
    const hw = d.width / 2, di = Math.sqrt(Ri * Ri - hw * hw), dO = Math.sqrt(Ro * Ro - hw * hw);
    for (const s of [-1, 1]) {
      const pI = ax.clone().multiplyScalar(di).addScaledVector(tg, s * hw), pO = ax.clone().multiplyScalar(dO).addScaledVector(tg, s * hw);
      const n = tg.clone().multiplyScalar(-s);
      const ys2 = [0, 0.4, 1.4, d.height];
      for (let j = 0; j < ys2.length - 1; j++) {
        const oc = y => 0.45 * Math.pow(Math.max(0, 1 - y / 1.4), 2) + 0.15;
        reveals.flat(pI.clone().setY(ys2[j]), pO.clone().setY(ys2[j]), pO.clone().setY(ys2[j + 1]), pI.clone().setY(ys2[j + 1]), [oc(ys2[j]), oc(ys2[j]), oc(ys2[j + 1]), oc(ys2[j + 1])], 0, n);
      }
    }
    const a = ax.clone().multiplyScalar(di), bO = ax.clone().multiplyScalar(dO);
    const L = a.clone().addScaledVector(tg, -hw).setY(d.height), R = a.clone().addScaledVector(tg, hw).setY(d.height);
    const LO = bO.clone().addScaledVector(tg, -hw).setY(d.height), RO = bO.clone().addScaledVector(tg, hw).setY(d.height);
    reveals.flat(L, R, RO, LO, [0.3, 0.3, 0.3, 0.3], 0, V(0, -1, 0));
    // the arc-shaped slivers between the straight soffit edge and the curved wall faces
    for (const [R_, dd, sgn] of [[Ri, di, -1], [Ro, dO, 1]]) {
      const n = 6, aa = Math.asin(hw / R_);
      for (let k = 0; k < n; k++) {
        const t0 = -aa + 2 * aa * k / n, t1 = -aa + 2 * aa * (k + 1) / n;
        const p0 = V(Math.cos(d.angle + t0) * R_, d.height, Math.sin(d.angle + t0) * R_), p1 = V(Math.cos(d.angle + t1) * R_, d.height, Math.sin(d.angle + t1) * R_);
        const q0 = ax.clone().multiplyScalar(dd).addScaledVector(tg, Math.sin(t0) * R_).setY(d.height), q1 = ax.clone().multiplyScalar(dd).addScaledVector(tg, Math.sin(t1) * R_).setY(d.height);
        reveals.flat(p0, p1, q1, q0, [0.3, 0.3, 0.3, 0.3], 0, V(0, -1, 0));
      }
    }
  }
  // niches: rectangular recesses with a back wall (art slot), sides, sill and soffit
  const slots = [];
  for (const n of niches) {
    const ax = V(Math.cos(n.angle), 0, Math.sin(n.angle)), tg = V(-Math.sin(n.angle), 0, Math.cos(n.angle));
    const hw = n.width / 2, dep = n.depth ?? 1.2, y0 = n.sill ?? 0.9, y1 = y0 + n.height;
    const di = Math.sqrt(Ri * Ri - hw * hw), back = Ri + dep;
    const corner = (s, dist, y) => ax.clone().multiplyScalar(dist).addScaledVector(tg, s * hw).setY(y);
    // back wall
    const nb = ax.clone().negate();
    reveals.flat(corner(-1, back, y0), corner(1, back, y0), corner(1, back, y1), corner(-1, back, y1), [0.45, 0.45, 0.25, 0.25], 0, nb);
    for (const s of [-1, 1]) reveals.flat(corner(s, di, y0), corner(s, back, y0), corner(s, back, y1), corner(s, di, y1), [0.2, 0.45, 0.3, 0.1], 0, tg.clone().multiplyScalar(-s));
    // sill and soffit (front edge follows the arc)
    const aa = Math.asin(hw / Ri), m = 6;
    for (let k = 0; k < m; k++) {
      const t0 = -aa + 2 * aa * k / m, t1 = -aa + 2 * aa * (k + 1) / m;
      const f0 = V(Math.cos(n.angle + t0) * Ri, 0, Math.sin(n.angle + t0) * Ri), f1 = V(Math.cos(n.angle + t1) * Ri, 0, Math.sin(n.angle + t1) * Ri);
      const b0 = ax.clone().multiplyScalar(back).addScaledVector(tg, Math.sin(t0) * Ri), b1 = ax.clone().multiplyScalar(back).addScaledVector(tg, Math.sin(t1) * Ri);
      reveals.flat(f0.clone().setY(y0), f1.clone().setY(y0), b1.clone().setY(y0), b0.clone().setY(y0), [0.1, 0.1, 0.4, 0.4], 0, V(0, 1, 0));
      reveals.flat(f0.clone().setY(y1), f1.clone().setY(y1), b1.clone().setY(y1), b0.clone().setY(y1), [0.25, 0.25, 0.5, 0.5], 0, V(0, -1, 0));
    }
    const c = ax.clone().multiplyScalar(back - 0.02).setY(y0 + n.height / 2);
    slots.push({ kind: 'wall', pos: [c.x, c.y, c.z], normal: [nb.x, 0, nb.z], w: n.width * 0.8, h: n.height * 0.8 });
  }
  // top annulus
  const top = lathe([[Ri, H, 0, true], [Ro, H, 0, true]], 128);
  return { inner: fixWinding(inner.build()), outer: fixWinding(outer.build()), reveals: reveals.count ? fixWinding(reveals.build()) : null, top, slots, Ri, Ro, H };
}
