// Her hands and arms never pass into her: a last touch on the pose, after the clips are mixed and before anything soft is moved.
// Plain ES module, no dependency, nothing allocated while it runs. Character-neutral: everything about a body is in contact.json (fit.py).
//
//   import { contactFromBones } from './contact.js';
//   const contact = contactFromBones(json, name => bones.get(name));   // once, while the skeleton stands in its rest pose
//   contact.update(dt);                                                // once a frame, see README.md for the exact place
//   contact.reset();                                                   // after a jump, a new body, or a held picture
//   contact.turned.L / .R    Float64Array: out, forward, swing, elbow, wrist (radians) now added;  contact.air  metres, least air this frame
//
// How: her thighs, hips, sides and chest are a few round cones that run softly into one another, each arm is eighteen balls. Each ball is told how much air
// it should have: its own, or the least allowed, with a soft bend between the two, so that a passing hand is led round her and never bumped. Shoulder and
// elbow are turned as little as fits. The path is then followed by a filter that keeps speed (no lag at an even pace) and rounds off sudden changes.
const K = 5, PRICE = [1, 1.35, 1.7, 1.9, 1.5], MOST = [.70, .60, .60, .90, .60];       // out, forward, swing, elbow, wrist: what each costs, and its limit in radians

export class BodyContact {
  /** json: contact.json. slot(name) -> { e: matrix elements, o: offset, q: quaternion store }, local(name, point, isDirection) -> the point in that bone's frame */
  constructor(json, bone, { margin = .002, upper = 0, blend = .004, follow = 26 } = {}) {
    this.margin = margin; this.upper = upper; this.blend = blend; this.follow = follow; this.soft = json.soft; this.on = true; this.air = 1; this.turned = { L: new Float64Array(K), R: new Float64Array(K) };
    const c = json.cones, n = this.n = c.length; this.cb = c.map(x => bone(x.bone)); this.cl = new Float64Array(n * 8);
    c.forEach((x, i) => { this.cl.set(this.cb[i].local(x.a), i * 8); this.cl.set(this.cb[i].local(x.b), i * 8 + 3); this.cl[i * 8 + 6] = x.ra; this.cl[i * 8 + 7] = x.rb; });
    this.cw = new Float64Array(n * 11); this.dd = new Float64Array(n); this.near = new Float64Array(n); this.act = new Int32Array(n); this.na = n; this.torso = bone(json.torso); this.ax = [...this.torso.local([1, 0, 0], true), ...this.torso.local([0, 0, 1], true)];
    this.arms = ['L', 'R'].map((s, k) => {
      const a = json.arms[s], m = a.balls.length, sh = bone(a.shoulder), el = bone(a.elbow), P = new Float64Array(m * 3);
      a.balls.forEach((b, i) => P.set(bone(b.bone).local(b.at), i * 3));
      return { s, sg: k ? -1 : 1, m, sh, el, bb: a.balls.map(b => bone(b.bone)), P, r: Float64Array.from(a.balls, b => b.r), low: Uint8Array.from(a.balls, b => b.part === 'upper arm' ? 0 : b.part === 'hand' || b.part === 'finger' ? 2 : 1), wax: bone(a.wrist).local(a.wbend, true), ps: sh.local(a.ps), pe: el.local(a.pe), wb: bone(a.wrist), pw: bone(a.wrist).local(json.rest[a.wrist].p), V: new Float64Array(3), hinge: sh.local(a.hinge, true), p0: new Float64Array(m * 3), p: new Float64Array(m * 3), want: new Float64Array(m), d0: new Float64Array(m), S: new Float64Array(3), E: new Float64Array(3), A: new Float64Array(15), goal: new Float64Array(K), x: this.turned[s], v: new Float64Array(K) };
    });
    this.H = new Float64Array(K * K); this.g = new Float64Array(K); this.nn = new Float64Array(3); this.R = new Float64Array(9); this.R2 = new Float64Array(9); this.R3 = new Float64Array(9); this.Hb = new Float64Array(K * K); this.gb = new Float64Array(K); this.xb = new Float64Array(K); this.lo = new Float64Array(K); this.hi = new Float64Array(K); this.held = new Uint8Array(K);
  }
  reset() { for (const a of this.arms) { a.goal.fill(0); a.x.fill(0); a.v.fill(0); a.fresh = true; } }

