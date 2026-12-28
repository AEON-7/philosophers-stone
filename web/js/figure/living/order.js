// order.js: cloth against cloth. The solver (figure/sheets.js) keeps cloth off her body and off the floor, but it knows nothing of a second cloth. An outfit
// file says in ct_outfit.seated what of its own must stay apart; a file that says nothing costs nothing here.
//   layers: { gap, top, low }        the front of ONE skirt and its own back: in a stride the front fell through the back between her legs, and one saw holes
//   over: { gap, range, room, step } a second loose sheet (gown_cloak: a cloak over a coat, dark petals over light ones, a sash over a skirt) stays outside
//                                    the skirt: never nearer than `gap`, and what slipped in by less than `range` is led out again, `step` at most a frame.
//                                    Only the outer sheet is moved. (room: gown.js, how the two are drawn)      all in metres
import { ringOf } from './mesh.js';
export const SKIRT = 'gown_skirt', CLOAK = 'gown_cloak';

/** Every point of a skirt's front knows the point of the back that hangs behind it: [front, back, how near they may come]. top, low: only between these heights over the hem */
function pairs(S, { gap = .05, top = .72, low = -1 }) {
  const B = S.base, F = [], K = [], P = []; let lo = 9; for (let i = 0; i < S.nP; i++) lo = Math.min(lo, B[i * 3 + 1]);
  for (let i = 0; i < S.nP; i++) { if (S.w[i] === 0) continue; const x = B[i * 3], y = B[i * 3 + 1] - lo, z = B[i * 3 + 2]; if (y > top || y < low || Math.abs(x) > .34) continue; (z > .07 ? F : K).push(i); }
  for (const [A, C] of [[F, K], [K, F]]) for (const i of A) {
    let best = 9, b = -1; for (const j of C) { const d = Math.hypot(B[i * 3] - B[j * 3], (B[i * 3 + 1] - B[j * 3 + 1])) + (Math.abs(B[j * 3 + 2]) > .45 ? 1 : 0); if (d < best) { best = d; b = j; } }
    if (b < 0 || best > .05) continue; const f = A === F ? i : b, k = A === F ? b : i, r = B[f * 3 + 2] - B[k * 3 + 2]; if (r > .02) P.push([f, k, Math.min(gap, .5 * r)]);      // (or half of what they stand apart at rest)
  }
  return P;
}
/** G: a skirt as seated.js keeps it; f: her forward line on the floor */
export function apart(G, layers, f) {
  const S = G.S, x = S.x, V = S.v; for (const [a, b, g] of G.pairs || (G.pairs = pairs(S, layers))) {
    const i = a * 3, j = b * 3, d = (x[i] - x[j]) * f[0] + (x[i + 2] - x[j + 2]) * f[1]; if (d >= g) continue;
    const u = Math.min((g - d) * .5, .03); x[i] += f[0] * u; x[i + 2] += f[1] * u; x[j] -= f[0] * u; x[j + 2] -= f[1] * u;
    const q = (V[i] - V[j]) * f[0] + (V[i + 2] - V[j + 2]) * f[1]; if (q < 0) { V[i] -= f[0] * q * .5; V[i + 2] -= f[1] * q * .5; V[j] += f[0] * q * .5; V[j + 2] += f[1] * q * .5; }
  }
}

