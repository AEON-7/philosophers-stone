// WHAT THE CARRIERS HOLD UP, AND THE SHADOWS OF EVERYTHING THAT MOVES.  The shapes are cut boards on poles.  They and the visitor move, so their shadows are
// not in the still shadow maps: a picture of them, seen from the fire, is drawn afresh each frame (black on white, a handful of simple shapes) and the fire's two
// lamps shine through it.  So the great wall shows the true shadow of each board, and yours, wherever you stand in the light.
import { THREE, own } from '../common.js';
import { V, lerp, mulberry32, prep, merge, place, taperedTube, TAU } from '../dojo-lib.js';
import { veiledFigure } from '../parts.js';
import { figure } from './figures.js';

// ------------------------------------------------------------------ the cut shapes, 1 unit high or so, drawn here
const spline = (pts, n = 160) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0)), true, 'catmullrom', 0.42).getPoints(n).map(p => new THREE.Vector2(p.x, p.y));
const cut = (sh, d = 0.035) => prep(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -d / 2));
const stick = (a, b, w) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), g = new THREE.BoxGeometry(l, w, 0.03); g.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])); return prep(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0)); };
const line = (pts, w) => merge(pts.slice(1).map((p, i) => stick(pts[i], p, w)).concat(pts.map(p => prep(new THREE.CylinderGeometry(w / 2, w / 2, 0.03, 10).rotateX(Math.PI / 2).translate(p[0], p[1], 0)))));
const arc = (cx, cy, rx, ry, a0, a1, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
export const SHAPES = {
  horse() {
    const P = [[1.50, 1.50], [1.43, 1.39], [1.28, 1.43], [1.13, 1.38], [1.04, 1.12], [1.02, 0.92], [1.10, 0.84], [1.32, 0.76], [1.27, 0.54], [1.36, 0.42], [1.22, 0.39], [1.15, 0.54], [1.16, 0.67], [0.94, 0.66], [0.90, 0.42], [0.92, 0.10], [1.0, 0.0], [0.83, 0.0], [0.82, 0.12], [0.79, 0.42], [0.72, 0.63], [0.48, 0.60], [0.27, 0.66], [0.20, 0.50], [0.16, 0.34], [0.20, 0.10], [0.28, 0.0], [0.11, 0.0], [0.09, 0.12], [0.02, 0.36], [0.03, 0.54], [-0.08, 0.48], [-0.17, 0.35], [-0.30, 0.11], [-0.27, 0.01], [-0.43, 0.04], [-0.40, 0.16], [-0.30, 0.42], [-0.22, 0.62], [-0.26, 0.82], [-0.38, 0.72], [-0.50, 0.42], [-0.66, 0.34], [-0.60, 0.72], [-0.44, 0.98], [-0.18, 1.07], [0.12, 1.03], [0.42, 1.00], [0.62, 1.08], [0.80, 1.34], [0.96, 1.60], [1.09, 1.68], [1.13, 1.82], [1.20, 1.67], [1.32, 1.63]];
    return cut(new THREE.Shape(spline(P, 260))).translate(-0.42, 0, 0);
  },
  ship() {
    const hull = [[-1.25, 0.62], [-1.34, 0.92], [-1.22, 1.10], [-1.08, 1.04], [-1.12, 0.96], [-1.20, 0.98], [-1.24, 0.88], [-1.12, 0.56], [-0.80, 0.42], [0, 0.38], [0.80, 0.44], [1.08, 0.60], [1.20, 0.84], [1.26, 0.80], [1.20, 0.54], [1.16, 0.34], [1.42, 0.24], [1.44, 0.18], [1.08, 0.16], [0.80, 0.08], [0, 0.0], [-0.76, 0.06], [-1.08, 0.28]];
    const sail = new THREE.Shape(); sail.moveTo(-0.62, 0.72); sail.quadraticCurveTo(-0.40, 1.20, -0.58, 1.66); sail.quadraticCurveTo(0.05, 1.58, 0.66, 1.66); sail.quadraticCurveTo(0.92, 1.2, 0.72, 0.72); sail.quadraticCurveTo(0.05, 0.86, -0.62, 0.72);
    const g = [cut(new THREE.Shape(spline(hull, 200))), cut(sail), stick([0.03, 0.3], [0.03, 1.86], 0.05), stick([-0.7, 1.68], [0.78, 1.68], 0.045), stick([0.03, 1.84], [1.16, 0.7], 0.016), stick([0.03, 1.84], [-1.18, 1.0], 0.016)];
    for (let i = 0; i < 9; i++) g.push(stick([-0.80 + i * 0.2, 0.16], [-1.02 + i * 0.2, -0.24], 0.026));
    return merge(g).translate(0, 0.1, 0);
  },
  jar() {
    const R = [[0.001, 0], [0.12, 0.0], [0.13, 0.05], [0.07, 0.10], [0.16, 0.26], [0.33, 0.58], [0.40, 0.86], [0.36, 1.06], [0.18, 1.20], [0.12, 1.30], [0.115, 1.50], [0.19, 1.58], [0.19, 1.64], [0.001, 1.64]], sh = new THREE.Shape(); sh.moveTo(0, 0); const c = new THREE.CatmullRomCurve3(R.map(([x, y]) => V(x, y, 0)), false, 'catmullrom', 0.4).getPoints(70); c.forEach(p => sh.lineTo(p.x, p.y)); [...c].reverse().forEach(p => sh.lineTo(-p.x, p.y));
    return merge([cut(sh), ...[-1, 1].map(s => line([[s * 0.12, 1.47], [s * 0.26, 1.49], [s * 0.37, 1.40], [s * 0.40, 1.24], [s * 0.36, 1.08], [s * 0.30, 1.02]], 0.055))]);
  },
  lyre() {
    const b = new THREE.Shape(); b.absellipse(0, 0.30, 0.44, 0.30, 0, TAU); const h = new THREE.Path(); h.absellipse(0, 0.34, 0.10, 0.10, 0, TAU); b.holes.push(h);
    const arm = s => { const p = [[s * 0.34, 0.42], [s * 0.52, 0.66], [s * 0.60, 0.96], [s * 0.50, 1.24], [s * 0.42, 1.46], [s * 0.50, 1.64], [s * 0.62, 1.68]]; return line(new THREE.CatmullRomCurve3(p.map(([x, y]) => V(x, y, 0))).getPoints(24).map(q => [q.x, q.y]), 0.085); };
    const g = [cut(b), arm(-1), arm(1), stick([-0.56, 1.40], [0.56, 1.40], 0.07)]; for (let i = 0; i < 6; i++) g.push(stick([-0.20 + i * 0.08, 0.52], [-0.25 + i * 0.10, 1.40], 0.020)); return merge(g);
  },
  bird() {      // an eagle, wings raised
    const half = [[0, 1.02], [0.12, 0.98], [0.34, 1.16], [0.62, 1.44], [0.96, 1.66], [1.30, 1.74], [1.20, 1.62], [1.34, 1.56], [1.16, 1.46], [1.28, 1.36], [1.06, 1.28], [1.14, 1.16], [0.92, 1.10], [0.94, 0.98], [0.70, 0.92], [0.46, 0.78], [0.20, 0.66], [0.13, 0.46]], tail = [[0.20, 0.10], [0.10, 0.14], [0.06, 0.04]], sh = new THREE.Shape(), P = [...half, ...tail];
    sh.moveTo(0, 0.98); P.slice(1).forEach(([x, y]) => sh.lineTo(x, y)); sh.lineTo(0, 0.10); [...P.slice(1)].reverse().forEach(([x, y]) => sh.lineTo(-x, y));
    const head = new THREE.Shape(spline([[-0.10, 0.95], [-0.11, 1.12], [-0.04, 1.25], [0.08, 1.26], [0.17, 1.19], [0.25, 1.12], [0.21, 1.10], [0.12, 1.10], [0.11, 0.95]], 60)); return merge([cut(sh), cut(head)]);
  },
};

/** [name, x, scale]: in the order of the picture, bird to lyre */
export const CARRIED = [['bird', -4.15, 1.12], ['horse', -1.95, 1.18], ['jar', 0.0, 1.24], ['ship', 2.25, 1.16], ['lyre', 4.45, 1.16]], LINE = 13.4;
export function createCarriers({ K, robe, wood, q }) {
  const group = new THREE.Group(), list = CARRIED.map(([k, x, s], i) => {
    const y = 3.72, g = SHAPES[k](); g.scale(s, s, 1); place(g, [0, y, 0]); const hx = i % 2 ? 0.0 : -0.05, wide = { bird: 0.5, horse: 1.1, jar: 0.4, ship: 1.7, lyre: 0.7 }[k] * s, bars = [[y + 0.30, 0.16], [y + 0.95, 0.16]].map(([h, d]) => place(prep(new THREE.BoxGeometry(wide * (h > y + 0.5 ? 0.45 : 0.8), 0.05, 0.03)), [hx * 0.5, h, 0.035 + d * 0.05]));      // battens at the back hold the board to its pole
    const pole = taperedTube([V(hx, 0.85, 0.05), V(hx, y + 1.05, 0.05)], 0.024, 0.02, 7), body = [place(veiledFigure({ height: 1.70, segs: q ? 48 : 28, rows: q ? 44 : 24 }), [0.02, 0, 0.42], Math.PI + (i - 2) * 0.06)];
    for (const e of [-1, 1]) body.push(taperedTube([V(e * 0.21, 1.38, 0.40), V(e * 0.27, 1.20, 0.16), V(hx + e * 0.03, e > 0 ? 1.62 : 1.30, 0.06)], 0.075, 0.042, 8));
    const G = new THREE.Group(), cut = g.clone(), flat = merge([g, pole.clone()]), held = merge([cut, pole, ...bars]); G.position.set(x, 0, LINE); G.add(K.mesh(merge(body), robe, { cast: false }), K.mesh(held, wood, { cast: false })); G.traverse(o => { o.userData.soft = true; }); group.add(G);
    return { G, x, flat, seed: i * 1.7 };
  });
  /** A slow going to and fro: the whole line drifts together, each a little in his own time, and the boards sway. */
  function update(t, still) { for (const c of list) { const k = still ? 0 : 1; c.G.position.x = c.x + k * (0.55 * Math.sin(t * 0.115) + 0.16 * Math.sin(t * 0.23 + c.seed)); c.G.position.y = k * 0.018 * Math.abs(Math.sin(t * 0.9 + c.seed)); c.G.rotation.z = k * 0.018 * Math.sin(t * 0.45 + c.seed * 2.1); c.G.updateMatrix(); c.G.updateMatrixWorld(true); } }
  return { group, list, update };
}

/** The picture the fire's lamps shine through.  lamps: [{ light, size }]; still: geometries whose shadows are to be in it always (at the low tier, which has no shadow maps). */
export function createShade(engine, { lamps, carriers, still = [] }) {
  const scene = new THREE.Scene(), black = own(new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, toneMapped: false, side: THREE.DoubleSide })), r = engine.renderer, white = new THREE.Color(0xffffff), was = new THREE.Color(); scene.background = null;
  const twins = carriers.list.map(c => { const m = new THREE.Mesh(own(c.flat), black); m.matrixAutoUpdate = false; scene.add(m); return m; });
  for (const g of still) { const m = new THREE.Mesh(g, black); m.matrixAutoUpdate = false; scene.add(m); }
  const you = new THREE.Mesh(own(figure({ pose: 'stand', seed: 21, cell: 0.045, hood: true })), black); you.matrixAutoUpdate = false; scene.add(you);
  const eyes = lamps.map(({ light, size, samples = 0 }) => {
    const rt = own(new THREE.WebGLRenderTarget(size, size, { samples, depthBuffer: false, generateMipmaps: false })), cam = new THREE.PerspectiveCamera(light.angle * 360 / Math.PI, 1, light.shadow.camera.near, light.shadow.camera.far);
    light.updateMatrixWorld(true); light.target.updateMatrixWorld(true); cam.position.setFromMatrixPosition(light.matrixWorld); cam.lookAt(V().setFromMatrixPosition(light.target.matrixWorld)); cam.updateMatrixWorld(true); light.map = rt.texture; return { rt, cam };
  });
  let turn = 0;
  function render(camera, seen = true) {
    carriers.list.forEach((c, i) => { twins[i].matrix.copy(c.G.matrixWorld); twins[i].matrixWorldNeedsUpdate = true; });
    const p = camera.position; you.visible = seen; if (seen) { you.matrix.makeRotationY(Math.PI).setPosition(p.x, p.y - 1.62, p.z); you.matrixWorldNeedsUpdate = true; }
    const to = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate, a = r.getClearAlpha(); r.getClearColor(was); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.setClearColor(white, 1);
    turn++; for (const [i, e] of eyes.entries()) { if (turn > 4 && (turn + i) % eyes.length) continue;            // by turns: nothing here moves faster than a walk
      r.setRenderTarget(e.rt); r.clear(); r.render(scene, e.cam); }
    r.setRenderTarget(to); r.setClearColor(was, a); r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = need;
  }
  return { render, maps: eyes.map(e => e.rt.texture) };
}
void [mulberry32, TAU];
