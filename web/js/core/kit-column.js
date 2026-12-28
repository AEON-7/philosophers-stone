// Classical column: Attic base, fluted shaft with entasis and flute stops, Doric / Ionic /
// Corinthian capitals.  Returns raw geometries ({stone, capital}) so colonnades can instance them.
import { THREE } from './engine.js';
import { MeshBuilder, Profile, lathe, merge, place, prep, box, groundOcc, fixWinding, TAU } from './geo.js';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Fluted shaft between y0 and y1 with radius r(y) = entasis(r0 -> r1). */
function shaft({ y0, y1, r0, r1, flutes, fillet, depthK, segPer, rows, wea }) {
  const h = y1 - y0;
  const R = t => (t < 1 / 3 ? r0 : r0 - (r0 - r1) * Math.pow((t - 1 / 3) / (2 / 3), 1.6));
  const stop = Math.min(0.6, h * 0.05);
  const groove = phi => {
    if (fillet > 0) { if (phi < fillet) return 0; const u = (phi - fillet) / (1 - fillet); return Math.sqrt(Math.max(0, 1 - (2 * u - 1) * (2 * u - 1))); }
    return Math.pow(Math.sin(Math.PI * phi), 0.8);
  };
  // angular stations within one flute
  const st = [];
  if (fillet > 0) { st.push(0); for (let k = 0; k < segPer; k++) st.push(fillet + (1 - fillet) * k / segPer); }
  else for (let k = 0; k < segPer; k++) st.push(k / segPer);
  const N = flutes * st.length;
  const ys = [];
  const nb = Math.max(4, Math.round(rows * 0.18));
  for (let k = 0; k <= nb; k++) ys.push((k / nb) * stop * 1.2);
  const mid = rows;
  for (let k = 1; k < mid; k++) { const y = stop * 1.2 + (h - stop * 2.4) * k / mid; ys.push(y); }
  for (let k = nb; k >= 0; k--) ys.push(h - (k / nb) * stop * 1.2);
  const P = (theta, y) => {
    const t = y / h, phi = ((theta / TAU) * flutes) % 1;
    const d = depthK * r0 * sstep(0, stop, y) * sstep(h, h - stop, y);
    const g = groove(phi < 0 ? phi + 1 : phi);
    const r = R(t) - d * g;
    return [r * Math.cos(theta), y0 + y, r * Math.sin(theta), g * (d / (depthK * r0 + 1e-6))];
  };
  const mb = new MeshBuilder();
  const e = 1e-3;
  for (let j = 0; j < ys.length; j++) {
    for (let i = 0; i < N; i++) {
      const f = Math.floor(i / st.length), theta = (f + st[i % st.length]) / flutes * TAU;
      const p = P(theta, ys[j]);
      const pa = P(theta + e, ys[j]), pb = P(theta - e, ys[j]);
      const pc = P(theta, Math.min(h, ys[j] + e)), pd = P(theta, Math.max(0, ys[j] - e));
      const tA = new THREE.Vector3(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
      const tB = new THREE.Vector3(pc[0] - pd[0], pc[1] - pd[1], pc[2] - pd[2]);
      const n = tB.cross(tA).normalize();
      if (n.x * Math.cos(theta) + n.z * Math.sin(theta) < 0) n.negate();
      const endOcc = 0.25 * (1 - sstep(0, 0.5, ys[j]));
      mb.v(p[0], p[1], p[2], n.x, n.y, n.z, Math.min(1, p[3] * 0.42 + endOcc), wea);
    }
  }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < N; i++) {
    const a = j * N + i, b = j * N + (i + 1) % N, c = (j + 1) * N + (i + 1) % N, d = (j + 1) * N + i;
    mb.quad(a, d, c, b);
  }
  return fixWinding(mb.build());
}

