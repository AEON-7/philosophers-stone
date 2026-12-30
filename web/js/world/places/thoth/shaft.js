// THE MOON IN THE DUST between the pylons.  The light of ../common.js `pour`, with the same numbers and the same look, and three things of its own:
//   · it knows the stone it comes over.  A ray that meets the lintel of the gate ends there; without that the light went on through the wall, and where the
//     column's skin met the stone one saw it cut off in a hard round edge;
//   · over the river and the quay it thins out instead of being cut off by them, and with the light at one's back dust shows almost nothing;
//   · it is worked out once in a smaller picture without the four-fold edges of the large one, and laid over it, which costs a small part of what it did.
//     Any other eye (the river's mirror, a picture taken for a persona) works it out for itself, in fewer steps.
import { THREE, own } from '../common.js';

/** o: { radius, top, height, color, strength, comb, rays, head, headLength, fadeTop, soft, steps, mirrorSteps, scale, walls: [[lo], [hi]][] (boxes of stone in the world, where the light ends), lip: { y, z, soft } (the top edge of that stone: seen from the avenue below, what shines behind it thins out toward the edge) } */
export function moonShaft(engine, st, o) {
  const R = o.radius, H = o.height, r = engine.renderer, f1 = v => (+v).toFixed(3), vec = a => `vec3( ${a.map(f1).join(', ')} )`;
  const out = own(new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })), was = new THREE.Color();
  const u = { uC: { value: new THREE.Color(o.color) }, uK: { value: o.strength }, uRow: { value: new THREE.Vector4(0, 1, 0, 0) }, uN: { value: o.steps }, uSmall: { value: 0 }, uT: { value: out.texture }, uPx: { value: new THREE.Vector4(1, 1, 1, 1) }, uNoiseA: st.S.uniforms.uNoiseA, uTime: st.S.uniforms.uTime };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec3 vO, vC, vW; void main(){ vO = position; vC = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uC; uniform vec4 uRow, uPx; uniform sampler2D uNoiseA, uT; uniform float uTime, uK, uN, uSmall; varying vec3 vO, vC, vW;
      float stone( vec3 at, vec3 i, vec3 lo, vec3 hi ){ vec3 a = ( lo - at ) * i, b = ( hi - at ) * i, n = min( a, b ), f = max( a, b ); float x = max( n.x, max( n.y, n.z ) ), y = min( f.x, min( f.y, f.z ) ); return y > max( x, 0.0 ) ? x : 1e9; }
      vec3 light(){
        vec3 ro = vC, rd = normalize( vO - vC ); float a = max( dot( rd.xz, rd.xz ), 1e-6 ), b = dot( ro.xz, rd.xz ), q = b * b - a * ( dot( ro.xz, ro.xz ) - ${f1(R * R)} ); if ( q <= 0.0 ) return vec3( 0.0 ); q = sqrt( q );
        float dy = abs( rd.y ) < 1e-5 ? 1e-5 : rd.y, ya = - ro.y / dy, yb = ( ${f1(H)} - ro.y ) / dy, t0 = max( max( ( - b - q ) / a, min( ya, yb ) ), 0.0 ), t1 = min( ( - b + q ) / a, max( ya, yb ) );
        vec3 wd = normalize( vW - cameraPosition ); wd += 2e-5 * step( abs( wd ), vec3( 1e-5 ) ); vec3 wi = 1.0 / wd; float tw = 1e9, lip = 1.0; ${o.lip ? `if ( cameraPosition.z > ${f1(o.lip.z + 0.5)} && wd.z < -1e-3 ) { tw = ( ${f1(o.lip.z)} - cameraPosition.z ) / wd.z; lip = mix( 1.0, mix( 0.25, 1.0, smoothstep( ${f1(o.lip.y)}, ${f1(o.lip.y + o.lip.soft)}, cameraPosition.y + wd.y * tw ) ), 1.0 - smoothstep( 50.0, 68.0, cameraPosition.z ) ); }` : ''} ${o.walls.map(([lo, hi]) => `t1 = min( t1, stone( cameraPosition, wi, ${vec(lo)}, ${vec(hi)} ) );`).join(' ')} if ( t1 <= t0 ) return vec3( 0.0 );
        float n = clamp( ceil( ( t1 - t0 ) * 2.4 ), min( 10.0, uN ), uN ), dt = ( t1 - t0 ) / n, j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), acc = 0.0, back = smoothstep( -0.80, 0.12, rd.y );
        for ( float i = 0.0; i < ${f1(o.steps)}; i ++ ) { if ( i >= n ) break;
          float t = t0 + ( i + j ) * dt; vec3 p = ro + rd * t; float h = p.y / ${f1(H)}, w = mix( ${f1(R)}, ${f1(o.top)}, h ), up = dot( vec4( p, 1.0 ), uRow ); vec2 e = p.xz / w; float rr = length( e ); if ( rr > 1.0 || up < -0.1 ) continue;
          float ray = textureLod( uNoiseA, e * ${f1(0.055 * o.rays)} + vec2( 0.17, 0.43 ) + uTime * 0.0006, 0.0 ).r * 0.6 + textureLod( uNoiseA, e * ${f1(0.15 * o.rays)} + 0.7, 0.0 ).g * 0.4, dust = textureLod( uNoiseA, vec2( p.x + p.z * 0.6, p.y * 0.55 - uTime * 0.05 ) * ${(0.9 / R).toFixed(5)}, 0.0 ).r;
          float d = pow( max( 1.0 - smoothstep( 0.0, 1.0, rr ), 0.0 ), ${f1(o.soft)} ) * mix( 1.0, 0.25 + 2.1 * smoothstep( 0.38, 0.68, ray ), ${f1(o.comb)} ) * ( 0.78 + 0.44 * dust );
          d *= mix( 0.13 * smoothstep( 1.0, 17.0, up ), 1.0, back ) * smoothstep( 0.0, 2.6, up + 0.1 ) * ( 1.0 + ${f1(o.head)} * exp( ( p.y - ${f1(H)} ) / ${f1(o.headLength)} ) ) * ( t > tw ? lip : 1.0 );
          acc += d * smoothstep( 1.0, ${f1(1 - o.fadeTop)}, h ) * dt; }
        return uC * acc * uK / ${f1(1.5 * R)};
      }
      void main(){
        bool inside = dot( vC.xz, vC.xz ) < ${f1(R * R)} && vC.y > 0.0 && vC.y < ${f1(H)}; if ( inside == gl_FrontFacing ) discard; vec3 c;
        if ( uSmall > 0.5 ) { vec2 q = gl_FragCoord.xy * uPx.xy; vec2 k = uPx.zw * 0.42; c = 0.25 * ( texture( uT, q + k * vec2( 0.5, 1.0 ) ).rgb + texture( uT, q + k * vec2( -1.0, 0.5 ) ).rgb + texture( uT, q - k * vec2( 0.5, 1.0 ) ).rgb + texture( uT, q - k * vec2( -1.0, 0.5 ) ).rgb ); } else c = light();
        float n = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
        gl_FragColor = vec4( max( c + n * 0.0015, 0.0 ), 1.0 );
        #include <tonemapping_fragment>
      }` });
  // closed at both ends: one can stand in it and look along it
  const geo = new THREE.CylinderGeometry(R, R, H, 48, 1, false).translate(0, H / 2, 0), mesh = new THREE.Mesh(geo, mat), own_ = new THREE.Mesh(geo, mat), small = new THREE.Scene(); mesh.renderOrder = 10; small.add(own_); mesh.name = 'moon-shaft';
  let ready = false, drawing = false, eye = null, size = '';
  const before = (_, s, camera) => { const t = r.getRenderTarget(), big = !drawing && ready && camera === eye; u.uSmall.value = big ? 1 : 0; u.uT.value = drawing ? null : out.texture; u.uN.value = drawing ? o.steps : o.mirrorSteps; if (big) u.uPx.value.set(1 / (t ? t.width : engine.renderWidth), 1 / (t ? t.height : engine.renderHeight), 1 / out.width, 1 / out.height); mat.uniformsNeedUpdate = true; };
  mesh.onBeforeRender = own_.onBeforeRender = before;
  return { mesh, uniforms: u, material: mat,
    /** Set down: the foot of the column and its direction. */
    stand(at, up) { mesh.position.copy(at); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up); mesh.updateMatrixWorld(true); own_.position.copy(at); own_.quaternion.copy(mesh.quaternion); own_.updateMatrixWorld(true); const e = mesh.matrixWorld.elements; u.uRow.value.set(e[1], e[5], e[9], e[13]); },
    /** The small picture, before the large one is drawn.  rest: it may stay as it is if nothing but the dust has moved. */
    draw(camera, rest = false) {
      const w = Math.max(2, Math.ceil(engine.renderWidth * o.scale)), h = Math.max(2, Math.ceil(engine.renderHeight * o.scale)), k = w + 'x' + h; if (k !== size) { out.setSize(w, h); size = k; } else if (rest && ready && eye === camera) return;
      eye = camera; ready = true; const rt = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate, a = r.getClearAlpha(); r.getClearColor(was); r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false; drawing = true;
      try { r.setRenderTarget(out); r.setClearColor(0x000000, 1); r.clear(); r.render(small, camera); } finally { drawing = false; r.setRenderTarget(rt); r.setClearColor(was, a); r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = need; }
    } };
}
