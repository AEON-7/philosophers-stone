// Pieces of Tesla's laboratory: the tower and its crown, the ring of plasma behind glass, lightning in slow time, the vault of copper
// and glass, the wall of instruments.  Metres; nothing random without a seed; no writing anywhere: dials, traces and needles only.
import { THREE } from '../../core/engine.js';
import { MeshBuilder, Profile, lathe, merge, place, prep, box, cyl, fixWinding, mulberry32, TAU } from '../../core/geo.js';
export { MeshBuilder, Profile, lathe, merge, place, prep, box, cyl, fixWinding, mulberry32, TAU };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A bar of section w (sideways) x h (toward `out`) along points; out(i) says which way is outward. */
export function bar(mb, pts, w, h, out, closed = false) {
  const n = pts.length, S = [], U = []; for (let i = 0; i < n; i++) { const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = b.clone().sub(a).normalize(), o = out(i, pts[i]), s = t.clone().cross(o).normalize(); S.push(s); U.push(s.clone().cross(t).normalize()); }
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], m = closed ? n + 1 : n;
  for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4], base = mb.count; for (let j = 0; j < m; j++) { const i = j % n, N = S[i].clone().multiplyScalar((a[0] + b[0]) / 2).addScaledVector(U[i], (a[1] + b[1]) / 2).normalize(); for (const q of [a, b]) mb.vv(pts[i].clone().addScaledVector(S[i], q[0] * w / 2).addScaledVector(U[i], q[1] * h / 2), N, 0.05); } for (let j = 0; j < m - 1; j++) mb.quad(base + j * 2, base + j * 2 + 1, base + j * 2 + 3, base + j * 2 + 2); }
}
/** A round tube along points. */
export function tube(mb, pts, r, sides = 8, closed = false) {
  const n = pts.length, m = closed ? n + 1 : n; let u = V(0, 1, 0); const base = mb.count;
  for (let j = 0; j < m; j++) { const i = j % n, a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = b.clone().sub(a).normalize(); if (j === 0 && Math.abs(t.y) > 0.9) u = V(1, 0, 0); u = u.clone().addScaledVector(t, -u.dot(t)).normalize(); const s = t.clone().cross(u), R = typeof r === 'function' ? r(j / (m - 1)) : r; for (let k = 0; k <= sides; k++) { const q = k / sides * TAU, N = u.clone().multiplyScalar(Math.cos(q)).addScaledVector(s, Math.sin(q)); mb.vv(pts[i].clone().addScaledVector(N, R), N); } }
  for (let j = 0; j < m - 1; j++) for (let k = 0; k < sides; k++) { const a = base + j * (sides + 1) + k; mb.quad(a, a + 1, a + sides + 2, a + sides + 1); }
}
export const done = mb => fixWinding(mb.build());

