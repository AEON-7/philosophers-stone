// Inside the great hall: where one can walk in it and round it, the low table under the light and the places about it.
import { THREE } from '../common.js';
import { box, cyl, lathe } from '../../../core/geo.js';
import { prep, merge, place, seated } from '../dojo-lib.js';
import { hat } from './carpentry.js';
import { STEPS } from './dojo-hall.js';
import { HALL } from './court.js';
import { sight } from './glass.js';

const F = 1.25, V = F - 0.08, HZ = HALL[2];             // the floor of the room, the boards of the veranda, the middle of the plan
export const SEATS = 7;
const seatAt = k => { const a = Math.PI / 2 + (k === 0 ? 0 : (k - 3.5) / 5 * 2.2 + Math.PI); return [Math.cos(a) * 2.75, Math.sin(a) * 2.75, -a]; };

/** The numbers of the hall for the walker.  north: the back stands open (the hall's own half). */
export function hallWalk(walk, hall, { north }) {
  const { X, Z, VX, VZ } = hall;
  walk.floor({ rect: [-13.1, HZ - 8.1, 13.1, HZ + 8.1] }, F); walk.floor({ rect: [-17.6, HZ - 12.2, 17.6, HZ + 12.2] }, V);
  for (const [a, b] of [[[-17.4, -12], [-3.2, -12]], [[3.2, -12], [17.4, -12]], [[-17.4, 12], [-3.2, 12]], [[3.2, 12], [17.4, 12]], [[-17.4, -12], [-17.4, 12]], [[17.4, -12], [17.4, 12]]]) {
    const p = [a[0], a[1] + HZ], r = [b[0], b[1] + HZ]; if (!(north && a[1] < 0 && b[1] < 0)) walk.wall(p, r, { t: 0.06, y0: V - 0.05, y1: V + 0.9 }); walk.wall(p, r, { t: 0.18, y0: -1, y1: V - 0.1 }); }
  for (const s of [-1, 1]) walk.stair({ from: [0, STEPS.y0 - (s < 0 ? 0.1 : 0), HZ + s * STEPS.out], to: [0, V, HZ + s * (STEPS.out - STEPS.run)], width: 6.1, t: 0.06 });
  for (const x of [-VX, ...X, VX]) for (const s of [-1, 1]) if (!(north && s < 0)) walk.post({ x, z: HZ + s * VZ, r: 0.19, y0: 1 }); for (const z of Z) for (const s of [-1, 1]) walk.post({ x: s * VX, z: HZ + z, r: 0.19, y0: 1 });
  for (const x of X) for (const z of Z) { if (Math.abs(x) < 7 && (Math.abs(z) < 7 || (north && z < 0))) continue; walk.post({ x, z: HZ + z, r: 0.27, y0: 1 }); }
  const w = (a, b) => walk.wall([a[0], HZ + a[1]], [b[0], HZ + b[1]], { t: 0.1, y0: 0.9 }); for (const s of [-1, 1]) { w([s * 13, -8], [s * 13, 8]); w([s * 13, 8], [s * 7.8, 8]); w([s * 13, -8], [s * 7.8, -8]); } if (!north) w([-7.8, -8], [7.8, -8]);
  for (const s of [-1, 1]) w([s * 7.8, 8], [s * 2.6, 8]);                     // the low bars in the two side bays of the front
}
/** What hides a name in the air: the hall's walls (core/sight.js), and what stands in it: the glass, or the folding screens. */
export function hallSight(north, glass) {
  const w = (x1, z1, x2, z2, y0, y1, t = 0.12) => ({ type: 'seg', x1, z1: HZ + z1, x2, z2: HZ + z2, t, y0, y1 }), out = [w(-13, -8, 13, -8, F + 8.2, 10.4), w(-13, 8, 13, 8, F + 4.1, 10.4)];
  for (const s of [-1, 1]) { out.push(w(s * 13, -8, s * 13, 8, 0.9, 10.4), w(s * 7.8, 8, s * 13, 8, 0.9, F + 4.1), w(s * 7.8, -8, s * 13, -8, 0.9, F + 8.2)); if (!glass) { const c = Math.cos(-s * 0.5), n = Math.sin(-s * 0.5), at = x => [s * 9.6 + x * c, -4.6 - x * n]; out.push(w(...at(-3.2), ...at(3.25), 0.9, F + 2.4, 0.25)); } }
  if (!north) out.push(w(-7.8, -8, 7.8, -8, 0.9, F + 8.2)); return glass ? [...out, ...sight()] : out;
}
/** The two side bays of the front are closed by a low lacquered bar on feet: one enters in the middle. */
export function bars(P) { for (const s of [-1, 1]) for (const y of [0.34, 0.72]) P.add('timber', place(box(4.7, 0.08, 0.09), [s * 5.2, F + y, HZ + 8])); for (const s of [-1, 1]) for (const x of [2.95, 4.4, 5.9, 7.4]) P.add('dark', place(box(0.09, 0.78, 0.09), [s * x, F, HZ + 8]), place(box(0.12, 0.06, 0.5), [s * x, F, HZ + 8])); }

