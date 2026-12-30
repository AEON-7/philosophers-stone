// THE TWO MANUALS OF THE CONSOLE, for whoever may play it: twice all 88 keys in true size (a white key 23.5 mm), so that a hand spans what a hand spans.  They bend round the player like the old ones, low notes
// at his left.  Left and right of them cedar cheeks with six stops of gold, which are there to be looked at.  Four draws; a key goes down 9 mm at its front and glows a little.
//   const m = manuals(st, con, q, prf)       called by buildConsole (people.js); everything in the console's own space
//   m.press(row, k, on)   row 'lower' | 'upper', k: 0..87        m.update(dt)       m.still()
//   m.tip(row, k, out, along)     where a finger touches key k (console space); along: 0 the front edge .. 1 the back           m.dir(row, k, out)   from the player to the key, level
import { THREE } from '../common.js';
import { V, mesh, instanced, basis } from '../mystics-tools.js';
import { Profile, lathe, merge, box } from '../../../core/geo.js';
import { KEYS } from './plan.js';
import { glowing } from './instrument.js';

const PITCH = 0.0235, PH = Math.PI / 2, DOWN = 0.009, LONG = 0.15;
export const ROWS = { lower: { r: 0.96, y: 0.835 }, upper: { r: 1.12, y: 0.90 } };
/** The angle of key k in a row (a black one lies on the line between two whites). */
let w = 0; const AT = KEYS.map(k => k.black ? { black: true, w: w - 0.5 } : { black: false, w: w++ });
export const angleOf = (row, k) => PH + (AT[k].w - 25.5) * PITCH / ROWS[row].r;

