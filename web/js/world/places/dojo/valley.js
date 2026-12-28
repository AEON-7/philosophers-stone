// The valley round the Dojo: the snowy ground one walks on, its hills, some four thousand cedars, the peak in the first sun, the mist that drifts.
// The garden sees the peak in the north-east, over the shooting hall; the hall looks straight at it through its open north side.
import { THREE } from '../common.js';
import { V, smooth, lerp, M4, makeNoise, wornLand, landMesh, mountainMaterial, snowy, cedarGeometry, mulberry32, prep, merge, taperedTube, MeshBuilder, fixWinding, TAU } from '../dojo-lib.js';
import { HOUR } from './hour.js';
import { leafMaterial } from './leaves.js';

const N = makeNoise(21);
/** The height of the ground; `inside`: the hall's half, whose open valley lies due north. */
export function groundFor(inside) {
  const off = inside ? (x, z) => Math.abs(Math.atan2(x - 4.6, -8.6 - z)) : (x, z) => Math.abs(Math.atan2(x + 19, 38 - z) - 0.70);
  const yard = (x, z) => Math.max(smooth(34, 60, Math.abs(x - 10) - 8), smooth(38, 74, -z), smooth(70, 110, z));
  const at = (x, z) => { const k = yard(x, z); if (k <= 0) return -0.04; const r = Math.hypot(x, z + 10); return -0.04 + k * (1.6 * N.fbm(x * 0.03, 0, z * 0.03, 3) + 1.5 + smooth(60, 420, r) * (58 + 85 * N.fbm(x * 0.0042, 3, z * 0.0042, 4)) * lerp(0.22, 1, smooth(0.10, 0.55, off(x, z))) + smooth(300, 800, r) * 20); };
  return { at, yard, off };
}

let worn = null;                                       // the mountain's heights: numbers only, kept for the next visit
const peakLand = q => worn && worn.q >= q ? worn.land : (worn = { q, land: wornLand({ n: 400, size: 3200, drops: q ? 110000 : 40000, seed: 9, height(x, z, N) {
  const px = x - 330, pz = z + 40, w = 170 * N.fbm(x * 0.0014, 1, z * 0.0014, 3), r = Math.hypot(px + w, (pz + w * 0.6) * 1.05), cone = 930 * Math.exp(-r / 560) - 60, side = 380 * Math.pow(Math.max(0, 1 - Math.hypot(px + 760, pz + 160) / 900), 1.4), s3 = 430 * Math.pow(Math.max(0, 1 - Math.hypot(px - 760, pz + 40) / 800), 1.4);
  const rd = N.ridge(x * 0.0016 + 3, z * 0.0016, 6); return Math.max(cone, side, s3) * (0.86 + 0.16 * rd) + 130 * (rd - 0.3) * (1 - Math.exp(-r / 260)) + 60 * rd * smooth(1500, 700, Math.abs(z)) - 20; } }) }).land;

/** Rock is split, not poured: the peak's faces break along their own planes, more so towards its foot, and the snow lies in finer tongues.  The outline stays. */
function rock(m) {
  const put = (a, b) => { if (!m.fragmentShader.includes(a)) throw new Error('dojo: the mountain has changed'); m.fragmentShader = m.fragmentShader.replace(a, b); };
  put('float sn = smoothstep( 0.32, 0.52, n.y', `float foot = 1.0 - smoothstep( 60.0, 520.0, vP.y ); vec3 fn = normalize( cross( dFdx( vP ), dFdy( vP ) ) ); if ( dot( fn, vN ) < 0.0 ) fn = - fn;
        vec2 g3 = texture2D( uNoiseN, vec2( q.x + q.y * 0.35, vP.y * 0.7 ) * 0.021 ).ba * 2.0 - 1.0, g4 = texture2D( uNoiseN, vec2( q.y - q.x * 0.4, vP.y * 0.9 ) * 0.047 ).ba * 2.0 - 1.0;
        n = normalize( mix( n, fn, 0.30 + 0.35 * foot ) - vec3( g3.x + 0.6 * g4.x, ( g3.y + 0.6 * g4.y ) * 0.6, g3.y - 0.6 * g4.x ) * ( 0.16 + 0.22 * foot ) ); b.g = mix( b.g, texture2D( uNoiseA, vec2( q.x - q.y, vP.y * 1.3 ) * 0.031 ).g, 0.35 + 0.3 * foot );
        float sn = smoothstep( 0.32, 0.52, n.y`); return m;
}