/** One side of a pair of cloths: which way its triangles face (1: out), its longest edge, room for the triangles' directions */
function side(S) {
  let q = 0, m = 0; const B = S.base, T = S.tri;
  for (let t = 0; t < T.length; t += 3) {
    const i = T[t] * 3, j = T[t + 1] * 3, k = T[t + 2] * 3, ux = B[j] - B[i], uz = B[j + 2] - B[i + 2], uy = B[j + 1] - B[i + 1], wx = B[k] - B[i], wy = B[k + 1] - B[i + 1], wz = B[k + 2] - B[i + 2];
    q += (uy * wz - uz * wy) * B[i] + (ux * wy - uy * wx) * (B[i + 2] - .075); for (const [p, r] of [[i, j], [j, k], [k, i]]) m = Math.max(m, Math.hypot(B[p] - B[r], B[p + 1] - B[r + 1], B[p + 2] - B[r + 2]));
  }
  return { S, sg: q > 0 ? 1 : -1, L: m, N: new Float32Array(T.length) };
}
const K = 10, CELLS = 4096, seen = new Int32Array(27), cell = (a, b, d) => ((a * 73856093) ^ (b * 19349663) ^ (d * 83492791)) & (CELLS - 1);
/** For every point of A the ten triangles of B whose middles are nearest: looked up only now and then (cloth moves little in five frames), because this is the dear part */
function near(A, B, reach) {
  const x = A.S.x, y = B.S.x, T = B.S.tri, m = T.length / 3, n = A.S.nP, r = B.L * .62 + reach, r2 = r * r;
  const W = A.near || (A.near = { at: new Int32Array(n * K), d: new Float32Array(n * K), n: new Uint8Array(n), c: new Float32Array(m * 3), next: new Int32Array(m), head: new Int32Array(CELLS) }), C = W.c, H = W.head; H.fill(-1);
  for (let t = 0; t < m; t++) { const i = T[t * 3] * 3, j = T[t * 3 + 1] * 3, k = T[t * 3 + 2] * 3, q = t * 3; C[q] = (y[i] + y[j] + y[k]) / 3; C[q + 1] = (y[i + 1] + y[j + 1] + y[k + 1]) / 3; C[q + 2] = (y[i + 2] + y[j + 2] + y[k + 2]) / 3; const h = cell(Math.floor(C[q] / r), Math.floor(C[q + 1] / r), Math.floor(C[q + 2] / r)); W.next[t] = H[h]; H[h] = t; }
  for (let i = 0; i < n; i++) {
    const X = x[i * 3], Y = x[i * 3 + 1], Z = x[i * 3 + 2], o = i * K, a0 = Math.floor(X / r), b0 = Math.floor(Y / r), d0 = Math.floor(Z / r); let e = 0, far = 0, ns = 0;
    for (let a = a0 - 1; a <= a0 + 1; a++) for (let b = b0 - 1; b <= b0 + 1; b++) for (let d = d0 - 1; d <= d0 + 1; d++) {
      const h = cell(a, b, d); let old = false; for (let z = 0; z < ns; z++) if (seen[z] === h) { old = true; break; } if (old) continue; seen[ns++] = h;
      for (let t = H[h]; t >= 0; t = W.next[t]) {
        const q = t * 3, dx = C[q] - X, dy = C[q + 1] - Y, dz = C[q + 2] - Z, l = dx * dx + dy * dy + dz * dz; if (l > r2) continue;
        if (e < K) { W.at[o + e] = q; W.d[o + e] = l; if (l > W.d[o + far]) far = e; e++; } else if (l < W.d[o + far]) { W.at[o + far] = q; W.d[o + far] = l; far = 0; for (let z = 1; z < K; z++) if (W.d[o + z] > W.d[o + far]) far = z; }
      }
    }
    W.n[i] = e;
  }
  return W;
}
/** The points of A against the triangles of B: hit(i, lack, t, u, w, N) for every point of A that is nearer than `gap` to its proper side (sign) of a triangle of B, or behind it by less than `range` */
function against(A, B, sign, gap, range, hit, fresh) {
  const x = A.S.x, y = B.S.x, T = B.S.tri, N = B.N, W = fresh || !A.near ? near(A, B, range) : A.near, nA = A.S.nw;
  for (let t = 0; t < T.length; t += 3) {
    const i = T[t] * 3, j = T[t + 1] * 3, k = T[t + 2] * 3, ux = y[j] - y[i], uy = y[j + 1] - y[i + 1], uz = y[j + 2] - y[i + 2], wx = y[k] - y[i], wy = y[k + 1] - y[i + 1], wz = y[k + 2] - y[i + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1) * B.sg; N[t] = nx / l; N[t + 1] = ny / l; N[t + 2] = nz / l;
  }
  for (let i = 0; i < A.S.nP; i++) {
    const p = i * 3, X = x[p], Y = x[p + 1], Z = x[p + 2], o = i * K, z = o + W.n[i]; let best = 0, bt = -1, bu = 0, bw = 0;
    for (let e = o; e < z; e++) {
      const t = W.at[e], q = T[t] * 3, h = ((X - y[q]) * N[t] + (Y - y[q + 1]) * N[t + 1] + (Z - y[q + 2]) * N[t + 2]) * sign, f = gap - h; if (f <= best || h < -range) continue;
      if ((nA[p] * N[t] + nA[p + 1] * N[t + 1] + nA[p + 2] * N[t + 2]) * A.sg < .1) continue;      // (two sides of a fold that turn their backs to each other are not in each other's way)
      const r = T[t + 1] * 3, s = T[t + 2] * 3, ux = y[r] - y[q], uy = y[r + 1] - y[q + 1], uz = y[r + 2] - y[q + 2], wx = y[s] - y[q], wy = y[s + 1] - y[q + 1], wz = y[s + 2] - y[q + 2], gx = X - y[q], gy = Y - y[q + 1], gz = Z - y[q + 2];
      const uu = ux * ux + uy * uy + uz * uz, uw = ux * wx + uy * wy + uz * wz, ww = wx * wx + wy * wy + wz * wz, gu = gx * ux + gy * uy + gz * uz, gw = gx * wx + gy * wy + gz * wz, D = uu * ww - uw * uw; if (D < 1e-14) continue;
      const m = (ww * gu - uw * gw) / D, n = (uu * gw - uw * gu) / D; if (m < -.06 || n < -.06 || m + n > 1.06) continue; best = f; bt = t; bu = m; bw = n;
    }
    if (bt >= 0) hit(i, best, bt, bu, bw, N);
  }
}