export function manuals(st, con, q, prf) {
  const { L } = st, ink = L.get('ink', { roughness: 0.16 }), rows = {}, m4 = new THREE.Matrix4(), tilt = new THREE.Matrix4(), back = new THREE.Matrix4(), hinge = new THREE.Matrix4();
  const ivory = glowing(L.get('pearl', { color: 0x322d27, roughness: 0.58, glow: 0 })), ebony = glowing(L.get('ink', { roughness: 0.165 }));      // (their own: a material that glows by key is worn by keys only)
  const chamfer = (w, h, d, c) => { const b = box(w, h, d), p = b.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * c); p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * c * 0.6); } b.computeVertexNormals(); return b; };
  for (const [name, { r, y }] of Object.entries(ROWS)) {
    const place0 = KEYS.map((k, i) => { const a = angleOf(name, i), c = V(Math.cos(a), 0, Math.sin(a)); return basis(V(-Math.sin(a), 0, Math.cos(a)), V(0, 1, 0), c.clone().negate(), c.multiplyScalar(r + (k.black ? 0.026 : 0)).setY(y + (k.black ? 0.012 : 0))); }), slot = [];
    const set = (black, geo, mat) => { const list = KEYS.filter(k => k.black === black), im = instanced(geo, mat, list.map(k => place0[k.n]), { cast: false }), on = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1); on.setUsage(THREE.DynamicDrawUsage); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aOn', on); im.name = `${name} ${black ? 'blacks' : 'whites'}`; list.forEach((k, i) => { slot[k.n] = { im, i, on }; }); con.add(im); return im; };
    const ims = [set(false, chamfer(PITCH - 0.0012, 0.022, LONG, 0.0012), ivory), set(true, chamfer(0.0115, 0.022, 0.094, 0.0016), ebony)];
    rows[name] = { r, y, place0, slot, ims, down: new Float32Array(88), want: new Float32Array(88), lit: new Float32Array(88) };
  }
  // ---- what the upper manual stands on, a line of gold before each, and the cheeks beside them with their stops
  const gold = L.get('gold', { roughness: 0.42 }), wood = L.get('cedar', { color: 0x24130a, roughness: 0.36, bump: 0.02 }), half = r => 25.5 * PITCH / r + PITCH * 0.62 / r, cut = (pts, a) => lathe(pts, q ? 40 : 20, { a0: PH - a, a1: PH + a });
  con.add(mesh(cut([[1.196, 0.888, 0, true], [1.044, 0.888, 0, true], [1.040, 0.880, 0.2, true], [1.040, 0.838, 0.3, true]], half(1.12) + 0.002), ink, { cast: false }));
  con.add(mesh(merge([0.878, 1.0385].map((r, i) => cut([[r + 0.004, [0.832, 0.888][i], 0, true], [r - 0.003, [0.832, 0.888][i], 0, true], [r - 0.003, [0.822, 0.880][i], 0, true]], half(i ? 1.12 : 0.96)))), gold, { cast: false }));
  { const g = [], s = [], knob = (() => { const p = new Profile(0.0, 0.052, q ? 4 : 2); p.to(0.012, 0.050).to(0.0145, 0.044).to(0.012, 0.036).to(0.0055, 0.032).to(0.0055, 0); return lathe(p, q ? 14 : 8); })();
    for (const side of [-1, 1]) {
      const a0 = half(0.96) + 0.004, a1 = 1.12, arc = (pts) => lathe(pts, q ? 16 : 8, side > 0 ? { a0: PH + a0, a1: PH + a1 } : { a0: PH - a1, a1: PH - a0 }); g.push(arc([[1.19, 0.945, 0, true], [1.06, 0.918, 0.2, true], [0.885, 0.872, 0.2, true], [0.872, 0.862, 0.3, true], [0.872, 0.812, 0.3, true]]));
      { const a = PH + side * a0, c = V(Math.cos(a), 0, Math.sin(a)), n = V(-Math.sin(a) * -side, 0, Math.cos(a) * -side), P = (r, y) => c.clone().multiplyScalar(r).setY(y), pos = [], nor = [], pts = [P(0.872, 0.812), P(0.872, 0.862), P(0.885, 0.872), P(1.06, 0.918), P(1.19, 0.945), P(1.19, 0.812)]; for (let i = 1; i < pts.length - 1; i++) for (const p of (side > 0 ? [pts[0], pts[i + 1], pts[i]] : [pts[0], pts[i], pts[i + 1]])) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
        const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cap.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); cap.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.push(cap); }
      for (let i = 0; i < 6; i++) { const a = PH + side * (0.76 + (i % 3) * 0.075), r = i < 3 ? 1.115 : 1.02, k = i < 3 ? 0.930 : 0.906, c = V(Math.cos(a), 0, Math.sin(a)); s.push(basis(V(-Math.sin(a), 0, Math.cos(a)), V(0, 1, 0), c.clone().negate(), c.clone().multiplyScalar(r).setY(k), 1)); }
    }
    const sameKind = g.map(x => x.index ? x.toNonIndexed() : x).map(x => { const o = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) o.setAttribute(n, x.attributes[n] || new THREE.Float32BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2)); return o; }); con.add(mesh(merge(sameKind), wood, { cast: false }), instanced(knob, gold, s, { cast: false })); }
  const move = (R, k) => { const e = R.slot[k], d = R.down[k]; hinge.makeTranslation(0, 0, -LONG / 2); tilt.makeRotationX(d * DOWN / LONG); back.makeTranslation(0, 0, LONG / 2); e.im.setMatrixAt(e.i, m4.copy(R.place0[k]).multiply(hinge).multiply(tilt).multiply(back)); e.im.instanceMatrix.needsUpdate = true; e.on.array[e.i] = R.lit[k] * 0.34; e.on.needsUpdate = true; };
  const pressed = new Map(), surface = new THREE.Matrix4();
  return {
    rows: ROWS, pressed,
    press(row, k, on, level = 0.8) {
      const R = rows[row];
      if (!R?.slot || !Number.isInteger(k) || k < 0 || k >= 88) return;
      const id = `${row}:${k}`;
      R.want[k] = on ? 1 : 0;
      if (on) {
        R.lit[k] = Math.max(R.lit[k], 0.5 + 0.5 * level);
        pressed.set(id, { row, k, level });
      } else pressed.delete(id);
    },
    still() { pressed.clear(); for (const R of Object.values(rows)) { R.want.fill(0); for (let k = 0; k < 88; k++) if (R.down[k] || R.lit[k]) { R.down[k] = R.lit[k] = 0; move(R, k); } } },
    letAll() { pressed.clear(); for (const R of Object.values(rows)) R.want.fill(0); },
    update(dt) { const up = 1 - Math.exp(-dt * 26), dn = 1 - Math.exp(-dt * 60), out = Math.exp(-dt * 3.2); for (const R of Object.values(rows)) for (let k = 0; k < 88; k++) { const d = R.down[k], w = R.want[k]; let g = R.lit[k]; if (d === w && !g) continue; let n = d + (w - d) * (w > d ? dn : up); if (Math.abs(n - w) < 0.01) n = w; g = w ? Math.max(0.45, g * out) : g * out; if (g < 0.01) g = 0; R.down[k] = n; R.lit[k] = g; move(R, k); } },
    // The chamfered key starts at y=0, not its centre. Sample its rendered
    // top after hinge rotation, including the shorter black keys.
    tip(row, k, out = V(), along = 0.32) {
      const { im, i } = rows[row].slot[k];
      im.getMatrixAt(i, surface);
      return out.set(0, .022, (.5 - along) * (AT[k].black ? .094 : LONG)).applyMatrix4(surface);
    },
    /** Which key does a ray (o, d in the world) meet?  { row, k, level (nearer the front edge: louder), far } or null. */
    aim(o, d) {
      const inv = back.copy(con.matrixWorld).invert(), a = o.clone().applyMatrix4(inv), v = d.clone().transformDirection(inv); if (v.y > -1e-3) return null;
      for (const row of ['upper', 'lower']) { const R = ROWS[row]; for (const black of [true, false]) { const t = (R.y + 0.022 + (black ? 0.012 : 0) - a.y) / v.y, x = a.x + v.x * t, z = a.z + v.z * t, r = Math.hypot(x, z), f = (r - R.r + LONG / 2) / LONG; if (t < 0 || (black ? r < R.r - 0.021 || r > R.r + 0.073 : f < 0 || f > 1)) continue; const w = (Math.atan2(z, x) - PH) * R.r / PITCH + 25.5, k = AT.findIndex(q => q.black === black && Math.abs(q.w - w) < (black ? 0.26 : 0.5)); if (k >= 0) return { row, k, level: 0.95 - 0.45 * f, far: t }; } }
      return null;
    },
    dir(row, k, out = V()) { const a = angleOf(row, k); return out.set(Math.cos(a), 0, Math.sin(a)); },
  };
}
