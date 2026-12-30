// THE GREAT REED BARQUE that carries him and up to six more over Thoth's river: seventeen metres of bundled reed, a deck one walks on, a striped canopy,
// a square sail that fills and furls, two steering oars, a lamp at the bow and a chart in which a gold bead stands where the boat truly is.
// Everything here lies in the boat's own frame: +x is the bow, y = 0 the water, +z the right-hand side.  Where the boat is, vessel.js says; courses are ferry.js.
import { THREE } from '../common.js';
import { V, lerp, TAU, MeshBuilder, prep, merge, place, fixWinding, box, cyl, lathe, dressed, giveLocal, PAINT_GLSL } from './parts.js';
import { hands } from './things.js';
import { BERTHS, COURSES, courseOf } from './ferry.js';

export const DECK = { y: 0.52, x0: -5.0, x1: 5.0, w: 1.28 };
/** Where they stand who come with him: [ahead, right], in the order they come.  All of them before him, so that he sees everybody as he looks ahead (half his picture is 45 degrees);
 *  the middle of the deck stays free, and the way in over the plank (GANG). */
export const PLACES = [[3.1, 0.92], [3.1, -0.92], [4.1, 0.74], [4.1, -0.74], [1.25, 1.0], [1.25, -1.0]];
/** The plank from a landing: where it lies along the boat, its breadth, how high it goes over the side, how far out it begins; inside, a step on either side. */
export const GANG = { x: 2.1, w: 1.1, top: 1.03, out: 3.45, side: 1.72, step: 0.26 };
/** His own place; with five or six he stands half a metre further back, and the two nearest are in his picture as well. */
export const HIS = [0.3, 0.05], HIS_OF_SIX = [-0.2, 0.05], SEAT = [-3.4, 0];
const L = 17, Y0 = 0.30, H = 0.92, BOW = [2.25, 6.2], STERN = [3.1, 4.8];                                    // how high each end is drawn up, and how late: over the bow one must see where one goes
const at = t => { const x = (t - 0.5) * L, u = Math.abs(t - 0.5) * 2; return { x, u, y: Y0 + (x < 0 ? STERN[0] * Math.pow(u, STERN[1]) : BOW[0] * Math.pow(u, BOW[1])), w: 1.74 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.6)), 0.6) + 0.07, h: H * (1 - 0.55 * u * u) }; };

function hullOf(q) {
  const mb = new MeshBuilder(), n = q ? 72 : 40, m = q ? 18 : 12;
  mb.grid(n, m, (u, v) => { const c = at(u), a = Math.PI + v * Math.PI; return { p: V(c.x, c.y + c.h * (0.55 + Math.sin(a)), Math.cos(a) * c.w), n: V(0, Math.sin(a), Math.cos(a)), occ: 0.1 }; });
  // the two thick rolls of reed along its edge: what one's knees meet
  for (const s of [-1, 1]) mb.grid(n, 10, (u, v) => { const c = at(u), a = v * TAU, r = 0.15 * (1 - 0.45 * c.u * c.u) + 0.02; return { p: V(c.x, c.y + c.h * 0.55 + 0.04 + Math.sin(a) * r, s * (c.w - 0.02) + Math.cos(a) * r), n: V(0, Math.sin(a), Math.cos(a)), occ: 0.05 }; });
  return prep(fixWinding(mb.build()));
}
/** The flower at bow and stern. */
const flower = k => lathe([[0.06, 0, 0, true], [0.10, 0.05, 0, false], [0.08, 0.11, 0, false], [0.10, 0.22, 0, false], [0.17, 0.42, 0, false], [0.28, 0.60, 0, false], [0.36, 0.69, 0, true], [0.33, 0.74, 0, false], [0.17, 0.79, 0, false], [0.001, 0.80, 0, true]].map(([r, y, o, c]) => [r * k, y * k, o, c]), 28);
const deckPlan = () => { const mb = new MeshBuilder(); mb.grid(40, 2, (u, v) => { const c = at(lerp(0.5 - 6.9 / L, 0.5 + 7.0 / L, u)), k = (DECK.y - c.y) / c.h - 0.55, w = k < -1 ? 0 : c.w * Math.sqrt(1 - Math.min(1, k * k)) - 0.03; return { p: V(c.x, DECK.y, lerp(-1, 1, v) * Math.max(0, w)), n: V(0, 1, 0), occ: 0.25 * Math.pow(Math.abs(v * 2 - 1), 6) }; }); return prep(fixWinding(mb.build())); };

