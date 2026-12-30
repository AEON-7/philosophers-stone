// Her room (ATLAS 9.4): 14 x 12 m, tile to the breast, plaster like lace above, a honeycomb under a cedar dome with gold stars, and in the
// middle the bed: two steps of lapis, four slim posts, a gold crescent in the light that falls from the eye, and silk from it to the posts.
// Night: the moon comes through the lattice from the sea and lays a field of stars on the floor.
import { adornPassage, balconyGate } from './private-room.js';
import { THREE, NIGHT_LOOK, createStage, createWalk, createMirror, pour, lampLight, sparks, ownEnvironment, stillShadows } from '../common.js';
import { createAir } from '../thoth-air.js';
import { V, lerp, smooth, MeshBuilder, mulberry32, prep, merge, place, box, cyl, lathe, dressed, TILE, wallMaterial, plasterMaterial, cedar, archLine, archWall, trim, ROPE, honeycomb, rectRound, kiteDome } from '../palace-parts.js';
import { hands, bake, shellsLast, teachPattern, lampUniforms, nicheOf, starShallow, FLAT_RIM, divan, M } from './tools.js';
import { buildBed } from './bed.js';
import { dressRoom } from './deco.js';
import { doorLight } from './life.js';
import { HOUR } from './light.js';
import { glimpse } from './silhouette.js';
import { doorView } from './doorviews.js';
import { archTo } from './palace.js';
import { furnisher } from './furnish.js';
import { doorsOf, arrivalsOf } from './plan.js';

