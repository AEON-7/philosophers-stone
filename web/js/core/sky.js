// Procedural sky: gradient dome with a warm horizon band toward the sun, thin lit strata,
// stars on a slowly turning celestial sphere, a faint galactic band, a moon with halo, and an
// aurora for the dream state.  Also builds the PMREM environment from itself.
import { THREE } from './engine.js';

const PRESETS = {
  //          zenith     mid        horizon    fog        key        fill       moon       sunEl  sunAz(deg, 0 = +X, CCW toward -Z)
  bluehour: { zenith: 0x0a0e2a, mid: 0x3b2f5c, horizon: 0xe2a86b, fog: 0x3a3a5e, key: 0xffd9a0, fill: 0x2a3a6a, rim: 0x9fb4ff, sunEl: 13, sunAz: 205, aurora: 0, intensity: 1.0 },
  ember:    { zenith: 0x140a16, mid: 0x4a1f24, horizon: 0xff8a4a, fog: 0x5a2e2a, key: 0xffb070, fill: 0x3a2030, rim: 0xffb0a0, sunEl: 8, sunAz: 165, aurora: 0, intensity: 1.0 },
  velvet:   { zenith: 0x120818, mid: 0x3a1438, horizon: 0xc86a7a, fog: 0x4a2440, key: 0xffc8b0, fill: 0x3a2048, rim: 0xd0a0ff, sunEl: 15, sunAz: 150, aurora: 0, intensity: 0.9 },
  abyss:    { zenith: 0x020a10, mid: 0x0a2a33, horizon: 0x2a8a8a, fog: 0x0e2a30, key: 0xa0e0ff, fill: 0x0a2a3a, rim: 0x60ffe0, sunEl: 30, sunAz: 120, aurora: 0, intensity: 0.8 },
  dream:    { zenith: 0x0c0620, mid: 0x3a1d6a, horizon: 0xb07ad8, fog: 0x3a2c5c, key: 0xe0c0ff, fill: 0x3a2a7a, rim: 0xb0a0ff, sunEl: 25, sunAz: 158, aurora: 1, intensity: 1.0 },
};

const VERT = /* glsl */`
varying vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = p.xyww; }`;

