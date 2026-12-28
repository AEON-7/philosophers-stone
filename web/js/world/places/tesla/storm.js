// LIGHTNING IN SLOW TIME.  From the crown a discharge grows over some seconds, branch by branch, hangs in the air, and fades while the next one
// grows beside it.  Nothing flashes: the quickest change of light here takes more than a second.  When the system asks for reduced motion it stands still.
// The first set of arcs is the one of the preview picture, branch for branch (the same seeds); the second takes turns with it.
import { THREE } from '../common.js';
import { V, mulberry32 } from '../tesla-parts.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

/** One discharge from a to b through `via`, midpoint by midpoint, with branches; every thread knows when it is born (0 at the crown, 1 at the last tip). */
export function tree(out, a, b, { seed = 1, rough = 0.16, w = 1, k = 1, branches = 7, via = null, depth = 0, t0 = 0, span = 0.72, arc = 0, thin = false } = {}) {
  const r = mulberry32(seed), n = 7 - Math.min(2, depth); let P = via ? [a, via, b] : [a, b];
  if (via) { const c = new THREE.QuadraticBezierCurve3(a, via, b); P = c.getPoints(6); }
  const L = a.distanceTo(b); let amp = L * rough / (via ? 2.6 : 1);
  for (let s = 0; s < n - (via ? 2 : 0); s++) { const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], d = q.clone().sub(p), l = d.length(), o = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize(); Q.push(p.clone().lerp(q, 0.5 + 0.12 * (r() - 0.5)).addScaledVector(o, (r() * 0.7 + 0.3) * Math.min(amp, l * 0.26) * (r() < 0.5 ? -1 : 1)), q); } P = Q; amp *= 0.56; }
  // far twigs keep every second point (every fourth where the machine is weak): the eye does not see the difference, the chip does
  const skip = thin ? (depth > 1 ? 4 : 2) : depth > 1 ? 2 : 1, pts = skip === 1 ? P : P.filter((_, i) => i % skip === 0 || i === P.length - 1);
  out.push({ pts, w, k, arc, t0, t1: Math.min(1, t0 + span) });
  if (depth < 3) for (let i = 0; i < branches; i++) {
    const t = 0.12 + 0.78 * r(), j = Math.floor(t * (P.length - 2)), p = P[j], d = P[Math.min(P.length - 1, j + 8)].clone().sub(P[Math.max(0, j - 8)]).normalize(), side = V(r() - 0.5, r() - 0.35, r() - 0.5).cross(d).normalize(), len = L * (0.10 + 0.26 * r()) * (1 - 0.5 * t);
    tree(out, p, p.clone().addScaledVector(d, len * 0.75).addScaledVector(side, len * 0.75), { seed: seed * 7 + i * 13 + 5, rough: 0.2, w: w * 0.45, k: k * 0.5, branches: Math.floor(branches * 0.45), depth: depth + 1, t0: Math.min(0.92, t0 + span * j / P.length), span: span * 0.42, arc, thin });
  }
  return out;
}

