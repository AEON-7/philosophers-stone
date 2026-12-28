// Walls, floors, stairs, slopes and parapets whose stone and whose walking come from the same numbers.  A place that has its own
// geometry (the concept views do) need not use these: it tells the walk object (walk.js) the same numbers it built with.
//   const m = createMason({ parent, walk, occluders, mat });
//   m.wall([-8, -10], [8, -10], { h: 5, t: 0.3, doors: [{ at: 8, w: 2.4, h: 3.4, arch: true }], windows: [{ at: 3, y: 1.4, w: 1, h: 2 }] });
// `t` is HALF the thickness everywhere, as in the colliders.  Points are [x, z]; heights are world heights.
import { THREE } from '../../core/engine.js';
import { extrudeY, box, prep, merge, place, groundOcc } from '../../core/geo.js';
import { shapeOf } from './walk.js';

const arc = (sh, cx, cy, r, a0, a1) => { for (let i = 0; i <= 20; i++) { const a = a0 + (a1 - a0) * i / 20; sh.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } };

export function createMason({ parent, walk, occluders = [], mat }) {
  function add(geo, o = {}) { const m = new THREE.Mesh(geo, o.mat || mat); m.castShadow = o.cast !== false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = o.name || ''; m.updateMatrix(); (o.parent || parent).add(m); return m; }
  const M = {
    add,
    /** A floor one stands on: shape as in walk.js (rect, disc, ring, poly), its top at y.  o: { t: 0.3 (whole thickness), mat, geo: false (walk only) } */
    floor(shape, y = 0, o = {}) {
      const f = walk.floor(shape, y, o); if (o.geo === false) return { floor: f };
      let s = new THREE.Shape(); const T = Math.PI * 2;
      if (shape.rect && !shape.turn) { const [x0, z0, x1, z1] = shape.rect; s.moveTo(x0, -z0); s.lineTo(x1, -z0); s.lineTo(x1, -z1); s.lineTo(x0, -z1); s.closePath(); }
      else if (shape.poly) s = new THREE.Shape(shape.poly.map(p => new THREE.Vector2(p[0], -p[1])));
      else if (shape.disc) s.absarc(shape.disc[0], -shape.disc[1], shape.disc[2], 0, T);
      else if (shape.ring) { const [x, z, r0, r1] = shape.ring, [a0, a1] = shape.arc || [0, T]; if (a1 - a0 >= T - 1e-4) { s.absarc(x, -z, r1, 0, T); const h = new THREE.Path(); h.absarc(x, -z, r0, 0, T); s.holes.push(h); } else { s.absarc(x, -z, r1, -a0, -a1, true); s.absarc(x, -z, r0, -a1, -a0, false); s.closePath(); } }
      else throw new Error('mason.floor: rect without turn, poly, disc or ring');
      const t = o.t ?? 0.3, g = extrudeY(s, t, { curveSegments: 48 }); g.translate(0, y - t, 0); return { floor: f, mesh: add(g, { cast: false, ...o }) };
    },
    /** A straight wall from a to b.  doors: [{ at (metres from a to its middle), w, h, arch }], windows: [{ at, y, w, h, arch }].  o: { h, y: 0, t: 0.25, mat } */
    wall(a, b, o = {}) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, ry = -Math.atan2(uz, ux), y = o.y ?? 0, h = o.h ?? 4, t = o.t ?? 0.25, doors = [...(o.doors || [])].sort((p, q) => p.at - q.at);
      const s = new THREE.Shape(); s.moveTo(0, 0);
      for (const d of doors) { const l = d.at - d.w / 2, r = d.at + d.w / 2; s.lineTo(l, 0); if (d.arch) { s.lineTo(l, d.h - d.w / 2); arc(s, d.at, d.h - d.w / 2, d.w / 2, Math.PI, 0); } else { s.lineTo(l, d.h); s.lineTo(r, d.h); } s.lineTo(r, 0); }
      s.lineTo(L, 0); s.lineTo(L, h); s.lineTo(0, h); s.closePath();
      for (const w of o.windows || []) { const p = new THREE.Path(), l = w.at - w.w / 2, r = w.at + w.w / 2; p.moveTo(l, w.y); p.lineTo(r, w.y); if (w.arch) { p.lineTo(r, w.y + w.h - w.w / 2); arc(p, w.at, w.y + w.h - w.w / 2, w.w / 2, 0, Math.PI); } else { p.lineTo(r, w.y + w.h); p.lineTo(l, w.y + w.h); } p.closePath(); s.holes.push(p); }
      const g = prep(new THREE.ExtrudeGeometry(s, { depth: 2 * t, bevelEnabled: false, curveSegments: 16 })); g.translate(0, 0, -t); groundOcc(g, 0, 0.8, 0.45); g.rotateY(ry); g.translate(a[0], y, a[1]);
      const solids = [], piece = (s0, s1, y0, y1) => { if (s1 - s0 < 0.02) return; const m = (s0 + s1) / 2, at = s => [a[0] + ux * s, a[1] + uz * s], p = at(m); solids.push(walk.box({ x: p[0], z: p[1], w: s1 - s0, d: 2 * t, ry, y0, y1, name: o.name })); const [x1, z1] = at(s0), [x2, z2] = at(s1); occluders.push({ type: 'seg', x1, z1, x2, z2, t, y0, y1 }); };
      let s0 = 0; for (const d of doors) { piece(s0, d.at - d.w / 2, y, y + h); piece(d.at - d.w / 2, d.at + d.w / 2, y + d.h, y + h); s0 = d.at + d.w / 2; } piece(s0, L, y, y + h);
      return { mesh: add(g, o), solids };
    },
    /** A rail nobody climbs, along points [x, z].  y: a height, or (x, z) => height for a slope.  o: { h: 1.05, t: 0.14, closed, cap: true } */
    parapet(pts, o = {}) {
      const h = o.h ?? 1.05, t = o.t ?? 0.14, Y = typeof o.y === 'function' ? o.y : () => o.y ?? 0, geos = [], solids = [];
      if (typeof o.y === 'function') { const fine = []; for (let i = 0; i < pts.length - (o.closed ? 0 : 1); i++) { const p = pts[i], q = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2)); for (let k = 0; k < n; k++) fine.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); } if (!o.closed) fine.push(pts[pts.length - 1]); pts = fine; }      // a rail over uneven ground follows it
      for (let i = 0; i < pts.length - (o.closed ? 0 : 1); i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), ya = Y(...a), yb = Y(...b);
        const lean = g => { const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + ya + (yb - ya) * (p.getX(k) / L + 0.5)); g.rotateY(ry); g.translate((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); return g; };
        geos.push(lean(box(L + 2 * t, h - 0.1, 2 * t))); if (o.cap !== false) geos.push(lean(place(box(L + 2 * t + 0.08, 0.1, 2 * t + 0.1), [0, h - 0.1, 0]))); else geos[geos.length - 1].scale(1, h / (h - 0.1), 1);
        solids.push(walk.wall(a, b, { t, y0: Math.min(ya, yb) - 0.4, y1: Math.max(ya, yb) + h, name: o.name }));
      }
      return { mesh: add(merge(geos), o), solids };
    },
    /** A stair of real steps from the middle of its foot to the middle of its head, [x, y, z] each.  o: { width: 3, riser: 0.17, rails: true, base (height its body goes down to), mat, railMat } */
    stair(from, to, o = {}) {
      const w = o.width ?? 3, rise = to[1] - from[1], run = Math.hypot(to[0] - from[0], to[2] - from[2]), n = Math.max(1, Math.round(rise / (o.riser ?? 0.17))), d = run / n, r = rise / n, ry = -Math.atan2(to[2] - from[2], to[0] - from[0]), base = (o.base ?? from[1]) - from[1], geos = [];
      for (let i = 0; i < n; i++) geos.push(place(box(d + 0.03, (i + 1) * r - base, w), [(i + 0.5) * d, base, 0]));
      const g = merge(geos); g.rotateY(ry); g.translate(...from);
      const rails = o.rails !== false; const f = walk.stair({ from, to, width: w, base: from[1] + base, name: o.name }), out = { mesh: add(g, o), floor: f };
      if (rails) { const ux = (to[0] - from[0]) / run, uz = (to[2] - from[2]) / run, t = 0.12, k = w / 2 - t; out.rails = [-1, 1].map(s => M.parapet([[from[0] - uz * k * s, from[2] + ux * k * s], [to[0] - uz * k * s, to[2] + ux * k * s]], { y: (x, z) => from[1] + rise * ((x - from[0]) * ux + (z - from[2]) * uz) / run, h: 1.0, t, mat: o.railMat || o.mat })); }
      return out;
    },
    /** A slope (or a flat bridge) between two points.  o: { width: 3, t: 0.3, rails: false } */
    ramp(from, to, o = {}) {
      const w = o.width ?? 3, run = Math.hypot(to[0] - from[0], to[2] - from[2]), ry = -Math.atan2(to[2] - from[2], to[0] - from[0]), t = o.t ?? 0.3, g = box(run, t, w), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) + run / 2, p.getY(k) - t + (to[1] - from[1]) * (p.getX(k) / run + 0.5), p.getZ(k)); g.computeVertexNormals(); g.rotateY(ry); g.translate(...from);
      const out = { mesh: add(g, o), floor: walk.stair({ from, to, width: w, sides: false, open: true, name: o.name }) }, ux = (to[0] - from[0]) / run, uz = (to[2] - from[2]) / run, k = w / 2 - 0.12;
      if (o.rails) out.rails = [-1, 1].map(s => M.parapet([[from[0] - uz * k * s, from[2] + ux * k * s], [to[0] - uz * k * s, to[2] + ux * k * s]], { y: (x, z) => from[1] + (to[1] - from[1]) * ((x - from[0]) * ux + (z - from[2]) * uz) / run, h: 1.0, t: 0.12, mat: o.railMat || o.mat }));
      return out;
    },
    /** Ground that rises and falls: the mesh and the feet use the same little triangles.  rect [x0, z0, x1, z1], fn(x, z) => height (undefined: no ground).  o: { step: 1, inside: shape one may walk in (default all), mat } */
    land(rect, fn, o = {}) {
      const st = o.step ?? 1, [x0, z0, x1, z1] = rect, nx = Math.max(1, Math.round((x1 - x0) / st)), nz = Math.max(1, Math.round((z1 - z0) / st)), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz, H = new Float32Array((nx + 1) * (nz + 1)), pos = new Float32Array(H.length * 3), idx = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i, y = fn(x0 + i * dx, z0 + j * dz); H[k] = y ?? NaN; pos.set([x0 + i * dx, y ?? 0, z0 + j * dz], k * 3); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if (Number.isNaN(H[a] + H[b] + H[c] + H[d])) continue; idx.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const height = (x, z) => { const u = (x - x0) / dx, v = (z - z0) / dz, i = Math.min(nx - 1, Math.max(0, Math.floor(u))), j = Math.min(nz - 1, Math.max(0, Math.floor(v))), p = u - i, q = v - j, a = j * (nx + 1) + i, h = p + q <= 1 ? H[a] + (H[a + 1] - H[a]) * p + (H[a + nx + 1] - H[a]) * q : H[a + nx + 2] + (H[a + nx + 1] - H[a + nx + 2]) * (1 - p) + (H[a + 1] - H[a + nx + 2]) * (1 - q); return Number.isFinite(h) ? h : undefined; };
      const within = o.inside ? shapeOf(o.inside) : null; const f = walk.floor(within ? { in: within.has, box: within.box } : { rect }, height, o);
      return { mesh: add(prep(g), { cast: false, ...o }), floor: f, height };
    },
    /** The frame of a door that leads elsewhere, with its thin light: `at` [x, y, z] the middle of the sill, `out` [x, z] the way one looks when standing before it and turning one's back to it.
     *  o: { w: 2.2, h: 3.4, hue: 0.6, F: stage.F, mat } */
    gateway(at, out, o = {}) {
      const w = o.w ?? 2.2, h = o.h ?? 3.4, l = Math.hypot(...out), ox = out[0] / l, oz = out[1] / l, ry = Math.atan2(ox, oz), j = 0.42, c = Math.cos(ry), n = Math.sin(ry), T = (x, z) => [at[0] + x * c + z * n, at[2] - x * n + z * c];
      const s = new THREE.Shape(); s.moveTo(-w / 2 - j, 0); s.lineTo(-w / 2, 0); s.lineTo(-w / 2, h - w / 2); arc(s, 0, h - w / 2, w / 2, Math.PI, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2 + j, 0); s.lineTo(w / 2 + j, h + j); s.lineTo(-w / 2 - j, h + j); s.closePath();
      const g = merge([prep(new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false }).translate(0, 0, -0.35)), place(box(w + 2 * j + 0.4, 0.28, 1.0), [0, h + j, 0])]); g.rotateY(ry); g.translate(...at); const mesh = add(g, o);
      for (const x of [-w / 2 - j / 2, w / 2 + j / 2]) { const p = T(x, 0); walk.box({ x: p[0], z: p[1], w: j, d: 0.7, ry, y0: at[1] - 0.2, y1: at[1] + h }); }
      let veil = null; if (o.F?.veil) { veil = o.F.veil({ width: w, height: h, hue: o.hue ?? 0.6 }); veil.position.set(...at); veil.rotation.y = ry; veil.updateMatrix(); (o.parent || parent).add(veil); }
      return { mesh, veil };
    },
  };
  return M;
}
