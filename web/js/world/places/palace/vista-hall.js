// THE CEILINGS OF THE GALLERY (wing "vistas"): a honeycomb that opens into a great dome before every arch, and the barrel of night: cedar bands that cross like a net, a gold star in every mesh.
import { THREE, createField } from '../common.js';
import { V, TAU, MeshBuilder, prep, lathe, dressed } from '../palace-parts.js';
import { nicheOf, FLAT_RIM, starShallow, M } from './tools.js';
import { combOver, combMaterial, glowLattice } from './halls-parts.js';

/** What of a mesh lies between x = a and x = b (a triangle on the edge is pressed against it). */
function cut(geo, a, b) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), names = Object.keys(g.attributes), p = g.attributes.position, keep = []; for (let i = 0; i < p.count; i += 3) { const x = [p.getX(i), p.getX(i + 1), p.getX(i + 2)]; if (Math.max(...x) > a + 1e-4 && Math.min(...x) < b - 1e-4) keep.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry(); for (const n of names) { const s = g.attributes[n], k = s.itemSize, v = new s.array.constructor(keep.length * k); keep.forEach((i, j) => { for (let c = 0; c < k; c++) v[j * k + c] = s.array[i * k + c]; }); if (n === 'position') for (let j = 0; j < v.length; j += 3) v[j] = Math.min(b, Math.max(a, v[j])); o.setAttribute(n, new THREE.BufferAttribute(v, k, s.normalized)); }
  return o;
}

const bump = (top, drop, r, p) => d => top - drop * Math.pow(d / r, p), great = bump(21.4, 7.0, 4.7, 1.55), side = bump(16.8, 2.7, 2.3, 1.0);
/** One bay, x -4.5 .. 4.5, z -9 .. 9: a dome in the middle, a small one before either wall, points of gold hanging between. */
export const ceiling = (x, z) => { const a = Math.abs(x), b = Math.abs(z), h = Math.max(great(Math.hypot(a, b)), side(Math.hypot(a, b - 6.7))), c = Math.hypot(a - 4.5, b - 3.6), d = Math.hypot(a - 4.5, b); return h - 1.9 * Math.exp(-Math.pow(c / 1.1, 1.3)) - 1.0 * Math.exp(-Math.pow(d / 1.3, 1.3)); };
/** The honeycomb over bays of nine metres.  sets: [{ centres: [x, ...], from, to, tint: { tag, edge, cup, deep, glow } }], light: { hue: [sRGB, k] of the round window in every dome. */
export function honeycombs(K, sets) {
  const { S, high, many, mesh, mat, root } = K, step = high ? 0.78 : 1.22, rows = high ? 14 : 9, y0 = 10.0, ys = Array.from({ length: rows + 1 }, (_, k) => y0 + k * step), bay = combOver({ H: ceiling, box: [-4.5, -9.02, 4.5, 9.02], ys, width: high ? 0.80 : 1.30, grid: high ? 0.15 : 0.22 });
  const near = nicheOf(high ? 6 : 4, high ? 6 : 4, high ? 9 : 5, FLAT_RIM), far = nicheOf(4, 4, 5, FLAT_RIM), fields = [], rims = [], eyes = [], rings = [];
  for (const { centres, from, to, tint, hue } of sets) {
    const stone = combMaterial(S, tint), cells = []; for (const x of centres) { const o = M(x, 0, 0); for (const c of bay.cells) { const m = o.clone().multiply(c), X = m.elements[12]; if (X > from + 0.1 && X < to - 0.1 && Math.abs(m.elements[14]) < 8.95) cells.push(m); } if (x > from && x < to) { eyes.push([x, ys[rows] + 0.12, hue]); rings.push(M(x, ys[rows] + 0.10, 0, 0, [1.55, 1, 1.55])); } }
    // the skin behind the cells: whole bays in one draw call, a bay that reaches past the end of its hall is cut there
    const whole = centres.filter(x => x - 4.5 > from - 0.01 && x + 4.5 < to + 0.01); many(bay.shell, stone, whole.map(x => M(x, 0, 0)), { cast: false, noAir: true });
    for (const x of centres) if (!whole.includes(x)) mesh(cut(bay.shell, from - x, to - x), stone, { m: M(x, 0, 0), cast: false, noAir: true });
    const f = createField(cells, high ? [{ geo: near.shell, mat: stone, upto: 13 }, { geo: far.shell, mat: stone, upto: 40 }] : [{ geo: far.shell, mat: stone, upto: 21 }], { cell: 9, name: 'comb-' + tint.tag }); root.add(f.object); K.parts.push(f); fields.push(f.object); rims.push(...cells);
  }
  const f = createField(rims, [{ geo: far.rim, mat: mat.gold, upto: high ? 30 : 12 }], { cell: 9, name: 'comb-rim' }); root.add(f.object); K.parts.push(f); fields.push(f.object); for (const o of fields) o.traverse(m => { m.userData.noAO = true; });
  for (const h of new Set(eyes.map(e => e[2]))) { const l = eyes.filter(e => e[2] === h), g = l.map(([x, y]) => new THREE.CircleGeometry(1.5, high ? 32 : 16).rotateX(Math.PI / 2).translate(x, y, 0)); for (const q of g) mesh(q, glowLattice(S, { color: h[0], k: h[1], cell: 0.42, flat: true, back: 0.12, tag: '-eye' + h[0] }), { cast: false }); }
  many(lathe([[1.08, 0.06, 0, true], [1.03, -0.12, 0, true], [0.95, -0.16, 0, false], [0.88, -0.06, 0, true], [0.88, 0.06, 0, true]], high ? 40 : 20), mat.starGold, rings, { cast: false });
  const drops = []; for (const { centres, from, to } of sets) for (const x of centres) for (const [u, v] of [[4.5, 3.6], [4.5, -3.6], [4.5, 0]]) { const X = x + u; if (X > from + 0.5 && X < to - 0.5) drops.push(M(X, ceiling(u, v) + 0.45, v, 0, v ? 1.25 : 0.9)); }
  many(lathe([[0.001, -1.05, 0, true], [0.05, -0.92, 0, false], [0.02, -0.80, 0, true], [0.12, -0.62, 0, false], [0.17, -0.45, 0, false], [0.10, -0.26, 0, true], [0.26, -0.10, 0, false], [0.30, 0.1, 0, true], [0.2, 0.4, 0, true]], high ? 14 : 8), mat.starGold, drops, { cast: false }); return fields;
}

