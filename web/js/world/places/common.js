// WHAT EVERY PLACE IS BUILT WITH: the stage (sky, fog, three fixed lights, stones, kit), the pour of light, lamps without number,
// sparks, still water's mirror, the place's own reflections and still shadows.  Taken over from the concept views, with the same
// names and the same first argument, so that a concept view's code runs here with its import lines changed and nothing else.
// What is different: everything made while a place is built BELONGS to that place and is freed when the visitor leaves
// (own() below), and the baked noise and the effects are the world's own, not baked again.   Read docs/PLACES.md first.
import { THREE } from '../../core/engine.js';
import { HeightFog, setFogSun } from '../../core/glsl.js';
import { createSky as coreSky } from '../../core/sky.js';
import { createKit } from '../../core/kit.js';
import { createMaterials as coreMaterials } from '../../core/materials.js';
import { createMirror as coreMirror } from '../../core/reflect.js';
import { createStones as stones } from './stones.js';
import { own, ctxOf } from './own.js';

export { THREE, HeightFog, setFogSun, createKit, own };
export { createPlace, HOME } from './place.js';
export { createWalk, EYE } from './walk.js';
export { createMason } from './masonry.js';
export { createField, createZones } from './sight.js';

const low = stage => stage.engine?.tier.detail === 0;
const tag = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

/** The stones of a place, its own (see stones.js for the names).  The same call as in the concept views. */
export const createStones = engine => stones(engine, { noise: ctxOf(engine).M.noise, own: true });
/** The world's own library (nero, travertine, gold, bark ...) as a private copy for this place. */
export const createMaterials = engine => coreMaterials(engine, { noise: ctxOf(engine).M.noise, own: true });
/** The effects of the world: one instance for the session, updated by the main loop; a place's effects are forgotten when it is left. */
export const createFx = engine => ctxOf(engine).F;
export const createSky = coreSky;
/** core/reflect.js, belonging to this place.  Off at the low tier (a second drawing of the whole hall is more than it can carry): the floor
 *  then shows the environment.  A mirror never draws the shadows: they are drawn with the picture, when everything is visible. */
export function createMirror(engine, M, o = {}) {
  const m = coreMirror(engine, M, o), sm = engine.renderer.shadowMap, on = engine.tier.detail > 0 || !!o.evenLow; own(m); m.enabled = on;
  const quiet = fn => (camera, scene) => { if (!m.enabled) { M.uniforms.uMirrorOn.value = 0; return; } const need = sm.needsUpdate; sm.needsUpdate = false; try { fn(camera, scene); } finally { sm.needsUpdate = need; } };
  return { rt: m.rt, render: quiet(m.render), warm: quiet(m.warm), dispose: m.dispose, get enabled() { return m.enabled; }, set enabled(v) { m.enabled = v && on; } };
}

export const NIGHT_LOOK = {
  toneMapping: 'agx', exposure: 1.0, bloom: { strength: 0.26, radius: 0.45, threshold: 0.88 },
  grade: { contrast: 1.07, saturation: 1.03, vignette: 0.30, grain: 0.03, shadows: [-0.004, 0, 0.018], highlights: [0.015, 0.006, -0.01] },
};

/** Scene, stones, kit, effects, sky, fog and the three lights of the main temple.  Every number can be handed in.
 *  o: { sky: 'bluehour'|'ember'|'velvet'|'abyss'|'dream', colors: { zenith, mid, horizon, fog } (sRGB hex), sunEl, sunAz (degrees, as in core/sky.js),
 *       pole: true (one looks straight up here: the band of the galaxy without spokes at the zenith), moon: [x, y, z], key, keyColor, rim, rimColor, hemi, hemiSky, hemiGround, env, fog: [density, falloff], fogColor, haze, lobe, floorY,
 *       shadow: { half, near, far, at: [x, y, z], size, bias } | false } */