  /** least air at (x, y, z) from all cones, softly joined; its direction out goes to this.nn */
  field(x, y, z) {
    const W = this.cw, dd = this.dd, n = this.na, act = this.act; let low = 1e9;
    for (let k = 0; k < n; k++) {
      const i = act[k], o = i * 11, px = x - W[o], py = y - W[o + 1], pz = z - W[o + 2], bx = W[o + 3], by = W[o + 4], bz = W[o + 5], t0 = (px * bx + py * by + pz * bz) * W[o + 8], hx = px - bx * t0, hy = py - by * t0, hz = pz - bz * t0;
      let t = t0 - Math.sqrt(hx * hx + hy * hy + hz * hz) * W[o + 9]; t = t < 0 ? 0 : t > 1 ? 1 : t; W[o + 10] = t; const qx = px - bx * t, qy = py - by * t, qz = pz - bz * t, d = Math.sqrt(qx * qx + qy * qy + qz * qz) - W[o + 6] + W[o + 7] * t; dd[i] = d; if (d < low) low = d;
    }
    const k = this.soft; let sum = 0, nx = 0, ny = 0, nz = 0;
    for (let h = 0; h < n; h++) {
      const i = act[h], o = i * 11, u = (dd[i] - low) / k; if (u > 9) continue; const w = Math.exp(-u), t = W[o + 10], qx = x - W[o] - W[o + 3] * t, qy = y - W[o + 1] - W[o + 4] * t, qz = z - W[o + 2] - W[o + 5] * t, l = w / (Math.sqrt(qx * qx + qy * qy + qz * qz) + 1e-9); sum += w; nx += qx * l; ny += qy * l; nz += qz * l;
    }
    const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9), N = this.nn; N[0] = nx * l; N[1] = ny * l; N[2] = nz * l; return low - k * Math.log(sum);
  }

  update(dt) {
    if (!this.on) return; const W = this.cw, L = this.cl;
    for (let i = 0, o = 0, l = 0; i < this.n; i++, o += 11, l += 8) {
      const b = this.cb[i], e = b.e, m = b.o, a0 = L[l], a1 = L[l + 1], a2 = L[l + 2], b0 = L[l + 3] - a0, b1 = L[l + 4] - a1, b2 = L[l + 5] - a2;
      W[o] = e[m] * a0 + e[m + 4] * a1 + e[m + 8] * a2 + e[m + 12]; W[o + 1] = e[m + 1] * a0 + e[m + 5] * a1 + e[m + 9] * a2 + e[m + 13]; W[o + 2] = e[m + 2] * a0 + e[m + 6] * a1 + e[m + 10] * a2 + e[m + 14];
      const x = W[o + 3] = e[m] * b0 + e[m + 4] * b1 + e[m + 8] * b2, y = W[o + 4] = e[m + 1] * b0 + e[m + 5] * b1 + e[m + 9] * b2, z = W[o + 5] = e[m + 2] * b0 + e[m + 6] * b1 + e[m + 10] * b2;
      const l2 = x * x + y * y + z * z, rr = L[l + 6] - L[l + 7]; W[o + 6] = L[l + 6]; W[o + 7] = rr; W[o + 8] = 1 / l2; W[o + 9] = rr / Math.sqrt(Math.max(1e-9, l2 - rr * rr)) / Math.sqrt(l2);
    }
    this.air = 1; for (let k = 0; k < 2; k++) this.arm(this.arms[k], k ? this.arms[0] : null, dt);
  }

  arm(a, other, dt) {
    const T = this.torso, te = T.e, to = T.o, X = this.ax, A = a.A, S = a.S, E = a.E, m = a.m, P = a.P, p0 = a.p0, p = a.p, sb = this.blend, x = a.goal;
    // the four lines it may turn about, in the world: out (her own front-back line), forward (her side line), swing (along the upper arm), elbow
    const wx = te[to] * X[0] + te[to + 4] * X[1] + te[to + 8] * X[2], wy = te[to + 1] * X[0] + te[to + 5] * X[1] + te[to + 9] * X[2], wz = te[to + 2] * X[0] + te[to + 6] * X[1] + te[to + 10] * X[2];
    A[0] = a.sg * (te[to] * X[3] + te[to + 4] * X[4] + te[to + 8] * X[5]); A[1] = a.sg * (te[to + 1] * X[3] + te[to + 5] * X[4] + te[to + 9] * X[5]); A[2] = a.sg * (te[to + 2] * X[3] + te[to + 6] * X[4] + te[to + 10] * X[5]); A[3] = -wx; A[4] = -wy; A[5] = -wz;
    point(a.sh, a.ps, 0, S, 0); point(a.el, a.pe, 0, E, 0); let ux = E[0] - S[0], uy = E[1] - S[1], uz = E[2] - S[2]; const ul = a.sg / Math.sqrt(ux * ux + uy * uy + uz * uz); A[6] = ux * ul; A[7] = uy * ul; A[8] = uz * ul;
    const h = a.hinge, se = a.sh.e, so = a.sh.o; A[9] = se[so] * h[0] + se[so + 4] * h[1] + se[so + 8] * h[2]; A[10] = se[so + 1] * h[0] + se[so + 5] * h[1] + se[so + 9] * h[2]; A[11] = se[so + 2] * h[0] + se[so + 6] * h[1] + se[so + 10] * h[2];
    const wa = a.wax, we = a.wb.e, wo = a.wb.o; A[12] = we[wo] * wa[0] + we[wo + 4] * wa[1] + we[wo + 8] * wa[2]; A[13] = we[wo + 1] * wa[0] + we[wo + 5] * wa[1] + we[wo + 9] * wa[2]; A[14] = we[wo + 2] * wa[0] + we[wo + 6] * wa[1] + we[wo + 10] * wa[2];
    // how far the elbow is bent now: it may be opened to nearly straight, never past it
    const V = a.V; point(a.wb, a.pw, 0, V, 0); const vx = V[0] - E[0], vy = V[1] - E[1], vz = V[2] - E[2], bend = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) * a.sg * ul / Math.sqrt(vx * vx + vy * vy + vz * vz))));
    let busy = false; const near = this.near, act = this.act, dd = this.dd; this.na = this.n; for (let i = 0; i < this.n; i++) { act[i] = i; near[i] = 1e9; }
    for (let i = 0; i < m; i++) { point(a.bb[i], P, i * 3, p0, i * 3); const mar = a.low[i] ? this.margin : this.upper, d = this.dist(a, other, i, p0) - a.r[i], u = (d - mar) / sb; a.d0[i] = d; for (let c = 0; c < this.n; c++) { const e = dd[c] - a.r[i]; if (e < near[c]) near[c] = e; } a.want[i] = u > 6 ? -1 : (busy = true, mar + sb * Math.log(1 + Math.exp(u))); if (d < this.air) this.air = d; }
    if (busy) {
      // only the cones this arm can come near by turning are asked again
      let na = 0; for (let c = 0; c < this.n; c++) if (near[c] < .08) act[na++] = c; this.na = na;
      const H = this.H, g = this.g, N = this.nn, lo = this.lo, hi = this.hi;
      const Hb = this.Hb, gb = this.gb, xb = this.xb; let best = 1e9, damp = 1e-5;
      for (let it = 0; it < 5; it++) {
        const far = .75 * (Math.abs(x[0]) + Math.abs(x[1]) + Math.abs(x[2]) + Math.abs(x[3])) + .2 * Math.abs(x[4]); this.place(a, x, p0, p); H.fill(0); g.fill(0); let cost = 0; const Ex = a.Ex, Ey = a.Ey, Ez = a.Ez;
        for (let i = 0; i < m; i++) {
          // a ball that had room at first may lose it by the turning: it is watched too
          const mar = a.low[i] ? this.margin : this.upper; if (a.want[i] < 0 && a.d0[i] - far > mar) continue; const j = i * 3, d = this.dist(a, other, i, p) - a.r[i], w = a.want[i] < 0 ? mar : a.want[i], r = w - d; if (r <= 0) continue; cost += r * r;
          const sx = p[j] - S[0], sy = p[j + 1] - S[1], sz = p[j + 2] - S[2], cx = sy * N[2] - sz * N[1], cy = sz * N[0] - sx * N[2], cz = sx * N[1] - sy * N[0];     // n . (axis x arm) = axis . (arm x n)
          const j0 = A[0] * cx + A[1] * cy + A[2] * cz, j1 = A[3] * cx + A[4] * cy + A[5] * cz, j2 = A[6] * cx + A[7] * cy + A[8] * cz; let j3 = 0, j4 = 0;
          if (a.low[i]) { const ex = p[j] - Ex, ey = p[j + 1] - Ey, ez = p[j + 2] - Ez; j3 = a.hx * (ey * N[2] - ez * N[1]) + a.hy * (ez * N[0] - ex * N[2]) + a.hz * (ex * N[1] - ey * N[0]); }
         
          if (a.low[i] === 2) { const ex = p[j] - a.Wx, ey = p[j + 1] - a.Wy, ez = p[j + 2] - a.Wz; j4 = a.kx * (ey * N[2] - ez * N[1]) + a.ky * (ez * N[0] - ex * N[2]) + a.kz * (ex * N[1] - ey * N[0]); }
          H[0] += j0 * j0; H[1] += j0 * j1; H[2] += j0 * j2; H[3] += j0 * j3; H[4] += j0 * j4; H[6] += j1 * j1; H[7] += j1 * j2; H[8] += j1 * j3; H[9] += j1 * j4; H[12] += j2 * j2; H[13] += j2 * j3; H[14] += j2 * j4; H[18] += j3 * j3; H[19] += j3 * j4; H[24] += j4 * j4; g[0] += j0 * r; g[1] += j1 * r; g[2] += j2 * r; g[3] += j3 * r; g[4] += j4 * r;
        }
        for (let q = 0; q < K; q++) { const c = 4e-4 * PRICE[q] * PRICE[q]; H[q * (K + 1)] += c; g[q] -= c * x[q]; cost += c * x[q] * x[q]; }
        // only a step that helps is kept; one that does not is taken back and made shorter
        if (cost < best) { const gain = best - cost; best = cost; Hb.set(H); gb.set(g); xb.set(x); damp *= .3; if (gain < .01 * cost + 1e-9) break; } else { H.set(Hb); g.set(gb); x.set(xb); damp = damp * 12 + 1e-4; }
        if (it === 4) break; for (let q = 0; q < K; q++) H[q * (K + 1)] += damp;
        // a turn that would pass its limit is held there and the others make up for it
        for (let q = 0; q < K; q++) { lo[q] = (q === 0 ? -.12 : q === 3 ? -Math.min(MOST[3], Math.max(0, bend - .09)) : -MOST[q]) - x[q]; hi[q] = (q === 3 ? Math.min(MOST[3], Math.max(0, 2.45 - bend)) : MOST[q]) - x[q]; }
        solve(H, g, lo, hi, this.held); let step = 0; for (let q = 0; q < K; q++) step = Math.max(step, Math.abs(g[q])); const k = step > .3 ? .3 / step : 1; for (let q = 0; q < K; q++) x[q] += g[q] * k; if (step < .0006) { xb.set(x); break; }
      }
      x.set(xb);
    } else for (let q = 0; q < K; q++) x[q] = 0;
    // follow the wanted turn: place and speed are both carried on, so an even movement has no lag and a sudden one is rounded
    const y = a.x, v = a.v; let some = 0;
    if (a.fresh !== false) { for (let q = 0; q < K; q++) { y[q] = x[q]; v[q] = 0; } a.fresh = false; }
    else if (dt > 0) { const c = Math.exp(-this.follow * Math.min(dt, .1)), al = 1 - c * c, be = (1 - c) * (1 - c) / dt; for (let q = 0; q < K; q++) { y[q] += v[q] * dt; const r = x[q] - y[q]; y[q] += al * r; v[q] += be * r; } }
    for (let q = 0; q < K; q++) some += Math.abs(y[q]);
    if (some > 1e-5) {
      // elbow first (about its own hinge), then the whole arm about the shoulder; both written into the bones' own turns
      a.wb.turn(A[12], A[13], A[14], y[4]); a.el.turn(A[9], A[10], A[11], y[3]); const w0 = A[0] * y[0] + A[3] * y[1] + A[6] * y[2], w1 = A[1] * y[0] + A[4] * y[1] + A[7] * y[2], w2 = A[2] * y[0] + A[5] * y[1] + A[8] * y[2], an = Math.sqrt(w0 * w0 + w1 * w1 + w2 * w2); if (an > 1e-7) a.sh.turn(w0 / an, w1 / an, w2 / an, an); a.sh.done();
    }
    if (!other) this.place(a, y, p0, p);         // where this arm now is, for the other one to keep clear of
  }

  /** air of ball i at P: from the cones and, for the second arm, from the balls of the first */
  dist(a, other, i, P) {
    const j = i * 3, x = P[j], y = P[j + 1], z = P[j + 2]; let d = this.field(x, y, z); if (!other || !a.low[i]) return d; const Q = other.p, N = this.nn;
    for (let k = 2; k < other.m; k++) { const o = k * 3, qx = x - Q[o], qy = y - Q[o + 1], qz = z - Q[o + 2], r = other.r[k], e = d + r; if (e <= 0) continue; const l2 = qx * qx + qy * qy + qz * qz; if (l2 < e * e) { const l = Math.sqrt(l2) + 1e-9; d = l - r; N[0] = qx / l; N[1] = qy / l; N[2] = qz / l; } }
    return d;
  }

  /** the balls with the four turns t added */
  place(a, t, p0, p) {
    const A = a.A, S = a.S, E = a.E, R = this.R, R2 = this.R2, Q = this.R3, V = a.V; spin(A[9], A[10], A[11], t[3], R2); spin(A[12], A[13], A[14], t[4], Q); const w0 = A[0] * t[0] + A[3] * t[1] + A[6] * t[2], w1 = A[1] * t[0] + A[4] * t[1] + A[7] * t[2], w2 = A[2] * t[0] + A[5] * t[1] + A[8] * t[2], an = Math.sqrt(w0 * w0 + w1 * w1 + w2 * w2) + 1e-12; spin(w0 / an, w1 / an, w2 / an, an, R);
    const e0 = E[0] - S[0], e1 = E[1] - S[1], e2 = E[2] - S[2]; a.Ex = S[0] + R[0] * e0 + R[1] * e1 + R[2] * e2; a.Ey = S[1] + R[3] * e0 + R[4] * e1 + R[5] * e2; a.Ez = S[2] + R[6] * e0 + R[7] * e1 + R[8] * e2;
    a.hx = R[0] * A[9] + R[1] * A[10] + R[2] * A[11]; a.hy = R[3] * A[9] + R[4] * A[10] + R[5] * A[11]; a.hz = R[6] * A[9] + R[7] * A[10] + R[8] * A[11];
    { const u = V[0] - E[0], v = V[1] - E[1], w = V[2] - E[2], x = R2[0] * u + R2[1] * v + R2[2] * w, y = R2[3] * u + R2[4] * v + R2[5] * w, z = R2[6] * u + R2[7] * v + R2[8] * w; a.Wx = a.Ex + R[0] * x + R[1] * y + R[2] * z; a.Wy = a.Ey + R[3] * x + R[4] * y + R[5] * z; a.Wz = a.Ez + R[6] * x + R[7] * y + R[8] * z;
      const f = R2[0] * A[12] + R2[1] * A[13] + R2[2] * A[14], g = R2[3] * A[12] + R2[4] * A[13] + R2[5] * A[14], h = R2[6] * A[12] + R2[7] * A[13] + R2[8] * A[14]; a.kx = R[0] * f + R[1] * g + R[2] * h; a.ky = R[3] * f + R[4] * g + R[5] * h; a.kz = R[6] * f + R[7] * g + R[8] * h; }
    for (let i = 0, j = 0; i < a.m; i++, j += 3) {
      let x = p0[j], y = p0[j + 1], z = p0[j + 2];
      if (a.low[i] === 2) { const u = x - V[0], v = y - V[1], w = z - V[2]; x = V[0] + Q[0] * u + Q[1] * v + Q[2] * w; y = V[1] + Q[3] * u + Q[4] * v + Q[5] * w; z = V[2] + Q[6] * u + Q[7] * v + Q[8] * w; }
      if (a.low[i]) { const u = x - E[0], v = y - E[1], w = z - E[2]; x = E[0] + R2[0] * u + R2[1] * v + R2[2] * w; y = E[1] + R2[3] * u + R2[4] * v + R2[5] * w; z = E[2] + R2[6] * u + R2[7] * v + R2[8] * w; }
      const u = x - S[0], v = y - S[1], w = z - S[2]; p[j] = S[0] + R[0] * u + R[1] * v + R[2] * w; p[j + 1] = S[1] + R[3] * u + R[4] * v + R[5] * w; p[j + 2] = S[2] + R[6] * u + R[7] * v + R[8] * w;
    }
  }
}