/** The outer cloth over the inner one. */
export class Over {
  constructor({ gap = .009, range = .035, step = .012 } = {}) { Object.assign(this, { gap, range, step, tick: 0 }); }
  /** the two sheets of a file's cloth (api: what createSheets gave), or null */
  two(api) { if (api.gownTwo === undefined) { const a = (api.gown || []).find(G => G.S.name === SKIRT), b = (api.gown || []).find(G => G.S.name === CLOAK); api.gownTwo = a && b ? [side(a.S), side(b.S)] : null; } return api.gownTwo; }
  /** once a frame, after the solver. moved: 1 for every point of the outer sheet that was moved. -> was anything moved? */
  keep(api, moved, step = this.step) {
    const D = this.two(api); if (!D) return false; const [I, O] = D, { gap, range } = this, S = O.S, x = S.x, V = S.v; if (!S.draw.visible) return false;
    const now = step > .02, tick = this.tick = (this.tick + 1) % 6; let any = 0;
    against(O, I, 1, gap, range, (i, f, t, u, w, N) => {
      if (S.w[i] === 0) return; const j = i * 3, d = Math.min(f, step); x[j] += N[t] * d; x[j + 1] += N[t + 1] * d; x[j + 2] += N[t + 2] * d;
      const q = V[j] * N[t] + V[j + 1] * N[t + 1] + V[j + 2] * N[t + 2]; if (q < 0) { V[j] -= q * N[t]; V[j + 1] -= q * N[t + 1]; V[j + 2] -= q * N[t + 2]; } moved[i] = 1; any++;
    }, now || tick === 0);
    const T = S.tri; against(I, O, -1, gap * .8, range, (i, f, t, u, w, N) => {      // a point of the inner cloth that looks out through the outer one: its triangle is lifted over it
      const d = Math.min(f, step), b = [1 - u - w, u, w], l = b[0] * b[0] + b[1] * b[1] + b[2] * b[2];
      for (let k = 0; k < 3; k++) { const p = T[t + k], j = p * 3; if (S.w[p] === 0) continue; const g = d * Math.max(b[k], 0) / l * .8; x[j] += N[t] * g; x[j + 1] += N[t + 1] * g; x[j + 2] += N[t + 2] * g; moved[p] = 1; } any++;
    }, now || tick === 3);
    return any > 0;
  }
  /** at the start the order is made at once, not little by little */
  settle(api) { const D = this.two(api); if (!D) return; const S = D[1].S, moved = new Uint8Array(S.nP); for (let r = 0; r < 12; r++) if (!this.keep(api, moved, .05)) break; if (S.p) S.p.set(S.x); }
}