export function createStage(engine, o = {}) {
  const scene = new THREE.Scene(), S = createStones(engine), F = createFx(engine), K = createKit(engine, S, F), KN = createKit(engine, S.core, F);
  const sky = createSky(engine, o.sky || 'bluehour', S.core), u = sky.uniforms;
  if (o.colors) for (const [k, n] of [['zenith', 'uZenith'], ['mid', 'uMid'], ['horizon', 'uHorizon'], ['fog', 'uFog']]) if (o.colors[k] !== undefined) { u[n].value.set(o.colors[k]); sky.colors[k].set(o.colors[k]); }
  if (o.colors?.horizon !== undefined) u.uFogSun.value.set(o.colors.horizon).multiplyScalar(o.lobe ?? 0.2);
  if (o.sunEl !== undefined || o.sunAz !== undefined) { const e = (o.sunEl ?? 13) * Math.PI / 180, a = (o.sunAz ?? 205) * Math.PI / 180; sky.sunDir.set(Math.cos(e) * Math.cos(a), Math.sin(e), -Math.cos(e) * Math.sin(a)).normalize(); u.uSunDir.value.copy(sky.sunDir); }
  if (o.pole) u.uPole.value = 1;                                              // for places where one looks straight up into an open sky: no spokes round the pole
  if (o.moon) sky.moonDir.set(...o.moon).normalize();                         // the uniform holds the same vector
  sky.rebuildEnv();
  scene.add(sky.object); scene.environment = sky.env; scene.environmentIntensity = o.env ?? 1;
  setFogSun(sky.sunDir, sky.colors.horizon.clone().multiplyScalar(o.lobe ?? 0.2), o.floorY ?? 0, o.haze ?? 0.0004);
  scene.fog = new HeightFog(o.fogColor ?? sky.colors.fog, ...(o.fog || [0.0032, 0.06]));
  const hemi = new THREE.HemisphereLight(o.hemiSky ?? sky.colors.fill, o.hemiGround ?? 0x0c0a14, o.hemi ?? 0.35);
  const key = new THREE.DirectionalLight(o.keyColor ?? sky.colors.key, o.key ?? 2.4), rim = new THREE.DirectionalLight(o.rimColor ?? sky.colors.rim, o.rim ?? 0.45);
  const shadows = engine.tier.shadows > 0 && o.shadow !== false, sh = { half: 48, near: 1, far: 260, at: [0, 0, 0], bias: 0.05, ...(o.shadow || {}) };
  key.target.position.set(...sh.at); key.position.copy(sky.sunDir).multiplyScalar(sh.far * 0.55).add(key.target.position);
  if (shadows) {
    key.castShadow = true; key.shadow.mapSize.setScalar(sh.size ?? engine.tier.shadows); const c = key.shadow.camera;
    c.left = c.bottom = -sh.half; c.right = c.top = sh.half; c.near = sh.near; c.far = sh.far; key.shadow.bias = -0.0004; key.shadow.normalBias = sh.bias;
  }
  rim.position.copy(sky.moonDir).multiplyScalar(100);
  scene.add(hemi, key, key.target, rim);
  return { engine, scene, S, K, KN, F, sky, hemi, key, rim, shadows,
    /** Add a kit Part or an object, set down at `pos`, turned by `ry`. */
    put(part, pos, ry, parent = scene) { const m = part.object || part; if (pos) m.position.set(...pos); if (ry) m.rotation.y = ry; m.updateMatrix(); m.updateMatrixWorld(true); parent.add(m); return part; },
    update(t, dt, camera) { sky.update(t, dt, camera); S.update(t); } };
}

/** LIGHT THAT POURS.  A round column of lit dust, standing at its own origin, y from 0 to `height`; turn or lean the mesh as you like.
 *  Marched through the ray, soft at its edge, combed into finer rays, brightest where it enters.
 *  o: { radius, top (radius at the top; default radius), height, color, strength (0.5 to 1: brightness through its middle), edge (share of the radius that is full),
 *       comb (0..1 how strongly it is divided into rays), rays, head (extra light at the opening), headLength, foot (extra at the foot), fadeTop, steps,
 *       soft (2 to 4: no visible edge at all, for a halo round the pour),
 *       walkIn (true for a column whose foot stands where one walks: as the eye comes in, the haze gives way, and only overhead it still glows; the edge of the picture
 *       never cuts into the front of it.  From further off than 2.4 m outside its edge not one pixel is different) } */
