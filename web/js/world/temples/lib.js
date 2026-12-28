// Small tools the buildings and lands of the temples share.  Metres; +Z is south, where one comes from; y = 0 is the ground.
import { THREE } from '../../core/engine.js';
import { MeshBuilder, Profile, lathe, merge, place, prep, box, cyl, fixWinding, mulberry32, sweepLine, TAU } from '../../core/geo.js';
import { columnGeometry } from '../../core/kit-column.js';
import { V, lerp, smooth, makeNoise } from '../places/terraces-lib.js';
export { THREE, MeshBuilder, Profile, lathe, merge, place, prep, box, cyl, fixWinding, mulberry32, sweepLine, TAU, V, lerp, smooth, makeNoise };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const at = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), Array.isArray(s) ? V(...s) : V(s, s, s));
export const many = (geo, mat, mats, { cast = true, receive = true, colors = null } = {}) => { const im = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); if (colors) colors.forEach((c, i) => im.setColorAt(i, c)); im.castShadow = cast; im.receiveShadow = receive; im.computeBoundingSphere(); return im; };
/** The same as many(), but in slices round the middle of the land, so that whatever grows behind one's back is not drawn: out.add(...inSectors(geo, mat, mats, { n, … })). */
export function inSectors(geo, mat, mats, { n = 8, colors = null, ...o } = {}) {
  const L = Array.from({ length: n }, () => [[], []]); mats.forEach((m, i) => { const e = m.elements, k = Math.min(n - 1, Math.floor((Math.atan2(e[14], e[12]) / TAU + 0.5) * n)); L[k][0].push(m); if (colors) L[k][1].push(colors[i]); });
  return L.filter(l => l[0].length).map(l => { const im = many(geo, mat, l[0], { ...o, colors: colors ? l[1] : null }); im.computeBoundingSphere(); return im; });
}
export const mesh = (geo, mat, { cast = true, receive = true, name = '' } = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; m.name = name; return m; };