/** A bank of mist that drifts sideways, very slowly. */
function mist(M, w, h, o, s, c) {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { uNoiseA: { value: M.noise.A }, uC: { value: new THREE.Color(c) }, uO: { value: new THREE.Vector3(o, s, w / h * 0.22) }, uT: M.uniforms.uTime },
    vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vD = - mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uNoiseA; uniform vec3 uC, uO; uniform float uT; varying vec2 vU; varying float vD; void main(){ vec2 q = vec2( vU.x * uO.z + uT * 0.0011, vU.y * 0.25 ) + uO.y; float n = texture2D( uNoiseA, q ).r * 0.62 + texture2D( uNoiseA, q * 3.1 + vec2( 0.2 - uT * 0.0016, 0.2 ) ).g * 0.38; float top = 0.30 + 0.75 * ( n - 0.25 ); float a = smoothstep( top + 0.24, top - 0.30, vU.y ) * smoothstep( 0.0, 0.16, vU.y ) * smoothstep( 0.0, 0.2, vU.x ) * smoothstep( 1.0, 0.8, vU.x ) * smoothstep( 4.0, 30.0, vD ); if ( a < 0.004 ) discard; gl_FragColor = vec4( uC, a * uO.x * ( 0.6 + 0.7 * n ) ); }' });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), mat); m.renderOrder = 4; m.userData.soft = true; m.name = 'mist'; return m;
}
/** A cedar for the far slopes: the same outline in a third of the triangles. */
function farCedar(seed) {
  const r = mulberry32(seed), mb = new MeshBuilder(), T = 5, S = 5;
  for (let t = 0; t < T; t++) { const y0 = 0.10 + 0.78 * t / T, y1 = Math.min(1, y0 + 0.30), R = 0.15 * Math.pow(1 - t / T, 0.75) + 0.014, tip = mb.v(0, t === T - 1 ? 1.04 : y1, 0, 0, 1, 0, 0.1, 0), c = []; for (let k = 0; k < S * 2; k++) { const a = k / S / 2 * TAU + t * 0.7, q = R * (k % 2 ? 0.5 : 0.85 + 0.45 * r()); c.push(mb.v(Math.cos(a) * q, y0 - (k % 2 ? 0 : 0.05), Math.sin(a) * q, Math.cos(a) * 0.8, 0.55, Math.sin(a) * 0.8, k % 2 ? 0.8 : 0.35, k % 2 ? 1 : 0)); } for (let k = 0; k < S * 2; k++) mb.tri(tip, c[(k + 1) % (S * 2)], c[k]); }
  return fixWinding(mb.build());
}

/** A cedar one stands close to: a trunk, and boughs that hang each by itself with torn edges and snow along their backs. */
function nearCedar(seed, tiers, per) {
  const r = mulberry32(seed), mb = new MeshBuilder(), n = V(), S = 4;
  for (let t = 0; t < tiers; t++) { const k = t / tiers, y0 = 0.125 + 0.82 * Math.pow(k, 0.94), R = 0.172 * Math.pow(1 - k, 0.85) + 0.010, c = Math.max(4, Math.round(per * (1 - 0.55 * k)));
    for (let b = 0; b < c; b++) { const a = (b + 0.7 * (r() - 0.5)) / c * TAU + t * 2.4, L = R * (0.72 + 0.50 * r()), ca = Math.cos(a), sa = Math.sin(a), y = y0 + (r() - 0.5) * 0.03, lift = 0.10 + 0.25 * k, drop = (0.52 + 0.22 * r()) * L * (0.62 + 0.38 * Math.min(1, k * 5)), W = L * (0.30 + 0.10 * r()), row = [];
      for (let i = 0; i <= S; i++) { const s = i / S, x = L * (0.04 + 0.96 * s), h = y + L * lift * s * 2 - (drop + L * lift) * s * s, w = i === S ? 0 : W * (0.45 + 1.25 * s) * (1 - s * s * 0.72) * (i % 2 ? 1.12 : 0.74), slope = lift * 2 - 2 * (drop / L + lift) * s, side = e => { const j = w * (0.75 + 0.5 * r()), out = i === S ? 0 : L * 0.07 * (r() - 0.2); n.set(-ca * slope * 0.7 - sa * e * 0.55, 0.62, -sa * slope * 0.7 + ca * e * 0.55).normalize(); return mb.v(ca * (x + out) - sa * e * j, h - j * 0.62, sa * (x + out) + ca * e * j, n.x, n.y, n.z, 0.30, 0.95); };
        n.set(-ca * slope, 1, -sa * slope).normalize(); row.push([side(-1), mb.v(ca * x, h, sa * x, n.x, n.y, n.z, 0.55 * (1 - s), 0.12 + 0.5 * s), side(1)]); }
      for (let i = 0; i < S; i++) { const [a0, b0, c0] = row[i], [a1, b1, c1] = row[i + 1]; mb.tri(a0, b0, b1); mb.tri(a0, b1, a1); mb.tri(b0, c0, c1); mb.tri(b0, c1, b1); } } }
  const top = fixWinding(mb.build()), trunk = taperedTube([V(0, -0.01, 0), V(0.002, 0.3, 0), V(0, 0.7, 0), V(0, 1.03, 0)], 0.0165, 0.0015, 7, { occ: 0.75 }); return merge([top, trunk]);
}

