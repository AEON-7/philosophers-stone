// The dust of the cave, lit: up to two lamps (the fire behind; the cold sky in the cleft) with every shadow in them.  The method of another realm, for
// lamps that stand somewhere instead of a far sun: each keeps one picture of what it reaches, and each pixel's ray is walked through the hall.
//   createDust(engine, { noise, lights: [{ at, to, angle, color, k, size, near, far, soft, mask }], box: [min, max], steps, density, solids })
// mask: a picture the lamp shines through (shades.js).  solids: the meshes light and eye are stopped by; they are drawn from a scene of their own, so nothing is hidden and shown again.
import { THREE, own } from '../common.js';
const FULL = 'varying vec2 vU; void main(){ vU = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
const target = (w, h) => { const t = own(new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); return t; };
export function createDust(engine, o) {
  const r = engine.renderer, L = o.lights, black = own(new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, colorWrite: false })), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const cams = L.map(l => { const c = new THREE.PerspectiveCamera(l.angle * 360 / Math.PI, 1, l.near ?? 1, l.far ?? 60); c.position.copy(l.at); if (Math.abs(l.to.clone().sub(l.at).normalize().y) > 0.95) c.up.set(0, 0, 1); c.lookAt(l.to); c.updateMatrixWorld(); c.updateProjectionMatrix(); return c; });
  const maps = L.map(l => target(l.size ?? 2048, l.size ?? 2048)), eye = target(2, 2), out = own(new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false })), dark = new THREE.Scene(); for (const m of o.solids) { const c = new THREE.Mesh(m.geometry, black); c.matrixAutoUpdate = false; m.updateWorldMatrix(true, false); c.matrix.copy(m.matrixWorld); c.matrixWorldNeedsUpdate = true; dark.add(c); }
  const u = { uD: { value: eye.depthTexture }, uInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3(...o.box[0]) }, uB: { value: new THREE.Vector3(...o.box[1]) }, uDens: { value: o.density ?? 0.02 }, uNoiseA: { value: o.noise }, uTime: { value: 0 } };
  L.forEach((l, i) => { u['uM' + i] = { value: maps[i].depthTexture }; u['uP' + i] = { value: bias.clone().multiply(cams[i].projectionMatrix).multiply(cams[i].matrixWorldInverse) }; u['uC' + i] = { value: new THREE.Color(l.color).multiplyScalar(l.k) }; u['uL' + i] = { value: l.at.clone() }; if (l.mask) u['uG' + i] = { value: l.mask }; });
  const march = own(new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: FULL, fragmentShader: `precision highp float; varying vec2 vU; uniform sampler2D uD, uNoiseA; uniform mat4 uInv; uniform vec3 uEye, uA, uB; uniform float uDens, uTime;
    ${L.map((l, i) => `uniform highp sampler2D uM${i}; uniform mat4 uP${i}; uniform vec3 uC${i}, uL${i};${l.mask ? ` uniform sampler2D uG${i};` : ''}`).join('\n')}
    void main(){ float z = texture2D( uD, vU ).r; vec4 q = uInv * vec4( vU * 2.0 - 1.0, z * 2.0 - 1.0, 1.0 ); vec3 e = q.xyz / q.w - uEye; float far = length( e ); vec3 d = e / far;
      vec3 i0 = ( uA - uEye ) / d, i1 = ( uB - uEye ) / d, lo = min( i0, i1 ), hi = max( i0, i1 ); float t0 = max( max( lo.x, max( lo.y, lo.z ) ), 0.0 ), t1 = min( min( hi.x, min( hi.y, hi.z ) ), far ); if ( t1 <= t0 ) { gl_FragColor = vec4( 0.0 ); return; }
      vec2 px = floor( gl_FragCoord.xy ); float j = fract( ( mod( px.x, 4.0 ) + 4.0 * mod( px.y, 4.0 ) ) * 0.4375 + 0.03125 ), n = ${(o.steps ?? 64).toFixed(1)}, dt = ( t1 - t0 ) / n; vec3 sum = vec3( 0.0 );
      for ( float i = 0.0; i < n; i++ ) { vec3 p = uEye + d * ( t0 + ( i + j ) * dt ); vec3 lit = vec3( 0.0 );
        ${L.map((l, i) => `{ vec4 h = uP${i} * vec4( p, 1.0 ); vec3 m = h.xyz / h.w; float rr = length( m.xy - 0.5 ) * 2.0; if ( h.w > 0.0 && rr < 1.0 ) { float s = step( m.z - 0.00004, textureLod( uM${i}, m.xy, 0.0 ).r )${l.mask ? ` * textureLod( uG${i}, m.xy, 0.0 ).r` : ''}; vec3 w = p - uL${i}; lit += uC${i} * s * smoothstep( 1.0, ${(l.soft ?? 0.5).toFixed(2)}, rr ) ${l.flat ? '' : '* 100.0 / ( 60.0 + dot( w, w ) )'}; } }`).join('\n')}
        if ( lit.r + lit.b > 0.0 ) { float a = textureLod( uNoiseA, vec2( p.x + p.z * 0.4, p.y * 1.2 - uTime * 0.02 ) * 0.035 + p.z * 0.02, 0.0 ).r * 0.65 + textureLod( uNoiseA, vec2( p.x - p.z * 0.5, p.y * 1.4 ) * 0.11, 0.0 ).g * 0.35; sum += lit * uDens * ( 0.25 + 1.5 * smoothstep( 0.25, 0.8, a ) ) * dt; } }
      gl_FragColor = vec4( sum, 1.0 ); }` }));
  const qs = new THREE.Scene(), qc = new THREE.Camera(), qm = new THREE.Mesh(own(tri()), march); qm.frustumCulled = false; qs.add(qm);
  const LIN = 'varying vec2 vU; uniform sampler2D uT, uD; uniform vec2 uPx, uNF; float lin( float z ){ return uNF.x * uNF.y / ( uNF.y - z * ( uNF.y - uNF.x ) ); }', gather = (lo, off) => `vec3 c = vec3( 0.0 ); float w = 0.0, d = lin( texture2D( uD, vU ).r ); for ( int y = ${lo}; y < ${-lo}; y++ ) for ( int x = ${lo}; x < ${-lo}; x++ ) { vec2 k = vU + ( vec2( float( x ), float( y ) ) + ${off} ) * uPx; float g = exp( - abs( lin( texture2D( uD, k ).r ) - d ) * 4.0 / ( 0.15 + d * 0.04 ) ) + 0.001; c += texture2D( uT, k ).rgb * g; w += g; }`;
  // the sixteen offsets of the march are smoothed away at half size; what lies over the picture then needs only the four nearest
  const even = own(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })), px = { value: new THREE.Vector2() }, nf = { value: new THREE.Vector2() };
  const blur = own(new THREE.ShaderMaterial({ uniforms: { uT: { value: out.texture }, uD: { value: eye.depthTexture }, uPx: px, uNF: nf }, depthTest: false, depthWrite: false, vertexShader: FULL, fragmentShader: `${LIN} void main(){ ${gather(-2, '0.0')} gl_FragColor = vec4( c / w, 1.0 ); }` }));
  const show = new THREE.ShaderMaterial({ uniforms: { uT: { value: even.texture }, uD: { value: eye.depthTexture }, uPx: px, uNF: nf }, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false, vertexShader: FULL, fragmentShader: `${LIN} void main(){ ${gather(-1, '0.5')} gl_FragColor = vec4( c / w, 1.0 );\n#include <tonemapping_fragment>\n}` });
  const mesh = new THREE.Mesh(tri(), show); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.userData.noAir = true; const sz = new THREE.Vector2();
  function solid(cam, to) { const was = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.setRenderTarget(to); r.clear(); r.render(dark, cam); r.setRenderTarget(was); r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = need; }
  return { mesh, uniforms: u, prepare() { cams.forEach((c, i) => solid(c, maps[i])); },
    render(camera, t = 0) { u.uTime.value = t; r.getDrawingBufferSize(sz); const w = Math.max(2, sz.x >> 1), h = Math.max(2, sz.y >> 1); if (out.width !== w || out.height !== h) { out.setSize(w, h); even.setSize(w, h); eye.setSize(w, h); } camera.updateMatrixWorld(); solid(camera, eye); u.uInv.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert(); u.uEye.value.setFromMatrixPosition(camera.matrixWorld); px.value.set(1 / w, 1 / h); nf.value.set(camera.near, camera.far); const was = r.getRenderTarget(); qm.material = march; r.setRenderTarget(out); r.render(qs, qc); qm.material = blur; r.setRenderTarget(even); r.render(qs, qc); r.setRenderTarget(was); } };
}