/** One order of columns set down many times: the shafts one drawing, the capitals another. */
export function columns(T, spots, { height, order = T.card.building.order, detail = Math.min(1, T.q), diameter, stone = 'pearl', capital = order === 'doric' ? stone : 'gold' }) {
  const g = columnGeometry({ height, order, detail, diameter }), g3 = new THREE.Group(), mats = spots.map(p => at(p[0], p[1], p[2], p[3] || 0)), S = n => (typeof n === 'string' ? T.S.get(n) : n);
  g3.add(many(g.stone, S(stone), mats)); if (g.capital) g3.add(many(g.capital, S(capital), mats)); T.building.add(g3); for (const p of spots) T.colliders.push({ type: 'circle', x: p[0], z: p[2], r: g.D * 0.62 }); return { D: g.D, object: g3 };
}
/** A wide land in rings round the middle, fine near it and coarse far away.  height(x, z), tone(x, z, slope) -> [r, g, b]; o: { r0, far, na } */
export function ringLand(height, tone, { r0 = 0, r1 = 1500, na = 192, first = 1.6, grow = 0.045 } = {}) {
  const R = [r0]; while (R[R.length - 1] < r1) { const r = R[R.length - 1]; R.push(r + Math.max(first, r * grow)); } const pos = [], col = [], occ = [], idx = [];
  R.forEach((r, i) => { for (let j = 0; j < na; j++) { const a = (j + (i % 2) * 0.5) / na * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, height(x, z), z); occ.push(0, 0); } });
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < na; j++) { const k = (j + 1) % na, a = i * na + j, b = i * na + k, c = (i + 1) * na + k, d = (i + 1) * na + j; if (i % 2) idx.push(a, b, d, b, c, d); else idx.push(a, c, d, a, b, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aOcc', new THREE.Float32BufferAttribute(occ, 2)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.reverse()); g.computeVertexNormals(); }
  const n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < n.count; i++) col.push(...tone(p.getX(i), p.getZ(i), n.getY(i), p.getY(i))); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
/** Words in gold on a clear ground, as a picture for a flat face.  -> texture */
export function goldWords(text, w, h, { size = h * 0.62, color = '#f2cc7a', spread = 0, font = '"Cormorant Garamond", "EB Garamond", Georgia, serif' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.font = `600 ${size}px ${font}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = spread + 'px'; let k = size; while (g.measureText(text).width > w * 0.96 && k > 8) { k *= 0.95; g.font = `600 ${k}px ${font}`; } g.fillText(text, w / 2, h * 0.52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** A plate whose picture is laid on as gold: words that catch the light, nothing where there is none. */
export function goldPlate(T, tex, w, h, k = 1) { const m = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, metalness: 0.9, roughness: 0.3, transparent: true, emissive: 0xffc06a, emissiveMap: tex, emissiveIntensity: 0.35 * k, polygonOffset: true, polygonOffsetFactor: -2 }); const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.renderOrder = 2; return o; }
/** The thickness at point i of n: one number for each point, or fewer, and then it runs evenly from the first to the last. */
const thick = (l, n, i) => { if (l.length === n) return l[i]; const v = i / (n - 1) * (l.length - 1), k = Math.min(l.length - 2, Math.floor(v)); return l.length < 2 ? l[0] : lerp(l[k], l[k + 1], v - k); };
/** A tube through points with a thickness of its own at each: branches, drips, cables.  Frames are carried along, so it never twists. */
export function limb(pts, radii, sides = 7, { cap = true } = {}) {
  const mb = new MeshBuilder(), n = pts.length, up = V(), rt = V(), t = V(), pr = [], P = [], occ = []; let last = Math.abs(pts[1].clone().sub(pts[0]).normalize().y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  for (let i = 0; i < n; i++) { t.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); rt.crossVectors(last, t).normalize(); up.crossVectors(t, rt).normalize(); last = up.clone(); const r = Array.isArray(radii) ? thick(radii, n, i) : radii; for (let k = 0; k <= sides; k++) { const a = k / sides * TAU, d = rt.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); P.push({ p: pts[i].clone().addScaledVector(d, r), n: d }); } occ.push(0); pr.push(r); }
  const w = sides + 1; mb.grid(sides, n - 1, (u, v) => { const q = P[Math.round(v * (n - 1)) * w + Math.round(u * sides)]; return { p: q.p.clone(), n: q.n.clone(), occ: 0 }; }); void cap; return fixWinding(mb.build());
}
/** Bend a finished geometry by a function of space, light and all: f(Vector3) -> Vector3.  The normals follow the bend, so an edge that was sharp stays sharp. */
export function warp(geo, f, e = 0.004) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, a = V(), o = V(), x = V(), y = V(), z = V(), m = V(), c = V();
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i); o.copy(f(c.copy(a))); x.copy(f(c.set(a.x + e, a.y, a.z))).sub(o); y.copy(f(c.set(a.x, a.y + e, a.z))).sub(o); z.copy(f(c.set(a.x, a.y, a.z + e))).sub(o); m.fromBufferAttribute(n, i);
    const r = V().crossVectors(y, z).multiplyScalar(m.x).addScaledVector(V().crossVectors(z, x), m.y).addScaledVector(V().crossVectors(x, y), m.z); if (r.lengthSq() > 0) r.normalize(); else r.copy(m); p.setXYZ(i, o.x, o.y, o.z); n.setXYZ(i, r.x, r.y, r.z);
  } p.needsUpdate = n.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** A closed skin round an axis: as[] are the angles (sorted, one turn), row(a, j) gives the point of row j.  out = which way is outside at the last row. */
export function skin(as, rows, row, out) {
  const n = as.length, pos = [], occ = [], uv = [], ix = []; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const p = row(as[i], j); pos.push(p.x, p.y, p.z); occ.push(0, 0); uv.push(i / n, j / (rows - 1)); }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, a = j * n + i, b = j * n + k, c = (j + 1) * n + k, d = (j + 1) * n + i; ix.push(a, b, d, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aOcc', new THREE.Float32BufferAttribute(occ, 2)); g.setIndex(ix); g.computeVertexNormals();
  const k = (rows - 2) * n, N = V().fromBufferAttribute(g.attributes.normal, k); if (N.dot(out(as[0])) < 0) { g.setIndex(ix.reverse()); g.computeVertexNormals(); } return g;
}
/** A window into a night that is not here: the stars in it stand still while one walks past the door. */
export const nightPane = time => new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uTime: time }, vertexShader: 'varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `uniform float uTime; varying vec3 vW; varying vec2 vU; float h( vec3 p ){ p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  float st( vec3 d, float s, float t ){ vec3 p = d * s, i = floor( p ); float r = h( i ); if ( r < t ) return 0.0; vec3 f = fract( p ) - 0.5; return exp( - dot( f, f ) * 46.0 ) * ( 0.75 + 0.25 * sin( uTime * 1.3 + r * 900.0 ) ) * 1.5; }
  void main(){ vec3 d = normalize( vW - cameraPosition ); d.x = abs( d.x ) * sign( d.x ); vec3 c = mix( vec3( 0.030, 0.034, 0.13 ), vec3( 0.004, 0.007, 0.036 ), smoothstep( -0.1, 0.6, d.y ) ) + vec3( 0.20, 0.13, 0.30 ) * exp( - pow( abs( dot( d, normalize( vec3( 0.4, 0.75, 0.3 ) ) ) ) * 4.0, 2.0 ) ) * 0.5; c += vec3( 0.95, 0.95, 1.0 ) * ( st( d, 46.0, 0.95 ) + st( d, 90.0, 0.965 ) * 0.7 ); vec2 e = min( vU, 1.0 - vU ); c += vec3( 1.0, 0.66, 0.30 ) * exp( - min( e.x * 2.0, e.y * 4.0 ) * 26.0 ) * 0.35; gl_FragColor = vec4( c, 1.0 );\n#include <tonemapping_fragment>\n}` });

/** When each persona was last heard (/x/pulse): the owner's alone.  Nobody else's page asks for it. */
export const pulseFor = (ctx) => ctx.once('meta', () => ctx.api.x.meta()).then(m => (m && m.switches?.temples ? ctx.api.x.pulse() : null)).catch(() => null);
