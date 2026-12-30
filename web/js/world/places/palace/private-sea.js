// WHAT LIES OUTSIDE HER ROOMS (wing "private"): the sea under the moon, the far side of the bay with its lamps, fishing boats, the lowest stars, and the
// rock of the headland her gardens step down on.  The same bay as from the balcony of her room (room.js), so that one never leaves it: sea level is -26.
import { THREE, sparks, lastLight } from '../common.js';
import { V, smooth, lerp, mulberry32, prep, MeshBuilder, dressed } from '../palace-parts.js';
import { makeNoise } from '../terraces-lib.js';
import { HOUR } from './light.js';

export const SEA = -26, MOON = V(...HOUR.room.moon).normalize();
const hill = x => -3 + smooth(-620, -470, x) * smooth(340, 190, x) * (12 + 34 * Math.exp(-Math.pow((x + 150) / 90, 2)) + 22 * Math.exp(-Math.pow((x + 330) / 120, 2)) + 5 * Math.sin(x * 0.05) + 3 * Math.sin(x * 0.13));

/** Sea, bay, lamps, boats and low stars, added to `scene`.  mid: [x, z] about which the sea is laid; sky: a breath of the last violet low over it. */
export function bay(engine, st, { mid = [0, 0], dusk = 0.5 } = {}) {
  const { S, scene } = st, g = new THREE.Group(); g.name = 'the bay'; g.userData.soft = true;
  const sea = new THREE.Mesh(prep(new THREE.CircleGeometry(2700, 96).rotateX(-Math.PI / 2)), new THREE.ShaderMaterial({ transparent: true, uniforms: { uNoiseA: S.uniforms.uNoiseA, uNoiseN: S.uniforms.uNoiseN || { value: S.noise.N }, uTime: S.uniforms.uTime, uM: { value: MOON }, uO: { value: new THREE.Vector2(...mid) } }, vertexShader: 'varying vec3 vP; void main(){ vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }',
    fragmentShader: `uniform sampler2D uNoiseA, uNoiseN; uniform float uTime; uniform vec3 uM; uniform vec2 uO; varying vec3 vP; void main(){ vec3 v = normalize( vP - cameraPosition ); vec2 q = vP.xz - uO; vec2 n = ( texture2D( uNoiseN, q * 0.013 + uTime * 0.002 ).xy + texture2D( uNoiseN, q * vec2( 0.05, 0.09 ) - uTime * 0.004 ).xy - 1.0 ) * 0.42;
      vec3 N = normalize( vec3( n.x, 1.0, n.y ) ), r = reflect( v, N ); float s = pow( max( dot( r, uM ), 0.0 ), 260.0 ), w = pow( max( dot( r, uM ), 0.0 ), 22.0 ), f = 0.03 + 0.97 * pow( 1.0 - max( dot( - v, N ), 0.0 ), 5.0 );
      vec3 c = mix( vec3( 0.002, 0.007, 0.026 ), vec3( 0.034, 0.048, 0.13 ), f ) + vec3( 0.75, 0.85, 1.1 ) * ( s * 1.7 + w * 0.035 ); float h = smoothstep( 300.0, 1200.0, length( q ) ); c = mix( c, vec3( 0.045, 0.05, 0.13 ), h * 0.8 ); gl_FragColor = vec4( c, 1.0 - smoothstep( 1100.0, 2650.0, length( q ) ) ); }` }));
  sea.position.set(mid[0], SEA, mid[1]); sea.renderOrder = -1; sea.updateMatrixWorld(); g.add(sea);
  const far = new MeshBuilder(); for (let i = 0; i < 160; i++) { const x0 = -620 + i * 6, x1 = x0 + 6; far.flat(V(x0, -30, -900), V(x1, -30, -900), V(x1, SEA + hill(x1), -900), V(x0, SEA + hill(x0), -900), [0, 0, 0, 0], 0, V(0, 0, 1)); } g.add(new THREE.Mesh(far.build(), new THREE.MeshBasicMaterial({ color: 0x0b1232, fog: false })));
  const r = mulberry32(12), L = []; for (let i = 0; i < 520; i++) { const a = -1.0 + 1.9 * r(), e = 0.02 + 0.42 * r(), k = Math.pow(r(), 3); L.push({ at: [Math.sin(a) * Math.cos(e) * 1000, Math.sin(e) * 1000, -Math.cos(a) * Math.cos(e) * 1000], size: 4 + 7 * k, k: 0.30 + 1.0 * k, color: r() < 0.3 ? 0xffe0b8 : 0xc8d8ff }); }
  for (let i = 0; i < 9; i++) { const x = -240 + r() * 190; L.push({ at: [x, -24 + hill(x) * 0.35 * r(), -895], size: 7, k: 0.8, color: 0xffa850 }); } for (const [x, z] of [[-150, -420], [-62, -300], [54, -520], [188, -360], [-260, -560], [150, -210], [236, -300]]) L.push({ at: [x, -24.6, z], size: 3.2, k: 0.9, color: 0xffa850 });
  if (dusk) { const d = lastLight(st, { toward: [-0.55, -1], line: 0xb8685a, mid: 0x6a3c70, high: 0x262c78, base: 0x060a28, heights: [1.8, 6, 16], away: 0.30, cloud: 0.5, k: dusk }); g.add(d); }
  scene.add(g); scene.add(sparks(engine, L, { halo: 0.2, heart: 0.35, min: 1.6 })); return { group: g, sea };
}

