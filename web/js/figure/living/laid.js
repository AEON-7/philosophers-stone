// laid.js: how a loose cloth begins. A sheet that is put on her while she is in mid stride, or sits, or is taken over from the coarser file, must not start with
// a leg or an arm on its wrong side: the solver would keep it there, and it would look like a hole.
//   lay(help, api, floorY)              put on, or laid anew after a jump: standing, walking or sitting
//   carry(help, from, to, floorY)       near file and far file change places: the new cloth takes over the shape the old one has just now
// help: the Seated of this outfit (her legs, feet and forward line, the train's place); api: what createSheets gave; both only once her bones are in their place.
// Heights and widths in metres; `floorY` is the height of the floor under her.
import * as THREE from './three.js';
import { clamp, smooth, ringOf } from './mesh.js';
import { CLOAK } from './order.js';
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), at = (bone) => new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
const free = (S) => { const out = []; for (let i = 0; i < S.nP; i++) if (S.w[i] !== 0) out.push(i); return out; };      // (weight 0: sewn to what lies on her)
/** a radius told at some heights, straight between them; `at` falls */
const between = (table, at) => { for (let i = 1; i < table.length; i++) if (at > table[i][0]) { const [a, p] = table[i - 1], [b, q] = table[i]; return q + (p - q) * clamp((at - b) / (a - b)); } return table[table.length - 1][1]; };