/** Reed in bundles by the hull's own measures, ropes round it every ninety centimetres, a painted band under the edge. */
function reedMaterial(S) {
  const m = giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.8 }, 'thoth-barque', `
    float u = abs( vLan.x ) / ${(L / 2).toFixed(2)}, yc = ${Y0.toFixed(2)} + ( vLan.x < 0.0 ? ${STERN[0].toFixed(2)} * pow( u, ${STERN[1].toFixed(2)} ) : ${BOW[0].toFixed(2)} * pow( u, ${BOW[1].toFixed(2)} ) ), hh = ${H.toFixed(2)} * ( 1.0 - 0.55 * u * u ), a = atan( vLan.z, yc + 0.55 * hh + 0.12 - vLan.y ), rise = vLan.y - yc - 0.55 * hh;
    float b = a * 9.0, fw = clamp( 1.0 - fwidth( b ) * 1.3, 0.0, 1.0 ), seam = mix( 0.72, abs( sin( b * 1.5708 ) ), fw ), fib = texture( uNoiseA, vec2( vLan.x * 0.33, a * 3.7 ) ).r, fine = texture( uNoiseA, vec2( vLan.x * 1.9, a * 21.0 ) ).g, rx = abs( fract( vLan.x / 0.9 + 0.5 ) - 0.5 ) * 0.9, wide = max( fwidth( vLan.x ), 0.004 ), rope = 1.0 - smoothstep( 0.040, 0.040 + wide * 1.5, rx );
    vec3 reed = mix( vec3( 0.13, 0.088, 0.032 ), vec3( 0.46, 0.34, 0.15 ), sqrt( seam ) ) * ( 0.55 + 0.62 * fib + 0.35 * fine * fw );
    float gild = smoothstep( 0.80, 0.86, u ); reed = mix( reed, vec3( 0.80, 0.50, 0.15 ) * ( 0.7 + 0.4 * seam ), gild * step( fract( u * 26.0 ), 0.55 ) );
    reed = mix( reed, mod( floor( vLan.x / 0.9 + 0.5 ), 2.0 ) < 0.5 ? vec3( 0.030, 0.075, 0.33 ) : vec3( 0.52, 0.41, 0.24 ) * ( 0.75 + 0.25 * sin( a * 40.0 + vLan.x * 70.0 ) * fw ), rope ); reed *= 1.0 - 0.45 * smoothstep( 0.095, 0.055, rx ) * ( 1.0 - rope );
    reed *= 1.0 - 0.55 * smoothstep( 0.18, -0.06, vLan.y );                                                         // dark and wet where the water stands against it
    diffuseColor.rgb = reed; s.f0 = 0.02; s.film = vec3( 1.0 ); totalEmissiveRadiance += reed * vec3( 0.020, 0.024, 0.036 ); roughnessFactor = mix( 0.82, 0.32, smoothstep( 0.12, -0.02, vLan.y ) ); metalnessFactor = 0.6 * gild * step( fract( u * 26.0 ), 0.55 );`, { pars: 'varying vec3 vLan;' }));
  m.side = THREE.DoubleSide; return m;
}
const deckMaterial = S => giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.62 }, 'thoth-deck', `
    float w = 0.165, i = floor( vLan.z / w ), f = abs( fract( vLan.z / w ) - 0.5 ) * 2.0, off = fract( sin( i * 12.9898 ) * 43758.5453 ), px = fwidth( vLan.z ) / w, len = fract( vLan.x / 3.1 + off ), g = texture( uNoiseA, vec2( vLan.x * 0.22 + off * 7.0, vLan.z * 3.1 ) ).r, h = texture( uNoiseA, vec2( vLan.x * 1.3 + off * 3.0, vLan.z * 14.0 ) ).g;
    vec3 c = mix( vec3( 0.20, 0.105, 0.045 ), vec3( 0.46, 0.27, 0.125 ), g ) * ( 0.80 + 0.30 * off ) * ( 0.82 + 0.34 * h ); c *= 1.0 - 0.72 * smoothstep( 0.93 - px, 0.97 + px, f ) * clamp( 1.4 - px * 2.0, 0.2, 1.0 ); c *= 1.0 - 0.6 * ( 1.0 - smoothstep( 0.0, 0.004 + fwidth( len ), min( len, 1.0 - len ) ) );
    float gold = smoothstep( 0.012, 0.004, abs( abs( vLan.z ) - 0.42 ) - 0.012 ) * step( vLan.x, 5.4 ) * step( -1.0, vLan.x ); c = mix( c, vec3( 0.80, 0.52, 0.16 ), gold * 0.85 );
    diffuseColor.rgb = c; roughnessFactor = mix( 0.42 + 0.3 * h, 0.5, gold ); metalnessFactor = gold * 0.5;`, { pars: 'varying vec3 vLan;' }));