// ------------------------------------------------------------------ the vault: a half cylinder along z; angle 0 at +x, half a turn at -x
export function vaultPoint(R, spring, th, z) { return V(R * Math.cos(th), spring + R * Math.sin(th), z); }
/** One great rib in the plane z = 0: two chords and a lattice between them. */
export function ribGeometry(R, spring, deep = 1.3) {
  const mb = new MeshBuilder(), N = 72, arc = r => Array.from({ length: N + 1 }, (_, i) => vaultPoint(r, spring, i / N * Math.PI, 0)), out = (i, p) => V(p.x, p.y - spring, 0).normalize();
  bar(mb, arc(R), 0.42, 0.20, out); bar(mb, arc(R - deep), 0.42, 0.16, out);
  const K = 30; for (let k = 0; k < K; k++) { const a = k / K * Math.PI, b = (k + 1) / K * Math.PI, m = (a + b) / 2; for (const [p, q] of [[vaultPoint(R - deep, spring, a, 0), vaultPoint(R, spring, m, 0)], [vaultPoint(R, spring, m, 0), vaultPoint(R - deep, spring, b, 0)]]) bar(mb, [p, q], 0.10, 0.10, () => V(0, 0, 1)); }
  return done(mb);
}
/** The net between the ribs: two families of helices that cross, cut open where the eye of the roof is. */
export function netGeometry({ R, spring, z0, z1, bay, turn = 3, eye }) {
  const mb = new MeshBuilder(), N = 96, step = bay / 2, runs = []; const free = p => eye && Math.hypot(p.x - eye.x, p.z - eye.z) < eye.r;
  for (const s of [-1, 1]) for (let z = z0 - turn * bay - step; z <= z1 + turn * bay + step; z += step) {
    let run = []; for (let i = 0; i <= N; i++) { const th = i / N * Math.PI, p = vaultPoint(R, spring, th, z + s * th / Math.PI * turn * bay); if (p.z < z0 || p.z > z1 || free(p)) { if (run.length > 1) runs.push(run); run = []; } else run.push(p); } if (run.length > 1) runs.push(run);
  }
  for (const r of runs) bar(mb, r, 0.13, 0.26, (i, p) => V(p.x, p.y - spring, 0).normalize());
  return done(mb);
}
export function purlinGeometry({ R, spring, z0, z1, n = 14, eye }) {
  const mb = new MeshBuilder(), g = [];
  for (let i = 1; i < n; i++) { const th = i / n * Math.PI, a = vaultPoint(R, spring, th, 0), dx = eye ? Math.abs(a.x - eye.x) : 1e9, h = dx < (eye?.r || 0) ? Math.sqrt(eye.r ** 2 - dx * dx) : 0, o = V(a.x, a.y - spring, 0).normalize(); const seg = (p, q) => bar(mb, [V(a.x, a.y, p), V(a.x, a.y, q)], 0.10, 0.16, () => o); if (h) { seg(z0, eye.z - h); seg(eye.z + h, z1); } else seg(z0, z1); }
  void g; return done(mb);
}
/** The lip of the eye: a ring seen as a circle from beneath, lying on the vault. */
export function eyeRing({ R, spring, eye, w = 0.7, h = 0.9, inset = 0 }) { const mb = new MeshBuilder(), P = []; for (let i = 0; i < 120; i++) { const a = i / 120 * TAU, x = Math.cos(a) * (eye.r + inset), z = eye.z + Math.sin(a) * (eye.r + inset); P.push(V(x, spring + Math.sqrt(R * R - x * x), z)); } bar(mb, P, w, h, (i, p) => V(p.x, p.y - spring, 0).normalize(), true); return done(mb); }
/** The great fan window at the end of the hall: rays and rings of copper. */
export function fanGeometry(R, spring, rays = 24, rings = [0.18, 0.40, 0.66, 0.92]) {
  const mb = new MeshBuilder(), out = V(0, 0, 1), arc = r => Array.from({ length: 65 }, (_, i) => vaultPoint(r, spring, i / 64 * Math.PI, 0));
  for (const r of rings) bar(mb, arc(R * r), 0.30, 0.22 + r * 0.1, (i, p) => V(p.x, p.y - spring, 0).normalize());
  for (let i = 0; i <= rays; i++) { const a = i / rays * Math.PI, big = i % 4 === 0, r0 = i % 2 ? rings[1] : rings[0]; bar(mb, [vaultPoint(R * r0, spring, a, 0), vaultPoint(R, spring, a, 0)], big ? 0.34 : 0.14, big ? 0.34 : 0.18, () => out); }
  // between the outer rings, arcs that lean on one another: the figure of the two families of circles
  for (let i = 0; i < rays; i++) for (const s of [-1, 1]) { const P = []; for (let k = 0; k <= 10; k++) { const t = k / 10, a = (i + 0.5 + s * 0.5 - s * t) / rays * Math.PI, r = lerp(rings[2], rings[3], Math.sin(t * Math.PI / 2)); P.push(vaultPoint(R * r, spring, a, 0)); } bar(mb, P, 0.09, 0.12, () => out); }
  bar(mb, [V(-R, spring, 0), V(R, spring, 0)], 0.5, 0.6, () => V(0, 1, 0)); return done(mb);
}

