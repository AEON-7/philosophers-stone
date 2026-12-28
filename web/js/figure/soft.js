// Softness: what makes a played clip look like a body.  No dependency (bones are anything with quaternion {x y z w} and matrixWorld.elements), nothing allocated while it runs,
// the same for a given time however it is cut into frames (30, 60, 120 a second, or the uneven steps of a film rig): every spring is solved exactly for a target that moves evenly
// between two frames, and what varies is a smooth function of the time lived, never of chance.  docs/FIGURE.md, "Softness".
//
//   const soft = createSoft({ bones, seed });      bones: Map or function, key ('upperarm01L') -> bone; made while she stands in her rest pose, arms hanging
//   ... { set }                                    this one person's own numbers instead of SOFT's (manner.soft; `turnIn` and `bent` exist only there: ARMS THAT STAND OFF, below)
//   each frame, in this order (figure.js):
//     motion.update(dt * soft.pace)            the clips: their weights eased (fadeStart / fadeAt), their keys read as curves (smoothKeys), no two steps quite the same length of time
//     soft.stand(dt, still, walking)           how far she stands or walks (0..1, eased here); soft.sway { x, z } metres, her frame: the slow shift of her weight, for the hips, BEFORE the feet are planted
//     feet, lean
//     soft.trunk(dt, frame)                    chest and neck answer her hips from below, breath, a lasting unevenness
//     attention (its own springs: eyes, head, neck, chest one after another), face
//     soft.arms(dt, frame)                     upper arm, elbow, wrist and fingers trail and settle; it writes turns only: the matrices are brought up to date by the caller,
//                                              and the hand guard comes after it and has the last word
//   frame: the object that places and turns her (its matrixWorld up to date).  soft.reset() after a jump;  soft.on = false: she is as she was;  dt 0: a held picture stays as it is
const PI2 = Math.PI * 2, D2R = Math.PI / 180;

// ------------------------------------------------------------------ keys read as curves
/** three.js reads a clip's keys along straight lines: the speed of every joint jumps at every key, thirty times a second. This reads the same keys along a curve through them (cubic,
 *  the slope at a key from its two neighbours), so that the speed is continuous too. A curve through every key turns a corner of one key a quarter harder than the straight lines did;
 *  EASE of a curve that only leans on the keys (a B-spline, which never overshoots) takes that away again: a key moves by a twelfth of its own bend, 0.2 degrees or 3 mm at the very most. In place: the track's interpolant is replaced. `loop`: the ends are neighbours of one another. */
