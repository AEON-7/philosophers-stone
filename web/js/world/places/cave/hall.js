// THE HALL OF SHADOWS AND THE CLIMB: metres, the wall of shadows at z = -14, the watchers at z = 0, the low wall at z = 12, the fire at z = 26 on its shelf.
// In the north-west corner a cold ray finds the first steps; they lead into a cleft and on, through a passage cut in the rock (PIECES), up to the light.
import { THREE, createMaterials, createFx, createKit, createWalk, createMason, HeightFog, setFogSun, pour, lampLight, HOME } from '../common.js';
import { makeNoise } from './noise.js';
import { box, lathe } from '../../../core/geo.js';
import { boulder, archway, archDist } from './stone.js';
import { V, smooth, lerp, patched, seated, MeshBuilder, mulberry32, merge, place, fixWinding, taperedTube, TAU } from '../dojo-lib.js';
import { figuresAhead } from './figures.js';
import { createDust, createDazzle, createVeil, soft } from './air.js';
import { createPassage, flight, groundOf, chunks, net, radiusTable, carve, sills } from './cavern.js';
import { createCarriers, createShade, LINE } from './shades.js';
import { createSounds } from './sound.js';
import { FIRELIGHT as LT, grade } from './light.js';
const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);                       // (Math.hypot is many times slower)

const FIRE = V(0, 5.3, 26), WALL = -14, EMPTY = 9, SHELF = 4.42;             // EMPTY: the place on the bench kept for whoever comes
const X1 = -22.2, Y1 = 5.44, Y2 = 10.2, Y3 = 14.96, Y4 = 20.4;               // where the old steps end, and the four levels of the climb
const POOL = [-29.7, -7.7, 1.35], TOP = [-41.4, Y4, -7.0];
const PIECES = [
  { a: [-23.0, Y1, -6.1], b: [-28.4, Y1, -6.4], w: 1.6, h: 3.4, flat: true }, { a: [-28.8, Y1, -6.7], b: [-28.8, Y1, -6.7], w: 3.2, h: 4.8, flat: true }, { a: [-28.9, Y1, -5.0], b: [-29.2, Y1, -3.2], w: 1.6, h: 3.6, flat: true },
  { a: [-29.2, Y1, -3.2], b: [-29.2, Y2, 5.2], w: 1.55, h: 3.6 }, { a: [-29.2, Y2, 5.2], b: [-28.9, Y2, 9.2], w: 1.9, h: 3.8, flat: true }, { a: [-28.9, Y2, 9.2], b: [-17.0, Y2, 9.7], w: 1.8, h: 3.9, flat: true }, { a: [-28.9, Y2, 9.2], b: [-31.0, Y2, 9.2], w: 1.7, h: 3.7, flat: true },
  { a: [-18.7, Y2, 9.7], b: [-15.4, Y2, 9.7], w: 2.36, h: 4.3, flat: true },                                        // before the window
  { a: [-31.0, Y2, 9.2], b: [-39.4, Y3, 9.2], w: 1.55, h: 3.6 }, { a: [-39.4, Y3, 9.2], b: [-41.4, Y3, 8.6], w: 1.8, h: 3.9, flat: true }, { a: [-41.4, Y3, 8.6], b: [-41.4, Y3, 6.9], w: 1.7, h: 3.8, flat: true },
  { a: [-41.4, Y3, 6.9], b: [-41.4, Y4, -2.7], w: 1.6, h: 3.8 }, { a: [-41.4, Y4, -2.7], b: [-41.4, Y4, -8.4], w: 1.7, h: 4.1, flat: true }];
// where the rock was opened, great blocks hold its edge: at the end of the old steps, and round the window
const ARCHES = [{ at: [-24.7, Y1, -6.2], ry: Math.PI / 2, r: 1.42, spring: 1.75, deep: 1.7, seed: 2 }, { at: [-16.95, Y2, 9.7], ry: Math.PI / 2, r: 2.25, spring: 1.15, t: 0.95, deep: 1.15, foot: 0.5, n: 13, seed: 5 }];
// what hides a name: the rock round the hall and between the turns of the climb, in broad strokes
const slab = (x1, z1, x2, z2, y0, y1, t = 0.4) => ({ type: 'seg', x1, z1, x2, z2, t, y0, y1 });
const ROCK = [slab(-22.6, -16, -22.6, -8.2, -5, 24), slab(-22.6, -8.2, -22.6, -4.3, 9.3, 24), slab(-22.6, -8.2, -22.6, -4.3, -5, 4.6), slab(-22.6, -4.3, -19.0, 6.6, -5, 24), slab(-18.4, 6.8, -18.4, 12.6, -5, 10.3, 0.3), slab(-18.4, 6.8, -18.4, 12.6, 14.2, 24, 0.3), slab(-18.6, 12.8, -17.6, 34, 3.5, 24), slab(-17.6, 34, -8, 45, 3.5, 24),
  slab(-27.2, -4.2, -27.2, 7.0, -5, 24, 0.3), slab(-26.6, 7.2, -18.8, 7.2, -5, 24, 0.3), slab(-31.6, -4, -31.6, 6.8, -5, 24, 0.3), slab(-38.6, 6.4, -31.6, 6.8, -5, 24, 0.3), slab(-39.2, -10, -39.2, 6.2, -5, 27, 0.3), slab(-32.0, -10, -32.0, -4.4, -5, 18, 0.3), slab(-14.5, 12, 14.5, 12, 0, 2.1, 0.3), slab(20.5, -14, 20.5, 34, -5, 24)];
const PIPES = [{ a: [-29.7, 8.5, -7.7], b: [-29.2, 20, -8.3], r: 1.15 }];