/** The low table under the light, seven cushions, in its own frame (floor y = 0). */
export function table(K, M, mats, { walk = null } = {}) {
  const g = [], dk = [], cu = [], grp = new THREE.Group();
  g.push(lathe([[1.72, 0.30], [1.80, 0.32], [1.80, 0.38], [1.76, 0.40]], 72)); dk.push(place(cyl(1.75, 1.6, 0.12, 48), [0, 0.26, 0]), place(cyl(0.7, 0.95, 0.28, 32), [0, 0, 0]));
  const t = K.mesh(place(prep(new THREE.CircleGeometry(1.76, 64).rotateX(-Math.PI / 2)), [0, 0.395, 0]), mats.lapis, { name: 'table-glass' });
  for (let k = 0; k < SEATS; k++) { const [x, z, a] = seatAt(k); cu.push(place(softBox(0.78, 0.10, 0.78), [x, 0, z], a));  }
  walk?.post({ x: 0, z: HZ, r: 1.82, y0: F - 0.2, y1: F + 0.5 });
  grp.add(K.mesh(merge(g), mats.gold, { name: 'table-rim' }), K.mesh(merge(dk), mats.dark, { name: 'table' }), t, K.mesh(merge(cu), mats.cushion, { name: 'cushions' })); return grp;
}
/** A cushion: a box whose corners and edges have been sat round. */
function softBox(w, h, d) { const g = new THREE.BoxGeometry(w, h, d, 10, 4, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w * 2, y = p.getY(i) / h * 2, z = p.getZ(i) / d * 2, e = Math.max(Math.abs(x), Math.abs(z)), k = 1 - 0.75 * Math.pow(e, 7); p.setXYZ(i, p.getX(i) * (1 - 0.05 * y * y), y * h / 2 * (0.35 + 0.65 * k) + h / 2, p.getZ(i) * (1 - 0.05 * y * y)); } g.deleteAttribute('uv'); g.computeVertexNormals(); return prep(g); }