/** The barrel of night over x0 .. x1: an elliptic vault from (y, +-hw) to its crown at y + h. */
export function starBarrel(K, { x0, x1, hw = 9, y = 10.6, h = 6.4, cell = 1.5 }) {
  const { mesh, many, mat, high } = K, L = x1 - x0, seg = high ? 40 : 22, arc = [0]; const at = a => [Math.cos(a) * hw, y + Math.sin(a) * h], N = 200, pts = Array.from({ length: N + 1 }, (_, i) => at(i / N * Math.PI)); for (let i = 1; i <= N; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const A = arc[N];
  const S = s => { let i = 1; s = Math.min(A, Math.max(0, s)); while (i < N && arc[i] < s) i++; const f = (s - arc[i - 1]) / (arc[i] - arc[i - 1]), a = (i - 1 + f) / N * Math.PI, [z, Y] = at(a), n = V(0, -Math.sin(a) / h, -Math.cos(a) / hw).normalize(); return { z, y: Y, n }; };
  const mb = new MeshBuilder(); mb.grid(2, seg, (u, v) => { const p = S(v * A); return { p: V(x0 + L * u, p.y, p.z), n: p.n, occ: 0.35 }; }); const g = mb.build(); mesh(g, Object.assign(mat.night, { side: THREE.DoubleSide }), { cast: false });
  // the bands: each runs across the barrel and along it at once
  const nz = Math.round(A / cell / 2) * 2, cz = A / nz, nx = Math.round(L / cz), cx = L / nx, r = new MeshBuilder(), w = 0.075, d = 0.13, band = (k, dir) => { let prev = null; for (let j = 0; j <= nz; j++) { const x = x0 + (k + dir * j) * cx; if (x < x0 - 1e-6 || x > x1 + 1e-6) { prev = null; continue; } const p = S(j * cz), t = V(0, 1, 0).cross(p.n), along = V(dir * cx, 0, 0).addScaledVector(V(1, 0, 0).cross(p.n), cz).normalize(), side = p.n.clone().cross(along).normalize(), c = V(x, p.y, p.z), q = [c.clone().addScaledVector(side, -w), c.clone().addScaledVector(side, -w).addScaledVector(p.n, d), c.clone().addScaledVector(side, w).addScaledVector(p.n, d), c.clone().addScaledVector(side, w)]; if (prev) { for (const [a, b, n] of [[0, 1, side.clone().negate()], [1, 2, p.n], [2, 3, side]]) r.flat(prev[a], prev[b], q[b], q[a], [0.1, 0.1, 0.1, 0.1], 0, n); } prev = q; } };
  for (let k = -nz; k <= nx + nz; k += 2) { band(k, 1); band(k, -1); } mesh(r.build(), mat.wood, { cast: false });
  const stars = [];      // a mesh lies where i + j is odd
  for (let j = 1; j < nz; j++) for (let i = 0; i <= nx; i++) { if ((i + j) % 2 === 0) continue; const x = x0 + i * cx; if (x < x0 + 0.2 || x > x1 - 0.2) continue; const p = S(j * cz), b = new THREE.Matrix4(), X = V(1, 0, 0), Y = p.n.clone().cross(X); b.makeBasis(X.clone().multiplyScalar(0.52), Y.multiplyScalar(0.52), p.n.clone().multiplyScalar(0.52)).setPosition(x, p.y + p.n.y * 0.03, p.z + p.n.z * 0.03); stars.push(b); }
  many(starShallow(), mat.starGold, stars, { cast: false, noAir: true }); return { stars: stars.length };
}

/** The turning rings that hang under the star dome: the sky as those who built the house reckoned it.  -> { object, update } */
export function armillary(K, { at = [0, 7, 0], r = 2.2 }) {
  const { S, high, mat, root } = K, object = new THREE.Group(), rings = [], n = high ? 90 : 44, band = (R, w, t) => { const g = lathe([[R - t, -w / 2, 0, true], [R + t, -w / 2, 0, true], [R + t, w / 2, 0, true], [R - t, w / 2, 0, true], [R - t, -w / 2, 0, true]], n); return g; };
  object.position.set(...at); root.add(object); const add = (g, m, spin, tilt) => { const o = new THREE.Mesh(prep(g), m); o.castShadow = false; o.receiveShadow = false; o.userData.keep = true; const c = new THREE.Group(); c.rotation.set(...tilt); c.add(o); object.add(c); rings.push([o, spin]); return o; };
  add(band(r, 0.20, 0.035), mat.starGold, 0.05, [0, 0, 0.41]); add(band(r * 0.93, 0.10, 0.025), mat.starGold, -0.04, [Math.PI / 2, 0, 0]); add(band(r * 0.86, 0.10, 0.025), mat.starGold, 0.07, [Math.PI / 2, 0, Math.PI / 2]); add(band(r * 0.78, 0.26, 0.02), mat.starGold, -0.11, [0.5, 0, -0.9]); add(band(r * 0.66, 0.08, 0.02), mat.starGold, 0.16, [1.2, 0, 0.6]);
  const heart = new THREE.Mesh(new THREE.SphereGeometry(r * 0.30, high ? 40 : 20, high ? 28 : 14), glowLattice(S, { color: 0xbcd0ff, k: 2.2, cell: 0.20, back: 0.35, tag: '-heart' })); heart.userData.keep = true; object.add(heart);
  const beads = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, R = r * (0.42 + 0.075 * i), m = M(Math.cos(a) * R, Math.sin(a * 1.7) * 0.25 * R, Math.sin(a) * R, 0, 0.05 + 0.022 * ((i * 5) % 4)); beads.push(m); } const im = new THREE.InstancedMesh(prep(new THREE.SphereGeometry(1, high ? 18 : 10, high ? 12 : 8)), mat.lapis, 7); beads.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); im.userData.keep = true; object.add(im);
  return { object, update(t) { rings.forEach(([o, s]) => { o.rotation.y = t * s; }); heart.rotation.y = -t * 0.06; im.rotation.y = t * 0.09; im.updateMatrix(); } };
}

