// A WORLD SEEN THROUGH AN OPENING (wing "vistas").  Several worlds stand round one hall; each has a sky, dunes, walls that reach far, and would stand in the others' windows.  So a world is only
// drawn inside the piece of the picture its opening takes up, and not at all when the opening is not in sight: no shader knows of it, nothing is compiled, no light changes.
import { THREE } from '../common.js';

/** corners: [[x, y, z] x 4], the opening, in the half's own metres, on the side of the hall.  row: { at: [middle, ...], half: 3.7, deep: 1.6, axis: 0 (x) or 2 (z), wall: where its inner face lies on the other axis }: a row of arches in a thick wall; seen from too far along it, the wall closes them all.
 *  dust: from further than this many metres the small things of the world (userData.fine) are left out; 0: never.
 *  far: from further than this many metres along the hall only the sky of the world is drawn (0: always all of it).
 *  shut(eye): true where the walls of the hall stand between the eye and this opening, though it lies ahead.
 *  out: [x, z], the way the world lies: whoever stands beyond and looks back at the house, with no ray going out, sees its sky and nothing of its land.
 *  What a world wears `userData.behind` on lies to the sides of its edge and back along the house: it is there while one stands out in the open, whichever way one looks; from inside, the terrace and the wall hide it.
 *  beyond(eye): true when the eye stands behind it, out in the open: then the world is drawn whole.
 *  -> { update(t, dt, camera), all() } for the half's `parts`. */
