// Things that stand in both halves of Thoth's land: date palms, reed boats, papyrus, bowls of fire, and the small helpers that set them down.
import { THREE } from '../common.js';
import { V, lerp, TAU, MeshBuilder, mulberry32, prep, merge, place, fixWinding, box, cyl, lathe, dressed, giveLocal } from './parts.js';

export const M4 = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
/** mesh(geo, mat | name, { cast, receive, parent, m }) and many(geo, mat, matrices, ...) for one scene. */
export function hands(S, root) {
  const mat = m => (typeof m === 'string' ? S.get(m) : m);
  const mesh = (geo, m0, { cast = true, receive = true, parent = root, m, soft, name } = {}) => { const mm = mat(m0), o = mm.isMeshStandardMaterial ? new THREE.InstancedMesh(prep(geo), mm, 1) : new THREE.Mesh(prep(geo), mm); if (o.isInstancedMesh) o.setMatrixAt(0, new THREE.Matrix4());      /* one thing is a crowd of one: single and many share their shaders */
    if (m) o.applyMatrix4(m); o.castShadow = cast; o.receiveShadow = receive; if (soft) o.userData.soft = true; if (name) o.name = name; o.updateMatrixWorld(true); o.matrixAutoUpdate = false; parent.add(o); return o; };
  const many = (geo, m0, list, { cast = true, parent = root, colors, soft, name } = {}) => { const im = new THREE.InstancedMesh(prep(geo), mat(m0), list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); if (colors) colors.forEach((c, i) => im.setColorAt(i, c)); im.castShadow = cast; im.receiveShadow = true; if (soft) im.userData.soft = true; if (name) im.name = name; im.computeBoundingSphere(); parent.add(im); return im; };
  return { mesh, many };
}
/** A date palm: a leaning trunk with the scars of old leaves, a crown of long feathers.  -> { trunk, crown } */
export function palm(seed, H = 11, { leaves = 44, K = 20, seg = 9, rows = 52 } = {}) {
  const r = mulberry32(seed), lean = [(r() - 0.5) * 2.6, (r() - 0.5) * 2.0], at = t => V(lean[0] * t * t, H * t, lean[1] * t * t), mb = new MeshBuilder(), n = 26;
  mb.grid(seg, rows, (u, v) => { const c = at(v), a = u * TAU, R = (0.22 - 0.07 * v + 0.10 * Math.exp(-v * 14)) * (1 + 0.16 * ((v * n) % 1)); return { p: V(c.x + Math.cos(a) * R, c.y, c.z + Math.sin(a) * R), n: V(Math.cos(a), 0.2, Math.sin(a)).normalize(), occ: 0.2 }; });
  const top = at(1), cr = new MeshBuilder(); for (let i = 0; i < leaves; i++) { const a = i * 2.39996 + r() * 0.3, up = lerp(1.25, -0.75, i / (leaves - 1)), L = 3.6 + r() * 1.0, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), P = t => { const x = L * t * Math.cos(up * (1 - t * 0.3)), y = L * t * Math.sin(up) - 1.9 * t * t * (1.0 + 0.3 * Math.cos(up)); return top.clone().addScaledVector(d, x).add(V(0, y, 0)); };
    for (let k = 1; k < K; k++) { const t = k / K, p = P(t), q = P(Math.min(1, t + 0.035)), dir = q.clone().sub(p).normalize(), w = 0.72 * Math.min(1.5, 20 / K) * Math.sin(Math.PI * Math.pow(t, 0.55)) * 0.9 + 0.08; for (const e of [-1, 1]) { const tip = p.clone().addScaledVector(s, e * w * 0.85).addScaledVector(dir, w * 0.75).add(V(0, -0.20 * w, 0)), n2 = V(0, 1, 0).addScaledVector(s, e * -0.4).normalize(), A = p.clone().addScaledVector(dir, -0.7 / K), B = p.clone().addScaledVector(dir, 0.7 / K); const i0 = cr.vv(A, n2, 0.3), i1 = cr.vv(B, n2, 0.3), i2 = cr.vv(tip, n2, 0); cr.tri(i0, i1, i2); } if (k < K - 1) { const q2 = P((k + 1) / K), i0 = cr.vv(p.clone().addScaledVector(s, 0.03), V(0, 1, 0)), i1 = cr.vv(q2.clone().addScaledVector(s, 0.02), V(0, 1, 0)), i2 = cr.vv(q2.clone().addScaledVector(s, -0.02), V(0, 1, 0)), i3 = cr.vv(p.clone().addScaledVector(s, -0.03), V(0, 1, 0)); cr.quad(i0, i1, i2, i3); } } }
  return { trunk: fixWinding(mb.build()), crown: cr.build() };
}
/** A river boat of bundled reeds, 9 m, both ends drawn up into flowers. */
export function boat() { const mb = new MeshBuilder(), L = 9.2; const C = t => { const x = (t - 0.5) * L, u = Math.abs(t - 0.5) * 2; return { x, y: 0.10 + 2.2 * Math.pow(u, 4.2), w: 0.86 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.6)), 0.6) + 0.05, h: 0.50 * (1 - 0.55 * u * u) }; }; mb.grid(56, 14, (u, v) => { const c = C(u), a = Math.PI + v * Math.PI, p = V(c.x, c.y + c.h * (0.55 + Math.sin(a) * 1.0), Math.cos(a) * c.w); return { p, n: V(0, Math.sin(a), Math.cos(a)), occ: 0 }; }); mb.grid(56, 4, (u, v) => { const c = C(u); return { p: V(c.x, c.y + c.h * 0.42, lerp(-1, 1, v) * c.w * 0.96), n: V(0, 1, 0), occ: 0.5 }; }); const g = [fixWinding(mb.build())]; for (const t of [0.004, 0.996]) { const c = C(t); g.push(place(lathe([[0.05, 0, 0, true], [0.075, 0.03, 0, false], [0.06, 0.07, 0, false], [0.075, 0.14, 0, false], [0.13, 0.27, 0, false], [0.205, 0.37, 0, false], [0.25, 0.42, 0, true], [0.23, 0.45, 0, false], [0.12, 0.475, 0, false], [0.001, 0.48, 0, true]], 28), [c.x, c.y + c.h * 0.6, 0], [0, 0, t < 0.5 ? 0.5 : -0.5])); } for (const x of [-1.5, 1.5]) for (const z of [-0.6, 0.6]) g.push(place(cyl(0.035, 0.035, 1.9, 6), [x, 0.35, z])); g.push(place(box(3.5, 0.07, 1.6), [0, 2.25, 0])); return merge(g); }
/** A papyrus stem one metre high (scale it), and its head of threads.  n: how many threads. */
export function papyrus(n = 64) {
  const stem = new MeshBuilder(), r = mulberry32(2); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, b = (i + 1) / 3 * TAU; stem.flat(V(Math.cos(a) * 0.018, 0, Math.sin(a) * 0.018), V(Math.cos(b) * 0.018, 0, Math.sin(b) * 0.018), V(Math.cos(b) * 0.010, 1, Math.sin(b) * 0.010), V(Math.cos(a) * 0.010, 1, Math.sin(a) * 0.010), [0, 0, 0, 0], 0, V(Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2))); }
  const head = new MeshBuilder(), k = Math.sqrt(64 / n); for (let i = 0; i < n; i++) { const a = i * 2.39996, e = 0.15 + 1.25 * Math.sqrt(i / n), L = 0.36 + 0.10 * r(), d = V(Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e)), s = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.004 * k), mid = d.clone().multiplyScalar(L * 0.6), tip = d.clone().multiplyScalar(L).add(V(0, -0.10 * Math.sin(e), 0)), n1 = V(0, 1, 0); const v = [s.clone(), s.clone().negate(), mid.clone().sub(s), mid.clone().add(s), tip].map(p => head.vv(p, n1)); head.quad(v[0], v[1], v[2], v[3]); head.tri(v[3], v[2], v[4]); }
  return { stem: stem.build(), head: head.build() };
}
/** Clumps of papyrus: [[x, z, how many, how wide], ...] -> { stems, heads } as matrices. */
export function papyrusClumps(list, seed = 2, y0 = -0.2) {
  const r = mulberry32(seed), stems = [], heads = [];
  for (const [cx, cz, n, w, tall = 1] of list) for (let i = 0; i < n; i++) { const a = r() * TAU, e = Math.sqrt(r()) * w, x = cx + Math.cos(a) * e, z = cz + Math.sin(a) * e * 0.6, h = (1.7 + 1.9 * r()) * tall, q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.35, r() * 6, (r() - 0.5) * 0.35)); stems.push(new THREE.Matrix4().compose(V(x, y0, z), q, V(1, h, 1))); heads.push(new THREE.Matrix4().compose(V(0, h, 0).applyQuaternion(q).add(V(x, y0, z)), q, V(1, 1, 1).multiplyScalar(0.8 + 0.5 * r()))); }
  return { stems, heads };
}
/** A tuft of rushes. */
export function rushes(n = 26) { const r = mulberry32(19), bl = new MeshBuilder(); for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * 0.5, L = 1.2 + 1.5 * r(), t = 0.25 + 0.5 * r(), b = V(Math.cos(a) * d, 0, Math.sin(a) * d), e = b.clone().add(V(Math.cos(a) * L * t, L, Math.sin(a) * L * t)), w = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.03 * Math.sqrt(26 / n)), nn = V(0, 0.6, 1).normalize(); bl.tri(bl.vv(b.clone().add(w), nn), bl.vv(b.clone().sub(w), nn), bl.vv(e, nn)); } return bl.build(); }
/** The bronze bowl on its foot, 1.6 m; its flame burns at 1.85. */
export const bowl = (seg = 18) => lathe([[0.001, 0, 0, true], [0.30, 0, 0, true], [0.26, 0.06, 0, false], [0.06, 0.14, 0, false], [0.05, 1.3, 0, false], [0.10, 1.4, 0, false], [0.42, 1.62, 0, true], [0.001, 1.58, 0, true]], seg);
/** A stone bench with its two feet, along x: w long, seat at 0.46. */
export const bench = (w = 2.4) => merge([place(box(w, 0.13, 0.55), [0, 0.33, 0]), place(box(0.34, 0.33, 0.45), [-w / 2 + 0.35, 0, 0]), place(box(0.34, 0.33, 0.45), [w / 2 - 0.35, 0, 0])]);
/** A small gate of stone with a hollow cornice, facing +z: opening w x h; what stands left and right of it is { x, w, d }. */
export function littleGate(w = 2.4, h = 3.9, d = 1.5) {
  const j = 0.75, W = w + 2 * j, g = [place(box(j, h, d), [-(w + j) / 2, 0, 0]), place(box(j, h, d), [(w + j) / 2, 0, 0]), place(box(W, 1.0, d), [0, h, 0]), place(box(W + 0.24, 0.22, d + 0.24), [0, h + 1.0, 0])], c = new MeshBuilder(), M = 7, f = u => [0.10 + 0.42 * Math.pow(u, 2.2), h + 1.22 + 0.72 * u];
  for (let i = 0; i < M; i++) { const [a, y] = f(i / M), [b, Y] = f((i + 1) / M); for (const s of [1, -1]) { c.flat(V(-W / 2 - a, y, s * (d / 2 + a)), V(W / 2 + a, y, s * (d / 2 + a)), V(W / 2 + b, Y, s * (d / 2 + b)), V(-W / 2 - b, Y, s * (d / 2 + b)), [0.2, 0.2, 0, 0], 0, V(0, -0.4, s)); c.flat(V(s * (W / 2 + a), y, -d / 2 - a), V(s * (W / 2 + a), y, d / 2 + a), V(s * (W / 2 + b), Y, d / 2 + b), V(s * (W / 2 + b), Y, -d / 2 - b), [0.2, 0.2, 0, 0], 0, V(s, -0.4, 0)); } }
  g.push(place(box(W + 1.04, 0.16, d + 1.04), [0, h + 1.94, 0]));
  // the painted frame of the opening, both faces: a gold fillet, a band of lapis, a gold fillet
  const gl = [], bl = []; for (const s of [1, -1]) { const zf = s * (d / 2 + 0.012); for (const [o, k, L] of [[0.05, 0.05, gl], [0.12, 0.26, bl], [0.40, 0.05, gl]]) { for (const e of [-1, 1]) L.push(place(box(k, h + o, 0.035), [e * (w / 2 + o + k / 2), 0, zf])); L.push(place(box(w + 2 * (o + k), k, 0.035), [0, h + o, zf])); } gl.push(place(box(W - 0.1, 0.05, 0.035), [0, h + 0.86, zf])); }
  return { gold: merge(gl), blue: merge(bl), stone: merge(g), cornice: c.build(), posts: [-(w + j) / 2, (w + j) / 2].map(x => ({ x, w: j, d })) };
}
/** The Milky Way closes on itself: where its two ends meet, behind the pylons, the sky of dojo-lib.js shows a straight cut.  Here one end runs over into the other; elsewhere nothing changes. */
export function mendSky(sky) {
  const m = sky.object.material, L = (0.95 * TAU).toFixed(6); let s = m.fragmentShader, n = 0; const put = (a, b) => { if (s.includes(a)) { s = s.replace(a, b); n++; } };
  put('void main(){', `vec4 milky( vec2 g, vec2 k, float o ){ vec2 dx = dFdx( g ), dy = dFdy( g ); dx.x -= ${L} * floor( dx.x / ${L} + 0.5 ); dy.x -= ${L} * floor( dy.x / ${L} + 0.5 ); dx *= k; dy *= k; vec4 a = textureGrad( uNoiseA, g * k + o, dx, dy ); float w = 0.5 * smoothstep( 0.55, 0.0, ${L} * 0.5 - abs( g.x ) ); return mix( a, textureGrad( uNoiseA, vec2( g.x - sign( g.x ) * ${L}, g.y ) * k + o, dx, dy ), w ); }\nvoid main(){`);
  put('texture( uNoiseA, gq * 0.45 )', 'milky( gq, vec2( 0.45 ), 0.0 )'); put('texture( uNoiseA, gq * 1.1 + 0.3 )', 'milky( gq, vec2( 1.1 ), 0.3 )'); put('texture( uNoiseA, gq * vec2( 0.5, 1.1 ) + 0.61 )', 'milky( gq, vec2( 0.5, 1.1 ), 0.61 )');
  if (n === 4) { m.fragmentShader = s; m.needsUpdate = true; } return sky;
}
/** Flames that breathe: the sparks of common.js with a slow uneven flicker, each its own. */
export function flicker(pts, uTime) { const m = pts.material; m.uniforms.uTime = uTime; m.vertexShader = m.vertexShader.replace('uniform float uPx;', 'uniform float uPx, uTime;').replace('vC = aC *', 'vC = aC * ( 0.88 + 0.08 * sin( uTime * 6.1 + position.x * 9.0 + position.z * 5.0 ) + 0.07 * sin( uTime * 13.7 + position.z * 7.0 ) ) *'); m.needsUpdate = true; return pts; }
/** White river birds flying low in a loose line: one drawing, wings by arithmetic.  Give { object, update(t) }. */
export function birds(uTime, { n = 9, color = 0xf0e4e0, at = [0, 0, 0], rx = 90, rz = 40, pace = 0.035, seed = 4 } = {}) {
  const mb = new MeshBuilder(), up = V(0, 1, 0), v = (x, y, z) => mb.vv(V(x, y, z), up); for (const s of [-1, 1]) { const a = v(0, 0, -0.16), b = v(0, 0, 0.16), c = v(s * 0.55, 0.05, 0.10), d = v(s * 0.55, 0.05, -0.10), e = v(s * 1.05, 0, 0.16); mb.quad(a, b, c, d); mb.tri(d, c, e); } { const a = v(-0.09, 0, 0.1), b = v(0.09, 0, 0.1), c = v(0, 0, -0.62), d = v(-0.03, 0, 0.75), e = v(0.03, 0, 0.75); mb.tri(a, b, c); mb.tri(a, d, b); mb.tri(b, d, e); }
  const m = new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide }); m.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float ph = float( gl_InstanceID ) * 1.7, w = sin( uTime * 5.2 + ph ) * smoothstep( -0.6, 0.4, sin( uTime * 0.33 + ph ) ); transformed.y += abs( position.x ) * ( 0.10 + 0.55 * w ) - 0.08 * w; }'); }; m.customProgramCacheKey = () => 'river-birds';
  const im = new THREE.InstancedMesh(prep(mb.build()), m, n), r = mulberry32(seed), O = []; for (let i = 0; i < n; i++) O.push([(i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.7 + r() * 0.8, (r() - 0.5) * 1.4, Math.ceil(i / 2) * 1.9 + r()]); im.frustumCulled = false; im.castShadow = false; im.userData.soft = true; im.userData.noAir = true; im.name = 'birds';
  const M = new THREE.Matrix4(), p = V(), q = new THREE.Quaternion(), one = V(1, 1, 1), Y = V(0, 1, 0);
  const update = t => { for (let i = 0; i < n; i++) { const a = t * pace - O[i][2] / Math.max(rx, rz), R = 1 + O[i][0] / 80, x = at[0] + Math.cos(a) * rx * R, z = at[2] + Math.sin(a) * rz * R, dx = -Math.sin(a) * rx, dz = Math.cos(a) * rz; q.setFromAxisAngle(Y, Math.atan2(-dx, -dz)); M.compose(p.set(x, at[1] + O[i][1] + 1.6 * Math.sin(a * 3), z), q, one); im.setMatrixAt(i, M); } im.instanceMatrix.needsUpdate = true; }; update(0);
  return { object: im, update };
}
/** Bound reed for the boats, by the boat's own measures: bundles along the hull, a rope round it every span, a striped cloth on the roof. */
export function reedBoat(S) {
  const m = giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.8 }, 'thoth-reedboat', `
    float u = abs( vLan.x ) / 4.6, yc = 0.10 + 2.2 * pow( u, 4.2 ) + 0.275 * ( 1.0 - 0.55 * u * u ), hull = 1.0 - smoothstep( 0.42, 0.50, abs( vLan.y - yc ) - 0.25 * u ), a = atan( vLan.z, yc + 0.25 - vLan.y ), hw = 0.86 * pow( max( 0.0, 1.0 - pow( min( u, 1.0 ), 2.6 ) ), 0.6 ) + 0.05;
    float b = a * 5.0, fw = clamp( 1.0 - fwidth( b ) * 1.5, 0.0, 1.0 ), seam = mix( 0.78, abs( sin( b * 1.5708 ) ), fw ), fib = texture( uNoiseA, vec2( vLan.x * 0.35, a * 3.1 ) ).r, rx = abs( fract( vLan.x / 0.62 ) - 0.5 ) * 0.62, rope = 1.0 - smoothstep( 0.030, 0.042, rx );
    vec3 reed = mix( vec3( 0.105, 0.070, 0.026 ), vec3( 0.34, 0.25, 0.11 ), sqrt( seam ) ) * ( 0.62 + 0.76 * fib ); reed = mix( reed, vec3( 0.44, 0.34, 0.20 ) * ( 0.7 + 0.3 * sin( ( a * 26.0 + vLan.x * 60.0 ) ) * fw ), rope ); reed *= 1.0 - 0.45 * smoothstep( 0.075, 0.045, rx ) * ( 1.0 - rope );
    float st = smoothstep( 0.45, 0.55, abs( fract( vLan.x / 0.5 ) - 0.5 ) * 2.0 ); vec3 cloth = vLan.y > 2.2 ? mix( vec3( 0.46, 0.38, 0.27 ), vec3( 0.035, 0.055, 0.24 ), st ) * ( 0.85 + 0.3 * fib ) : vec3( 0.20, 0.10, 0.045 );
    diffuseColor.rgb = mix( cloth, reed, hull ); totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.022, 0.026, 0.040 ); roughnessFactor = mix( 0.8, 0.65, rope * hull );`, { pars: 'varying vec3 vLan;' }));
  m.side = THREE.DoubleSide; return m;
}
/** An obelisk to walk up to, h high: { stone, gold, light, base } (base: half the width of its foot). */
export function obeliskParts(h = 13) {
  const b = h * 0.052, sq = (r0, r1, y0, y1) => { const g = new THREE.CylinderGeometry(r1 * Math.SQRT2, r0 * Math.SQRT2, y1 - y0, 4, 1).toNonIndexed(); g.rotateY(Math.PI / 4); g.translate(0, (y0 + y1) / 2, 0); g.computeVertexNormals(); return prep(g); };
  return { base: b * 1.9, stone: merge([place(box(b * 3.8, h * 0.04, b * 3.8), [0, 0, 0]), place(box(b * 3.0, h * 0.045, b * 3.0), [0, h * 0.04, 0]), sq(b, b * 0.68, h * 0.085, h * 0.90)]), light: sq(b * 0.62, b * 0.62, h * 0.90, h * 0.908), gold: merge([sq(b * 0.71, b * 0.001 + 0.004, h * 0.908, h), sq(b * 1.03, b * 1.02, h * 0.085, h * 0.097)]) };
}
/** Polished stone for the guardian, its plain folded head-cloth painted lapis and gold.  By the figure's own measures (vista.js: guardian). */
export function guardianStone(S) {
  return giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0.12, lustre: 0.15, color: 0xcdb48c, roughness: 0.42 }, 'thoth-guardian', `
    vec3 q = vLan; float ax = abs( q.x ), face = 1.0 - smoothstep( 0.98, 1.02, length( ( q - vec3( 0.0, 2.68, 1.10 ) ) / vec3( 0.385, 0.585, 0.56 ) ) );
    float cloth = smoothstep( 1.98, 2.02, q.y ) * step( q.z, 0.90 ) * ( 1.0 - face ) * step( -0.3, q.z ), lap = step( 1.30, q.y ) * step( q.y, 2.25 ) * step( 0.20, ax ) * step( ax, 0.52 ) * step( 0.80, q.z ) * step( q.z, 1.1 ); cloth = max( cloth, lap );
    float ph = ( q.y + 0.25 * ax ) * 42.0 / 6.2831853, w = clamp( fwidth( ph ) * 1.5, 0.02, 0.5 ), st = smoothstep( 0.5 - w, 0.5 + w, abs( fract( ph ) - 0.5 ) * 2.0 ); vec3 pc = mix( vec3( 0.62, 0.40, 0.10 ), vec3( 0.020, 0.045, 0.24 ), st );
    float bd = cloth * ( 1.0 - smoothstep( 0.016, 0.026, abs( length( ( q - vec3( 0.0, 2.68, 1.10 ) ) / vec3( 0.385, 0.585, 0.56 ) ) - 1.05 ) ) ); pc = mix( pc, vec3( 0.72, 0.46, 0.13 ), bd );
    if ( face > 0.5 && q.z > 0.80 ) { float e = ( ax - 0.160 ) / 0.106, a = 1.0 - e * e, fy = fwidth( q.y ) + 1e-4, up = 2.794 + 0.042 * a, lo = 2.790 - 0.036 * a, in_ = step( 0.0, a ) * smoothstep( lo, lo + fy, q.y ) * smoothstep( up, up - fy, q.y ), ir = length( vec2( ax - 0.160, q.y - 2.797 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.80, 0.74, 0.64 ), vec3( 0.016, 0.009, 0.007 ), smoothstep( 0.028 + fy, 0.028, ir ) ), in_ );
        float t2 = clamp( ( ax - 0.262 ) / 0.085, 0.0, 1.0 ), tail = step( 0.255, ax ) * step( ax, 0.347 ) * smoothstep( 0.011 * ( 1.0 - 0.6 * t2 ) + fy, 0.011 * ( 1.0 - 0.6 * t2 ), abs( q.y - 2.792 + 0.006 * t2 ) ), lid = step( 0.0, a ) * ( smoothstep( 0.012 + fy, 0.012, abs( q.y - up - 0.004 ) ) + 0.8 * smoothstep( 0.007 + fy, 0.007, abs( q.y - lo + 0.004 ) ) );
        float b2 = ( ax - 0.060 ) / 0.270, bw = 0.013 * smoothstep( 0.0, 0.18, b2 ) * ( 1.0 - 0.7 * b2 ), brow = step( 0.0, b2 ) * step( b2, 1.0 ) * smoothstep( bw + fy, bw, abs( q.y - 2.893 - 0.075 * b2 * ( 1.0 - 0.82 * b2 ) ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.018, 0.030, 0.11 ), clamp( tail + lid + brow, 0.0, 1.0 ) * 0.92 );
        float lips = ( 1.0 - smoothstep( 0.10, 0.135, ax ) ) * smoothstep( 0.052, 0.036, abs( q.y - 2.462 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.88, 0.62, 0.54 ), lips * 0.55 ); diffuseColor.rgb *= 1.0 - 0.62 * ( 1.0 - smoothstep( 0.085, 0.125, ax ) ) * smoothstep( 0.0045 + fy, 0.0045, abs( q.y - 2.463 - 0.05 * ax ) ); }
    float wear = texture( uNoiseA, q.xy * 0.7 + q.z * 0.43 ).r; diffuseColor.rgb = mix( diffuseColor.rgb * ( 0.80 + 0.36 * wear ), pc * ( 0.8 + 0.3 * wear ), cloth ); roughnessFactor = mix( roughnessFactor, mix( 0.34, 0.6, st ), cloth ); metalnessFactor = max( metalnessFactor, 0.55 * cloth * ( 1.0 - st ) );`, { pars: 'varying vec3 vLan;' }));
}
/** At the start of a lampLight body.  soft( toward, colour ): light without a spark of its own.  At the low tier the lamps too are only that: a third of the arithmetic for every point of the picture. */
export const lampKind = q => (q ? '\n#define soft( t, c ) beam( t, c )\n' : `
  vec3 wLN = inverseTransformDirection( normal, viewMatrix );
  #define soft( t, c ) reflectedLight.directDiffuse += ( c ) * max( dot( wLN, t ), 0.0 ) * BRDF_Lambert( material.diffuseColor )
  #undef lamp
  #define lamp( at, col, reach ) { vec3 dv = ( at ) - P; float d2 = dot( dv, dv ), k2 = d2 / ( ( reach ) * ( reach ) ); if ( k2 < 1.0 ) { float fo = 1.0 - k2 * k2; soft( dv * inversesqrt( d2 ), ( col ) * ( fo * fo / max( d2, 0.05 ) ) ); } }
`);
/** lampLight for a half: what is polished (floor, gold, cedar) gets lamps with their spark; dull stone, paint and papyrus get their plain light, where nobody could tell the two apart. */
export function lampsOf(lampLight, root, { key, glsl, ...rest }, q) {
  if (!q) { lampLight(root, { key, glsl: lampKind(0) + glsl, ...rest }); return; }
  const L = []; root.traverse(o => { const m = o.material; if (m && m.isMeshStandardMaterial && !o.userData.noLamps) L.push([o, m.roughness >= 0.5 && m.metalness < 0.2]); });
  for (const dull of [true, false]) { for (const [o, d] of L) o.userData.noLamps = d !== dull; lampLight(root, { key: key + (dull ? '-dull' : ''), glsl: lampKind(dull ? 0 : 1) + glsl, ...rest }); }
  for (const [o] of L) delete o.userData.noLamps;
}
