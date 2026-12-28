// THE OUTSIDE OF A CHAPEL: keep.js sets down the room (chapelApse, sanctum-parts.js); where a building has no thick wall to hide it in, this is the little house round it.
import { lathe, Profile, merge, box, place, prep, THREE, TAU, MeshBuilder, fixWinding, V } from './lib.js';
/** size: { w, h, d } as given to setChapel.  -> { stone, roof, gold }: geometries in the chapel's own frame (mouth at z = 0, the room behind it). */
export function apseShell({ w, h, d }, { t = 0.45 } = {}) {
  const hw = w / 2, s = Math.max(0.6, d - hw), R = hw + t, hv = h - hw, stone = [], roof = [], gold = [];
  for (const e of [-1, 1]) stone.push(place(box(t, hv, s, { occBottom: 0.35 }), [e * (hw + t / 2 + 0.01), 0, -s / 2])); const p = new Profile(R, 0, 3); p.to(R, 0.3, 0.3).out(-0.06).to(R - 0.06, hv - 0.3).ovolo(0.12, 0.10).to(R + 0.04, hv); stone.push(lathe(p, 32, { a0: Math.PI, a1: TAU }).translate(0, 0, -s));
  const mb = new MeshBuilder(); mb.grid(32, 10, (u, v) => { const a = Math.PI + u * Math.PI, k = v * Math.PI / 2, c = Math.cos(k); return { p: V(Math.cos(a) * R * c, hv + R * Math.sin(k), -s + Math.sin(a) * R * c), n: V(Math.cos(a) * c, Math.sin(k), Math.sin(a) * c), occ: 0 }; }); mb.grid(32, 1, (u, v) => { const a = u * Math.PI; return { p: V(Math.cos(a) * R, hv + R * Math.sin(a), -v * s), n: V(Math.cos(a), Math.sin(a), 0), occ: 0 }; }); roof.push(fixWinding(mb.build()));
  const f = new THREE.Shape(); f.absarc(0, 0, R, 0, Math.PI, false); f.lineTo(-hw - 0.02, 0); f.absarc(0, 0, hw + 0.02, Math.PI, 0, true); f.lineTo(R, 0); stone.push(prep(new THREE.ExtrudeGeometry(f, { depth: 0.10, bevelEnabled: false, curveSegments: 28 })).translate(0, hv, -0.06));
  gold.push(lathe(new Profile(R + 0.02, hv, 2).up(0.07).to(R - 0.05, hv + 0.07), 32, { a0: Math.PI, a1: TAU }).translate(0, 0, -s)); const b = new THREE.SphereGeometry(0.13, 14, 10); b.translate(0, hv + R + 0.1, -s); gold.push(prep(b)); return { stone: merge(stone), roof: merge(roof), gold: merge(gold) };
}
