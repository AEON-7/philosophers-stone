// The tower and the net of the vault, as in the concept view (../tesla-parts.js), with as many facets as the machine can carry (q: 0 low, 1 medium, 2 high).
import { THREE } from '../common.js';
import { V, lerp, sstep, tube, bar, done, vaultPoint, MeshBuilder, Profile, lathe, merge, place, prep, TAU } from '../tesla-parts.js';

export function tower({ q = 2, crown = { y: 20.2, R: 4.55, r: 1.45 } } = {}) {
  const seg = n => Math.max(12, Math.round(n * [0.42, 0.7, 1][q])), copper = [], bright = [], stone = [], gold = [], dark = [];
  // the foot: three steps, then a drum like the base of a column
  { const p = new Profile(7.4, 0, 6); p.up(0.34).out(-0.9).up(0.34).out(-0.9).up(0.30).to(0, 0.98); dark.push(lathe(p, seg(96))); for (const [r, y] of [[7.42, 0.26], [6.52, 0.60], [5.62, 0.92]]) { const q_ = new Profile(r, y, 4); q_.torus(0.07, 0.035); gold.push(lathe(q_, seg(96))); } }
  { const p = new Profile(2.7, 0.98, 8); p.up(0.35).torus(0.55, 0.28).out(-0.12).up(0.08).scotia(0.40, 0.16, -0.24).up(0.08).torus(0.36, 0.18).out(-0.10).up(0.10).cavetto(0.4, -0.30).to(0, p.y); stone.push(lathe(p, seg(72))); }
  // the first winding: a flat cone of thick bright tube, on eight brackets of marble
  { const mb = new MeshBuilder(), P = [], T = 5.5, n = seg(360); for (let i = 0; i <= n; i++) { const t = i / n, a = t * T * TAU, r = lerp(3.1, 5.1, t), y = lerp(1.75, 3.35, Math.pow(t, 1.25)); P.push(V(Math.cos(a) * r, y, Math.sin(a) * r)); } tube(mb, P, 0.115, q ? 9 : 6); bright.push(done(mb));
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU, s = new THREE.Shape(); s.moveTo(2.6, 0); s.lineTo(5.5, 0); s.lineTo(5.42, 2.1); s.lineTo(5.18, 2.35); s.quadraticCurveTo(4.2, 0.95, 2.8, 0.55); s.closePath(); const g = prep(new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 })); place(g, [0, 0, -0.12]); place(g, [0, 0.98, 0], -a); stone.push(g); } }
  // the shaft: wound wire between gold collars, a very little swollen, as a column is
  const y0 = 3.35, y1 = crown.y - 2.1, rad = t => 1.46 + 0.10 * Math.sin(t * Math.PI * 0.9) - 0.24 * t;
  { const turns = [30, 56, 74][q], step = q ? 4 : 2, pts = []; for (let i = 0; i <= turns * step; i++) { const t = i / (turns * step), w = Math.abs(Math.sin(i / step * Math.PI)); pts.push([rad(t) + 0.055 * w - 0.02, lerp(y0, y1, t), 0.55 * (1 - w), i % step === 0]); } copper.push(lathe(pts, seg(64)));
    for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1]) { const y = lerp(y0, y1, t), r = rad(t); const c = new Profile(r - 0.05, y - 0.20, q ? 5 : 3); c.out(0.15).torus(0.10, 0.05).out(-0.03).up(0.16).out(0.03).torus(0.10, 0.05).to(r - 0.05, c.y); gold.push(lathe(c, seg(64))); } }
  // eight slender rods, from the brackets to the bell, held off the wire: a cage like the flutes of a column set free
  { const mb = new MeshBuilder(); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU, P = []; for (let i = 0; i <= 24; i++) { const t = i / 24, r = lerp(2.35, 1.75, sstep(0, 0.35, t)) + 1.25 * Math.pow(sstep(0.72, 1, t), 2); P.push(V(Math.cos(a) * r, lerp(2.9, crown.y - 0.9, t), Math.sin(a) * r)); } tube(mb, P, 0.05, q ? 7 : 4); } bright.push(done(mb)); }
  // the bell under the crown, and the crown: a ring of thirty-two lobes, a dome within it, a finial with a ball
  { const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([lerp(1.24, 3.3, Math.pow(t, 2.4)), lerp(y1 + 0.1, crown.y - 0.35, Math.pow(t, 0.8)), 0.25 * (1 - t)]); } copper.push(lathe(pts, seg(80))); }
  { const mb = new MeshBuilder(), L = 32, f = (u, v) => { const a = u * TAU, b = v * TAU, lobe = Math.pow(Math.abs(Math.cos(a * L / 2)), 0.5), r = crown.r * (0.965 + 0.035 * lobe); return V(Math.cos(a) * (crown.R + r * Math.cos(b)), crown.y + r * Math.sin(b) * 0.92, Math.sin(a) * (crown.R + r * Math.cos(b))); }, e = 1e-3;
    mb.grid(L * (q ? 8 : 4), [14, 24, 32][q], (u, v) => { const n = f(u, v + e).sub(f(u, v - e)).cross(f(u + e, v).sub(f(u - e, v))).normalize(), lobe = Math.pow(Math.abs(Math.cos(u * TAU * L / 2)), 0.5); return { p: f(u, v), n, occ: 0.7 * (1 - lobe) }; }); bright.push(done(mb)); }
  { const pts = [[3.3, crown.y - 0.35, 0.5]]; for (let i = 0; i <= 14; i++) { const t = i / 14 * Math.PI / 2; pts.push([3.2 * Math.cos(t), crown.y + 1.15 * Math.sin(t) + 0.1, 0.4 * (1 - i / 14), i === 0]); } copper.push(lathe(pts, seg(80))); const f = new Profile(0.55, crown.y + 1.15, 6); f.up(0.15).torus(0.22, 0.12).out(-0.25).scotia(0.4, 0.1, -0.12).up(0.7).ovolo(0.12, 0.14).to(0, f.y); gold.push(lathe(f, 28)); const s = prep(new THREE.SphereGeometry(0.42, 32, 20)); s.translate(0, f.y + 0.36, 0); bright.push(s); }
  return { copper: merge(copper), bright: merge(bright), stone: merge(stone), gold: merge(gold), dark: merge(dark) };
}

/** The net between the ribs: two families of helices that cross, cut open where the eye of the roof is. */
export function netGeometry({ R, spring, z0, z1, bay, turn = 3, eye, q = 2 }) {
  const mb = new MeshBuilder(), N = [36, 60, 80][q], step = bay / 2, runs = []; const free = p => eye && Math.hypot(p.x - eye.x, p.z - eye.z) < eye.r;
  for (const s of [-1, 1]) for (let z = z0 - turn * bay - step; z <= z1 + turn * bay + step; z += step) {
    let run = []; for (let i = 0; i <= N; i++) { const th = i / N * Math.PI, p = vaultPoint(R, spring, th, z + s * th / Math.PI * turn * bay); if (p.z < z0 || p.z > z1 || free(p)) { if (run.length > 1) runs.push(run); run = []; } else run.push(p); } if (run.length > 1) runs.push(run);
  }
  for (const r of runs) bar(mb, r, 0.13, 0.26, (i, p) => V(p.x, p.y - spring, 0).normalize());
  return done(mb);
}