/** THE DAZZLE: what the eye does when it comes out of the dark, or steps toward the light: everything goes to a warm white and slowly comes back.  k 0..1 */
export function createDazzle(color = 0xffe9cf) {
  const u = { uK: { value: 0 }, uC: { value: new THREE.Color(color) } }, m = new THREE.Mesh(tri(), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, fog: false, vertexShader: 'uniform float uK; varying vec2 vU; void main(){ vU = position.xy; gl_Position = vec4( position.xy, uK > 0.001 ? 0.0 : 9.0, 1.0 ); }',
    fragmentShader: 'uniform float uK; uniform vec3 uC; varying vec2 vU; void main(){ float e = clamp( uK * ( 1.25 - 0.45 * length( vU * vec2( 0.9, 0.7 ) - vec2( 0.0, 0.1 ) ) ) , 0.0, 1.0 ); gl_FragColor = vec4( uC * ( 1.0 + 1.5 * uK ), e ); }' }));
  m.frustumCulled = false; m.renderOrder = 999; m.userData.soft = true; return { mesh: m, set(k) { u.uK.value = k; } };
}

/** THE VEIL OF A GATE: light standing in the opening like morning mist, brightest at its heart, gone soft at the stone.  Two slow drifts, no grain.  Origin: the middle of the sill. */
export function createVeil(M, { w = 2.2, h = 3.4, heart = 0xffd9a8, rim = 0x7a4a30, k = 1 } = {}) {
  const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 24), new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: { value: M.noise.A }, uTime: M.uniforms.uTime, uH: { value: new THREE.Color(heart) }, uR: { value: new THREE.Color(rim) }, uS: { value: new THREE.Vector3(r, h, k) } },
    vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uH, uR, uS; varying vec2 vQ;
      void main(){ float top = uS.y - uS.x, d = uS.x - ( vQ.y > top ? length( vQ - vec2( 0.0, top ) ) : abs( vQ.x ) ), e = smoothstep( 0.0, uS.x * 0.95, d );
        float a = textureLod( uNoiseA, vQ * vec2( 0.050, 0.022 ) + vec2( 0.13, 0.31 - uTime * 0.0016 ), 3.0 ).r, b = textureLod( uNoiseA, vQ * vec2( 0.085, 0.034 ) + vec2( 0.61 + uTime * 0.0011, 0.07 ), 3.0 ).g, n = ( a + b - 1.0 );
        float g = e * mix( 1.0, 0.62, smoothstep( uS.y * 0.25, uS.y, vQ.y ) ) * mix( 0.72, 1.0, smoothstep( 0.0, 0.7, vQ.y ) );
        vec3 c = mix( uR * 0.55, uH, clamp( g + 0.22 * n, 0.0, 1.0 ) ) * ( 0.55 + 0.60 * g ) * uS.z; gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
      }` })); m.userData.soft = true; return m;
}

/** SOFT LAMPS for lampLight: light given back by walls has no highlight, so it costs a tenth of a whole lamp.
 *  groups: [[condition in GLSL, or '', [[at, rgb, reach, factor in GLSL?], ...]], ...] */
export function soft(groups) {
  const n = v => v.map(x => (+x).toFixed(3)).join(', ');
  return `{ vec3 nG = inverseTransformDirection( geometryNormal, viewMatrix ), sG = vec3( 0.0 ), dG; float qG, fG;
    ${groups.map(([when, list]) => `${when ? `if ( ${when} ) ` : ''}{ ${list.map(([at, c, reach, k]) => `dG = vec3( ${n(at)} ) - P; qG = dot( dG, dG ); fG = max( 0.0, 1.0 - qG * qG * ${(1 / reach ** 4).toExponential(5)} ); sG += vec3( ${n(c)} ) * ( fG * fG * max( 0.0, dot( nG, dG ) ) / ( ( qG + 0.05 ) * sqrt( qG + 0.05 ) )${k ? ` * ${k}` : ''} );`).join(' ')} }`).join('\n    ')}
    reflectedLight.directDiffuse += sG * BRDF_Lambert( material.diffuseColor ); }`;
}
