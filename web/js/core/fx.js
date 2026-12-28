// Atmosphere effects: volumetric light shaft (analytic ray-cylinder march), dust motes, ground mist,
// fire, glows, aurora curtains and luminous gate veils.  All additive effects are kept below the
// bloom threshold except their hottest cores, so they never turn to mud under bloom.
import { THREE } from './engine.js';
import { softDisc } from './textures.js';

export function createFx(engine, M = null) {
  const budget = engine.tier.fx;
  const made = new Set();
  const noiseA = M ? M.noise.A : null;
  const disc = softDisc(64);
  const time = { value: 0 };
  const pxScale = { value: 1 };
  function reg(o) { made.add(o); return o; }

  const F = {
    /** Light shaft: vertical cylinder of lit dust in local space (y from 0 to height).
     *  opts: radius=3.4, height=34, color=0xffd9a0, intensity=0.5, density noise on */
    shaft(o = {}) {
      const r = o.radius ?? 3.4, h = o.height ?? 34;
      const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(o.color ?? 0xffd9a0) }, uI: { value: o.intensity ?? 0.5 }, uR: { value: r }, uH: { value: h }, uTime: time, uNoiseA: { value: noiseA },
          uTopFade: { value: o.topFade ?? 3.0 }, uBottomGlow: { value: o.bottomGlow ?? 0.6 }, uBaseK: { value: o.baseFade ?? 1.0 } },
        vertexShader: /* glsl */`
          varying vec3 vObj; varying vec3 vCam;
          void main(){ vObj = position; vCam = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
        fragmentShader: /* glsl */`
          uniform vec3 uColor; uniform float uI, uR, uH, uTime, uTopFade, uBottomGlow, uBaseK; uniform sampler2D uNoiseA;
          varying vec3 vObj; varying vec3 vCam;
          void main(){
            vec3 ro = vCam, rd = normalize( vObj - vCam );
            float c = dot( ro.xz, ro.xz ) - uR * uR;
            bool inside = c < 0.0 && ro.y > 0.0 && ro.y < uH;
            if ( inside == gl_FrontFacing ) discard;
            float a = max( dot( rd.xz, rd.xz ), 1e-6 ), b = dot( ro.xz, rd.xz );
            float disc = b * b - a * c; if ( disc <= 0.0 ) discard;
            float s = sqrt( disc ); float t0 = ( - b - s ) / a, t1 = ( - b + s ) / a;
            float ty0 = ( 0.0 - ro.y ) / rd.y, ty1 = ( uH - ro.y ) / rd.y;
            t0 = max( max( t0, min( ty0, ty1 ) ), 0.0 ); t1 = min( t1, max( ty0, ty1 ) );
            if ( t1 <= t0 ) discard;
            float acc = 0.0; const int N = 10; float dt = ( t1 - t0 ) / float( N );
            float j = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
            for ( int i = 0; i < N; i++ ){
              vec3 p = ro + rd * ( t0 + ( float( i ) + j ) * dt );
              float rr = length( p.xz ) / uR;
              float edge = 1.0 - smoothstep( 0.62, 1.0, rr );
              float ang = atan( p.z, p.x );
              float streak = texture( uNoiseA, vec2( ang * 0.32 + rr * 0.15, p.y * 0.018 - uTime * 0.004 ) ).r;
              float dust = texture( uNoiseA, vec2( p.x * 0.11 + uTime * 0.003, p.y * 0.05 + p.z * 0.11 ) ).g;
              float d = edge * ( 0.45 + 0.9 * smoothstep( 0.35, 0.75, streak ) ) * ( 0.7 + 0.6 * dust );
              d *= smoothstep( uH, uH - uTopFade, p.y ) * ( 1.0 + uBottomGlow * exp( - p.y * 0.25 ) ) * mix( uBaseK, 1.0, smoothstep( 0.0, 7.0, p.y ) );
              acc += d * dt;
            }
            vec3 col = uColor * acc * uI * 0.045;
            gl_FragColor = vec4( col, 1.0 );
            #include <tonemapping_fragment>
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      });
      const geo = new THREE.CylinderGeometry(r, r, h, 48, 1, true); geo.translate(0, h / 2, 0);
      const m = new THREE.Mesh(geo, mat); m.renderOrder = 10; m.frustumCulled = false;
      m.userData.update = () => {};
      return reg(m);
    },

    /** Dust motes drifting inside a cylinder (local space), brightest inside `beamRadius`.
     *  opts: radius=4, height=12, y0=0, count=700, beamRadius=3.2, color, size=0.03 */
    motes(o = {}) {
      const n = Math.max(16, Math.round((o.count ?? 700) * budget));
      const r = o.radius ?? 4, h = o.height ?? 12, y0 = o.y0 ?? 0;
      const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
      let s = 1234567;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * r;
        pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 1] = y0 + Math.pow(rnd(), 1.4) * h; pos[i * 3 + 2] = Math.sin(a) * rr;
        seed[i * 4] = rnd(); seed[i * 4 + 1] = rnd(); seed[i * 4 + 2] = rnd(); seed[i * 4 + 3] = rnd();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uMap: { value: disc }, uColor: { value: new THREE.Color(o.color ?? 0xffe2b0) }, uBeam: { value: o.beamRadius ?? 3.2 },
          uSize: { value: o.size ?? 0.035 }, uScale: pxScale, uH: { value: h }, uY0: { value: y0 }, uI: { value: o.intensity ?? 1.0 } },
        vertexShader: /* glsl */`
          attribute vec4 aSeed; uniform float uTime, uSize, uScale, uBeam, uH, uY0; varying float vB;
          void main(){
            vec3 p = position;
            float t = uTime * ( 0.05 + aSeed.x * 0.08 );
            p.x += sin( t * 3.1 + aSeed.y * 40.0 ) * 0.35 + sin( t * 7.3 + aSeed.z * 9.0 ) * 0.08;
            p.z += cos( t * 2.7 + aSeed.z * 40.0 ) * 0.35;
            p.y = uY0 + mod( p.y - uY0 + uTime * ( 0.04 + 0.06 * aSeed.w ) * ( aSeed.x > 0.5 ? 1.0 : -0.6 ), uH );
            float inBeam = 1.0 - smoothstep( uBeam * 0.7, uBeam * 1.05, length( p.xz ) );
            float glint = 0.35 + 0.65 * pow( 0.5 + 0.5 * sin( uTime * ( 0.6 + aSeed.y * 1.7 ) + aSeed.w * 30.0 ), 6.0 );
            float edgeY = smoothstep( 0.0, 1.5, p.y - uY0 ) * smoothstep( uH, uH - 3.0, p.y - uY0 );
            vB = ( 0.08 + inBeam ) * glint * edgeY;
            vec4 mv = modelViewMatrix * vec4( p, 1.0 );
            gl_PointSize = clamp( uSize * ( 0.6 + aSeed.z ) * uScale / - mv.z, 1.0, 9.0 );
            vB *= min( 1.0, uSize * ( 0.6 + aSeed.z ) * uScale / - mv.z );
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */`
          uniform sampler2D uMap; uniform vec3 uColor; uniform float uI; varying float vB;
          void main(){ float a = texture2D( uMap, gl_PointCoord ).a; gl_FragColor = vec4( uColor * a * vB * uI, 1.0 );
            #include <tonemapping_fragment>
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      });
      const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 11;
      pts.userData.update = () => {};
      return reg(pts);
    },

    /** Ground mist: a few horizontal sheets in an annulus, faded at grazing angles and near the camera.
     *  opts: inner=30, outer=160, y=0.25, layers=3, color, opacity=0.18 */
    mist(o = {}) {
      const grp = new THREE.Group();
      const layers = Math.max(1, Math.round((o.layers ?? 3) * Math.max(0.34, budget)));
      for (let k = 0; k < layers; k++) {
        const geo = new THREE.RingGeometry(o.inner ?? 30, o.outer ?? 160, 96, 4); geo.rotateX(-Math.PI / 2);
        const mat = new THREE.ShaderMaterial({
          uniforms: { uTime: time, uNoiseA: { value: noiseA }, uColor: { value: new THREE.Color(o.color ?? 0x8a86a8) }, uOp: { value: (o.opacity ?? 0.18) },
            uIn: { value: o.inner ?? 30 }, uOut: { value: o.outer ?? 160 }, uK: { value: k } },
          vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */`
            uniform float uTime, uOp, uIn, uOut, uK; uniform vec3 uColor; uniform sampler2D uNoiseA; varying vec3 vW;
            void main(){
              vec3 v = vW - cameraPosition; float dist = length( v );
              float graze = smoothstep( 0.02, 0.22, abs( v.y ) / dist );
              float nearF = smoothstep( 2.0, 12.0, dist );
              float r = length( vW.xz );
              float ring = smoothstep( uIn, uIn + 10.0, r ) * smoothstep( uOut, uOut - 40.0, r );
              vec2 uv = vW.xz * 0.006 + vec2( uTime * 0.004 * ( 1.0 + uK ), uTime * 0.002 ) + uK * 0.37;
              float n = texture2D( uNoiseA, uv ).r * 0.6 + texture2D( uNoiseA, uv * 3.1 - uTime * 0.003 ).g * 0.4;
              float a = smoothstep( 0.4, 0.8, n ) * ring * graze * nearF * uOp;
              gl_FragColor = vec4( uColor, a );
              #include <tonemapping_fragment>
            }`,
          transparent: true, depthWrite: false, fog: false,
        });
        const m = new THREE.Mesh(geo, mat); m.position.y = (o.y ?? 0.25) + k * 0.35; m.renderOrder = 5;
        grp.add(m);
      }
      grp.userData.update = () => {};
      return reg(grp);
    },

    /** Fire: camera-facing flame with scrolling noise plus rising embers.  opts: size=1, color */
    fire(o = {}) {
      const s = o.size ?? 1, grp = new THREE.Group();
      const geo = new THREE.PlaneGeometry(1, 1.6, 1, 1); geo.translate(0, 0.8, 0);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uNoiseA: { value: noiseA }, uSeed: { value: (made.size * 0.137) % 1 }, uI: { value: o.intensity ?? 1 } },
        vertexShader: /* glsl */`
          varying vec2 vUv;
          void main(){ vUv = uv;
            vec3 c = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
            vec3 toCam = normalize( vec3( cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z ) );
            vec3 right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), toCam ) );
            float sc = length( modelMatrix[0].xyz );
            vec3 w = c + right * position.x * sc + vec3( 0.0, position.y * sc, 0.0 );
            gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ); }`,
        fragmentShader: /* glsl */`
          uniform float uTime, uSeed, uI; uniform sampler2D uNoiseA; varying vec2 vUv;
          void main(){
            float x = vUv.x * 2.0 - 1.0, y = vUv.y;
            float n1 = texture2D( uNoiseA, vec2( x * 0.25 + uSeed, y * 0.35 - uTime * 0.55 ) ).r;
            float n2 = texture2D( uNoiseA, vec2( x * 0.6 - uSeed, y * 0.8 - uTime * 1.1 ) ).g;
            float w = mix( 0.75, 0.05, pow( y, 0.8 ) );
            float shape = 1.0 - abs( x + ( n1 - 0.5 ) * 0.6 * y ) / w;
            float f = clamp( shape * 1.4 + ( n2 - 0.5 ) * 1.2 - y * 0.55, 0.0, 1.0 );
            f *= smoothstep( 0.0, 0.08, y );
            vec3 col = mix( vec3( 1.0, 0.25, 0.04 ), vec3( 1.0, 0.62, 0.22 ), smoothstep( 0.15, 0.6, f ) );
            col = mix( col, vec3( 1.0, 0.92, 0.7 ), smoothstep( 0.75, 1.0, f ) );
            gl_FragColor = vec4( col * f * f * 4.0 * uI, 1.0 );
            #include <tonemapping_fragment>
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      });
      const flame = new THREE.Mesh(geo, mat); flame.scale.setScalar(s); flame.renderOrder = 12; flame.frustumCulled = false;
      grp.add(flame);
      const glow = F.glow({ color: 0xff8a3a, size: 3.2 * s, intensity: 0.35 }); glow.position.y = 0.5 * s; grp.add(glow);
      const em = F.motes({ radius: 0.35 * s, height: 3.5 * s, count: 40, beamRadius: 10, color: 0xff9a50, size: 0.05 * s, intensity: 2.2 });
      grp.add(em); made.delete(em);
      grp.userData.update = () => {};
      return reg(grp);
    },

    /** Soft additive halo sprite.  opts: color, size=2, intensity=1 */
    glow(o = {}) {
      const col = new THREE.Color(o.color ?? 0xffd9a0).multiplyScalar(o.intensity ?? 1);
      const sm = new THREE.SpriteMaterial({ map: disc, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
      const sp = new THREE.Sprite(sm); sp.scale.setScalar(o.size ?? 2); sp.renderOrder = 9;
      sp.userData.update = () => {};
      return reg(sp);
    },

    /** Aurora curtains: a ring of tall additive ribbons far away (for the dream state).  opts: radius=700, height=260, intensity=0 */
    aurora(o = {}) {
      const R = o.radius ?? 700, Hh = o.height ?? 260;
      const geo = new THREE.CylinderGeometry(R, R, Hh, 128, 1, true); geo.translate(0, Hh / 2 + (o.y ?? 60), 0);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uNoiseA: { value: noiseA }, uI: { value: o.intensity ?? 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: /* glsl */`
          uniform float uTime, uI; uniform sampler2D uNoiseA; varying vec2 vUv;
          void main(){
            float c = texture2D( uNoiseA, vec2( vUv.x * 3.0 + uTime * 0.003, 0.3 ) ).r;
            float rays = texture2D( uNoiseA, vec2( vUv.x * 40.0 + c * 3.0, 0.7 + uTime * 0.01 ) ).g;
            float band = smoothstep( 0.0, 0.25, vUv.y ) * smoothstep( 1.0, 0.35 + c * 0.3, vUv.y ) * smoothstep( 0.45, 0.7, c );
            vec3 col = mix( vec3( 0.15, 1.0, 0.6 ), vec3( 0.7, 0.3, 1.0 ), vUv.y );
            gl_FragColor = vec4( col * band * ( 0.4 + rays ) * uI * 0.5, 1.0 );
            #include <tonemapping_fragment>
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false,
      });
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = -900;
      m.userData.update = (t, dt, cam) => { if (cam) { m.position.x = cam.position.x; m.position.z = cam.position.z; } };
      m.userData.setIntensity = k => { mat.uniforms.uI.value = k; m.visible = k > 0.001; };
      m.visible = (o.intensity ?? 0) > 0.001;
      return reg(m);
    },

    /** Luminous veil for portals: a shimmering vertical sheet.  opts: width=6, height=9, hue=0.6, intensity=1 */
    veil(o = {}) {
      const W = o.width ?? 6, Hh = o.height ?? 9;
      const geo = new THREE.PlaneGeometry(W, Hh); geo.translate(0, Hh / 2, 0);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uNoiseA: { value: noiseA }, uCol: { value: new THREE.Color().setHSL(o.hue ?? 0.6, 0.7, 0.6) }, uI: { value: o.intensity ?? 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: /* glsl */`
          uniform float uTime, uI; uniform vec3 uCol; uniform sampler2D uNoiseA; varying vec2 vUv;
          void main(){
            float n = texture2D( uNoiseA, vec2( vUv.x * 0.6, vUv.y * 0.4 - uTime * 0.02 ) ).r;
            float m = texture2D( uNoiseA, vec2( vUv.x * 2.0 + n, vUv.y * 0.2 + uTime * 0.01 ) ).g;
            float edge = smoothstep( 0.0, 0.12, vUv.x ) * smoothstep( 1.0, 0.88, vUv.x ) * smoothstep( 1.0, 0.85, vUv.y );
            float a = ( 0.25 + 0.75 * smoothstep( 0.35, 0.8, m ) ) * edge * ( 0.6 + 0.4 * ( 1.0 - vUv.y ) );
            gl_FragColor = vec4( uCol * a * uI * 0.55, 1.0 );
            #include <tonemapping_fragment>
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      });
      const m = new THREE.Mesh(geo, mat); m.renderOrder = 8;
      m.userData.update = () => {};
      return reg(m);
    },

    /** Stop ticking every effect under `root` (the realm manager calls this when a realm is left). */
    forget(root) { for (const o of made) { let p = o; while (p && p !== root) p = p.parent; if (p === root) made.delete(o); } },
    update(t, dt, camera) {
      time.value = t;
      const h = engine.renderHeight || engine.renderer.domElement.height || 900;
      pxScale.value = h * 0.5 / Math.tan(THREE.MathUtils.degToRad((camera?.fov ?? 60) / 2));
      for (const o of made) o.userData.update && o.userData.update(t, dt, camera);
    },
    budget,
  };
  return F;
}