export function portal(object, corners, beyond, { floor = 0, row = null, out = null, shut = null, far = 0, dust = 17 } = {}) {
  const quad = l => l.map(c => new THREE.Vector4(...c, 1)), under = l => l.map(v => new THREE.Vector4(v.x, 2 * floor - v.y, v.z, 1)), top = Math.max(...corners.map(c => c[1])), low = Math.min(...corners.map(c => c[1]));
  // a row is looked at arch by arch; anything else is one opening
  const holes = (row ? row.at.map(c => { const e = (u, y) => row.axis ? [row.wall, y, u] : [u, y, row.wall]; return { c, real: quad([e(c - row.half, low), e(c + row.half, low), e(c + row.half, top), e(c - row.half, top)]) }; }) : [{ c: 0, real: quad(corners) }]).map(h => ({ ...h, glass: under(h.real) }));
  const pv = new THREE.Matrix4(), size = new THREE.Vector2(), sc = new THREE.Vector4(), q = [0, 1, 2, 3].map(() => new THREE.Vector4()), box = [0, 0, 0, 0];
  const eye = new THREE.Vector3(), grow = (x, y) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); };
  /** The opening in the picture of this camera, -1 .. 1, in `box`; false when it is out of sight.  Cut by the sides of the picture one after another: a corner overhead and one behind do not make it seen. */
  const cut = [new Float64Array(48), new Float64Array(48)], W = 0.002, over = [(x, y, w) => w - W, (x, y, w) => w - x, (x, y, w) => w + x, (x, y, w) => w - y, (x, y, w) => w + y];
  const seen = (camera, pts) => {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); let from = cut[0], to = cut[1], n = 4; pts.forEach((p, i) => { q[i].copy(p).applyMatrix4(pv); from[i * 3] = q[i].x; from[i * 3 + 1] = q[i].y; from[i * 3 + 2] = q[i].w; });
    for (const f of over) { let m = 0; for (let i = 0; i < n; i++) { const a = i * 3, b = (i + 1) % n * 3, d = f(from[a], from[a + 1], from[a + 2]), e = f(from[b], from[b + 1], from[b + 2]); if (d >= 0) { to[m * 3] = from[a]; to[m * 3 + 1] = from[a + 1]; to[m * 3 + 2] = from[a + 2]; m++; } if (d >= 0 !== e >= 0) { const k = d / (d - e); for (let c = 0; c < 3; c++) to[m * 3 + c] = from[a + c] + (from[b + c] - from[a + c]) * k; m++; } } if (m < 3) return false; [from, to] = [to, from]; n = m; }
    box[0] = box[1] = 9; box[2] = box[3] = -9; for (let i = 0; i < n; i++) grow(from[i * 3] / from[i * 3 + 2], from[i * 3 + 1] / from[i * 3 + 2]); return box[2] > box[0] && box[3] > box[1];
  };
  let open = true, late = 1; const all4 = [0, 0, 0, 0], thick = (p, c) => { if (!row) return true; const u = row.axis ? p.z : p.x, d = Math.abs((row.axis ? p.x : p.z) - row.wall); return Math.abs(c - u) < row.half + 2 * row.half * Math.max(d, 0.05) / row.deep + 0.5; };
  /** All openings together, in `box`. */
  const union = camera => { all4[0] = all4[1] = 9; all4[2] = all4[3] = -9; let any = false; for (const h of holes) if (thick(eye, h.c) && seen(camera, h.real)) { any = true; for (let i = 0; i < 4; i++) all4[i] = i < 2 ? Math.min(all4[i], box[i]) : Math.max(all4[i], box[i]); } for (let i = 0; i < 4; i++) box[i] = all4[i]; return any; };
  const before = (r, camera) => { eye.setFromMatrixPosition(camera.matrixWorld); if (camera.isPerspectiveCamera !== true || beyond(eye)) return; const rt = r.getRenderTarget(); if (rt) size.set(rt.width, rt.height); else r.getDrawingBufferSize(size);
    if (!union(camera)) sc.set(0, 0, 0, 0); else { const x0 = Math.max(0, Math.floor((box[0] * 0.5 + 0.5) * size.x) - 1), y0 = Math.max(0, Math.floor((box[1] * 0.5 + 0.5) * size.y) - 1); sc.set(x0, y0, Math.max(0, Math.min(size.x, Math.ceil((box[2] * 0.5 + 0.5) * size.x) + 1) - x0), Math.max(0, Math.min(size.y, Math.ceil((box[3] * 0.5 + 0.5) * size.y) + 1) - y0)); }
    r.state.scissor(sc); r.state.setScissorTest(true); };
  object.traverse(o => { if (!o.isMesh && !o.isPoints) return; const a = o.onBeforeRender, b = o.onAfterRender; o.onBeforeRender = function (r, s, camera, g, m, k) { a.call(this, r, s, camera, g, m, k); before(r, camera); }; o.onAfterRender = function (r, s, camera, g, m, k) { r.state.setScissorTest(false); b.call(this, r, s, camera, g, m, k); }; });
  const behind = out ? object.children.filter(o => o.userData.behind) : [], land = out ? object.children.filter(o => o.name !== 'vista-sky' && !o.userData.behind) : [], stood = land.map(o => o.visible), ray = new THREE.Vector3(); let shown = true;
  const show = on => { if (on !== shown) { shown = on; land.forEach((o, i) => { o.visible = on && stood[i]; }); } };
  const small = land.filter(o => o.userData.fine); let whole = true;      // leaves nobody can tell apart from the far side of the hall
  const leafy = p => { const on = !row ? !dust || Math.hypot(p.x - corners[0][0], p.z - (corners[0][2] + corners[1][2]) / 2) < dust : row.at.some(c => Math.abs(c - (row.axis ? p.z : p.x)) < dust); if (on !== whole) { whole = on; for (const o of small) o.layers.mask = on ? 1 : 0; } };
  const near = p => !far || !row || row.at.some(c => Math.abs(c - (row.axis ? p.z : p.x)) < far);
  const outward = camera => { const P = camera.projectionMatrix.elements; let m = -1; for (const x of [-1, 1]) for (const y of [-1, 1]) { ray.set((x + P[8]) / P[0], (y + P[9]) / P[5], -1).normalize().transformDirection(camera.matrixWorld); m = Math.max(m, ray.x * out[0] + ray.z * out[1]); } return m > -0.06; };
  return {
    object, all() { object.visible = open = true; late = 1; show(true); for (const o of behind) o.visible = true; for (const o of small) o.layers.mask = 1; whole = true; },
    update(t, dt, camera) { camera.updateMatrixWorld(); const on = beyond(camera.position) || (!shut?.(camera.position) && holes.some(h => thick(camera.position, h.c) && (seen(camera, h.real) || seen(camera, h.glass)))); late = on ? 0 : late - dt; object.visible = open = on || late > 0; leafy(camera.position); if (out) { const by = beyond(camera.position); show(by ? outward(camera) : near(camera.position)); for (const o of behind) o.visible = by; } },
  };
}