const EASE = 0.5;
export function smoothKeys(track, size, loop = false) {
  const T = track.times, V = track.values, n = T.length, rot = size === 4;
  if (n < 3) return track;
  if (rot) for (let i = 4; i < V.length; i += 4) if (V[i] * V[i - 4] + V[i + 1] * V[i - 3] + V[i + 2] * V[i - 2] + V[i + 3] * V[i - 1] < 0) { V[i] = -V[i]; V[i + 1] = -V[i + 1]; V[i + 2] = -V[i + 2]; V[i + 3] = -V[i + 3]; }
  const flip = rot && loop && V[0] * V[(n - 1) * 4] + V[1] * V[(n - 1) * 4 + 1] + V[2] * V[(n - 1) * 4 + 2] + V[3] * V[(n - 1) * 4 + 3] < 0 ? -1 : 1, rate = (n - 1) / (T[n - 1] - T[0]);
  track.createInterpolant = (result) => ({
    resultBuffer: result || new V.constructor(size), settings: null,
    evaluate(t) {
      const out = this.resultBuffer;
      let i = Math.floor((t - T[0]) * rate); i = i < 0 ? 0 : i > n - 2 ? n - 2 : i;
      while (i > 0 && t < T[i]) i--; while (i < n - 2 && t >= T[i + 1]) i++;
      const h = T[i + 1] - T[i]; let u = (t - T[i]) / h; u = u < 0 ? 0 : u > 1 ? 1 : u;
      // the neighbours before and after; round the end of a loop they are the other end's (its last key is its first)
      let a = i - 1, b = i + 2, sa = 1, sb = 1, ha = h, hb = h;
      if (a < 0) { if (loop) { a = n - 2; sa = flip; ha = T[n - 1] - T[n - 2]; } else a = i; } else ha = T[i] - T[a];
      if (b > n - 1) { if (loop) { b = 1; sb = flip; hb = T[1] - T[0]; } else b = i + 1; } else hb = T[b] - T[i + 1];
      const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = 3 * u2 - 2 * u3, h11 = u3 - u2, ka = h10 * h / (ha + h), kb = h11 * h / (h + hb), v = 1 - u, c0 = EASE * v * v * v / 6, c3 = EASE * u3 / 6, c1 = EASE * (3 * u3 - 6 * u2 + 4) / 6, c2 = EASE - c0 - c1 - c3, ea = a === i ? 0 : 1, eb = b === i + 1 ? 0 : 1, o0 = i * size, oa = a * size, ob = b * size; let l = 0;
      for (let k = 0; k < size; k++) { const p = V[o0 + k], q = V[o0 + size + k], A = sa * V[oa + k], B = sb * V[ob + k];
        l += (out[k] = (1 - EASE) * (h00 * p + h01 * q + ka * (q - A) + kb * (B - p)) + c0 * (ea ? A : 2 * p - q) + c1 * p + c2 * q + c3 * (eb ? B : 2 * q - p)) ** 2; }
      if (rot) { l = 1 / Math.sqrt(l); out[0] *= l; out[1] *= l; out[2] *= l; out[3] *= l; }
      return out;
    },
  });
  return track;
}

// ------------------------------------------------------------------ weights without corners
/** A weight on its way: begun where it is, with the speed it has, and there at the end with none. All that fade together share the time, so their sum stays 1 whoever is interrupted. */
export function fadeStart(f, to, dur) { f.w0 = f.w; f.v0 = f.v; f.to = to; f.t = 0; f.dur = Math.max(1e-3, dur); return f; }
export function fadeAt(f, dt) {
  f.t += dt; const u = f.t / f.dur; if (u >= 1) { f.w = f.to; f.v = 0; return f.w; }
  const u2 = u * u, u3 = u2 * u, a = f.w0, b = f.v0 * f.dur, c = f.to; f.w = a + b * (u - 2 * u2 + u3) + (c - a) * (3 * u2 - 2 * u3); f.v = (b * (1 - 4 * u + 3 * u2) + (c - a) * 6 * (u - u2)) / f.dur; return f.w;
}
export const newFade = () => ({ w: 0, v: 0, w0: 0, v0: 0, to: 0, t: 0, dur: 1e-3 });

/** Critically damped toward a goal, solved exactly: s = { x, v }. It begins softly and ends softly (an exponential approach begins with a jerk). `om`: 63 % of the way after 2.15 / om s. */
export function follow(s, goal, om, dt) { const e = s.x - goal, c = s.v + om * e, k = Math.exp(-om * dt); s.x = goal + (e + c * dt) * k; s.v = (s.v - om * c * dt) * k; return s.x; }

