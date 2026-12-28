// THE CIRCLE OF THE FIVE, on the terrace before the cave.  The five regular solids as the Timaeus gives them out: the tetrahedron to fire, the cube to earth, the
// octahedron to air, the icosahedron to water, and the dodecahedron, "the fifth, which the god used for the whole", to the cosmos.  (The old text pairs shapes and elements;
// that they sound, and which note each has, is ours.)
// They have three ways of standing, and drift from one to the next as slowly as clouds:
//   greet    he is still in the mouth or on the stones: side by side over the edge of the terrace, so that whoever steps out sees all five
//   circle   he is on the terrace: round the seat, at the height of his breast, gaps between them to walk through
//   wheel    he sits in the middle: a wheel in the air before him, with the sunrise in it, so that all five can be seen at once
// Who prefers reduced motion sees no drifting, no turning and no swelling: they stand in the circle, and stand before him when he has sat down.
//   const five = createSolids({ scene, S, M, walk, q, floor, sun, tier });
//   five.update(t, dt, cam, { x, z, seated })   five.strike(i, force)   five.breathe(level | null)   five.at(i)   five.hit(ray)   five.calm   five.lamps (for the floor)
import { THREE, lampLight } from '../common.js';
import { V, smooth, lerp, prep, merge, place } from '../dojo-lib.js';
import { lathe } from '../../../core/geo.js';
import { solid, dual, hull, openHull, rims, bars, beads, crystal, carried } from './gem.js';

export const HEART = [0.8, -16.0];                         // the middle of the circle: the gold rings were laid here before the five came
export const FIVE = [
  { id: 'tetra', key: '1', title: 'The Tetrahedron', of: 'fire', r: 1.16, glow: [1.0, 0.24, 0.03], tint: [0.95, 0.24, 0.07], kind: 0, held: 1.25, spin: 0.085, lean: 0.10 },
  { id: 'cube', key: '2', title: 'The Cube', of: 'earth', r: 1.10, glow: [0.98, 0.62, 0.20], spin: 0.045, lean: 0.0, stone: ['lapis', { scale: 1.31, roughness: 0.2, bump: 0.9 }] },
  { id: 'octa', key: '3', title: 'The Octahedron', of: 'air', r: 1.10, glow: [0.62, 0.80, 1.0], tint: [0.42, 0.62, 1.0], kind: 1, held: 0.34, spin: 0.07, lean: -0.07 },
  { id: 'dodeca', key: '4', title: 'The Dodecahedron', of: 'the cosmos', r: 1.02, glow: [0.58, 0.38, 1.0], spin: 0.05, lean: 0.12, stone: ['pearl', { scale: 1.7, roughness: 0.22, lustre: 0.8, glow: 0.02, color: 0xe6e2ee }] },
  { id: 'icosa', key: '5', title: 'The Icosahedron', of: 'water', r: 1.02, glow: [0.10, 0.62, 0.80], tint: [0.14, 0.72, 0.86], kind: 2, held: 0.5, spin: 0.06, lean: -0.10 },
];
const GREET = [[-2.0, -13.6], [-0.9, -17.6], [0.9, -21.4], [2.9, -17.6], [4.1, -13.6]];
const ORDER = [0, 1, 3, 4, 2];                              // who stands where, from the left: fire, earth, cosmos in the middle, water, air
const clamp01 = v => Math.min(1, Math.max(0, v)), RING = 4.35, N = FIVE.length, TAU = Math.PI * 2;

