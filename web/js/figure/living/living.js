// living.js: joints that carry muscle and tendon form, soft parts on damped springs, breath, and parts that press on each other. From the body part's
// bodyphysics.js, made ready for the game: it is fed from the skeleton as the runtime leaves it, a point carries only the shapes it has (living.bin,
// figure.py), several meshes share one surface. Nothing about one character is written here.
//   const live = new Living(json, buffer);  live.girdle(q);  live.step(dt, world matrices);  live.place(figure-space matrices);
//   const surf = new Surface(live);  surf.update(renderer, far);  onSurface(material, surf, 'mesh name')
import * as THREE from './three.js';
const TYPES = { float32: Float32Array, float16: Uint16Array, uint32: Uint32Array, uint16: Uint16Array, uint8: Uint8Array };
const PARTS = { chest: 0 };
// Preserve each mesh's painted weights and any stricter clothing limits.
// A little extra damping settles a footfall before the next one. The response
// is driven only by acceleration and posture, never a periodic bounce.
const TRAVEL_MM = { chest: 7, seat: 6, thigh_o: 4, thigh_i: 4, belly: 4, arm: 3, calf: 3 };
export function softRegion(r) {
  const part = r.name?.split('.')[0];
  return {
    ...r, most_mm: Math.min(r.most_mm, TRAVEL_MM[part] ?? r.most_mm),
    damp: Math.min(0.99, Math.max(0.69, r.damp)), w: 2 * Math.PI * r.hz,
    r: [0, 0, 0], v: [0, 0, 0], X: null, V: [0, 0, 0], peak: 0, moved: [0, 0, 0],
  };
}
export class Living {
  constructor(json, buf) {
    this.j = json; this.a = {}; for (const [k, d] of Object.entries(json.arrays)) this.a[k] = new TYPES[d.type](buf, d.at, d.n);
    const nb = this.nb = json.bones.length; this.lit = new Float32Array(json.nshapes); this.ix = Object.fromEntries(json.bones.map((n, i) => [n, i])); this.rest = this.a.joints;
    this.boneData = new Float32Array(nb * 12); this.on = { shapes: 1, soft: 1, breath: 1, contact: 1, seat: 1, girdle: 1 };
    this.bones = new THREE.DataTexture(this.boneData, 3, nb, THREE.RGBAFormat, THREE.FloatType); this.bones.needsUpdate = true;
    const W = 4096, nrec = json.arrays.rec.n / 4, H = Math.ceil(nrec / W), rec = new Uint16Array(W * H * 4); rec.set(this.a.rec);
    this.rec = new THREE.DataTexture(rec, W, H, THREE.RGBAFormat, THREE.HalfFloatType); this.rec.needsUpdate = true;
    const [nt, na] = json.map; this.maps = new THREE.DataArrayTexture(this.a.maps, na, nt, json.limbs.length); Object.assign(this.maps, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, unpackAlignment: 2, needsUpdate: true });
    const v3 = (n) => Array.from({ length: n }, () => new THREE.Vector3()), L = json.limbs, f3 = (k) => L.map(l => new THREE.Vector3().fromArray(l[k]));
    this.soft = json.regions.map(softRegion);
    this.uniforms = { bpBones: { value: this.bones }, bpRec: { value: this.rec }, bpMaps: { value: this.maps }, bpShape: { value: new Float32Array(json.nshapes) }, bpSoft: { value: v3(this.soft.length) }, bpBreath: { value: new THREE.Vector2() }, bpContact: { value: 1 },
      bpLimbBone: { value: L.map(l => l.bone) }, bpLimbA: { value: f3('a') }, bpLimbAxis: { value: f3('axis') }, bpLimbE1: { value: f3('e1') }, bpLimbE2: { value: f3('e2') }, bpLimbLen: { value: L.map(l => l.len) }, bpSeat: { value: new THREE.Vector4(-99, 0, 0, 0) }, bpSeatInv: { value: new THREE.Matrix4() }, bpPress: { value: 0 }, bpArmUp: { value: new THREE.Vector2(1, 1) } }; { const p = this.ix['upperarm01.L'] * 3; this.open = { bpOpen: { value: new THREE.Vector2() }, bpPit: { value: new THREE.Vector2(Math.abs(this.rest[p]), this.rest[p + 1]) } }; }       // under a raised arm the baked shade of the hanging arm is let go
    // directional samples (hip, shoulder): smooth weights that are exactly one shape at each solved position and nothing at rest
    this.balls = {}; for (const g of ['hip', 'arm']) for (const s of ['L', 'R']) this.balls[g + '.' + s] = this.ball(json.groups[g + '.' + s], s === 'L' ? json['u_' + (g === 'hip' ? 'leg' : 'arm')] : mir(json['u_' + (g === 'hip' ? 'leg' : 'arm')]), g === 'hip' ? 48 : 42);
    this.phase = 0; this.busy = 0; this.time = 0; this.cost = 0;
  }
  ball(items, rest, sig) {
    const P = [rest, ...items.map(i => i.key)], n = P.length, k = (a, b) => { const c = Math.acos(clamp(dot(a, b), -1, 1)) * 57.29578 / sig; return Math.exp(-c * c); };
    return { P, k, inv: inverse(P.map(a => P.map(b => k(a, b)))), ids: items.map(i => i.shape), n };
  }
  reset() { for (const s of this.soft) { s.X = null; s.r = [0, 0, 0]; s.v = [0, 0, 0]; } }
  /** collarbone and shoulder blade take their share of a rising arm (Ludewig 2009); the arm itself keeps its direction in the world */
  girdle(q) {
    if (!this.on.girdle) { return; } const { ix, j } = this;
    for (const s of ['L', 'R']) {
      const c = ix['clavicle.' + s], b = ix['shoulder01.' + s], a = ix['upperarm01.' + s], sg = s === 'L' ? 1 : -1, G = qmul(get(q, c), get(q, b)), u = qrot(qmul(G, get(q, a)), s === 'L' ? j.u_arm : mir(j.u_arm)), e = Math.acos(clamp(-u[1], -1, 1)) * 57.29578, h = Math.asin(clamp(qrot(G, [sg, 0, 0])[1], -1, 1)) * 57.29578;
      let t = clamp((e - 20) / 130, 0, 1); t = t * t * (3 - 2 * t) * .35 + t * .65; const miss = Math.max(0, 36 * t - Math.max(0, h)); if (miss < .01) continue;
      const qc = qz(sg * miss * 8 / 36), qs = qz(sg * miss * 28 / 36), C = qmul(qc, get(q, c)), B = qmul(qs, get(q, b)); put(q, c, C); put(q, b, B); put(q, a, qmul(qmul(conj(qmul(C, B)), G), get(q, a)));
    }
    this.twist(q);
  }
  /** a turn of a long bone about its own line is spread along the limb: the joint's skin follows the direction, the far end the full turn */
  twist(q) {
    const { ix, j } = this; for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1; let c = ix['clavicle.' + s], b = ix['shoulder01.' + s], a = ix['upperarm01.' + s], k = ix['upperarm02.' + s], u0 = s === 'L' ? j.u_arm : mir(j.u_arm); const G = qmul(get(q, c), get(q, b)); this.spread(q, a, k, u0, qmul(G, get(q, a)), qmul(minq([sg * .76604, 0, .64279], qrot(qmul(G, get(q, a)), u0)), minq(u0, [sg * .76604, 0, .64279])), G, .85);
      a = ix['upperleg01.' + s]; k = ix['upperleg02.' + s]; u0 = s === 'L' ? j.u_leg : mir(j.u_leg); const T = get(q, a); this.spread(q, a, k, u0, T, minq(u0, qrot(T, u0)), [0, 0, 0, 1], .7);
    }
  }
  spread(q, a, k, u, tot, ref, G, share) { const t = qmul(conj(ref), tot); let an = 2 * Math.atan2(t[0] * u[0] + t[1] * u[1] + t[2] * u[2], t[3]); an = an > Math.PI ? an - 2 * Math.PI : an < -Math.PI ? an + 2 * Math.PI : an; const f = (x) => { const s = Math.sin(x / 2); return [u[0] * s, u[1] * s, u[2] * s, Math.cos(x / 2)]; }; put(q, a, qmul(get(q, a), f(-an * share))); put(q, k, qmul(f(an * share), get(q, k))); this.lastTwist = an; }
  hinge(g, x, S) {                     // straight lines between the solved angles, rest at 0
    const L = [{ key: 0, shape: -1 }, ...g].sort((a, b) => a.key - b.key); if (x <= L[0].key) { if (L[0].shape >= 0) S[L[0].shape] = 1; return; } const n = L.length;
    if (x >= L[n - 1].key) { if (L[n - 1].shape >= 0) S[L[n - 1].shape] = Math.min(1.1, x / L[n - 1].key); return; }
    for (let i = 0; i < n - 1; i++) if (x <= L[i + 1].key) { let f = (x - L[i].key) / (L[i + 1].key - L[i].key); if (L[i].shape >= 0) S[L[i].shape] = 1 - f; if (L[i + 1].shape >= 0) S[L[i + 1].shape] = f; return; }
  }
  joints(M) {
    const S = this.uniforms.bpShape.value, { ix, j } = this, G = j.groups; S.fill(0); const rel = (a, b, v) => tmul(M, a, mulv(M, b, v)), an = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) * 57.29578, side = (v, s) => s === 'L' ? v : mir(v);
    for (const s of ['L', 'R']) {
      let u = side(j.u_shin, s), v = rel(ix['upperleg02.' + s], ix['lowerleg01.' + s], u); this.hinge(G['knee.' + s], an(u, v), S);
      u = side(j.u_fore, s); v = rel(ix['upperarm02.' + s], ix['lowerarm01.' + s], u); this.hinge(G['elbow.' + s], an(u, v), S);
      v = rel(ix['lowerleg02.' + s], ix['foot.' + s], [0, 0, 1]); this.hinge(G['ankle.' + s], Math.atan2(-v[1], v[2]) * 57.29578, S);
      for (const [g, pa, ch, d] of [['hip.', 'pelvis.' + s, 'upperleg01.', j.u_leg], ['arm.', 'spine01', 'upperarm01.', j.u_arm]]) {
        const B = this.balls[g + s]; v = rel(ix[pa], ix[ch + s], side(d, s)); const f = B.P.map(p => B.k(v, p)); let sum = 0; const w = new Array(B.n).fill(0); for (let a = 0; a < B.n; a++) { for (let b = 0; b < B.n; b++) w[a] += B.inv[a][b] * f[b]; } for (let a = 0; a < B.n; a++) sum += Math.max(0, w[a]);
        if (g === 'arm.') { const e = Math.acos(clamp(-v[1], -1, 1)) * 57.29578, x = clamp((82 - e) / 22, 0, 1); this.uniforms.bpArmUp.value[s === 'L' ? 'x' : 'y'] = x * x * (3 - 2 * x); const o = clamp((e - 18) / 52, 0, 1); this.open.bpOpen.value[s === 'L' ? 'x' : 'y'] = o * o * (3 - 2 * o); } const k = 1 / Math.max(sum, .6); for (let a = 1; a < B.n; a++) S[B.ids[a - 1]] = clamp(w[a], -.12, 1.05) * k;
      }
    }
    const a = ix.root, b = ix.spine01, X = rel(a, b, [1, 0, 0]), Y = rel(a, b, [0, 1, 0]), bow = Math.atan2(Y[2], Y[1]) * 57.29578, lean = Math.asin(clamp(-Y[0], -1, 1)) * 57.29578, turn = Math.atan2(-X[2], X[0]) * 57.29578, T = { x: bow, y: turn, z: lean };
    for (const g of G.spine) { const x = T[g.key[0][0]] * (g.key[0][1] === '+' ? 1 : -1); S[g.shape] = clamp(x / g.key[1], 0, 1.15); } if (!this.on.shapes) S.fill(0);
  }
  step(dt, M) {
    const t0 = performance.now(); this.joints(M); const U = this.uniforms, h = Math.min(dt, .1);
    for (let k = 0; k < this.soft.length; k++) {
      const s = this.soft[k], X = add3(mulv(M, s.bone, s.at), [M[s.bone * 16 + 12], M[s.bone * 16 + 13], M[s.bone * 16 + 14]]), gr = sub3(tmul(M, s.bone, [0, -9.81, 0]), [0, -9.81, 0]);   // weight: only what differs from standing, where her form already carries it
      if (!s.X || dt > .25 || Math.hypot(...sub3(X, s.X)) > .6) { s.X = X; s.V = [0, 0, 0]; s.r = [0, 0, 0]; s.v = [0, 0, 0]; s.first = true; }
      else if (h > 0) {
        const V = sub3(X, s.X).map(x => x / h), g = mulv(M, s.bone, gr); if (s.first) { s.first = false; s.V = V; } const w = s.w, z = s.damp * w, d = w * Math.sqrt(1 - s.damp * s.damp), e = Math.exp(-z * h), c = Math.cos(d * h), n = Math.sin(d * h);
        for (let a = 0; a < 3; a++) { const eq = g[a] / (w * w), x = s.r[a] - eq, v = s.v[a] - (V[a] - s.V[a]); s.r[a] = eq + e * (x * c + (v + z * x) / d * n); s.v[a] = e * (v * c - (w * w * x + z * v) / d * n); } s.V = V; s.X = X;
      }
      const m = Math.hypot(...s.r), mx = s.most_mm * 1e-3, q = m > 1e-9 ? mx * Math.tanh(m / mx) / m : 1; s.moved = s.r.map(x => x * q * this.on.soft); s.peak = Math.max(s.peak, Math.hypot(...s.moved)); const l = tmul(M, s.bone, s.moved); U.bpSoft.value[k].set(l[0], l[1], l[2]);
    }
    // breath: faster and deeper when she has been moving
    const R = this.soft[0], sp = Math.hypot(...R.V); this.busy += (clamp(sp / 1.1, 0, 1) - this.busy) * (1 - Math.exp(-h / 6)); const b = this.j.breath; this.phase += h * (b.per_min + (b.per_min_busy - b.per_min) * this.busy) / 60; const f = this.phase % 1, air = f < .4 ? .5 - .5 * Math.cos(Math.PI * f / .4) : f < .92 ? .5 + .5 * Math.cos(Math.PI * (f - .4) / .52) : 0, f2 = (this.phase + .03) % 1, air2 = f2 < .4 ? .5 - .5 * Math.cos(Math.PI * f2 / .4) : f2 < .92 ? .5 + .5 * Math.cos(Math.PI * (f2 - .4) / .52) : 0, k = (1 + (b.deeper_busy - 1) * this.busy) * this.on.breath; U.bpBreath.value.set(air * k, air2 * k); this.air = air * k;
    U.bpContact.value = this.on.contact; this.time += h; this.cost += (performance.now() - t0 - this.cost) * .05;
  }
  /** the forearm's turn about its own line (palm up, palm down) belongs to its far end: the skin at the elbow only follows the bend. Changes the drawn picture, no bone */
  unwind(F) {
    for (const s of ['L', 'R']) { const a = this.ix['upperarm02.' + s], b = this.ix['lowerarm01.' + s], u0 = s === 'L' ? this.j.u_fore : mir(this.j.u_fore), R = quat(F, b), t = qmul(conj(qmul(minq(mulv(F, a, u0), mulv(F, b, u0)), quat(F, a))), R); let an = 2 * Math.atan2(t[0] * u0[0] + t[1] * u0[1] + t[2] * u0[2], t[3]); an = an > Math.PI ? an - 2 * Math.PI : an < -Math.PI ? an + 2 * Math.PI : an;
      const h = -an * FORE / 2, k = Math.sin(h), Q = qmat(qmul(R, [u0[0] * k, u0[1] * k, u0[2] * k, Math.cos(h)])), c = [this.rest[b * 3], this.rest[b * 3 + 1], this.rest[b * 3 + 2]], m = b * 16; for (let r = 0; r < 3; r++) F[m + 12 + r] += (F[m + r] - Q[r]) * c[0] + (F[m + 4 + r] - Q[3 + r]) * c[1] + (F[m + 8 + r] - Q[6 + r]) * c[2]; for (let j = 0; j < 3; j++) for (let r = 0; r < 3; r++) F[m + j * 4 + r] = Q[j * 3 + r]; }
  }
  /** the bones' picture for the graphics card: F, 16 numbers a bone, rest point -> posed point in the figure's own space; and how deep she sits */
  place(F) {
    this.unwind(F); const nb = this.nb, B = this.boneData; for (let i = 0; i < nb; i++) for (let r = 0; r < 3; r++) { const o = i * 12 + r * 4, m = i * 16 + r; B[o] = F[m]; B[o + 1] = F[m + 4]; B[o + 2] = F[m + 8]; B[o + 3] = F[m + 12]; } this.bones.needsUpdate = true;
    const U = this.uniforms; U.bpPress.value = 0; if (!this.seat || !this.on.seat) return; const s = this.seat, P = this.a['seat|p'], I = this.a['seat|ix'], W = this.a['seat|w'], v = U.bpSeatInv.value.elements; let low = 0;
    for (let i = 0; i < P.length / 3; i++) { let x = 0, y = 0, z = 0; const a = P[i * 3], b = P[i * 3 + 1], c = P[i * 3 + 2]; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k], m = I[i * 4 + k] * 16; if (!w) continue; x += w * (F[m] * a + F[m + 4] * b + F[m + 8] * c + F[m + 12]); y += w * (F[m + 1] * a + F[m + 5] * b + F[m + 9] * c + F[m + 13]); z += w * (F[m + 2] * a + F[m + 6] * b + F[m + 10] * c + F[m + 14]); }
      const h = v[1] * x + v[5] * y + v[9] * z + v[13], d = v[2] * x + v[6] * y + v[10] * z + v[14]; if (d > s.z0 && d < s.z1) low = Math.max(low, s.y - h); } U.bpPress.value = low;
  }
  /** a level seat (or null): y, z0, z1, half width, in the space of `place` (a matrix in the figure's own space) */
  setSeat(s, place) { this.seat = s; const u = this.uniforms; if (s) { u.bpSeat.value.set(s.y, s.z0, s.z1, s.half); u.bpSeatInv.value.copy(place).invert(); } else u.bpSeat.value.set(-99, 0, 0, 0); }
}
const FORE = .5, quat = (M, i) => { const m = i * 16, a = M[m], b = M[m + 5], c = M[m + 10], t = a + b + c; let q; if (t > 0) { const k = Math.sqrt(t + 1) * 2; q = [(M[m + 6] - M[m + 9]) / k, (M[m + 8] - M[m + 2]) / k, (M[m + 1] - M[m + 4]) / k, k / 4]; } else if (a > b && a > c) { const k = Math.sqrt(1 + a - b - c) * 2; q = [k / 4, (M[m + 4] + M[m + 1]) / k, (M[m + 8] + M[m + 2]) / k, (M[m + 6] - M[m + 9]) / k]; } else if (b > c) { const k = Math.sqrt(1 + b - a - c) * 2; q = [(M[m + 4] + M[m + 1]) / k, k / 4, (M[m + 9] + M[m + 6]) / k, (M[m + 8] - M[m + 2]) / k]; } else { const k = Math.sqrt(1 + c - a - b) * 2; q = [(M[m + 8] + M[m + 2]) / k, (M[m + 9] + M[m + 6]) / k, k / 4, (M[m + 1] - M[m + 4]) / k]; } const l = Math.hypot(...q); return q.map(x => x / l); };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mir = (v) => [-v[0], v[1], v[2]], add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mulv = (M, i, v) => { const m = i * 16; return [M[m] * v[0] + M[m + 4] * v[1] + M[m + 8] * v[2], M[m + 1] * v[0] + M[m + 5] * v[1] + M[m + 9] * v[2], M[m + 2] * v[0] + M[m + 6] * v[1] + M[m + 10] * v[2]]; }, tmul = (M, i, v) => { const m = i * 16; return [M[m] * v[0] + M[m + 1] * v[1] + M[m + 2] * v[2], M[m + 4] * v[0] + M[m + 5] * v[1] + M[m + 6] * v[2], M[m + 8] * v[0] + M[m + 9] * v[1] + M[m + 10] * v[2]]; };
const get = (q, i) => [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]], put = (q, i, v) => { for (let k = 0; k < 4; k++) q[i * 4 + k] = v[k]; }, conj = (q) => [-q[0], -q[1], -q[2], q[3]], qz = (d) => [0, 0, Math.sin(d * .00872665), Math.cos(d * .00872665)];
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const minq = (a, b) => { const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + dot(a, b)], l = Math.hypot(...c) || 1; return c.map(x => x / l); };
const qmat = (q) => { const [x, y, z, w] = q; return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]; }, qrot = (q, v) => { const R = qmat(q); return [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]]; };
function inverse(A) { const n = A.length, M = A.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]); for (let c = 0; c < n; c++) { let p = c; for (let r = c; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c]; for (let k = 0; k < 2 * n; k++) M[c][k] /= d; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let k = 0; k < 2 * n; k++) M[r][k] -= f * M[c][k]; } } return M.map(r => r.slice(n)); }

