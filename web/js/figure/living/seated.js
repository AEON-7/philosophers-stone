// seated.js: a skirt on the temple's own cloth solver (figure/sheets.js, unchanged) that knows a seat, a train and two resting hands.
//   const help = new Seated({ bones, keyOf, contact, ...SECOND });     bones: Map keyOf(name) -> bone;  contact: her hand guard (contact.js), or null
//   const S = createSheets(help.desc(phys), { ..., nodes: help.nodes });    the file's physics with the seat's round bars added
//   help.take(S);                                            once, after createSheets
//   help.setSeat({ y, z0, z1, half }, matrixWorld)           as she walks up to it, at the latest a second BEFORE she sits: the train is drawn to one side, and
//                                                            the seat is solid to the cloth: top, front edge and sides. setSeat(null) when she has risen and leaves
//   help.before(S, dt)  S.update(dt, floorY)  help.after(S, dt)
// What it does: 1 the seat is 24 round bars in the solver, set so close and so far out that no edge of the real block looks through; what is caught inside
// is led out of the nearest face. 2 the train's points are drawn round her heels to one side, slowly, and lie there. 3 while her thighs lie level the
// skirt's memory of its standing shape is loosened, so that it falls as cloth. 4 resting hands are laid higher by what the cloth takes, and the cloth
// under palm and fingers is pressed flat below them, never above. Nothing here knows a character: lengths come from the file and her bones.
// Free strips (petals: seated.close, m) are not loosened when she sits but kept this near to their place on her lap, or they would slide off it.
// Cloth against cloth is order.js; how a cloth begins on her is laid.js.
import * as THREE from './three.js';
import { clamp, smooth, ringOf } from './mesh.js';
import { apart, Over, CLOAK } from './order.js';
const R1 = .020, R2 = .050, NONE = -500;                     // edge bars and face bars; where the seat waits when there is none
const v = new THREE.Vector3(), m4 = new THREE.Matrix4();

/** How a cloth is handled when she sits and where her hands lie on it. FIRST: the gown and the linen she was given first, exactly as they were approved.
 *  SECOND: every outfit whose file says format "ct-outfit-2". Its own needs stand in the file, in ct_outfit.seated: train, front, layers, over, mantle. */
export const FIRST = {
  lift: .017, liftBy: 0,          // m a resting hand is laid higher by; liftBy: the sooner it is there as she sits down (0: in step with her thighs)
  air: .0035,                     // m between a finger and the cloth
  palm: false,                    // the heel of the hand presses too
  ball: 0,                        // m a hand's round bar in the solver is raised on the lap: it is thicker than the hand, and would shove the cloth ahead of the fingers
  even: 0, ease: 0,               // how much a fold pushed up by a hand, or caught at the seat's rim, is smoothed
  hold: [.035, .02], keep: false, // she holds what lies this high over the seat and this far beyond its sides; keep: from where the seat has pressed it to
  corner: [4, .9],                // the cloth over the seat's edge: how often a frame, and how far, it is led out
  train: { from: 1.62, fan: .22, mid: .5, reach: .50 },      // where a train lies: the angle from behind her heels to the side, how it is spread, how far out (m)
};
export const SECOND = { lift: .020, liftBy: 2.5, air: .007, palm: true, ball: .045, even: .3, ease: .25, hold: [.02, -.06], keep: true, corner: [7, 1.1], train: { from: 1.51, fan: .22, mid: 0, reach: .50 } };