export function createSolids({ scene, S, M, walk, q, floor, sun, shot = false }) {
  const group = new THREE.Group(); group.name = 'the-five'; scene.add(group);
  const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const uP = { value: FIVE.map(() => V()) }, uC = { value: FIVE.map(() => V()) }, uAge = { value: FIVE.map(() => V(9, 9, 9)) }, uRad = { value: FIVE.map(f => f.r) }, uHalo = { value: FIVE.map(() => 1) }, uPart = { value: FIVE.map(() => new THREE.Matrix4()) };
  const gold = carried(S, 'gold', { scale: 1.13, roughness: 0.24 }, uPart), pearl = carried(S, 'pearl', { scale: 2.3, roughness: 0.16, lustre: 1.0, glow: 0.04 }, uPart), golds = [], pearls = [];
  /** The pieces of all five in one, each corner marked with whose it is. */
  const together = list => { const n = list.map(g => g.attributes.position.count), g = merge(list), part = new Float32Array(g.attributes.position.count); let k = 0; n.forEach((c, i) => { part.fill(i, k, k += c); }); if (k !== part.length) throw new Error('the five: a piece has lost its corners'); g.setAttribute('part', new THREE.BufferAttribute(part, 1)); return g; };
  const list = FIVE.map((f, i) => {
    const s = solid(f.id), o = new THREE.Group(), seg = q === 2 ? 11 : q ? 10 : 8, gems = [], thin = f.stone ? 0.030 : 0.024; o.name = f.id; o.scale.setScalar(f.r);
    const metal = [bars(s, thin, q === 2 ? 8 : 6)]; let body;
    if (f.stone) {
      const w = f.id === 'cube' ? { open: 0.60, deep: 0.15 } : { open: 0.58, deep: 0.10 }; body = new THREE.Mesh(openHull(s, { k: 0.985, ...w }), carried(S, ...f.stone)); metal.push(rims(s, { k: 0.985, ...w, w: f.id === 'cube' ? 0.018 : 0.014 }));
      const h = dual(s), k = f.id === 'cube' ? 0.47 : 0.54, c = crystal(M, h, { k, heart: 0.40, kind: 1, tint: f.id === 'cube' ? [0.98, 0.86, 0.60] : [0.80, 0.72, 1.0], glow: f.glow, sun, bounces: q ? 2 : 1 }), g = new THREE.Mesh(hull(h, k), c); gems.push(c); o.add(g); metal.push(bars(h, 0.012, 6, k));
    } else { const c = crystal(M, s, { k: 0.985, heart: f.id === 'tetra' ? 0.80 : 0.44, kind: f.kind, tint: f.tint, glow: f.glow, sun, held: f.held, bounces: q ? 3 : 2 }); gems.push(c); body = new THREE.Mesh(hull(s, 0.985), c); }
    o.add(body); golds.push(merge(metal)); pearls.push(beads(s, f.stone ? 0.062 : 0.054, seg)); group.add(o);
    return { f, o, gems, body: s, at: V(), v: V(), spin: i * 1.7, age: 9, hit: 0, push: 0, away: 0, light: 0.34, halo: 0.55, mover: { x: 0, z: 0, y: floor, r: 0 } };
  });
  for (const [list, m, name] of [[golds, gold, 'gold-of-the-five'], [pearls, pearl, 'pearls-of-the-five']]) { const x = new THREE.Mesh(together(list), m); x.name = name; x.frustumCulled = false; x.renderOrder = -1; x.raycast = () => {}; x.userData.soft = true; group.add(x); }      // all their gold at one stroke, and all their pearls, before the crystals that lie behind them
  for (const s of list) s.o.userData.soft = true;                                             // no walls: they float and give way (walk.movers); and the two meshes above stand in place only on the graphics chip
  group.traverse(m => { m.castShadow = m.receiveShadow = false; m.userData.noShadow = true; });
  // every heart is a lamp for the gold, the pearl and the inner sides of its own frame
  lampLight(group, { key: 'five', pars: 'uniform vec3 uFiveP[5]; uniform vec3 uFiveC[5];', uniforms: { uFiveP: uP, uFiveC: uC }, glsl: `{ int k = 0; float b = 1e9; for ( int i = 0; i < 5; i++ ) { vec3 d = uFiveP[i] - P; float x = dot( d, d ); if ( x < b ) { b = x; k = i; } }
    vec3 s = reflectedLight.directSpecular; reflectedLight.directSpecular = s / max( 1.0, max( s.r, max( s.g, s.b ) ) / 0.5 );
    beam( vec3( -0.36, 0.52, 0.77 ), vec3( 0.95, 0.74, 0.50 ) );
    lamp( uFiveP[k], uFiveC[k] * 1.6 * clamp( b * 1.3 - 0.15, 0.0, 1.0 ), 3.0 ); }` });
  for (const s of list) walk?.movers.push(s.mover);

  // ---------------------------------------------------------------- the light they shed: round each, on the floor under it, and the ring that goes out when one is touched
  const airy = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uP, uC, uAge, uRad, uHalo, uFloor: { value: floor + 0.022 } },
    vertexShader: /* glsl */`attribute vec4 aAt; uniform vec3 uP[5], uC[5], uAge[5]; uniform float uRad[5], uHalo[5], uFloor; varying vec2 vQ; varying vec3 vC, vA; varying float vLow, vR, vK, vS;
      void main(){ int i = int( aAt.z + 0.5 ); vec3 c = uP[i]; vLow = aAt.w; vR = uRad[i]; vC = uC[i]; vA = uAge[i]; vK = 1.0; vS = aAt.w > 0.5 ? mix( 1.9, 4.2, smoothstep( 0.40, 1.0, uHalo[i] ) ) : uHalo[i] * 3.4 * vR; vec4 v; vQ = aAt.xy * vS;
        if ( aAt.w > 0.5 ) { float up = c.y - uFloor; vK = ( 1.0 - smoothstep( 1.2, 4.0, up ) ) * smoothstep( -24.0, -22.6, c.z ) * smoothstep( -7.4, -9.0, c.z ); v = viewMatrix * vec4( c.x + vQ.x, uFloor, c.z + vQ.y, 1.0 ); }
        else { v = viewMatrix * vec4( c, 1.0 ); v.xy += vQ; v.z += 0.02; }
        gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */`varying vec2 vQ; varying vec3 vC, vA; varying float vLow, vR, vK, vS;
      float ring( float d, float age, float from, float far ){ float r = from + ( far - from ) * ( 1.0 - exp( -age * 1.5 ) ), w = 0.05 + age * 0.12, x = ( d - r ) / w; return exp( -x * x ) * exp( -age * 1.9 ) * smoothstep( 0.0, 0.10, age ); }
      // three rings may be on their way at once; when none is, none is reckoned
      float rings( float d, float from, float far ){ float k = 0.0; if ( vA.x < 3.0 ) { k = ring( d, vA.x, from, far ); if ( vA.y < 3.0 ) k += ring( d, vA.y, from, far ); if ( vA.z < 3.0 ) k += ring( d, vA.z, from, far ); } return k; }
      void main(){ float d = length( vQ ), g, k, edge; if ( d > vS ) discard;
        if ( vLow > 0.5 ) { edge = 1.0 - smoothstep( 0.62 * vS, vS, d ); g = 0.16 / ( 1.0 + d * d * 1.1 ); k = rings( d, 0.3, 4.0 ) * 0.55; }
        else { edge = 1.0 - smoothstep( 0.62 * vS, vS, d ); float x = max( d / vR - 0.55, 0.0 ); g = 0.085 * exp( -x * 1.9 ); k = rings( d, vR * 0.9, vR * 3.0 ) * 0.35; }
        gl_FragColor = vec4( ( vC * g + normalize( vC + 0.02 ) * k ) * edge * vK, 1.0 ); }` });
  { const at = [], idx = []; for (const low of [1, 0]) for (let i = 0; i < N; i++) { const b = at.length / 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) at.push(x, y, i, low); idx.push(...(low ? [b, b + 2, b + 1, b, b + 3, b + 2] : [b, b + 1, b + 2, b, b + 2, b + 3])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(at.length / 4 * 3), 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4)); g.setIndex(idx); const m = new THREE.Mesh(g, airy); m.frustumCulled = false; m.renderOrder = 6; m.name = 'light-of-the-five'; group.add(m); }

  // ---------------------------------------------------------------- the seat in the middle: two low steps of pearl, a line of gold, a cushion the colour of the hour
  { const [x, z] = HEART, seg = q === 2 ? 72 : 40, o = [x, floor + 0.012, z];
    const step = new THREE.Mesh(merge([place(lathe([[1.0, 0], [1.0, 0.10], [0.70, 0.10]], seg), o), place(lathe([[0.66, 0.10], [0.66, 0.22], [0.001, 0.22]], seg), o)]), S.get('pearl', { color: 0xb9b6cc, glow: 0.01, roughness: 0.3 }));
    const band = new THREE.Mesh(place(lathe([[0.70, 0.10], [0.70, 0.104], [0.66, 0.104]], seg), o), S.get('lapis', { roughness: 0.22 }));
    const line = new THREE.Mesh(merge([[1.0, 0.085], [0.66, 0.205]].map(([r, y]) => place(lathe([[r, y], [r + 0.012, y + 0.002], [r + 0.012, y + 0.014], [r, y + 0.016]], seg), o))), S.get('gold', { roughness: 0.25 }));
    const soft = new THREE.Mesh(merge([place(lathe([[0.40, 0.22], [0.50, 0.245], [0.535, 0.29], [0.50, 0.335], [0.38, 0.365], [0.12, 0.372], [0.02, 0.355], [0.001, 0.354]], seg), o)]), S.get('cloth', { color: 0x2b2a63, roughness: 0.75, scale: 3.0 }));
    group.add(step, band, line, soft); walk?.post({ x, z, r: 0.96, y0: floor - 0.2, y1: floor + 1.0 }); }

  // ---------------------------------------------------------------- where each belongs
  const m4 = new THREE.Matrix4(), hitO = V(), hitD = V(), hitQ = new THREE.Quaternion(); let form = '', gait = 0, breath = null, shown = 0.34, wheel = 0, first = true; const goal = V(), look = V(), right = V(), up = V();
  const slot = i => ORDER.indexOf(i);
  function belongs(i, how, cam) {
    const k = slot(i), f = FIVE[i];
    if (how === 'greet') return goal.set(GREET[k][0], floor + 1.45, GREET[k][1]);
    if (how === 'circle') { const a = -Math.PI / 2 + (k - 2) * TAU / N; return goal.set(HEART[0] + Math.cos(a) * RING, floor + 1.45 + (k === 2 ? 0.5 : 0), HEART[1] + Math.sin(a) * RING); }
    // the wheel: before the seat, as wide as the window allows
    const d = 7.2, tan = Math.tan((cam?.fov ?? 62) * Math.PI / 360), wide = tan * (cam?.aspect ?? 1.78), rx = Math.min(2.5, wide * d * 0.88 - 0.82), ry = Math.min(2.3, tan * d * 0.62), a = Math.PI / 2 - (k - 2) * TAU / N;
    return goal.copy(look).addScaledVector(right, Math.cos(a) * rx).addScaledVector(up, Math.sin(a) * ry);
  }
  const wheelSize = cam => Math.min(0.82, Math.tan((cam?.fov ?? 62) * Math.PI / 360) * (cam?.aspect ?? 1.78) * 7.2 * 0.24);
  const SEAT = { eye: [HEART[0], floor + 1.18, HEART[1]], way: V(-0.195, 0.262, -1).normalize() };      // he looks a little to the left of the axis: between the sun and the city
  { look.set(...SEAT.eye).addScaledVector(SEAT.way, 7.2); right.set(-SEAT.way.z, 0, SEAT.way.x).normalize(); up.crossVectors(right, SEAT.way).normalize(); }

  const api = {
    group, five: FIVE, list, seat: SEAT, uniforms: { uFiveP: uP, uFiveC: uC },
    get calm() { return still.matches; }, get form() { return form; },
    at: i => list[i].at, size: i => FIVE[i].r * list[i].o.scale.x / FIVE[i].r,
    /** One is touched: light goes out from it.  force 0..1 */
    strike(i, force = 1) { const s = list[i]; s.push = Math.min(1, 0.45 + 0.55 * force); s.age = 0; const a = uAge.value[i]; a.set(0, a.x, a.y); },
    /** 0 (empty) to 1 (full): they shine and swell with it.  null: nobody breathes here. */
    breathe(level) { breath = level; },
    /** The nearest solid on this ray, or -1.  ray: { origin, direction } */
hit(ray) {
      let best = -1, near = Infinity; const o = hitO, d = hitD, sq = hitQ;
      for (const round of [false, true]) {                                                                    // first what is really there, face by face; then, for a hasty finger, a little round it
        list.forEach((s, i) => {
          const r = s.o.scale.x; o.copy(ray.origin).sub(s.o.position); d.copy(ray.direction); let a = 0, b = Infinity;
          if (round) { const m = -o.dot(d), h = o.lengthSq() - m * m, q = r * 0.95; if (m <= 0 || h >= q * q) return; a = m; }
          else { sq.copy(s.o.quaternion).invert(); o.applyQuaternion(sq).multiplyScalar(1 / r); d.applyQuaternion(sq).multiplyScalar(1 / r); for (const n of s.body.normals) { const v = n.dot(d), w = s.body.inner - n.dot(o); if (Math.abs(v) < 1e-9) { if (w < 0) return; } else if (v < 0) a = Math.max(a, w / v); else b = Math.min(b, w / v); } if (a >= b) return; }
          if (a < near) { near = a; best = i; }
        }); if (best >= 0) return best;
      } return -1;
    },
    update(t, dt, cam, him) {
      const calm = still.matches, sit = !!him?.seated, want = sit ? 'wheel' : calm || !him || him.z < -7.2 ? 'circle' : 'greet'; dt = Math.min(dt, 0.1);
      if (want !== form) { form = want; gait = 0; } gait = Math.min(1, gait + dt / 2.5); wheel += ((sit ? 1 : 0) - wheel) * (calm || first ? 1 : 1 - Math.exp(-dt * 1.1));
      shown += ((breath === null ? 0.34 : lerp(0.07, 1.0, breath)) - shown) * (first ? 1 : 1 - Math.exp(-dt * (breath === null ? 1.2 : 9)));
      list.forEach((s, i) => {
        const g = belongs(i, form, cam); if (first || calm) { s.at.copy(g); s.v.set(0, 0, 0); } else {
          // on its way to its place it makes way: it swings out round whoever walks there, and stops nobody; at rest one is led round it
          s.away = Math.hypot(goal.x - s.at.x, goal.z - s.at.z); if (him && !sit && s.away > 0.4) { const x = s.at.x - him.x, z = s.at.z - him.z, d = Math.hypot(x, z) || 1, near = s.f.r + 1.3 - d; if (near > 0) { s.v.x += x / d * near * 9 * dt; s.v.z += z / d * near * 9 * dt; } }
          const w = 1.25 * smooth(0, 1, gait) + 0.05, a = goal.sub(s.at).multiplyScalar(w * w).addScaledVector(s.v, -2 * w); s.v.addScaledVector(a, dt).clampLength(0, 2.4); s.at.addScaledVector(s.v, dt); }
        if (!calm && !shot) s.spin += dt * s.f.spin * TAU * 0.35;
        s.age += dt; s.push *= Math.exp(-dt / 0.9); s.hit += (s.push - s.hit) * (1 - Math.exp(-dt / (s.push > s.hit ? 0.06 : 0.25)));      // quick repeats melt into one steady glow: light here never flickers
        const a = uAge.value[i]; a.addScalar(dt); if (a.x > 9) a.x = 9; if (a.y > 9) a.y = 9; if (a.z > 9) a.z = 9;
        const swell = calm ? 1 : 1 + (breath === null ? 0 : (shown - 0.5) * 0.13) + s.hit * 0.035, bob = calm ? 0 : Math.sin(t * 0.42 + i * 1.9) * 0.035, size = s.f.r * lerp(1, wheelSize(cam), wheel) * swell;
        s.o.position.set(s.at.x, s.at.y + bob, s.at.z); s.o.scale.setScalar(size); s.o.rotation.set(s.f.lean, s.spin, s.f.lean * 0.6); s.o.updateMatrixWorld(true); uPart.value[i].copy(s.o.matrixWorld);
        { const want = a.x < 2.4 ? 1 : 0.22 + 0.63 * clamp01(shown); s.halo += (want - s.halo) * (first ? 1 : 1 - Math.exp(-dt * 6)); uHalo.value[i] = s.halo; }      // the sheets of light are no larger than the light in them: a strike needs all of it, rest does not
        const L = shown * (breath === null ? 1 + 0.10 * Math.sin(t * 0.33 + i * 2.1) : 1) * 1.55 + s.hit * 1.1; s.light = L; uP.value[i].copy(s.o.position); uC.value[i].set(...s.f.glow).multiplyScalar(L * 1.25); uRad.value[i] = size;
        for (const c of s.gems) { const u = c.uniforms; u.uLight.value = L; u.uHit.value = s.hit * 0.5; u.uT.value = calm ? 0 : t; u.uRot.value.setFromMatrix4(m4.makeRotationFromEuler(s.o.rotation)); }
        s.mover.x = s.at.x; s.mover.z = s.at.z; s.mover.r = form === 'circle' && s.away < 0.4 && s.at.y - floor < 2.2 ? size * 0.8 : 0;
      }); first = false;
    },
  };
  api.update(0, 0, null, null); first = true; return api;
}
