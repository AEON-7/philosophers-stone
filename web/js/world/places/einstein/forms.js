// THE TABLE OF FORMS: over a small round table a body stands and turns that is nothing but its formula, worked out as one looks at it.
// It knows nothing of conversations or cards: ui/study.js says what stands there (display-lines.js: { kind, set, breathe, colour }).
//   const f = createForms(engine, { q, at: [x, y, z] })    at: the middle of the body; foot: how far under it the table is      f.group -> put it into the scene
//   f.show(form)   f.set(k, v)   f.turn(on)   f.spin(dyaw, dpitch)   f.form   f.now (the numbers as they stand while it breathes)   f.update(t, dt, camera)   f.warm(camera)   f.dispose()
// THE PICTURE.  Three of the four are fields of distance: a ray goes forward by as much as is surely empty.  They are not worked out in the world's own picture but in
// a small one of their own (SIZE), which hangs on a sheet that always faces the eye.  It is made anew only when somebody looks and something has changed: the eye, the turning,
// a number.  When all stands still nothing is computed.  If the machine is slow it gets coarser by itself (LEVELS).  The tree is made of lines, in one draw.
import { THREE } from '../../../core/engine.js';
import { FORMS, plain, hold } from './display-lines.js';

export const RADIUS = 0.40;                                                             // m: the ball that holds the body
const SIZE = { high: 512, med: 384, low: 224 }, STEPS = { high: 110, med: 80, low: 52 }, ROUNDS = { high: 0, med: -1, low: -2 }, HZ = { high: 30, med: 30, low: 20 }, LEVELS = [1, 0.75, 0.56], FAR = 13, SPEED = 0.22;
const lin = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), INKS = { 'lapis-gold': [0x0b1440, 0x2f5fd0, 0xe2a63c, 0xf4ead6], 'pearl-rose': [0x3a1a2c, 0xc77a86, 0xf0d7c4, 0xfdf6ee], verdigris: [0x06241f, 0x1f8a70, 0xb98a3a, 0xe6f2e2], ember: [0x1d0705, 0xb5361a, 0xf39a3a, 0xffe9c2] };
const KEY = new THREE.Vector3(-0.55, 0.72, 0.42).normalize(), FILL = new THREE.Vector3(0.75, 0.12, -0.35).normalize();       // the light of the high windows, and what comes back blue from the great one

const FACE = new THREE.Vector3(0.80, 0.36, 0.48).normalize();                           // a body that is cut open is cut here, in the room, and turns through the cut: one sees slice after slice