// ------------------------------------------------ what stands and hangs in the room, for both halves: the one in the hall, and the one seen through the door
const UP = 9.6, LANT = { x: 10.4, y: 6.35, z: 5.35 }, BOWL = [[7.8, UP + 0.32, 1.7], [2.6, UP + 0.32, 4.6]], f3 = v => (+v).toFixed(3);
/** The fire in the room as arithmetic: `rich` every lantern and bowl for itself, otherwise one for each side.  Runs only where P lies inside the four walls (open: under the eaves too, which the hall lights through its open side). */
const WALLS = `( abs( P.x ) < 13.32 && abs( P.z - ${f3(HZ)} ) < 8.32 && P.y > 1.2 )`;
export const insideOf = open => !open ? WALLS : `( ${WALLS} || ( P.y > 5.6 && abs( P.x ) < 20.0 && abs( P.z - ${f3(HZ)} ) < 15.0 ) )`;
export const roomLamps = rich => /* glsl */`
      vec3 W = vec3( 1.0, 0.479, 0.188 ) * uFire.y; vec2 q = vec2( P.x < 0.0 ? -1.0 : 1.0, P.z < ${f3(HZ)} ? -1.0 : 1.0 ); float low = mix( 2.6, 1.0, smoothstep( 1.8, 5.0, P.y ) );
      lamp( vec3( 0.0, -0.35, ${f3(HZ)} ), W * 15.0, 18.0 )
      ${rich ? `lamp( vec3( q.x * ${f3(LANT.x)}, ${f3(LANT.y)}, ${f3(HZ)} + q.y * ${f3(LANT.z)} ), W * 8.5 * low, 9.0 ) lamp( vec3( q.x * ${f3(LANT.x)}, ${f3(LANT.y)}, ${f3(HZ)} ), W * 8.5 * low, 9.0 )
      lamp( vec3( q.x * ${f3(BOWL[0][0])}, ${f3(UP + 0.95)}, ${f3(HZ)} + q.y * ${f3(BOWL[0][2])} ), W * 34.0, 13.0 ) lamp( vec3( q.x * ${f3(BOWL[1][0])}, ${f3(UP + 0.95)}, ${f3(HZ)} + q.y * ${f3(BOWL[1][2])} ), W * 34.0, 13.0 )`
    : `lamp( vec3( q.x * ${f3(LANT.x)}, ${f3(LANT.y)}, clamp( P.z, ${f3(HZ - LANT.z)}, ${f3(HZ + LANT.z)} ) ), W * 9.0 * low, 9.0 ) lamp( vec3( q.x * 5.2, ${f3(UP + 0.95)}, ${f3(HZ)} + q.y * 3.1 ), W * 48.0, 14.0 )`}
      lamp( vec3( 0.0, clamp( P.y, 3.0, 13.0 ), ${f3(HZ)} ), vec3( 1.0, 0.56, 0.24 ) * uFire.y * 4.0, 9.0 )                       // the column of light itself
      if ( P.y > 7.0 ) { beam( vec3( 0.0, -1.0, 0.0 ), W * 0.85 ) }                                  // what the lit walls and the table send up to the undersides of the beams
      if ( P.z > ${f3(HZ - 2)} && P.y < 7.0 ) { lamp( vec3( q.x * 7.4, 3.2, ${f3(HZ + 4.4)} ), W * 15.0 * smoothstep( ${f3(HZ - 2)}, ${f3(HZ + 3)}, P.z ) * smoothstep( 7.0, 4.5, P.y ), 13.0 ) lamp( vec3( q.x * 8.9, ${f3(F + 0.6)}, ${f3(HZ + 6.9)} ), W * 6.0, 6.0 ) }
      if ( P.z > ${f3(HZ + 7.6)} ) { lamp( vec3( clamp( P.x, -12.0, 12.0 ), 0.4, -3.6 ), W * 16.0 * ( 0.35 + 0.65 * smoothstep( 0.6, 1.8, P.y ) ), 13.0 ) }                 // the front posts, from the lit gravel
      float r = length( P.xz - vec2( 0.0, ${f3(HZ)} ) ); if ( r < 1.9 && P.y < 4.0 ) { beam( vec3( 0.0, 1.0, 0.0 ), vec3( 1.0, 0.624, 0.278 ) * 7.0 * uFire.y * smoothstep( 1.75, 1.1, r ) ) }`;