/** Limestone of the headland: pale where it is dry, moss on what lies flat, dark and wet over the water. */
export const rockMaterial = S => dressed(S, 'pearl', { glow: 0, vein: 0.25, lustre: 0, roughness: 0.92, color: 0xa79a8c }, 'sea-rock', /* glsl */`
    vec3 q = vWPos * 0.055; vec4 a = texture( uNoiseA, q.xy + q.z * 0.31 ), b = texture( uNoiseA, q.zy + q.x * 0.27 + 0.4 ); float sd = smoothstep( 0.35, 0.65, abs( wN.x ) ); vec4 t = mix( a, b, sd );
    vec4 f = mix( texture( uNoiseA, vWPos.xy * 0.33 ), texture( uNoiseA, vWPos.zy * 0.33 + 0.2 ), sd ); float bed = texture( uNoiseA, vec2( vWPos.y * 0.10 + t.r * 0.10, 0.37 ) ).r, k = 0.35 + 0.75 * bed * ( 0.6 + 0.8 * t.g ) + 0.30 * ( f.r - 0.5 );
    vec3 g = vec3( dFdx( k ), dFdy( k ), 0.0 ); vec3 X = dFdx( vWPos ), Y = dFdy( vWPos ); vec3 gr = ( g.x * X / max( dot( X, X ), 1e-7 ) + g.y * Y / max( dot( Y, Y ), 1e-7 ) ) * 0.55 * ( 1.0 - smoothstep( 40.0, 160.0, distance( vWPos, cameraPosition ) ) ); gr *= min( 1.0, 1.1 / max( length( gr ), 1e-4 ) );
    vec3 n = normalize( wN - gr ); normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz ); diffuseColor.rgb = mix( vec3( 0.060, 0.052, 0.058 ), vec3( 0.40, 0.36, 0.33 ), smoothstep( 0.15, 1.05, k ) );
    float m0 = texture( uNoiseA, vWPos.xz * 0.043 ).r, m1 = texture( uNoiseA, vWPos.xz * 0.31 + 0.3 ).r, moss = smoothstep( 0.55, 0.95, wN.y + ( m0 - 0.5 ) * 0.9 + ( m1 - 0.5 ) * 0.5 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.045, 0.085, 0.045 ) * ( 0.6 + 0.9 * m1 ), moss ); float wet = 1.0 - smoothstep( ${(SEA + 0.8).toFixed(1)}, ${(SEA + 3.4).toFixed(1)}, vWPos.y + 1.4 * ( t.r - 0.5 ) ); diffuseColor.rgb *= 1.0 - 0.72 * wet; roughnessFactor = mix( 0.95, 0.30, wet ); s.f0 = 0.04; s.film = vec3( 1.0 );`);

/** The edge of the land and the rock that falls from it to the sea.  line: [[x, z, y], ...] along the edge, the sea on the left as one goes; -> a mesh, and the foam at its foot (one more).
 *  lean: metres the foot lies further out than the edge.  land(x, z): the height of the ground behind the edge; the rock goes down into it, for left hanging above it the strip came through a terrace. */
