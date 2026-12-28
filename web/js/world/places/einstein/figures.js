// People in cloaks, for scale and company: no likeness, the face lies in the shade of the hood.  Cut like real clothes, not modelled as one lump:
// a mantle that hangs from the shoulders and opens in front, a hood with a turned hem, sleeves with cuffs, a gown over lap and knees, two hands.
//   wool(L, color), flesh(L)   what they are made of: cloth with a weave and dark folds, and skin that sinks into the shade of the hood
//   figure({ pose: 'sit' | 'lean' | 'stand', seed, fine: 0..1 })  ->  { cloth, gown, skin } three geometries, facing +z, feet at y = 0 (sit: seat at 0.46)
import { THREE } from '../../../core/engine.js';
import { mulberry32, prep, merge } from '../../../core/geo.js';
import { dressed } from '../tesla-parts.js';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, sat = x => Math.min(1, Math.max(0, x)), st = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Smooth reading of a table of rows [s, ...values]. */
const read = (T, s) => { let i = 0; while (i < T.length - 2 && s > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], p = T[Math.max(0, i - 1)], n = T[Math.min(T.length - 1, i + 2)], h = b[0] - a[0], t = sat((s - a[0]) / h), t2 = t * t, t3 = t2 * t; return a.slice(1).map((v, k) => { const m0 = p === a ? (b[k + 1] - v) / h : (b[k + 1] - p[k + 1]) / (b[0] - p[0]), m1 = n === b ? (b[k + 1] - v) / h : (n[k + 1] - v) / (n[0] - a[0]); return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * b[k + 1] + (t3 - t2) * h * m1; }); };
/** Rounded ridges with narrow valleys, -0.6..0.4: how thick cloth falls. */
const ridge = p => Math.pow(Math.abs(Math.cos(p / 2)), 0.75) - 0.6;

/** Woollen cloth: no stone's pores in it; a fine twill near the eye, folds that go dark, a soft bloom where it turns away. */
export const wool = (L, color, o = {}) => dressed(L.get('cloth', { color, roughness: 0.92, bump: 0, side: 'double', ...o }), 'einstein-wool', /* glsl */`{ vec3 V = normalize( cameraPosition - vWPos ); float o = clamp( vOcc.x, 0.0, 1.0 ), au = abs( wN.x ) > abs( wN.z ) ? vWPos.z : vWPos.x, q = ( vWPos.y + au * 0.8 ) * 260.0, k = 1.0 - smoothstep( 0.25, 0.9, fwidth( q ) ), t = texture( uNoiseA, vec2( au, vWPos.y * 0.35 ) * 0.9 ).r; vec3 c = diffuse;
    #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
      c *= vColor.rgb;
    #endif
    if ( ! gl_FrontFacing ) c *= 0.16;      // the inside of a hood lies in the dark
    s.cav = 0.0; diffuseColor.rgb = c * ( 0.90 + 0.20 * t ) * ( 1.0 + 0.10 * k * sin( q * 6.2831853 ) ) * mix( 1.08, 0.34, o * o * ( 3.0 - 2.0 * o ) ) * ( 1.0 + 0.7 * pow( max( 1.0 - abs( dot( wN, V ) ), 0.0 ), 3.0 ) ); s.f0 = 0.025; }`);
/** Skin: the hands take the light, the face lies deep in the hood and gives back only a little of it. */
export const flesh = L => dressed(L.get('cloth', { color: 0x94705c, roughness: 0.8, bump: 0 }), 'einstein-skin', /* glsl */`{ float o = clamp( vOcc.x, 0.0, 1.0 ); s.cav = 0.0; diffuseColor.rgb = diffuse * mix( 1.0, 0.34, smoothstep( 0.15, 1.0, o ) ); s.f0 = 0.025 * ( 1.0 - o ); }`);