// ---- put on, or laid anew
/** Every free point below her hips begins where it hangs when she stands still, but never nearer to the middle line than the outer side of both legs. */
export function lay(help, api, floorY) {
  api.update(0, floorY); const seated = help.level() > .45;
  for (const G of api.gown || []) if (help.mantle && G.S.name === CLOAK) mantle(help, api, G.S);
  if (seated) lap(help, api, floorY); else standing(help, api, floorY);
  if (help.over) help.over.settle(api);
}
const skirts = (help, api) => (api.gown || []).filter(G => !(help.mantle && G.S.name === CLOAK));
const REST_Z = .045, TURNS = 32, LEG = [[1.0, .105], [.80, .100], [.62, .085], [.48, .072], [.35, .072], [.20, .062], [.10, .060], [0, .06]];      // her middle line stands so far forward at rest; how thick a leg is at a height
function standing(help, api, floorY) {
  const legs = help.leg.map(([a, b], s) => [a, b, help.feet[s]].map(at)), f = help.fwd(), hipY = .5 * (legs[0][0].y + legs[1][0].y), top = hipY - floorY - .02, balls = legBalls(legs, f, floorY);
  // how far the skin of both legs taken together reaches in every direction, at a height
  const levels = new Map(), level = (y) => {
    const key = Math.round(y / .02); let L = levels.get(key); if (L) return L; const Y = key * .02, B = balls.filter(b => Math.abs(b[1] - Y) < .07); if (B.length < 2) B.push(...balls.slice().sort((a, b) => Math.abs(a[1] - Y) - Math.abs(b[1] - Y)).slice(0, 4));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of B) { x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[0]); z0 = Math.min(z0, b[2]); z1 = Math.max(z1, b[2]); }
    const m = [.5 * (x0 + x1), .5 * (z0 + z1)], H = new Float32Array(TURNS * 3); for (let i = 0; i < TURNS; i++) { const c = Math.cos(i / TURNS * 6.2831853), q = Math.sin(i / TURNS * 6.2831853); let o = 0; for (const b of B) o = Math.max(o, (b[0] - m[0]) * c + (b[2] - m[1]) * q + b[3]); H[i * 3] = c; H[i * 3 + 1] = q; H[i * 3 + 2] = o + .022; }
    L = { m, H }; levels.set(key, L); return L;
  };
  const reach = (L, ux, uz) => { let o = 1; for (let d = 0; d < TURNS; d++) { const c = L.H[d * 3] * ux + L.H[d * 3 + 1] * uz; if (c > .05) o = Math.min(o, L.H[d * 3 + 2] / c); } return o; };
  const hx = .5 * (legs[0][0].x + legs[1][0].x), hz = .5 * (legs[0][0].z + legs[1][0].z), run = (by) => Math.max(top - by, .02);
  for (const { S } of skirts(help, api)) {
    const x = S.x;
    for (const i of free(S)) {
      const j = i * 3, bx = S.base[j], by = S.base[j + 1], bz = S.base[j + 2] - REST_Z, k = smooth((top - by) / .14); if (k <= 0) continue;
      const rx = bx * f[1] + bz * f[0], rz = -bx * f[0] + bz * f[1], r = Math.hypot(rx, rz) || 1e-6, dx = rx / r, dz = rz / r, wide = smooth((r - .42) / .12);
      // below her hands: the standing shape, widened where a leg needs it; the cloth is as long as it was, so a hem that is led far out hangs higher
      let y = top, L = level(y + floorY), n = Math.max(.16, reach(L, dx, dz)), lx = L.m[0] + dx * n, lz = L.m[1] + dz * n, left = Math.hypot(top - by, Math.max(r - .16, 0) * .9);
      for (let q = 0; q < 60 && left > 1e-3 && y > .012; q++) {
        const y2 = Math.max(y - .03, .012), M = level(y2 + floorY), rt = .16 + (r - .16) * Math.min((top - y2) / run(by), 1), n2 = Math.max(rt, reach(M, dx, dz)), ax = M.m[0] + dx * n2, az = M.m[1] + dz * n2, d = Math.hypot(ax - lx, az - lz, y - y2), t = Math.min(left / d, 1);
        lx += (ax - lx) * t; lz += (az - lz) * t; y += (y2 - y) * t; left -= d * t;
      }
      lx = lx * (1 - wide) + (hx + rx) * wide; lz = lz * (1 - wide) + (hz + rz) * wide; y = (y * (1 - wide) + by * wide) + floorY;
      { const M = level(y), qx = lx - M.m[0], qz = lz - M.m[1], qr = Math.hypot(qx, qz) || 1e-6, qn = reach(M, qx / qr, qz / qr); if (qr < qn) { lx = M.m[0] + qx / qr * qn; lz = M.m[1] + qz / qr * qn; } }      // (the wide part of a hem does not start inside a leg either)
      // beside her hands: the place its bones give it, only led out where a leg stands outside it
      L = level(by + floorY); const cx = x[j] - L.m[0], cz = x[j + 2] - L.m[1], c = Math.hypot(cx, cz) || 1e-6, o = Math.max(c, reach(L, cx / c, cz / c)), px = L.m[0] + cx / c * o, pz = L.m[1] + cz / c * o, low = smooth((.70 - by) / .14);
      x[j] += (px + (lx - px) * low - x[j]) * k; x[j + 2] += (pz + (lz - pz) * low - x[j + 2]) * k; x[j + 1] += (Math.max(y, floorY + .012) - x[j + 1]) * k * low; S.v[j] = S.v[j + 1] = S.v[j + 2] = 0;
    }
    if (S.p) S.p.set(x);
  }
}
/** both legs as balls: thigh, shin, the calf behind the shin, heel and foot: [x, y, z, radius] */
function legBalls(legs, f, floorY) {
  const out = [], on = (a, b, t) => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t];
  for (const [h, k, q] of legs) {
    for (let t = 0; t <= 1; t += .1) out.push([...on(h, k, t), between(LEG, .92 - .43 * t)]);
    const u = v.copy(q).sub(k).normalize(), bk = [f[0] * u.y, f[0] * u.x + f[1] * u.z, f[1] * u.y];
    for (let t = 0; t <= 1; t += .1) { const c = .035 * Math.sin(Math.PI * Math.min(1, t * 1.25)), p = on(k, q, t); out.push([...p, between(LEG, .49 - .41 * t)], [p[0] + bk[0] * c, p[1] + bk[1] * c, p[2] + bk[2] * c, .055]); }
    out.push([q.x - f[0] * .04 + u.x * .03, q.y + u.y * .03, q.z - f[1] * .04 + u.z * .03, .045]); for (const r of [.05, .10, .15]) out.push([q.x + f[0] * r, floorY + .03 + Math.max(q.y - floorY - .08, 0) * (1 - r / .15), q.z + f[1] * r, .05]);
  }
  return out;
}
/** While she already sits: a tube round both legs together, bent at hips and knees as they are; what is longer lies on the floor, the train beside her. */
function lap(help, api, floorY) {
  const f = help.fwd(), P = help.leg.map(([a, b], s) => [a, b, help.feet[s]].map(q => at(q).toArray())), C3 = [0, 1, 2], sub = (a, b) => a.map((q, i) => q - b[i]), len = (a) => Math.hypot(...a);
  const mid = C3.map(k => C3.map(c => .5 * (P[0][k][c] + P[1][k][c]))), half = C3.map(k => .5 * Math.hypot(P[0][k][0] - P[1][k][0], P[0][k][2] - P[1][k][2])), d1 = sub(mid[1], mid[0]), d2 = sub(mid[2], mid[1]), l1 = len(d1), l2 = len(d2);
  const face = (d, l) => { const u = d.map(q => q / l), c = u[0] * f[0] + u[2] * f[1], n = [-u[1] * f[0], c, -u[1] * f[1]], m = len(n) || 1; return n.map(q => q / m); }, n1 = face(d1, l1), n2 = face(d2, l2), side = [f[1], -f[0]], top = .90;
  for (const G of skirts(help, api)) {
    const S = G.S, x = S.x;
    for (const i of free(S)) {
      const j = i * 3, bx = S.base[j], by = S.base[j + 1], bz = S.base[j + 2] - .05, k = smooth((top - by) / .12), r = Math.hypot(bx, bz) || 1e-6; if (k <= 0 || (by > .62 && r > .40)) continue;
      // where along the tube, and how far out of its middle
      const sn = bx / r, cs = bz / r, s = Math.hypot(top - by, Math.max(r - .18, 0) * .8), a = clamp(s / l1), b = clamp((s - l1) / l2), over = Math.max(s - l1 - l2, 0), t = smooth((s - l1 + .09) / .18), C = C3.map(c => mid[0][c] + d1[c] * a + d2[c] * b), N = C3.map(c => n1[c] * (1 - t) + n2[c] * t);
      const R = .105 - .045 * smooth(s / (l1 + l2)) + .02, h = half[0] + (half[1] - half[0]) * a + (half[2] - half[1]) * b, wd = Math.max(h + R, Math.min(r, .34 + .2 * t) * smooth(s / .5)), dp = cs > 0 ? Math.max(R, Math.min(r, .36) * t) : R, tw = G.tw[i];
      let q = [C[0] + N[0] * cs * dp + side[0] * sn * wd + f[0] * over * Math.max(cs, 0), C[1] + N[1] * cs * dp - over * .2, C[2] + N[2] * cs * dp + side[1] * sn * wd + f[1] * over * Math.max(cs, 0)];
      if (tw > 0) { const [sx, sz] = help.trainAt(G, i); q = [q[0] + (mid[2][0] + sx * side[0] + sz * f[0] - q[0]) * tw, q[1] + (floorY + .015 + by * .3 - q[1]) * tw, q[2] + (mid[2][2] + sx * side[1] + sz * f[1] - q[2]) * tw]; }
      q[1] = Math.max(q[1], floorY + .012); for (const c of C3) { x[j + c] += (q[c] - x[j + c]) * k; S.v[j + c] = 0; }
    }
    if (S.p) S.p.set(x);
  }
}
/** A cloak begins outside both arms: every free point is led out, away from her middle, past whatever round bar the cloak feels (arms, hands, coat, back). */
function mantle(help, api, S) {
  const x = S.x, R = ringOf(S), F = free(S), e = help.root.matrixWorld.elements, cx = e[12], cz = e[14], balls = [];
  for (const c of S.cols) {
    const q = api.colliders[c]; if (q.group === 'gown_seat') continue; const M = q.bone.matrixWorld, a = v.copy(q.o).applyMatrix4(M).clone(), b = q.t ? v2.copy(q.t).applyMatrix4(M).clone() : a, n = Math.max(1, Math.ceil(a.distanceTo(b) / .03));
    for (let k = 0; k <= n; k++) balls.push([a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, a.z + (b.z - a.z) * k / n, q.r + S.radius + .006]);
  }
  const out = () => { for (const i of F) {
    const j = i * 3, dx = x[j] - cx, dz = x[j + 2] - cz, r = Math.hypot(dx, dz) || 1e-6, ux = dx / r, uz = dz / r; let o = r;
    for (const b of balls) { const h = b[1] - x[j + 1], q = b[3] * b[3] - h * h; if (q <= 0) continue; const bx = b[0] - cx, bz = b[2] - cz, t = bx * ux + bz * uz, d = bx * uz - bz * ux, w = q - d * d; if (w > 0) o = Math.max(o, t + Math.sqrt(w)); }
    x[j] = cx + ux * o; x[j + 2] = cz + uz * o;
  } };
  out(); for (let r = 0; r < 5; r++) { soften(S, R, F, [.5, .25, .5]); out(); } S.v.fill(0); if (S.p) S.p.set(x);
}
/** every point goes a share of the way to the middle of its neighbours */
function soften(S, R, F, [kx, ky, kz]) { const x = S.x, y = Float64Array.from(x); for (const i of F) { const n = R[i], j = i * 3; let a = 0, b = 0, c = 0; for (const q of n) { a += y[q * 3]; b += y[q * 3 + 1]; c += y[q * 3 + 2]; } x[j] += kx * (a / n.length - y[j]); x[j + 1] += ky * (b / n.length - y[j + 1]); x[j + 2] += kz * (c / n.length - y[j + 2]); } }