/** Cloth of the canopy and of the cushions: lapis and gold, a fringe at its edge. */
const clothMaterial = S => { const m = giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.75 }, 'thoth-canopy', `
    float k = vLan.y > 1.6 ? vLan.x / 0.62 : vLan.z / 0.30, d = abs( fract( k ) - 0.5 ) * 2.0, px = fwidth( k ) * 2.0, st = smoothstep( 0.5 - px, 0.5 + px, d ), th = 0.86 + 0.28 * texture( uNoiseA, vLan.xz * 2.3 ).r; vec3 c = mix( vec3( 0.60, 0.40, 0.13 ), vec3( 0.022, 0.055, 0.30 ), st ); c = mix( c, vec3( 0.74, 0.66, 0.50 ), 1.0 - smoothstep( 0.03, 0.03 + px, abs( d - 0.5 ) ) );
    if ( vLan.y > 1.6 && vLan.y < 2.34 ) c = mix( vec3( 0.74, 0.48, 0.15 ), vec3( 0.42, 0.055, 0.040 ), step( 0.5, fract( vLan.x / 0.18 + vLan.z / 0.18 ) ) );
    diffuseColor.rgb = c * th; s.f0 = 0.008; s.film = vec3( 1.0 ); totalEmissiveRadiance += c * vec3( 0.018, 0.018, 0.026 );`, { pars: 'varying vec3 vLan;' })); m.side = THREE.DoubleSide; return m; };