/** A cloth of nu x nv points; f(u, v) -> [x, y, z, occlusion]; round: the first column is the last one too. */
function sheet(nu, nv, f, round = false) {
  const P = [], O = [], I = [], C = round ? nu : nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i < C; i++) { const p = f(i / nu, j / nv); P.push(p[0], p[1], p[2]); O.push(sat(p[3] || 0), 0); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * C + i, b = j * C + (i + 1) % C, c = a + C, d = b + C; I.push(a, c, b, b, c, d); }
  // the right side of the cloth looks outward, for shadows are set off along it: judged row by row from the middle of each row
  const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const n = g.attributes.normal.array; let out = 0;
  for (let j = 0; j <= nv; j++) { const m = [0, 0, 0]; for (let i = 0; i < C; i++) for (let c = 0; c < 3; c++) m[c] += P[(j * C + i) * 3 + c] / C; for (let i = 0; i < C; i++) { const q = (j * C + i) * 3; out += n[q] * (P[q] - m[0]) + n[q + 1] * (P[q + 1] - m[1]) + n[q + 2] * (P[q + 2] - m[2]); } }
  if (out < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.setIndex(I); g.computeVertexNormals(); }
  g.setAttribute('aOcc', new THREE.Float32BufferAttribute(O, 2)); return prep(g);
}
/** A round thing along a path; r(t, angle) its radius. */
function sleeve(path, nu, nv, r, occ = () => 0) {
  const c = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p))), up = new THREE.Vector3(0, 1, 0), rows = []; for (let j = 0; j <= nv; j++) { const p = c.getPoint(j / nv), t = c.getTangent(j / nv), a = new THREE.Vector3().crossVectors(up, t); if (a.lengthSq() < 0.02) a.set(1, 0, 0); a.normalize(); rows.push([p, a, new THREE.Vector3().crossVectors(t, a)]); }
  return sheet(nu, nv, (u, v) => { const [p, a, b] = rows[Math.round(v * nv)], w = u * TAU, R = r(v, w), x = Math.cos(w) * R, y = Math.sin(w) * R; return [p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y, occ(v, w)]; }, true);
}