function point(b, L, i, out, j) { const e = b.e, m = b.o, x = L[i], y = L[i + 1], z = L[i + 2]; out[j] = e[m] * x + e[m + 4] * y + e[m + 8] * z + e[m + 12]; out[j + 1] = e[m + 1] * x + e[m + 5] * y + e[m + 9] * z + e[m + 13]; out[j + 2] = e[m + 2] * x + e[m + 6] * y + e[m + 10] * z + e[m + 14]; }
function spin(x, y, z, t, R) { const c = Math.cos(t), s = Math.sin(t), k = 1 - c; R[0] = c + x * x * k; R[1] = x * y * k - z * s; R[2] = x * z * k + y * s; R[3] = y * x * k + z * s; R[4] = c + y * y * k; R[5] = y * z * k - x * s; R[6] = z * x * k - y * s; R[7] = z * y * k + x * s; R[8] = c + z * z * k; }
/** H x = g, H symmetric (upper half given), K by K, every x between lo and hi; the answer replaces g */
const Hc = new Float64Array(K * K), gc = new Float64Array(K);
function solve(H, g, lo, hi, held) {
  held.fill(0); gc.set(g);
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < K; i++) { let s = gc[i]; for (let j = 0; j < K; j++) { const h = i <= j ? H[i * K + j] : H[j * K + i]; if (held[j] && !held[i]) s -= h * g[j]; Hc[i * K + j] = held[i] || held[j] ? (i === j ? 1 : 0) : h; } if (!held[i]) g[i] = s; }
    for (let i = 0; i < K; i++) for (let k = 0; k < i; k++) { const f = Hc[k * K + i] / Hc[k * (K + 1)]; for (let j = i; j < K; j++) Hc[i * K + j] -= f * Hc[k * K + j]; if (!held[i]) g[i] -= f * g[k]; }
    for (let i = K - 1; i >= 0; i--) { if (held[i]) continue; let s = g[i]; for (let j = i + 1; j < K; j++) s -= Hc[i * K + j] * g[j]; g[i] = s / Hc[i * (K + 1)]; }
    let again = false; for (let i = 0; i < K; i++) if (!held[i]) { if (g[i] > hi[i]) { g[i] = hi[i]; held[i] = 1; again = true; } else if (g[i] < lo[i]) { g[i] = lo[i]; held[i] = 1; again = true; } }
    if (!again) return;
  }
}
/** quaternion store Q at o (x y z w) := (a turn about the world line (x, y, z), told in the parent's frame) * Q */
function pre(Q, o, pe, po, x, y, z, t) {
  let a = pe[po] * x + pe[po + 1] * y + pe[po + 2] * z, b = pe[po + 4] * x + pe[po + 5] * y + pe[po + 6] * z, c = pe[po + 8] * x + pe[po + 9] * y + pe[po + 10] * z; const l = Math.sin(t / 2) / Math.sqrt(a * a + b * b + c * c); a *= l; b *= l; c *= l; const w = Math.cos(t / 2), X = Q[o], Y = Q[o + 1], Z = Q[o + 2], W = Q[o + 3];
  Q[o] = w * X + a * W + b * Z - c * Y; Q[o + 1] = w * Y - a * Z + b * W + c * X; Q[o + 2] = w * Z + a * Y - b * X + c * W; Q[o + 3] = w * W - a * X - b * Y - c * Z;
}