export function headland(S, line, { step = 0.9, rows = 26, inland = 5, lean = 5, seed = 19, mat = rockMaterial(S), land = null } = {}) {
  const N = makeNoise(seed), P = []; for (let i = 0; i < line.length - 1; i++) { const [a, b, y] = line[i], [c, d, w] = line[i + 1], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / step)); for (let k = 0; k < n; k++) P.push([lerp(a, c, k / n), lerp(b, d, k / n), lerp(y, w, k / n)]); } P.push(line[line.length - 1]);
  const W = 5, soft = P.map((p, i) => { let x = 0, z = 0; for (let k = -W; k <= W; k++) { const a = P[Math.min(P.length - 1, Math.max(0, i + k))], b = P[Math.min(P.length - 1, Math.max(0, i + k + 1))]; x += b[0] - a[0]; z += b[1] - a[1]; } const l = Math.hypot(x, z) || 1; return [z / l, -x / l]; });       // outward, rounded at the corners
  const at = (i, j) => { const [x, z, y] = P[i], [nx, nz] = soft[i]; if (j === 0) { const X = x - nx * inland, Z = z - nz * inland; return V(X, land ? Math.min(y + 0.05, land(X, Z) - 0.1) : y + 0.05, Z); } const t = (j - 1) / (rows - 1), Y = lerp(y, SEA - 3, t), c = 0.6 + 0.4 * Math.sin(i * 0.05);
    const big = N.fbm(x * 0.07, Y * 0.06, z * 0.07, 3) * 4.6, led = N.ridge(x * 0.16, Y * 0.30, z * 0.16, 4) * 3.4 - 1.9, o = lean * Math.pow(t, 0.8) * (0.7 + 0.6 * c) + (big + led) * smooth(0, 0.16, t); return V(x + nx * Math.max(o, -0.2 + 0.4 * t), Y + (j > 1 ? 0.5 * N.n3(x * 0.5, Y, z * 0.5) : 0), z + nz * Math.max(o, -0.2 + 0.4 * t)); };
  const pos = [], idx = [], R = rows + 1; for (let i = 0; i < P.length; i++) for (let j = 0; j < R; j++) { const p = at(i, j); pos.push(p.x, p.y, p.z); if (i && j) { const k = i * R + j; idx.push(k, k - R, k - R - 1, k, k - R - 1, k - 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const rock = new THREE.Mesh(prep(g), mat); rock.name = 'headland'; rock.castShadow = rock.receiveShadow = true; rock.userData.keep = true;
  // foam: a ribbon on the water that breathes against the rock
  const fp = [], fu = [], fi = [], foot = P.map((p, i) => at(i, Math.round((p[2] - SEA) / (p[2] - SEA + 3) * (rows - 1)) + 1)), mean = (l, i, w) => { const o = V(); let n = 0; for (let k = -w; k <= w; k++) { const q = l[i + k]; if (q) { o.add(q); n++; } } return o.divideScalar(n); };
  const line2 = foot.map((_, i) => mean(foot, i, Math.round(4 / step))); for (let i = 0; i < P.length; i++) { const a = line2[i], d = line2[Math.min(P.length - 1, i + 2)].clone().sub(line2[Math.max(0, i - 2)]), l = Math.hypot(d.x, d.z) || 1, nx = d.z / l, nz = -d.x / l; for (const [o, v] of [[-3.0, 0], [3.4, 1]]) { fp.push(a.x + nx * o, SEA + 0.06, a.z + nz * o); fu.push(i * step, v); } if (i) { const k = i * 2; fi.push(k, k - 2, k - 1, k, k - 1, k + 1); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fg.setIndex(fi);
  const foam = new THREE.Mesh(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime }, vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime; varying vec2 vU; varying vec3 vP; void main(){ float br = 0.5 + 0.5 * sin( uTime * 0.55 + vU.x * 0.11 + 2.0 * texture2D( uNoiseA, vec2( vU.x * 0.01, 0.2 ) ).r ), e = 0.30 + 0.42 * br, n = texture2D( uNoiseA, vP.xz * 0.11 + vec2( 0.0, uTime * 0.006 ) ).r * 0.6 + texture2D( uNoiseA, vP.xz * 0.37 - uTime * 0.008 ).g * 0.4;
      float a = smoothstep( 0.40, 0.72, n + 0.32 * ( 1.0 - vU.y / max( e, 0.05 ) ) ) * ( 1.0 - smoothstep( e * 0.7, e * 1.25 + 0.05, vU.y ) ); gl_FragColor = vec4( vec3( 0.42, 0.50, 0.72 ) * ( 0.5 + 0.5 * n ), a * 0.75 );\n#include <tonemapping_fragment>\n}` })); foam.renderOrder = 1; foam.userData.soft = true; foam.frustumCulled = false;
  return { rock, foam };
}