// ------------------------------------------------------------------ the tower
/** -> { copper, bright, stone, gold, dark } geometries, foot at y = 0; the crown's middle at y = `crown.y` */
export function tower({ height = 22, crown = { y: 20.2, R: 4.55, r: 1.45 } } = {}) {
  const copper = [], bright = [], stone = [], gold = [], dark = [];
  // the foot: three steps, then a drum like the base of a column
  { const p = new Profile(7.4, 0, 6); p.up(0.34).out(-0.9).up(0.34).out(-0.9).up(0.30).to(0, 0.98); dark.push(lathe(p, 128)); for (const [r, y] of [[7.42, 0.26], [6.52, 0.60], [5.62, 0.92]]) { const q = new Profile(r, y, 4); q.torus(0.07, 0.035); gold.push(lathe(q, 128)); } }
  { const p = new Profile(2.7, 0.98, 8); p.up(0.35).torus(0.55, 0.28).out(-0.12).up(0.08).scotia(0.40, 0.16, -0.24).up(0.08).torus(0.36, 0.18).out(-0.10).up(0.10).cavetto(0.4, -0.30).to(0, p.y); stone.push(lathe(p, 96)); }
  // the first winding: a flat cone of thick bright tube, on eight brackets of marble
  { const mb = new MeshBuilder(), P = [], T = 5.5, n = 420; for (let i = 0; i <= n; i++) { const t = i / n, a = t * T * TAU, r = lerp(3.1, 5.1, t), y = lerp(1.75, 3.35, Math.pow(t, 1.25)); P.push(V(Math.cos(a) * r, y, Math.sin(a) * r)); } tube(mb, P, 0.115, 10); bright.push(done(mb));
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU, s = new THREE.Shape(); s.moveTo(2.6, 0); s.lineTo(5.5, 0); s.lineTo(5.42, 2.1); s.lineTo(5.18, 2.35); s.quadraticCurveTo(4.2, 0.95, 2.8, 0.55); s.closePath(); const g = prep(new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 })); place(g, [0, 0, -0.12]); place(g, [0, 0.98, 0], -a); stone.push(g); } }
  // the shaft: wound wire between gold collars, a very little swollen, as a column is
  const y0 = 3.35, y1 = crown.y - 2.1, rad = t => 1.46 + 0.10 * Math.sin(t * Math.PI * 0.9) - 0.24 * t;
  { const turns = 74, pts = []; for (let i = 0; i <= turns * 4; i++) { const t = i / (turns * 4), w = Math.abs(Math.sin(i / 4 * Math.PI)); pts.push([rad(t) + 0.055 * w - 0.02, lerp(y0, y1, t), 0.55 * (1 - w), i % 4 === 0]); } copper.push(lathe(pts, 72));
    for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1]) { const y = lerp(y0, y1, t), r = rad(t); const q = new Profile(r - 0.05, y - 0.20, 6); q.out(0.15).torus(0.10, 0.05).out(-0.03).up(0.16).out(0.03).torus(0.10, 0.05).to(r - 0.05, q.y); gold.push(lathe(q, 72)); } }
  // eight slender rods, from the brackets to the bell, held off the wire: a cage like the flutes of a column set free
  { const mb = new MeshBuilder(); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU, P = []; for (let i = 0; i <= 40; i++) { const t = i / 40, r = lerp(2.35, 1.75, sstep(0, 0.35, t)) + 1.25 * Math.pow(sstep(0.72, 1, t), 2); P.push(V(Math.cos(a) * r, lerp(2.9, crown.y - 0.9, t), Math.sin(a) * r)); } tube(mb, P, 0.05, 8); } bright.push(done(mb)); }
  // the bell under the crown, and the crown: a ring of thirty-two lobes, a dome within it, a finial with a ball
  { const p = new Profile(rad(1), y1 + 0.1, 8), pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([lerp(1.24, 3.3, Math.pow(t, 2.4)), lerp(y1 + 0.1, crown.y - 0.35, Math.pow(t, 0.8)), 0.25 * (1 - t)]); } void p; copper.push(lathe(pts, 96)); }
  { const mb = new MeshBuilder(), L = 32, f = (u, v) => { const a = u * TAU, b = v * TAU, lobe = Math.pow(Math.abs(Math.cos(a * L / 2)), 0.5), r = crown.r * (0.965 + 0.035 * lobe); return V(Math.cos(a) * (crown.R + r * Math.cos(b)), crown.y + r * Math.sin(b) * 0.92, Math.sin(a) * (crown.R + r * Math.cos(b))); }, e = 1e-3;
    mb.grid(L * 10, 36, (u, v) => { const n = f(u, v + e).sub(f(u, v - e)).cross(f(u + e, v).sub(f(u - e, v))).normalize(), lobe = Math.pow(Math.abs(Math.cos(u * TAU * L / 2)), 0.5); return { p: f(u, v), n, occ: 0.7 * (1 - lobe) }; }); bright.push(done(mb)); }
  { const pts = [[3.3, crown.y - 0.35, 0.5]]; for (let i = 0; i <= 14; i++) { const t = i / 14 * Math.PI / 2; pts.push([3.2 * Math.cos(t), crown.y + 1.15 * Math.sin(t) + 0.1, 0.4 * (1 - i / 14), i === 0]); } copper.push(lathe(pts, 96)); const q = new Profile(0.55, crown.y + 1.15, 6); q.up(0.15).torus(0.22, 0.12).out(-0.25).scotia(0.4, 0.1, -0.12).up(0.7).ovolo(0.12, 0.14).to(0, q.y); gold.push(lathe(q, 40)); const s = prep(new THREE.SphereGeometry(0.42, 32, 20)); s.translate(0, q.y + 0.36, 0); bright.push(s); }
  void height; return { copper: merge(copper), bright: merge(bright), stone: merge(stone), gold: merge(gold), dark: merge(dark) };
}