/** The light over the bed while somebody lies there (`lying`): where it comes from, its colour and strength, how much of the pour from the dome goes. */
const BY = { lamp: ['1.15', '2.20', '2.35'], his: ['0.55', '2.05', '-2.30'], moon: ['-0.6', '3.4', '-5.5'], warm: [3.6, 1.8, 0.75], cool: [0.10, 0.15, 0.30], pour: 0.4 };
/** A lattice of cedar laths in the figure of the tiles, w wide from x0, kept where keep(x, y) says. */
export function lattice(x0, y0, w, h, cell, keep, { t = 0.05, b = 0.022, knob = 0 } = {}) {
  const mb = new MeshBuilder(), segs = [], C = Math.cos, S = Math.sin;
  for (let j = 0; j < h / cell - 0.01; j++) for (let i = 0; i < w / cell - 0.01; i++) {
    const cx = x0 + (i + 0.5) * cell, cy = y0 + (j + 0.5) * cell;
    for (let k = 0; k < 8; k++) for (const m of [1, -1]) { const a = k * Math.PI / 4, A = [0.5, 0], B = [0.3053, 0.1265 * m], r = ([x, y]) => [cx + (x * C(a) - y * S(a)) * cell, cy + (x * S(a) + y * C(a)) * cell]; segs.push([r(A), r(B)]); }
    for (let k = 0; k < 4; k++) for (const m of [1, -1]) { const a = k * Math.PI / 2 + Math.PI / 4, A = [0.2071, 0], B = [0.0815, 0.0815 * m], r = ([x, y]) => [cx + 0.5 * cell + (x * C(a) - y * S(a)) * cell, cy + 0.5 * cell + (x * S(a) + y * C(a)) * cell]; segs.push([r(A), r(B)]); }
  }
  for (const [A, B] of segs) { if (!keep((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) continue; const l = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = -(B[1] - A[1]) / l * b / 2, ny = (B[0] - A[0]) / l * b / 2, P = (p, s, z) => V(p[0] + nx * s, p[1] + ny * s, z);
    for (const s of [1, -1]) { mb.flat(P(A, 1, s * t / 2), P(B, 1, s * t / 2), P(B, -1, s * t / 2), P(A, -1, s * t / 2), [0, 0, 0, 0], 0, V(0, 0, s)); mb.flat(P(A, s, -t / 2), P(B, s, -t / 2), P(B, s, t / 2), P(A, s, t / 2), [0.2, 0.2, 0.2, 0.2], 0, V(nx * s, ny * s, 0)); } }
  if (knob) { // a turned knob on every joint: no lath shows its cut end
    const seen = new Set(), n = 8, ring = i => [Math.cos(i / n * Math.PI * 2 + 0.39), Math.sin(i / n * Math.PI * 2 + 0.39)]; for (const [A, B] of segs) for (const [x, y] of [A, B]) { const k = Math.round(x * 500) + ',' + Math.round(y * 500); if (seen.has(k) || !keep(x, y)) continue; seen.add(k);
      for (const s of [1, -1]) { const c = mb.v(x, y, s * (t / 2 + knob * 0.45), 0, 0, s), r = []; for (let i = 0; i < n; i++) { const [p, q] = ring(i); r.push(mb.v(x + p * knob, y + q * knob, s * t * 0.30, p * 0.8, q * 0.8, s * 0.6)); } for (let i = 0; i < n; i++) s > 0 ? mb.tri(c, r[i], r[(i + 1) % n]) : mb.tri(c, r[(i + 1) % n], r[i]); } } }
  return mb.build();
}
export const inArch = (line, m = 0) => (x, y) => { let c = false; for (let i = 0, j = line.length - 1; i < line.length; j = i++) { const [xi, yi] = line[i], [xj, yj] = line[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

export async function buildRoom(engine, { q }) {
  const T = HOUR.room, high = q >= 2, mirrorOn = q > 0, moonDir = V(...T.moon).normalize();
  const st = createStage(engine, { ...T, moon: moonDir.toArray(), shadow: { half: 9.5, near: 1, far: 60, at: [0, 3, 0], size: Math.min(4096, engine.tier.shadows * 2), bias: 0.012 } });
  const { scene, S, F, sky } = st; st.key.position.copy(moonDir).multiplyScalar(30).add(st.key.target.position); st.key.shadow.radius = 1.4;
  const room = new THREE.Group(), out = new THREE.Group(); scene.add(room, out);
  const { mesh, many } = hands(S, room), walk = createWalk(), occluders = [], hidden = [];
  const solid = (x0, z0, x1, z1, o = {}) => { walk.box({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, ...o }); const y1 = 5.6; if (!o.y1 || o.y1 > 2.2) occluders.push(x1 - x0 > z1 - z0 ? { type: 'seg', y1, x1: x0, z1: (z0 + z1) / 2, x2: x1, z2: (z0 + z1) / 2, t: (z1 - z0) / 2 } : { type: 'seg', y1, x1: (x0 + x1) / 2, z1: z0, x2: (x0 + x1) / 2, z2: z1, t: (x1 - x0) / 2 }); };

  const W = 7, D = 6, TOP = 5.6, SPRING = 7.3, R = 5.45, EYE = 0.9, H = 4.6;
  const wall = wallMaterial(S, TOP), plaster = plasterMaterial(S), wood = cedar(S), dark = cedar(S, 0x3a1c0e), gold = S.get('gold'), lapis = S.get('lapis', { scale: 1.8 });

  // ---- the four walls
  const doorN = archLine({ a: 1.95, h: 1.45, horse: 0.12, point: 0.10, n: high ? 72 : 40 }), doorS = archLine({ a: 2.1, h: 1.9, horse: 0.10, point: 0.12, lobes: 11, amp: 0.13, n: high ? 176 : 88 }), blind = archLine({ a: 0.98, h: 1.95, horse: 0.14, point: 0.12, lobes: 7, amp: 0.09, n: high ? 98 : 56 }), rope = (line, m, s = 1, mat = gold) => mesh(trim(line, ROPE.map(([a, b]) => [a * s, b * s])), mat, { m });
  const wallAt = (w, holes, m, t = 0.7) => { const g = archWall({ w, h: TOP, t, holes }); mesh(g.face, wall, { m }); if (g.jamb) mesh(g.jamb, plaster, { m }); };
  const mN = M(0, 0, -D), mS = M(0, 0, D, Math.PI), mE = M(W, 0, 0, -Math.PI / 2), mW = M(-W, 0, 0, Math.PI / 2);
  const winN = archLine({ a: 1.18, h: 1.35, horse: 0.14, point: 0.12 }), WX = 4.72; wallAt(W * 2 + 1.4, [{ x: 0, line: doorN }, { x: WX, y: 0.55, line: winN }, { x: -WX, y: 0.55, line: winN }], mN);
  for (const x of [-WX, WX]) { const m = M(x, 0.55, -D); rope(winN, m, 1.1); rope([[1.62, 0], [1.62, 4.40], [-1.62, 4.40], [-1.62, 0]], m, 0.8); } { const g = archWall({ w: W * 2 + 1.4, h: TOP, t: 1.1, holes: [{ x: 0, line: doorS }] }); mesh(g.face, wall, { m: mS }); mesh(g.jamb, wall, { m: mS }); }
  const bays = [-3.55, 0, 3.55].map(x => ({ x, y: 0.62, line: blind.map(([a, b]) => [a, b * 0.86]) }));
  for (const m of [mE, mW]) { wallAt(D * 2, bays, m, 0.72); mesh(place(box(D * 2, TOP, 0.1), [0, 0, -0.80]), wall, { m }); for (const b of bays) { const l = b.line; rope(l.map(([x, y]) => [x + b.x, y + b.y]), m, 0.9); mesh(place(box(2.05, 0.07, 0.86), [b.x, 0.56, -0.30]), S.get('lapis'), { m }); mesh(place(box(2.12, 0.03, 0.90), [b.x, 0.53, -0.30]), gold, { m }); } }
  rope(doorN, mN, 1.5); rope(archLine({ a: 2.12, h: 1.45, horse: 0.12, point: 0.10 }), mN, 0.6); rope(doorS, mS, 1.5); rope(doorS, M(0, 0, D + 1.1), 1.5);
  { // the frame of every door: a rectangle of tile held between gilt ropes
    const al = (w, h) => [[w, 0], [w, h], [-w, h], [-w, 0]]; for (const [m, w, h] of [[mN, 2.62, 5.02], [mS, 2.75, 5.04]]) { rope(al(w, h), m, 1.0); rope(al(w - 0.30, h - 0.30), m, 0.7); } }
  // ---- honeycomb, and the dome of crossing cedar ribs
  { const K = 5, ys = [TOP]; for (let k = 1; k <= K; k++) ys.push(TOP + (SPRING - TOP) * k / K); const hc = honeycomb({ path: rectRound(W, D, R, K), ys, width: 0.44 }), n = high ? nicheOf(6, 6, 10, FLAT_RIM) : nicheOf(4, 4, 5, FLAT_RIM);
    mesh(hc.back, plaster); many(n.shell, plaster, hc.cells, { noAir: true }); hidden.push(many(n.rim, gold, hc.cells, { cast: false, noAir: true }));
    mesh(lathe([[W + 2, TOP - 0.01, 0, true], [R + 0.3, SPRING + 0.02, 0, true]], 8), dark, { receive: false }); }
  const dome = kiteDome({ radius: R, height: H, y: SPRING + 0.16, eye: EYE, m: 24, rib: 0.10, depth: 0.13 });
  { const night = dressed(S, 'lapis', { scale: 0.6 }, 'night-lapis', 'diffuseColor.rgb *= 1.25; totalEmissiveRadiance += vec3( 0.004, 0.010, 0.050 );'), star = dressed(S, 'gold', {}, 'star-gold', 'totalEmissiveRadiance += vec3( 0.30, 0.15, 0.035 );');
    mesh(dome.shell, night); mesh(dome.ribs, wood); many(starShallow(), star, dome.stars, { cast: false, noAir: true }); mesh(lathe([[R + 0.1, SPRING, 0.2, true], [R - 0.10, SPRING, 0, true], [R - 0.16, SPRING + 0.06, 0, false], [R - 0.10, SPRING + 0.14, 0, true], [R - 0.02, SPRING + 0.2, 0, true]], high ? 128 : 64), star);
    const yt = SPRING + 0.16 + H * Math.sin(Math.acos(EYE / R)); mesh(lathe([[EYE + 0.22, yt - 0.14, 0, true], [EYE + 0.02, yt - 0.12, 0, true], [EYE - 0.05, yt - 0.02, 0, false], [EYE - 0.02, yt + 0.6, 0, true]], 64), star); }

  { const e = [place(box(18, 0.2, 15.6), [0, 12.9, 1.2]), place(box(1.0, 7.5, 0.5), [-W, 0, -D - 0.36]), place(box(1.0, 7.5, 0.5), [W, 0, -D - 0.36]), place(box(0.2, 13, 15.8), [W + 1.6, 0, 1.3]), place(box(0.2, 13, 13.6), [-W - 1.6, 0, 0.2])]; for (const s of [-1, 1]) mesh(archWall({ w: 1.12, h: TOP, t: 0.02, holes: [] }).face, wall, { m: M(s * 8.25, 0, -D - 0.70, Math.PI) }); /* the front goes on to the corners of the house */ const o = mesh(merge(e), new THREE.MeshStandardMaterial({ color: 0x050308, roughness: 1 })); o.position.y = 0; mesh(place(box(18, 7.6, 0.2), [0, 5.6, -D - 0.62]), plaster); }
  // ---- the floor: black, still, with stars let into it; a star of water; the thread of water to the door
  const pool = V(-2.35, 0, 3.0), PR = 0.95;
  const floorMat = dressed(S, 'pearlfloor', { mirror: mirrorOn, color: 0x0c0b12, vein: 0.35, glow: 0, lustre: 0.1, slab: null, roughness: 0.11 }, 'night-floor', /* glsl */`
    vec2 p = vWPos.xz; float b = max( abs( p.x ) - 6.15, abs( p.y ) - 5.15 ), px = length( fwidth( p ) ); if ( p.y > 7.1 || p.y < -6.72 ) b = -1.0;
    vec3 c = diffuseColor.rgb, e = vec3( 0.0 ); float r = roughnessFactor, m = 0.0;
    if ( b > 0.0 && b < 0.55 && abs( p.y ) < 5.9 ) { tile( vec2( p.x, p.y - 5.15 ) / 0.55, 0.020, c, r, m, e, 0.0 ); c *= 0.8; diffuseColor.rgb = c; roughnessFactor = r; metalnessFactor = m; s.mirror *= 0.35; }
    else if ( b < 0.0 ) { float id, d = zel( p / 1.75 + 0.5, id ), w = 0.0055, q = px / 1.75, ln = ( 1.0 - smoothstep( w, w + q, d ) ) * min( 1.0, w * 2.2 / q + 0.15 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.54, 0.16 ), ln ); metalnessFactor = ln * 0.6; roughnessFactor = mix( roughnessFactor, 0.30, ln ); s.mirror *= 1.0 - ln * 0.8;
      if ( id == 2.0 || id == 4.0 ) { vec3 k = vec3( 0.40, 0.40, 0.47 ) * ( 0.75 + 0.5 * texture( uNoiseA, p * 0.21 ).r ); diffuseColor.rgb = mix( k, diffuseColor.rgb, ln ); s.mirror *= 0.75; }
      if ( id < 0.5 || id == 3.0 ) { diffuseColor.rgb = mix( vec3( 0.02, 0.06, 0.42 ), diffuseColor.rgb, ln ); s.mirror *= 0.5; } }
    if ( b > -0.03 && b < 0.0 || b > 0.55 && b < 0.58 ) { diffuseColor.rgb = vec3( 0.86, 0.54, 0.16 ); metalnessFactor = 0.6; }`, { pars: TILE });
  const starLine = (r, n = 8, k = 0.765) => Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI, q = i % 2 ? r * k : r; return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q); });
  const fs = new THREE.Shape([[-W - 0.7, -9.6], [W + 0.7, -9.6], [W + 0.7, 10.3], [-6.2, 10.3], [-6.2, 16], [-9.8, 16], [-9.8, 6.9], [-W - 0.7, 6.9]].map(([x, z]) => new THREE.Vector2(x, -z))); fs.holes.push(new THREE.Path(starLine(PR).map(p => new THREE.Vector2(p.x + pool.x, p.y - pool.z))));
  const floor = mesh(new THREE.ShapeGeometry(fs).rotateX(-Math.PI / 2), floorMat, { cast: false }); floor.userData.keep = true; calm(floorMat);
  { const lip = starLine(PR), L = lip.concat([lip[0], lip[1]]).map(p => [p.x, p.y]), g = trim(L, [[-0.02, 0.0], [-0.02, 0.025], [0.02, 0.05], [0.09, 0.05], [0.12, 0.025], [0.12, 0.0]]); g.rotateX(-Math.PI / 2); mesh(g, plaster, { m: M(pool.x, 0, pool.z) });
    const g2 = trim(L, [[0.12, 0.0], [0.12, 0.014], [0.17, 0.014], [0.17, 0.0]]); g2.rotateX(-Math.PI / 2); mesh(g2, gold, { m: M(pool.x, 0, pool.z) }); }
  const water = mesh(new THREE.ShapeGeometry(new THREE.Shape(starLine(PR))).rotateX(-Math.PI / 2), dressed(S, 'pearlfloor', { mirror: mirrorOn, color: 0x03141c, vein: 0, glow: 0, lustre: 0, slab: null, roughness: 0.05 }, 'star-water', /* glsl */`
    vec2 q = ( vWPos.xz - vec2( ${pool.x.toFixed(2)}, ${pool.z.toFixed(2)} ) ); float r = length( q ), w = exp( - r * 2.2 ) * cos( r * 42.0 - uTime * 3.0 ); vec2 g = q / max( r, 0.01 ) * w * 0.10; normal = normalize( ( viewMatrix * vec4( normalize( vec3( g.x, 1.0, g.y ) ), 0.0 ) ).xyz ); s.f0 = 0.05;`), { cast: false, m: M(pool.x, 0.012, pool.z), soft: true }); water.userData.keep = true; calm(water.material);

  // the moon stands in the mirror already: its own glint on the polished stone is held back, or it would blind whoever faces the door
  function calm(m) { const b = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { b.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = reflectedLight.directSpecular / ( 1.0 + reflectedLight.directSpecular * 1.6 );'); }; }
  // ---- the lattice across the door to the sea, with a doorway in it, and the balcony
  { const inner = archLine({ a: 1.08, h: 1.5, horse: 0.12, point: 0.12 }), A = inArch(doorN), B = inArch(inner), g = lattice(-2.4, 0.0, 4.8, 5.4, 0.30, (x, y) => A(x, y) && !B(x, y), { b: 0.026, t: 0.05 }); mesh(g, wood, { m: M(0, 0, -D - 0.42) });
    { const K = inArch(winN), g2 = lattice(-1.5, -0.1, 3.0, 4.6, 0.30, K, { b: 0.026, t: 0.05 }); for (const x of [-WX, WX]) { mesh(g2.clone(), wood, { m: M(x, 0.55, -D - 0.42), noBeam: x > 0 }); rope(winN, M(x, 0.55, -D - 0.40), 0.8, wood); } }
    rope(inner, M(0, 0, -D - 0.40), 0.9, wood); rope(inner.map(([x, y]) => [x, y]), M(0, 0, -D - 0.36), 0.45); rope(doorN, M(0, 0, -D - 0.40), 0.8, wood); mesh(place(box(1.0, 0.10, 0.10), [1.5, 1.15, -D - 0.42]), wood); mesh(place(box(1.0, 0.10, 0.10), [-1.5, 1.15, -D - 0.42]), wood); }
  { const g = [place(box(15, 0.10, 0.42), [0, 0.82, -9.35]), place(box(14.6, 0.06, 0.20), [0, 0, -9.35])]; for (let i = -7; i <= 7; i++) if (Math.abs(i) < 4) g.push(place(box(0.22, 0.82, 0.30), [i * 2, 0, -9.35])); for (const s of [-1, 1]) { if (s < 0) g.push(place(box(0.42, 0.10, 2.6), [s * 7.25, 0.82, -7.95]), place(box(0.32, 0.82, 2.4), [s * 7.25, 0, -7.9])); g.push(place(box(0.54, 1.06, 0.54), [s * 7.25, 0, -9.3]), place(box(0.64, 0.08, 0.64), [s * 7.25, 1.06, -9.3])); } g.push(place(box(15.4, 0.5, 0.3), [0, -0.52, -9.6])); const rail = plasterMaterial(S, { color: 0xa79d92, roughness: 0.75 }); calm(rail); mesh(merge(g), rail, { parent: out, cast: false }); mesh(lattice(-7, 0.05, 14, 0.78, 0.39, (x, y) => y > 0.05 && y < 0.83 && Math.abs(x - Math.round(x / 2) * 2) > 0.09, { b: 0.030, t: 0.05, knob: high ? 0.024 : 0 }), rail, { parent: out, cast: false, m: M(0, 0, -9.35) }); }
  { const sea = new THREE.Mesh(prep(new THREE.CircleGeometry(2700, 96).rotateX(-Math.PI / 2)), new THREE.ShaderMaterial({ transparent: true, uniforms: { uNoiseA: S.uniforms.uNoiseA, uNoiseN: S.uniforms.uNoiseN || { value: S.noise.N }, uTime: S.uniforms.uTime, uM: { value: moonDir } }, vertexShader: 'varying vec3 vP; void main(){ vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }',
      fragmentShader: `uniform sampler2D uNoiseA, uNoiseN; uniform float uTime; uniform vec3 uM; varying vec3 vP; void main(){ vec3 v = normalize( vP - cameraPosition ); vec2 q = vP.xz; vec2 n = ( texture2D( uNoiseN, q * 0.013 + uTime * 0.002 ).xy + texture2D( uNoiseN, q * vec2( 0.05, 0.09 ) - uTime * 0.004 ).xy - 1.0 ) * 0.42; vec3 N = normalize( vec3( n.x, 1.0, n.y ) ), r = reflect( v, N ); float s = pow( max( dot( r, uM ), 0.0 ), 260.0 ), f = 0.03 + 0.97 * pow( 1.0 - max( dot( - v, N ), 0.0 ), 5.0 );
        vec3 c = mix( vec3( 0.002, 0.006, 0.022 ), vec3( 0.030, 0.045, 0.12 ), f ) + vec3( 0.75, 0.85, 1.1 ) * s * 1.6; float h = smoothstep( 300.0, 1200.0, length( q ) ); c = mix( c, vec3( 0.035, 0.05, 0.13 ), h * 0.8 ); gl_FragColor = vec4( c, 1.0 - smoothstep( 1100.0, 2650.0, length( q ) ) ); }` })); sea.position.set(0, -26, 0); sea.renderOrder = -1; sea.updateMatrixWorld(); out.add(sea); }

  { // the far side of the bay, a few lamps in it, and the low stars
    const far = new MeshBuilder(), hill = x => -3 + smooth(-620, -470, x) * smooth(340, 190, x) * (12 + 34 * Math.exp(-Math.pow((x + 150) / 90, 2)) + 22 * Math.exp(-Math.pow((x + 330) / 120, 2)) + 5 * Math.sin(x * 0.05) + 3 * Math.sin(x * 0.13)); for (let i = 0; i < 160; i++) { const x0 = -620 + i * 6, x1 = x0 + 6; far.flat(V(x0, -30, -900), V(x1, -30, -900), V(x1, -26 + hill(x1), -900), V(x0, -26 + hill(x0), -900), [0, 0, 0, 0], 0, V(0, 0, 1)); } out.add(new THREE.Mesh(far.build(), new THREE.MeshBasicMaterial({ color: 0x0b1232, fog: false })));
    const r = mulberry32(12), L = []; for (let i = 0; i < 520; i++) { const a = -1.0 + 1.7 * r(), e = 0.02 + 0.42 * r(), k = Math.pow(r(), 3); L.push({ at: [Math.sin(a) * Math.cos(e) * 1000, Math.sin(e) * 1000, -Math.cos(a) * Math.cos(e) * 1000], size: 4 + 7 * k, k: 0.30 + 1.0 * k, color: r() < 0.3 ? 0xffe0b8 : 0xc8d8ff }); } for (let i = 0; i < 9; i++) { const x = -240 + r() * 190; L.push({ at: [x, -24 + hill(x) * 0.35 * r(), -895], size: 7, k: 0.8, color: 0xffa850 }); } for (const [x, z] of [[-150, -420], [-62, -300], [54, -520], [188, -360], [-260, -560]]) L.push({ at: [x, -24.6, z], size: 3.2, k: 0.9, color: 0xffa850 }); // fishing boats, each with its lamp
 scene.add(sparks(engine, L, { halo: 0.2, heart: 0.35, min: 1.6 })); }

  const lamps = [[4.75, 3.15, -3.3, 0.85], [-5.0, 3.1, 1.9, 0.95], [4.7, 3.6, 1.6, 1.0]], hang = [[-8.0, 3.3, 8.5, 0.8, 5.6], [-3.6, 3.3, 8.5, 0.8, 5.6], [-5.9, 3.0, -8.0, 0.7, 5.8], [6.75, 4.55, -7.95, 0.62, 5.8]];
  // ---- the front of her room, seen from the balcony: an eave of cedar and glazed tile over the doors
  { const m = M(0, 0, -D - 0.7, Math.PI), roofTile = S.get('lapis', { scale: 2, color: 0x0f3f58 }), g = [], tl = []; mesh(place(box(15.4, 0.12, 1.5), [0, 5.86, 0.6]), wood, { m }); mesh(place(box(15.4, 0.34, 0.3), [0, 5.5, 0.1]), wood, { m }); for (let i = 0; i < 36; i++) g.push(place(box(0.12, 0.18, 1.2), [-7.5 + (i + 0.5) * 0.4167, 5.68, 0.62])); mesh(merge(g), wood, { m, cast: false });
    for (let i = 0; i < 62; i++) tl.push(m.clone().multiply(M(-7.6 + i * 0.249, 6.28, 0.45, 0, 1, 0.42))); many(prep(new THREE.CylinderGeometry(0.108, 0.108, 1.9, high ? 7 : 4, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2)), roofTile, tl, { cast: false }); }

  const seen = (to, deep) => doorView('room', to, scene.userData.views ||= [], { deep, low: q === 0 });
  // ---- the bent passage: from the honeycomb hall one turns twice before the door of her room stands open.  Two arms, 2.8 m wide
  const X0 = -9.4, X1 = -6.6, XE = 3.0, Z1 = D + 1.1, Z2 = 9.9, Z3 = 15.4, small = archLine({ a: 1.05, h: 2.0, horse: 0.15, point: 0.12, lobes: 7, amp: 0.10, n: high ? 98 : 56 });
  { const face = (len, m, holes = [], t = 0.4) => { const g = archWall({ w: len, h: TOP, t, holes }); mesh(g.face, wall, { m }); if (g.jamb) mesh(g.jamb, plaster, { m }); return m; };
    face(XE - X1, M((XE + X1) / 2, 0, Z2, Math.PI)); face(X1 - X0, M((X0 + X1) / 2, 0, Z2, Math.PI), [{ x: 0, line: small }], 0.5); face(X1 - X0, M((X0 + X1) / 2, 0, Z2 + 0.5), [{ x: 0, line: small }], 0.02);      // the inner arch, seen from both sides
    face(Z3 - Z1, M(X0, 0, (Z1 + Z3) / 2, Math.PI / 2)); face(Z3 - Z2, M(X1, 0, (Z2 + Z3) / 2, -Math.PI / 2)); face(1.9, M(-8.6, 0, Z1));
    { const l = archTo(2.5, 3.8, { horse: 0.07, n: high ? 72 : 40 }), m = M(XE, 0, (Z1 + Z2) / 2, -Math.PI / 2); face(Z2 - Z1, m, [{ x: 0, line: l }], 0.6); rope(l, m, 0.7);       // the way to the Hall of Gowns
      const view = seen('gowns', 1.6), v = doorLight(S, { w: 2.6, h: 3.8, color: 0xffb0a0, k: view.taken ? 0.16 : 0.6 }), b = glimpse(S, { w: 2.8, h: 4.2, arch: [2.5, 3.8], color: 0xffa080, view }), h = new THREE.Group(); v.position.z = -0.75; b.position.z = -1.6; for (const o of [v, b]) { o.updateMatrix(); h.add(o); } h.applyMatrix4(m); room.add(h); mesh(merge([place(box(2.9, 4.4, 0.1), [0, 0, -1.8]), place(box(0.1, 4.4, 1.3), [-1.45, 0, -1.2]), place(box(0.1, 4.4, 1.3), [1.45, 0, -1.2]), place(box(2.9, 0.1, 1.3), [0, 4.3, -1.2])]), dark, { m }); walk.floor({ rect: [XE - 0.2, Z1 + 0.1, XE + 1.4, Z2 - 0.1] }, 0); solid(XE + 1.3, Z1, XE + 1.5, Z2); }
    rope(small, M((X0 + X1) / 2, 0, Z2, Math.PI), 1.2); rope(small, M((X0 + X1) / 2, 0, Z2 + 0.52), 1.2); for (const m of [M((X0 + X1) / 2, 0, Z2, Math.PI), M((X0 + X1) / 2, 0, Z2 + 0.52)]) rope([[1.32, 0], [1.32, 4.5], [-1.32, 4.5], [-1.32, 0]], m, 0.7);
    mesh(merge([place(box(XE - X0 + 0.8, 0.3, 3.4), [(X0 + XE) / 2, TOP, (Z1 + Z2) / 2 + 0.1]), place(box(3.6, 0.3, Z3 - Z2 + 1.2), [(X0 + X1) / 2, TOP, (Z2 + Z3) / 2 + 0.3])]), dark); const b = []; for (let i = 0; i < 16; i++) b.push(place(box(0.14, 0.2, 2.8), [X0 + 0.4 + i * 0.8, TOP - 0.2, (Z1 + Z2) / 2])); for (let i = 0; i < 6; i++) b.push(place(box(2.8, 0.2, 0.14), [(X0 + X1) / 2, TOP - 0.2, Z2 + 1.1 + i * 0.8])); mesh(merge(b), wood, { cast: false });
    // the way back to the hall
    const m = M((X0 + X1) / 2, 0, Z3 - 0.5, Math.PI); face(X1 - X0, m, [{ x: 0, line: small }], 0.5); rope(small, m, 1.2); rope([[1.32, 0], [1.32, 4.5], [-1.32, 4.5], [-1.32, 0]], m, 0.7); mesh(place(box(3.4, TOP, 0.2), [0, 0, -1.2]), dark, { m }); const view = seen('court', 1.0), v = doorLight(S, { color: 0xff9436, k: view.taken ? 0.22 : 0.85 }), h = new THREE.Group(); v.position.set(0, 0, -0.42); v.updateMatrix(); h.applyMatrix4(m); h.add(v); { const b = glimpse(S, { w: 2.8, h: 4.4, arch: [2.1, 3.9], color: 0xff9436, view }); b.position.z = -1.0; b.updateMatrix(); b.userData.soft = true; h.add(b); } room.add(h);
    walk.floor({ rect: [X0, Z1 - 0.6, XE, Z2 + 0.2] }, 0); walk.floor({ rect: [X0, Z2 - 0.2, X1, Z3 + 0.3] }, 0);
    solid(X1 - 0.02, Z2 - 0.03, XE + 0.4, Z2 + 0.5); solid(XE - 0.14, Z1 - 0.2, XE + 1.5, Z1 + 0.15); solid(XE - 0.14, Z2 - 0.15, XE + 1.5, Z2 + 0.2); solid(X0 - 0.5, Z1 - 0.4, X0 + 0.02, Z3 + 0.5); solid(X1 - 0.02, Z2, X1 + 0.5, Z3 + 0.5); solid(-10, D + 0.4, -W, Z1 + 0.02);
    for (const z of [Z2 + 0.26, Z3 - 0.25]) { solid(X0, z - 0.36, -9.06, z + 0.36); solid(-6.94, z - 0.36, X1, z + 0.36); } solid(X0, Z3 + 0.45, X1, Z3 + 0.7); }

  adornPassage({ S, mesh, M, gold, rope, high });

  // ---- where one walks: the room, the steps of the bed, the doorway in the lattice, the balcony
  walk.floor({ rect: [-W, -D - 1, W, D + 1.2] }, 0); walk.floor({ rect: [-2.25, -2.15, 2.25, 2.15] }, 0.17); walk.floor({ rect: [-1.85, -1.75, 1.85, 1.75] }, 0.34); walk.floor({ rect: [-W, -9.25, W, -D - 0.6] }, 0);
  solid(-W - 0.7, -D - 0.86, -1.06, -D + 0.14); solid(1.06, -D - 0.86, W + 0.7, -D + 0.14); solid(2.12, D - 0.14, W + 0.7, Z1 + 0.13); solid(-W - 0.7, D - 0.14, -2.12, Z1 + 0.13); solid(W - 0.13, -D, W + 0.8, D + 0.2); solid(-W - 0.8, -D, -W + 0.13, D + 0.2);
  solid(-W - 0.4, -9.8, W + 0.4, -9.17, { y1: 1.3 }); solid(-W - 0.8, -9.8, -W, -D - 0.6, { y1: 1.3 });
  { // the east end of the balcony: an arch to the loggia round the corner of the house (none of it is seen from the bed's view)
    const l = archTo(2.3, 4.0, { lobes: 9, n: high ? 108 : 60 }), m = M(7.7, 0, -7.95, -Math.PI / 2); balconyGate({ S, mesh, M, gold, dark, plaster, wall, rope, high, line: l, m, parent: out, top: TOP }); const view = seen('loggia', 1.2), v = doorLight(S, { w: 2.4, h: 4.0, color: 0x6f9cf0, k: view.taken ? 0.16 : 0.6 }), b = glimpse(S, { w: 2.8, h: 4.5, arch: [2.3, 4.0], color: 0x6a88ff, view }), h = new THREE.Group(); v.position.z = -0.3; b.position.z = -1.2; for (const o of [v, b]) { o.updateMatrix(); h.add(o); } h.applyMatrix4(m); out.add(h);
    walk.floor({ rect: [W - 0.1, -9.1, 9.0, -6.8] }, 0); mesh(place(box(1.6, 0.02, 2.5), [8.2, 0, -7.95]), lapis, { parent: out }); mesh(place(box(0.10, 0.026, 2.5), [7.46, 0, -7.95]), gold, { parent: out }); solid(W + 0.3, -9.9, 9.2, -9.12); solid(W + 0.6, -6.78, 9.2, -6.3); solid(8.95, -9.4, 9.2, -6.5); }
  solid(-1.46, -1.38, 1.52, 1.38, { y1: 1.9 }); walk.deny({ disc: [pool.x, pool.z, PR + 0.24] }, { name: 'the star of water' }); walk.post({ x: 3.9, z: 3.3, r: 0.58, y1: 0.8 }); for (const [x, z] of [[1.25, 0.2], [0.95, -0.85], [-1.15, 0.45], [1.35, 0.95], [-0.95, -0.75]]) walk.post({ x: 3.9 + x, z: 3.3 + z, r: 0.34, y1: 0.4 });
  { const hue = [0x8fd0d4, 0xf1e7d8, 0xc88838, 0x14277c].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 })); divan({ mesh, m: M(-6.98, 0, -7.95, Math.PI / 2), len: 2.0, tile: plaster, wood, cloth: new THREE.MeshStandardMaterial({ color: 0xd9cfbe, roughness: 0.8 }), colours: hue, gold, seed: 5 }); walk.box({ x: -6.55, z: -7.95, w: 0.9, d: 2.1, y1: 1 }); }

  // ---- the bed
  const bed = new THREE.Group(); room.add(bed); const { thin, aside, press, sunk } = buildBed({ S, bed, mesh, many, M, gold, wood, dark, lapis, plaster, F, high, dressed });
  const flames = dressRoom({ S, room, mesh, many, M, gold, wood, dark, lapis, plaster, lamps, hang, high, W, D, pool });

  // what one can use: the bed (two can lie in it, two sit on its foot), the divan and the rail of the balcony, the cushions round the low table
  const U = furnisher({ mesh, many, mat: {}, walk, high }), I = M(0, 0, 0), furniture = [];
  for (const s of [-1, 1]) { furniture.push({ id: s < 0 ? 'bed-left' : 'bed-right', title: 'The Canopy Bed', note: 'Lie down and look up into the dome of stars; any step gets you up again.', use: 'lie', at: [0.35, 1.15, s * 0.66], size: [2.0, 0.9, 1.25], focus: { pos: [0.42, 1.38, s * 0.62], look: [-1.7, 8.0, s * 0.25], fov: 80 }, up: [-0.4, s * 1.95, 0.17], with: s < 0 ? 'bed-right' : 'bed-left' });
    furniture.push(U.seat(I, s < 0 ? 'bed-foot-left' : 'bed-foot-right', { x: 0, z: 0, title: 'The foot of the bed' }).use); Object.assign(furniture.at(-1), { at: [-1.35, 0.95, s * 0.58], size: [0.7, 0.8, 1.1], eye: 1.50, focus: { pos: [-1.38, 0.17, s * 0.58], look: [-7, 1.7, s * 0.3], fov: 62 }, up: [-2.3, s * 0.58, 0], with: s < 0 ? 'bed-foot-right' : 'bed-foot-left' }); }
  [-1, 1].forEach((s, i) => furniture.push(U.seat(M(-6.98, 0, -7.95, Math.PI / 2), `balcony-divan-${i + 1}`, { x: s * 0.48, z: 0.52, w: 0.98, up: [s * 0.48, 1.42], look: [s * 3 + 6, 1.6, 9], with: `balcony-divan-${2 - i}` }).use));
  [-4.4, -2.7, 2.7, 4.4].forEach((x, i) => furniture.push({ id: `balcony-rail-${i + 1}`, title: 'The rail over the sea', use: 'lean', at: [x, 0.5, -9.35], size: [1.6, 1.0, 0.46], focus: { pos: [x, 0, -8.98], look: [x * 1.6, -1, -40], fov: 62 }, up: [x, -8.5, 0], with: `balcony-rail-${i ^ 1 ? (i ^ 1) + 1 : 1}` }));
  [[1.25, 0.2], [0.95, -0.85], [-1.15, 0.45], [1.35, 0.95], [-0.95, -0.75]].forEach(([x, z], i) => { const l = Math.hypot(x, z), k = [x / l, z / l]; furniture.push({ id: `cushion-${i + 1}`, title: 'A cushion at the low table', use: 'sit', eye: 1.02, at: [3.9 + x, 0.2, 3.3 + z], size: [0.75, 0.42, 0.75], focus: { pos: [3.9 + x, 0, 3.3 + z], look: [3.9 - x * 2.4, 0.95, 3.3 - z * 2.4], fov: 64 } }); });

  // ---- light
  const yEye = SPRING + 0.16 + H * Math.sin(Math.acos(EYE / R)), shaft = pour(st, { radius: 1.75, top: 0.86, height: yEye - 0.6, color: T.pour.color, strength: T.pour.strength, edge: 0.35, comb: 0.65, rays: 7, head: 1.3, headLength: 2.2, foot: 0.2, soft: 1.3, steps: 16 }); shaft.position.y = 0.6; shaft.updateMatrixWorld(); scene.add(shaft);
  // who lies on the bed lies in the beam itself: looking up through all of it one would see a bright fog and no stars.  So it gives way, and the silk with it, as the eye comes in under the canopy
  const under = p => { const k = 1 - smooth(1.10, 1.80, Math.hypot(p.x, p.z)); return k * (1 - smooth(3.0, 4.2, p.y)); }, beamK = shaft.material.uniforms.uK.value, beam0 = beamK.x; let hush = 0, lain = 0;
  const motes = F.motes({ radius: 1.7, height: 11, count: high ? 420 : 160, beamRadius: 1.5, size: 0.016, intensity: 1.0 }); scene.add(motes);
  scene.add(sparks(engine, flames));
  const tune = { ...lampUniforms(T.lamps), uLPos: { value: lamps.map(l => V(l[0], l[1], l[2])) }, uBed: { value: V(0, 0, 0) }, uBedM: { value: V(0, 0, 0) } }, dim = !st.shadows; if (dim) Object.assign(tune, { uMoonD: { value: moonDir }, uMoonC: { value: st.key.color.clone().multiplyScalar(st.key.intensity) } }), st.key.intensity = 0;
  bake(room); bake(out); room.updateMatrixWorld(true); out.updateMatrixWorld(true); shellsLast(room); shellsLast(out); sky.object.renderOrder = 4; // the sky after the stone: only what is seen of it is painted
  const pour0 = tune.uPour.value.clone();
  const lit = { key: 'celina', uniforms: tune, pars: `uniform vec3 uPour, uBounce, uLant, uCove, uSea, uPass, uLPos[3], uBed, uBedM; ${dim ? `uniform vec3 uMoonD, uMoonC; float zel( vec2 q, out float id );
      // where no shadows are drawn (low tier): the moon through the lattice of the door and the two windows, reckoned from their shapes
      float hoof( vec2 p, vec3 a ){ p.x = abs( p.x ); float R = a.x * a.z, c = a.y + sqrt( max( R * R - a.x * a.x, 0.0 ) ); vec2 e = vec2( p.x, ( p.y - c ) / 1.18 ); return max( p.y < a.y && p.y > 0.0 ? smoothstep( 0.02, -0.02, p.x - a.x ) : 0.0, p.y >= a.y ? smoothstep( 0.02, -0.02, length( e ) - R ) : 0.0 ); }
      float moonOpen( vec3 P ){ if ( P.z < -6.5 ) return 1.0; if ( P.z > 6.0 ) return 0.0; float s = ( P.z + 6.42 ) / 0.934, x = P.x + 0.260 * s, y = P.y + 0.248 * s, id, k = 0.03 + 0.012 * s; float w = x > 0.0 ? x - 4.72 : x + 4.72;
        float d = hoof( vec2( x, y ), vec3( 1.95, 1.45, 1.12 ) ), i = hoof( vec2( x, y ), vec3( 1.08, 1.5, 1.12 ) ), v = hoof( vec2( w, y - 0.55 ), vec3( 1.18, 1.35, 1.14 ) ); if ( d + v <= 0.0 ) return 0.0;
        float l = zel( ( abs( w ) < 1.5 ? vec2( w + 1.5, y - 0.45 ) : vec2( x + 2.4, y ) ) / 0.30, id ); l = smoothstep( 0.043 - k, 0.043 + k, l ); float tb = max( 0.0, P.z - 1.32 ) / 0.94, sh = P.z > -1.27 ? max( smoothstep( 0.96, 1.12, P.y + 0.25 * tb ), smoothstep( 1.30, 1.60, abs( P.x + 0.262 * tb ) ) ) : 1.0; return sh * max( v * l, max( i, d * l ) ); }` : ''}`, glsl: /* glsl */`
      ${dim ? 'if ( FACES( uMoonD ) ) { float op = moonOpen( P ); if ( op > 0.001 ) beam( uMoonD, uMoonC * op ); }' : ''}
      if ( P.z < -6.72 ) { starNear( vec3( -5.9, 3.0, -8.0 ), uPass * 0.55, 6.0, 0.7 ); starNear( vec3( 6.75, 4.55, -7.95 ), uPass * 0.62, 6.5, 1.9 ); lamp( vec3( 6.3, 1.9, -8.6 ), uPass * 0.13, 4.5 ); wide( vec3( 0.0, -1.0, -0.45 ), vec3( 1.25, 1.05, 1.35 ) ); } // the balcony: the moon and one lamp
      else if ( P.z > 7.08 ) { // the passage has its own lamps
        starNear( vec3( -8.0, 3.3, 8.5 ), uPass, 7.5, 0.3 ); starNear( vec3( -3.6, 3.3, 8.5 ), uPass, 7.5, 1.1 ); lamp( vec3( -8.0, 1.2, 12.4 ), uPass * 0.16, 6.0 ); lamp( vec3( 2.75, 1.45, 8.5 ), uPass * 0.10, 3.0 ); if ( P.z < 9.95 ) { vec3 dq = vec3( 0.0, 2.6, 2.0 ) - P; beam( normalize( dq ), uBounce * 1.4 * ( 1.0 - smoothstep( 1.6, 3.4, abs( P.x + ( P.z - 7.0 ) * 0.1 ) ) ) / dot( dq, dq ) ); }
      } else {
      float r = length( P.xz ), rad = mix( 1.70, 0.90, clamp( ( P.y - 0.6 ) / 11.0, 0.0, 1.0 ) ), inC = 1.0 - smoothstep( rad * 0.55, rad * 1.02, r );
      #ifdef SILK
        if ( P.y < ${yEye.toFixed(2)} ) beam( vec3( 0.0, 1.0, 0.0 ), uPour * ( inC * 0.75 + 0.42 * exp( - r * 0.9 ) ) );
      #else
        if ( inC > 0.0 && P.y < 4.4 ) wide( normalize( vec3( - P.x * 0.1, 1.0, - P.z * 0.1 ) ), uPour * inC * ( P.y > 0.9 ? 0.55 : 0.2 ) );
      #endif
      if ( P.y < 1.3 && P.x > 1.6 && P.z > 1.2 ) { vec3 tq = vec3( 3.9, 1.7, 3.3 ) - P; wide( normalize( tq + vec3( 0.0, 0.6, 0.0 ) ), uLant * 0.75 / ( dot( tq, tq ) + 1.2 ) ); } // the low table: what the tray throws back
      { vec3 bq = vec3( -0.2, 2.5, 0.0 ) - P; float b2 = dot( bq, bq ); wide( normalize( bq ), uBounce * ( P.y > 0.85 ? 1.0 : 0.35 ) / ( b2 + 3.0 ) ); }
      if ( P.y > 5.3 && P.y < 9.5 ) wide( normalize( vec3( - P.x * 0.35, -3.0, - P.z * 0.35 ) ), uCove * exp( - ( P.y - 5.5 ) * 0.75 ) );
      if ( P.y > 6.0 ) wide( normalize( vec3( - P.x, 0.6, - P.z ) ), uCove * 1.1 * smoothstep( 6.0, 8.5, P.y ) );
      if ( uBed.x > 0.0 && P.y > 0.7 && P.y < 3.4 && r < 3.2 ) { lamp( vec3( ${BY.lamp.join(', ')} ), uBed, 4.6 ); lamp( vec3( ${BY.his.join(', ')} ), uBed * 0.55, 3.6 ); vec3 mq = vec3( ${BY.moon.join(', ')} ) - P; wide( normalize( mq ), uBedM ); } // only while somebody lies there: a lamp at either side of the pillows, a little moon from the balcony
      ${lamps.map((l, i) => `starNear( uLPos[${i}], uLant * ${dim ? 1.25 : 1.12}, ${dim ? 5.6 : 7.6}, ${(i * 1.7).toFixed(2)} );`).join('\n')}
      ${dim ? '' : 'lamp( vec3( 0.0, 3.2, -6.8 ), uSea, 7.0 );'} { vec3 q = vec3( -4.6, 0.2, 0.0 ) - P; if ( P.y > 0.3 && P.x > -5.5 ) wide( normalize( q ), uSea * 1.5 / ( dot( q, q ) + 4.0 ) ); } }` };
  for (const g of [room, out]) { lampLight(g, lit); teachPattern(g, high ? 1 : 2); } room.traverse(o => { if (o.isMesh && o.material.transparent) o.material.forceSinglePass = true; });
  const air = q > 0 ? createAir(engine, st, { lights: [{ dir: moonDir, color: T.air.color, k: T.air.k, at: [0, 3, 0], half: 9, far: 50, size: 2048, g: 0.45 }], box: [[-W, 0, -D - 0.3], [W, SPRING + 2, D + 1]], steps: high ? 22 : 16, density: T.air.density, ambient: 0x000000, grainScale: 0.05 }) : null;
  if (air) scene.add(air.mesh);
  const mirror = mirrorOn ? createMirror(engine, S.core, { y: 0.0, scale: 0.38, hide: [floor, water, ...hidden], only: [sky.object, room, out, shaft], lights: 'dark' }) : null, eye = 1.65;
  return {
    stage: st, tune, walk, occluders, furniture, look: { ...NIGHT_LOOK, bloom: { strength: 0.30, radius: 0.5, threshold: 0.86 } }, lens: { near: 0.1 },
    spawn: { at: [-1.5, 6.75], look: [0.12, 2.95, -1.5] }, arrivals: { ...arrivalsOf('room'), court: { at: [-8.0, 12.9], look: [-8.0, 1.7, 8] }, gowns: { at: [0.4, 8.5], look: [-8, 1.9, 8.6] }, loggia: { at: [4.9, -8.0], look: [-4, 1.6, -11] } },
    views: { 'e-celina-1': { pos: [-1.5, 1.7, 6.75], look: [0.12, 2.95, -1.5], fov: 72 }, 'from-the-window': { pos: [-2.6, eye, -4.9], look: [1.2, 3.1, 3.2], fov: 74 }, passage: { pos: [-8.2, eye, 12.4], look: [-7.4, 2.0, 7.4], fov: 64 } },
    stops: [
      { id: 'bed', title: 'The Canopy Bed', note: 'Silk hung from a gold crescent to four slim posts: this is where her day begins and ends.', at: [0, 3.1, 0], size: [3, 1.7, 3] /* the canopy; the mattress under it is for lying down */, focus: { pos: [-1.5, 1.7, 5.4], look: [0.12, 2.5, -1.5], fov: 68 }, label: false /* it would hang before the stars for whoever lies there */ },
      { id: 'table', title: 'The Low Table', seat: true, eye: 1.02, note: 'Here the day will be opened and closed with her: what has happened, and what comes next. It is not connected yet.', at: [3.9, 0.5, 3.3], size: [1.2, 0.9, 1.2], focus: { pos: [5.15, 0, 3.5], look: [0.4, 1.9, 1.0], fov: 66 } },
      { id: 'star-pool', title: 'The Star of Water', note: 'The first basin of the thread of water that runs through the whole house to the sea.', at: [-2.35, 0.2, 3.0], size: [2.2, 0.5, 2.2], focus: { pos: [-4.4, eye, 4.7], look: [-1.9, 0.5, 2.0], fov: 58 } },
      { id: 'dome', title: 'The Dome of Stars', note: 'Cedar ribs that cross, and in every coffer one gold star on lapis.', at: [0, 9.6, 0], size: [6, 3, 6], focus: { pos: [-3.6, eye, -3.6], look: [-0.4, 9.4, 0.6], fov: 76 }, label: false },
      { id: 'sea', title: 'The Balcony over the Sea', called: 'The Seat on the Balcony', seat: true, eye: 1.34, note: 'A seat over the bay, for the moon and the first light.', at: [-6.6, 0.7, -7.95], size: [1, 1.1, 2.2], focus: { pos: [-6.45, 0, -7.8], look: [-2.4, 1.6, -18], fov: 64 } },
    ],
    doors: doorsOf('room'),
    ways: { in: [[-8.0, 11.2], [-8.0, 8.5], [0, 8.5], [0.6, 5.0]], round: [[0.9, 4.4], [-5.4, 4.6], [-5.4, -4.2], [0, -4.6], [5.4, -4.4], [5.6, 0.6]], balcony: [[0, -4.8], [0, -8.2], [5.6, -8.3], [-5.0, -8.6]], bed: [[-1.95, 1.9, 0.17], [-1.0, 1.95, 0.17]] },
    /** Somebody sits on the bed (figure/resident.js, only where she has a day of her own): the shaft over it is drawn thinner before her, so that one sees her face. */
    rests(dt, at) { hush += ((at === 'reading' || at === 'journal' ? 1 : 0) - hush) * (1 - Math.exp(-dt / 1.6)); },
    /** The two small cushions in the middle of the bed: 0 where they lie, 1 out of the way of two who look at each other there (alive/abed.js); and the cushions, which give way under who lies there. */
    aside, press,
    /** Somebody lies there, 0 .. 1 (alive/abed.js): the pour from the dome thins, a warm lamp comes up beside the pillows and a little moon from the balcony; at 0 the room is what it always is. */
    lying(k) { k = Math.max(0, Math.min(1, k)); lain = k; sunk.value = 0.03 * k; tune.uBed.value.set(...BY.warm).multiplyScalar(k); tune.uBedM.value.set(...BY.cool).multiplyScalar(k); tune.uPour.value.copy(pour0).multiplyScalar(1 - BY.pour * k); },
    update(t, dt, camera) { st.update(t, dt, camera); const u = under(camera.position); thin.value = u; beamK.x = beam0 * (1 - 0.96 * u) * (1 - 0.93 * Math.max(hush, lain)); if (mirror) mirror.render(camera, scene); if (air) air.render(camera, scene); },
    afterPlace() { if (mirror) S.uniforms.uMirrorOn.value = 0; if (air) air.mesh.visible = false; ownEnvironment(engine, st, [2.8, 2.4, 2.6], 0.34, [motes]); if (air) { air.mesh.visible = true; air.prepare(scene); } if (mirror) mirror.warm(engine.camera, scene); stillShadows(engine); },
  };
}
