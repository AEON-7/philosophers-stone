// THE CONSOLE in the middle.  The place before it is free.
import { THREE } from '../common.js';
import { V, mesh, instanced, basis } from '../mystics-tools.js';
import { MeshBuilder, Profile, lathe, merge, box, fixWinding } from '../../../core/geo.js';
import { sheen } from './tune.js';
import { DY, CONSOLE } from './plan.js';

/** Where the console stands, seen from the middle: [x, z] of its middle, and the direction the player looks. */
export const consoleAt = () => { const a = Math.PI / 2 - CONSOLE.turn; return [Math.cos(a) * 1.1, Math.sin(a) * 1.1]; };

/** manuals: whoever can play has two manuals of true size here (manuals.js); everybody else finds the console as it always stood. */
export function buildConsole(st, scene, q, { manuals = null } = {}) {
  const { L } = st, gold = sheen(L.get('gold', { roughness: 0.42 }), 0.55, 0.4), con = new THREE.Group(); con.position.y = DY - 0.012; con.rotation.y = CONSOLE.turn; con.name = 'console'; scene.add(con);
  const arc = CONSOLE.arc, ph = Math.PI / 2, R = CONSOLE.r, sg = q ? 48 : 24, prf = (pts, seg = sg) => lathe(pts, seg, { a0: ph - arc, a1: ph + arc });
  const back = new Profile(R - 0.10, 0, q ? 4 : 2); back.up(0.06).to(R - 0.02, 0.10).cavetto(0.20, 0.06).up(0.36).ovolo(0.08, 0.08).up(0.03).to(R + 0.02, back.y).up(0.30).torus(0.05, 0.025).to(R - 0.10, back.y);
  const inner = [[R - 0.10, 0.96, 0, true], [R - 0.10, 0.86, 0, true], [R - 0.13, 0.86, 0, true], [R - 0.13, 0.84, 0.3, true], [R - 0.46, 0.81, 0, true], [R - 0.46, 0.75, 0, true], [R - 0.26, 0.70, 0.4, true], [R - 0.22, 0.0, 0.5, true]];
  // the top edge runs from the back's crest down to the inner face: no gap to look through
  inner.unshift([R - 0.10, back.y, 0, true]);
  const wood = L.get('cedar', { color: 0x3a2214, roughness: 0.34 }), caps = new MeshBuilder(), outline = [[R - 0.22, 0], [R - 0.26, 0.70], [R - 0.46, 0.75], [R - 0.46, 0.81], [R - 0.13, 0.86], [R - 0.10, 1.16], [R + 0.02, 1.13], [R + 0.02, 0.72], [R - 0.02, 0.10], [R - 0.10, 0]];
  for (const s of [-1, 1]) { const a = ph + s * arc, c = V(Math.cos(a), 0, Math.sin(a)), t = V(-Math.sin(a) * s, 0, Math.cos(a) * s), P = o => c.clone().multiplyScalar(o[0]).setY(o[1]); const ctr = caps.vv(P([R - 0.12, 0.6]), t); const ids = outline.map(o => caps.vv(P(o), t)); ids.forEach((id, i) => caps.tri(ctr, id, ids[(i + 1) % ids.length])); }
  con.add(mesh(merge([prf(back), prf(inner), fixWinding(caps.build())]), wood));
  const goldRing = (r, y, h) => { const p = new Profile(r, y, q ? 4 : 2); p.torus(h, h * 0.5); return prf(p); }; con.add(mesh(merge([goldRing(R + 0.045, 0.70, 0.05), goldRing(R - 0.05, 1.15, 0.04), goldRing(R, 0.10, 0.04), ...[[R + 0.012, R - 0.092, back.y + 0.004], [R - 0.012, R - 0.088, 0.105]].map(([a, b, y]) => prf([[a, y, 0, true], [b, y, 0, true]]))]), gold));
  if (manuals) { con.userData.manuals = manuals(st, con, q, prf); con.updateMatrixWorld(true); return con; }
  // two manuals, in reach of two hands
  const wk = [], bk = [], N = 36; for (const [r, y] of [[R - 0.36, 0.835], [R - 0.20, 0.90]]) for (let i = 0; i < N; i++) { const a = ph + arc * 0.9 * (1 - 2 * (i + 0.5) / N), c = V(Math.cos(a), 0, Math.sin(a)), t = V(Math.sin(a), 0, -Math.cos(a)); wk.push(basis(t, V(0, 1, 0), c.clone().negate(), c.clone().multiplyScalar(r).setY(y))); if ([0, 1, 3, 4, 5].includes(i % 7)) { const b = a - arc * 0.9 / N, d = V(Math.cos(b), 0, Math.sin(b)); bk.push(basis(V(Math.sin(b), 0, -Math.cos(b)), V(0, 1, 0), d.clone().negate(), d.multiplyScalar(r + 0.03).setY(y + 0.015))); } }
  con.add(instanced(box(0.052, 0.022, 0.15), L.get('pearl', { color: 0xc9bfae, roughness: 0.3, glow: 0 }), wk), instanced(box(0.026, 0.022, 0.09), L.get('ink', { roughness: 0.16 }), bk));
  con.updateMatrixWorld(true);
  return con;
}