function acanthusLeaf(mb, { theta0, y0, h, w, rAt, D, curl, lean, nu, nv, wea }) {
  const F = (u, v) => {
    const lobes = 1 - 0.22 * Math.abs(Math.sin(v * Math.PI * 4.5));
    const W = w * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)), 0.6) * lobes;
    const y = y0 + h * v - h * 0.16 * Math.pow(sstep(0.7, 1, v), 2);
    const rb = rAt(Math.min(y, y0 + h));
    const off = 0.028 * D * (1 - u * u) + 0.012 * D * Math.exp(-((u / 0.16) ** 2)) + lean * D * v + curl * D * Math.pow(sstep(0.5, 1, v), 2);
    // edges of each lobe cup forward slightly
    const cup = 0.02 * D * u * u * Math.abs(Math.sin(v * Math.PI * 4.5));
    const r = rb + off + cup;
    const th = theta0 + (u * W) / Math.max(rb, 0.05);
    return new THREE.Vector3(r * Math.cos(th), y, r * Math.sin(th));
  };
  const e = 1e-3;
  for (const side of [1, -1]) {
    const base = mb.count;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = -1 + 2 * i / nu, v = j / nv;
      const p = F(u, v);
      const du = F(Math.min(1, u + e), v).sub(F(Math.max(-1, u - e), v));
      const dv = F(u, Math.min(1, v + e)).sub(F(u, Math.max(0, v - e)));
      const n = dv.cross(du).normalize();
      const outward = new THREE.Vector3(Math.cos(theta0), 0, Math.sin(theta0));
      if (n.dot(outward) < 0) n.negate();
      if (side < 0) { n.negate(); p.addScaledVector(n, 0.006 * D); }
      mb.v(p.x, p.y, p.z, n.x, n.y, n.z, 0.45 * (1 - v) * (1 - v) + 0.15 * Math.abs(u) * (1 - v), wea);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1;
      mb.quad(a, b, c, d);
    }
  }
}

function spiralTube(points, radius, radial = 6, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  const g = new THREE.TubeGeometry(curve, Math.max(8, Math.round(points.length * 1.6)), radius, radial, closed);
  return prep(g);
}

/** Volute spiral points in a plane: centre c, in-plane axes ax (horizontal) and ay (vertical). */
function voluteSpiral(c, ax, ay, r0, turns = 1.6, n = 24, startA = 0) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, a = startA + t * turns * TAU, r = r0 * (1 - 0.82 * t);
    pts.push(c.clone().addScaledVector(ax, Math.cos(a) * r).addScaledVector(ay, Math.sin(a) * r));
  }
  return pts;
}

function concaveAbacus(s, bow, h, chamfer, seg = 6) {
  const shape = new THREE.Shape();
  const c = chamfer;
  const corners = [[s, -s + c, s, s - c], [s - c, s, -s + c, s], [-s, s - c, -s, -s + c], [-s + c, -s, s - c, -s]];
  // side k goes from corner end to next corner start, bowing toward the centre
  shape.moveTo(corners[0][0], corners[0][1]);
  for (let k = 0; k < 4; k++) {
    const [x0, z0, x1, z1] = corners[k];
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const l = Math.hypot(mx, mz) || 1;
    shape.quadraticCurveTo(mx - (mx / l) * bow * 2, mz - (mz / l) * bow * 2, x1, z1);
    const nxt = corners[(k + 1) % 4];
    shape.lineTo(nxt[0], nxt[1]);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: h * 0.18, bevelThickness: h * 0.18, bevelSegments: 2, curveSegments: seg });
  g.rotateX(-Math.PI / 2);
  g.translate(0, h * 0.18, 0);
  return prep(g);
}

/**
 * Column geometry.  Returns { stone, capital, height, D } (geometries, origin at the column foot).
 * opts: height, order ('doric'|'ionic'|'corinthian'), flutes, detail (0|1|2), diameter, base (bool), wea
 */