const FRAG = /* glsl */`
uniform vec3 uZenith, uMid, uHorizon, uFog, uFogSun, uSunDir, uSunCol, uMoonDir;
uniform float uTime, uIntensity, uAurora, uStars, uEnvPass, uPole;
uniform mat3 uCel; uniform sampler2D uNoiseA;
varying vec3 vDir;
float h31( vec3 p ){ p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 h33( vec3 p ){ p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float stars( vec3 d, float scale, float thr ){
  vec3 p = d * scale; vec3 id = floor( p ); vec3 f = fract( p );
  vec3 o = h33( id ); float r = h31( id + 7.7 );
  float on = step( thr, r );
  float dist = length( f - ( 0.25 + 0.5 * o ) );
  float tw = 0.75 + 0.25 * sin( uTime * ( 1.0 + 3.0 * o.x ) + o.y * 40.0 );
  float px = fwidth( p.x + p.y + p.z ) * 0.6 + 0.02;
  return on * ( 1.0 - smoothstep( 0.0, px * 1.4, dist ) ) * mix( 0.3, 1.6, pow( max( r - thr, 0.0 ) / ( 1.0 - thr ), 2.0 ) ) * tw;
}
void main(){
  vec3 d = normalize( vDir );
  float h = d.y;
  vec2 az = normalize( d.xz + 1e-5 ); vec2 saz = normalize( uSunDir.xz + 1e-5 );
  float toSun = clamp( dot( az, saz ) * 0.5 + 0.5, 0.0, 1.0 );
  // gradient: horizon -> mid -> zenith
  vec3 c = mix( uHorizon * mix( 0.45, 1.0, pow( toSun, 2.0 ) ), uMid, smoothstep( 0.0, 0.28, h ) );
  c = mix( c, uZenith, smoothstep( 0.2, 0.95, h ) );
  // warm glow hugging the horizon, much stronger toward the sun's azimuth
  float band = exp( - max( h, 0.0 ) * 11.0 );
  c += uHorizon * band * ( 0.15 + 1.1 * pow( toSun, 4.0 ) );
  // cool counter-glow (earth shadow belt) opposite the sun
  c = mix( c, uMid * 0.8, exp( - max( h, 0.0 ) * 6.0 ) * pow( 1.0 - toSun, 3.0 ) * 0.5 );
  // thin strata, lit warm from beneath toward the sun
  vec2 cuv = d.xz / ( max( h, 0.0 ) + 0.09 ) * 0.06;
  float cn = texture( uNoiseA, cuv * vec2( 1.0, 3.5 ) + vec2( 0.13, 0.31 ) ).r * 0.65 + texture( uNoiseA, cuv * vec2( 3.0, 9.0 ) ).g * 0.35;
  float cl = smoothstep( 0.52, 0.75, cn ) * smoothstep( 0.0, 0.04, h ) * smoothstep( 0.32, 0.06, h );
  vec3 cloudC = mix( uMid * 0.55, uHorizon * 1.3, pow( toSun, 3.0 ) * 0.9 + 0.1 );
  c = mix( c, cloudC, cl * 0.75 );
  // night sky: stars + galactic band (on the celestial sphere), fading into the horizon glow
  vec3 cd = uCel * d;
  float vis = smoothstep( 0.04, 0.45, h ) * ( 1.0 - cl ) * uStars;
  float s = stars( cd, 150.0, 0.982 ) + stars( cd, 310.0, 0.988 ) * 0.6;
  vec3 starC = mix( vec3( 0.75, 0.82, 1.0 ), vec3( 1.0, 0.85, 0.65 ), h31( floor( cd * 150.0 ) + 3.0 ) );
  float gal = exp( - pow( abs( dot( cd, normalize( vec3( 0.3, 0.2, 0.93 ) ) ) ) * 4.5, 2.0 ) );
  float galN = texture( uNoiseA, vec2( atan( cd.z, cd.x ) * ( 3.0 / 6.2831853 ), cd.y * 0.9 ) ).r;
  if ( uPole > 0.0 && cd.y > 0.70 ) galN = mix( galN, texture( uNoiseA, cd.xz * 0.46 + 0.21 ).r, smoothstep( 0.70, 0.90, cd.y ) * uPole ); // round the pole of the heavens all degrees meet: there the band is taken flat, or it breaks into spokes
  c += ( starC * s * 1.4 * ( 1.0 - uEnvPass ) + vec3( 0.55, 0.5, 0.75 ) * gal * smoothstep( 0.35, 0.8, galN ) * 0.07 ) * vis;
  // moon: disc with soft limb and maria, wide halo
  float md = acos( clamp( dot( d, uMoonDir ), -1.0, 1.0 ) );
  float R = 0.014;
  vec3 mt = normalize( cross( uMoonDir, vec3( 0.0, 1.0, 0.0 ) ) ); vec3 mb = cross( mt, uMoonDir );
  vec2 mq = vec2( dot( d - uMoonDir, mt ), dot( d - uMoonDir, mb ) ) / R;
  float maria = texture( uNoiseA, mq * 0.18 + 0.4 ).r;
  float disc = 1.0 - smoothstep( R * 0.92, R, md );
  vec3 moonC = vec3( 1.0, 0.96, 0.9 ) * mix( 0.62, 1.0, smoothstep( 0.35, 0.65, maria ) ) * ( 0.75 + 0.25 * sqrt( max( 0.0, 1.0 - dot( mq, mq ) ) ) );
  c = mix( c, moonC * 6.0, disc * smoothstep( -0.02, 0.02, h ) );
  c += vec3( 0.55, 0.6, 0.8 ) * ( exp( - md * 28.0 ) * 0.35 + exp( - md * 7.0 ) * 0.08 ) * smoothstep( -0.05, 0.1, h );
  // aurora curtains (dream)
  if ( uAurora > 0.001 ) {
    float a = atan( d.z, d.x );
    float curtain = texture( uNoiseA, vec2( a * 0.9 + uTime * 0.004, 0.2 ) ).r;
    float rays = texture( uNoiseA, vec2( a * 6.0 + curtain * 2.0 + uTime * 0.01, 0.6 ) ).g;
    float hband = smoothstep( 0.06, 0.2, h ) * smoothstep( 0.62, 0.22 + curtain * 0.2, h );
    float k = hband * smoothstep( 0.4, 0.75, curtain ) * ( 0.4 + 0.8 * rays );
    vec3 ac = mix( vec3( 0.2, 1.0, 0.65 ), vec3( 0.7, 0.35, 1.0 ), smoothstep( 0.1, 0.5, h ) );
    c += ac * k * 0.6 * uAurora;
  }
  // below the horizon: the ground disappears into fog colour (no hard edge)
  vec3 fogC = uFog + uFogSun * pow( toSun, 4.0 );
  c = mix( c, fogC, smoothstep( 0.05, -0.015, h ) );
  gl_FragColor = vec4( c * uIntensity, 1.0 );
}`;