const SAIL = { mast: -1.25, half: 3.05, top: 7.55, foot: 3.35 };
/** The sail: linen that the light comes through, a painted sun on it.  uSail: open 0..1, full 0..1. */
function sailMaterial(S, u) {
  const m = giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.85 }, 'thoth-sail', `
    vec2 q = vec2( vLan.z, vLan.y - ${((SAIL.top + SAIL.foot) / 2 + 0.05).toFixed(2)} ); float px = length( fwidth( q ) ) + 1e-4, r = length( q ), a = atan( q.y, q.x ) / 6.2831853 * 16.0, f = abs( fract( a ) - 0.5 ) * 2.0, ink = 0.0, weave = 0.88 + 0.12 * texture( uNoiseA, q * 3.0 ).r; vec3 c = vec3( 0.80, 0.72, 0.57 ) * weave;
    float seam = abs( fract( vLan.z / 0.61 ) - 0.5 ) * 0.61; c *= 1.0 - 0.16 * ( 1.0 - smoothstep( 0.008, 0.008 + px, seam ) );
    if ( r < 0.52 ) { c = vec3( 0.86, 0.53, 0.15 ); ink = 1.0; } else if ( r < 1.45 - 0.42 * f && r > 0.62 ) { c = mod( floor( a ), 2.0 ) < 0.5 ? pig( 0.0 ) : pig( 1.0 ); ink = lineAt( f - 0.96, 0.03, px ); }
    ink = max( ink, lineAt( r - 1.62, 0.035, px ) ); float ed = min( ${SAIL.half.toFixed(2)} - abs( q.x ), min( ${SAIL.top.toFixed(2)} - vLan.y, vLan.y - ${SAIL.foot.toFixed(2)} ) ); if ( ed < 0.34 && ed > 0.12 ) c = pig( 0.0 ); ink = max( ink, max( lineAt( ed - 0.34, 0.02, px ), lineAt( ed - 0.12, 0.02, px ) ) );
    c = mix( c, vec3( 0.86, 0.55, 0.17 ), ink ); diffuseColor.rgb = c; metalnessFactor = ink * 0.3; s.f0 = 0.008; s.film = vec3( 1.0 ); vec3 toL = uSun.xyz; float thru = max( dot( - wN * sign( dot( wN, cameraPosition - vWPos ) ), toL ), 0.0 ); totalEmissiveRadiance += c * uThru * thru * uSun.w + c * vec3( 0.014, 0.016, 0.026 );`, { pars: 'varying vec3 vLan; uniform vec4 uSun; uniform vec3 uThru;\n' + PAINT_GLSL, uniforms: { uSun: u.uSun, uThru: u.uThru } }));
  m.side = THREE.DoubleSide; const first = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { first.call(m, sh, r); sh.uniforms.uSail = u.uSail; sh.uniforms.uTime = u.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uSail; uniform float uTime;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      { float o = uSail.x, v = ( ${SAIL.top.toFixed(2)} - position.y ) / ${(SAIL.top - SAIL.foot).toFixed(2)}, w = position.z / ${SAIL.half.toFixed(2)}; objectNormal = normalize( vec3( 1.0, - uSail.y * 0.9 * cos( 3.14159 * v ), uSail.y * 0.62 * w + ( 1.0 - o ) * 0.9 * cos( v * 28.0 ) ) ); }`).replace('#include <begin_vertex>', `#include <begin_vertex>
      { float o = uSail.x, v = ( ${SAIL.top.toFixed(2)} - position.y ) / ${(SAIL.top - SAIL.foot).toFixed(2)}, w = position.z / ${SAIL.half.toFixed(2)}, belly = sin( 3.14159 * clamp( v * 0.94 + 0.03, 0.0, 1.0 ) ) * ( 1.0 - 0.55 * w * w );
        transformed.y = ${SAIL.top.toFixed(2)} - v * mix( 0.42, ${(SAIL.top - SAIL.foot).toFixed(2)}, o ); transformed.x += uSail.y * 1.15 * belly + ( 1.0 - o ) * ( 0.16 * sin( v * 28.0 + w * 3.0 ) + 0.05 * sin( w * 21.0 ) ) + o * ( 0.05 + 0.07 * ( 1.0 - uSail.y ) ) * sin( uTime * 2.3 + w * 3.1 + v * 4.0 ) * belly; }`); };
  const k = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => 'sail|' + k(); return m;
}

/** The chart: lapis, the river as a gold line, a stud for each stop.  -> { u, v } of a point of the land on the board (0..1), and the picture itself. */
const LAND = { z0: 70, z1: 930, x0: -120, x1: 120 };
export const onChart = (x, z) => { const k = z < 300 ? 0.06 + (z - LAND.z0) / 230 * 0.34 : z < 370 ? 0.40 + (z - 300) / 70 * 0.18 : z < 850 ? 0.58 + (z - 370) / 480 * 0.16 : 0.74 + (z - 850) / 80 * 0.12; return [0.5 + Math.max(-1, Math.min(1, x / 112)) * 0.40, k]; };
export function chartPicture() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 512; const g = c.getContext('2d'), W = c.width, D = c.height, P = (x, z) => { const [u, v] = onChart(x, z); return [v * W, (1 - u) * D]; };      // the river runs along the board from left to right
  const bg = g.createLinearGradient(0, 0, W, D); bg.addColorStop(0, '#0d2160'); bg.addColorStop(0.5, '#122c7c'); bg.addColorStop(1, '#0a1a50'); g.fillStyle = bg; g.fillRect(0, 0, W, D);
  for (let i = 0; i < 260; i++) { const a = Math.sin(i * 91.7) * 43758.5, b = Math.sin(i * 47.3) * 24634.6, x = (a - Math.floor(a)) * W, y = (b - Math.floor(b)) * D; g.fillStyle = `rgba(214,170,92,${0.10 + 0.25 * ((a * 7) % 1 + 1) % 1})`; g.fillRect(x, y, 1.6, 1.6); }
  const line = (pts, w, col) => { g.beginPath(); pts.forEach(([x, z], i) => { const p = P(x, z); if (i) g.lineTo(...p); else g.moveTo(...p); }); g.lineWidth = w; g.strokeStyle = col; g.lineJoin = g.lineCap = 'round'; g.stroke(); };
  // the land: the gate, the lion's court, the canal with its obelisks, the pyramid
  g.fillStyle = 'rgba(226,196,130,.16)'; const area = l => { g.beginPath(); l.forEach(([x, z], i) => { const p = P(x, z); if (i) g.lineTo(...p); else g.moveTo(...p); }); g.closePath(); g.fill(); }; area([[14, 331], [112, 331], [112, 846], [14, 846]]); area([[-14, 331], [-112, 331], [-112, 846], [-14, 846]]);
  for (const k of ['landing>mist', 'mist>sphinx', 'mist>pyramid']) { const r = courseOf(COURSES[k].pts), l = []; for (let s = 0; s <= r.length; s += 4) { const p = r.at(s, {}); l.push([p.x, p.z]); } line(l, 7, 'rgba(228,184,98,.28)'); line(l, 2.6, '#e9bd6a'); }
  const tri = (x, y, s, col) => { g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.98, y + s * 0.62); g.lineTo(x - s * 0.98, y + s * 0.62); g.closePath(); g.fillStyle = col; g.fill(); };
  { const [x, y] = P(0, 929); tri(x + 26, y, 62, '#f2e9d6'); tri(x + 26, y - 47, 15, '#f0c36a'); tri(x + 72, y + 92, 30, '#d9cdb4'); tri(x + 62, y - 104, 36, '#d9cdb4'); } g.lineWidth = 4; g.strokeStyle = '#f2e9d6'; { const [x, y] = P(0, 74); for (const s of [-1, 1]) { g.fillStyle = '#e8d6ae'; g.fillRect(x - 40, y + s * 34 - 24, 22, 48); } }
  { const [x, y] = P(92, 352); g.fillStyle = '#f2e9d6'; g.beginPath(); g.ellipse(x + 10, y - 8, 40, 11, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(x - 24, y - 24, 13, 0, TAU); g.fill(); g.fillStyle = '#e0b055'; g.fillRect(x - 38, y - 34, 27, 8); }
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const [x, y] = P(s * 15, 400 + i * 52); g.fillStyle = '#e0b055'; g.fillRect(x - 1.5, y - 6, 3, 12); }
  for (const b of Object.values(BERTHS)) { const [x, y] = P(b.x, b.z); g.beginPath(); g.arc(x, y, 10, 0, TAU); g.fillStyle = '#0b1848'; g.fill(); g.lineWidth = 3.4; g.strokeStyle = '#ffd98c'; g.stroke(); }
  g.lineWidth = 10; g.strokeStyle = '#d2a24c'; g.strokeRect(5, 5, W - 10, D - 10); g.lineWidth = 2; g.strokeStyle = '#ffe2a4'; g.strokeRect(17, 17, W - 34, D - 34); return c;
}
const BOARD = { x: 4.35, y: 1.42, z: 0, w: 1.02, h: 0.68, tilt: 0.95 };                                    // before the bow, facing aft: one steps up to it and sees the water over it

/** The one great light of a place is set for its stones, far off or in shadow; on cloth and wood before one's eyes it would burn.  For the boat it is dimmed to `k`. */
function dimKey(m, k) { const first = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m); m.onBeforeCompile = (sh, r) => { first.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', THREE.ShaderChunk.lights_pars_begin.replace('light.color = directionalLight.color;', `light.color = directionalLight.color * ${k.toFixed(3)};`)); }; m.customProgramCacheKey = () => 'dim' + k + '|' + key(); return m; }
/** The boat, drawn once for each half that has a berth.  q: 0 low, 1 medium, 2 high; sun: { dir, color, k } what shines through its sail. */
export function buildBarque(engine, S, { q = 2, uTime, sun }) {
  const group = new THREE.Group(); group.name = 'barque'; group.matrixAutoUpdate = false; const { mesh, many } = hands(S, group), gold = S.get('gold'), wood = giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, color: 0x8f5a30, roughness: 0.55 }, 'thoth-spar', 'diffuseColor.rgb *= 0.62 + 0.8 * texture( uNoiseA, vec2( vLan.x * 2.1 + vLan.z * 0.4, vLan.y * 0.7 + vLan.z * 2.0 ) ).g;', { pars: 'varying vec3 vLan;' }));
  const u = { uSail: { value: new THREE.Vector4(0, 0, 0, 0) }, uTime, uSun: { value: new THREE.Vector4(...sun.dir.toArray(), sun.k ?? 1) }, uThru: { value: new THREE.Color(sun.color) } }, soft = { soft: true };
  mesh(hullOf(q), reedMaterial(S), soft); mesh(deckPlan(), deckMaterial(S), { cast: false, soft: true });
  const g = [], sp = [], cl = [];
  for (const t of [0.004, 0.996]) { const c = at(t), k = t < 0.5 ? 1.25 : 1.1; g.push(place(flower(k), [c.x, c.y + c.h * 0.45, 0], [0, 0, t < 0.5 ? 0.55 : -0.55])); }
  // mast, yards, the fittings
  sp.push(place(cyl(0.075, 0.125, 8.6, 14), [SAIL.mast, 0.2, 0]), place(cyl(0.05, 0.05, 2 * SAIL.half + 0.7, 10), [SAIL.mast + 0.12, SAIL.top + 0.05, -(SAIL.half + 0.35)], [Math.PI / 2, 0, 0])); g.push(place(lathe([[0.075, 0, 0, true], [0.13, 0.07, 0, false], [0.05, 0.16, 0, false], [0.10, 0.34, 0, false], [0.001, 0.52, 0, true]], 18), [SAIL.mast, 8.78, 0]), place(cyl(0.17, 0.17, 0.16, 18), [SAIL.mast, DECK.y, 0]));
  // the canopy over the after deck: four posts, a cloth like a low vault, a fringe
  const CX0 = -4.75, CX1 = -2.15, CZ = 1.16; for (const x of [CX0, CX1]) for (const z of [-CZ, CZ]) { sp.push(place(cyl(0.035, 0.042, 1.92, 9), [x, DECK.y - 0.05, z])); g.push(place(lathe([[0.038, 0, 0, true], [0.050, 0.03, 0, false], [0.030, 0.07, 0, false], [0.044, 0.13, 0, false], [0.001, 0.19, 0, true]], 14), [x, 2.40, z])); }
  { const mb = new MeshBuilder(), hw = CZ + 0.16; mb.grid(22, 16, (a, b) => { const z = lerp(-hw, hw, b), x = lerp(CX0 - 0.2, CX1 + 0.2, a); return { p: V(x, 2.42 + 0.34 * (1 - Math.pow(z / hw, 2)) + 0.03 * Math.cos((x - CX0) / (CX1 - CX0) * TAU) * (1 - Math.pow(Math.abs(z / hw), 4)), z), n: V(0, 1, z * 0.5).normalize() }; }); for (const s of [-1, 1]) mb.grid(40, 1, (a, b) => ({ p: V(lerp(CX0 - 0.2, CX1 + 0.2, a), 2.42 - b * (0.12 + 0.04 * Math.abs(Math.sin(a * 40))), s * hw), n: V(0, 0, s) })); cl.push(prep(fixWinding(mb.build()))); }
  // the seat under it, and a low chest before the mast
  sp.push(place(box(0.72, 0.30, 1.9), [-4.25, DECK.y, 0]), place(box(0.10, 0.62, 1.9), [-4.62, DECK.y, 0])); { const c = new THREE.CapsuleGeometry(0.11, 1.55, 6, 14); c.rotateX(Math.PI / 2); c.scale(2.7, 0.85, 1); cl.push(place(prep(c), [-4.22, DECK.y + 0.36, 0])); }
  for (const s of [-1, 1]) sp.push(place(box(GANG.w, GANG.step, 0.42), [GANG.x, DECK.y, s * 1.22]));      // the step inside the bulwark, where the plank comes over
  // the chart's stand
  sp.push(place(cyl(0.035, 0.06, 0.92, 10), [BOARD.x + 0.10, DECK.y, 0])); { const f = [place(box(BOARD.h + 0.09, 0.035, BOARD.w + 0.09), [0, -0.045, 0])]; const m = merge(f); m.rotateZ(Math.PI / 2 - BOARD.tilt); m.translate(BOARD.x, BOARD.y, BOARD.z); g.push(m); }
  // ropes: four stays from the masthead, a line at each corner of the sail
  { const rope = (a, b) => { const d = b.clone().sub(a), c = new THREE.CylinderGeometry(0.012, 0.012, d.length(), 5, 1, true); c.translate(0, d.length() / 2, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); c.translate(a.x, a.y, a.z); return prep(c); }; const top = V(SAIL.mast, 8.4, 0); sp.push(rope(V(7.35, 2.05, 0), top), rope(V(-7.2, 2.75, 0), top), rope(V(-2.4, 0.95, 1.6), top), rope(V(-2.4, 0.95, -1.6), top)); }
  // the lamp at the bow and the one under the canopy
  const LAMPS = [V(6.75, 1.98, 0), V(-4.86, 2.16, 0)]; for (const p of LAMPS) g.push(place(lathe([[0.001, 0, 0, true], [0.035, 0, 0, false], [0.075, 0.025, 0, false], [0.115, 0.085, 0, true], [0.095, 0.075, 0, true], [0.001, 0.045, 0, true]], 20), [p.x, p.y - 0.10, p.z]), ...[0, 1, 2].map(i => place(cyl(0.005, 0.005, p.x > 0 ? 0.5 : 0.42, 4), [p.x + 0.108 * Math.cos(i * TAU / 3), p.y - 0.018, p.z + 0.108 * Math.sin(i * TAU / 3)], [0.20 * Math.sin(i * TAU / 3) * -1, 0, 0.20 * Math.cos(i * TAU / 3)]))); sp.push(place(cyl(0.026, 0.040, 1.55, 9), [7.12, 1.10, 0], [0, 0, 0.20]));
  mesh(merge(sp), wood, soft); mesh(merge(g), gold, soft); mesh(merge(cl), clothMaterial(S), soft);
  const sailM = sailMaterial(S, u), sg = new MeshBuilder(); sg.grid(q ? 30 : 16, q ? 30 : 16, (a, b) => ({ p: V(SAIL.mast + 0.18, lerp(SAIL.top, SAIL.foot, b), lerp(-SAIL.half, SAIL.half, a)), n: V(1, 0, 0) })); const sail = mesh(sg.build(), sailM, soft); sail.frustumCulled = false;
  const yard = new THREE.Group(); yard.matrixAutoUpdate = false; group.add(yard); mesh(place(cyl(0.045, 0.045, 2 * SAIL.half + 0.4, 10), [0, 0, -(SAIL.half + 0.2)], [Math.PI / 2, 0, 0]), wood, { parent: yard, soft: true });
  // two steering oars: the blade in the water, the loom up beside the after deck
  const oarG = merge([place(cyl(0.035, 0.045, 4.6, 9), [0, -1.5, 0]), place(box(0.42, 1.35, 0.045), [0, -2.35, 0])]), oars = many(oarG, wood, [new THREE.Matrix4(), new THREE.Matrix4()], soft); oars.frustumCulled = false; const oq = new THREE.Quaternion(), oe = new THREE.Euler(), om = new THREE.Matrix4(), one = V(1, 1, 1);
  // the board and its bead
  const tex = new THREE.CanvasTexture(chartPicture()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const bg = new THREE.PlaneGeometry(BOARD.w, BOARD.h); bg.rotateX(-Math.PI / 2); bg.rotateY(-Math.PI / 2); bg.rotateZ(Math.PI / 2 - BOARD.tilt); bg.translate(BOARD.x, BOARD.y, BOARD.z);
  const board = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.10, roughness: 0.5 })); board.userData.soft = true; board.updateMatrixWorld(); board.matrixAutoUpdate = false; group.add(board);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(2.2), fog: false })); bead.userData.soft = true; group.add(bead);
  /** From the board's own two axes to the boat's frame. */
  const cs = Math.cos(Math.PI / 2 - BOARD.tilt), sn = Math.sin(Math.PI / 2 - BOARD.tilt), spot = (right, up, over = 0) => { const lx = up, ly = over; return V(BOARD.x + lx * cs - ly * sn, BOARD.y + lx * sn + ly * cs, BOARD.z + right); };
  const beadAt = (x, z) => { const [a, v] = onChart(x, z); bead.position.copy(spot((v - 0.5) * BOARD.w, (0.5 - (1 - a)) * BOARD.h, 0.012)); };
  const dimmed = new Set(); group.traverse(o => { o.castShadow = false; if (sun.on && o.material?.isMeshStandardMaterial && !dimmed.has(o.material) && o.material !== board.material) { dimmed.add(o.material); const own_ = o.material === gold; if (!own_) dimKey(o.material, sun.on); } }); let open = 0, full = 0, steer = 0, rowK = 0;      // (the shadows of a place are drawn once: a boat that moves would leave its own behind)
  const boat = {
    group, wood, uniforms: u, lamps: LAMPS, sail, bead, spot: BOARD,
    flames: LAMPS.map((p, i) => ({ at: p.toArray(), size: i ? 0.7 : 1.15, k: i ? 0.9 : 1.15, color: 0xffa040 })),
    /** want: { open: 0..1, full: 0..1, bend: radians a second, row: where in its stroke, 0..1, or -1, x, z } */
    update(t, dt, want) {
      const k = 1 - Math.exp(-dt * 0.9); open += (want.open - open) * k; full += (want.full * open - full) * (1 - Math.exp(-dt * 0.7)); steer += (Math.max(-0.5, Math.min(0.5, (want.bend || 0) * 1.6)) - steer) * (1 - Math.exp(-dt * 2));
      rowK += ((want.row >= 0 ? 1 : 0) - rowK) * (1 - Math.exp(-dt * 2.2)); const pull = rowK * 0.20 * Math.sin(Math.max(0, want.row ?? 0) * TAU);      // (while she gathers way and while she comes in the two oars help: a slow stroke from side to side)
      u.uSail.value.set(open, full, 0, 0); yard.matrix.makeTranslation(SAIL.mast + 0.18 + 0.10 * full, lerp(SAIL.top - 0.42, SAIL.foot, open), 0); yard.matrixWorldNeedsUpdate = true;
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; oe.set(s * 0.32, steer + pull, 0.62, 'YXZ'); om.compose(V(-6.05, 1.55, s * 1.02), oq.setFromEuler(oe), one); oars.setMatrixAt(i, om); } oars.instanceMatrix.needsUpdate = true;
      beadAt(want.x, want.z); bead.updateMatrix();
    },
    set(o, f) { open = o; full = f; },
  };
  boat.update(0, 0, { open: 0, full: 0, x: BERTHS.landing.x, z: BERTHS.landing.z }); return boat;
}

/** What the water shows of it: two arms behind it, white water under the bow, a dark place under the hull.  uBoat: x, z, cos and sin of its turn; uWay: its speed, 0..1 how much is seen, the light of the foam, time.
 *  Used inside a `river` material: g is the slope of the water (vec2), q the point (vec2); writes g and `wakeFoam`, `wakeDark`. */
export const WAKE_PARS = 'uniform vec4 uBoat, uWay; uniform vec3 uFoam;';
export const WAKE_GLSL = /* glsl */`
    float wakeFoam = 0.0, wakeDark = 0.0; { vec2 bd = q - uBoat.xy, bl = vec2( bd.x * uBoat.z - bd.y * uBoat.w, bd.x * uBoat.w + bd.y * uBoat.z ); float far2 = dot( bl, bl );
      if ( far2 < 4200.0 && uWay.y > 0.001 ) { float sp = clamp( uWay.x / 7.0, 0.0, 1.3 ), aft = 5.5 - bl.x, side = abs( bl.y ), hw = 1.74 * pow( max( 0.0, 1.0 - pow( min( abs( bl.x ) / 8.5, 1.0 ), 2.6 ) ), 0.6 ), n1 = texture( uNoiseA, q * 0.42 + uTime * 0.02 ).r, n2 = texture( uNoiseA, q * 1.37 - uTime * 0.035 ).g, n3 = texture( uNoiseA, q * 4.3 + uTime * 0.05 ).b;
        float arm = side - ( 0.35 + aft * 0.354 ), w = 0.45 + aft * 0.045, fade = smoothstep( 0.0, 3.0, aft ) * exp( - max( aft, 0.0 ) / 24.0 ) * sp;
        float ridge = exp( - arm * arm / ( w * w ) ) * fade, inner = step( side, 0.35 + max( aft, 0.0 ) * 0.354 ) * fade * step( 0.0, aft );
        vec2 out2 = vec2( - 0.33, bl.y < 0.0 ? - 0.94 : 0.94 ); vec2 sl = out2 * ( - 2.0 * arm / w * ridge * 0.42 ) + vec2( cos( bl.x * 2.1 + side * 0.4 ), 0.0 ) * inner * 0.10; sl += ( vec2( n1, n2 ) - 0.5 ) * 0.5 * inner * smoothstep( 3.4, 0.4, side );
        g += vec2( sl.x * uBoat.z + sl.y * uBoat.w, - sl.x * uBoat.w + sl.y * uBoat.z ) * uWay.y;
        float bow = exp( - pow( abs( side - hw - 0.10 ) / 0.30, 2.0 ) ) * smoothstep( -8.0, 5.5, bl.x ) * smoothstep( 8.4, 6.2, bl.x ), stern = smoothstep( 1.9, 0.2, side ) * smoothstep( -6.6, -8.4, bl.x ) * exp( ( bl.x + 8.0 ) / 11.0 );
        wakeFoam = clamp( ( ridge * 0.75 + bow * 1.15 + stern * 0.9 ) * sp, 0.0, 1.0 ) * smoothstep( 0.30, 0.78, n1 * 0.40 + n2 * 0.34 + n3 * 0.26 + 0.26 * bow * sp + 0.10 * stern * sp + 0.12 * ridge ) * uWay.y;
        wakeDark = ( 1.0 - smoothstep( hw + 0.05, hw + 1.1, side ) ) * step( abs( bl.x ), 8.6 ) * 0.8 * uWay.y; } }`;
