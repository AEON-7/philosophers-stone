// THE MOUTH: the end of the climb.  A dark throat of rock, a pool that holds the light, worn steps, a white terrace still blue; and beyond it the sun's first edge
// on a sea of cloud, the city of the Pleroma on its mountain, islands, falls, the stars going out, and over it all eight rims of light nested one in another.
// One comes up a stair behind the pool, crosses on seven stones, and walks out: the cliff behind, two gates at the terrace's ends, a prow below its edge.
import { THREE, createStones, createFx, createKit, createMirror, createWalk, createMason, HeightFog, setFogSun, lampLight, HOME } from '../common.js';
import { makeNoise } from './noise.js';
import { box, cyl, lathe } from '../../../core/geo.js';
import { boulder, archway, archDist } from './stone.js';
import { V, smooth, lerp, dawnSky, wornLand, landMesh, mountainMaterial, patched, MeshBuilder, mulberry32, prep, merge, place, fixWinding, TAU } from '../dojo-lib.js';
import { createDazzle, createVeil, soft } from './air.js';
import { createPassage, flight, groundOf, chunks, radiusTable, carve, sills } from './cavern.js';
import { buildCliff, holeGLSL, openHole } from './cliff.js';
import { createLife } from './life.js';
import { createSounds } from './sound.js';
import { switched } from '../../../core/switched.js';
import { DAWN as LT, grade } from './light.js';
import { createSolids, HEART } from './solids.js';

const SIDE = least => `{ float side = mix( ${least}, 1.0, smoothstep( -0.50, -0.88, normalize( P - cameraPosition ).z ) ); reflectedLight.directSpecular *= side;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect *= side;
  #endif
}`;                    // no sun stands at the side: the key light, which has no shadow, must not be mirrored there
const Y0 = 0.12, DEEP = -3.28, PROW = [0.8, -30.4, 3.7, -0.89];              // the shore, the foot of the stair behind it, the round prow: x, z, radius, floor
const PIECES = [{ a: [0.2, Y0, 6.6], b: [0.2, Y0, 9.4], w: 1.7, h: 3.6, flat: true }, { a: [0.2, DEEP, 15.4], b: [0.2, Y0, 9.4], w: 1.6, h: 4.7 }, { a: [0.2, DEEP, 15.4], b: [0.2, DEEP, 19.4], w: 1.6, h: 3.4, flat: true }];
const ARCH = { at: [0.2, Y0, 10.55], r: 1.46, spring: 1.9, t: 1.0, deep: 1.9, foot: 1.5, n: 9, seed: 3 };
const GATES = { west: [-23.9, -16.6], east: [25.0, -16.6], home: [-14.6, -9.9] };
// what hides a name: throat, cliff and the ground over the stair, in broad strokes
const slab = (x1, z1, x2, z2, y0, y1, t = 0.4) => ({ type: 'seg', x1, z1, x2, z2, t, y0, y1 });
const ROCK = [slab(-9.4, -9.6, -9.2, 4, -4, 26), slab(-9.2, 4, -6.4, 9.4, -4, 26), slab(-6.4, 9.4, -2.6, 11.4, -4, 26), slab(-2.2, 11.4, 2.6, 11.4, 4.2, 26), slab(3.0, 11.4, 6.8, 9.4, -4, 26), slab(6.8, 9.4, 9.6, 4, -4, 26), slab(9.6, 4, 9.8, -9.6, -4, 26), slab(0.2, 9.0, 0.2, 3.0, -4, -0.3, 4),
  slab(-10.2, -9.2, -14.2, -9.0, -20, 40, 0.3), slab(-15.2, -8.9, -22.6, -10.6, -20, 40, 0.3), slab(-23.8, -11.8, -25.6, -17, -20, 40), slab(-25.6, -17, -27.2, -27, -20, 40), slab(-27.2, -27, -29.4, -36, -20, 40), slab(10.6, -9.2, 15.4, -9.0, -20, 40, 0.3), slab(15.4, -9.0, 23.6, -10.8, -20, 40, 0.3), slab(24.6, -11.8, 26.8, -17, -20, 40), slab(26.8, -17, 28.0, -27, -20, 40), slab(28.0, -27, 30.2, -36, -20, 40), slab(-9.4, -9.4, 9.8, -9.4, 11.5, 40)];