export async function buildHall(engine, kit) {
  const q = kit.q, fine = q === 2 ? 1 : q === 1 ? 0.8 : 0.5, G = n => Math.max(4, Math.round(n * fine));
  // the watchers are worked out beside the page, from the first moment on: a quarter of all the work of this half
  const row = [], hows = [], names = [], rowRandom = mulberry32(12); for (let i = 0; i < 14; i++) { const r = rowRandom, x = -9.1 + i * 1.4, a = Math.PI + (r() - 0.5) * 0.34, j = (r() - 0.5) * 0.24; if (i === EMPTY) continue; const how = { pose: r() < 0.22 ? 'lean' : 'sit', seed: i + 3 }, wear = r() >= 0; if (i < 7) { how.seed = 3 + i % 2; how.pose = 'sit'; }
    const twin = { 12: 10, 13: 11 }[i], name = i < 7 ? 'far' + i % 2 : twin ?? i; let k = names.indexOf(name); if (k < 0) { k = names.push(name) - 1; hows.push({ ...how, cell: (i > 9 ? 0.0165 : i > 6 ? 0.021 : 0.027) * (q === 2 ? 1 : q === 1 ? 1.25 : 2), hood: wear }); } row.push({ k, a, turned: !!twin || i > 3 && i < 7, at: [x + j, 0.0, 0.02 + (r() - 0.5) * 0.14] }); }
  const shapes = figuresAhead(hows);
  const scene = new THREE.Scene(), M = createMaterials(engine), F = createFx(engine), K = createKit(engine, M, F), N = makeNoise(4), add = (...o) => { scene.add(...o); return o[0]; }, C = ([c, k]) => [c, k];
  const walk = createWalk(), solids = [];                                          // solids: what stops the dust's light
  scene.background = new THREE.Color(0x020102);
  setFogSun(V(0, 0, 1), new THREE.Color(LT.fogFire[0]).multiplyScalar(LT.fogFire[1]), -4, 0.0006);
  scene.fog = new HeightFog(new THREE.Color(LT.fog[0]), LT.fog[1], LT.fog[2]);
  add(new THREE.HemisphereLight(LT.hemi[0], LT.hemi[1], LT.hemi[2] * (q ? 1 : 1.35)));

  // ---------------------------------------------------------------- the lights: one fire behind everyone, and one thin cold ray from the way out
  // The fire is two lamps in one place: a narrow one that draws the shadows finely on the wall, and a wide weak one for the rest of the hall.
  const FA = 0.56, fire = new THREE.SpotLight(...C(LT.fire), 0, FA, 0.85, 1.25); fire.position.copy(FIRE); fire.target.position.set(0, 3.0, WALL); add(fire, fire.target);
  const wide = new THREE.SpotLight(...C(LT.wide), 0, 1.15, 1.0, 1.25); wide.position.copy(FIRE); wide.target.position.set(0, 2.2, WALL); add(wide, wide.target);
  const hearth = new THREE.PointLight(...C(LT.hearth), 19, 1.6); hearth.position.set(FIRE.x, FIRE.y + 0.9, FIRE.z + 0.4); add(hearth);
  // the ray: it comes down a chimney of rock onto the first steps
  const COLD = V(-14.6, -0.4, -5.8), HOLE = V(-11.2, 14.0, -4.6), axis = HOLE.clone().sub(COLD).normalize(), LAMP = COLD.clone().addScaledVector(axis, 44);
  const cold = new THREE.SpotLight(...C(LT.cold), 0, 0.036, 0.55, 0); cold.position.copy(LAMP); cold.target.position.copy(COLD); add(cold, cold.target);
  const edge = new THREE.DirectionalLight(...C(LT.edge)); edge.position.set(-20, 9, -11); add(edge);
  const chill = new THREE.PointLight(...C(LT.chill), 17, 1.4); chill.position.set(COLD.x + 0.3, 0.2, COLD.z + 0.6); add(chill);
  const high = new THREE.PointLight(...C(LT.high), 11, 1.3); high.position.copy(HOLE).addScaledVector(axis, 1.5); if (q) add(high);                              // the low tier carries one lamp less, and a little more light from everywhere
  const shadows = engine.tier.shadows > 0;
  for (const [l, z, n, f, b] of [[fire, Math.min(4096, Math.max(1024, engine.tier.shadows * 2)), 2.2, 60, 0.02], [wide, Math.min(2048, Math.max(1024, engine.tier.shadows)), 2.2, 60, 0.04], [cold, q === 2 ? 2048 : 1024, 12, 60, 0.04]]) { l.castShadow = shadows; l.shadow.mapSize.set(z, z); l.shadow.camera.near = n; l.shadow.camera.far = f; l.shadow.bias = -0.0003; l.shadow.normalBias = b; l.shadow.radius = l === fire ? 3.5 : 2.2; }

  // ---------------------------------------------------------------- the rock
  const pass = createPassage({ pieces: PIECES, pipes: PIPES, noise: N, calm: (x, y, z) => (z < 1 ? smooth(-25.3, -27.4, x) * (x > -35 ? lerp(1, 0.16, smooth(11.5, 16.5, y)) : 1) : smooth(-18.2, -20.6, x)), drop: (x, z) => (x > X1 && Math.abs(z + 6) < 4 ? 3.9 : undefined) }), CUT = pass.punch('vWPos.x < -14.0 && vWPos.y > 3.0');
  const layered = (name, color, o = {}) => patched(M, name, { color, roughness: 0.95, scale: 0.9, bump: o.bump ?? 1.6, ...(o.side ? { side: o.side } : {}) }, o.tag || 'rock', (q ? s => s : s => s.replace(/grad \+= [^;]*;/, ''))(`{ vec4 k1 = triA( vWPos * vec3( 0.055, 0.12, 0.055 ), w, 1.0 ), k2 = k1.gbar; diffuseColor.rgb *= mix( 0.45, 1.35, k1.r ) * mix( 0.88, 1.32, k2.g ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.12, 0.95, 0.82 ), smoothstep( 0.5, 0.75, k1.g ) ); grad += triG( vWPos * 0.22, w, 1.0, 1.0 ) * 0.9; } ${o.cut || ''}`));
  const rock = layered('travertine', 0x4b4650, { side: 'double', bump: 1.1, cut: CUT }), ground = layered('travertine', 0x454048, { bump: 1.1, tag: 'ground', cut: 'diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 1.7, 0.98, 0.58 ), smoothstep( 12.0, 15.5, vWPos.z ) );' }), worked = M.get('travertine', { color: 0x5e4a3a, roughness: 0.85, ashlar: { course: 0.673, block: 1.7, joint: 0.006, strength: 0.8 } });
  const cleft = (y, z) => Math.exp(-(((z + 5.8 + 0.02 * y) / (1.6 + 0.03 * y)) ** 2));
  const END = z => Math.sqrt(Math.max(0.0004, 1 - (Math.max(0, z - 33) / 12.6) ** 2)), W = z => END(z) * (18.8 + 1.8 * Math.sin(z * 0.13 + 1)), Hh = z => END(z) * lerp(15.5, 21, smooth(-12, 18, z));
  const rawY = (x, z) => { const s = -3.0 * smooth(-2.0, -11.5, z), shelf = 4.35 * smooth(21.4, 24.2, z - 0.05 * x * x * smooth(4, 0, Math.abs(z - 20) - 4) + N.fbm(x * 0.3, 1, z * 0.3, 3) * 1.6); return s + shelf + 0.20 * N.fbm(x * 0.35, 0, z * 0.35, 4) * smooth(0, 3, Math.abs(z)) + smooth(26, 40, z) * 2.2 + (() => { const h = 0.655 * (-11.4 - x) - 1.75, d = Math.abs(z + 5.8); return x < -9 ? Math.max(0, Math.min(h, 5.12) - s) * smooth(6.5, 1.0, d) + smooth(1.1, 2.4, d) * smooth(6, 3, d) * smooth(-10.5, -15, x) * (1.0 + 1.6 * N.fbm(x * 0.5, 8, z * 0.5, 4)) : 0; })() + 3.0 * smooth(13.5, 21, Math.abs(x) + 1.4 * N.fbm(x * 0.2, 5, z * 0.2, 3)) * smooth(-3, 3, z); };
  // where steps begin and end the rock is levelled: [x, z, y, radius]
  const PADS = [[11.4, 18.4, 0.1, 1.5], [-11.4, 18.4, 0.1, 1.5], [11.4, 28.4, SHELF, 1.9], [-11.4, 28.4, SHELF, 1.9], [0, 26, SHELF, 2.6], [0, 38.6, 5.6, 2.4]];
  const floorY = (x, z) => { let y = rawY(x, z); for (const [a, b, h, r] of PADS) y = lerp(y, h, smooth(r + 2.2, r, hyp(x - a, z - b))); return y; };
  let vault; { // vault and sides
    const nu = G(340), nv = G(260), f = (u, v) => { const z = lerp(-17, 45.55, v), a = lerp(-0.22, 1.22, u) * Math.PI, c = Math.cos(a), s = Math.sin(a), sg = Math.sign(c), x0 = sg * Math.pow(Math.abs(c), 0.72) * W(z), y0 = Math.sign(s) * Math.pow(Math.abs(s), 0.80) * Hh(z);
      const n1 = N.fbm(x0 * 0.10, y0 * 0.10, z * 0.10, 5), n2 = N.fbm(x0 * 0.34 + 7, y0 * 0.5, z * 0.34, 4), led = (y0 * 0.62 + n1 * 3.0), saw = led - Math.floor(led); let k = 1 + 0.42 * n1 + 0.10 * n2; const out = V(x0, y0 * 0.8, 0).normalize(); let d = 0.6 * saw * saw;
      const dr = Math.pow(Math.max(0, s), 3) * 1.2 * Math.max(0, N.fbm(x0 * 0.45, 3, z * 0.45, 3)) * 2; let x = x0 * k - out.x * d, y = y0 * k - out.y * d - dr; if (c < 0) x -= 11.0 * cleft(y, z) * smooth(10.5, 7, y); const p = V(x, y, z + 0.8 * n2); if (c < 0.6 && y > 4) { const t = p.clone().sub(COLD), al = t.dot(axis), R0 = t.addScaledVector(axis, -al), R = R0.length(), a2 = Math.atan2(t.z, t.x), rim = 2.35 + 0.6 * Math.sin(a2 * 2 + 0.6) + 0.55 * N.fbm(Math.cos(a2) * 1.3 + 4, al * 0.12, Math.sin(a2) * 1.3, 4); const up = 13 * smooth(rim + 0.55, rim - 0.35, R) + 0.9 * smooth(rim + 2.2, rim, R); p.addScaledVector(axis, up); const o = smooth(0.6, 3.2, p.clone().sub(HOLE).dot(axis)) * (R < 4 ? 1 : 0); if (o > 0 && R > 1e-3) p.addScaledVector(R0, o * (Math.max(R, 2.5 + 0.3 * N.fbm(Math.cos(a2) * 1.6, al * 0.3, Math.sin(a2) * 1.6 + 4, 3)) / R - 1)); } return p; };
    vault = net(nu, nv, f, { turn: (p, n) => n.x * p.x + n.y * (p.y - 3) > 0, occ: p => 0.25 + 0.75 * smooth(-19.5, -23, p.x) * cleft(p.y, p.z) }); }
  const inHall = radiusTable(vault), rocks = [], arch = ARCHES.map(a => archDist(a)), offArch = (x, y, z) => (x > -14 ? 1e3 : Math.min(arch[0](x, y, z), arch[1](x, y, z)));
  { const c = V(); carve(vault, (x, y, z) => { if (y < 20) return 1e3; const al = c.set(x, y, z).sub(HOLE).dot(axis); return c.addScaledVector(axis, -al).length() > 4.5 ? 1e3 : 10.7 - al; }, 4); pass.clear(vault); carve(vault, (x, y, z) => x > -14 ? 1e3 : Math.min(Math.max(x + 17.15, Math.abs(z - 9.7) - 3.6, 9.4 - y, y - 16), Math.max(x + 25.1, Math.abs(z + 6.2) - 2.25, Y1 - 1 - y, y - Y1 - 4.0), offArch(x, y, z)));
    rocks.push(vault.clone()); for (const g of chunks(vault, (x, y, z) => Math.floor((z + 17) / 13) * 4 + (y > 9 ? 2 : 0) + (x > 0 ? 1 : 0))) { const m = K.mesh(g, rock); add(m); solids.push(m); } }
  { // the end of the hall: one rock, that grows smooth and pale toward its middle where the shadows go by
    const f = (u, v) => { const x = lerp(-28, 28, u), y = lerp(-5, 23, v), n = N.fbm(x * 0.13, y * 0.13, 2, 4), n2 = N.fbm(x * 0.42, y * 0.55, 5, 4), q = Math.max((hyp(x / 15.6, (y - 3.2) / 8.8) - 1) * 9, -3.6 - y) + 4.2 * n + 1.6 * n2, m = smooth(-3.4, 3.2, q), rough = Math.abs(N.fbm(x * 0.5, y * 0.9 + 0.25 * x, 5, 4));
      return V(x, y, WALL - 0.55 + 0.0024 * x * x * (1 - m) + 0.16 * N.fbm(x * 0.25, y * 0.25, 9, 3) + m * m * (2.2 + 3.4 * n + 2.6 * rough) + smooth(3, 11, q) * 3.0); };
    const g = net(G(260), G(148), f, { occ: () => 0.05, turn: (p, n) => n.z < 0 }); pass.clear(g); carve(g, (x, y, z) => offArch(x, y, z)); rocks.push(g); const m = K.mesh(g, patched(M, 'travertine', { color: 0x4b4650, roughness: 0.95, scale: 0.9, bump: 1.1 }, 'greatwall', `{ vec4 k1 = triA( vWPos * 0.045, w, 1.0 ), k2 = triA( vWPos * 0.13, w, 1.0 ), k3 = triA( vWPos * 0.42, w, 1.0 ); float r0 = length( vec2( vWPos.x / 15.0, ( vWPos.y - 3.2 ) / 8.6 ) ) + ( k2.r - 0.5 ) * 0.42 + ( k3.g - 0.5 ) * 0.16, m = smoothstep( 1.06, 0.52, r0 );
      vec3 pale = vec3( 0.60, 0.46, 0.33 ) * mix( 0.62, 1.14, k1.r ) * mix( 0.80, 1.08, k3.g ) * mix( 0.88, 1.06, k2.g ); diffuseColor.rgb = mix( diffuseColor.rgb * mix( 0.5, 1.35, k1.g ), pale, m ); bump *= mix( 1.0, 0.16, m ); }`), { cast: false }); add(m); solids.push(m); }
  // the ground, and the same little triangles under the feet
  const GX = G(190), GZ = G(220), H = new Float32Array((GX + 1) * (GZ + 1)), gx = 48 / GX, gz = 62 / GZ;
  const groundAt = (x, z) => { const u = (x + 24) / gx, v = (z + 16) / gz, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= GX || j >= GZ) return undefined; const p = u - i, r = v - j, a = j * (GX + 1) + i; return (H[a] * (1 - p) + H[a + 1] * p) * (1 - r) + (H[a + GX + 1] * (1 - p) + H[a + GX + 2] * p) * r; };
  { const land = net(GX, GZ, (u, v) => { const x = lerp(-24, 24, u), z = lerp(-16, 46, v); return V(x, floorY(x, z), z); }, { occ: () => 0.05, turn: (p, n) => n.y < 0 }), P = land.attributes.position; for (let i = 0; i < H.length; i++) H[i] = P.getY(i);
    for (const g of chunks(land, (x, y, z) => Math.floor((z + 16) / 21))) { const m = K.mesh(g, ground); add(m); solids.push(m); } }
  { // stone that has run down for ages: pillars at the sides, teeth above
    const r = mulberry32(5), g = []; const flow = (x, z, y0, y1, r0, w, seed) => { const a = G(26), b = G(40), mb = new MeshBuilder(), f = (u, v) => { const t = u * TAU, y = lerp(y0, y1, v), k = r0 * (w + (1 - w) * Math.pow(Math.abs(v * 2 - 1), 2.2)) * (1 + 0.13 * Math.sin(t * 7 + seed + N.n3(v * 5, seed, 1) * 2) + 0.35 * N.fbm(Math.cos(t) * 1.2 + seed, v * 4, Math.sin(t) * 1.2, 3) + 0.05 * Math.sin(v * 46)); return V(x + Math.cos(t) * k, y, z + Math.sin(t) * k); }, e = 1 / 300; mb.grid(a, b, (u, v) => ({ p: f(u, v), n: f(u, v + e).sub(f(u, v - e)).cross(f(u + e, v).sub(f(u - e, v))).normalize(), occ: 0.1 })); g.push(fixWinding(mb.build())); };
    flow(17.6, 3.5, -1, 18, 2.4, 0.42, 2); flow(18.6, -7, -4, 17, 2.0, 0.4, 3); flow(-19.4, 13.5, 0, 20, 2.4, 0.42, 4); flow(16.4, 17, 0, 21, 2.0, 0.42, 5);
    for (let i = 0; i < 26; i++) { const q = i % 2, z = lerp(-9, 26, ((i - q) / 2 * 0.38197) % 1) + r() * 5, x = (((i - q) / 2 * 0.618 + 0.13) % 1 * 2 - 1) * 15 + r() * 4, L = (0.5 + 2.6 * r() * r()) * (q ? 0.7 : 1.5); if (x < 1 && z > 9) continue; const top = Hh(z) * 0.93 - 0.016 * x * x; const pts = [[0.012, 0], [0.04, L * 0.2], [0.08, L * 0.5], [0.13, L * 0.75], [0.24 + 0.1 * r(), L], [0.5, L + 1.4], [1.3, L + 5]]; const c = lathe(pts, 9), [ax, az] = { 1: [1.45, 0.7], 16: [-2.1, -1.0], 17: [0.5, 1.8] }[i] ?? [0, 0]; g.push(place(c, [x + ax, top - L, z + az], r() * 6)); }                       // three of them stand back from the mouth of the ray's chimney
    const all = merge(g); rocks.push(all); const m = K.mesh(all, rock); add(m); solids.push(m); }

  // ---------------------------------------------------------------- the low wall, dressed; the line divided in four on its coping
  const steps = []; { const g = merge([place(box(29, 2.02, 0.66), [0, 0, 12]), place(box(29.2, 0.18, 0.86), [0, 2.02, 12]), place(box(29.2, 0.16, 0.90), [0, 0, 12])]); rocks.push(g); const m = K.mesh(g, worked); add(m); solids.push(m); }
  { const g = [], L = [0, 4, 9.33, 14.67, 24.0], q = [...L]; for (let i = 0; i < 4; i++) g.push(place(box(q[i + 1] - q[i] - 0.14, 0.012, 0.07), [-12 + (q[i] + q[i + 1]) / 2, 2.2, 12])); add(K.mesh(merge(g), M.get('gold'))); }

  // ---------------------------------------------------------------- the watchers, seated and not bound; one place among them is empty
  { var cloth, watchers; const A = [], bench = [], r = rowRandom; for (const w of row) { const g = await shapes(w.k); A.push(place(w.turned ? mirrored(g) : g, w.at, w.a)); }
    bench.push(place(box(21.4, 0.40, 0.62, { occBottom: 0.5 }), [0, 0, 0.12]), place(box(21.6, 0.07, 0.74), [0, 0.39, 0.12]));
    watchers = merge(A); const seat = merge(bench); rocks.push(watchers, seat); cloth = patched(M, 'alabaster', { color: 0x4a4450, roughness: 1.0, scale: 1.2, bump: 0.4 }, 'cloth', '{ vec4 k1 = triA( vWPos * 0.6, w, 1.0 ); float who = hash12( vec2( floor( ( vWPos.x + 9.8 ) / 1.4 ), 3.0 ) ); diffuseColor.rgb = mix( 0.6, 1.2, k1.r ) * mix( vec3( 0.006, 0.008, 0.020 ), vec3( 0.020, 0.010, 0.008 ), who ) * mix( 0.35, 2.3, fract( who * 7.3 + 0.2 ) ) * ( 0.75 + 0.5 * k1.g ) * mix( 1.0, 0.42, smoothstep( 1.5, 6.0, vWPos.x ) ); vec3 q = vWPos * vec3( 1.0, 0.35, 1.0 ); grad = triG( q * 2.6, w, 1.0, 1.0 ) + 0.5 * triG( vWPos * 9.0, w, 1.0, 1.0 ); bump = 0.55; }'); const a = K.mesh(watchers, cloth), b = K.mesh(seat, patched(M, 'travertine', { color: 0x3a3230, roughness: 0.9, bump: 0.8 }, 'bench', 'diffuseColor.rgb *= 0.42;')); b.userData.bench = true; add(a, b); solids.push(a, b); }

  // ---------------------------------------------------------------- the carriers, and what they carry; two who rest
  const robe = M.get('alabaster', { color: 0x3c2a26, roughness: 0.95, scale: 1.4, bump: 0.6 }), carriers = createCarriers({ K, q, robe, wood: M.get('bark', { color: 0x24160d, roughness: 0.8 }) }); add(carriers.group);
  { const two = merge([[6.6, 17.0, 2.2], [7.7, 17.5, 3.0]].map(([x, z, a]) => place(seated({ kind: 'floor', seed: Math.round(x * 7) }), [x, floorY(x, z), z], a))); rocks.push(two); add(K.mesh(two, M.get('alabaster', { color: 0x3c2a27, roughness: 0.95, scale: 1.4, bump: 0.6 }))); }

  // ---------------------------------------------------------------- the fire on its shelf
  { const r = mulberry32(3), logs = [], y = floorY(0, 26); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r() * 0.9, d = 0.8 + 0.5 * r(), e = 0.5 + 0.4 * r(); logs.push(taperedTube([V(Math.cos(a) * d, y + 0.08, 26 + Math.sin(a) * d), V(Math.cos(a) * d * 0.4, y + 0.3 + 0.15 * r(), 26 + Math.sin(a) * d * 0.4), V(-Math.cos(a + 0.5) * 0.3, y + e, 26 - Math.sin(a + 0.5) * 0.3)], 0.13, 0.09, 9, { rough: 0.14 })); } rocks.push(merge(logs.map(g => g.clone()))); const m = K.mesh(merge(logs), M.get('bark', { color: 0x070302, emissive: 0xff3a08, emissiveIntensity: 0.05 }), { cast: false }); add(m);
    const st = [], five = [0, 1, 2, 3, 4].map(k => boulder(0.40, 60 + k, 0.8, q === 2 ? 11 : q ? 8 : 5)); for (let i = 0; i < 15; i++) { const a = i / 15 * TAU, g = five[i % 5].clone(); st.push(place(g, [Math.cos(a) * 1.9, y - 0.05, 26 + Math.sin(a) * 1.9], i, 0.85 + 0.3 * r())); } const ring = merge(st); rocks.push(ring); add(K.mesh(ring, ground, { cast: false }));
    for (const [dx, dz, s, k] of [[0, 0, 2.4, 0.15], [-0.6, 0.2, 1.7, 0.12], [0.65, 0.1, 1.8, 0.12], [0.15, -0.4, 2.0, 0.10], [1.0, 0.4, 1.1, 0.13], [-1.0, -0.3, 1.1, 0.13]].slice(0, q ? 6 : 3)) { const f = F.fire({ size: s, intensity: k }); f.position.set(dx, y + 0.25, 26 + dz); f.traverse(o => { if (o.isMesh && o.material.fragmentShader) o.material.fragmentShader = o.material.fragmentShader.replace('vec3( 1.0, 0.25, 0.04 ), vec3( 1.0, 0.62, 0.22 )', 'vec3( 1.0, 0.13, 0.01 ), vec3( 1.0, 0.36, 0.06 )').replace('vec3( 1.0, 0.92, 0.7 )', 'vec3( 1.0, 0.66, 0.26 )'); if (o.isPoints) o.visible = false; if (o.isSprite) o.material.color.multiplyScalar(dx ? 0.03 : 0.22); }); add(f); }
    const em = F.motes({ radius: 2.4, height: 11, count: 110, beamRadius: 2.2, color: 0xff7a28, size: 0.028, intensity: 2.2 }); em.position.set(0, y + 1, 25.5); add(em); }

  // ---------------------------------------------------------------- the way out: rough steps into the cleft, and the ray that finds them
  const worn = patched(M, 'travertine', { color: 0x77747c, roughness: 0.8, bump: 1.1 }, 'steps', '{ vec4 k1 = triA( vWPos * 0.5, w, 1.0 ); diffuseColor.rgb *= mix( 0.45, 1.15, k1.r ) * mix( 0.16, 1.0, smoothstep( -20.5, -14.5, vWPos.x + ( k1.g - 0.5 ) * 3.0 ) ); }');
  { const g = [], r = mulberry32(2); for (let i = 0; i < 20; i++) { const x = -11.4 - i * 0.55, y = -2.0 + i * 0.36, z = -5.7 - 0.03 * i; g.push(place(box(0.95, 0.6, 2.5 - 0.03 * i), [x, y, z + (r() - 0.5) * 0.12], (r() - 0.5) * 0.08)); if (i < 19) g.push(place(box(0.30, 0.18, 2.36 - 0.03 * i), [x + 0.475 - 0.41, y + 0.6, z])); }          // great blocks, and between each two a half step for the foot
    const all = merge(g); add(K.mesh(all, worn)); steps.push(all); }
  { // night in the chimney's mouth, and its stars
    const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShaderMaterial({ fog: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 vU; float h( vec2 p ){ return fract( sin( dot( p, vec2( 12.99, 78.23 ) ) ) * 43758.5 ); } void main(){ vec2 c = vU * 60.0, i = floor( c ), f = fract( c ) - 0.5; float s = step( 0.90, h( i ) ) * exp( - dot( f, f ) * 60.0 ) * ( 0.6 + 2.4 * h( i + 3.0 ) ); gl_FragColor = vec4( vec3( 0.05, 0.11, 0.34 ) * 1.4 + vec3( 0.8, 0.9, 1.0 ) * s, 1.0 );\n#include <tonemapping_fragment>\n}' })); m.position.copy(HOLE).addScaledVector(axis, 11); m.lookAt(COLD); m.userData.noBeam = true; m.castShadow = false; add(m); }
  { const mo = F.motes({ radius: 1.6, height: 15, count: 260, beamRadius: 1.3, color: 0xcfe0ff, size: 0.022, intensity: 1.0 }); mo.position.copy(COLD); mo.quaternion.setFromUnitVectors(V(0, 1, 0), axis); add(mo); }  if (!q) for (const [r0, r1, s, c] of [[1.15, 0.72, 0.17, 0.45], [2.3, 1.1, 0.030, 0.2]]) { const ray = pour({ engine, S: M }, { radius: r0, top: r1, height: 17, color: LT.dustCold[0], strength: s, comb: c, soft: 4, edge: 0.0, head: 0.4 }); ray.position.copy(COLD); ray.quaternion.setFromUnitVectors(V(0, 1, 0), axis); add(ray); }

  // ---------------------------------------------------------------- two flights of dressed steps up to the shelf of the fire, one on either side
  const mason = createMason({ parent: scene, walk, mat: worked }), ramps = [];
  for (const x of [11.4, -11.4]) {
    const y0 = groundAt(x, 18.6), y1 = groundAt(x, 27.4), a = [x, y0, 18.9], b = [x, y1, 27.0], g = merge(flight(a, b).map(s => place(box(2.6, s.at[1] - y0 + 0.4, s.d + 0.03), [s.at[0], y0 - 0.4, s.at[2]]))); steps.push(g); rocks.push(g); const m = K.mesh(g, worked); add(m); solids.push(m);
    walk.floor({ rect: [x - 0.95, 18.2, x + 0.95, 27.7] }, (X, z) => y0 + (y1 - y0) * smoothless((z - 18.9) / 8.1), { name: 'flight' }); ramps.push({ x, y0, y1 });
    for (const s of [-1, 1]) { const c = mason.parapet([[x + s * 1.38, 19.3], [x + s * 1.38, 26.9]], { y: (X, z) => y0 + (y1 - y0) * smoothless((z - 18.9) / 8.1), h: 0.62, t: 0.17 }); rocks.push(c.mesh.geometry); }
  }

  // ---------------------------------------------------------------- the climb
  const climb = new THREE.Group(); add(climb);
  { const prock = layered('travertine', 0x4d4854, { side: 'double', bump: 1.0, tag: 'climb' }), pstep = patched(M, 'travertine', { color: 0x7d7a84, roughness: 0.75, bump: 0.9 }, 'climbstep', '{ vec4 k1 = triA( vWPos * 0.5, w, 1.0 ); diffuseColor.rgb *= mix( 0.55, 1.15, k1.r ); }'), dressed = M.get('travertine', { color: 0x8b8791, roughness: 0.6, bump: 0.6 });
    const skin = pass.skin({ cell: q === 2 ? 0.2 : q === 1 ? 0.22 : 0.25, keep: (x, y, z) => !(x > -24 && y > 9 && x > -17.3 && inHall(x, y, z, -0.6)) && (x < X1 && y < Y1 + (x > -24.6 ? 0.10 : 0.35) || x < (z < 1 ? -24.7 : -17.1) || !inHall(x, y, z, 0.90)) && !(x > X1 - 0.1 && y < 9.4) && !(y > 18.6 && x > -33) && (z > -9.6 || x > -36) }); carve(skin, (x, y, z) => (x < X1 && y < Y1 + 0.35 ? 1 : Math.min(Math.max(inHall.depth(x, y, z) + 0.08, z < 1 ? -25.0 - x : -17.4 - x), x > -17.3 && y > 9 ? inHall.depth(x, y, z) - 0.6 : 9, offArch(x, y, z)))); rocks.push(skin);
    for (const g of chunks(skin, x => (x > -26.5 ? 0 : x > -33 ? 1 : x > -37.5 ? 2 : 3))) { const m = K.mesh(g, prock); climb.add(m); solids.push(m); }
    const g = []; for (const p of PIECES) if (!p.flat) for (const s of flight(p.a, p.b)) g.push(place(box(s.d + 0.04, s.r + 0.22, 2 * p.w + 1.9, { occBottom: 0.7 }), [s.at[0], s.at[1] - s.r - 0.22, s.at[2]], s.ry)); for (const p of PIECES) if (!p.flat) for (const [x, y, z, ry] of sills(p.a, p.b)) g.push(place(box(0.8, 0.3, 2 * p.w + 1.9), [x, y - 0.3, z], ry)); for (const c of chunks(merge(g), (x, y) => (y < Y2 ? 0 : y < Y3 ? 1 : 2))) climb.add(K.mesh(c, pstep, { cast: false }));
    // the pool of stars: a round basin with a worn rim, one stone to sit on, water that remembers the sky over the shaft
    const [px, pz, pr] = POOL, rim = [], r = mulberry32(8); for (let i = 0; i < 23; i++) { const a = i / 23 * TAU; rim.push(place(box(0.34, 0.22 + 0.03 * r(), 0.47), [px + Math.cos(a) * (pr + 0.10), Y1 - 0.06, pz + Math.sin(a) * (pr + 0.10)], [0, -a + (r() - 0.5) * 0.08, 0])); } const bench = [place(box(1.5, 0.12, 0.46), [-27.2, Y1 + 0.36, -8.7], -0.75), place(box(0.24, 0.36, 0.40), [-27.65, Y1, -9.12], -0.75), place(box(0.24, 0.36, 0.40), [-26.75, Y1, -8.28], -0.75)];
    const rg = merge(rim), bg = merge(bench); rocks.push(rg, bg); climb.add(K.mesh(rg, dressed, { cast: false }), K.mesh(bg, dressed, { cast: false }));
    // the window over the hall: a dressed sill between the jambs of the rock
    const sill = merge([place(box(0.46, 0.95, 5.4), [-16.95, Y2 - 0.42, 9.7]), place(box(0.62, 0.11, 5.4), [-16.95, Y2 + 0.51, 9.7])]); rocks.push(sill); const sm = K.mesh(sill, dressed, { cast: false }); climb.add(sm);
    { const g = ARCHES.map(archway); rocks.push(...g); const m = K.mesh(merge(g), dressed); climb.add(m); solids.push(m); }
    const skyDisc = new THREE.Mesh(new THREE.CircleGeometry(3, 24).rotateX(Math.PI / 2), nightSky(M)); skyDisc.position.set(-29.25, 18.4, -8.2); climb.add(skyDisc);
    // the light at the top, and what it sends down the last flight
    const glare = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShaderMaterial({ fog: false, uniforms: { uNoiseA: { value: M.noise.A }, uTime: M.uniforms.uTime }, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'uniform sampler2D uNoiseA; uniform float uTime; varying vec2 vU; void main(){ float r = length( vU ), n = texture2D( uNoiseA, vU * 0.14 + vec2( uTime * 0.004, 0.0 ) ).r; vec3 c = mix( vec3( 3.4, 2.9, 2.3 ), vec3( 1.9, 1.15, 0.62 ), smoothstep( 0.0, 0.62, r + ( n - 0.5 ) * 0.25 ) ); gl_FragColor = vec4( c, 1.0 );\n#include <tonemapping_fragment>\n}' })); glare.position.set(-41.4, Y4 + 2.2, -8.3); glare.userData.soft = true; climb.add(glare);
    const down = pour({ engine, S: M }, { radius: 1.75, top: 1.75, height: 18.5, color: 0xffdcae, strength: 0.85, comb: 0.8, rays: 12, soft: 1.6, head: 1.5, headLength: 5 }), dir = V(0, 0.5, -0.866).normalize(); down.position.set(-41.4, Y4 + 2.1, -8.2).addScaledVector(dir, -18.5); down.quaternion.setFromUnitVectors(V(0, 1, 0), dir); climb.add(down);
    const star = pour({ engine, S: M }, { radius: 0.95, height: 13, color: 0x9ab8ff, strength: 0.055, comb: 0.5, soft: 2, head: 0.6 }); star.position.set(px, Y1 + 0.05, pz); star.rotation.set(-0.045, 0, -0.035); climb.add(star);
    lampLight(climb, { key: 'climb', glsl: `
      lamp( vec3( -29.5, 10.6, -7.9 ), vec3( 0.30, 0.50, 1.0 ) * 15.0, 15.0 ); lamp( vec3( ${px.toFixed(1)}, 5.9, ${pz.toFixed(1)} ), vec3( 0.35, 0.55, 1.0 ) * 1.6, 6.0 );
      lamp( vec3( -29.6, 11.6, 3.6 ), vec3( 0.42, 0.56, 1.0 ) * 9.0, 11.0 ); lamp( vec3( -35.0, 16.0, 9.2 ), vec3( 0.75, 0.62, 0.62 ) * 5.0, 9.0 ); lamp( vec3( -24.0, 7.4, -6.0 ), vec3( 0.30, 0.46, 1.0 ) * 5.0, 9.0 ); lamp( vec3( -18.6, 13.0, 9.6 ), vec3( 1.0, 0.44, 0.16 ) * 11.0, 13.0 ); lamp( vec3( -28.4, 13.2, 7.0 ), vec3( 0.95, 0.46, 0.25 ) * 1.5, 8.0 );
      lamp( vec3( -40.6, 18.2, 8.0 ), vec3( 1.0, 0.80, 0.58 ) * 9.0, 13.0 ); lamp( vec3( -41.4, 23.4, -6.4 ), vec3( 1.0, 0.80, 0.58 ) * 150.0, 24.0 );` });
    climb.userData.water = starWater(M, POOL, Y1 + 0.05); climb.add(climb.userData.water.mesh); }

  // ---------------------------------------------------------------- the way one was brought in: a low gate behind the fire
  const gy = groundAt(0, 38.6); mason.gateway([0, gy, 40.4], [0, -1], { w: 2.0, h: 3.0 }); { const v = createVeil(M, { w: 2.0, h: 3.0 }); v.position.set(0, gy, 40.4); add(v); } rocks.push(merge([place(box(0.42, 3, 0.7), [-1.21, gy, 40.4]), place(box(0.42, 3, 0.7), [1.21, gy, 40.4])]));

  // ---------------------------------------------------------------- the floors, worked out from the stone
  const noseY = x => -1.40 + 0.36 * ((-10.925 - x) / 0.55);
  const stepY = (x, z) => { const y = Math.min(Y1, noseY(x)); return x > -12.6 ? Math.max(y, groundAt(x, z) ?? -9) : y; };
  const hallFloor = groundOf({ rect: [-23.5, -14.2, 23.5, 43.5], foot: groundAt, geos: [...rocks, ...steps], seeds: [[6.6, 2.35], [0, 33]], bar: (x, z, y) => (x < -11.0 && Math.abs(z + 5.8) < 1.7) || (Math.abs(z - LINE - 0.1) < 1.0 && Math.abs(x - 0.2) < 6.9) || (x < -13 && y > 1.6 && z < 9) || (z < 24 && y > 2.4) || (z > 24 && y > 6.3) || hyp(x, (z - 27) * 0.8) > 14.6 && z > 27 });
  walk.floor(hallFloor, groundAt, { name: 'hall' });
  walk.floor(groundOf({ rect: [X1 - 0.9, -7.4, -10.6, -4.4], foot: stepY, geos: rocks, seeds: [[-14, -5.8]], cell: 0.1, body: 0.42, steep: 1.2, bar: (x, z) => Math.abs(z + 5.7 + (x + 11.4) * -0.0545) > 0.78 }), stepY, { name: 'first steps' });
  walk.floor(groundOf({ rect: [-44.5, -9.1, -16.4, 13], foot: (x, z) => (x < X1 + 0.3 || z > 5 ? pass.floorAt(x, z) : undefined), geos: rocks, seeds: [[-25, -6.2], [-29, 7], [-41.4, 0]], bar: (x, z) => hyp(x - POOL[0], z - POOL[1]) < POOL[2] + 0.42 }), (x, z) => pass.floorAt(x, z), { name: 'climb' });

  // ---------------------------------------------------------------- the shadows of what moves, and the dust that carries the light
  lampLight(carriers.group, { key: 'fire', glsl: `lamp( vec3( ${FIRE.x.toFixed(1)}, ${(FIRE.y + 0.2).toFixed(1)}, ${FIRE.z.toFixed(1)} ), vec3( 1.0, 0.36, 0.10 ) * 2300.0 * mix( 0.12, 1.0, smoothstep( 0.35, 0.95, P.y + 0.05 * P.x ) ), 60.0 );` });
  // WHAT THE LIT WALL AND THE FIRE GIVE BACK: weak lamps where one walks and the two great lights do not reach: both flights, the way home, the corners.  None reaches the picture from the bench.
  const n3 = v => v.map(x => x.toFixed(3)).join(', '), lamps = LT.fill.map(([at, c, k, r]) => { const o = new THREE.Color(c); return [at, [o.r * k, o.g * k, o.b * k], r]; }), fill = soft([['P.z > 12.0', lamps.filter(l => l[0][2] > 12)], ['P.z < 21.0', lamps.filter(l => l[0][2] < 12)]]);
  const dry = 'reflectedLight.directSpecular *= mix( 1.0, 0.12, smoothstep( 1.9, 2.1, P.y ) * step( abs( P.z - 12.0 ), 0.7 ) );', front = `lamp( vec3( ${n3(LT.front[0])} ), vec3( ${n3(LT.front[1])} ), 40.0 );`;               // dry: no hot glint on the coping of the low wall
  // without shadow maps (low tier) the low wall and the watchers are drawn into the fire's own picture, which darkens them on the side the fire does see: given back here
  const fc = new THREE.Color(LT.fire[0]), given = shadows ? '' : `if ( ( P.z > 11.6 && P.z < 22.0 && P.y < 2.2 + ( P.z - 12.0 ) * 0.2214 ) || ( P.z > -1.2 && P.z < 1.3 && P.y > 0.12 ) ) { lamp( vec3( 0.0, 5.3, 26.0 ), vec3( ${n3([fc.r, fc.g, fc.b])} ) * ${LT.given.toFixed(1)} * pow( max( dot( vec3( 0.0, 5.3, 26.0 ) - P, vec3( 0.0, 5.3, 26.0 ) - P ), 0.0 ), 0.375 ), 80.0 ); }`;
  { const of = test => ({ traverse: f => { const L = []; scene.traverse(o => { if (o.isMesh && test(o)) L.push(o); }); L.forEach(f); } }), coping = M.get('gold');
    lampLight(of(o => o.material === ground || o.material === worked), { key: 'hall', glsl: fill + dry + given }); lampLight(of(o => o.material === rock || o.material === worn), { key: 'rock', glsl: fill });
    lampLight(of(o => o.material === cloth), { key: 'cloth', glsl: front + given }); if (!shadows) lampLight(of(o => o.userData.bench), { key: 'given', glsl: given }); lampLight(of(o => o.material === coping), { key: 'coping', glsl: dry }); }
  const shade = createShade(engine, { carriers, still: q ? [] : [watchers, merge([place(box(29, 2.02, 0.66), [0, 0, 12]), place(box(29.2, 0.18, 0.86), [0, 2.02, 12])])], lamps: [{ light: fire, size: q === 1 ? 1024 : 2048, samples: q ? 4 : 0 }, { light: wide, size: q === 2 ? 2048 : 1024 }] });
  let dust = null; if (q) { dust = createDust(engine, { noise: M.noise.A, solids, box: [[-27, -4, -17], [22, 20, 24]], steps: q === 2 ? 32 : 22, density: 0.02, lights: [{ at: FIRE.clone(), to: V(0, 3.0, WALL), angle: FA, color: LT.dustFire[0], k: LT.dustFire[1], size: 2048, near: 2.2, far: 60, soft: 0.2, mask: shade.maps[0] }, { at: LAMP, to: COLD, angle: 0.020, color: LT.dustCold[0], k: LT.dustCold[1], size: 1024, near: 12, far: 60, soft: 0.35, flat: true }] }); add(dust.mesh); }
  const dazzle = createDazzle(); add(dazzle.mesh);
  const sounds = createSounds(kit.ctx, [{ at: [0, 5.3, 26], kind: 'fire', reach: 9, level: 1.1 }, { at: [POOL[0], Y1, POOL[1]], kind: 'drop', reach: 7, level: 0.5 }, { at: [-41.4, Y4 + 2, -9], kind: 'wind', reach: 8, level: 0.5 }]);

  const at = (x, z, near) => (walk.ground(x, z, near) ?? near ?? 0) + 1.65, seatEye = { pos: [3.5, 0, 0.0], look: [-1.6, 3.9, -14], fov: 62 };
  const stops = [
    { id: 'seat', title: 'The Empty Place', sub: 'a seat among the watchers', seat: true, eye: 1.24, note: 'One place on the bench is kept for you. The watchers have never turned round; you may.', at: [3.5, 0.5, 0.1], size: [1.1, 0.9, 0.9], focus: seatEye },
    { id: 'wall', title: 'The Wall of Shadows', note: 'Every shadow here is truly cast, yours too. One day each will be a belief nobody has tested yet, with who said it; that is not connected yet, and these are plain shapes.', at: [0, 2.6, -14], size: [18, 7, 1], focus: { pos: [2.6, at(2.6, -3.6), -3.6], look: [-0.6, 3.3, -14], fov: 66 } },
    { id: 'carriers', title: 'The Carriers', note: 'They walk behind the low wall and hold up cut boards: a bird, a horse, a jar, a ship, a lyre. The watchers see only what falls on the wall.', at: [0, 2.8, 13.5], size: [11, 5, 1.6], focus: { pos: [5.2, at(5.2, 19.4), 19.4], look: [-0.6, 3.0, 13.4], fov: 60 } },
    { id: 'fire', title: 'The Great Fire', note: 'The only light the hall knows. From behind it one sees all four at once: fire, boards, watchers, shadows.', at: [0, 5.4, 26], size: [3.4, 3, 3.4], focus: { pos: [-4.4, at(-4.4, 32.4, 5.3), 32.4], look: [1.6, 3.9, 4], fov: 58 } },
    { id: 'ray', title: 'The Cold Ray', note: 'A thin light that is not the fire’s. It falls on the first steps of the way up.', at: [-13.6, 1.4, -5.8], size: [2.4, 4, 2.6], focus: { pos: [-7.4, at(-7.4, -3.6), -3.6], look: [-13.8, 2.2, -5.9], fov: 58 } },
    { id: 'stars', title: 'The Pool of Stars', note: 'First one sees the stars in water, and only then in the sky.', at: [POOL[0], Y1 + 0.2, POOL[1]], size: [2.8, 0.8, 2.8], focus: { pos: [-27.7, Y1 + 1.65, -5.6], look: [-29.9, Y1 - 0.3, -8.0], fov: 60 } },
    { id: 'window', title: 'The Window in the Rock', note: 'From here one sees how it is done.', at: [-16.95, Y2 + 0.8, 9.7], size: [0.8, 1, 3.6], focus: { pos: [-17.85, Y2 + 1.65, 10.7], look: [-2, 3.4, -3.5], fov: 74 } },
    { id: 'light', label: false, title: 'The Last Steps', note: 'For a while the light hurts. Give the eyes time.', at: [-41.4, Y4 + 1.6, -4.5], size: [2.6, 3, 2], focus: { pos: [-41.4, Y3 + 1.65, 7.4], look: [-41.4, Y4 + 1.4, -6], fov: 58 } },
  ];
  const views = { 'b-cave-1': { pos: [6.6, 1.36, 2.35], look: [-3.5, 4.15, -12], fov: 61 }, 'a-cave-1': { pos: [-6.6, 10.2, 34.2], look: [1.9, 2.45, -4], fov: 37.8 } };
  const look = { toneMapping: 'agx', exposure: 1.0, bloom: LT.bloom, grade }, { nav, shot } = kit.ctx; let still = !!shot, sat = 0, since = 0, begun = null;

  let used = 0, seenAt = -9; const ahead = V(); carriers.update(0, still); scene.updateMatrixWorld(true); const order = frontFirst(scene);
  return {
    scene, walk, look, lens: { near: 0.1, far: 400 }, views, stops, occluders: ROCK, spawn: { at: [6.6, 2.35], look: [-3.5, 4.15, -12] },
    arrivals: { mouth: { at: [-41.4, -3.6, Y4], look: [-41.4, Y3 + 3.4, 8] } },
    arrival: { from: { pos: [7.6, 1.5, 4.6], look: [-3.5, 4.15, -12], fov: 50 }, secs: 4.5 },
    doors: [{ to: { half: 'mouth' }, at: [TOP[0], TOP[1], TOP[2]], out: [0, 1], r: 1.2, stand: 3.0, title: 'Out, into the light' }, { to: HOME, at: [0, gy, 40.4], out: [0, -1], r: 1.0, stand: 3.0 }],
    ways: { fire: [[14.6, 6], [14.8, 14], [11.4, 18.4], [11.4, 28.2], [4.5, 33], [-5, 32], [-11.4, 28.2], [-11.4, 18.4], [-3, 19]], wall: [[3, -9.5], [-6, -8]], up: [[-10.4, -5.7], [-18, -6.1, 2.8], [-25, -6.2, Y1], [-29.2, -4, Y1], [-29.1, 7, Y2], [-18.4, 9.6, Y2], [-31, 9.2, Y2], [-40.8, 8.8, Y3], [-41.4, -4, Y4]] },
    afterPlace() { shade.render({ position: V(6.6, 1.65, 2.35) }, false); dust?.prepare(); engine.renderer.shadowMap.autoUpdate = false; engine.renderer.shadowMap.needsUpdate = shadows; },
    update(t, dt, cam) {
      const p = cam.position; begun ??= t; order(p); M.update(t); carriers.update(t - begun, still); climb.userData.water.update(t);
      const n = 0.5 * Math.sin(t * 7.3) + 0.3 * Math.sin(t * 11.9 + 1) + 0.35 * Math.sin(t * 3.1 + 2), k = still ? 1 : 1 + LT.flicker * n; fire.intensity = LT.fire[1] * k; wide.intensity = LT.wide[1] * k; hearth.intensity = LT.hearth[1] * (1 + (k - 1) * 2.2);
      const below = p.x > -21.5; if (below || p.y > Y2 - 0.5) shade.render(cam, p.x > -16.2 && p.z < 24 && !(still && hyp(p.x - 6.6, p.z - 2.35) < 0.5));
      if (dust) { dust.mesh.visible = below; if (below) { dust.uniforms.uC0.value.set(LT.dustFire[0]).multiplyScalar(LT.dustFire[1] * k); dust.render(cam, t); } }
      // the light at the top blinds only the one who looks into it, and the eye grows used to it; whoever comes back in looks down the stair and sees it
      { if (t - seenAt > 0.6) used = 0; seenAt = t; cam.getWorldDirection(ahead); const k = p.x < -38 && p.y > Y4 - 2 ? 0.92 * smooth(1.5, -5.6, p.z) ** 1.4 * smooth(-0.15, 0.75, -ahead.z) : 0; used += (k - used) * (1 - Math.exp(-dt / 2.0)); dazzle.set(shot ? 0 : Math.max(0, k - 0.80 * used)); }
      sounds.update(t, cam);
      // whoever comes in by the front and touches nothing is led to the empty place among the watchers
      if (!sat && !shot && nav) { const s = nav.state; if (nav.mode === 'pilgrim' && !nav.focused && !s.moving && !kit.ctx.summon?.list?.().length && hyp(s.x - 6.6, s.z - 2.35) < 0.05 && Math.abs(s.yaw - 0.61) < 0.06) { since += dt; if (since > 2.2) { sat = 1; nav.focus({ ...seatEye, pos: [3.5, 1.24, 0], hold: true }, null, 4.2); } } else if (nav.mode === 'pilgrim') sat = 1; }
    },
    dispose() { sounds.close(); },
  };
}
/** the same figure, the other way round */
function mirrored(g) { for (const k of ['position', 'normal']) { const a = g.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); } const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const a = I[i]; I[i] = I[i + 1]; I[i + 1] = a; } return g; }
const smoothless = x => Math.min(1, Math.max(0, x));