function lin(hex) { return new THREE.Color(hex); }

export function createSky(engine, preset = 'bluehour', M = null) {
  const P = { ...PRESETS.bluehour, ...(PRESETS[preset] || {}) };
  const sunDir = new THREE.Vector3();
  const el = THREE.MathUtils.degToRad(P.sunEl), az = THREE.MathUtils.degToRad(P.sunAz);
  sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)).normalize();
  const moonDir = new THREE.Vector3(0.5, 0.36, -0.78).normalize();
  const uniforms = {
    uZenith: { value: lin(P.zenith) }, uMid: { value: lin(P.mid) }, uHorizon: { value: lin(P.horizon) }, uFog: { value: lin(P.fog) }, uFogSun: { value: lin(P.horizon).multiplyScalar(0.2) },
    uSunDir: { value: sunDir.clone() }, uSunCol: { value: lin(P.key) }, uMoonDir: { value: moonDir },
    uTime: { value: 0 }, uIntensity: { value: P.intensity }, uAurora: { value: P.aurora }, uStars: { value: 1 }, uEnvPass: { value: 0 }, uPole: { value: 0 },
    uCel: { value: new THREE.Matrix3() }, uNoiseA: { value: M ? M.noise.A : null },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
  mat.userData.shared = true;
  const geo = new THREE.SphereGeometry(1400, 64, 32);
  const object = new THREE.Mesh(geo, mat);
  object.frustumCulled = false; object.renderOrder = -1000; object.name = 'sky';

  const base = { zenith: lin(P.zenith), mid: lin(P.mid), horizon: lin(P.horizon), fog: lin(P.fog), aurora: P.aurora };
  const D = PRESETS.dream;
  const dream = { zenith: lin(D.zenith), mid: lin(D.mid), horizon: lin(D.horizon), fog: lin(D.fog) };
  const colors = { zenith: base.zenith.clone(), horizon: base.horizon.clone(), fog: base.fog.clone(), key: lin(P.key), fill: lin(P.fill), rim: lin(P.rim), mid: base.mid.clone() };

  function buildEnv() {
    const s = new THREE.Scene();
    const envMat = mat.clone(); envMat.uniforms = THREE.UniformsUtils.clone(uniforms);
    envMat.uniforms.uNoiseA.value = uniforms.uNoiseA.value; envMat.uniforms.uEnvPass.value = 1;
    // The env is a little brighter at the horizon so metals pick up the warm band.
    envMat.uniforms.uIntensity.value = P.intensity * 1.25;
    const m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), envMat);
    s.add(m);
    const tex = engine.envFromScene(s, 0.03);
    m.geometry.dispose(); envMat.dispose();
    return tex;
  }

  const sky = {
    object, sunDir, moonDir, colors, uniforms, preset,
    env: buildEnv(),
    rebuildEnv() { const old = sky.env; sky.env = buildEnv(); if (old) old.dispose(); return sky.env; },
    update(t, dt, camera) {
      uniforms.uTime.value = t;
      if (camera) object.position.copy(camera.position);
      // slow celestial rotation about a tilted pole
      const a = t * 0.004;
      const m4 = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0.0, 0.9, -0.43).normalize(), a);
      uniforms.uCel.value.setFromMatrix4(m4);
    },
    setDream(k) {
      k = THREE.MathUtils.clamp(k, 0, 1);
      uniforms.uZenith.value.copy(base.zenith).lerp(dream.zenith, k);
      uniforms.uMid.value.copy(base.mid).lerp(dream.mid, k);
      uniforms.uHorizon.value.copy(base.horizon).lerp(dream.horizon, k);
      uniforms.uFog.value.copy(base.fog).lerp(dream.fog, k);
      uniforms.uAurora.value = Math.max(base.aurora, k);
      colors.fog.copy(uniforms.uFog.value); colors.horizon.copy(uniforms.uHorizon.value); colors.zenith.copy(uniforms.uZenith.value);
    },
  };
  // The environment map is the sky's own, and a realm that captures its interior no longer holds it anywhere
  // in its scene: leaving the realm frees it with the sky (disposeTree calls this).
  object.userData.onDispose = () => { if (sky.env) sky.env.dispose(); };
  return sky;
}
export const SKY_PRESETS = Object.keys(PRESETS);