// ------------------------------------------------------------------ the body
/** What is soft in her, and how much. Degrees, metres, turns a second. */
export const SOFT = {
  pace: 0.042,                      // no two steps the same: how far her tempo wanders either way
  brisk: [0.4, 0.04],               // a shorter stride is a little quicker, as people's are: by this share of what it is shorter, and at most this much
  sway: [0.011, 0.005],             // standing: her weight from side to side, and ahead
  answer: [0.5, 0.55],               // her shoulders tilt against her hips by this share; her neck gives this share of it back
  nod: [0.62, 0.3],                 // her chest gives as her weight comes down (radians for a change of 1 m/s up, and to the side)
  chest: [2.0, 0.5], neckLag: 13,
  breath: [0.45, 0.5, 0.24, 0.36],  // chest, shoulders (degrees); breaths a second standing, walking
  uneven: { tilt: 0.7, turn: 0.9, drop: 0.7, head: -0.8 },      // what is never quite even in anybody: a shoulder lower, a head a little to one side
  wander: { lean: 0.5, swing: 1.3, out: 0.7, elbow: 2.6, wrist: 2.2, finger: 2.4 },
  plumb: 0.85,                      // this share of her chest's own tilting is taken out of an arm that hangs
  hang: 0.4, arc: 2,                // an upper arm held out (more than 6 degrees; all of it from 14) this much nearer to her, and as they come forward round her rather than straight ahead (degrees for a level forearm). More, and they lean on the hand guard, which then jerks them
  carry: { back: [4.5, 2], near: 2.2 },     // while she walks: her arms this much further back (left, right: the recorded left hand stayed ahead of her) and nearer (degrees)
  ribs: 0.5,                       // and never nearer to her ribs than the clip has them by more than this (degrees)
  loose: 2.0,                       // her elbows this much less bent, while they hang
  arm: { f: 1.45, z: 0.6, g: 0.3, a: 0.55, most: 5 }, elbow: { f: 1.65, z: 0.5, g: 0.62, most: 9 }, wrist: { f: 2.2, z: 0.45, g: 0.6, most: 11 }, finger: { f: 2.7, z: 0.5, g: 0.55, most: 9 },
};

/** A damped spring that is left behind: s = { x, v, r } trails something whose own speed is `rate` over this step. Exact for a rate that is even within the step. */
function trail(s, rate, g, w, z, dt) {
  s.v -= g * (rate - s.r); s.r = rate;
  const wd = w * Math.sqrt(1 - z * z), k = Math.exp(-z * w * dt), c = Math.cos(wd * dt), n = Math.sin(wd * dt), b = (s.v + z * w * s.x) / wd, x = k * (s.x * c + b * n);
  s.v = k * (s.v * c - (s.x * w * w + z * w * s.v) / wd * n); s.x = x; return x;
}
const most = (x, m) => m * Math.tanh(x / m), step01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** a slow wandering between -1 and 1, smooth, never repeating, the same for a given time */
const wander = (t, k, f) => (Math.sin(PI2 * f * t + k * 2.399) + 0.7 * Math.sin(PI2 * f * 1.618 * t + k * 5.13 + 1) + 0.45 * Math.sin(PI2 * f * 2.414 * t + k * 7.77 + 2)) / 2.15;

/** q := (a turn of `t` radians about the world line (x, y, z), told in the parent's frame) * q */
function turn(b, x, y, z, t) {
  if (!b || !t) return; const p = b.parent.matrixWorld.elements, q = b.quaternion;
  let i = p[0] * x + p[1] * y + p[2] * z, j = p[4] * x + p[5] * y + p[6] * z, k = p[8] * x + p[9] * y + p[10] * z; const l = Math.sin(t / 2) / Math.sqrt(i * i + j * j + k * k); i *= l; j *= l; k *= l;
  const w = Math.cos(t / 2), X = q.x, Y = q.y, Z = q.z, W = q.w; q.set(w * X + i * W + j * Z - k * Y, w * Y - i * Z + j * W + k * X, w * Z + i * Y - j * X + k * W, w * W - i * X - j * Y - k * Z);
}
/** three small turns at once: about her line ahead, her left, and up */
function bend(b, F, roll, nod, yaw) { turn(b, F[8], F[9], F[10], roll); turn(b, F[0], F[1], F[2], nod); turn(b, 0, 1, 0, yaw); }
/** the turn from the axes kept in `was` to the bone's now, a second (world, radians); the axes are kept. The first time: nothing. */
function spin(was, e, dt, out) {
  let x = 0, y = 0, z = 0;
  for (let c = 0; c < 3; c++) { const o = c * 4, i = c * 3, a = was[i], b = was[i + 1], d = was[i + 2], l = 1 / Math.sqrt(e[o] * e[o] + e[o + 1] * e[o + 1] + e[o + 2] * e[o + 2]), A = e[o] * l, B = e[o + 1] * l, D = e[o + 2] * l; x += b * D - d * B; y += d * A - a * D; z += a * B - b * A; was[i] = A; was[i + 1] = B; was[i + 2] = D; }
  const k = 0.5 / dt; out[0] = x * k; out[1] = y * k; out[2] = z * k; return out;
}