/** Light that stands in the air of the hall, slanting in through an arch or falling from a dome.  A closed body: it ends at the floor, and at the wall it comes through (or at its height), so there is a face behind every line of sight and
 *  no rim is ever seen; the glow is summed along that line from where it enters to where it leaves.  In the half's own metres.
 *  at: where its axis meets the floor, dir: up along the light, wall: the z of the wall's inner face it comes through (else height), top: the radius up there, from: where along it the light begins to thin out, head: brighter under its source */
export function slant(S, { at = [0, 0, 0], dir = [0, 1, 0], radius = 1.8, top = radius, height = 15, wall = null, color = 0x8affd0, k = 0.1, from = 0.45, head = 0, steps = 7 } = {}) {
  const D = V(...dir).normalize(), B = V(...at), u = (Math.abs(D.y) > 0.99 ? V(1, 0, 0) : V(1, 0, 0).cross(D)).normalize(), w = D.clone().cross(u).normalize(), R = Math.max(radius, top) * 1.9, n = 20, f = v => v.toFixed(4), P = [], I = [], s = wall === null ? 0 : Math.sign(wall), low = 0.02;
  const ring = u.clone().cross(w).dot(D) > 0 ? 1 : -1; for (let e = 0; e < 2; e++) for (let i = 0; i < n; i++) { const a = ring * i / n * TAU, p = B.clone().addScaledVector(u, R * Math.cos(a)).addScaledVector(w, R * Math.sin(a)), t = !e ? (low - p.y) / D.y : s ? (wall - p.z) / D.z : height; p.addScaledVector(D, t); P.push(p.x, p.y, p.z); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, n + j, i, n + j, n + i); if (i > 0 && i < n - 1) I.push(0, i + 1, i, n, n + i, n + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const U = { uC: { value: new THREE.Color(color) }, uK: { value: k }, uB: { value: B }, uD: { value: D }, uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false, vertexShader: 'varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`uniform vec3 uC, uB, uD; uniform float uK, uTime; uniform sampler2D uNoiseA; varying vec3 vW;
      void main(){ vec3 v = vW - cameraPosition, E = cameraPosition - uB; float L = max( length( v ), 1e-3 ); v /= L; float da = dot( v, uD ), ea = dot( E, uD ); vec3 dp = v - uD * da, ep = E - uD * ea; float l2 = max( dot( dp, dp ), 1e-4 ), sc = - dot( ep, dp ) / l2, a2 = max( dot( ep, ep ) - sc * sc * l2, 0.0 ), hc = sqrt( max( ${f(R * R)} - a2, 0.0 ) / l2 ), s0 = max( 0.0, sc - hc ), s1 = min( L, sc + hc );
        ${s ? `float out_ = cameraPosition.z * ${f(s)} - ${f(Math.abs(wall))}; if ( out_ > 0.0 ) s0 = max( s0, out_ / max( - v.z * ${f(s)}, 1e-3 ) );` : ''}
        float q = dot( E, cross( uD, dp ) ) / sqrt( l2 ) / ${f(radius)}, n = texture2D( uNoiseA, vec2( q * 0.16 + 0.31, 0.2 + uTime * 0.0012 ) ).r * 0.6 + texture2D( uNoiseA, vec2( q * 0.42 + 0.6, 0.4 - uTime * 0.0017 ) ).g * 0.4, sum = 0.0, ds = max( s1 - s0, 0.0 ) / ${f(steps)};
        for ( int i = 0; i < ${steps}; i++ ) { float t = s0 + ( float( i ) + 0.5 ) * ds, y = ( ea + da * t ) / ${f(height)}, r = mix( ${f(radius)}, ${f(top)}, clamp( y, 0.0, 1.0 ) ), h = t - sc; sum += exp( - 2.4 * ( a2 + l2 * h * h ) / ( r * r ) ) * ( 1.0 - smoothstep( ${f(from)}, 1.0, y ) ) * ( 1.0 + ${f(head)} * exp( min( y - 1.0, 0.0 ) * 7.0 ) ) * smoothstep( 0.4, 6.0, t ); }
        float i = sum * ds / ${f(radius * 1.144)} * mix( 0.45, 1.75, smoothstep( 0.38, 0.66, n ) ); gl_FragColor = vec4( uC * uK * i / ( 1.0 + 0.45 * i ), 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(g, m); o.renderOrder = 10; o.userData.soft = o.userData.noAir = true; return o;
}