/** -> { north: Group, south: Group, ground(x, z) }.  q: 2 high, 1 medium, 0 low.  keepOut(x, z): where no cedar may stand. */
export function buildValley(engine, M, K, { inside = false, q = 2, keepOut = () => false } = {}) {
  const north = new THREE.Group(), south = new THREE.Group(), G = groundFor(inside); north.name = 'north'; south.name = 'south';
  // ---- the ground, a net that opens outwards, all the way round
  const land = (a0, a1, na) => { const pos = [], idx = [], nr = q ? 90 : 48; for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const r = 6 * Math.pow(170, i / nr) - 6, a = a0 + (j / na) * (a1 - a0), x = Math.cos(a) * r, z = Math.sin(a) * r + 20; pos.push(x, G.at(x, z), z); if (i && j) { const k = i * (na + 1) + j; idx.push(k, k - 1, k - na - 1, k - 1, k - na - 2, k - na - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return prep(g); };
  const snow = snowy(M, 'grass', { color: 0x20281e, scale: 0.5, side: 'double' }, 0.86, 0.5), A0 = -Math.PI * 1.04, A1 = Math.PI * 0.06 + 0.02;
  north.add(K.mesh(land(A0, A1, q ? 160 : 72), snow, { cast: false, name: 'ground-north' })); south.add(K.mesh(land(A1, A0 + TAU, q ? 100 : 44), snow, { cast: false, name: 'ground-south' }));
  // ---- the cedars, in sectors, near ones whole and far ones simple
  const cm = leafMaterial(M, { color: 0x1b2a20, scale: 0.5, snow: 0.42, lo: 0.45, sway: 0.05, up: 0x3a4a86, upK: 1.0 }), close = q ? leafMaterial(M, { color: 0x2c4634, scale: 0.9, snow: 0.64, lo: 0.36, sway: 0.03, up: 0x3f5092, upK: 1.75, under: 0.55 }) : null, near = [cedarGeometry(3, q ? 9 : 6, q ? 7 : 5), cedarGeometry(4, q ? 9 : 6, q ? 7 : 5)], far = [farCedar(3), farCedar(5)], bins = new Map();
  const all = [], put = (...t) => all.push(t), set = ([x, z, h, turn, k]) => { const d = Math.hypot(x, z - 12), a = Math.atan2(z - 12, x), key = (d < (q ? 150 : 90) ? 'n' : 'f') + Math.floor((a + Math.PI) / TAU * 8) + '-' + k % 2; let b = bins.get(key); if (!b) bins.set(key, b = []); b.push(M4([x, G.at(x, z) - 0.4, z], [0, turn, 0], [h * 0.92, h, h * 0.92])); };
  { const r = mulberry32(77); for (let k = 0; k < 5200; k++) { const a = -Math.PI * (0.02 + 0.96 * r()), d = 62 + 640 * Math.pow(r(), 1.25), x = Math.cos(a) * d, z = Math.sin(a) * d - 6; if (G.yard(x, z) < 0.6 || N.fbm(x * 0.012, 8, z * 0.012, 3) < -0.16 || keepOut(x, z)) continue; const open = smooth(0.08, 0.42, G.off(x, z)); if (r() > 0.30 + 0.7 * open) continue; const h = lerp(13, 24, r()) * lerp(0.6, 1, open), turn = r() * 6; if (!q && k % 3) continue; if (q === 1 && k % 3 === 2) continue; put(x, z, h, turn, k); } }
  { const r = mulberry32(78); for (let k = 0; k < (q ? 2600 : 700); k++) { const a = Math.PI * (-0.04 + 1.08 * r()), d = 62 + 480 * Math.pow(r(), 1.5), x = Math.cos(a) * d, z = Math.sin(a) * d + 6; const h = lerp(13, 25, r()), turn = r() * 6; if (N.fbm(x * 0.012, 8, z * 0.012, 3) < -0.2 || keepOut(x, z) || (Math.abs(x - 6) < 54 && z < 71)) continue; put(x, z, h, turn, k); } }
  // the couple of dozen that stand nearest to where one can walk are whole trees; the rest keep the outline of the picture
  if (q) { const eyes = inside ? [[-8, -42, 12], [2, -43, 12], [14, -43, 10]] : [[34, -62, 9], [12, -62, 9], [-20, -56, 4], [0, 74, 9], [-15, 66, 5], [15, 66, 5], [-50, 20, 4], [58, 30, 4]], g = [nearCedar(11, q > 1 ? 14 : 11, q > 1 ? 10 : 8), nearCedar(12, q > 1 ? 14 : 11, q > 1 ? 9 : 7)];
    eyes.forEach(([a, b, n], nth) => { all.sort((s, t) => Math.hypot(s[0] - a, s[1] - b) - Math.hypot(t[0] - a, t[1] - b)); const list = all.splice(0, q > 1 ? n : n >> 1); if (!list.length) return;      // each clump by itself: what lies behind one is not drawn
      const m = new THREE.InstancedMesh(g[nth % 2], close, list.length); list.forEach(([x, z, h, turn], i) => m.setMatrixAt(i, M4([x, G.at(x, z) - 0.15, z], [0, turn, 0], [h * 0.95, h, h * 0.95]))); m.computeBoundingSphere(); m.name = 'near-cedars'; m.userData.soft = true; (b < 12 ? north : south).add(m); }); }
  all.forEach(set);
  for (const [k, list] of bins) { const g = (k[0] === 'n' ? near : far)[+k.at(-1)], m = new THREE.InstancedMesh(g, cm, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); m.name = 'cedars-' + k; m.userData.soft = true; (+k[1] < 4 ? north : south).add(m); }
  // ---- the peak
  const PX = inside ? -330 : 860, PZ = inside ? -2150 : -1330, S = HOUR.sunOnPeak, sun = V(...HOUR.sun).normalize();
  const land3 = landMesh(peakLand(q), { sun, step: q ? 1 : 2, keep: (x, z) => z > -420 && Math.hypot(x + PX, z + PZ) > 760 }), stone = rock(mountainMaterial(M, { sun, sunColor: S.color, sunK: S.k, sky: S.sky, skyK: S.skyK, rock: 0x3a363e, snowLine: 40, mist: 0x2c3862, mistLow: 10, mistHigh: 150 }));
  // in five slices with bounds of their own: as one piece the peak is so wide that it would be drawn behind one's back as well
  { const p = land3.attributes.position, ix = land3.index.array, parts = Array.from({ length: 5 }, () => []), v = V(); for (let i = 0; i < ix.length; i += 3) parts[Math.min(4, Math.max(0, Math.floor((p.getX(ix[i]) + 1600) / 640)))].push(ix[i], ix[i + 1], ix[i + 2]);
    for (const list of parts) { if (!list.length) continue; const g = new THREE.BufferGeometry(), b = new THREE.Box3(); for (const [k, a] of Object.entries(land3.attributes)) g.setAttribute(k, a); g.setIndex(list); for (const i of list) b.expandByPoint(v.fromBufferAttribute(p, i)); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, stone); m.position.set(PX, -20, PZ); m.name = 'peak'; north.add(m); } }
  for (const [x, z, w, h, o, s, c] of [[60, -96, 260, 24, 0.7, 0.1, 0x55669c], [-90, -150, 420, 44, 0.8, 0.35, 0x4f6098], [150, -240, 620, 70, 0.8, 0.62, 0x5a689e], [0, -420, 1200, 120, 0.8, 0.83, 0x60699c], [250, -700, 1700, 170, 0.6, 0.27, 0x6a6c9c]].filter((_, i) => q || i % 2 === 0)) { const m = mist(M, w, h, o, s, c); m.position.set(x, 0, z); north.add(m); }
  for (const [x, z, w, h, o, s, c] of [[0, 150, 520, 40, 0.7, 0.4, 0x3f4c80], [-60, 300, 900, 90, 0.7, 0.7, 0x46548a]].slice(0, q ? 2 : 1)) { const m = mist(M, w, h, o, s, c); m.position.set(x, 0, z); m.rotation.y = Math.PI; south.add(m); }
  return { north, south, ground: G.at };
}