/** three.js bones (or anything with matrixWorld.elements, quaternion {x y z w, set}, parent, updateMatrixWorld). find(name) -> bone. Call it in the rest pose.
 *  figure: the object the skeleton stands in, if it is already placed or turned. */
export function contactFromBones(json, find, figure = null, opts) {
  const made = new Map(), F = figure ? figure.matrixWorld.elements : null, tmp = new Float64Array(4);
  return new BodyContact(json, (name) => {
    if (made.has(name)) return made.get(name); const b = find(name); if (!b) throw new Error('contact: no bone ' + name); const e = b.matrixWorld.elements, q = b.quaternion, pe = b.parent.matrixWorld.elements, rest = Float64Array.from(e);
    const s = { e, o: 0, local(p, dir) { let x = p[0], y = p[1], z = p[2]; if (F) { const u = F[0] * x + F[4] * y + F[8] * z, v = F[1] * x + F[5] * y + F[9] * z, w = F[2] * x + F[6] * y + F[10] * z; x = u + (dir ? 0 : F[12]); y = v + (dir ? 0 : F[13]); z = w + (dir ? 0 : F[14]); } if (!dir) { x -= rest[12]; y -= rest[13]; z -= rest[14]; } const k = 1 / (rest[0] * rest[0] + rest[1] * rest[1] + rest[2] * rest[2]); return [(rest[0] * x + rest[1] * y + rest[2] * z) * k, (rest[4] * x + rest[5] * y + rest[6] * z) * k, (rest[8] * x + rest[9] * y + rest[10] * z) * k]; },
      turn(x, y, z, t) { tmp[0] = q.x; tmp[1] = q.y; tmp[2] = q.z; tmp[3] = q.w; pre(tmp, 0, pe, 0, x, y, z, t); q.set(tmp[0], tmp[1], tmp[2], tmp[3]); }, done() { b.updateMatrixWorld(true); } };
    made.set(name, s); return s;
  }, opts);
}
/** plain arrays, as bodyphysics.js has them: names; q own turns about the resting axes (4 a bone); M rest point -> posed point (16 a bone, by columns).
 *  update() writes q; fk(q, t, place, M) has to follow (after()). */
export function contactFromArrays(json, names, q, M, after = null, opts) {
  const made = new Map(), I = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return new BodyContact(json, (name) => {
    if (made.has(name)) return made.get(name); const i = names.indexOf(name), pa = json.rest[name].parent; if (i < 0) throw new Error('contact: no bone ' + name); const pe = pa ? M : I, po = pa ? names.indexOf(pa) * 16 : 0;
    const s = { e: M, o: i * 16, local: (p) => p, turn(x, y, z, t) { pre(q, i * 4, pe, po, x, y, z, t); }, done() { if (after) after(name); } }; made.set(name, s); return s;
  }, opts);
}