// ------------------------------------------------------------------ the ring of plasma
/** Hot gas in a round vessel: threads that wind about the ring as field lines do, a rose heart, a violet skin.  Marched through the glass. */
export function plasma(S, { R = 10.5, a = 1.3, k = 1, core = 0xff5a30, skin = 0x5a2cf0, q = 3, steps = 44 } = {}) {
  const m = new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uA: { value: new THREE.Color(core) }, uB: { value: new THREE.Color(skin) }, uK: { value: k } },
    vertexShader: 'varying vec3 vO, vC; void main(){ vO = position; vC = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseA; uniform float uTime, uK; uniform vec3 uA, uB; varying vec3 vO, vC;
      void main(){ vec3 rd = normalize( vO - vC ), p = vO; float L = ${(a * 4.2).toFixed(3)}, dt = L / float( ${steps} ), j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); vec3 acc = vec3( 0.0 );
        for ( int i = 0; i < ${steps}; i++ ) { vec3 s = vO + rd * ( ( float( i ) + j ) * dt ); float l = length( s.xz ), x = ( l - ${R.toFixed(3)} ) / ${a.toFixed(3)}, y = s.y / ${a.toFixed(3)}, r = length( vec2( x, y ) ); if ( r > 1.0 ) { if ( i > 3 ) break; continue; }
          float ph = atan( s.z, s.x ), th = atan( y, x ), tw = th - ph * ${q.toFixed(1)};
          float n = texture( uNoiseA, vec2( ph * 1.6 + uTime * 0.01, tw / 6.2831853 * 1.0 ) ).r, n2 = texture( uNoiseA, vec2( ph * 5.0 - uTime * 0.02, r * 0.5 + th * 0.159 ) ).g;
          float thr = 0.0; thr += pow( 0.5 + 0.5 * cos( tw * 3.0 + ( n - 0.5 ) * 5.0 ), 40.0 ) * exp( - pow( abs( r - 0.52 ) / 0.10, 2.0 ) ) * 2.4; thr += pow( 0.5 + 0.5 * cos( tw * 5.0 + 1.0 + ( n2 - 0.5 ) * 4.0 ), 60.0 ) * exp( - pow( abs( r - 0.74 ) / 0.07, 2.0 ) ) * 1.5;
          float heart = exp( - r * r * 16.0 ) * ( 0.45 + 1.0 * n ), sk = exp( - pow( abs( r - 0.80 ) / 0.11, 2.0 ) ) * ( 0.25 + 1.1 * smoothstep( 0.35, 0.7, n2 ) );
          acc += ( uA * heart * 2.7 + mix( uA, vec3( 1.0, 0.70, 0.40 ), 0.45 ) * thr * 2.6 + uB * sk * 0.26 ) * dt; }
        gl_FragColor = vec4( acc * uK / ${a.toFixed(3)}, 1.0 );
        #include <tonemapping_fragment>
      }` });
  const o = new THREE.Mesh(new THREE.TorusGeometry(R, a, 40, 220).rotateX(Math.PI / 2), m); o.renderOrder = 8; return o;
}
/** Thick glass, drawn as its edges only. */
export function glassMaterial(k = 0.5, color = 0xbfd0ff) { return new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, uniforms: { uK: { value: k }, uC: { value: new THREE.Color(color) } },
  vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = vec4( position, 1.0 ); vec3 q = normal;\n#ifdef USE_INSTANCING\n p = instanceMatrix * p; q = mat3( instanceMatrix ) * q;\n#endif\n vec4 mv = modelViewMatrix * p; vN = normalize( normalMatrix * q ); vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform float uK; uniform vec3 uC; varying vec3 vN, vV; void main(){ vec3 n = normalize( vN ), v = normalize( vV ); float f = pow( clamp( 1.0 - abs( dot( n, v ) ), 0.0, 1.0 ), 3.5 ); vec3 r = reflect( - v, n ); float up = pow( max( dot( r, normalize( vec3( 0.25, 0.9, 0.35 ) ) ), 0.0 ), 60.0 ); gl_FragColor = vec4( uC * ( f * 0.55 + up * 0.9 ) * uK, 1.0 );\n#include <tonemapping_fragment>\n}' }); }

// ------------------------------------------------------------------ lightning in slow time
/** One discharge: from a to b through `via`, midpoint by midpoint, with branches.  Pushes { pts, w, k } onto `out`. */
export function bolt(out, a, b, { seed = 1, rough = 0.16, w = 1, k = 1, branches = 7, via = null, depth = 0 } = {}) {
  const r = mulberry32(seed), n = 7 - Math.min(2, depth); let P = via ? [a, via, b] : [a, b];
  if (via) { const c = new THREE.QuadraticBezierCurve3(a, via, b); P = c.getPoints(6); }
  const L = a.distanceTo(b); let amp = L * rough / (via ? 2.6 : 1);
  for (let s = 0; s < n - (via ? 2 : 0); s++) { const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], d = q.clone().sub(p), l = d.length(), o = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize(); Q.push(p.clone().lerp(q, 0.5 + 0.12 * (r() - 0.5)).addScaledVector(o, (r() * 0.7 + 0.3) * Math.min(amp, l * 0.26) * (r() < 0.5 ? -1 : 1)), q); } P = Q; amp *= 0.56; }
  out.push({ pts: P, w, k });
  if (depth < 3) for (let i = 0; i < branches; i++) { const t = 0.12 + 0.78 * r(), j = Math.floor(t * (P.length - 2)), p = P[j], d = P[Math.min(P.length - 1, j + 8)].clone().sub(P[Math.max(0, j - 8)]).normalize(), side = V(r() - 0.5, r() - 0.35, r() - 0.5).cross(d).normalize(), len = L * (0.10 + 0.26 * r()) * (1 - 0.5 * t); bolt(out, p, p.clone().addScaledVector(d, len * 0.75).addScaledVector(side, len * 0.75), { seed: seed * 7 + i * 13 + 5, rough: 0.2, w: w * 0.45, k: k * 0.5, branches: Math.floor(branches * 0.45), depth: depth + 1 }); }
  return out;
}
/** Ribbons that face the eye: a hard white thread in a violet breath.  One draw for the whole tree. */
export function bolts(engine, list, { color = 0xb79cff, halo = 0x6a3cff, width = 0.34, k = 1 } = {}) {
  const p = [], d = [], a = [], ix = []; for (const { pts, w, k: kk } of list) { const n = pts.length, base = p.length / 3; for (let i = 0; i < n; i++) { const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), f = i / (n - 1), thin = w * (w < 0.99 ? 1 - 0.75 * f : 1), dim = kk * (w < 0.99 ? 1 - 0.85 * f : 1); for (const s of [-1, 1]) { p.push(pts[i].x, pts[i].y, pts[i].z); d.push(t.x, t.y, t.z); a.push(s, thin, dim); } } for (let i = 0; i < n - 1; i++) { const q = base + i * 2; ix.push(q, q + 1, q + 3, q, q + 3, q + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 3)); g.setIndex(ix);
  const u = { uC: { value: new THREE.Color(color) }, uH: { value: new THREE.Color(halo) }, uW: { value: width }, uK: { value: k }, uPx: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'attribute vec3 aD, aA; uniform float uW, uPx; varying vec3 vA; varying float vPx; void main(){ vec3 v = cameraPosition - position; float dist = length( v ); vec3 s = normalize( cross( aD, v ) ); float px = dist / ( uPx * projectionMatrix[1][1] ), w = max( uW * ( 0.35 + 0.65 * aA.y ), px * 5.0 ); vA = aA; vPx = px / w; gl_Position = projectionMatrix * viewMatrix * vec4( position + s * aA.x * w, 1.0 ); }',
    fragmentShader: 'uniform vec3 uC, uH; uniform float uK; varying vec3 vA; varying float vPx; void main(){ float x = min( abs( vA.x ), 1.0 ), core = exp( - pow( x / ( vPx * ( 0.55 + 0.75 * vA.y ) ), 2.0 ) ), h = pow( 1.0 - x, 3.0 ); gl_FragColor = vec4( ( uC * core * 2.6 + uH * h * 0.20 ) * vA.z * uK, 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 13; o.onBeforeRender = r => { u.uPx.value = (r.getRenderTarget() ? r.getRenderTarget().height : engine.renderHeight) * 0.5; m.uniformsNeedUpdate = true; }; return o;
}

// ------------------------------------------------------------------ what is drawn on stone
/** The lines of a field on the floor: `poles` = [[x, z, whole number of lines], ...]; every line runs from a plus to a minus. */
export const fieldLines = (poles, width = 0.05) => /* glsl */`{
  const int NP = ${poles.length}; vec3 po[ NP ]; ${poles.map((p, i) => `po[ ${i} ] = vec3( ${p[0].toFixed(3)}, ${p[1].toFixed(3)}, ${p[2].toFixed(1)} );`).join(' ')}
  float psi = 0.0; vec2 gr = vec2( 0.0 ); for ( int i = 0; i < NP; i++ ) { vec2 d = vWPos.xz - po[ i ].xy; float r2 = max( dot( d, d ), 0.02 ); psi += po[ i ].z * atan( d.y, d.x ); gr += po[ i ].z * vec2( - d.y, d.x ) / r2; }
  psi /= 6.2831853; gr /= 6.2831853; float gl = max( length( gr ), 1e-4 ), dist = abs( fract( psi ) - 0.5 ) / gl, hw = ${(width / 2).toFixed(4)}; vec2 fp = fwidth( vWPos.xz ); float px = dot( abs( gr ) / gl, fp ) + 1e-4;
  float ln = ( 1.0 - smoothstep( hw - px * 0.5, hw + px * 0.5, dist ) ) * min( 1.0, hw * 2.0 / px + 0.15 ) * step( 0.5, wN.y ) * smoothstep( 2.5, 1.2, gl );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.88, 0.56, 0.18 ), ln ); metalnessFactor = mix( metalnessFactor, 0.55, ln ); roughnessFactor = mix( roughnessFactor, 0.30, ln ); totalEmissiveRadiance += vec3( 0.88, 0.50, 0.14 ) * ln * 0.035; s.mirror *= 1.0 - 0.6 * ln; s.f0 = mix( s.f0, 0.04, ln );
}`;
/** Readouts without a word: round dials with a needle, a trace of a wave, rows of small lamps.  q: metres on the panel; W, H its size. */
export const DIALS = /* glsl */`
  float seg( float d, float w, float px ){ return ( 1.0 - smoothstep( w - px * 0.5, w + px * 0.5, d ) ) * min( 1.0, 2.0 * w / px + 0.2 ); }
  vec3 readout( vec2 q, float W, float H, float seed, float px ){
    vec3 amber = vec3( 1.0, 0.62, 0.22 ), teal = vec3( 0.30, 0.78, 0.86 ), c = vec3( 0.0 ); float cw = H * 0.52, n = floor( W / cw ), x0 = ( W - n * cw ) * 0.5, i = floor( ( q.x - x0 ) / cw );
    if ( q.y > H * 0.42 && i >= 0.0 && i < n ) { vec2 p = vec2( q.x - x0 - ( i + 0.5 ) * cw, q.y - H * 0.70 ); float r = length( p ) / ( cw * 0.40 ), R = cw * 0.40, a = atan( p.x, p.y ), h = fract( sin( ( i + 1.0 ) * 12.9 + seed * 7.7 ) * 4375.5 );
      c += amber * seg( abs( r - 1.0 ) * R, 0.010, px ) * 0.55; float t = abs( fract( a * 20.0 / 6.2831853 + 0.5 ) - 0.5 ) * 6.2831853 / 20.0 * r * R; c += amber * seg( t, 0.006, px ) * step( 0.80, r ) * step( r, 0.93 ) * step( abs( a ), 2.36 ) * 0.7;
      float na = mix( -2.1, 2.1, h ); vec2 nd = vec2( sin( na ), cos( na ) ); float al = dot( p, nd ); c += vec3( 1.0, 0.86, 0.6 ) * seg( abs( dot( p, vec2( nd.y, - nd.x ) ) ), 0.009, px ) * step( 0.0, al ) * step( al, 0.78 * R ) * 1.2; c += amber * seg( length( p ), 0.03, px );
      c += teal * seg( abs( r - 0.60 ) * R, 0.012, px ) * step( a, na ) * step( -2.36, a ) * 0.6; }
    if ( q.y > H * 0.08 && q.y < H * 0.38 ) { float u = q.x / H, y = ( q.y - H * 0.23 ) / H, w = 0.085 * sin( u * 11.0 + seed ) * ( 0.6 + 0.4 * sin( u * 2.3 + seed * 2.0 ) ) + 0.025 * sin( u * 37.0 + seed ), dw = 0.085 * 11.0 * cos( u * 11.0 + seed ); float edge = step( 0.1, q.x ) * step( q.x, W - 0.1 );
      c += teal * seg( abs( y - w ) * H / sqrt( 1.0 + dw * dw ), 0.010, px ) * edge * 0.95; c += amber * seg( abs( y ) * H, 0.004, px ) * edge * 0.25; }
    return c; }`;
/** A stone with more said to it: `code` runs after its body (s, vWPos, wN, normal, diffuseColor, roughnessFactor, metalnessFactor, totalEmissiveRadiance in scope). */
export function dressed(base, tag, code, { pars = '', uniforms = {} } = {}) {
  const first = base.onBeforeCompile, m = base.clone(), k = base.customProgramCacheKey(); m.name = tag; m.defines = { ...base.defines };
  m.onBeforeCompile = (sh, r) => { first.call(base, sh, r); Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', pars + '\nvoid main() {').replace('#include <lights_physical_fragment>', `{ vec3 wN = inverseTransformDirection( normal, viewMatrix ); ${code} }\n#include <lights_physical_fragment>`); };
  m.customProgramCacheKey = () => tag + '|' + k; return m;
}
/** The profile of a gilt frame: [outward, forward]. */
export const FRAME = [[0, 0.0, 0.3, true], [0, 0.05, 0.2, true], [0.03, 0.07, 0, true], [0.06, 0.12, 0, false], [0.11, 0.14, 0, false], [0.15, 0.12, 0, true], [0.18, 0.08, 0.2, true], [0.21, 0.08, 0, true], [0.21, 0.0, 0.3, true]];