/** Paper lanterns in the aisles, bowls of fire on the beams, two standing lamps beside the entrance; their glow goes into `glow`. */
export function fires(P, glow, q, walk) {
  for (const sx of [-1, 1]) for (const k of [-1, 0, 1]) { const x = sx * LANT.x, y = LANT.y, z = HZ + k * LANT.z; P.add('lamp', lathe([[0.13, -0.42], [0.30, -0.36], [0.345, -0.2], [0.36, 0], [0.345, 0.2], [0.30, 0.36], [0.13, 0.42]], q ? 24 : 12).translate(x, y, z)); for (const h of [-0.46, 0.40]) P.add('dark', place(cyl(0.15, 0.15, 0.06, 16), [x, y + h, z])); for (let i = 0; i < (q > 1 ? 9 : 0); i++) { const yy = -0.32 + i * 0.08; P.add('dark', place(prep(new THREE.TorusGeometry(0.357 * Math.sqrt(1 - Math.pow(yy / 0.62, 2) * 0.75), 0.006, 4, 24).rotateX(Math.PI / 2)), [x, y + yy, z])); } P.add('dark', place(cyl(0.012, 0.012, UP - 0.3 - y - 0.4, 5), [x, y + 0.44, z])); glow.push({ at: [x, y, z], size: 1.9, color: 0xff9a48, k: 0.30 }); }
  for (const sx of [-1, 1]) for (const k of [-1, 0, 1]) P.add('timber', place(box(5.3, 0.16, 0.16), [sx * 10.4, UP - 0.28, HZ + k * LANT.z]));
  for (const [x, y, z] of BOWL) for (const sx of [-1, 1]) for (const k of [-1, 1]) { P.add('gold', lathe([[0.10, 0], [0.17, 0.03], [0.27, 0.14], [0.29, 0.2], [0.26, 0.19], [0.14, 0.08], [0.001, 0.07]], 20).translate(sx * x, y, HZ + k * z)); P.add('flame', place(cyl(0.02, 0.13, 0.2, 8), [sx * x, y + 0.12, HZ + k * z])); glow.push({ at: [sx * x, y + 0.24, HZ + k * z], size: 0.9, color: 0xffa552, k: 0.55 }); }
  for (const sx of [-1, 1]) { const x = sx * 8.9, z = HZ + 6.9; P.add('lamp', place(box(0.34, 0.62, 0.34), [x, F + 0.16, z])); for (const a of [-1, 1]) for (const b of [-1, 1]) P.add('dark', place(box(0.035, 0.92, 0.035), [x + a * 0.18, F, z + b * 0.18])); for (const y of [0.13, 0.76]) for (const a of [-1, 1]) P.add('dark', place(box(0.4, 0.03, 0.03), [x, F + y, z + a * 0.18]), place(box(0.03, 0.03, 0.4), [x + a * 0.18, F + y, z])); glow.push({ at: [x, F + 0.46, z], size: 1.5, color: 0xff9a48, k: 0.26 }); walk.box({ x, z, w: 0.44, d: 0.44, y0: 1, y1: F + 1 }); }
}
/** The one who sits at the table, veiled, looking at the mountain; and where no glass hangs the folding screens, gold flowers on lapis. */
export function company(K, S, M, mats, room, P, q, walk, glass) {
  if (!glass) { const fig = S.get('lapis', { roughness: 0.3, scale: 3.2, figure: { kind: 'flower', size: 0.62, line: 0.03, u: [1, 0, 0], v: [0, 1, 0] } }); for (const sx of [-1, 1]) {
    const g = [], e = []; for (let i = 0; i < 6; i++) { const a = (i % 2 ? 1 : -1) * 0.42, X = i * 1.09 - 2.7, m = place(box(1.18, 2.36, 0.05), [0, 0.05, 0], a); m.translate(X, 0, 0); g.push(m); for (const y of [0.0, 2.38]) { const f = place(box(1.2, 0.08, 0.08), [0, y, 0], a); f.translate(X, 0, 0); e.push(f); } for (const k of [-0.58, 0.58]) { const f = place(place(box(0.06, 2.42, 0.08), [k, 0, 0]), [0, 0, 0], a); f.translate(X, 0, 0); e.push(f); } }
    const grp = new THREE.Group(); grp.add(K.mesh(merge(g), fig, { name: 'screens' }), K.mesh(merge(e), mats.gold, { name: 'screen-frames' })); grp.position.set(sx * 9.6, F, HZ - 4.6); grp.rotation.y = -sx * 0.5; room.add(grp);
    const c = Math.cos(-sx * 0.5), n = Math.sin(-sx * 0.5), at = x => [sx * 9.6 + x * c, HZ - 4.6 - x * n]; walk.wall(at(-3.25), at(3.3), { t: 0.32, y0: 1, y1: F + 2.5 });
  } }
  room.add(K.mesh(place(seated({ seed: 4, veil: 0.2, segs: q > 1 ? 96 : 40, rows: q > 1 ? 80 : 34 }), [0, F + 0.09, HZ + 2.75], Math.PI), M.get('alabaster', { color: 0xa79db6, roughness: 0.8 }), { name: 'sitter' })); P.add('cane', hat().translate(0.01, F + 0.09 + 1.045, HZ + 2.73)); walk.post({ x: 0, z: HZ + 2.7, r: 0.5, y0: 1, y1: F + 1.2 });
  P.add('cushion', place(box(0.78, 0.09, 0.78), [1.72, F, HZ + 2.3], 0.64));                                     // the place beside him is free
}
/** The black floor as one sees it from the garden, through the door: a polished stone that shows the room, reckoned from the room's own numbers
 *  (paper, plaster, rafters, table, light) instead of being drawn a second time. */
