// The pulse: embers over the plaza temples whose personas were alive lately.
//
// "Sparks" are moments the temple's own judge flagged in a conversation; /x/pulse counts them per persona
// (last one, the last day, the last seven days) and never carries text. A temple with sparks today sends up a
// few slow embers from its crown, the way a chimney shows someone is home; sparks this week brighten its crown.
//
// One draw call for the whole plaza: a fixed pool of soft points (14 per temple) made at build time, so the
// program is compiled while the plaza is veiled. Motion lives in the vertex shader (a time uniform and seeds per
// ember); a new pulse only rewrites one attribute.
import { THREE } from '../core/engine.js';
import { softDisc } from '../core/textures.js';
import { mulberry32, hashStr } from './place.js';
import { hueColor } from './shrines.js';

export const MAX_EMBERS = 14;
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/;          // a persona id, as the routes accept it
const HOUR = 3600, DAY = 86400, PEAK = 0.5;
const GOLD = new THREE.Color(0xffcf7a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const count = v => (Number.isInteger(v) && v >= 0 ? v : NaN);

/**
 * What the plaza shows for a pulse: Map persona id -> { embers, glow, d1, d7 }. Only temples that stir are in it.
 * `known` (ids, optional) drops personas the plaza has no temple for. A null pulse, a bad `now`, and any entry
 * with a negative or non-finite number give nothing.
 */
export function pulseLook(pulse, nowSeconds, known = null) {
  const out = new Map();
  const ps = pulse && typeof pulse === 'object' ? pulse.personas : null;
  if (!ps || typeof ps !== 'object' || !Number.isFinite(nowSeconds)) return out;
  const ok = known ? new Set(known) : null;
  for (const [id, e] of Object.entries(ps)) {
    if (!ID_RE.test(id) || (ok && !ok.has(id)) || !e || typeof e !== 'object') continue;
    const d1 = count(e.d1), d7 = count(e.d7), last = e.last;
    if (!Number.isFinite(d1) || !Number.isFinite(d7)) continue;
    if (last != null && !(Number.isFinite(last) && last >= 0)) continue;
    // fresh: 1 within the hour, falling to 0.4 at a day; a clock a little ahead of ours counts as now
    const age = last == null ? Infinity : Math.max(0, nowSeconds - last);
    const fresh = age <= HOUR ? 1 : age >= DAY ? 0.4 : 1 - 0.6 * (age - HOUR) / (DAY - HOUR);
    const embers = d1 >= 1 ? clamp(Math.round((4 + 2 * d1) * fresh), 3, MAX_EMBERS) : 0;
    const glow = d7 >= 1 ? clamp(0.25 + 0.15 * Math.log2(1 + d7), 0, 1) * (d1 >= 1 ? 1 : 0.6) : 0;
    if (embers || glow) out.set(id, { embers, glow, d1, d7 });
  }
  return out;
}

/** Embers a temple shows at a quality tier: high all, med two thirds, low half, still none. */
export function tierEmbers(n, tier) {
  if (!n || !tier || tier.fps === 0 || tier.name === 'still') return 0;
  if (tier.name === 'low') return Math.max(1, Math.round(n / 2));
  if (tier.name === 'med') return Math.max(1, Math.round(n * 2 / 3));
  return n;
}

/** `?pulse=demo`: a made-up pulse for about eight of the given personas, the same ones for the same list. */
export function pulseDemo(ids, nowSeconds) {
  const AGES = [[4, 5, 12], [40, 2, 6], [180, 3, 9], [600, 1, 2], [1200, 1, 4], [2880, 0, 5], [25, 9, 30], [7200, 0, 1]];  // minutes ago, d1, d7
  const pick = [...new Set((ids || []).filter(id => ID_RE.test(id) && id !== 'commons'))]
    .sort((a, b) => hashStr(a + ':pulse') - hashStr(b + ':pulse')).slice(0, AGES.length);
  const personas = {};
  pick.forEach((id, i) => { const [m, d1, d7] = AGES[i]; personas[id] = { last: nowSeconds - m * 60, d1, d7 }; });
  return { at: nowSeconds, personas, demo: true };
}

/**
 * createPulse(ctx, { temples: [{ id, x, y, z, hue, s? }] }) -> { object, apply(look), update(t, dt, camera), dispose() }
 * x, y, z is the temple's crown (world); s its scale (the crown orb's size). apply(look) takes pulseLook's map.
 */
export function createPulse(ctx, { temples = [] } = {}) {
  const tier = ctx.tier || (ctx.engine && ctx.engine.tier) || { name: 'high' };
  const n = Math.max(1, temples.length) * MAX_EMBERS;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4), shape = new Float32Array(n * 4), col = new Float32Array(n * 3);
  const alive = new Float32Array(n);
  const slot = new Map();                                   // persona id -> first ember index
  // a light breeze across the whole plaza, so the embers of neighbouring temples lean the same way
  const breeze = 0.6;
  const c = new THREE.Color();
  temples.forEach((tp, ti) => {
    slot.set(tp.id, ti * MAX_EMBERS);
    const rnd = mulberry32(hashStr('pulse:' + tp.id));
    c.copy(GOLD).lerp(hueColor(tp.hue ?? 0.1), 0.3);
    // additive ink is capped at luminance 0.5 (docs/ART-DIRECTION.md): every temple's ember peaks there, whatever its hue
    c.multiplyScalar(PEAK / Math.max(0.05, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b));
    const s = tp.s || 1, off = rnd();
    for (let k = 0; k < MAX_EMBERS; k++) {
      const i = ti * MAX_EMBERS + k;
      // the ember leaves from just above the crown orb
      pos[i * 3] = tp.x; pos[i * 3 + 1] = tp.y + 0.55 * s; pos[i * 3 + 2] = tp.z;
      // phases on a golden-ratio walk: however few embers are lit, they stay spread over the cycle
      seed[i * 4] = (off + k * 0.618034) % 1;
      seed[i * 4 + 1] = rnd() * Math.PI * 2;                 // where on the helix it starts
      seed[i * 4 + 2] = 6 + rnd() * 3;                       // seconds for one rise
      seed[i * 4 + 3] = 0.14 + rnd() * 0.05;                 // size (m); 1.15 of it off the crown, 0.85 at the top
      shape[i * 4] = 7 + rnd() * 4;                          // height of the rise (m)
      shape[i * 4 + 1] = 0.3 + rnd() * 0.6;                  // helix radius at the top (m)
      shape[i * 4 + 2] = breeze + (rnd() - 0.5) * 0.9;       // drift direction
      shape[i * 4 + 3] = (0.45 + rnd() * 0.4) * (rnd() < 0.5 ? -1 : 1);   // turns of the helix, either hand
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute('aShape', new THREE.BufferAttribute(shape, 4));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  const aliveAttr = new THREE.BufferAttribute(alive, 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aAlive', aliveAttr);
  const disc = softDisc(64);
  const uTime = { value: 0 }, uScale = { value: 600 }, uMinPx = { value: 7 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uScale, uMinPx, uMap: { value: disc }, uSizeK: { value: tier.name === 'low' ? 0.8 : 1 } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; attribute vec4 aShape; attribute vec3 aCol; attribute float aAlive;
      uniform float uTime, uScale, uSizeK, uMinPx; varying vec3 vCol;
      void main(){
        // aAlive: 0 unlit; t + 1 lit at time t (fades in); -(t + 1) put out at time t (fades out)
        float life = aAlive > 0.0 ? smoothstep( 0.0, 2.5, uTime - aAlive + 1.0 )
                   : aAlive < 0.0 ? 1.0 - smoothstep( 0.0, 2.5, uTime + aAlive + 1.0 ) : 0.0;
        if ( life <= 0.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); gl_PointSize = 0.0; vCol = vec3( 0.0 ); return; }
        float u = fract( uTime / aSeed.z + aSeed.x );
        // rises a little quicker off the crown, then slows as it cools
        float y = aShape.x * ( 0.75 * u + 0.25 * ( 1.0 - ( 1.0 - u ) * ( 1.0 - u ) ) );
        float ang = aSeed.y + u * aShape.w * 6.2832;
        float r = aShape.y * ( 0.3 + 0.7 * u );
        vec3 p = position + vec3( cos( ang ) * r, y, sin( ang ) * r );
        p.xz += vec2( cos( aShape.z ), sin( aShape.z ) ) * u * u * 1.3;
        p.x += sin( uTime * 0.7 + aSeed.y * 5.0 ) * 0.08 * u;
        float fade = smoothstep( 0.0, 0.15, u ) * ( 1.0 - smoothstep( 0.7, 1.0, u ) );
        // a slow flicker, never out
        float flick = 0.85 + 0.15 * sin( uTime * ( 2.0 + aSeed.w * 9.0 ) + aSeed.y * 7.0 );
        // hot and a little larger off the crown, smaller as it cools
        float size = aSeed.w * uSizeK * ( 1.15 - 0.3 * u );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        float px = size * uScale / max( - mv.z, 0.1 );
        // far away an ember keeps a few pixels (uMinPx), a soft warm dot rather than one more star; it dims with
        // the distance, so a far column whose embers overlap stays a faint wisp and never sums into a blob
        gl_PointSize = clamp( px, uMinPx, 8.0 * uMinPx );
        vCol = aCol * fade * flick * life * mix( 0.45, 1.0, sqrt( clamp( px / uMinPx, 0.0, 1.0 ) ) );
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; varying vec3 vCol;
      void main(){ float a = texture2D( uMap, gl_PointCoord ).a; gl_FragColor = vec4( vCol * a, 1.0 );
        #include <tonemapping_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const points = new THREE.Points(g, mat);
  points.name = 'pulse'; points.frustumCulled = false; points.renderOrder = 10; points.userData.noMerge = true;
  let now = 0;

  return {
    object: points,
    /** Light the embers each temple should show (pulseLook's map); temples not in it go out softly. */
    apply(look) {
      const want = look instanceof Map ? look : new Map();
      let dirty = false;
      for (const [id, i0] of slot) {
        const e = want.get(id), lit = tierEmbers(e ? e.embers : 0, tier);
        for (let k = 0; k < MAX_EMBERS; k++) {
          const i = i0 + k, a = alive[i];
          if (k < lit) { if (!(a > 0)) { alive[i] = now + 1; dirty = true; } }
          else if (a > 0) { alive[i] = -(now + 1); dirty = true; }
        }
      }
      if (dirty) aliveAttr.needsUpdate = true;
    },
    update(t, dt, camera) {
      now = t; uTime.value = t;
      const h = (ctx.engine && ctx.engine.renderHeight) || 900;
      uMinPx.value = 7 * h / 900;                           // the same share of the frame at any resolution
      uScale.value = h * 0.5 / Math.tan(THREE.MathUtils.degToRad(((camera && camera.fov) || 60) / 2));
    },
    dispose() { g.dispose(); mat.dispose(); disc.dispose(); },
  };
}