export function pour(stage, o = {}) {
  const R = o.radius ?? 3.25, R1 = o.top ?? R, H = o.height ?? 34, N = low(stage) ? Math.min(14, o.steps ?? 14) : o.steps ?? 28, big = Math.max(R, R1), near = o.walkIn ? 0.42 : 0;      // near: further than the corner of the near plane
  const eyeIn = o.walkIn ? `float eH = clamp( ro.y / uR.z, 0.0, 1.0 ), eR = mix( uR.x, uR.y, eH ), eIn = ( 1.0 - smoothstep( 0.5, 2.4, length( ro.xz ) - eR ) ) * smoothstep( -1.0, 0.0, ro.y ) * smoothstep( 0.0, 1.0, uR.z - ro.y );` : '';
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(o.color ?? 0xffd6a0) }, uR: { value: new THREE.Vector3(R, R1, H) }, uK: { value: new THREE.Vector4(o.strength ?? 0.7, o.edge ?? 0.5, o.comb ?? 0.5, o.rays ?? 9) },
      uE: { value: new THREE.Vector4(o.head ?? 1, o.headLength ?? H * 0.25, o.foot ?? 0, o.fadeTop ?? 0.02) }, uNoiseA: stage.S.uniforms.uNoiseA, uTime: stage.S.uniforms.uTime, uSoft: { value: o.soft ?? 1 } },
    vertexShader: 'varying vec3 vO, vC; void main(){ vO = position; vC = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform vec3 uC, uR; uniform vec4 uK, uE; uniform sampler2D uNoiseA; uniform float uTime, uSoft; varying vec3 vO, vC;
      void main(){
        vec3 ro = vC, rd = normalize( vO - vC ); float B = ${big.toFixed(3)}, c = dot( ro.xz, ro.xz ) - B * B; bool inside = ${o.walkIn ? `length( ro.xz ) < B + ${near.toFixed(2)} && ro.y > ${(-near).toFixed(2)} && ro.y < uR.z + ${near.toFixed(2)}` : 'c < 0.0 && ro.y > 0.0 && ro.y < uR.z'};
        if ( inside == gl_FrontFacing ) discard;
        float a = max( dot( rd.xz, rd.xz ), 1e-6 ), b = dot( ro.xz, rd.xz ), q = b * b - a * c; if ( q <= 0.0 ) discard; q = sqrt( q );
        float ya = - ro.y / rd.y, yb = ( uR.z - ro.y ) / rd.y, t0 = max( max( ( - b - q ) / a, min( ya, yb ) ), 0.0 ), t1 = min( ( - b + q ) / a, max( ya, yb ) ); if ( t1 <= t0 ) discard;
        float dt = ( t1 - t0 ) / float( ${N} ), j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), acc = 0.0;
        for ( int i = 0; i < ${N}; i++ ) {
          vec3 p = ro + rd * ( t0 + ( float( i ) + j ) * dt ); float h = p.y / uR.z, rr = length( p.xz ) / mix( uR.x, uR.y, h ); if ( rr > 1.0 ) continue;
          vec2 e = p.xz / mix( uR.x, uR.y, h );                                 // the same thread of light from top to bottom
          float ray = texture( uNoiseA, e * 0.055 * uK.w + vec2( 0.17, 0.43 ) + uTime * 0.0006 ).r * 0.6 + texture( uNoiseA, e * 0.15 * uK.w + 0.7 ).g * 0.4;
          float dust = texture( uNoiseA, vec2( p.x + p.z * 0.6, p.y * 0.55 - uTime * 0.05 ) * 0.9 / B ).r;
          float d = pow( max( 1.0 - smoothstep( uK.y, 1.0, rr ), 0.0 ), uSoft ) * mix( 1.0, 0.25 + 2.1 * smoothstep( 0.38, 0.68, ray ), uK.z ) * ( 0.78 + 0.44 * dust );
          d *= 1.0 + uE.x * exp( ( p.y - uR.z ) / uE.y ) + uE.z * exp( - p.y * 5.0 / uR.z );
          acc += d * smoothstep( 1.0, 1.0 - uE.w, h ) * dt;
        }
        float n = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
        ${eyeIn} ${o.walkIn ? 'acc *= mix( 1.0, 0.07 + 0.33 * smoothstep( 0.45, 0.97, rd.y ), eIn );' : ''}
        gl_FragColor = vec4( max( uC * acc * uK.x / ( 1.5 * B ) + n * 0.0015, 0.0 ), 1.0 );
        #include <tonemapping_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const g = new THREE.CylinderGeometry(big, big, H, 64, 1, true); g.translate(0, H / 2, 0);
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 10; mesh.frustumCulled = false; return mesh;
}