export const glsl = (j) => /* glsl */`
in vec4 bpIx; in vec4 bpW; in vec4 bpIx2; in vec4 bpW2; in float bpAt;
uniform highp sampler2D bpBones; uniform highp sampler2D bpRec; uniform highp sampler2DArray bpMaps;
uniform float bpShape[${j.nshapes}]; uniform vec3 bpSoft[${j.regions.length}]; uniform vec2 bpBreath; uniform float bpContact;
uniform int bpLimbBone[${j.limbs.length}]; uniform vec3 bpLimbA[${j.limbs.length}]; uniform vec3 bpLimbAxis[${j.limbs.length}]; uniform vec3 bpLimbE1[${j.limbs.length}]; uniform vec3 bpLimbE2[${j.limbs.length}]; uniform float bpLimbLen[${j.limbs.length}];
uniform vec4 bpSeat; uniform mat4 bpSeatInv; uniform float bpPress; uniform vec2 bpArmUp;
vec4 bpR(int i) { return texelFetch(bpRec, ivec2(i % 4096, i / 4096), 0); }
mat4 bpBone(int i) { vec4 a = texelFetch(bpBones, ivec2(0, i), 0), b = texelFetch(bpBones, ivec2(1, i), 0), c = texelFetch(bpBones, ivec2(2, i), 0); return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
// how far limb k asks point p to make way, and where to
vec3 bpPush(vec3 p, int k) {
  mat4 B = bpBone(bpLimbBone[k]); vec3 q = (p - B[3].xyz) * mat3(B) - bpLimbA[k]; float s = dot(q, bpLimbAxis[k]), t = s / bpLimbLen[k]; if (t < -.03 || t > 1.03) return vec3(0.);
  vec3 r = q - bpLimbAxis[k] * s; float d = max(length(r), 1e-4), R = texture(bpMaps, vec3(atan(dot(r, bpLimbE2[k]), dot(r, bpLimbE1[k])) / 6.2831853 + ${(0.5 / 64).toFixed(6)}, t, float(k))).r; if (R < .008) return vec3(0.);
  float g = R - d, e = .003, h = g > e ? g : g < -e ? 0. : (g + e) * (g + e) / (4. * e); h = min(h, .05) * smoothstep(-.03, .03, t) * (1. - smoothstep(.97, 1.03, t)); return mat3(B) * (r / d) * h;
}
void bodyMove(inout vec3 p, inout vec3 n) {
  int o = int(bpAt + .5); vec4 a = bpR(o), b = bpR(o + 1), c = bpR(o + 2), rb = bpR(o + 3), be = bpR(o + 4), ri = bpR(o + 5), rw = bpR(o + 6); int part = int(a.w + .5); float cw = b.w;
  for (int k = 0, m = int(c.w + .5); k < m; k++) { vec4 d = bpR(o + 7 + 2 * k); float w = bpShape[int(d.w + .5)]; if (w != 0.) { p += w * d.xyz; n += w * bpR(o + 8 + 2 * k).xyz; } }
  p += bpBreath.x * rb.xyz + bpBreath.y * be.xyz; vec3 s = vec3(0.); for (int k = 0; k < 4; k++) if (rw[k] > 0.) s += bpSoft[int(ri[k] + .5)] * rw[k]; p += mat3(a.xyz, b.xyz, c.xyz) * s;
  mat4 B = bpBone(int(bpIx.x + .5)) * bpW.x; if (bpW.y > 0.) B += bpBone(int(bpIx.y + .5)) * bpW.y; if (bpW.z > 0.) B += bpBone(int(bpIx.z + .5)) * bpW.z; if (bpW.w > 0.) B += bpBone(int(bpIx.w + .5)) * bpW.w; if (bpW2.x > 0.) { for (int k = 0; k < 4; k++) if (bpW2[k] > 0.) B += bpBone(int(bpIx2[k] + .5)) * bpW2[k]; }
  bool left = p.x > 0.; p = (B * vec4(p, 1.)).xyz; n = normalize(mat3(B) * n);
  if (bpContact > 0. && cw > 0.) { int k0 = -1, k1 = -1; int sd = part % 2 == 1 ? 0 : 1;           // who may press on whom (limb numbers: upper arms 0 1, forearms 2 3, thighs 4 5, shins 6 7, chest 8, pelvis 9)
    if (part == 1 || part == 2) { k0 = 8; } else if (part == 3 || part == 4) { k0 = 8; k1 = 9; } else if (part == 5 || part == 6) { k0 = sd == 0 ? 5 : 4; k1 = 6 + sd; } else if (part == 7 || part == 8) { k0 = sd == 0 ? 7 : 6; k1 = 4 + sd; } else if (part == 9) { k0 = left ? 0 : 1; k1 = left ? 2 : 3; } else if (part == 10) { k0 = left ? 2 : 3; }
    vec3 m = vec3(0.); float au = left ? bpArmUp.x : bpArmUp.y; if (k0 >= 0) m += bpPush(p, k0) * (part < 3 || part == 9 ? au : 1.); if (k1 >= 0) m += bpPush(p, k1); m *= .52 * cw * bpContact; float l = length(m); if (l > 1e-6) { p += m; n = normalize(mix(n, -m / l, .5 * smoothstep(.0, .006, l))); } }
  if (bpPress > 0. && (part == 5 || part == 6 || part == 10)) { vec3 q = (bpSeatInv * vec4(p, 1.)).xyz; float in_ = smoothstep(bpSeat.y, bpSeat.y + .01, q.z) * (1. - smoothstep(bpSeat.z - .03, bpSeat.z, q.z)) * step(abs(q.x), bpSeat.w); float g = bpSeat.x - q.y, e = .004, h = (g > e ? g : g < -e ? 0. : (g + e) * (g + e) / (4. * e)) * in_; vec3 up = inverse(mat3(bpSeatInv)) * vec3(0., 1., 0.); vec3 side = n - up * dot(n, up); p += up * h + side * in_ * bpPress * .38 * exp(-abs(q.y + h - bpSeat.x - .012) / .022); }
}`;
/** The surface, worked out ONCE a frame into a small picture of floats (place and normal of every point, in the figure's own space); every pass that draws
 *  suit or skin only reads it. All meshes of json.parts lie one after another in it, each with the points of its far version first. */