const FIELD = {
  bulb: { ink: [0.66, 2.1], tilt: 0.18, rounds: 8, glsl: /* glsl */`
    vec4 field( vec3 p ) { p *= 1.22; vec3 z = p; float dr = 1.0, r = length( z ); vec3 trap = vec3( 9.0 );
      for ( int i = 0; i < ROUNDS; i ++ ) { r = max( length( z ), 1e-6 ); if ( r > 2.0 ) break; float th = acos( clamp( z.y / r, -1.0, 1.0 ) ) * uA.x + uA.y, ph = atan( z.z, z.x + 1e-9 ) * uA.x, zr = pow( r, uA.x ); dr = pow( r, uA.x - 1.0 ) * uA.x * dr + 1.0; z = zr * vec3( sin( th ) * cos( ph ), cos( th ), sin( th ) * sin( ph ) ) + p; trap = min( trap, vec3( dot( z, z ), abs( z.y ), abs( length( z.xz ) - 0.6 ) ) ); }
      r = max( length( z ), 1e-6 ); return vec4( 0.5 * log( r ) * r / dr / 1.22, trap ); }` },
  julia: { ink: [0.0, 1.0], tilt: 0.18, rounds: 10, glsl: /* glsl */`
    vec4 field( vec3 p ) { vec4 z = vec4( p * 1.42, 0.0 ); float md = 1.0, mz = dot( z, z ); vec3 trap = vec3( 9.0 );
      for ( int i = 0; i < ROUNDS; i ++ ) { if ( mz > 6.0 ) break; md *= 4.0 * mz; z = vec4( z.x * z.x - dot( z.yzw, z.yzw ), 2.0 * z.x * z.yzw ) + uA; mz = max( dot( z, z ), 1e-9 ); trap = min( trap, vec3( mz, abs( z.y ), abs( length( z.xw ) - 0.5 ) ) ); }
      return vec4( 0.25 * sqrt( mz / max( md, 1e-12 ) ) * log( mz ) / 1.42, trap ); }` },
  menger: { ink: [0.0, 1.0], tilt: 0.0, rounds: 5, glsl: /* glsl */`
    vec4 field( vec3 p ) { vec3 z = p * 1.76; float k = 1.0, c = cos( uA.y ), s = sin( uA.y ); vec3 trap = vec3( 9.0 );
      for ( int i = 0; i < ROUNDS; i ++ ) { z = abs( z ); if ( z.x < z.y ) z.xy = z.yx; if ( z.x < z.z ) z.xz = z.zx; if ( z.y < z.z ) z.yz = z.zy; z.xy = vec2( c * z.x - s * z.y, s * z.x + c * z.y ); z = z * uA.x - vec3( uA.x - 1.0 ); if ( z.z < -0.5 * ( uA.x - 1.0 ) ) z.z += uA.x - 1.0; k *= uA.x; trap = min( trap, vec3( dot( z, z ) * 0.33, abs( z.y ), abs( z.z ) ) ); }
      vec3 q = abs( z ) - 1.0; return vec4( ( length( max( q, 0.0 ) ) + min( max( q.x, max( q.y, q.z ) ), 0.0 ) ) / k / 1.76, trap ); }` },
};
const LIGHT = /* glsl */`
  #ifndef INK0
  #define INK0 0.0
  #define INK1 1.0
  #endif
  uniform vec3 uInk[4], uKey, uFill;
  vec3 ink( vec3 t ) { float a = ( sqrt( max( t.x, 0.0 ) ) - INK0 ) * INK1; vec3 c = mix( uInk[0], uInk[1], smoothstep( 0.10, 0.55, a ) ); c = mix( c, uInk[2], smoothstep( 0.45, 0.88, a ) * 0.92 ); c = mix( c, uInk[3], smoothstep( 0.86, 1.10, a ) * 0.85 ); return mix( c, uInk[3], pow( clamp( 1.0 - t.y * 3.0, 0.0, 1.0 ), 6.0 ) * 0.45 ); }
  vec3 lit( vec3 c, vec3 n, vec3 d, float open, float sun ) { float k = max( dot( n, uKey ), 0.0 ) * sun, s = pow( max( dot( reflect( d, n ), uKey ), 0.0 ), 22.0 ) * sun, rim = pow( clamp( 1.0 + dot( n, d ), 0.0, 1.0 ), 3.0 );
    return min( c * ( vec3( 1.5, 1.16, 0.80 ) * k + vec3( 0.16, 0.22, 0.42 ) * ( 0.55 + 0.45 * dot( n, uFill ) ) * open + vec3( 0.13, 0.10, 0.075 ) * open ) + vec3( 1.0, 0.86, 0.62 ) * ( s * 0.32 + rim * 0.10 * open ), vec3( 6.0 ) ); }`;