export class Seated {
  constructor({ bones, keyOf, contact = null, side = 1, front = null, train = null, layers = null, over = null, mantle = false, close = null, above = .035, ...how }) {
    const w = { ...FIRST, ...how }; Object.assign(this, w, { bones, keyOf, contact, side, front, train: { mid: 0, ...(train || w.train) }, layers, over: over && new Over(over), mantle, close, above, seat: null, solid: false, since: 0, w: 0, g: 0, stat: { pressed: 0, inside: 0, deep: 0 } });
    this.node = new THREE.Object3D(); this.node.name = 'gown_seat'; this.node.matrixAutoUpdate = false; this.node.matrixWorld.makeTranslation(0, NONE, 0);
    this.nodes = new Map(bones); this.nodes.set(keyOf('gown_seat'), this.node); const b = (n) => bones.get(keyOf(n)); this.leg = ['L', 'R'].map(s => [b('upperleg01.' + s), b('lowerleg01.' + s)]); this.feet = ['L', 'R'].map(s => b('foot.' + s)); this.root = b('root');
    this.rootFwd = v.set(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()).invert()).clone();                                  // her forward line, told in the bone (rest pose, facing +z of her own space)
    // the parts of a hand that press: every finger joint, the tips, the palm between wrist and knuckles
    this.hands = ['L', 'R'].map(s => {
      const P = [], w = b('wrist.' + s);
      for (let f = 1; f < 6; f++) {
        const j = [1, 2, 3].map(k => b(`finger${f}-${k}.${s}`)).filter(Boolean); j.forEach((q, i) => { P.push([q, 0, f === 1 ? .010 : .0085]); if (i === j.length - 1) P.push([q, .024, .0080]); else P.push([q, .5, .009, j[i + 1]]); });
        if (f > 1) for (const k of [.3, .55, .8]) P.push([w, k, .0135, j[0]]); if (f === 3 && this.palm) P.push([w, 0, .021, j[0]], [w, .12, .018, j[0]]);
      }
      return P.filter(p => p[0]);
    });
    this.pts = new Float64Array(this.hands[0].length * 5); this.lie = [0, 0];
    if (contact && contact.gownLift === undefined) { const was = contact.update; contact.gownLift = 0; contact.update = function (dt) { const m = this.margin; this.margin = m + this.gownLift; was.call(this, dt); this.margin = m; }; }
  }
  /** the file's physics with the seat's bars; the bars are placed when a seat is told */
  desc(phys) { const d = JSON.parse(JSON.stringify(phys)); for (let i = 0; i < 24; i++) d.colliders.push({ name: 'seat_' + i, group: 'gown_seat', bone: 'gown_seat', shape: 'capsule', offset: [0, 0, 0], tail: [0, .001, 0], radius: i < 5 ? R1 : R2 }); for (const s of d.sheets) s.colliders = [...s.colliders, 'gown_seat']; return d; }
  /** the sheets a file has brought: what of them is train (tw 0..1), what lies before her feet (fw 0..1), and their own softness, to go back to */
  take(api) {
    this.balls = this.ball ? api.colliders.filter(c => c.group === 'w_hands' && c.t).map(c => ({ c, o: c.o.clone(), t: c.t.clone(), b: c.bone })) : [];
    api.gown = api.sheets.filter(S => S.kind === 'cloth').map(S => {
      const n = S.nP, tw = new Float32Array(n), fw = new Float32Array(n), ang = new Float32Array(n), rad = new Float32Array(n), F = this.front, z0 = F ? F.z ?? .085 : 0; let lo = 9, top = -9; for (let i = 0; i < n; i++) { lo = Math.min(lo, S.base[i * 3 + 1]); top = Math.max(top, S.base[i * 3 + 1]); }
      for (let i = 0; i < n; i++) {
        const x = S.base[i * 3], y = S.base[i * 3 + 1], z = S.base[i * 3 + 2]; ang[i] = Math.atan2(x, -z); rad[i] = Math.hypot(x, z); tw[i] = smooth((lo + .36 - y) / .26) * smooth((1.75 - Math.abs(ang[i])) / .5);
        if (F) fw[i] = smooth(((F.high ?? .30) - (y - lo)) / .22) * smooth(((F.half ?? 1.15) - Math.abs(Math.atan2(x, z - z0))) / .35);
      }
      return { S, tw, fw, ang, rad, soft: Float64Array.from(S.soft.A), tether: S.tether, top };
    });
  }
  setSeat(seat, place) {
    if (!seat) { this.seat = null; this.solid = false; this.node.matrixWorld.makeTranslation(0, NONE, 0); this.fresh = true; return; }
    const same = this.seat && ['y', 'z0', 'z1', 'half'].every(k => this.seat[k] === seat[k]); this.place = place.clone(); this.inv = place.clone().invert(); if (!same) { this.seat = { ...seat }; this.solid = false; this.since = 0; this.shape = true; }
  }
  /** the bars of a seat: r1 along the front edge and the two sides of the top and the two front corners, r2 behind the faces */
  bars(api) {
    const { y, z0, z1, half: h } = this.seat, C = api.colliders.filter(c => c.group === 'gown_seat'), a = R1, b = R2, x1 = h - a, x2 = h - b, L = [[-x1, y - a, z1 - a, x1, y - a, z1 - a], [-x1, y - a, z0 + a, -x1, y - a, z1 - a], [x1, y - a, z0 + a, x1, y - a, z1 - a], [-x1, a, z1 - a, -x1, y - a, z1 - a], [x1, a, z1 - a, x1, y - a, z1 - a]];
    const nf = Math.max(1, Math.ceil((y - b - .03) / .057)), lines = []; for (let i = 0; i < nf; i++) lines.push([-x2, y - b - .03 - i * (y - b - .03) / nf, z1 - b, x2, y - b - .03 - i * (y - b - .03) / nf, z1 - b]);
    const d = z1 - z0 - 2 * b, nt = 5; for (let i = 0; i < nt; i++) lines.push([-x2, y - b, z1 - b - .025 - i * Math.min(.058, d / nt), x2, y - b, z1 - b - .025 - i * Math.min(.058, d / nt)]); for (const s of [-1, 1]) for (let i = 1; i < 4; i++) lines.push([s * x2, b, z1 - b - i * .058, s * x2, y - b, z1 - b - i * .058]);
    C.forEach((c, i) => { const q = i < 5 ? L[i] : lines[i - 5]; if (!q) { c.o.set(0, NONE, 0); c.t.set(0, NONE, 0); return; } c.o.set(q[0], q[1], q[2]); c.t.set(q[3], q[4], q[5]); });
  }
  /** how level the higher thigh lies: 0 she stands, 1 it lies flat */
  level() { return Math.max(...this.leg.map(([a, b]) => { const p = a.matrixWorld.elements, q = b.matrixWorld.elements, dx = q[12] - p[12], dy = q[13] - p[13], dz = q[14] - p[14]; return 1 - Math.abs(dy) / Math.hypot(dx, dy, dz); })); }
  /** where a point of the train should lie, from between her feet: [to her side, forward] */
  trainAt(G, i) {
    const T = this.train, sd = this.side, a = G.ang[i] * sd, go = smooth((a + .55) / .5), b = sd * (go * (T.from + T.fan * (a - T.mid)) + (1 - go) * Math.min(a, -1.35)), r = Math.min(G.rad[i], T.reach); this.lie[0] = Math.sin(b) * r; this.lie[1] = -Math.cos(b) * r + .03; return this.lie;
  }
  /** her feet: the middle between them */
  middle() { const [a, b] = this.feet.map(q => q.matrixWorld.elements); return [.5 * (a[12] + b[12]), .5 * (a[13] + b[13]), .5 * (a[14] + b[14])]; }
  before(api, dt) {
    this.w = smooth((this.level() - .30) / .45); const near = this.at(), up = 1 - Math.exp(-dt * 5); this.g += ((near ? 1 : 0) - this.g) * (near ? up : 1 - Math.exp(-dt * 2.2)); const loose = Math.max(this.w, this.g); if (this.contact) this.contact.gownLift = this.lift * (this.liftBy ? smooth(this.w * this.liftBy) : this.w);
    if (this.balls.length) this.raise();
    if (near) this.since += dt; if (this.fresh) { this.fresh = false; this.bump(api); } if (near && !this.solid && this.shape) { this.bars(api); this.shape = false; }
    if (this.layers && this.w < .5) for (const G of api.gown || []) apart(G, this.layers, this.fwd());
    for (const G of api.gown || []) {
      const S = G.S, A = S.soft.A; if (loose < .002) { if (G.was) { A.set(G.soft); S.tether = G.tether; G.was = false; } continue; } G.was = true; if (this.close !== null) { S.tether = G.tether + (this.close - G.tether) * smooth(loose * 1.6); awake(S); continue; } S.tether = G.tether + 1.1 * smooth(loose * 1.6);
      for (let s = 0; s < S.soft.n; s++) { const p = S.soft.P[s], far = smooth((G.top - .10 - S.base[p * 3 + 1]) / .18); A[s] = G.soft[s] * (1 + (60 * loose * loose + 4000 * this.w ** 4) * far); }          // the skirt forgets its standing shape, more the lower it hangs
      if (this.front && this.w > .02) { awake(S); this.spread(G, dt); }
      if (near) { awake(S); this.draw(G, dt); if (this.train.flat) this.flatten(G, dt); }
    }
  }
  /** a hand's round bar lies as high over the lap as the hand itself */
  raise() {
    const f = this.fwd(); let ty = 0, tr = 0; for (const [a, b] of this.leg) { const p = a.matrixWorld.elements, q = b.matrixWorld.elements; ty += q[13] - p[13]; tr += (q[12] - p[12]) * f[0] + (q[14] - p[14]) * f[1]; }
    const l = Math.hypot(ty, tr) || 1, d = this.ball * smooth(this.w * 4), x = -ty / l * f[0] * d, y = tr / l * d, z = -ty / l * f[1] * d; for (const { c, o, t, b } of this.balls) { const e = b.matrixWorld.elements; v.set(e[0] * x + e[1] * y + e[2] * z, e[4] * x + e[5] * y + e[6] * z, e[8] * x + e[9] * y + e[10] * z); c.o.copy(o).add(v); c.t.copy(t).add(v); }
  }
  /** the train is drawn round her heels to one side, slowly, and never under the seat */
  draw(G, dt) {
    const S = G.S, x = S.x, V = S.v, Ie = this.inv.elements, Pe = this.place.elements, [fx, fz] = this.fwd(), [cx, , cz] = this.middle(), k8 = 1 - Math.exp(-9 * dt), late = smooth(this.since / .5) * (1 - smooth((this.w - .35) / .3));
    for (let i = 0; i < S.nP; i++) {
      const t = G.tw[i] * late; if (t < .02) continue; const [sx, sz] = this.trainAt(G, i), j = i * 3; let tx = cx + sx * fz + sz * fx, tz = cz - sx * fx + sz * fz;
      const lz = Ie[2] * tx + Ie[6] * x[j + 1] + Ie[10] * tz + Ie[14], lack = this.seat.z1 + .012 - lz; if (lack > 0) { tx += Pe[8] * lack; tz += Pe[10] * lack; }
      const ux = (tx - x[j]) * 4.5, uz = (tz - x[j + 2]) * 4.5, l = Math.hypot(ux, uz), c = l > 1.05 ? 1.05 / l : 1; V[j] += (ux * c - V[j]) * k8 * t; V[j + 2] += (uz * c - V[j + 2]) * k8 * t;
    }
  }
  /** a heavy train settles on the floor in low ripples (train.flat: m): it does not stand up in a roll */
  flatten(G, dt) {
    const S = G.S, x = S.x, V = S.v, floor = this.floorY || 0, on = smooth(this.since / .8), M = this.train.flat, k8 = 1 - Math.exp(-9 * dt);
    for (let i = 0; i < S.nP; i++) { const t = G.tw[i] * on; if (t < .3 || S.w[i] === 0) continue; const j = i * 3, yt = floor + .014 + M * (.5 + .5 * Math.sin(G.ang[i] * 7 + G.rad[i] * 5)), y = x[j + 1]; if (y > yt) V[j + 1] += (Math.max((yt - y) * 5, -1.1) - V[j + 1]) * k8 * smooth((t - .3) / .5); }
  }
  /** the front of a wide skirt is laid open before her feet while she sits down, and stays there: what is embroidered on it can be seen */
  spread(G, dt) {
    const S = G.S, x = S.x, V = S.v, F = this.front, [fx, fz] = this.fwd(), [cx, , cz] = this.middle(), on = smooth(this.w * 2.2), k8 = 1 - Math.exp(-10 * dt), { reach = .30, wide = .85, slope = .55, bow = 1.1 } = F, floor = this.floorY || 0; let lead = 0; for (const q of this.feet) lead = Math.max(lead, (q.matrixWorld.elements[12] - cx) * fx + (q.matrixWorld.elements[14] - cz) * fz);
    for (let i = 0; i < S.nP; i++) {
      const t = G.fw[i] * on; if (t < .02 || S.w[i] === 0) continue; const j = i * 3, side = S.base[j] * wide, by = S.base[j + 1] - floor, go = lead + reach - slope * Math.max(by, 0) - bow * side * side, dx = x[j] - cx, dz = x[j + 2] - cz, a = dx * fx + dz * fz, b = dx * fz - dz * fx;
      const ua = clamp((go - a) * 5, a < go ? 0 : -.5, .9), ub = clamp((side - b) * 4, -.6, .6), vx = ua * fx + ub * fz, vz = ua * fz - ub * fx; V[j] += (vx - V[j]) * k8 * t; V[j + 2] += (vz - V[j + 2]) * k8 * t;
    }
  }
  /** she stands before the seat or sits on it: her feet within a step of its front edge */
  at() { if (!this.seat) return false; const e = this.inv.elements, [x, y, z] = this.middle(), lx = e[0] * x + e[4] * y + e[8] * z + e[12], lz = e[2] * x + e[6] * y + e[10] * z + e[14]; return Math.abs(lx) < this.seat.half + .25 && lz - this.seat.z1 < .34 && lz > this.seat.z0; }
  /** her forward line on the floor */
  fwd() { const e = this.root.matrixWorld.elements, r = this.rootFwd, x = e[0] * r.x + e[4] * r.y + e[8] * r.z, z = e[2] * r.x + e[6] * r.y + e[10] * r.z, l = Math.hypot(x, z) || 1; return [x / l, z / l]; }
  after(api, dt) {
    let inside = 0; this.stat.pressed = 0;
    for (const G of api.gown || []) {
      const S = G.S; this.moved = this.moved && this.moved.length >= S.nP ? this.moved.fill(0) : new Uint8Array(S.nP); let any = false;
      if (this.seat && this.solid) this.sitOn(G);
      if (this.seat) { inside += this.out(S, dt); if (this.keep && G.held && this.w > .9) { const { on, at } = G.held; for (let i = 0, j = 0; i < S.nP; i++, j += 3) if (on[i]) { at[j] = S.x[j]; at[j + 1] = S.x[j + 1]; at[j + 2] = S.x[j + 2]; } } any = this.any || this.w > .9; }
      if (this.over && S.name === CLOAK && this.over.keep(api, this.moved)) any = true;
      if (this.press(S, this.even > 0)) { any = true; if (this.even && this.w > .02) this.press(S, false); }          // (smoothing lifts a little of it into the hand again: pressed once more)
      if (any) this.redraw(S);
    }
    if (this.seat && !this.solid && (inside === 0 || this.since > 1.3)) { this.solid = true; this.node.matrixWorld.copy(this.place); this.fresh = true; } this.stat.inside = inside;
  }
  /** colliders put in their place without a sweep from where they were */
  bump(api) { api.update(0, this.floorY); }
  /** she sits on the cloth: what lies between her and the seat, and over its front edge, is held by her weight and does not creep out sideways */
  sitOn(G) {
    const S = G.S, x = S.x; G.held = G.held || { on: new Uint8Array(S.nP), at: new Float64Array(S.nP * 3) }; const { on, at } = G.held, [high, beyond] = this.hold; if (this.w < .92) { if (this.w < .7) on.fill(0); return; }
    const e = this.inv.elements, { y, z0, z1, half } = this.seat; for (let i = 0; i < S.nP; i++) { if (S.w[i] === 0) continue; const j = i * 3, a = x[j], b = x[j + 1], c = x[j + 2];
      if (!on[i]) { const ly = e[1] * a + e[5] * b + e[9] * c + e[13]; if (ly > y + high || ly < y - .16) continue; const lx = e[0] * a + e[4] * b + e[8] * c + e[12], lz = e[2] * a + e[6] * b + e[10] * c + e[14]; if (Math.abs(lx) > half + beyond || lz < z0 || lz > z1 + .04) continue; on[i] = 1; at[j] = a; at[j + 1] = b; at[j + 2] = c; continue; }
      const dx = a - at[j], dy = b - at[j + 1], dz = c - at[j + 2]; if (dx * dx + dy * dy + dz * dz > .0036) { on[i] = 0; continue; } const k = .06; x[j] = at[j] += dx * k * .2; x[j + 1] = at[j + 1] += dy * k; x[j + 2] = at[j + 2] += dz * k * .2; S.v[j] *= .1; S.v[j + 1] *= .1; S.v[j + 2] *= .1; this.moved[i] = 1; }
  }
  /** what is inside the block is led out of its nearest free face: at once when little, at 1.2 m/s when deep */
  out(S, dt) {
    const e = this.inv.elements, q = this.place.elements, { y, z0, z1, half } = this.seat, x = S.x, r = .026, r0 = .006, rr = .018, B = (t) => Math.exp(-t * t / .0016); let n = 0, any = false; const step = this.solid ? 9 : 1.2 * dt;
    for (let i = 0; i < S.nP; i++) { if (S.w[i] === 0) continue; const j = i * 3, a = x[j], b = x[j + 1], c = x[j + 2], ly = e[1] * a + e[5] * b + e[9] * c + e[13]; if (ly > y + r) continue; const lx = e[0] * a + e[4] * b + e[8] * c + e[12]; if (Math.abs(lx) > half + r) continue; const lz = e[2] * a + e[6] * b + e[10] * c + e[14]; if (lz > z1 + r || lz < z0 - r) continue;
      const a_ = Math.abs(lx) - half, b_ = ly - y, c_ = lz - z1, Ba = B(a_), Bb = B(b_), Bc = Math.max(B(c_), B(z0 - lz)), df = r0 + rr * Math.max(Ba, Bb) - c_, dt_ = r0 + rr * Math.max(Ba, Bc) - b_, ds = r0 + rr * Math.max(Bb, Bc) - a_; if (df <= 0 || dt_ <= 0 || ds <= 0) continue; if (b_ < 0 && c_ < 0 && a_ < 0) n++; this.moved[i] = 1; any = true;
      let ox = lx, oy = ly, oz = lz; if (df <= dt_ && df <= ds) oz += Math.min(df, step); else if (dt_ <= ds && dt_ < .2) oy += Math.min(dt_, step); else ox += Math.sign(lx || 1) * Math.min(ds, step);
      x[j] = q[0] * ox + q[4] * oy + q[8] * oz + q[12]; x[j + 1] = q[1] * ox + q[5] * oy + q[9] * oz + q[13]; x[j + 2] = q[2] * ox + q[6] * oy + q[10] * oz + q[14]; }
    if (this.solid) { if (this.ease && this.w > .25) this.smoothRim(S, e); this.span(S, e, q); } this.any = any || this.spanned > 0; return n;
  }
  /** cloth that is caught between her and the seat's rim lies down smooth: near the rim every point goes a little toward the middle of its neighbours */
  smoothRim(S, e) {
    const { y, z0, z1, half } = this.seat, x = S.x, R = ringOf(S), L = this.rimList || (this.rimList = []), k0 = this.ease * smooth((this.w - .25) / .4); L.length = 0;
    for (let i = 0; i < S.nP; i++) { if (S.w[i] === 0) continue; const j = i * 3, a = x[j], b = x[j + 1], c = x[j + 2], ly = e[1] * a + e[5] * b + e[9] * c + e[13] - y; if (ly > .07 || ly < -.14) continue; const lx = Math.abs(e[0] * a + e[4] * b + e[8] * c + e[12]) - half, lz = e[2] * a + e[6] * b + e[10] * c + e[14]; if (lx > .10 || lx < -.17 || lz < z0 || lz > z1 + .06) continue;
      const n = R[i]; let p = 0, q = 0, r = 0; for (const o of n) { p += x[o * 3]; q += x[o * 3 + 1]; r += x[o * 3 + 2]; } const k = k0 * smooth((ly + .14) / .06) * smooth((.07 - ly) / .03) * smooth((lx + .17) / .05); L.push(j, (p / n.length - a) * k, (q / n.length - b) * k, (r / n.length - c) * k); }
    this.shift(x, L);
  }
  shift(x, L) { for (let q = 0; q < L.length; q += 4) { const j = L[q]; x[j] += L[q + 1]; x[j + 1] += L[q + 2]; x[j + 2] += L[q + 3]; this.moved[j / 3] = 1; } }
  /** cloth that spans the seat's edge from the top to the front would cut the corner: both ends of such an edge are led out a little more */
  span(S, e, q) {
    const { y, z0, z1, half } = this.seat, [times, far] = this.corner, x = S.x, tri = S.tri, loc = this.loc && this.loc.length >= S.nP * 3 ? this.loc : (this.loc = new Float64Array(S.nP * 3)), M = .06; let tot = 0; if (!this.nr || this.nr.length < S.nP) { this.nr = new Uint8Array(S.nP); this.list = new Int32Array(tri.length); }
    const nr = this.nr; for (let i = 0, j = 0; i < S.nP; i++, j += 3) { const a = x[j], b = x[j + 1], c = x[j + 2], lx = loc[j] = e[0] * a + e[4] * b + e[8] * c + e[12], ly = loc[j + 1] = e[1] * a + e[5] * b + e[9] * c + e[13], lz = loc[j + 2] = e[2] * a + e[6] * b + e[10] * c + e[14]; nr[i] = ly < y + M && lz < z1 + M && lz > z0 - M && Math.abs(lx) < half + M ? 1 : 0; }
    let nl = 0; if (this.list.length < tri.length) this.list = new Int32Array(tri.length); const list = this.list; for (let t = 0; t < tri.length; t += 3) if (nr[tri[t]] + nr[tri[t + 1]] + nr[tri[t + 2]] > 1) list[nl++] = t;
    const put = (j) => { const a = loc[j], b = loc[j + 1], c = loc[j + 2]; x[j] = q[0] * a + q[4] * b + q[8] * c + q[12]; x[j + 1] = q[1] * a + q[5] * b + q[9] * c + q[13]; x[j + 2] = q[2] * a + q[6] * b + q[10] * c + q[14]; }, W3 = [[.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.34, .33, .33]];
    for (let it = 0; it < times; it++) { let n = 0;
      for (let l = 0; l < nl; l++) { const t = list[l], A = tri[t] * 3, B = tri[t + 1] * 3, C = tri[t + 2] * 3; if (Math.min(loc[A + 1], loc[B + 1], loc[C + 1]) > y || Math.min(loc[A + 2], loc[B + 2], loc[C + 2]) > z1) continue;
        for (const w of W3) { const mx = w[0] * loc[A] + w[1] * loc[B] + w[2] * loc[C], my = w[0] * loc[A + 1] + w[1] * loc[B + 1] + w[2] * loc[C + 1], mz = w[0] * loc[A + 2] + w[1] * loc[B + 2] + w[2] * loc[C + 2], df = z1 + .001 - mz, du = y + .001 - my, ds = half + .001 - Math.abs(mx); if (df <= 0 || du <= 0 || ds <= 0 || mz < z0) continue; n++;
          const d = Math.min(df, du, ds), k = d === df ? 2 : d === du ? 1 : 0, sg = k ? 1 : Math.sign(mx || 1); [A, B, C].forEach((j, i) => { if (w[i] > 0 && S.w[j / 3] > 0) { loc[j + k] += sg * d * far; put(j); this.moved[j / 3] = 1; } }); } }
      tot += n; if (!n) break; }
    this.spanned = tot;
  }
  /** the cloth under a resting hand lies flat below it: measured along the line that stands out of her thighs (from hip to hand while she stands, up when she sits), no point
   *  of it stands further out than the underside of the nearest finger; a little hollow is left round the hand. evenly: the fold a sliding hand has pushed up is smoothed too */
  press(S, evenly) {
    const Q = this.pts, x = S.x, V = S.v, f = this.fwd(), top_ = smooth((this.w - .02) / .30); let any = 0, tx = 0, ty = 0, tz = 0; for (const [a, b] of this.leg) { const p = a.matrixWorld.elements, q = b.matrixWorld.elements, l = Math.hypot(q[12] - p[12], q[13] - p[13], q[14] - p[14]); tx += (q[12] - p[12]) / l; ty += (q[13] - p[13]) / l; tz += (q[14] - p[14]) / l; }
    const run = tx * f[0] + tz * f[1], L = Math.hypot(run, ty) || 1, vy = run / L, vf = -ty / L; let side = 0;
    for (const H of this.hands) { const hj = this.leg[side++][0].matrixWorld.elements, kn = H[H.length >> 1][0].matrixWorld.elements; let hx = kn[12] - hj[12], hz = kn[14] - hj[14]; const hl = Math.hypot(hx, hz) || 1; let ux = f[0] * vf * top_ + hx / hl * (1 - top_), uy = vy * top_, uz = f[1] * vf * top_ + hz / hl * (1 - top_); const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const hip = hj[12] * ux + hj[13] * uy + hj[14] * uz; let low = 9e9, x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9, z0 = 9e9, z1 = -9e9; const n = H.length;
      for (let k = 0; k < n; k++) { const [b, t, r, to] = H[k], e = b.matrixWorld.elements, o = k * 5; let px = e[12], py = e[13], pz = e[14]; if (to) { const g = to.matrixWorld.elements; px += (g[12] - px) * t; py += (g[13] - py) * t; pz += (g[14] - pz) * t; } else if (t) { const g = H[k - 1][3] ? H[k - 2][0].matrixWorld.elements : e, g0 = H[k - 3] ? H[k - 3][0].matrixWorld.elements : g, dx = px - g0[12], dy = py - g0[13], dz = pz - g0[14], l = Math.hypot(dx, dy, dz) || 1; px += dx / l * t; py += dy / l * t; pz += dz / l * t; }
        const h = px * ux + py * uy + pz * uz; Q[o] = px - ux * h; Q[o + 1] = py - uy * h; Q[o + 2] = pz - uz * h; Q[o + 3] = r + .030; Q[o + 4] = h - r - this.air; low = Math.min(low, Q[o + 4]); if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; if (pz < z0) z0 = pz; if (pz > z1) z1 = pz; }
      if (low < hip) continue; const M = .10; x0 -= M; x1 += M; y0 -= M; y1 += M; z0 -= M; z1 += M;
      for (let i = 0; i < S.nP; i++) { if (S.w[i] === 0) continue; const j = i * 3, px = x[j], py = x[j + 1], pz = x[j + 2]; if (px < x0 || px > x1 || py < y0 || py > y1 || pz < z0 || pz > z1) continue; const h = px * ux + py * uy + pz * uz; if (h < low) continue; const ax = px - ux * h, ay = py - uy * h, az = pz - uz * h; let top = 9e9;
        for (let k = 0; k < n; k++) { const o = k * 5, dx = ax - Q[o], dy = ay - Q[o + 1], dz = az - Q[o + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) - Q[o + 3]; if (d > .05) continue; const t = Q[o + 4] + (d > 0 ? d * .7 + d * d * 6 : 0); if (t < top) top = t; }
        const c = h - top; if (c > 0 && c < this.above + .055 * top_) { x[j] -= ux * c; x[j + 1] -= uy * c; x[j + 2] -= uz * c; const s = V[j] * ux + V[j + 1] * uy + V[j + 2] * uz; if (s > 0) { V[j] -= s * ux; V[j + 1] -= s * uy; V[j + 2] -= s * uz; } this.moved[i] = 1; any++; } }
      if (evenly && top_ > .02) this.smoothLap(S, H, [ux, uy, uz], top_, [x0, x1, y0, y1, z0, z1]); }
    this.stat.pressed += any; return any > 0;
  }
  /** a hand that slides over the lap pushes the cloth together: round the hand every point goes a little toward the middle of its neighbours, along the lap only, so that no fold stays */
  smoothLap(S, H, [ux, uy, uz], top_, [x0, x1, y0, y1, z0, z1]) {
    const x = S.x, R = ringOf(S), L = this.lapList || (this.lapList = []), w = this.w > .9 ? this.even : this.even * 2, cx = .5 * (x0 + x1), cz = .5 * (z0 + z1), rx = .5 * (x1 - x0), rz = .5 * (z1 - z0), hip = H[H.length >> 1][0].matrixWorld.elements, h0 = hip[12] * ux + hip[13] * uy + hip[14] * uz; L.length = 0;
    for (let i = 0; i < S.nP; i++) { if (S.w[i] === 0) continue; const j = i * 3; if (x[j] < x0 || x[j] > x1 || x[j + 1] < y0 - .05 || x[j + 1] > y1 || x[j + 2] < z0 || x[j + 2] > z1 || h0 - (x[j] * ux + x[j + 1] * uy + x[j + 2] * uz) > .09) continue;
      const n = R[i]; let a = 0, b = 0, c = 0; for (const q of n) { a += x[q * 3]; b += x[q * 3 + 1]; c += x[q * 3 + 2]; } const g = Math.max(Math.abs(x[j] - cx) / rx, Math.abs(x[j + 2] - cz) / rz), k = w * top_ * smooth((1 - g) / .35); a = (a / n.length - x[j]) * k; b = (b / n.length - x[j + 1]) * k; c = (c / n.length - x[j + 2]) * k; const d = a * ux + b * uy + c * uz; L.push(j, a - d * ux, b - d * uy, c - d * uz); }
    this.shift(x, L);
  }
  /** the drawn copy again, only where points were moved and beside them */
  redraw(S) {
    const { x, tri, nw, r2p, nV } = S, mv = this.moved, near = this.nearP && this.nearP.length >= S.nP ? this.nearP.fill(0) : (this.nearP = new Uint8Array(S.nP)); const T = tri.length; for (let t = 0; t < T; t += 3) if (mv[tri[t]] || mv[tri[t + 1]] || mv[tri[t + 2]]) near[tri[t]] = near[tri[t + 1]] = near[tri[t + 2]] = 1;
    for (let i = 0; i < S.nP; i++) if (near[i]) { nw[i * 3] = nw[i * 3 + 1] = nw[i * 3 + 2] = 0; }
    for (let t = 0; t < T; t += 3) { const a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (!(near[a] || near[b] || near[c])) continue; const i = a * 3, j = b * 3, k = c * 3, ux = x[j] - x[i], uy = x[j + 1] - x[i + 1], uz = x[j + 2] - x[i + 2], wx = x[k] - x[i], wy = x[k + 1] - x[i + 1], wz = x[k + 2] - x[i + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; for (const p of [a, b, c]) if (near[p]) { nw[p * 3] += nx; nw[p * 3 + 1] += ny; nw[p * 3 + 2] += nz; } }
    for (let i = 0; i < S.nP; i++) if (near[i]) { const j = i * 3, l = Math.hypot(nw[j], nw[j + 1], nw[j + 2]) || 1; nw[j] /= l; nw[j + 1] /= l; nw[j + 2] /= l; }
    m4.copy(S.draw.parent.matrixWorld).invert(); const e = m4.elements, P = S.gPos.array, N = S.gNrm.array; for (let q = 0; q < nV; q++) { const p = r2p[q]; if (!near[p]) continue; const j = p * 3, o = q * 3, a = x[j], b = x[j + 1], c = x[j + 2], f = nw[j], g = nw[j + 1], h = nw[j + 2]; P[o] = e[0] * a + e[4] * b + e[8] * c + e[12]; P[o + 1] = e[1] * a + e[5] * b + e[9] * c + e[13]; P[o + 2] = e[2] * a + e[6] * b + e[10] * c + e[14]; N[o] = e[0] * f + e[4] * g + e[8] * h; N[o + 1] = e[1] * f + e[5] * g + e[9] * h; N[o + 2] = e[2] * f + e[6] * g + e[10] * h; } S.gPos.needsUpdate = S.gNrm.needsUpdate = true;
  }
}
/** a cloth that has come to rest, or was about to, is taken up again */
function awake(S) { if (S.asleep || S.quiet) { S.asleep = false; S.quiet = false; } S.quietFor = 0; }