const T = 0.47;                                            // the terrace, above the pool
export async function buildMouth(engine, kit) {
  const q = kit.q, G = n => Math.max(4, Math.round(n * (q === 2 ? 1 : q === 1 ? 0.8 : 0.5)));
  const scene = new THREE.Scene(), S = createStones(engine), M = S.core, F = createFx(engine), K = createKit(engine, S, F), N = makeNoise(31), add = (...o) => { scene.add(...o); return o[0]; };
  const walk = createWalk(), rocks = [], below = [],                                 // below: what lies under the water's mirror and is left out of it
    sun = V(...LT.sun).normalize(), key3 = V(...LT.key).normalize();        // the sun one sees; and where its light comes from on stone, a little further round
  const sky = dawnSky(engine, M, { ...LT.sky, sun: sun.toArray() }); sky.object.renderOrder = 6;      // after all that stands before it: half of it is never seen
  add(sky.object); scene.environment = sky.env; scene.environmentIntensity = LT.env;
  setFogSun(sun, new THREE.Color(LT.fogSun[0]).multiplyScalar(LT.fogSun[1]), -60, 0.00020);
  scene.fog = new HeightFog(new THREE.Color(LT.fog[0]), LT.fog[1], LT.fog[2]);
  add(new THREE.HemisphereLight(...LT.hemi));
  const dim = new THREE.PointLight(...LT.dim, 26, 1.4); dim.position.set(1.5, 4.5, 2.5); add(dim);
  const key = new THREE.DirectionalLight(...LT.keyLight); key.position.copy(key3).multiplyScalar(420).add(V(40, 0, -260)); key.target.position.set(40, 0, -260); add(key, key.target);
  // the light that comes in at the mouth: along the steps, over the pool
  const pour = new THREE.SpotLight(...LT.pour, 0, 0.62, 0.6, 1.0); pour.position.set(-6.0, 4.9, -26); pour.target.position.set(1.0, 0.0, 2); add(pour, pour.target);
  if (engine.tier.shadows) { pour.castShadow = true; pour.shadow.mapSize.set(2048, 2048); pour.shadow.camera.near = 6; pour.shadow.camera.far = 60; pour.shadow.bias = -0.0006; pour.shadow.normalBias = 0.04; pour.shadow.radius = 3; }

  // ---------------------------------------------------------------- the throat of rock
  const pass = createPassage({ pieces: PIECES, noise: N, rough: 0.6, calm: (x, y, z) => smooth(12.7, 14.8, z) }), CUT = pass.punch('vWPos.z > 6.0');
  const rock = patched(M, 'travertine', { color: 0x2b2833, roughness: 0.9, scale: 1.1, bump: 0.9, side: 'double' }, 'mouth', `${CUT} { vec4 k1 = triA( vWPos * 0.06, w, 1.0 ), k2 = triA( vWPos * vec3( 0.18, 0.5, 0.18 ), w, 1.0 ); diffuseColor.rgb *= mix( 0.6, 1.4, k1.r ) * mix( 0.75, 1.25, k2.g ); }`);
  const inner = add(new THREE.Group()), uOut = { value: 0 }; let rimOf, inThroat; { const mb = new MeshBuilder(), f = (u, v) => { const z = lerp(12.4, -10.5, v), shut = Math.sqrt(Math.max(0.0004, 1 - (Math.max(0, z - 5) / 7.4) ** 2)), a = lerp(-0.30, 1.30, u) * Math.PI, c = Math.cos(a), s = Math.sin(a), w = shut * (8.1 + 0.9 * smooth(-4, 6, z) - 0.7 * smooth(-6, -10.5, z)), h = shut * (9.6 + 0.8 * smooth(-3, 6, z) - 0.6 * smooth(-6, -10.5, z));
      let x = Math.sign(c) * Math.pow(Math.abs(c), 0.8) * w, y = 1.0 + Math.sign(s) * Math.pow(Math.abs(s), 0.85) * h; const lay = y * 0.55 + 0.35 * x * 0.4, n1 = N.fbm(x * 0.15, y * 0.15, z * 0.17, 4), n2 = Math.abs(N.fbm(x * 0.34 + 3, lay * 0.9, z * 0.34, 4)), n3 = N.fbm(x * 1.1, y * 1.5, z * 1.1, 3), k = 1 + 0.42 * n1 - 0.26 * (0.35 - n2) + 0.035 * n3; const open = smooth(-6, -10.5, z); return V(x * k, (y - 1) * k + 1, z - open * (3.2 * n1 + 1.0 * n2)); }, e = 1 / 700;
    rimOf = u => f(u, 1); mb.grid(G(350), G(214), (u, v) => { const p = f(u, v), n = f(u + e, v).sub(f(u - e, v)).cross(f(u, v + e).sub(f(u, v - e))).normalize(); if (n.x * p.x + n.y * (p.y - 2) > 0) n.negate(); return { p, n, occ: 0.1 }; }); const throat = carve(pass.clear(fixWinding(mb.build()), -0.18), archDist(ARCH)); rocks.push(throat.clone()); inThroat = radiusTable(throat, { cy: 1 }); for (const g of chunks(throat, (x, y, z) => (z > 1 ? 1 : 0))) inner.add(K.mesh(g, rock));
    // the cliff the mouth opens in, never seen but as an edge, and the ledge the steps are cut from
    const g = [], r = mulberry32(6); for (const [x, z, q, t] of [[-7.4, -8.6, 2.0, 1.0], [-6.0, -6.6, 1.2, 0.7], [7.9, -9.0, 2.1, 0.9], [6.6, -6.4, 1.2, 0.7], [5.4, -2.6, 0.7, 0.7], [-5.6, -2.0, 0.9, 0.7]]) g.push(place(boulder(q, Math.round(q * 40), t, G(q > 1.5 ? 20 : 13)), [x, -0.3, z], r() * 6)); const all = merge(g); rocks.push(all); inner.add(K.mesh(all, rock));
    lampLight(inner, { key: 'throat', pars: 'uniform float uOut;', uniforms: { uOut }, glsl: `if ( uOut > 0.0 ) ${soft([['', [[[0.2, 1.7, 8.2], LT.within[0], 13, 'uOut'], [[1.4, 3.2, -0.8], LT.within[1], 18, 'uOut']]]])}` }); }      // from outside one sees that there is warmth in there
  { const g = [], r = mulberry32(4); for (let i = 0; i < 3; i++) g.push(place(box(5.2 + 0.5 * r(), 0.15 + i * 0.15, 0.62, { occBottom: 0.3 }), [0.35 + (r() - 0.5) * 0.12, 0, -5.6 - i * 0.62], (r() - 0.5) * 0.02)); g.push(place(box(5.0, 0.44, 0.5), [0.35, 0, -7.3])); for (let i = 0; i < 7; i++) g.push(place(cyl(0.44 - 0.03 * (i % 2), 0.5, 0.16, 14), [0.9 + (i % 2 ? 0.28 : -0.22), -0.04, 1.6 - i * 1.02], r() * 3)); add(K.mesh(merge(g), M.get('travertine', { color: 0x8a7e86, roughness: 0.55, scale: 1.4 }))); }
  const pool = new THREE.Mesh(prep(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2)), M.get('nero', { color: 0x06070c, roughness: 0.05, mirror: true, bump: 0.5 })); pool.position.set(0, 0.03, 1); add(pool); lampLight(pool, { key: 'pool', glsl: SIDE('0.0') });

  // ---------------------------------------------------------------- the terrace, a rail, one who has come out
  { const floor = K.mesh(place(box(54, 1.0, 17), [0.5, T - 1.0, -16.0]), S.get('pearlfloor', { roughness: 0.2, slab: [2.2, 2.2], glow: 0.01, color: 0x6d7596 })), strip = K.mesh(place(box(2.2, 0.012, 16.6), [0.8, T, -15.9]), S.get('lapisfloor', { roughness: 0.2 }), { cast: false }); add(floor, strip); lampLight({ traverse: f => { f(floor); f(strip); } }, { key: 'paved', glsl: SIDE('0.0') });              // its polish answers the sun one walks toward, and hardly the light from the side
    { const g = [], q = []; for (let i = -11; i <= 11; i++) if (Math.abs(i * 2.4 - 0.35) > 2.8) g.push(place(box(0.30, T - 0.12, 0.10), [i * 2.4, 0, -7.46])); g.push(place(box(54, 0.10, 0.16), [0, T - 0.11, -7.45])); q.push(place(box(54, 0.022, 0.02), [0, T - 0.15, -7.36])); add(K.mesh(merge(g), S.get('pearl', { color: 0x5f6684, glow: 0 })), K.mesh(merge(q), S.get('gold'))); }
    add(K.mesh(merge([-1, 1].map(s => place(box(0.09, 0.016, 16.6), [0.8 + s * 1.17, T, -15.9]))), S.get('gold'), { cast: false }));
    const bal = [], gold = [], z = -24.0; for (let x = -26.44; x <= 27.4; x += 0.42) if (Math.abs(x - 0.8) > 1.6) bal.push(place(lathe([[0.055, 0], [0.075, 0.08], [0.04, 0.16], [0.075, 0.36], [0.04, 0.60], [0.07, 0.68]], 8), [x, T + 0.10, z])); for (const [a, b] of [[-26.5, -0.8], [2.4, 27.5]]) { const c = (a + b) / 2, l = b - a; bal.push(place(box(l, 0.10, 0.34), [c, T, z]), place(box(l, 0.12, 0.36), [c, T + 0.78, z])); gold.push(place(box(l, 0.014, 0.05), [c, T + 0.90, z])); }
    for (const x of [-7.5, -0.8, 2.4, 9.2]) { bal.push(place(box(0.62, 1.12, 0.62), [x, T, z])); gold.push(place(prep(new THREE.OctahedronGeometry(0.25)), [x, T + 1.46, z])); } add(K.mesh(merge(bal), S.get('pearl')), K.mesh(merge(gold), S.get('gold')));
    const rings = []; for (const [q, w] of [[3.1, 0.07], [3.7, 0.03], [5.3, 0.05]]) rings.push(place(lathe([[q - w, 0], [q - w, 0.012], [q + w, 0.012], [q + w, 0]], 120), [0.8, T + 0.012, -16.0])); add(K.mesh(merge(rings), S.get('gold'), { cast: false }));
    // two pillars of pearl with a bowl of fire each, where the terrace ends
    const pil = [], cap = [], bowls = []; for (const x of [-7.5, 9.2]) { pil.push(place(lathe([[0.42, 0], [0.42, 0.2], [0.30, 0.3], [0.27, 0.6], [0.235, 4.4], [0.30, 4.5], [0.30, 4.55]], 28), [x, T, -21.6])); cap.push(place(lathe([[0.30, 4.55], [0.42, 4.68], [0.42, 4.76], [0.19, 4.82], [0.17, 4.95], [0.40, 5.12], [0.50, 5.30], [0.46, 5.31], [0.30, 5.16], [0.001, 5.10]], 28), [x, T, -21.6])); bowls.push(V(x, T + 5.35, -21.6)); } add(K.mesh(merge(pil), S.get('pearl')), K.mesh(merge(cap), S.get('gold')));
    for (const b of bowls) { const f = F.fire({ size: 0.75, intensity: 0.5 }); f.position.copy(b); f.position.y -= 0.12; f.traverse(o => { if (o.isSprite) o.material.color.multiplyScalar(0.35); }); add(f); const l = new THREE.PointLight(...LT.bowl, 11, 1.8); l.position.copy(b); l.position.y += 0.4; add(l); } }

  // ---------------------------------------------------------------- the sea of cloud
  // a fan round the prow, finest where one looks, and far enough round to pass behind both headlands
  let cloudTop; { const nr = G(270), na = G(236), pos = [], idx = [], [ox, oz] = PROW, turnAt = s => { const a = Math.abs(s); return Math.sign(s) * (a < 0.68 ? a / 0.68 * 0.86 : lerp(0.86, 2.15, (a - 0.68) / 0.32)); }, hN = cloudTop = (x, z) => { const a = N.fbm(x * 0.0022, 0, z * 0.0022, 3), b = Math.abs(N.fbm(x * 0.0065, 4, z * 0.0065, 4)), c = Math.abs(N.fbm(x * 0.021, 8, z * 0.021, 3)); return -76 + 70 * a + 62 * (0.5 - b) + 20 * (0.4 - c) * smooth(2400, 500, Math.hypot(x, z)) + 15 * smooth(170, 45, Math.hypot(x - ox, z - oz)); };
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const r = 9 * Math.pow(760, i / nr), a = -Math.PI / 2 + turnAt(j / na * 2 - 1), x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r; pos.push(x, hN(x, z), z); if (i && j) { const k = i * (na + 1) + j; idx.push(k, k - na - 1, k - 1, k - 1, k - na - 1, k - na - 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uNoiseA: { value: M.noise.A }, uNoiseN: { value: M.noise.N }, uSun: { value: key3 }, uSee: { value: sun }, uT: { value: 0 } }, vertexShader: 'varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */`uniform sampler2D uNoiseA, uNoiseN; uniform vec3 uSun, uSee; varying vec3 vP, vN;
        void main(){ vec3 n = normalize( vN ); if ( n.y < 0.0 ) n = -n; vec2 g = texture2D( uNoiseN, vP.xz * 0.0038 ).ba * 2.0 - 1.0, g2 = texture2D( uNoiseN, vP.xz * 0.013 ).ba * 2.0 - 1.0; n = normalize( n - vec3( g.x + 0.6 * g2.x, 0.0, g.y + 0.6 * g2.y ) * 0.42 );
          vec3 v = normalize( vP - cameraPosition ); float d = length( vP ), ts = pow( clamp( dot( normalize( v.xz ), normalize( uSee.xz ) ) * 0.5 + 0.5, 0.0, 1.0 ), 6.0 );
          float l = smoothstep( -0.05, 0.85, dot( n, uSun ) ), cr = smoothstep( -108.0, -28.0, vP.y );
          vec3 c = mix( vec3( 0.055, 0.070, 0.20 ), vec3( 0.17, 0.17, 0.36 ), cr * ( 0.4 + 0.6 * n.y ) ) + vec3( 1.0, 0.47, 0.24 ) * l * mix( 0.35, 1.0, cr ) * mix( 0.42, 0.85, ts ) + vec3( 1.0, 0.55, 0.22 ) * ts * 0.12;
          vec3 far = mix( vec3( 0.34, 0.24, 0.36 ), vec3( 1.10, 0.62, 0.32 ), ts ); c = mix( c, far, 1.0 - exp( - max( d - 300.0, 0.0 ) * 0.00042 ) );
          gl_FragColor = vec4( c, 1.0 ); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; add(mesh); below.push(mesh); }

  // ---------------------------------------------------------------- far mountains, standing out of the cloud
  { const land = wornLand({ n: q === 2 ? 230 : 150, size: 5200, drops: q ? 60000 : 20000, seed: 14, height(x, z, N) { let h = -260; for (const [px, pz, H, w] of [[900, 100, 980, 620], [1750, 500, 760, 560], [-1500, -300, 620, 620], [150, -900, 640, 640], [-600, -1400, 560, 700], [2200, -700, 900, 700]]) h = Math.max(h, H * Math.exp(-Math.hypot(x - px, z - pz) / w) - 200); return h * (0.85 + 0.2 * N.ridge(x * 0.0011, z * 0.0011, 6)) + 130 * (N.ridge(x * 0.0015, z * 0.0015, 6) - 0.3); } });
    const g = landMesh(land, { sun: key3, keep: (x, z) => land.at(x, z) > -200, soft: 0.05 }); const m = new THREE.Mesh(g, mountainMaterial(M, { sun: key3, sunColor: 0xff9a60, sunK: 1.7, sky: 0x4a5cb0, skyK: 0.45, rock: 0x4a4658, snowLine: 0, mist: 0x7a6a90, mistLow: -110, mistHigh: 70 })); m.position.set(0, 0, -3700); add(m); }

  const life = createLife({ S, q, key: key3, top: cloudTop, ways: [{ at: [10, -250], r: [150, 60], secs: 420, phase: 0.6, size: 1.7 }, { at: [150, -420], r: [330, 70], secs: 760, phase: 3.6, size: 2.2 }].slice(0, q ? 2 : 1) }); add(life.group); below.push(life.group);
  const city = await import('./city.js'); city.build({ q, add, K, S, M, F, N, engine, sun, key3 });

  // ---------------------------------------------------------------- light in the air of the throat
  { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uNoiseA: { value: M.noise.A }, uSun: { value: sun }, uC: { value: new THREE.Color(0xffb070) } }, vertexShader: 'varying vec3 vP; void main(){ vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }',
      fragmentShader: 'uniform sampler2D uNoiseA; uniform vec3 uSun, uC; varying vec3 vP; void main(){ vec3 d = normalize( vP - cameraPosition ); vec3 t = normalize( cross( uSun, vec3( 0.0, 1.0, 0.0 ) ) ), b = cross( t, uSun ); vec2 q = vec2( dot( d, t ), dot( d, b ) ); float r = length( q ), a = atan( q.y, q.x ); float n = texture2D( uNoiseA, vec2( a * 0.20, 0.3 ) ).r * 0.6 + texture2D( uNoiseA, vec2( a * 0.62, 0.7 ) ).g * 0.4; float k = smoothstep( 0.36, 0.72, n ) * exp( - r * 3.2 ) * smoothstep( 0.02, 0.16, r ) + 0.16 * exp( - r * 7.0 ); gl_FragColor = vec4( uC * k * 0.045, 1.0 ); }' });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), m); q.position.set(0, 4, -4.5); q.renderOrder = 20; add(q);
    const mo = F.motes({ radius: 4, height: 6, count: 170, beamRadius: 4, color: 0xffd0a0, size: 0.011, intensity: 1.0 }); mo.position.set(0, 0.2, -2.5); add(mo); }

  // ---------------------------------------------------------------- the shore one arrives on, and the stair that comes up behind it
  const shoreY = (x, z) => { const e = 2.25 + 0.55 * N.fbm(x * 0.5, 2, 1, 3) + 0.02 * x * x; return Y0 + 0.05 * N.fbm(x * 1.1, 3, z * 1.1, 3) * smooth(1.3, 2.4, Math.abs(x - 0.2)) - 0.6 * smooth(e + 0.10, e - 0.35, z); };
  const shore = { x0: -9, z0: 1.4, nx: G(72), nz: G(56), w: 18, d: 11 };
  { const mb = new MeshBuilder(), f = (u, v) => { const x = shore.x0 + u * shore.w, z = shore.z0 + v * shore.d; return V(x, shoreY(x, z), z); }, e = 1 / 200; mb.grid(shore.nx, shore.nz, (u, v) => { const n = f(u, v + e).sub(f(u, v - e)).cross(f(u + e, v).sub(f(u - e, v))).normalize(); if (n.y < 0) n.negate(); return { p: f(u, v), n, occ: 0.1 }; });
    const g = fixWinding(mb.build()); { const P = g.attributes.position, I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) { let z = 0, x = 0; for (let k = 0; k < 3; k++) { z += P.getZ(I[i + k]) / 3; x += P.getX(I[i + k]) / 3; } if (!(z > 9.55 && Math.abs(x - 0.2) < 3.2)) keep.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(keep); }
    add(K.mesh(g, patched(M, 'travertine', { color: 0x4a444e, roughness: 0.85, scale: 1.1, bump: 1.0 }, 'shore', '{ vec4 k1 = triA( vWPos * 0.2, w, 1.0 ); diffuseColor.rgb *= mix( 0.55, 1.3, k1.r ); }'), { cast: false })); }
  { const skin = pass.skin({ cell: q === 2 ? 0.17 : q ? 0.2 : 0.3, keep: (x, y, z) => z > 7.0 && z < 20.4 && (z > 10.6 || !inThroat(x, y, z, 1.2)) }); carve(skin, (x, y, z) => Math.min(Math.max(inThroat.depth(x, y, z) + 0.08, z - 10.9), archDist(ARCH)(x, y, z))); rocks.push(skin); const back = new THREE.Group(); add(back);
    back.add(K.mesh(skin, patched(M, 'travertine', { color: 0x35303a, roughness: 0.9, scale: 1.1, bump: 0.9, side: 'double' }, 'mouthstair', '{ vec4 k1 = triA( vWPos * 0.06, w, 1.0 ); diffuseColor.rgb *= mix( 0.6, 1.4, k1.r ); }'), { cast: false }));
    const g = flight(PIECES[1].a, PIECES[1].b).map(s => place(box(s.d + 0.04, s.r + 0.22, 5), [s.at[0], s.at[1] - s.r - 0.22, s.at[2]], s.ry)); for (const [x, y, z, ry] of sills(PIECES[1].a, PIECES[1].b)) g.push(place(box(0.8, 0.3, 3.1), [x, y - 0.27, z], ry)); const arch = archway(ARCH); rocks.push(arch); g.push(arch.clone()); back.add(K.mesh(merge(g), M.get('travertine', { color: 0x6d6876, roughness: 0.75, bump: 0.8 }), { cast: false }));
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ color: 0x010102, fog: false, side: THREE.DoubleSide })); dark.position.set(0.2, DEEP + 2, 19.6); back.add(dark);
    lampLight(back, { key: 'up', glsl: 'lamp( vec3( 0.2, 3.4, 7.5 ), vec3( 1.0, 0.66, 0.42 ) * 9.0, 12.0 ); lamp( vec3( 0.2, -0.6, 17.6 ), vec3( 0.40, 0.50, 1.0 ) * 13.0, 11.0 ); lamp( vec3( 0.2, 1.9, 14.2 ), vec3( 1.0, 0.70, 0.48 ) * 3.2, 7.0 );' }); }

  // ---------------------------------------------------------------- the cliff: it goes on from the very edge of the mouth and folds forward round both ends of the terrace
  { const { wall, collar } = buildCliff({ N, q, rim: rimOf, gates: Object.values(GATES) }), stone = tag => patched(M, 'travertine', { color: 0x625868, roughness: 0.95, scale: 0.8, bump: 1.2, side: 'double', cliff: tag }, 'cliff' + tag, `${tag ? holeGLSL : ''} { vec4 k1 = triA( vWPos * 0.05, w, 1.0 ), k2 = triA( vWPos * vec3( 0.15, 0.45, 0.15 ), w, 1.0 ); diffuseColor.rgb *= mix( 0.6, 1.35, k1.r ) * mix( 0.75, 1.2, k2.g ); vec4 k3 = triA( vWPos * vec3( 0.040, 0.016, 0.040 ), w, 1.0 ), k4 = triA( vWPos * vec3( 0.21, 0.13, 0.21 ), w, 1.0 ); diffuseColor.rgb *= mix( 0.50, 1.15, smoothstep( 0.18, 0.78, k3.g * 0.62 + k4.r * 0.38 ) ) * mix( 0.82, 1.10, k4.g ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.80, 0.86, 1.08 ), smoothstep( 0.40, 0.70, k3.b ) ); }`); openHole(wall); rocks.push(wall.clone(), collar);
    const face = new THREE.Group(); add(face); for (const g of chunks(wall, x => (x < -16 ? 0 : x > 17 ? 2 : 1))) face.add(K.mesh(g, stone('w'), { cast: false })); face.add(K.mesh(collar, stone(''), { cast: false }));
    lampLight(face, { key: 'dawn', glsl: `beam( vec3( ${sun.x.toFixed(3)}, ${(sun.y + 0.06).toFixed(3)}, ${sun.z.toFixed(3)} ), vec3( ${LT.cliff.join(', ')} ) );
      { float west = smoothstep( -8.0, -17.0, P.x ); if ( west > 0.0 ) beam( vec3( 0.80, 0.42, -0.42 ), vec3( ${LT.west.join(', ')} ) * west ); }
      ${soft([['P.y < 13.0', [[[GATES.west[0] + 1.3, 2.3, GATES.west[1]], [11, 6.8, 3.7], 9], [[GATES.home[0], 2.3, GATES.home[1] - 1.3], [9, 5.6, 3.1], 8], [[GATES.east[0] - 1.3, 2.3, GATES.east[1]], [5, 6, 9], 8]]]])}` }); }

  // ---------------------------------------------------------------- the ends of the terrace and its gates; the prow below its edge; a seat
  const mason = createMason({ parent: scene, walk, mat: S.get('pearl') }), goldM = S.get('gold');
  for (const [k, out, c] of [['west', [1, 0], {}], ['east', [-1, 0], { heart: 0xc9d6ff, rim: 0x33406e }], ['home', [0, -1], {}]]) { const at = [GATES[k][0], T, GATES[k][1]]; mason.gateway(at, out, { mat: S.get('pearl') }); const v = createVeil(M, c); v.position.set(...at); v.rotation.y = Math.atan2(out[0], out[1]); add(v); }
  const run = 2.5; { const g = flight([PROW[0], PROW[3], -24.5 - run], [PROW[0], T, -24.5]).map(s => place(box(s.d + 0.03, s.at[1] - PROW[3] + 0.5, 3.0), [s.at[0], PROW[3] - 0.5, s.at[2]], s.ry)); add(K.mesh(merge(g), S.get('pearl'), { cast: false }));
    const [px, pz, pr, py] = PROW; add(K.mesh(place(lathe([[pr + 0.25, -0.5], [pr + 0.35, -0.12], [pr + 0.35, 0], [0.001, 0]], 72), [px, py, pz]), S.get('pearlfloor', { roughness: 0.16, slab: [2.2, 2.2], glow: 0.01, color: 0x6d7596 }), { cast: false }), K.mesh(place(lathe([[0.1, -9], [0.9, -6.5], [2.2, -3.4], [pr - 0.1, -1.1], [pr + 0.25, -0.5]], 48), [px, py, pz]), S.get('pearl', { color: 0x8a8ea8, glow: 0 }), { cast: false }));
    const open = 0.47, rail = [], gl = []; { const a0 = Math.PI / 2 + open, a1 = Math.PI / 2 - open + TAU, seg = 44; for (const [r0, r1, y0, y1, to] of [[pr - 0.14, pr + 0.16, 0, 0.12, rail], [pr - 0.15, pr + 0.17, 0.78, 0.90, rail], [pr - 0.02, pr + 0.04, 0.90, 0.915, gl]]) { const mb = new MeshBuilder(); for (let i = 0; i < seg; i++) { const A = lerp(a0, a1, i / seg), B = lerp(a0, a1, (i + 1) / seg), p = (a, r, y) => V(px + Math.cos(a) * r, py + y, pz + Math.sin(a) * r), m = (A + B) / 2, o = V(Math.cos(m), 0, Math.sin(m)); mb.flat(p(A, r0, y1), p(A, r1, y1), p(B, r1, y1), p(B, r0, y1), [0, 0, 0, 0], 0, V(0, 1, 0)); mb.flat(p(A, r1, y0), p(B, r1, y0), p(B, r1, y1), p(A, r1, y1), [0, 0, 0, 0], 0, o); mb.flat(p(A, r0, y0), p(B, r0, y0), p(B, r0, y1), p(A, r0, y1), [0, 0, 0, 0], 0, o.clone().negate()); mb.flat(p(A, r0, y0), p(A, r1, y0), p(B, r1, y0), p(B, r0, y0), [0, 0, 0, 0], 0, V(0, -1, 0)); } to.push(mb.build()); }
      for (let i = 0; i <= 54; i++) { const a = lerp(a0 + 0.02, a1 - 0.02, i / 54); rail.push(place(lathe([[0.055, 0], [0.075, 0.08], [0.04, 0.16], [0.075, 0.36], [0.04, 0.60], [0.07, 0.68]], 8), [px + Math.cos(a) * pr, py + 0.10, pz + Math.sin(a) * pr])); }
      for (const a of [a0, a1]) { rail.push(place(box(0.5, 1.1, 0.5), [px + Math.cos(a) * pr, py, pz + Math.sin(a) * pr], -a)); gl.push(place(prep(new THREE.OctahedronGeometry(0.18)), [px + Math.cos(a) * pr, py + 1.36, pz + Math.sin(a) * pr])); }
      walk.ring({ x: px, z: pz, r: pr, t: 0.2, y0: py - 0.3, y1: py + 0.9, gaps: [[Math.PI / 2 - open + 0.07, Math.PI / 2 + open - 0.07]] }); for (const a of [a0, a1]) walk.post({ x: px + Math.cos(a) * pr, z: pz + Math.sin(a) * pr, r: 0.34, y0: py - 0.3, y1: py + 1.2 });
      // the cheeks of the stair, between the terrace's posts and the prow
      for (const s of [-1, 1]) { const x = px + s * 1.62; rail.push(place(box(0.26, 1.9, run + 0.2), [x, py - 0.4, -24.5 - run / 2])); rail.push(place(box(0.34, 0.10, run + 0.3), [x, py + 1.5, -24.5 - run / 2])); walk.box({ x, z: -24.5 - run / 2, w: 0.3, d: run + 0.2, y0: py - 0.4, y1: py + 1.6 }); }
      add(K.mesh(merge(rail), S.get('pearl'), { cast: false }), K.mesh(merge(gl), goldM, { cast: false })); } }
  const benches = [[-11.5, -18.4, 0], [-9.4, -12.6, Math.PI], [13.6, -20.6, 0]], bg = []; for (const [x, z, a] of benches) { bg.push(place(box(2.2, 0.12, 0.62), [x, T + 0.36, z], a)); for (const s of [-1, 1]) bg.push(place(box(0.30, 0.36, 0.5), [x + s * 0.8, T, z], a)); walk.box({ x, z, w: 2.2, d: 0.62, y0: T, y1: T + 0.5 }); } add(K.mesh(merge(bg), S.get('pearl'), { cast: false }));

  // ---------------------------------------------------------------- the floors
  const inland = (x, z) => (z > 9.3 && Math.abs(x - 0.2) < 1.9 ? pass.floorAt(x, z) : z < 11 && shoreY(x, z) > 0.06 ? shoreY(x, z) : undefined);
  walk.floor(groundOf({ rect: [-9, 1.5, 9, 19.6], foot: inland, geos: rocks, seeds: [[0.1, 4.5]] }), inland, { name: 'shore' });
  const way = z => 0.9 + 0.25 * Math.sin((1.6 - z) / 1.02 * Math.PI + Math.PI * 1.5) * -1; walk.floor({ in: (x, z) => z < 2.9 && z > -5.3 && Math.abs(x - way(z)) < 0.42, box: [0, -5.4, 2, 3] }, Y0, { name: 'stones' });
  for (let i = 0; i < 3; i++) walk.floor({ rect: [-2.1, -5.29 - i * 0.62 - 0.62 - (i === 2 ? 0.7 : 0), 2.8, -5.29 - i * 0.62] }, 0.15 + i * 0.15);
  walk.floor(groundOf({ rect: [-26, -24.4, 27, -7.0], foot: (x, z) => (z < (Math.abs(x - 0.35) < 2.35 ? -7.1 : -7.55) ? T : undefined), geos: rocks, seeds: [[0.8, -16]], body: 0.42 }), T, { name: 'terrace' });
  walk.floor({ rect: [PROW[0] - 1.4, -24.5 - run - 0.1, PROW[0] + 1.4, -24.2] }, (x, z) => lerp(PROW[3], T, Math.min(1, Math.max(0, (z + 24.5 + run) / run))), { name: 'prow stair' }); walk.floor({ disc: [PROW[0], PROW[1], PROW[2]] }, PROW[3], { name: 'prow' });
  for (const [a, b] of [[-26.5, -0.8], [2.4, 27.5]]) walk.wall([a, -24], [b, -24], { t: 0.2, y1: T + 1 }); for (const x of [-7.5, 9.2]) walk.post({ x, z: -21.6, r: 0.42 }); for (const x of [-7.5, -0.8, 2.4, 9.2]) walk.box({ x, z: -24, w: 0.62, d: 0.62 }); walk.post({ x: 1.9, z: -18.2, r: 0.34 });

  { // rails, pillars, caps, gates: polished, but no lamp may burn on them like a second sun
    const pearls = [S.get('pearl'), S.get('pearl', { color: 0x5f6684, glow: 0 }), S.get('pearl', { color: 0x8a8ea8, glow: 0 })], L = { pearl: [], gold: [] }; scene.traverse(o => { if (o.isMesh && pearls.includes(o.material)) L.pearl.push(o); else if (o.isMesh && o.material === goldM) L.gold.push(o); });
    for (const [k, most] of [['pearl', 0.32], ['gold', 0.38]]) lampLight({ traverse: f => L[k].forEach(f) }, { key: 'calm' + k, glsl: `{ vec3 s = reflectedLight.directSpecular; reflectedLight.directSpecular = s / max( 1.0, max( s.r, max( s.g, s.b ) ) / ${most.toFixed(2)} ) * mix( 0.25, 1.0, smoothstep( -0.10, -0.60, normalize( P - cameraPosition ).z ) );
      #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect = min( clearcoatSpecularDirect, vec3( 0.10 ) );
      #endif
    }` }); }
  // ---------------------------------------------------------------- the five solids, and the seat in their middle
  const five = createSolids({ scene, S, M, walk, q, floor: T, sun, shot: !!kit.ctx.shot }), nav = kit.ctx.nav, him = { x: 0, z: 3.4, seated: false };
  let outside = null;                                      // the view of the cave from outside is a thing to click only from outside: from the mouth its wide box would stand before all else
  // for whoever has the switch `breath` they are more than a sight: they sound, and one breathes with them (web/js/breath/, docs/BREATH.md)
  let circle = null; try { if (await switched(kit.ctx, ['breath'])) circle = (await import('../../../breath/index.js')).createCircle(kit.ctx, five, { heart: HEART }); } catch (e) { console.error(e); }
  const mirror = createMirror(engine, M, { y: 0.03, scale: 0.5, hide: [pool, ...below] }), wet = new THREE.Box3(V(-8, 0, -7), V(8, 0.06, 9)), seen = new THREE.Frustum(), eyeM = new THREE.Matrix4(), dazzle = createDazzle(0xffe2c0); add(dazzle.mesh);
  const sounds = createSounds(kit.ctx, [{ at: [0, 3, -26], kind: 'wind', reach: 26, level: 0.42 }, { at: [0.5, 0, -1], kind: 'drop', reach: 6, level: 0.35 }]);
  const views = { 'b-cave-2': { pos: [0.1, 1.80, 3.0], look: [0.85, 4.25, -12], fov: 54 } }, E = 1.65, shot = !!kit.ctx.shot; let last = -9, came = 0;
  const stops = [
    { id: 'pool', title: 'The Pool at the Mouth', note: 'Seven stones lead over it. Look at the light in the water first, if the sky is still too bright.', at: [0.9, 0.1, -1.4], size: [2.4, 0.5, 5], focus: { pos: [0.3, Y0 + E, 3.6], look: [0.8, 2.4, -10], fov: 58 } },
    { id: 'terrace', title: 'The Terrace', note: 'The first ground outside, and the whole land before it.', at: [0.8, T + 0.2, -16.0], size: [3.2, 0.5, 3.2], focus: { pos: [-1.6, T + E, -13.2], look: [3.2, T + 3.2, -24], fov: 62 } },
    { id: 'circle', title: 'The Circle of the Five', use: 'sit', ...(circle ? { open: () => circle.open() } : {}), note: 'Fire, earth, air, water, and the fifth that holds them all: the solids of the old book, each about its own heart. Sit down in the middle.', at: [HEART[0], T + 0.25, HEART[1]], size: [1.7, 0.6, 1.7], lift: 0.7, far: 9, focus: { pos: [HEART[0], T, HEART[1]], look: [five.seat.eye[0] + five.seat.way.x * 10, five.seat.eye[1] + five.seat.way.y * 10 * 0.80, five.seat.eye[2] + five.seat.way.z * 10], fov: 62 }, up: [-0.7, -16.9] },
    { id: 'prow', title: 'The Prow', note: 'Nothing before you but cloud, and the far city. It is another city, not the temple you know.', at: [PROW[0], PROW[3] + 0.9, PROW[1] - 3.5], size: [6, 1, 1], focus: { pos: [PROW[0], PROW[3] + E, PROW[1] - 1.6], look: [6, 12, -110], fov: 62 } },
    { id: 'spindle', title: 'The Spindle', seat: true, note: 'Eight rims of light turning about one axis, as the last book of the old text tells it.', at: [-11.5, T + 0.45, -18.4], size: [2.3, 0.7, 0.8], focus: { pos: [-11.5, T, -18.4], look: [-9, 16, -60], fov: 66 } },
    { id: 'back', label: false, title: 'The Cave from Outside', note: 'So small a door, for all that lies behind it.', at: [0.4, 4.2, -10.5], size: [9, 8, 1.5], focus: { pos: [6.4, T + E, -21.8], look: [0.2, 4.6, -9], fov: 66 } },
    ...(circle ? circle.stops : []),
  ];
  return {
    scene, walk, stops, views, occluders: ROCK, look: { toneMapping: 'agx', exposure: 1.0, bloom: LT.bloom, grade }, lens: { near: 0.15, far: 9000 }, spawn: { at: [0.1, 3.4], look: [0.85, 4.25, -12] },
    arrivals: { hall: { at: [0.2, 7.6], look: [0.7, 3.6, -12] } },
    doors: [{ to: { half: 'hall' }, at: [0.2, DEEP, 17.6], out: [0, -1], r: 1.1, stand: 2.0, title: 'Down, into the cave' }, { to: HOME, at: [GATES.home[0], T, GATES.home[1]], out: [0, -1], r: 0.95 }, { to: 'library', at: [GATES.west[0], T, GATES.west[1]], out: [1, 0], r: 0.95 }, { to: 'einstein', at: [GATES.east[0], T, GATES.east[1]], out: [-1, 0], r: 0.95 }],
    ways: { out: [[0.9, -1], [0.4, -7.6], [-0.9, -14.6], [-1.2, -19.4], [PROW[0], -30, PROW[3]], [-4, -20], [-17, -15], [-14.6, -12.8], [12, -14], [19, -16]], down: [[0.2, 9], [0.2, 15.8, DEEP]] },
    afterPlace(e) { circle?.ready(scene); outside = scene.getObjectByName('touch')?.children.find(m => m.userData.interact?.id === 'back'); mirror.warm(e.camera, scene); engine.renderer.shadowMap.autoUpdate = false; engine.renderer.shadowMap.needsUpdate = engine.tier.shadows > 0; },
    update(t, dt, cam) {
      if (t - last > 0.6) came = t; last = t; const a = t - came;
      dazzle.set(shot ? 0 : a < 7 ? Math.max(0, 1.05 - 0.05 * a) * Math.exp(-a * 0.62) * smooth(7, 5.5, a) : 0);
      pour.intensity = LT.pour[1] * lerp(1, 0.3, smooth(-4.5, -9, cam.position.z)); dim.intensity = LT.dim[1] * lerp(1, 0.8, smooth(-6, -11, cam.position.z)); uOut.value = smooth(-5.5, -10.5, cam.position.z);                      // the light that comes in is for those who are still inside
      him.x = shot ? cam.position.x : nav.state.x; him.z = shot ? cam.position.z : nav.state.z; him.seated = shot ? Math.hypot(him.x - HEART[0], him.z - HEART[1]) < 0.3 : nav.focused?.id === 'circle'; five.update(t, dt, cam, him);
      M.update(t); sky.update(t, cam); life.update(t); if (outside) outside.visible = cam.position.z < -11.2; circle?.update(t, dt, cam); sounds.update(t, cam, circle ? circle.hush : 1); cam.updateMatrixWorld(); if (cam.position.z < 9.4 && seen.setFromProjectionMatrix(eyeM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsBox(wet)) mirror.render(cam, scene);
    },
    five, circle,                                          // for the tests and for films
    leave() { circle?.leave(); }, dispose() { circle?.dispose(); sounds.close(); },
  };
}
