// LIGHT ONE CAN SEE.  Up to two parallel lights (a sun in a gate, blades from high windows, a moon behind a lattice) drawn in the dust of
// a hall, with every shadow in it.  Each light keeps one picture of what it reaches (drawn once); each frame the eye's own depth is drawn at
// half size and the ray to every pixel is walked, asking the light at each step.  Used by Thoth's halls and by Celina's palace.
//   const air = createAir(engine, stage, { lights: [{ dir, color, at, half, halfY, far, size, g }], box: [min, max], steps, density, ambient });
//   scene.add(air.mesh);  air.prepare(scene) once when all stands;  air.render(camera, scene) every frame before the picture.
import { THREE } from '../../core/engine.js';
import { own } from './common.js';

const FULL = 'varying vec2 vU; void main(){ vU = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
const depthTarget = (w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); return t; };

export function createAir(engine, stage, o) {
  const r = engine.renderer, L = o.lights, N = L.length, black = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, colorWrite: false }), scaleOf = o.scale ?? 0.5;
  const cams = L.map(l => { const d = l.dir.clone().normalize(), c = new THREE.OrthographicCamera(-l.half, l.half, l.halfY ?? l.half, -(l.halfY ?? l.half), 0.5, l.far ?? 100); const at = new THREE.Vector3(...l.at); c.position.copy(at).addScaledVector(d, (l.far ?? 100) * 0.5); if (Math.abs(d.y) > 0.95) c.up.set(0, 0, 1); c.lookAt(at); c.updateMatrixWorld(); c.updateProjectionMatrix(); return c; });
  const maps = L.map(l => { const s = Math.min(l.size ?? 2048, engine.tier.shadows * 2 || 1024); return depthTarget(s, Math.round(s * (l.halfY ?? l.half) / l.half)); });
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const eye = depthTarget(2, 2), out = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const u = { uD: { value: eye.depthTexture }, uInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3(...o.box[0]) }, uB: { value: new THREE.Vector3(...o.box[1]) }, uDens: { value: o.density ?? 0.02 }, uAmb: { value: new THREE.Color(o.ambient ?? 0) }, uNoiseA: stage.S.uniforms.uNoiseA, uTime: stage.S.uniforms.uTime, uNS: { value: o.grainScale ?? 0.02 } };
  L.forEach((l, i) => { u['uM' + i] = { value: maps[i].depthTexture }; u['uP' + i] = { value: bias.clone().multiply(cams[i].projectionMatrix).multiply(cams[i].matrixWorldInverse) }; u['uC' + i] = { value: new THREE.Color(l.color).multiplyScalar(l.k ?? 1) }; u['uS' + i] = { value: l.dir.clone().normalize() }; u['uG' + i] = { value: l.g ?? 0.5 }; });
  const march = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: FULL, fragmentShader: `
    precision highp float; varying vec2 vU; uniform sampler2D uD, uNoiseA; uniform mat4 uInv; uniform vec3 uEye, uA, uB, uAmb; uniform float uDens, uTime, uNS;
    ${L.map((l, i) => `uniform highp sampler2D uM${i}; uniform mat4 uP${i}; uniform vec3 uC${i}, uS${i}; uniform float uG${i};`).join('\n')}
    float phase( float c, float g ){ return ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * c, 1.5 ); }
    ${o.pars || ''}
    void main(){
      float z = texture2D( uD, vU ).r; vec4 q = uInv * vec4( vU * 2.0 - 1.0, z * 2.0 - 1.0, 1.0 ); vec3 e = q.xyz / q.w - uEye; float far = length( e ); vec3 d = e / far;
      vec3 i0 = ( uA - uEye ) / d, i1 = ( uB - uEye ) / d, lo = min( i0, i1 ), hi = max( i0, i1 ); float t0 = max( max( lo.x, max( lo.y, lo.z ) ), 0.0 ), t1 = min( min( hi.x, min( hi.y, hi.z ) ), far );
      if ( t1 <= t0 ) { gl_FragColor = vec4( 0.0 ); return; }
      vec2 px = floor( gl_FragCoord.xy ); float j = mod( px.x, 4.0 ) + 4.0 * mod( px.y, 4.0 ), n = ${(o.steps ?? 48).toFixed(1)}, dt = ( t1 - t0 ) / n; j = fract( j * 0.4375 + 0.03125 );
      vec3 sum = vec3( 0.0 ); float ph[2]; ph[0] = phase( dot( d, uS0 ), uG0 ); ${N > 1 ? 'ph[1] = phase( dot( d, uS1 ), uG1 );' : ''}
      for ( float i = 0.0; i < n; i++ ) {
        vec3 p = uEye + d * ( t0 + ( i + j ) * dt ); float dens = uDens * ( 0.55 + 0.9 * texture( uNoiseA, vec2( p.x + p.z * 0.4, p.y * 1.3 - uTime * 0.02 ) * uNS + p.z * uNS * 0.6 ).r ); vec3 l = uAmb;
        ${L.map((l, i) => `{ vec3 m = ( uP${i} * vec4( p, 1.0 ) ).xyz; float s = 1.0; if ( m.x > 0.0 && m.x < 1.0 && m.y > 0.0 && m.y < 1.0 ) s = step( m.z - 0.0008, texture2D( uM${i}, m.xy ).r ); ${l.shape || ''} l += uC${i} * ph[${i}] * s; }`).join('\n')}
        sum += l * dens * dt * exp( - ( t0 + i * dt ) * ${(o.fade ?? 0.004).toFixed(4)} );
      }
      gl_FragColor = vec4( sum, 1.0 );
    }` });
  const qs = new THREE.Scene(), qc = new THREE.Camera(), qm = new THREE.Mesh(tri(), march); qm.frustumCulled = false; qs.add(qm);
  const show = new THREE.ShaderMaterial({ uniforms: { uT: { value: out.texture }, uD: { value: eye.depthTexture }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() } }, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false, vertexShader: FULL, fragmentShader: `
    varying vec2 vU; uniform sampler2D uT, uD; uniform vec2 uPx, uNF; float lin( float z ){ return uNF.x * uNF.y / ( uNF.y - z * ( uNF.y - uNF.x ) ); }
    void main(){ vec3 c = vec3( 0.0 ); float w = 0.0, d = lin( texture2D( uD, vU ).r );
      for ( int y = -2; y < 2; y++ ) for ( int x = -2; x < 2; x++ ) { vec2 k = vU + ( vec2( float( x ), float( y ) ) + 0.5 ) * uPx; float g = exp( - abs( lin( texture2D( uD, k ).r ) - d ) * 3.0 / ( 0.3 + d * 0.08 ) ) + 0.001; c += texture2D( uT, k ).rgb * g; w += g; }
      gl_FragColor = vec4( c / w, 1.0 );
      #include <tonemapping_fragment>
    }` });
  own(eye, out, march, black, qm.geometry, ...maps);
  const mesh = new THREE.Mesh(tri(), show); mesh.frustumCulled = false; mesh.renderOrder = o.order ?? 9; mesh.userData.noAir = true;
  const blocks = m => m.isMesh && !m.userData.noAir && ![].concat(m.material).some(k => k.transparent || k.isShaderMaterial);
  function solid(scene, cam, target, light) {                                       // only what stops light, in one plain colour
    const off = []; scene.traverse(m => { if ((m.isMesh || m.isPoints || m.isSprite || m.isLine) && m.visible && !(blocks(m) && (!light || (m.castShadow && !m.userData.noBeam)))) { m.visible = false; off.push(m); } });
    const was = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate, bg = scene.background; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; scene.overrideMaterial = black;
    r.setRenderTarget(target); r.clear(); r.render(scene, cam); r.setRenderTarget(was); scene.overrideMaterial = null; r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = need; off.forEach(m => { m.visible = true; });
  }
  const sz = new THREE.Vector2();
  return { mesh, uniforms: u, lights: cams,
    prepare(scene) { cams.forEach((c, i) => solid(scene, c, maps[i], true)); },
    render(camera, scene) {
      r.getDrawingBufferSize(sz); const w = Math.max(2, Math.floor(sz.x * scaleOf)), h = Math.max(2, Math.floor(sz.y * scaleOf)); if (out.width !== w || out.height !== h) { out.setSize(w, h); eye.setSize(w, h); }
      camera.updateMatrixWorld(); solid(scene, camera, eye); u.uInv.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert(); u.uEye.value.setFromMatrixPosition(camera.matrixWorld); show.uniforms.uPx.value.set(1 / w, 1 / h); show.uniforms.uNF.value.set(camera.near, camera.far);
      const was = r.getRenderTarget(); r.setRenderTarget(out); r.render(qs, qc); r.setRenderTarget(was);
    } };
}