const MARCH = (kind) => /* glsl */`
  precision highp float; varying vec2 vP; uniform vec3 uEye, uU, uV; uniform vec4 uA; uniform float uPx, uCut; uniform vec3 uFace; ${LIGHT} ${FIELD[kind].glsl}
  vec4 body( vec3 p ) { vec4 f = field( p ); if ( ! ( abs( f.x ) < 1e4 ) ) f.x = 1e4; float c = dot( p, uFace ) - mix( 1.02, -0.08, uCut ); if ( uCut > 0.001 ) f.x = max( f.x, c ); return f; }
  vec3 slope( vec3 p, float e ) { vec2 k = vec2( 1.0, -1.0 ); vec3 n = k.xyy * body( p + k.xyy * e ).x + k.yyx * body( p + k.yyx * e ).x + k.yxy * body( p + k.yxy * e ).x + k.xxx * body( p + k.xxx * e ).x; return n / max( length( n ), 1e-9 ); }
  void main() {
    gl_FragColor = vec4( 0.0 ); vec3 d = normalize( uU * vP.x + uV * vP.y - uEye ); float b = dot( uEye, d ), h = b * b - dot( uEye, uEye ) + 1.0; if ( h <= 0.0 ) return; h = sqrt( h ); float t = max( - b - h, 0.0 ), end = - b + h, near = 1e4, tn = t, steps = 0.0; if ( end <= 0.0 ) return;
    vec4 f = vec4( 0.0 ), fn = vec4( 0.0 ); bool hit = false;
    for ( int i = 0; i < STEPS; i ++ ) { f = body( uEye + d * t ); float px = uPx * max( t, 0.02 ), r = f.x / px; if ( r < near ) { near = r; tn = t; fn = f; } if ( r < 0.6 ) { hit = true; break; } t += max( f.x * 0.92, px * 0.4 ); steps += 1.0; if ( t > end ) break; }
    float cover = hit ? 1.0 : clamp( 1.6 - near, 0.0, 1.0 ); if ( cover <= 0.0 ) return; if ( ! hit ) { t = tn; f = fn; }
    vec3 p = uEye + d * t; float px = uPx * max( t, 0.02 ); vec3 n = slope( p, max( px * 0.7, 4e-4 ) ); if ( dot( n, d ) > 0.0 ) n = normalize( n - d * dot( n, d ) * 1.02 );
    float open = 1.0 - pow( steps / float( STEPS ), 1.4 ) * 0.75;
    #if AO > 0
      { float a = 0.0, w = 1.0; for ( int i = 1; i <= AO; i ++ ) { float e = 0.022 * float( i ); a += max( e - body( p + n * e ).x, 0.0 ) * w; w *= 0.72; } open *= clamp( 1.0 - a * 9.0, 0.12, 1.0 ); }
    #endif
    float sun = 1.0;
    #if SUN > 0
      { float s = 0.012; for ( int i = 0; i < SUN; i ++ ) { float e = body( p + n * px * 2.0 + uKey * s ).x; sun = min( sun, 12.0 * e / s ); s += clamp( e, 0.012, 0.12 ); if ( sun < 0.01 || s > 1.2 ) break; } sun = clamp( sun, 0.0, 1.0 ); }
    #endif
    bool face = uCut > 0.001 && dot( p, uFace ) - mix( 1.02, -0.08, uCut ) > - px * 1.5; vec3 c = ink( f.yzw ); if ( face ) { float a = sqrt( max( f.y, 0.0 ) ), k = a * 15.0, w = abs( fract( k ) - 0.5 ); c = mix( uInk[1] * 0.9, uInk[3] * 0.62, smoothstep( 0.35, 1.0, a ) * ( 0.55 + 0.45 * mod( floor( k + 0.5 ), 2.0 ) ) ); c = mix( c, uInk[2] * 1.1, 1.0 - smoothstep( 0.05, 0.12, w ) ); }      // the cut shows how near each point of the inside came to the middle on its way: bands, as in an agate
    c = lit( c, n, d, open, sun ); gl_FragColor = vec4( max( c, vec3( 0.0 ) ) * cover, cover );
  }`;