export function createSoft({ bones, seed = 5, set = null } = {}) {
  const get = typeof bones === 'function' ? bones : (n) => bones.get(n) || null, V = (b) => { const e = b.matrixWorld.elements; return [e[12], e[13], e[14]]; }, S = set ? { ...SOFT, ...set } : SOFT, sp = () => ({ x: 0, v: 0, r: 0 });
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  /** a world direction, told in the bone's own frame (once, in the rest pose) */
  const own = (b, d) => { const e = b.matrixWorld.elements, k = 1 / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2]); return [0, 4, 8].map(o => (e[o] * d[0] + e[o + 1] * d[1] + e[o + 2] * d[2]) * k); };
  const root = get('root'), s1 = get('spine01'), s2 = get('spine02'), s3 = get('spine03'), n1 = get('neck01'), n2 = get('neck02'), n3 = get('neck03'), head = get('head');
  const fits = !!(root && s1 && s2 && s3 && head), arms = [];
  for (const s of ['L', 'R']) {
    const b = { sh: get('upperarm01' + s), el: get('lowerarm01' + s), wr: get('wrist' + s), cl: get('clavicle' + s), mid: get('upperarm02' + s) }; if (!fits || !b.sh || !b.el || !b.wr) continue;
    const u = unit(sub(V(b.el), V(b.sh))), left = [1, 0, 0], d = dot(left, u), hinge = unit([-left[0] + d * u[0], -left[1] + d * u[1], -left[2] + d * u[2]]);      // it bends her forearm ahead
    const fingers = []; let curl = [0, 0, 0];
    for (let f = 1; f <= 5; f++) { const c = [1, 2, 3].map(i => get(`finger${f}-${i}${s}`)); if (!c.every(Boolean)) continue; if (f > 2) { const k = cross(unit(sub(V(c[1]), V(c[0]))), unit(sub(V(c[2]), V(c[1])))); curl = [curl[0] + k[0], curl[1] + k[1], curl[2] + k[2]]; } fingers.push({ f, b: c, s: sp() }); }
    const hand = unit(sub(fingers.length ? V(fingers[Math.min(2, fingers.length - 1)].b[0]) : V(b.wr), V(b.el))); curl = Math.hypot(...curl) > 1e-3 ? unit(curl) : [0, 0, s === 'L' ? -1 : 1];
    arms.push({ ...b, sg: s === 'L' ? 1 : -1, k: s === 'L' ? 1 : 2, hinge: own(b.sh, hinge), curl: own(b.wr, curl), side: own(b.wr, unit(cross(curl, hand))), len: Math.hypot(...sub(V(b.wr), V(b.sh))), fingers, wE: new Float64Array(9), wW: new Float64Array(9), p: new Float64Array(3), fa: sp(), out: sp(), e: sp(), flex: sp(), dev: sp(), roll: 0, nod: 0, fresh: 2 });
  }
  const restTilt = fits ? own(root, [1, 0, 0]) : null, w = new Float64Array(3), a = new Float64Array(3), h = new Float64Array(3), D = D2R;
  const still = { x: 0, v: 0 }, walk = { x: 0, v: 0 }, way = { x: 0, v: 0 }, brisk = { x: 0, v: 0 }, tilt = { x: 0, v: 0 }, back = { x: 0, v: 0 }, nodBack = { x: 0, v: 0 }, nod = sp(), side = sp(), at = new Float64Array(3), was = new Float64Array(2); let t = 0, breath = 0, fresh = true;
  /** a bone's own direction d in the world -> out */
  const dir = (b, d, out) => { const e = b.matrixWorld.elements; out[0] = e[0] * d[0] + e[4] * d[1] + e[8] * d[2]; out[1] = e[1] * d[0] + e[5] * d[1] + e[9] * d[2]; out[2] = e[2] * d[0] + e[6] * d[1] + e[10] * d[2]; return out; };
  const far = (p, q) => { const e = p.matrixWorld.elements, f = q.matrixWorld.elements; return Math.hypot(e[12] - f[12], e[13] - f[13], e[14] - f[14]); };
  const api = {
    on: true, fits, set: S, chest: new Float64Array(9), sway: { x: 0, z: 0 }, pace: 1, get time() { return t; },
    reset() { fresh = true; },
    /** standing, at her even walk, on her way at all (0..1); her stride against the clip's */
    stand(dt, st = 1, wa = 0, on = wa, stride = 1) {
      if (!this.on || !fits) { this.pace = 1; this.sway.x = this.sway.z = 0; return; } if (!(dt > 0)) return;
      t += dt; const k = follow(still, st, st > still.x ? 0.7 : 3.2, dt)      /* (slowly in: her skirt comes to rest first) */; follow(walk, wa, 6, dt); follow(way, on, 4, dt); follow(brisk, wa > 0 ? Math.min(S.brisk[1], Math.max(0, S.brisk[0] * (1 - stride))) : 0, 4, dt); breath += dt * (S.breath[2] + (S.breath[3] - S.breath[2]) * walk.x);
      this.pace = 1 + S.pace * wander(t, seed, 0.31) * walk.x + brisk.x; this.sway.x = k * S.sway[0] * wander(t, seed + 1, 0.075); this.sway.z = k * S.sway[1] * wander(t, seed + 2, 0.11);
    },
    trunk(dt, frame) {
      if (!this.on || !fits) return; const F = frame.matrixWorld.elements, e = root.matrixWorld.elements, lx = F[0], ly = F[1], lz = F[2], fx = F[8], fy = F[9], fz = F[10];
      // how her hips tilt (toward her left +), and how they move
      dir(root, restTilt, a); const tl = -Math.asin(Math.max(-1, Math.min(1, a[1] / Math.hypot(a[0], a[1], a[2])))), x = e[12], y = e[13], z = e[14];
      if (fresh || Math.hypot(x - at[0], z - at[2]) > 0.35 || fx * was[0] + fz * was[1] < 0.8 || dt > 0.12) {      // (set down elsewhere, or turned by more than 37 degrees in one frame: not a movement)
        fresh = false; tilt.x = tl; back.x = nodBack.x = tilt.v = back.v = nodBack.v = 0; nod.x = nod.v = nod.r = side.x = side.v = side.r = 0; for (const A of arms) { A.fresh = 2; for (const s of [A.fa, A.out, A.e, A.flex, A.dev]) s.x = s.v = s.r = 0; for (const f of A.fingers) f.s.x = f.s.v = f.s.r = 0; } }
      else if (dt > 0) { follow(tilt, tl, 16, dt); const w0 = PI2 * S.chest[0]; trail(nod, (y - at[1]) / dt, S.nod[0], w0, S.chest[1], dt); trail(side, ((x - at[0]) * lx + (z - at[2]) * lz) / dt, S.nod[1], w0, S.chest[1], dt); }
      at[0] = x; at[1] = y; at[2] = z; was[0] = fx; was[1] = fz;
      // her chest: tilted against her hips a moment after them, giving as her weight comes down, breathing, and never quite even
      const T = most(-S.answer[0] * tilt.x, 3.5 * D) + most(side.x, 1.5 * D), U = S.uneven, B = Math.sin(PI2 * breath), wl = S.wander.lean, N = most(-nod.x, 2.5 * D);
      const ti = T + D * (U.tilt + wl * wander(t, seed + 3, 0.13)), no = N + D * (wl * wander(t, seed + 4, 0.17) - S.breath[0] * B), tu = D * (U.turn + wl * 1.6 * wander(t, seed + 5, 0.21));
      if (dt > 0) { follow(back, T, S.neckLag, dt); follow(nodBack, N, S.neckLag, dt); }
      bend(s3, F, -ti * .4, no * .4, tu * .4); bend(s2, F, -ti * .35, no * .35, tu * .35); bend(s1, F, -ti * .25, no * .25, tu * .25); s3.updateMatrixWorld(true);
      for (const A of arms) { const c = A.sg * D * (S.breath[1] * B * .8 - U.drop * A.sg * .5); turn(A.cl, fx, fy, fz, c); A.roll = c - ti; A.nod = no; }
      // her neck gives part of it back, later still, from below up: what is left passes through her like a wave
      const nt = S.answer[1] * back.x - D * (U.head - U.tilt), nn = -.75 * nodBack.x + D * S.breath[0] * B * .8, ny = -tu * .8;
      bend(n1, F, nt * .3, nn * .3, ny * .3); bend(n2, F, nt * .3, nn * .3, ny * .3); bend(n3, F, nt * .2, nn * .2, ny * .2); bend(head, F, nt * .2, nn * .2, ny * .2); s1.updateMatrixWorld(true);
    },
    arms(dt, frame) {
      if (!this.on || !fits) return; const F = frame.matrixWorld.elements, lx = F[0], ly = F[1], lz = F[2], fx = F[8], fy = F[9], fz = F[10], live = dt > 0, L = S.arm, E = S.elbow, R = S.wrist, G = S.finger, W = S.wander;
      if (live) spin(this.chest, s1.matrixWorld.elements, dt, w);
      for (let i = 0; i < arms.length; i++) {
        const A = arms[i], o = arms[1 - i], sg = A.sg, es = A.sh.matrixWorld.elements, ee = A.el.matrixWorld.elements, ew = A.wr.matrixWorld.elements;
        let ux = ee[12] - es[12], uy = ee[13] - es[13], uz = ee[14] - es[14], vx = ew[12] - ee[12], vy = ew[13] - ee[13], vz = ew[14] - ee[14]; const ul = 1 / Math.hypot(ux, uy, uz), vl = 1 / Math.hypot(vx, vy, vz); ux *= ul; uy *= ul; uz *= ul; vx *= vl; vy *= vl; vz *= vl;
        // near her head, her breast or her other hand her hand is doing something: there nothing is added. And only an arm that hangs is a pendulum
        const hold = step01((far(A.wr, head) - .28) / .25) * step01((far(A.wr, s1) - .2) / .15) * (o ? step01((far(A.wr, o.wr) - .16) / .2) : 1), hang = hold * step01((-uy - .6) / .33) * step01((-vy - .35) / .5), near = step01((sg * (ux * lx + uy * ly + uz * lz) - .1) / .15), curved = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy + uz * vz)));
        dir(A.sh, A.hinge, h); const hx = h[0], hy = h[1], hz = h[2]; dir(A.wr, A.curl, h); const cx = h[0], cy = h[1], cz = h[2]; dir(A.wr, A.side, h); const dx = h[0], dy = h[1], dz = h[2];
        if (live) {
          const p = A.p, qx = (es[12] - p[0]) / dt, qy = (es[14] - p[2]) / dt; p[0] = es[12]; p[2] = es[14];
          const k = hang * L.a / A.len, fa = -L.g * (w[0] * lx + w[1] * ly + w[2] * lz) + k * (qx * fx + qy * fz), ou = sg * (L.g * (w[0] * fx + w[1] * fy + w[2] * fz) + k * (qx * lx + qy * lz));
          spin(A.wE, ee, dt, a); const el = a[0] * hx + a[1] * hy + a[2] * hz; spin(A.wW, ew, dt, a); const cu = a[0] * cx + a[1] * cy + a[2] * cz, sd = a[0] * dx + a[1] * dy + a[2] * dz;
          if (A.fresh > 0) { A.fresh--; A.fa.r = fa; A.out.r = ou; A.e.r = el; A.flex.r = cu; A.dev.r = sd; for (const f of A.fingers) f.s.r = cu; }
          // what each trails is moved by all that is above it, the trailing of that included: so the movement runs down the arm
          trail(A.fa, fa, 1, PI2 * L.f, L.z, dt); trail(A.out, ou, 1, PI2 * L.f, L.z, dt); trail(A.e, el + A.fa.v, E.g, PI2 * E.f, E.z, dt);
          trail(A.flex, cu + A.e.v * (hx * cx + hy * cy + hz * cz), R.g, PI2 * R.f, R.z, dt); trail(A.dev, sd, R.g * .6, PI2 * R.f, R.z, dt); for (const f of A.fingers) trail(f.s, cu + A.flex.v, G.g, PI2 * G.f * (1.15 - .06 * f.f), G.z, dt);
        }
        // (what her chest and shoulder were tilted by does not tilt a hanging arm: it goes on hanging, or it would swing into her hip)
        const n = seed + 10 * A.k, go = hang * way.x * D, rb = S.ribs * D + go * S.carry.near, sf = hang * S.plumb * A.nod - go * S.carry.back[A.k - 1] + hold * most(A.fa.x, L.most * D) + hang * D * W.swing * wander(t, n, .29) * (.35 + .65 * walk.x), so = hold * most(A.out.x, L.most * .6 * D) - hang * (D * (near * (S.hang + S.arc * (vx * fx + vy * fy + vz * fz)) - W.out * wander(t, n + 4, .26)) + S.plumb * A.roll * sg) - go * near * S.carry.near, out = so > 0 ? so : -rb * Math.tanh(-so / rb);      // (in towards her ribs by no more than a hair: there is flesh there)
       
        let be = hold * (most(A.e.x, E.most * D) + D * W.elbow * wander(t, n + 1, .23) * (.4 + .6 * walk.x)) - hang * D * S.loose; const room = Math.max(.004, curved - .09); if (be < 0) be = -room * Math.tanh(-be / room);       // (opened, never past straight)
        turn(A.sh, -lx, -ly, -lz, sf); turn(A.sh, fx, fy, fz, sg * out); turn(A.el, hx, hy, hz, be);
        // ARMS THAT STAND OFF: a figure made with his arms out in a jacket as broad as he is cannot bring them in at the shoulder. Hanging, they are turned in about themselves and a
        // little more bent instead, as a man's are who stands at ease: his forearms then come down in front of him and not out to the sides (degrees; nothing without `turnIn`)
        if (S.turnIn) { const q = sg * hang * D * S.turnIn / 3; turn(A.el, hx, hy, hz, hang * D * (S.bent || 0)); turn(A.el, ux, uy, uz, q); if (A.mid) turn(A.mid, ux, uy, uz, q); turn(A.sh, ux, uy, uz, A.mid ? q : 2 * q); }
        const wf = hold * (most(A.flex.x, R.most * D) + D * W.wrist * wander(t, n + 2, .19)), wd = hold * most(A.dev.x, R.most * .5 * D); turn(A.wr, cx, cy, cz, wf); turn(A.wr, dx, dy, dz, wd);
        for (const f of A.fingers) { const c = hold * (most(f.s.x, G.most * D) + D * W.finger * wander(t, n + 3 + f.f * .37, .14)) * (f.f === 1 ? .3 : 1); if (f.f > 1) turn(f.b[0], cx, cy, cz, c * .45); turn(f.b[1], cx, cy, cz, c * .6); turn(f.b[2], cx, cy, cz, c * .35); }
      }
    },
  };
  return api;
}