/** LAMPS WITHOUT NUMBER.  Lights written as arithmetic instead of scene lights: call once, last, when everything stands in the scene.
 *  Every lit material under `root` then also runs `glsl`, in which `P` is the point in the world and
 *     lamp( vec3 at, vec3 colour, float reach )   adds one round light (falls off with the square, gone at `reach` metres; no shadow)
 *     beam( vec3 toward, vec3 colour )            adds parallel light from a direction, already multiplied by whatever shape you computed
 *  (name your uniforms apart from the stones' own: uGlow, uScale and the like are taken)
 *  so a ring of 300 alcoves costs two lamps: fold the angle first.  `pars` holds your own functions and uniforms' declarations, `uniforms` their values. */
export function lampLight(root, { glsl, pars = '', uniforms = {}, key = 'a' }) {
  const seen = new Set(), sum = tag(glsl + pars);
  root.traverse(o => {
    for (const m of [].concat(o.material || [])) {
      if (seen.has(m) || !m.isMeshStandardMaterial || o.userData.noLamps) continue; seen.add(m);
      if (m.userData.shared) throw new Error('lampLight: "' + m.name + '" is a material of the whole world, not of this place. Take it from the stage (stage.S.get, stage.S.core.get), not from ctx.M');
      if (m.userData.lamps) { if (m.userData.lamps !== sum) console.warn('lampLight: ' + m.name + ' already has other lamps; it keeps those'); continue; }
      m.userData.lamps = sum;
      const before = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m), old = k();
      m.customProgramCacheKey = () => 'lamps-' + key + '-' + sum + '-' + old;
      m.onBeforeCompile = (sh, r) => {
        before.call(m, sh, r); Object.assign(sh.uniforms, uniforms);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLampP;').replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 q = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            q = instanceMatrix * q;
          #endif
          vLampP = ( modelMatrix * q ).xyz; }`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLampP;\n' + pars).replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
          { vec3 P = vLampP; IncidentLight lampL; lampL.visible = true;
            #define lamp( at, col, reach ) { vec3 dv = ( at ) - P; float d2 = dot( dv, dv ), k2 = d2 / ( ( reach ) * ( reach ) ), fo = clamp( 1.0 - k2 * k2, 0.0, 1.0 ); if ( fo > 0.0 ) { lampL.direction = normalize( ( viewMatrix * vec4( dv, 0.0 ) ).xyz ); lampL.color = ( col ) * fo * fo / max( d2, 0.05 ); RE_Direct( lampL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }
            #define beam( toward, col ) { lampL.direction = normalize( ( viewMatrix * vec4( toward, 0.0 ) ).xyz ); lampL.color = ( col ); RE_Direct( lampL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
            ${glsl}
          }`);
      };
      m.needsUpdate = true;
    }
  });
}