// ---- near and far file change places
/** Every point of the new cloth takes its place in the triangle of the old one that lies nearest in the resting shape, so the cloth goes on as it is, sitting or walking. */
export function carry(help, from, to, floorY) {
  to.update(0, floorY); (to.gown || []).forEach((G, g) => {
    const S = G.S, O = ((from.gown || [])[g] || {}).S; if (!O) return; const finer = S.nP > O.nP, own = G.own || (G.own = cape(S)); G.map = G.map || new Map(); let M = G.map.get(O); if (!M) G.map.set(O, M = places(S, O));
    for (let p = 0; p < S.nP; p++) if (S.w[p] !== 0 && !own[p]) for (let c = 0; c < 3; c++) { let a = 0, u = 0; for (let k = 0; k < 3; k++) { const q = M.i[p * 3 + k] * 3 + c, w = M.w[p * 3 + k]; a += O.x[q] * w; u += O.v[q] * w; } S.x[p * 3 + c] = a; S.v[p * 3 + c] = u; }
    if (finer) for (let r = 0; r < 4; r++) round(S, own); clear(help, S, finer ? .014 : .024); if (S.p) S.p.set(S.x);
  });
}
/** the coarse net's facets are rounded */
function round(S, own) {
  const N = new Float64Array(S.nP * 3), n = new Float32Array(S.nP), T = S.tri, x = S.x; for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = T[t + k], b = T[t + (k + 1) % 3]; n[a]++; n[b]++; for (let c = 0; c < 3; c++) { N[a * 3 + c] += x[b * 3 + c]; N[b * 3 + c] += x[a * 3 + c]; } }
  for (let p = 0; p < S.nP; p++) if (S.w[p] !== 0 && n[p] && !own[p]) for (let c = 0; c < 3; c++) x[p * 3 + c] += .45 * (N[p * 3 + c] / n[p] - x[p * 3 + c]);
}
/** a net of another fineness can cut the corner at a bent knee: what lies in thigh, knee or shin is led out to the nearest side */
const THICK = [[2, .046], [1.5, .062], [1, .066], [.5, .080], [0, .086]];      // along the leg: 0 hip, 1 knee, 2 ankle
function clear(help, S, room) {
  const F = free(S), x = S.x, legs = help.leg.map((L, s) => [L[0], L[1], help.feet[s]].map(at)); for (let r = 0; r < 2; r++) for (const P of legs) for (const i of F) for (let g = 0; g < 2; g++) {
    const j = i * 3, A = P[g], C = P[g + 1], ex = C.x - A.x, ey = C.y - A.y, ez = C.z - A.z, t = clamp(((x[j] - A.x) * ex + (x[j + 1] - A.y) * ey + (x[j + 2] - A.z) * ez) / (ex * ex + ey * ey + ez * ez)); if (g === 0 && t < .35) continue;
    const dx = x[j] - A.x - ex * t, dy = x[j + 1] - A.y - ey * t, dz = x[j + 2] - A.z - ez * t, d = Math.hypot(dx, dy, dz) || 1e-6, o = between(THICK, g + t) + room; if (d < o) { const k = (o - d) / d; x[j] += dx * k; x[j + 1] += dy * k; x[j + 2] += dz * k; }
  }
}
/** 1 for the points of a piece that hangs well above the hem (a cape): it starts from its own fitted place, it is not carried over */
function cape(S) {
  const f = Int32Array.from({ length: S.nP }, (_, i) => i), root = (i) => { while (f[i] !== i) i = f[i] = f[f[i]]; return i; }, T = S.tri, low = new Float32Array(S.nP).fill(9); let lo = 9, hi = -9;
  for (let t = 0; t < T.length; t += 3) { f[root(T[t])] = root(T[t + 1]); f[root(T[t + 1])] = root(T[t + 2]); }
  for (let i = 0; i < S.nP; i++) { const y = S.base[i * 3 + 1], r = root(i); lo = Math.min(lo, y); hi = Math.max(hi, y); low[r] = Math.min(low[r], y); }
  return Uint8Array.from({ length: S.nP }, (_, i) => low[root(i)] > lo + .45 * (hi - lo) ? 1 : 0);
}
/** for every point of S: three points of O and their shares, from the resting shapes */
function places(S, O) {
  const M = { i: new Int32Array(S.nP * 3), w: new Float32Array(S.nP * 3) }, of = Array.from({ length: O.nP }, () => []), T = O.tri, B = O.base, dot = (m, n) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2], C3 = [0, 1, 2]; for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) of[T[t + k]].push(t);
  for (let p = 0; p < S.nP; p++) {
    const x = S.base[p * 3], y = S.base[p * 3 + 1], z = S.base[p * 3 + 2], near = []; for (let q = 0; q < O.nP; q++) { const d = (B[q * 3] - x) ** 2 + (B[q * 3 + 1] - y) ** 2 + (B[q * 3 + 2] - z) ** 2; if (near.length < 4 || d < near[3][0]) { near.push([d, q]); near.sort((a, b) => a[0] - b[0]); if (near.length > 4) near.pop(); } }
    let best = 1e9; for (const t of new Set(near.flatMap(n => of[n[1]]))) {
      const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, e = C3.map(k => B[b + k] - B[a + k]), f = C3.map(k => B[c + k] - B[a + k]), g = [x - B[a], y - B[a + 1], z - B[a + 2]], ee = dot(e, e), ef = dot(e, f), ff = dot(f, f), ge = dot(g, e), gf = dot(g, f), det = ee * ff - ef * ef; if (det < 1e-14) continue;
      let w1 = (ff * ge - ef * gf) / det, w2 = (ee * gf - ef * ge) / det, w0 = Math.max(1 - w1 - w2, 0); w1 = Math.max(w1, 0); w2 = Math.max(w2, 0); const s = w0 + w1 + w2; w0 /= s; w1 /= s; w2 /= s;
      const d = C3.reduce((q, k) => q + (g[k] - e[k] * w1 - f[k] * w2) ** 2, 0); if (d < best) { best = d; M.i.set([T[t], T[t + 1], T[t + 2]], p * 3); M.w.set([w0, w1, w2], p * 3); }
    }
  }
  return M;
}