const MAX = 16;
/** Ribbons that face the eye: a hard white thread in a violet breath.  One draw for a whole set of trees; state[i] = [how far grown 0..1.1, how bright 0..1] of arc i. */
export function ribbons(engine, list, { color = 0xb79cff, halo = 0x6a3cff, width = 0.34, k = 1 } = {}) {
  const p = [], d = [], a = [], b = [], ix = [];
  for (const { pts, w, k: kk, arc, t0, t1 } of list) {
    const n = pts.length, base = p.length / 3;
    for (let i = 0; i < n; i++) { const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), f = i / (n - 1), thin = w * (w < 0.99 ? 1 - 0.75 * f : 1), dim = kk * (w < 0.99 ? 1 - 0.85 * f : 1); for (const s of [-1, 1]) { p.push(pts[i].x, pts[i].y, pts[i].z); d.push(t.x, t.y, t.z); a.push(s, thin, dim); b.push(arc, t0 + (t1 - t0) * f); } }
    for (let i = 0; i < n - 1; i++) { const q = base + i * 2; ix.push(q, q + 1, q + 3, q, q + 3, q + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 2)); g.setIndex(ix);
  const state = Array.from({ length: MAX }, () => new THREE.Vector2(1.1, 1)), u = { uC: { value: new THREE.Color(color) }, uH: { value: new THREE.Color(halo) }, uW: { value: width }, uK: { value: k }, uPx: { value: 1 }, uS: { value: state }, uT: { value: 0 }, uSoft: { value: 0 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `attribute vec3 aD, aA; attribute vec2 aB; uniform float uW, uPx, uT, uSoft; uniform vec2 uS[ ${MAX} ]; varying vec3 vA; varying float vPx;
      void main(){ vec2 s = uS[ int( aB.x + 0.5 ) ]; float born = smoothstep( aB.y - 0.02, aB.y + 0.05, s.x ), tip = 1.0 + 0.8 * exp( - pow( abs( s.x - aB.y - 0.03 ) / 0.05, 2.0 ) ) * step( s.x, 1.05 ), run = 1.0 + 0.30 * sin( aB.y * 7.0 - uT * 1.1 + aB.x * 2.4 );
        vec3 v = cameraPosition - position; float dist = length( v ); vec3 sd = normalize( cross( aD, v ) ); float px = dist / ( uPx * projectionMatrix[1][1] ), w = max( uW * ( 0.35 + 0.65 * aA.y ), px * ( 5.0 + 4.0 * uSoft ) ) * step( 0.001, born * s.y );
        vA = vec3( aA.xy, aA.z * born * s.y * tip * run ); vPx = px / max( w, 1e-5 ); gl_Position = projectionMatrix * viewMatrix * vec4( position + sd * aA.x * w, 1.0 ); }`,
    fragmentShader: 'uniform vec3 uC, uH; uniform float uK, uSoft; varying vec3 vA; varying float vPx; void main(){ float x = min( abs( vA.x ), 1.0 ), core = exp( - pow( x / ( vPx * ( 0.55 + 0.75 * vA.y ) * ( 1.0 + 1.6 * uSoft ) ), 2.0 ) ) * ( 1.0 - 0.86 * uSoft ), h = pow( 1.0 - x, 3.0 ); gl_FragColor = vec4( ( uC * core * 2.6 + uH * h * 0.20 ) * vA.z * uK, 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 13; o.userData.soft = true;
  o.onBeforeRender = r => { u.uPx.value = (r.getRenderTarget() ? r.getRenderTarget().height : engine.renderHeight) * 0.5; u.uSoft.value = u.uPx.value < engine.renderHeight * 0.4 ? 1 : 0; m.uniformsNeedUpdate = true; };
  return { object: o, state, uniforms: u };
}

/** The turns of the arcs.  sets: [ribbons of the first, ribbons of the second]; n arcs.  Every arc lives `turn` seconds, grows in `grow`, fades in `fade`;
 *  the other set's arc of the same number grows while it fades.  Starts with the first set standing whole, as in the picture. */
export function turns(sets, n, { turn = 26, grow = 4.2, fade = 3.4, hold = 9 } = {}) {
  let clock = 0; const bright = new Float32Array(n).fill(1);
  const set = () => {
    for (let i = 0; i < n; i++) {
      const shift = hold + (i * 7.37) % turn, c = clock - shift, which = c < 0 ? 0 : (Math.floor(c / turn) + 1) % 2, x = c < 0 ? 1e3 : c % turn; let sum = 0;
      sets.forEach((s, j) => { const mine = j === which, g = mine ? 1.1 * clamp(x / grow) : 1.1, k = mine ? 1 : 1 - smooth(x / fade); s.state[i].set(g, k); sum += mine ? smooth(x / grow) : k; });
      bright[i] = Math.min(1, sum);
    }
    for (const s of sets) s.uniforms.uT.value = clock;
  };
  set(); return { bright, update(dt, still) { if (!still) clock += Math.min(dt, 0.25); set(); } };
}