/** Many small flames or lights in one draw call: `list` of { at: [x, y, z], size (metres), color, k (strength) }.  A hot heart in a soft halo. */
export function sparks(engine, list, { halo = 0.25, heart = 0.10, min = 1.5 } = {}) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n), col = new THREE.Color();
  list.forEach((l, i) => { p.set(l.at, i * 3); col.set(l.color ?? 0xffb060).multiplyScalar(l.k ?? 1); c.set([col.r, col.g, col.b], i * 3); s[i] = l.size ?? 1; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const u = { uPx: { value: 1 }, uH: { value: new THREE.Vector3(halo, heart, min) } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'attribute vec3 aC; attribute float aS; uniform float uPx; uniform vec3 uH; varying vec3 vC; void main(){ vec4 v = modelViewMatrix * vec4( position, 1.0 ); float want = aS * uPx * projectionMatrix[1][1] / - v.z, z = clamp( want, uH.z, 400.0 ); vC = aC * min( 1.0, want * want / ( z * z ) + 0.15 ); gl_PointSize = z; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 uH; varying vec3 vC; void main(){ float r = length( gl_PointCoord - 0.5 ) * 2.0; if ( r > 1.0 ) discard; float e = 1.0 - r; gl_FragColor = vec4( vC * ( e * e * e * uH.x + 6.0 * ( 1.0 - smoothstep( uH.y * 0.4, uH.y, r ) ) ), 1.0 );\n#include <tonemapping_fragment>\n}' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 12; pts.onBeforeRender = r => { u.uPx.value = r.getRenderTarget() ? r.getRenderTarget().height * 0.5 : engine.renderHeight * 0.5; m.uniformsNeedUpdate = true; };
  return pts;
}

/** Two captures of the built hall as its own reflected light (the second sees the first), at a point in the dark, not in the pour.  Call it in afterPlace. */
export function ownEnvironment(engine, stage, at, intensity = 1, hide = []) {
  const was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
  const p = new THREE.Vector3(...at), one = engine.captureEnv(p, 256); stage.scene.environment = one; stage.scene.environmentIntensity = intensity;
  const two = engine.captureEnv(p, 256); one.dispose(); stage.scene.environment = own(two); hide.forEach((o, i) => { o.visible = was[i]; }); return two;
}
/** Call at the end of afterPlace when nothing that throws a shadow moves: the shadows are drawn once. */
export function stillShadows(engine) { if (engine.tier.shadows > 0) { engine.renderer.shadowMap.autoUpdate = false; engine.renderer.shadowMap.needsUpdate = true; } }

/** THE LAST LIGHT.  A low band of dusk or storm light painted over the sky near the horizon, by angle: a burning line, then `mid`, then `high`, then the
 *  sky itself with its stars.  o: { toward: [x, z] (where the sun went), line, mid, high (sRGB hex), k (strength), heights: [line, mid, high] in degrees,
 *  away (0..1: how much of it is left on the far side), cloud (0..1: long bars of cloud across it) }.  Follows the eye; one draw call. */
export function lastLight(stage, o = {}) {
  const h = o.heights || [0.9, 2.6, 8], t = new THREE.Vector2(...(o.toward || [-1, 0])).normalize(), c = x => ({ value: new THREE.Color(x) });
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
    uniforms: { uL: c(o.line ?? 0xff7a2a), uM: c(o.mid ?? 0xa02a1c), uH: c(o.high ?? 0x3a2a6a), uB: c(o.base ?? 0x10143a), uT: { value: t }, uE: { value: new THREE.Vector3(...h).multiplyScalar(Math.PI / 180) }, uK: { value: new THREE.Vector3(o.k ?? 1, o.away ?? 0.15, o.cloud ?? 0.5) }, uNoiseA: stage.S.uniforms.uNoiseA },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uL, uM, uH, uB, uE, uK; uniform vec2 uT; uniform sampler2D uNoiseA; varying vec3 vD;
      void main(){ vec3 d = normalize( vD ); float e = asin( clamp( d.y, -1.0, 1.0 ) ), s = dot( normalize( d.xz ), uT ) * 0.5 + 0.5, side = mix( uK.y, 1.0, pow( s, 5.0 ) ), a = max( e, 0.0 ), az = atan( d.z, d.x );
        vec3 c = uL * exp( - a / uE.x ) * side * side * 1.3 + uM * exp( - a / uE.y ) * side + uH * ( 1.0 - 0.8 * exp( - a / uE.y ) * side ) * exp( - a / uE.z ) * mix( 0.6, 1.0, side );
        float n = texture( uNoiseA, vec2( az * 0.9, e * 7.0 ) ).r * 0.65 + texture( uNoiseA, vec2( az * 3.1, e * 22.0 ) ).g * 0.35, bar = smoothstep( 0.46, 0.66, n ) * uK.z * smoothstep( 0.0, 0.01, a );
        c = mix( c, uB * 0.6 + uM * 0.18 * side, bar ); c += uB * 0.8;
        c *= smoothstep( -0.02, 0.0, e ) * 0.75 + 0.25; float al = max( exp( - a / ( uE.z * 1.3 ) ), 0.0 ); gl_FragColor = vec4( c * uK.x, al );
        #include <tonemapping_fragment>
      }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1300, 64, 48), m); mesh.renderOrder = -999; mesh.frustumCulled = false; return mesh;
}