export function figure({ pose = 'sit', seed = 1, fine = 1 } = {}) {
  const rnd = mulberry32(seed * 71 + 5), ph = rnd() * 6, sit = pose !== 'stand', fwd = pose === 'lean' ? 0.13 : sit ? 0.03 : 0.015, Y = sit ? 0 : 0.42, big = 0.97 + 0.06 * rnd(), nod = (sit ? 0.12 : 0.24) + 0.16 * rnd(), turn = (rnd() - 0.5) * 0.5, k = 0.42 + 0.58 * fine, N = v => Math.max(6, Math.round(v * k));
  const lean = y => fwd * st(0.55 + Y * 0.4, 1.10 + Y, y);
  // ---- the mantle, from the neck over the shoulders to its hem; [s, y, half width, half depth, middle, how far round it reaches from the back]
  const M = sit ? [[0, 1.175, 0.066, 0.066, 0.004, 2.95], [0.09, 1.125, 0.118, 0.088, 0, 2.86], [0.20, 1.072, 0.202, 0.108, -0.004, 2.66], [0.38, 0.965, 0.258, 0.140, 0.004, 2.46], [0.62, 0.80, 0.292, 0.160, 0.014, 2.18], [0.82, 0.66, 0.308, 0.166, 0.016, 2.02], [1, 0.53, 0.326, 0.172, 0.018, 1.94]]
    : [[0, 1.595, 0.066, 0.066, 0.004, 3.30], [0.06, 1.545, 0.118, 0.090, 0, 3.36], [0.12, 1.492, 0.203, 0.112, -0.004, 3.42], [0.24, 1.36, 0.236, 0.146, 0.010, 3.46], [0.38, 1.14, 0.246, 0.170, 0.022, 3.46], [0.62, 0.76, 0.252, 0.176, 0.012, 3.42], [0.84, 0.36, 0.278, 0.200, 0.008, 3.34], [1, 0.05, 0.312, 0.232, 0.006, 3.24]];
  const n = sit ? 17 : 21, from = Array.from({ length: n * 2 }, () => sit ? 0.10 + 0.45 * rnd() : 0.04 + 0.22 * rnd()), amp = Array.from({ length: n * 2 }, () => 0.55 + 0.75 * rnd()), A = sit ? 0.040 : 0.066, w1 = rnd() * 6, w2 = rnd() * 6, hem = 5;
  const NV = N(sit ? 44 : 64), mantle = sheet(N(170), NV + hem, (u, vv) => {
    const j = vv * (NV + hem), lip = Math.max(0, j - NV) / hem, s = Math.min(1, j / NV), [y, rx, rz, zc, F] = read(M, s), e = u * 2 - 1, a = e * F, front = st(0.80, 1, Math.abs(e)), lap = sit ? 0 : st(0.86, 0.94, Math.abs(e));
    const p = a * n / 2 + 0.55 * Math.sin(a * 2.3 + w1) + 0.45 * Math.sin(a * 1.1 + s * 2.6 + w2) + ph, i = Math.floor((p + Math.PI) / TAU) + n, g = st(from[(i + n * 4) % (n * 2)] * 0.8, sit ? 1.05 : 0.78, s), h = ridge(p) * amp[(i + n * 4) % (n * 2)] * A * g * (1 - 0.72 * lap);
    // over back and breast the cloth swings from shoulder to shoulder in shallow bows
    const X = Math.sin(a) * rx, q = (y - Y - 0.98) * 46 - X * X * 120 + 1.2 * Math.sin(X * 6 + ph), sw = st(0.16, 0.30, s) * st(sit ? 0.80 : 0.50, 0.34, s), bow = ridge(q) * 0.0085 * sw * (0.5 + 0.5 * Math.cos(a));
    const edge = sit ? front * st(0.1, 0.4, s) * 0.012 : (e > 0 ? 0.020 : -0.004) * lap * st(0.02, 0.2, s), R = h + bow + edge - lip * 0.016, up = lip * (1 - lip) * -0.012 + lip * 0.010;     // the hem is turned in: a real edge, not a sheet of paper
    const sag = (0.016 * Math.sin(a * 2 + w1) + 0.4 * h) * st(0.7, 1, s);
    return [Math.sin(a) * (rx + R), y + up - Math.max(sit ? -1 : -0.03, sag) * (sit ? 1 : 0.4), -Math.cos(a) * (rz + R) + zc + lean(y), 0.06 + 0.95 * sat(-h / A * 1.5) + 0.35 * sat(-bow * 70) + 0.55 * lip + (sit || e > 0 ? 0 : 0.6 * lap) + (sit ? 0 : 0.95 * st(0.10, 0.02, s))]; });
  // ---- the hood: a sack round the head, its rim turned in, falling into the mantle behind and under the chin
  const hy = 1.332 + Y - fwd * 0.10, hz = lean(1.3 + Y) + 0.022, hd = [new THREE.Vector3(), new THREE.Euler(nod, turn, 0.05 * Math.sin(ph), 'YXZ')], hv = (x, y, z, low = 1) => { const v = hd[0].set(x, y, z).applyEuler(hd[1]); return [mix(x, v.x, low), hy + mix(y, v.y, low), hz + mix(z, v.z, low)]; }, lipn = 3, HR = N(30);
  // deep, a little pointed behind, its rim standing well before the face; a rolled hem runs round it and a seam over the crown
  const hoodAt = (b, t, l) => {
    const al = 0.98 + t * (Math.PI - 0.98), sa = Math.sin(al), dn = sat(-Math.sin(b)), tp = sat(Math.sin(b)), w = 5 * b + 0.8 * Math.sin(b * 2 + ph), f = ridge(w + t * 3) * 0.017 * st(0.05, 0.45, t) * st(1.0, 0.6, t) * (0.25 + 1.0 * dn), bw = ridge(t * 17 - 2.6 * Math.cos(b * 2) + ph) * 0.0085 * st(0.10, 0.3, t) * sa * (1 - 0.6 * dn);
    let x = Math.cos(b) * sa * (0.112 + f + bw) * (1 - 0.16 * l), y = Math.sin(b) * sa * (0.146 + f + bw) * (1 - 0.13 * l), z = Math.cos(al) * (0.126 + bw) + 0.022 * Math.sin(b) * sa * (1 - t) - 0.012 * l * l + 0.010 * Math.sin(l * Math.PI);
    z += (0.040 + 0.022 * tp) * Math.pow(1 - t, 3); x *= 1 - 0.10 * Math.pow(1 - t, 3); { const c = Math.exp(-Math.pow((t - 0.66) / 0.20, 2)) * tp * tp; z -= 0.040 * c; y += 0.016 * c; }
    const fall = dn * sa; const low = Math.pow(fall, 1.4), back = st(0.15, 0.75, t); y -= (0.070 + 0.060 * back) * low; x *= 1 + (0.35 + 0.75 * back) * low; z -= 0.050 * low * back;
    const q = hv(x, y, z, 1 - 0.8 * low); q.push(0.05 + 0.75 * sat(-(f + bw) * 105) + 0.95 * l); return q; };
  const hood = sheet(N(60), HR + lipn, (u, vv) => { const j = vv * (HR + lipn) - lipn; return hoodAt(u * TAU, Math.max(0, j) / HR, Math.max(0, -j) / lipn); }, true);
  const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n).slice(0, 3)), hem2 = sleeve(line(28, t => hoodAt(t * TAU - Math.PI / 2, 0, 0)), N(8), N(64), () => 0.0072, () => 0.05), seam = sleeve(line(14, t => hoodAt(Math.PI / 2, 0.02 + 0.80 * t, 0)), N(7), N(30), () => 0.0040, () => 0.25);
  // ---- arms
  const cl = [mantle, hood, hem2, seam], gown = [], skin = []; const hand = (at, dir, s) => { const g = [], o = new THREE.Object3D(); o.position.set(...at); o.rotation.set(dir[0], dir[1], dir[2], 'YXZ'); o.updateMatrix(); const palm = new THREE.SphereGeometry(1, N(16), N(10)); palm.scale(0.038, 0.017, 0.048); g.push(prep(palm)); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.0175, L = [0.056, 0.066, 0.062, 0.048][i]; g.push(sleeve([[x * 0.9, 0.002, 0.030], [x * 1.05, 0.004, 0.030 + L * 0.55], [x * 1.08, -0.012, 0.030 + L], [x * 1.05, -0.020, 0.032 + L * 1.08]], N(9), N(9), t => 0.0090 * Math.sqrt(sat(1.02 - Math.pow(t, 6))) * (1 - 0.12 * t))); } g.push(sleeve([[-s * 0.026, 0, -0.012], [-s * 0.047, -0.002, 0.012], [-s * 0.050, -0.008, 0.040]], N(9), N(8), t => 0.0105 * Math.sqrt(sat(1.02 - Math.pow(t, 5))))); const m = merge(g); m.applyMatrix4(o.matrix); skin.push(m); };
  if (sit) for (const s of [-1, 1]) { const E = pose === 'lean' ? [s * 0.224, 0.835, 0.150] : [s * 0.226, 0.800, 0.070], H = pose === 'lean' ? [s * 0.088, 0.800, 0.395] : [s * 0.070, 0.690 + 0.012 * s, 0.290], z0 = lean(1.05), dx = H[0] - E[0], dz = H[2] - E[2], yaw = Math.atan2(dx, dz), W = [mix(E[0], H[0], 0.80), mix(E[1], H[1], 0.80) + 0.004, mix(E[2], H[2], 0.80)];
    const crease = (t, w) => t * 44 + 7 * Math.sin(t * 5 + ph + s) + 2.4 * Math.sin(w + ph) + w * s;
    cl.push(sleeve([[s * 0.135, 1.020, z0], [s * 0.190, 0.930, mix(z0, E[2], 0.5)], E, [mix(E[0], W[0], 0.55), mix(E[1], W[1], 0.5) + 0.008, mix(E[2], W[2], 0.55)], W], N(26), N(46), (t, w) => { const end = st(0.965, 1, t), c = ridge(crease(t, w)) * 0.0062 * (0.30 + 0.70 * Math.exp(-Math.pow((t - 0.55) / 0.13, 2))) * (0.55 + 0.45 * Math.cos(w - 2.6)) * st(1, 0.86, t); return 0.050 + 0.004 * st(0.2, 0.5, t) - 0.006 * st(0.6, 0.85, t) + 0.022 * st(0.80, 0.97, t) - 0.020 * end + c + 0.006 * st(0.8, 0.97, t) * Math.cos(w * 3 + ph) + 0.014 * Math.sin(w) * -1 * st(0.8, 1, t); }, (t, w) => 0.1 + 0.45 * sat(-ridge(crease(t, w)) * 1.4) + st(0.96, 1, t) * 0.8));
    hand([mix(W[0], H[0], 0.45), mix(W[1], H[1], 0.6) - 0.004, mix(W[2], H[2], 0.45)], [pose === 'lean' ? 0.05 : 0.35, yaw, s * 0.10], s); }
  // ---- the gown
  const T = sit ? [[0, 0.56, 0.172, 0.112], [0.35, 0.74, 0.160, 0.110], [0.75, 1.00, 0.176, 0.108], [0.92, 1.12, 0.10, 0.072], [1, 1.20, 0.055, 0.055]] : [[0, 0.02, 0.270, 0.180], [0.35, 0.60, 0.215, 0.145], [0.62, 1.05, 0.170, 0.120], [0.84, 1.42, 0.176, 0.104], [0.94, 1.54, 0.10, 0.070], [1, 1.62, 0.055, 0.055]];
  gown.push(sheet(N(64), N(26), (u, v) => { const [y, rx, rz] = read(T, v), a = u * TAU, c = ridge(a * 9 + 0.7 * Math.sin(a * 2 + ph)) * 0.014 * (sit ? st(0.9, 0.2, v) : st(0.85, 0, v)); return [Math.cos(a) * (rx + c), y, Math.sin(a) * (rz + c) + lean(y), 0.2 + 0.6 * sat(-c * 80) + 0.9 * st(0.88, 0.95, v)]; }, true));
  if (sit) { // over the lap, round the knees and down in pleats: [v, y, z, turn of the section, half width, height, how far round]
    const L = [[0, 0.530, -0.03, 0, 0.196, 0.110, 1.75], [0.24, 0.534, 0.20, 0, 0.204, 0.098, 1.78], [0.42, 0.528, 0.375, 0.10, 0.200, 0.088, 1.82], [0.52, 0.492, 0.428, 0.75, 0.196, 0.088, 1.95], [0.60, 0.425, 0.440, 1.36, 0.192, 0.082, 2.05], [0.78, 0.230, 0.446, 1.52, 0.206, 0.092, 2.15], [1, 0.012, 0.455, 1.55, 0.244, 0.125, 2.25]], aw = Array.from({ length: 24 }, () => 0.55 + 0.8 * rnd());
    cl.push(sheet(N(110), N(56), (u, v) => { const [y, z, tn, W, H, F] = read(L, v), a = (u * 2 - 1) * F, x = Math.sin(a), low = st(0.50, 1, v), lap = st(0.56, 0.40, v), p = a * 5.5 + 0.6 * Math.sin(a * 2 + ph) + 0.3 * Math.sin(v * 5 + w1), i = Math.floor((p + Math.PI) / TAU) + 12, c = ridge(p) * (0.007 + 0.034 * low) * aw[i % 24], X = x * W, gap = Math.exp(-Math.pow(X / 0.042, 2)), b = ridge(v * 62 - X * X * 260 + ph) * 0.010 * Math.exp(-Math.pow(X / 0.085, 2)) * st(0.10, 0.2, v) * st(0.55, 0.44, v), side = ridge(v * 40 + a * 5) * 0.007 * lap * st(0.09, 0.17, Math.abs(X));
      const o = Math.cos(a) * H * (1 + 0.10 * Math.cos(X / 0.1 * Math.PI * 0.9)) - 0.030 * gap * (lap + 0.5 * st(0.95, 0.6, v) * st(0.45, 0.6, v)) + (c * (0.3 + 0.7 * low) + b + side) * (Math.cos(a) > -0.2 ? 1 : 0.4);
      return [X + x * c, y + Math.cos(tn) * o, z + Math.sin(tn) * o, 0.08 + 0.7 * sat(-c * (low > 0.2 ? 42 : 90)) + 0.5 * sat(-(b + side) * 80) + 0.35 * gap * lap]; })); }
  // ---- a scarf wound round neck and chin: it closes the hood below, so that no face hangs in an empty hole
  gown.push(sheet(N(56), N(30), (u, v) => { const a = u * TAU, t = Math.min(1, v / 0.88), l = st(0.88, 1, v), c = ridge(t * 17 + 1.7 * Math.sin(a + ph) + 0.6 * Math.sin(a * 3)) * 0.0065, r = 0.046 + 0.045 * st(0.10, 0.80, t) + c - 0.034 * l, y = mix(-0.215, -0.047 + 0.012 * Math.sin(a * 2 + ph), t) - 0.014 * l; return hv(Math.cos(a) * r, y, Math.sin(a) * r * 1.04 + 0.003, 0.25 + 0.65 * t).concat(0.12 + 0.75 * sat(-c * 130) + 0.8 * l); }, true));
  // ---- the face, deep in the shade of the hood: the planes of brow, nose, cheek and chin, nobody's in particular
  skin.push(sheet(N(48), N(40), (u, v) => { const a = u * TAU, al = v * Math.PI, sa = Math.sin(al), x = Math.cos(a) * sa, y = Math.cos(al), z = Math.sin(a) * sa, F = st(0.25, 0.75, z), ax = Math.abs(x), g = (p, q, w, h) => Math.exp(-Math.pow((ax - p) / w, 2) - Math.pow((y - q) / h, 2));
    const nose = Math.exp(-Math.pow(x / (0.10 + 0.05 * st(0.1, -0.2, y)), 2)) * st(-0.36, -0.22, y) * st(0.30, -0.20, y) * F, eye = g(0.36, 0.13, 0.20, 0.10) * F, brow = Math.exp(-Math.pow((y - 0.30) / 0.10, 2)) * st(0.75, 0.4, ax) * F, cheek = g(0.48, -0.16, 0.18, 0.15) * F, mouth = g(0, -0.47, 0.26, 0.030) * F, lips = g(0, -0.47, 0.20, 0.09) * F, chin = g(0, -0.76, 0.24, 0.13) * F, jaw = 1 - 0.26 * st(-0.1, -1, y);
    return hv(-x * 0.072 * jaw, y * 0.104 - 0.012, z * 0.084 * (1 - 0.08 * st(-0.2, -0.9, y)) + 0.026 * nose - 0.016 * eye + 0.006 * brow + 0.006 * cheek - 0.006 * mouth + 0.005 * lips + 0.009 * chin - 0.014).concat(0.56 + 0.40 * eye + 0.3 * mouth + 0.45 * st(0.15, 0.6, y) + 0.4 * st(0.45, 0.9, ax) - 0.22 * nose - 0.14 * cheek - 0.10 * chin - 0.08 * lips); }, true));
  const out = l => { const g = merge(l); g.scale(big, big, big); return g; }; return { cloth: out(cl), gown: out(gown), skin: out(skin) };
}