/** The night over the shaft: a disc of deep blue with stars in it. */
const NIGHT = 'float h1( vec2 p ){ return fract( sin( dot( p, vec2( 12.99, 78.23 ) ) ) * 43758.5 ); } vec3 night( vec2 p, float tw ){ vec3 c = vec3( 0.020, 0.050, 0.17 ) * ( 0.7 + 0.5 * h1( floor( p * 2.0 ) ) * 0.2 ); for ( float k = 0.0; k < 2.0; k++ ) { vec2 q = p * ( 5.0 + 6.0 * k ) + k * 7.3, i = floor( q ), f = fract( q ) - 0.5 - 0.3 * ( vec2( h1( i + 5.0 ), h1( i + 9.0 ) ) - 0.5 ); float r = h1( i ); c += vec3( 0.80, 0.90, 1.0 ) * step( 0.87, r ) * exp( - dot( f, f ) * ( 80.0 - 30.0 * k ) ) * ( 0.8 + 3.2 * h1( i + 3.0 ) ) * ( 0.75 + 0.25 * sin( tw * ( 1.0 + 2.0 * r ) + r * 40.0 ) ); } return c; }';
function nightSky(M) { return new THREE.ShaderMaterial({ fog: false, side: THREE.DoubleSide, uniforms: { uTime: M.uniforms.uTime }, vertexShader: 'varying vec3 vP; void main(){ vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }', fragmentShader: `varying vec3 vP; uniform float uTime; ${NIGHT} void main(){ gl_FragColor = vec4( night( vP.xz, uTime ), 1.0 );\n#include <tonemapping_fragment>\n}` }); }
/** Still water at the foot of the shaft.  It reflects by arithmetic: where the mirrored look goes up the shaft it meets the stars, elsewhere dark rock; now and then a drop falls. */
function starWater(M, [x, z, r], y) {
  const u = { uTime: M.uniforms.uTime, uNoiseN: { value: M.noise.N }, uDrop: { value: new THREE.Vector4(x + 0.2, z - 0.1, -9, 0) } }, mesh = new THREE.Mesh(new THREE.CircleGeometry(r + 0.05, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ fog: false, uniforms: u, vertexShader: 'varying vec3 vP; void main(){ vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }',
    fragmentShader: `varying vec3 vP; uniform float uTime; uniform sampler2D uNoiseN; uniform vec4 uDrop; ${NIGHT} void main(){
      vec2 g = ( texture2D( uNoiseN, vP.xz * 0.35 + uTime * 0.006 ).ba * 2.0 - 1.0 ) * 0.010, d = vP.xz - uDrop.xy; float l = length( d ), a = uTime - uDrop.z, w = l * 22.0 - a * 16.0; g += d / max( l, 0.02 ) * sin( w ) * exp( - a * 1.1 ) * exp( - pow( abs( l - a * 0.72 ), 2.0 ) * 9.0 ) * 0.09;
      vec3 n = normalize( vec3( g.x, 1.0, g.y ) ), v = normalize( vP - cameraPosition ), e = reflect( v, n ); float t = ( 18.4 - vP.y ) / max( e.y, 0.05 ) * 0.2, F = 0.10 + 0.90 * pow( 1.0 - clamp( - dot( v, n ), 0.0, 1.0 ), 4.0 ); vec2 q = vP.xz + e.xz * t, c = vec2( -29.25, -8.2 );
      vec3 rock = vec3( 0.010, 0.017, 0.046 ) * ( 0.6 + 0.8 * smoothstep( 9.0, 2.0, length( q - c ) ) ); float open = smoothstep( 7.0, 5.4, length( q - c ) ); vec3 col = mix( rock, night( ( q - c ) * 0.42 + c, uTime ) * vec3( 3.6, 3.4, 3.2 ), open ) * ( 0.35 + F ) + vec3( 0.002, 0.006, 0.016 ) + vec3( 0.25, 0.4, 0.8 ) * 0.05 * exp( - length( vP.xz - c ) * 0.8 );
      gl_FragColor = vec4( col, 1.0 );\n#include <tonemapping_fragment>\n}` })); mesh.position.set(x, y, z); mesh.userData.soft = true;
  return { mesh, update(t) { const d = u.uDrop.value; if (t - d.z > 5.2 || t < d.z) { const k = Math.floor(t * 7.3); d.set(x + 0.7 * Math.sin(k * 1.7), z + 0.7 * Math.cos(k * 2.9), t, 0); } } };
}

/** The pieces of rock have their middle written into their points, so three.js cannot tell which is nearer.  This does, each frame: the near ones are drawn first and what they hide is not worked out. */
export function frontFirst(scene) {
  const L = [], c = V(); scene.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.renderOrder !== 0 || o.material.transparent || !o.geometry.attributes.position || !o.frustumCulled) return; o.geometry.computeBoundingBox(); L.push([o, o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)]); });
  return p => { for (const [o, b] of L) o.renderOrder = b.distanceToPoint(p) + 0.01 * b.getCenter(c).distanceTo(p); };
}