/** The shoots of a tree: [x0 y0 z0 r0  x1 y1 z1 r1  order] each, brought into a body `h` high and at most 2 `r` wide (it may reach past the table's edge, as a crown does) that stands on y 0. */
export function shoots({ angle, depth, thin }, h = 0.98, r = 0.54) {
  const out = [], tips = [], A = angle * Math.PI / 180, q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), D = Math.round(depth);
  let level = [{ p: new THREE.Vector3(), q: new THREE.Quaternion() }], len = 1, wide = 0.075;
  for (let k = 0; k <= D; k++) {
    const next = []; for (const s of level) {
      v.set(0, len, 0).applyQuaternion(s.q); const e = s.p.clone().add(v); out.push(s.p.x, s.p.y, s.p.z, wide, e.x, e.y, e.z, wide * (k === D ? 0.4 : 0.72), k / (D + 1)); if (k === D) { tips.push(e.x, e.y, e.z, v.x / len, v.y / len, v.z / len); continue; }
      for (let j = 0; j < 3; j++) next.push({ p: e, q: s.q.clone().multiply(q.setFromAxisAngle(Y, j * 2.0944 + 0.9 * (k + 1))).multiply(q.setFromAxisAngle(X, A * (j ? 1 : 0.8))) });
    }
    level = next; len *= thin; wide *= 0.66;
  }
  let top = 0, side = 0; for (let i = 0; i < out.length; i += 9) { top = Math.max(top, out[i + 5]); side = Math.max(side, Math.hypot(out[i + 4], out[i + 6])); } const s = Math.min(h / Math.max(top, 1e-3), r / Math.max(side, 1e-3)); for (let i = 0; i < out.length; i++) if (i % 9 !== 8) out[i] *= s; for (let i = 0; i < tips.length; i++) if (i % 6 < 3) tips[i] *= s;
  return { lines: new Float32Array(out), tips: new Float32Array(tips), n: out.length / 9 };
}