export function farFloor(fire) {
  return new THREE.ShaderMaterial({ fog: false, uniforms: { uFire: fire }, vertexShader: 'varying vec3 vW; varying float vUp; void main(){ vUp = normal.y; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`uniform vec3 uFire; varying vec3 vW; varying float vUp;
      float line( float x, float w ){ float a = max( fwidth( x ) * 2.5, 1e-4 ), d = abs( fract( x - 0.5 ) - 0.5 ); return mix( 1.0 - smoothstep( w, w + a, d ), 2.0 * w, clamp( a * 1.6 - 0.2, 0.0, 1.0 ) ); }
      void main(){
        if ( vUp < 0.5 ) { gl_FragColor = vec4( 0.010, 0.005, 0.003, 1.0 ); return; }
        vec3 p = vW - vec3( 0.0, ${f3(F)}, ${f3(HZ)} ), v = normalize( vW - cameraPosition ), d = vec3( v.x, max( abs( v.y ), 1e-3 ), v.z );
        float tx = ( ( d.x > 0.0 ? 13.0 : -13.0 ) - p.x ) / ( abs( d.x ) < 1e-4 ? 1e-4 : d.x ), tz = ( ( d.z > 0.0 ? 8.0 : -8.0 ) - p.z ) / ( abs( d.z ) < 1e-4 ? 1e-4 : d.z ), t = min( tx, tz ), y = p.y + d.y * t; vec3 h = p + d * t; bool side = tx < tz;
        float u = side ? h.z : h.x, post = side ? line( ( u - 2.7 ) / 5.35, 0.05 ) : line( ( u - 2.6 ) / 5.2, 0.05 );
        vec3 wood = vec3( 0.050, 0.020, 0.010 ), paper = vec3( 0.46, 0.235, 0.105 ), wall = vec3( 0.20, 0.135, 0.090 ), c = wood;
        float pane = ( 1.0 - line( side ? ( u + 2.67 ) / 0.59 : u / 0.59, 0.045 ) ) * ( 1.0 - line( ( y - 0.42 ) / 0.40, 0.05 ) ), b = 0.04 + 0.05 * t;
        c = mix( c, paper * pane, smoothstep( 0.42 - b, 0.42 + b, y ) * smoothstep( 3.92 + b, 3.92 - b, y ) );
        c = mix( c, wall * ( 1.0 - line( ( y - 5.1 ) / 1.0, 0.09 ) ), smoothstep( 4.36 - b, 4.36 + b, y ) * smoothstep( 7.0 + b, 7.0 - b, y ) ); c = mix( c, paper * ( 1.0 - line( u / 0.34, 0.06 ) ), smoothstep( 6.42 - b, 6.42 + b, y ) * smoothstep( 7.9 + b, 7.9 - b, y ) );
        c = mix( c, wood, post * ( 1.0 - smoothstep( 7.9, 8.3, y ) ) ); if ( ! side && d.z > 0.0 && abs( u ) < 7.8 && y < 4.0 ) c = vec3( 0.012, 0.018, 0.045 );
        c = mix( c, vec3( 0.125, 0.058, 0.026 ) * ( 0.7 + 0.3 * line( ( d.x / d.y * 8.6 + p.x ) / 0.84, 0.3 ) ), smoothstep( 8.0, 8.6, y ) );
        c *= uFire.y; vec2 ax = normalize( d.xz + 1e-5 ); float tc = - dot( p.xz, ax ); if ( tc > 0.0 ) { float r = length( p.xz + ax * tc ), hh = tc / length( d.xz ) * d.y; c += vec3( 1.0, 0.50, 0.17 ) * 0.62 * uFire.y * smoothstep( 1.6, 0.35, r ) * smoothstep( 0.35, 0.6, hh ); if ( length( p.xz + d.xz / d.y * 0.36 ) < 1.8 ) c = vec3( 0.10, 0.045, 0.015 ) * uFire.y; }
        float f = ( 0.05 + 0.62 * pow( 1.0 - clamp( abs( v.y ), 0.0, 1.0 ), 5.0 ) ) * mix( 1.0, 0.55, clamp( t / 24.0, 0.0, 1.0 ) ), rim = exp( - 1.3 * max( length( p.xz ) - 1.7, 0.0 ) );
        gl_FragColor = vec4( vec3( 0.0040, 0.0026, 0.0024 ) + c * f + vec3( 0.040, 0.017, 0.005 ) * rim * uFire.y, 1.0 );
      }` });
}