export function columnGeometry(opts = {}) {
  const H = opts.height ?? 11, order = opts.order ?? 'corinthian', detail = opts.detail ?? 2;
  const D = opts.diameter ?? H / 9, r0 = D / 2, r1 = r0 * 0.84, wea = opts.wea ?? 0;
  const res = detail >= 2 ? 4 : detail === 1 ? 3 : 2;
  const segs = detail >= 2 ? 64 : detail === 1 ? 40 : 16;
  const hasBase = opts.base ?? order !== 'doric';
  const capH = order === 'corinthian' ? 1.17 * D : order === 'ionic' ? 0.62 * D : 0.5 * D;
  const stone = [], cap = [];
  // --- base ------------------------------------------------------------------------------------
  let yB = 0;
  if (hasBase) {
    const pl = 0.17 * D, side = 1.42 * D;
    const plinth = box(side, pl, side, { wea }); groundOcc(plinth, 0, pl, 0.35); stone.push(plinth);
    const p = new Profile(0.69 * D, pl, res);
    p.torus(0.13 * D, 0.025 * D).to(0.62 * D, p.y).up(0.018 * D).scotia(0.1 * D, 0.045 * D, -0.02 * D).out(0.015 * D).up(0.016 * D)
      .to(0.6 * D, p.y).torus(0.09 * D, 0.022 * D).to(r0 + 0.035 * D, p.y).up(0.02 * D).ovolo(0.06 * D, -0.035 * D);
    p.pts[0][2] = 0.4;
    const g = lathe(p, segs, { wea }); groundOcc(g, pl, 0.15 * D, 0.25); stone.push(g);
    yB = p.y;
  }
  // --- shaft -----------------------------------------------------------------------------------
  const yTop = H - capH - 0.08 * D;
  const flutes = opts.flutes ?? (order === 'doric' ? 20 : 24);
  if (detail >= 1 && flutes > 0) {
    stone.push(shaft({ y0: yB, y1: yTop, r0, r1, flutes, fillet: order === 'doric' ? 0 : 0.2, depthK: order === 'doric' ? 0.05 : 0.085,
      segPer: detail >= 2 ? 4 : 3, rows: detail >= 2 ? 14 : 9, wea }));
  } else {
    const p = new Profile(r0, yB, 2); const n = 6;
    for (let k = 1; k <= n; k++) { const t = k / n; p._push(t < 1 / 3 ? r0 : r0 - (r0 - r1) * Math.pow((t - 1 / 3) / (2 / 3), 1.6), yB + (yTop - yB) * t); }
    stone.push(lathe(p, segs, { wea }));
  }
  // astragal + top apophyge
  {
    const p = new Profile(r1, yTop, res);
    p.cavetto(0.03 * D, 0.03 * D).up(0.012 * D).torus(0.05 * D, 0.025 * D).to(r1, p.y);
    p.pts[0][2] = 0.2;
    (order === 'corinthian' ? cap : stone).push(lathe(p, segs, { wea }));
  }
  const y0c = H - capH;
  // --- capitals ----------------------------------------------------------------------------------
  if (detail === 0) {
    // far LOD: echinus + abacus only (any order)
    const p = new Profile(r1, y0c, 2);
    p.ovolo(capH * 0.45, 0.62 * D - r1).to(0, p.y);
    stone.push(lathe(p, segs, { wea }));
    stone.push(place(box(1.3 * D, H - p.y, 1.3 * D, { wea }), [0, p.y, 0]));
  } else if (order === 'doric') {
    const p = new Profile(r1, y0c, res);
    for (let k = 0; k < 3; k++) p.out(0.012 * D).up(0.012 * D).to(r1, p.y).up(0.008 * D);
    p.ovolo(0.24 * D, 0.62 * D - r1).to(0.0, p.y);
    stone.push(lathe(p, segs, { wea }));
    stone.push(place(box(1.3 * D, H - p.y, 1.3 * D, { wea }), [0, p.y, 0]));
  } else if (order === 'ionic') {
    const p = new Profile(r1, y0c, res);
    p.ovolo(0.2 * D, 0.16 * D).to(0, p.y);
    stone.push(lathe(p, segs, { wea }));
    const yv = y0c + 0.2 * D;
    // bolster (pulvinus) along Z, waisted in the middle
    const bp = new Profile(0.17 * D, -0.5 * D, res);
    bp.to(0.17 * D, -0.36 * D).cyma(0.2 * D, -0.06 * D, true).up(0.32 * D).cyma(0.2 * D, 0.06 * D).to(0.17 * D, 0.5 * D).to(0.0, 0.5 * D);
    bp.pts.unshift([0, -0.5 * D, 0, true]);
    const bolster = lathe(bp, detail >= 2 ? 24 : 12);
    for (const sx of [-1, 1]) {
      const b = bolster.clone(); place(b, [0, 0, 0], [Math.PI / 2, 0, 0]); place(b, [sx * 0.55 * D, yv + 0.05 * D, 0]); stone.push(b);
      for (const sz of [-1, 1]) {
        const c = new THREE.Vector3(sx * 0.6 * D, yv - 0.02 * D, sz * 0.5 * D);
        const pts = voluteSpiral(c, new THREE.Vector3(sx, 0, 0), new THREE.Vector3(0, 1, 0), 0.24 * D, 2.2, detail >= 2 ? 36 : 18, Math.PI * 0.5);
        stone.push(spiralTube(pts, 0.022 * D, detail >= 2 ? 6 : 4));
        const eye = new THREE.SphereGeometry(0.05 * D, 8, 6); place(eye, [c.x, c.y, c.z]); stone.push(prep(eye));
      }
    }
    // channel between volutes + abacus
    stone.push(place(box(1.1 * D, 0.1 * D, 0.95 * D, { wea }), [0, yv + 0.1 * D, 0]));
    stone.push(place(box(1.2 * D, H - (yv + 0.2 * D), 1.2 * D, { wea }), [0, yv + 0.2 * D, 0]));
  } else {
    // Corinthian: bell, two rows of acanthus, caulicoli + helices, concave abacus, fleurons
    const abH = 0.17 * D, bellH = capH - abH;
    const rAt = y => { const t = Math.min(1, Math.max(0, (y - y0c) / bellH)); return r1 + (0.6 * D - r1) * Math.pow(t, 1.8); };
    const bp = new Profile(r1, y0c, res); const nb = 8;
    for (let k = 1; k <= nb; k++) { const y = y0c + bellH * k / nb; bp._push(rAt(y), y, 0.35 * (1 - k / nb)); }
    bp.out(0.03 * D).to(0, bp.y);
    cap.push(lathe(bp, segs, { wea }));
    const mb = new MeshBuilder();
    const nu = detail >= 2 ? 4 : 2, nv = detail >= 2 ? 7 : 4;
    if (detail >= 1) {
      for (let k = 0; k < 8; k++) acanthusLeaf(mb, { theta0: k / 8 * TAU, y0: y0c, h: bellH * 0.42, w: 0.2 * D, rAt, D, curl: 0.1, lean: 0.03, nu, nv, wea });
      for (let k = 0; k < 8; k++) acanthusLeaf(mb, { theta0: (k + 0.5) / 8 * TAU, y0: y0c + bellH * 0.18, h: bellH * 0.5, w: 0.2 * D, rAt, D, curl: 0.12, lean: 0.03, nu, nv, wea });
      cap.push(fixWinding(mb.build()));
      // corner volutes (on the diagonals) and inner helices (toward the face centres)
      for (let k = 0; k < 4; k++) {
        const a = (k + 0.5) * TAU / 4, dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const up = new THREE.Vector3(0, 1, 0);
        const start = dir.clone().multiplyScalar(rAt(y0c + bellH * 0.62)).setY(y0c + bellH * 0.62);
        const cen = dir.clone().multiplyScalar(0.72 * D).setY(y0c + bellH * 0.9);
        const stem = [start, dir.clone().multiplyScalar(0.6 * D).setY(y0c + bellH * 0.8)];
        const spiral = voluteSpiral(cen, dir, up, 0.1 * D, 1.4, detail >= 2 ? 16 : 8, -Math.PI * 0.6);
        cap.push(spiralTube([...stem, ...spiral], 0.026 * D, detail >= 2 ? 6 : 4));
        for (const s of [-1, 1]) {
          const fa = a + s * TAU / 8 * 0.62, fd = new THREE.Vector3(Math.cos(fa), 0, Math.sin(fa));
          const c2 = fd.clone().multiplyScalar(0.52 * D).setY(y0c + bellH * 0.88);
          const sp = voluteSpiral(c2, fd.clone().multiplyScalar(-1).add(dir.clone().multiplyScalar(0.3)).normalize(), up, 0.06 * D, 1.3, detail >= 2 ? 12 : 6, Math.PI * 1.1);
          cap.push(spiralTube([fd.clone().multiplyScalar(rAt(y0c + bellH * 0.6)).setY(y0c + bellH * 0.6), ...sp], 0.018 * D, 4));
        }
      }
      for (let k = 0; k < 4; k++) {
        const a = k * TAU / 4; const f = new THREE.SphereGeometry(0.06 * D, 8, 6);
        place(f, [Math.cos(a) * 0.7 * D, y0c + bellH + abH * 0.5, Math.sin(a) * 0.7 * D]); cap.push(prep(f, 0.1));
      }
    }
    const ab = concaveAbacus(0.75 * D, 0.11 * D, abH * 0.7, 0.07 * D, detail >= 2 ? 8 : 4);
    place(ab, [0, y0c + bellH, 0], Math.PI / 4 * 0); cap.push(ab);
  }
  return { stone: merge(stone), capital: cap.length ? merge(cap) : null, height: H, D, capH };
}