export function createForms(engine, { q, at, foot = -RADIUS }) {
  const tier = engine.tier.name in SIZE ? engine.tier.name : q > 1 ? 'high' : q ? 'med' : 'low', R = engine.renderer, group = new THREE.Group(), C = new THREE.Vector3(...at); group.name = 'forms'; group.position.copy(C); group.updateMatrixWorld(true);
  const uInk = { value: INKS['lapis-gold'].map(h => lin(h)) }, uKey = { value: new THREE.Vector3() }, uFill = { value: new THREE.Vector3() }, shared = { uInk, uKey, uFill, uEye: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector4() }, uPx: { value: 0.002 }, uCut: { value: 0 }, uFace: { value: new THREE.Vector3() } };
  let level = 0, rt = null; const size = () => Math.round(SIZE[tier] * LEVELS[level] / 8) * 8, paper = () => { rt?.dispose(); rt = new THREE.WebGLRenderTarget(size(), size(), { type: THREE.HalfFloatType, depthBuffer: false }); rt.texture.name = 'form'; };  paper();
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const own = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), pass = new THREE.Mesh(tri); pass.frustumCulled = false; own.add(pass); own.matrixAutoUpdate = false;
  const fields = {}; const fieldOf = (k) => (fields[k] ||= new THREE.ShaderMaterial({ name: 'form-' + k, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: shared, defines: { INK0: FIELD[k].ink[0].toFixed(3), INK1: FIELD[k].ink[1].toFixed(3), STEPS: STEPS[tier], ROUNDS: FIELD[k].rounds + (k === 'menger' ? (tier === 'low' ? -1 : 0) : ROUNDS[tier]), AO: tier === 'high' ? 4 : tier === 'med' ? 2 : 0, SUN: tier === 'high' ? 18 : 0 }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: MARCH(k) }));
  // the sheet that carries the picture; it keeps the place the picture was made for until there is a newer one
  const uMap = { value: rt.texture }, uShow = { value: 0 }, sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ name: 'form-sheet', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uMap, uShow }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D uMap; uniform float uShow; void main() { vec4 c = texture2D( uMap, vUv ) * uShow; if ( c.a < 0.004 ) discard; gl_FragColor = c; }' })); sheet.name = 'form-sheet'; sheet.matrixAutoUpdate = false; sheet.frustumCulled = false; sheet.visible = false; sheet.renderOrder = 6; group.add(sheet);
  // the tree
  const uGrow = { value: 0 }, treeU = { ...shared, uGrow }, woodM = new THREE.ShaderMaterial({ name: 'form-tree', toneMapped: false, uniforms: treeU, vertexShader: /* glsl */`
      attribute vec4 iA, iB; attribute float iK; varying vec3 vN, vW; varying float vK; uniform float uGrow;
      void main() { float g = clamp( ( uGrow * 1.25 - iK ) * 5.0, 0.0, 1.0 ); vec3 a = iA.xyz, d = ( iB.xyz - a ), y = normalize( d ), x = normalize( abs( y.y ) > 0.99 ? cross( y, vec3( 1.0, 0.0, 0.0 ) ) : cross( y, vec3( 0.0, 1.0, 0.0 ) ) ), z = cross( x, y ); float r = mix( iA.w, iB.w, position.y ) * g; vec3 n = x * position.x + z * position.z; vec4 w = modelMatrix * vec4( a + d * position.y * g + n * r, 1.0 ); vN = normalize( mat3( modelMatrix ) * n ); vW = w.xyz; vK = iK; gl_Position = projectionMatrix * viewMatrix * w; if ( g <= 0.0 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); }`,
    fragmentShader: `varying vec3 vN, vW; varying float vK; ${LIGHT} void main() { vec3 c = mix( uInk[2] * 0.55, uInk[1] * 0.7 + uInk[2] * 0.25, vK ); gl_FragColor = vec4( lit( c, normalize( vN ), normalize( vW - cameraPosition ), 0.45 + 0.55 * vK, 1.0 ), 1.0 ); }` });
  const leafM = new THREE.ShaderMaterial({ name: 'form-leaf', toneMapped: false, side: THREE.DoubleSide, uniforms: { ...treeU, uSize: { value: 0.012 } }, vertexShader: /* glsl */`
      attribute vec3 iP, iD; varying vec3 vN, vW; varying float vR; uniform float uGrow, uSize;
      void main() { float g = clamp( uGrow * 5.0 - 4.0, 0.0, 1.0 ), h = fract( sin( dot( iP, vec3( 91.7, 37.3, 53.1 ) ) ) * 437.5 ); vec3 y = normalize( iD + vec3( 0.0, 0.25, 0.0 ) ), x = normalize( cross( y, vec3( cos( h * 6.28 ), 0.3, sin( h * 6.28 ) ) ) ); vec4 w = modelMatrix * vec4( iP + ( x * position.x + y * position.y ) * uSize * g * ( 0.7 + 0.6 * h ), 1.0 ); vN = normalize( mat3( modelMatrix ) * cross( x, y ) ); vW = w.xyz; vR = h; gl_Position = projectionMatrix * viewMatrix * w; if ( g <= 0.0 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); }`,
    fragmentShader: `varying vec3 vN, vW; varying float vR; ${LIGHT} void main() { vec3 d = normalize( vW - cameraPosition ), n = normalize( vN ); if ( dot( n, d ) > 0.0 ) n = - n; vec3 c = mix( uInk[1] * 1.25, uInk[3], vR * vR ); gl_FragColor = vec4( lit( c, n, d, 1.0, 1.0 ) + c * 0.10, 1.0 ); }` });
  const pole = new THREE.CylinderGeometry(1, 1, 1, tier === 'low' ? 4 : 6, 1, true).translate(0, 0.5, 0), blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.55, 1.1, 0, 0, 2.4, 0, -0.55, 1.1, 0], 3)); blade.setIndex([0, 1, 2, 0, 2, 3]);
  const tree = new THREE.Group(); tree.visible = false; tree.position.y = foot; group.add(tree); let wood = null, leaves = null;
  function grow(set, breathing) {
    const depth = Math.min(set.depth, breathing ? 6 : 8, tier === 'low' ? 6 : 8), s = shoots({ ...set, depth }), g = new THREE.InstancedBufferGeometry(); g.index = pole.index; g.setAttribute('position', pole.attributes.position); const b = new THREE.InstancedInterleavedBuffer(s.lines, 9); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('iK', new THREE.InterleavedBufferAttribute(b, 1, 8)); g.instanceCount = s.n;
    const l = new THREE.InstancedBufferGeometry(); l.index = blade.index; l.setAttribute('position', blade.attributes.position); const t = new THREE.InstancedInterleavedBuffer(s.tips, 6); l.setAttribute('iP', new THREE.InterleavedBufferAttribute(t, 3, 0)); l.setAttribute('iD', new THREE.InterleavedBufferAttribute(t, 3, 3)); l.instanceCount = s.tips.length / 6; leafM.uniforms.uSize.value = 0.046 * Math.pow(0.80, depth - 1) + 0.0070;
    if (!wood) { wood = new THREE.Mesh(g, woodM); leaves = new THREE.Mesh(l, leafM); for (const m of [wood, leaves]) { m.frustumCulled = false; m.name = 'form-tree'; tree.add(m); } } else { wood.geometry.dispose(); leaves.geometry.dispose(); wood.geometry = g; leaves.geometry = l; } return s.n;
  }

  let form = plain('bulb'), now = { ...form.set }, waits = null, dirty = true, stale = true, turning = true, yaw = 0.5, pitch = 0.18, clock = 0, since = 1, breathT = 0, seenAt = [0, 0, 0], slow = 0, quick = 0, mean = 0.016, rest = 0, trial = null, made = 0, looked = false, shown = null;
  const e = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), rot = new THREE.Quaternion(), inv = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'XYZ'), ball = new THREE.Sphere(C, RADIUS * 1.05), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), out = new THREE.Vector3(), big = new THREE.Vector3();
  const redo = () => { paper(); uMap.value = rt.texture; dirty = true; };
  const compiled = new Set(), ready = (k) => { if (k === 'plant' || compiled.has(k)) return Promise.resolve(); pass.material = fieldOf(k); const was = R.getRenderTarget(); R.setRenderTarget(rt); let p; try { p = R.compileAsync ? R.compileAsync(own, flat) : null; } finally { R.setRenderTarget(was); } return Promise.resolve(p).catch(() => {}).then(() => { compiled.add(k); }); };
  function numbers() {
    if (form.breathe) { const b = form.breathe, k = 0.5 - 0.5 * Math.cos(breathT / b.secs * Math.PI * 2); now = { ...form.set, [b.k]: b.from + (b.to - b.from) * k }; if (FORMS[form.kind].set.find(f => f.k === b.k).step >= 1) now[b.k] = Math.round(now[b.k]); } else now = { ...form.set };
    if (form.kind === 'plant') grow(now, !!form.breathe); else { const n = now, u = shared.uA.value; if (form.kind === 'bulb') u.set(n.n, n.twist, 0, 0); else if (form.kind === 'julia') u.set(n.c1, n.c2, n.c3, n.c4); else u.set(n.step, n.turn, 0, 0); shared.uCut.value = n.cut || 0; }
  }
  const api = {
    group, get form() { return form; }, get now() { return now; }, get turning() { return turning; }, get stats() { return { made, level, size: size(), tier, waits: !!waits, looked, yaw }; },
    /** What is to stand there.  Another family comes when its program is ready, and the old one stays until then. */
    show(f) { const next = { ...plain(f.kind), ...f, set: { ...plain(f.kind).set, ...f.set } }; for (const k of Object.keys(next.set)) next.set[k] = hold(next.kind, k, next.set[k]); const mine = waits = {}; return ready(next.kind).then(() => { if (waits !== mine) return false; waits = null; const other = shown !== next.kind; form = next; uInk.value = (INKS[form.colour] || INKS['lapis-gold']).map(h => lin(h)); if (form.breathe) breathT = 0; if (other) { shown = form.kind; pitch = FIELD[shown]?.tilt || 0; uShow.value = 0; uGrow.value = 0; } dirty = stale = true; return true; }); },
    set(k, v) { if (!(k in form.set)) return; form.set[k] = hold(form.kind, k, v); if (form.breathe && form.breathe.k === k) form.breathe = null; dirty = stale = true; },
    breathe(b) { form.breathe = b; breathT = 0; dirty = stale = true; }, colour(c) { form.colour = c; uInk.value = (INKS[c] || INKS['lapis-gold']).map(h => lin(h)); dirty = true; }, turn(on) { turning = !!on; }, spin(a, b) { yaw += a; pitch = Math.max(-1.2, Math.min(1.2, pitch + b)); dirty = true; },
    /** Is this line of sight on the body? */
    under: (ray) => ray.ray.intersectsSphere(ball),
    warm: () => ready(form.kind),
    update(t, dt, cam) {
      if (!shown) return; const d = cam.position.distanceTo(C); fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); looked = d < FAR && d > RADIUS * 1.02 && fr.intersectsSphere(ball) && !document.hidden; const plant = form.kind === 'plant'; sheet.visible = looked && !plant && made > 0; tree.visible = looked && plant; if (!looked) return;
      clock += dt; since += dt; if (turning) { yaw += dt * SPEED; dirty = true; } if (form.breathe) { breathT += dt; dirty = true; } if (uShow.value < 1) { uShow.value = Math.min(1, uShow.value + dt / 0.7); } if (uGrow.value < 1) uGrow.value = Math.min(1, uGrow.value + dt / 3.2);
      const p = cam.position, moved = Math.abs(p.x - seenAt[0]) + Math.abs(p.y - seenAt[1]) + Math.abs(p.z - seenAt[2]) > 1e-4; rot.setFromEuler(eul.set(pitch, yaw, 0));
      if (plant) { if ((stale || form.breathe) && (since > 0.045 || !wood)) { numbers(); since = 0; stale = false; } tree.rotation.set(0, yaw, 0); uKey.value.copy(KEY); uFill.value.copy(FILL); return; }
      // slower than 24 pictures a second for a while: coarser, if that helps.  Where it does not, something else is slow, and the fine picture comes back for a minute
      mean += (Math.min(dt, 0.3) - mean) * 0.03; rest = Math.max(0, rest - dt); if (trial) { trial.t += dt; if (trial.t > 2.5) { const helped = mean < trial.was * 0.86; if (!helped) { level = trial.level; rest = 60; redo(); } trial = null; } }
      else if (mean > 0.042 && !rest && level < LEVELS.length - 1) { slow += dt; if (slow > 2.5) { trial = { was: mean, level, t: 0 }; level++; slow = 0; redo(); } } else { slow = 0; quick = mean < 0.021 && level ? quick + dt : 0; if (quick > 8) { level--; quick = 0; redo(); } }
      if (!(dirty || moved) || (since < (d > 4 ? 2 : 1) / HZ[tier] - 0.004 && !(moved && tier !== 'low' && d < 6))) return; since = 0; dirty = stale = false; seenAt = [p.x, p.y, p.z]; numbers();
      // the ray through each point of the sheet, in the body's own measure (its ball has radius 1)
      e.copy(p).sub(C); const h = RADIUS * d / Math.sqrt(d * d - RADIUS * RADIUS) * 1.02; side.crossVectors(cam.up, e).normalize(); up.crossVectors(e, side).normalize(); sheet.matrix.makeBasis(side, up, out.copy(e).normalize()); sheet.matrix.scale(big.set(h, h, 1)); sheet.matrixWorldNeedsUpdate = true;
      inv.copy(rot).invert(); shared.uEye.value.copy(e).divideScalar(RADIUS).applyQuaternion(inv); shared.uU.value.copy(side).multiplyScalar(h / RADIUS).applyQuaternion(inv); shared.uV.value.copy(up).multiplyScalar(h / RADIUS).applyQuaternion(inv); uKey.value.copy(KEY).applyQuaternion(inv); uFill.value.copy(FILL).applyQuaternion(inv); shared.uFace.value.copy(FACE).applyQuaternion(inv); shared.uPx.value = 2 * h / d / rt.width;
      const was = R.getRenderTarget(), auto = R.autoClear, sh = R.shadowMap.autoUpdate, need = R.shadowMap.needsUpdate; pass.material = fieldOf(form.kind); R.shadowMap.autoUpdate = R.shadowMap.needsUpdate = false; R.autoClear = false; R.setRenderTarget(rt); try { R.render(own, flat); } finally { R.setRenderTarget(was); R.autoClear = auto; R.shadowMap.autoUpdate = sh; R.shadowMap.needsUpdate = need; } made++;
    },
    dispose() { waits = {}; rt.dispose(); tri.dispose(); pole.dispose(); blade.dispose(); for (const m of Object.values(fields)) m.dispose(); for (const o of [sheet, wood, leaves]) { o?.geometry.dispose(); o?.material.dispose(); } woodM.dispose(); leafM.dispose(); group.removeFromParent(); },
  };
  return api;
}