export class Surface {
  constructor(live, geoOf) {
    const J = live.j.parts, W = this.w = 256; let n = 0; this.live = live; this.base = {}; const runs = []; for (const p of J) { this.base[p.mesh] = n; runs.push([n, p.far, p.n]); n += p.n; } this.n = n; const H = this.h = Math.ceil(n / W);
    this.rt = new THREE.WebGLRenderTarget(W, H, { count: 2, type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const all = (get, C, k) => { const o = new C(n * k); for (const p of J) o.set(get(p), this.base[p.mesh] * k); return o; }, A = live.a, half = (a, from) => { const o = new a.constructor(a.length / 2); for (let i = 0; i < o.length; i++) o[i] = a[(i >> 2) * 8 + from + (i & 3)]; return o; };
    const ix = all(p => A[p.mesh + '|ix'], Uint8Array, 8), w = all(p => A[p.mesh + '|w'], Uint16Array, 8), g = new THREE.BufferGeometry(), at = new Float32Array(n); at.set(all(p => A[p.mesh + '|at'], Uint32Array, 1));
    g.setAttribute('position', new THREE.BufferAttribute(all(p => geoOf(p.mesh).getAttribute('position').array, Float32Array, 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(all(p => geoOf(p.mesh).getAttribute('normal').array, Float32Array, 3), 3));
    g.setAttribute('bpIx', new THREE.BufferAttribute(half(ix, 0), 4)); g.setAttribute('bpIx2', new THREE.BufferAttribute(half(ix, 4), 4)); g.setAttribute('bpW', new THREE.BufferAttribute(half(w, 0), 4, true)); g.setAttribute('bpW2', new THREE.BufferAttribute(half(w, 4), 4, true)); g.setAttribute('bpAt', new THREE.BufferAttribute(at, 1));
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: live.uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: glsl(live.j) + `out vec3 vP; out vec3 vN; void main() { vec3 p = position, n = normal; bodyMove(p, n); vP = p; vN = n; gl_PointSize = 1.; gl_Position = vec4((float(gl_VertexID % ${W}) + .5) / ${W}. * 2. - 1., (float(gl_VertexID / ${W}) + .5) / ${H}. * 2. - 1., 0., 1.); }`,
      fragmentShader: 'layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; in vec3 vP; in vec3 vN; void main() { o0 = vec4(vP, 1.); o1 = vec4(vN, 0.); }' });
    // groups: near = all points; far = only the first points of each mesh; hidden meshes are not worked out
    this.runs = Object.fromEntries(J.map((p, i) => [p.mesh, runs[i]])); this.hidden = new Set(); this.pts = J.map(p => { const o = new THREE.Points(new THREE.BufferGeometry(), this.mat); for (const k in g.attributes) o.geometry.setAttribute(k, g.attributes[k]); o.frustumCulled = false; o.name = p.mesh; return o; });
    this.scene = new THREE.Scene(); this.scene.add(...this.pts); this.scene.matrixWorldAutoUpdate = false; this.cam = new THREE.Camera(); this.uniforms = { bpPos: { value: this.rt.textures[0] }, bpNrm: { value: this.rt.textures[1] } };
  }
  update(renderer, far = false) {
    for (const o of this.pts) { const [b, f, n] = this.runs[o.name]; o.visible = !this.hidden.has(o.name); o.geometry.setDrawRange(b, far ? f : n); }
    const o = renderer.getRenderTarget(), a = renderer.autoClear, sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; renderer.setRenderTarget(this.rt); renderer.render(this.scene, this.cam); renderer.setRenderTarget(o); renderer.autoClear = a; renderer.shadowMap.autoUpdate = sh;
  }
  dispose() { this.rt.dispose(); this.mat.dispose(); for (const p of this.pts) p.geometry.dispose(); this.live.bones.dispose(); this.live.rec.dispose(); this.live.maps.dispose(); }
}
/** puts a mesh's own stretch of the surface into its three.js material, on top of whatever the material already adds */
export function onSurface(mat, surf, name) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '', base = { value: surf.base[name] };
  mat.onBeforeCompile = function (s, r) {
    if (was) was.call(this, s, r); Object.assign(s.uniforms, surf.uniforms, surf.live.open, { bpBase: base }); s.fragmentShader = '#define CT_REST_N\nvarying vec3 vRestN, vNowN;\n' + s.fragmentShader; s.vertexShader = 'varying vec3 vRestN, vNowN; uniform vec2 bpOpen, bpPit; uniform highp sampler2D bpPos; uniform highp sampler2D bpNrm; uniform int bpBase;\n' + s.vertexShader;
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `ivec2 bpT = ivec2((gl_VertexID + bpBase) % ${surf.w}, (gl_VertexID + bpBase) / ${surf.w}); vec3 objectNormal = texelFetch(bpNrm, bpT, 0).xyz;`).replace('#include <begin_vertex>', 'vec3 transformed = texelFetch(bpPos, bpT, 0).xyz;').replace('#include <skinbase_vertex>', '').replace('#include <skinnormal_vertex>', '').replace('#include <skinning_vertex>', '');
    s.vertexShader = s.vertexShader.replace('vVisA = _visa; vVisB = _visb;', 'vRestN = normal; vNowN = objectNormal; float ctO = (position.x > 0. ? bpOpen.x : bpOpen.y) * smoothstep(.55, .85, abs(position.x) / bpPit.x) * smoothstep(bpPit.y - .38, bpPit.y - .28, position.y); vVisA = mix(_visa, vec4(1.7725, 1.535 * normal.yzx), ctO); vVisB = _visb * (1. - ctO);');
    if (!s.vertexShader.includes('bpT')) throw new Error('onSurface: the material has another vertex program');
  }; mat.customProgramCacheKey = () => key() + '|on-surface2'; mat.needsUpdate = true; return mat;
}
