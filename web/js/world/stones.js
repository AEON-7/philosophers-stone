// Stones: the temple's value law drawn as real lit crystal.
//
//   import { makeStone, makeShards, makeSpark, ensureStoneTokens } from './stones.js';
//   await ensureStoneTokens(ctx);                         // once per realm, before the first stone
//   const s = makeStone(ctx, stone, { scale: 1.9, hue }); // -> { object, update(t, dt), dispose(), interact, radius }
//
// The look is a pure function of the server's VALUE record (stone.value: value, stage, held, unresolved,
// downshifted, modified), the persona hue (only where the stage takes a persona tint) and the quality tier.
// Claim text never reaches a material, and nothing here depends on the stone's id: equal value gives an
// identical stone.  Stage geometry: ore = rough lump, cut = faceted icosahedron, crystal = bipyramid,
// radiant = dodecahedron, transcendent = compound star.  Emanations follow `emanationsFor` (design tokens).
import { THREE } from '../core/engine.js';
import { softDisc } from '../core/textures.js';
import { mergeVertices } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { stoneParams, emanationsFor, setTokens, tokens } from '../lib/design.js';

// ------------------------------------------------------------------ tokens
let tokensReady = null;
/** Load the design tokens once (live API, else the bundled copy, else the built-in fallback). */
export function ensureStoneTokens(ctx) {
  if (tokensReady) return tokensReady;
  tokensReady = (async () => {
    let t = null;
    try { t = ctx && ctx.once ? await ctx.once('design', () => ctx.api.design()) : null; } catch (e) { t = null; }
    if (!t || !t.materials) {
      try { const r = await fetch(new URL('../../assets/design-tokens.json', import.meta.url)); if (r.ok) t = await r.json(); } catch (e) { t = null; }
    }
    return setTokens(t);
  })();
  return tokensReady;
}

// ------------------------------------------------------------------ shared resources
const hsl = (a) => new THREE.Color().setHSL(((a[0] % 1) + 1) % 1, Math.max(0, Math.min(1, a[1])), Math.max(0, Math.min(1, a[2])));
const colorOf = (hex, fallback) => { try { return hex ? new THREE.Color(hex) : fallback.clone(); } catch (e) { return fallback.clone(); } };
const time = { value: 0 };
let disc = null;
const discTex = () => (disc ||= softDisc(64));
const noRay = () => {};

function seededRand(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Seed derived from the value record only (never from id or claim). */
function valueSeed(v) {
  const x = Math.round((Number(v.value) || 0) * 1000) * 131 + Math.round((Number(v.weight) || 0) * 100) * 7 + (v.held || 0) * 3 + (v.unresolved ? 1 : 0);
  return (x >>> 0) + 17;
}

// value noise on the CPU (lump displacement), deterministic
function h3(x, y, z) { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
function n3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), L(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v),
           L(L(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), L(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v), w);
}

const GEOS = new Map();
function geoFor(kind, lump = 0, seed = 0) {
  const key = kind + ':' + lump.toFixed(3) + ':' + (lump > 0 ? seed % 997 : 0);
  let g = GEOS.get(key);
  if (g) return g;
  switch (kind) {
    case 'icosa-4': g = new THREE.IcosahedronGeometry(1, 4); break;
    case 'icosa-1': g = new THREE.IcosahedronGeometry(1, 1); break;
    case 'bipyramid': g = new THREE.OctahedronGeometry(1, 0); g.scale(0.78, 1.35, 0.78); break;
    case 'dodeca': g = new THREE.DodecahedronGeometry(1, 0); g.scale(1, 1.1, 1); break;
    default: {                                                    // compound-star: a stellated icosahedron (20 points)
      const ico = new THREE.IcosahedronGeometry(1, 0), p = ico.attributes.position, out = [];
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tip = new THREE.Vector3();
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
        tip.copy(a).add(b).add(c).normalize().multiplyScalar(1.55);
        for (const [u, v] of [[a, b], [b, c], [c, a]]) out.push(u.x, u.y, u.z, v.x, v.y, v.z, tip.x, tip.y, tip.z);
      }
      ico.dispose();
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.scale(0.78, 0.78, 0.78);
      break;
    }
  }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (lump > 0) {
    // rough lump: low-frequency swell plus pitted grain, smooth-shaded
    g = mergeVertices(g, 1e-4);
    g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, s = (seed % 997) * 0.173;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = n3(x * 2.3 + s, y * 2.3, z * 2.3 - s) * 0.6 + n3(x * 5.1 - s, y * 5.1 + s, z * 5.1) * 0.3 + n3(x * 11 + s, y * 11, z * 11) * 0.1;
      const k = (d - 0.45) * lump;
      p.setXYZ(i, x + n.getX(i) * k, y * 0.86 + n.getY(i) * k, z + n.getZ(i) * k);
    }
    g.computeVertexNormals();
  } else {
    g.computeVertexNormals();
  }
  g.computeBoundingSphere();
  GEOS.set(key, g);
  return g;
}

// ------------------------------------------------------------------ the stone material (physically lit crystal)
const STONE_PARS = /* glsl */`
uniform float uTime, uSeed, uGlow, uIri, uSpark, uCrack, uDim, uHeld, uHover, uFacet;
uniform vec3 uCore;
varying vec3 vSPos;
float sh3( vec3 p ){ p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float sn3( vec3 x ){ vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( sh3( i ), sh3( i + vec3( 1, 0, 0 ) ), f.x ), mix( sh3( i + vec3( 0, 1, 0 ) ), sh3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( sh3( i + vec3( 0, 0, 1 ) ), sh3( i + vec3( 1, 0, 1 ) ), f.x ), mix( sh3( i + vec3( 0, 1, 1 ) ), sh3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
vec3 siri( float t ){ return 0.5 + 0.5 * cos( 6.28318 * ( vec3( 0.0, 0.33, 0.67 ) + t ) ); }
`;

const MATS = new Map();
function stoneMaterial(P, sparkK) {
  const key = JSON.stringify([P.color.map(v => +v.toFixed(4)), P.core.map(v => +v.toFixed(4)), +P.glow.toFixed(4), P.facet, P.iridescence, +(P.sparkle * sparkK).toFixed(3), P.crack, P.dim, P.held, P.lump]);
  let m = MATS.get(key);
  if (m) return m;
  const faceted = P.facet >= 0.5;
  m = new THREE.MeshPhysicalMaterial({
    color: hsl(P.color), roughness: faceted ? 0.05 + (1 - P.facet) * 0.3 : 0.82, metalness: 0,
    clearcoat: faceted ? 1 : 0, clearcoatRoughness: 0.04, ior: faceted ? 1.6 : 1.45, specularIntensity: faceted ? 1 : 0.4,
    iridescence: P.iridescence || 0, iridescenceIOR: 1.5, flatShading: faceted,
    emissive: new THREE.Color(0, 0, 0),
  });
  m.name = 'stone';
  const seed = (P.color[0] * 9.13 + P.glow * 3.7) % 10;
  const u = {
    uTime: time, uSeed: { value: seed }, uGlow: { value: P.glow }, uIri: { value: P.iridescence || 0 },
    uSpark: { value: P.sparkle * sparkK }, uCrack: { value: P.crack }, uDim: { value: P.dim }, uHeld: { value: P.held },
    uHover: { value: 0 }, uFacet: { value: P.facet }, uCore: { value: hsl(P.core) },
  };
  m.userData.stone = u;
  m.customProgramCacheKey = () => 'empyrean-stone-' + (faceted ? 'f' : 's');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + STONE_PARS)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        {
          vec3 Vv = normalize( vViewPosition );
          float ndv = clamp( abs( dot( normal, Vv ) ), 0.0, 1.0 );
          float inner = ndv * ndv, fres = pow( 1.0 - ndv, 3.0 );
          float pulse = 0.85 + 0.15 * sin( uTime * 1.6 + uSeed * 3.0 );
          float grain = sn3( vSPos * 9.0 + uSeed ) * 0.5 + sn3( vSPos * 23.0 ) * 0.25;
          if ( uFacet < 0.5 ) {
            // a rough, pitted surface for unrefined stone (noise gradient as a micro-normal)
            vec3 q = vSPos * 9.0 + uSeed; float n0 = sn3( q );
            vec3 gN = vec3( sn3( q + vec3( 0.07, 0.0, 0.0 ) ) - n0, sn3( q + vec3( 0.0, 0.07, 0.0 ) ) - n0, sn3( q + vec3( 0.0, 0.0, 0.07 ) ) - n0 ) / 0.07;
            normal = normalize( normal - gN * 0.09 * ( 1.0 - uFacet ) );
          }
          diffuseColor.rgb *= 0.75 + 0.5 * grain * ( 1.0 - uFacet * 0.7 );
          vec3 em = uCore * uGlow * ( inner * inner * 1.1 * pulse + 0.15 );
          vec3 rimC = mix( uCore, siri( fres * 1.3 + vSPos.y * 0.6 + uTime * 0.05 ), uIri );
          em += rimC * fres * ( 0.06 + uGlow * 1.2 );
          // sparkle: rare pin-points (a small disc inside a fine cell), re-rolled twice a second
          vec3 sc = vSPos * 26.0; vec3 sf = fract( sc ) - 0.5;
          float sp = step( 0.982 - 0.01 * uFacet, sh3( floor( sc ) + floor( uTime * 2.0 ) ) ) * smoothstep( 0.2, 0.06, length( sf ) );
          em += sp * uSpark * uCore * 3.0 * inner;
          for ( int i = 0; i < 3; i++ ) { if ( float( i ) < uHeld ) { float y = -0.35 + 0.35 * float( i );
            em += uCore * 1.1 * smoothstep( 0.035, 0.0, abs( vSPos.y - y ) ) * ( 0.4 + 0.6 * fres ); } }
          if ( uCrack > 0.0 ) { float vn = abs( sn3( vSPos * 4.0 + uSeed ) - 0.5 ); float vein = mix( 1.0, 0.22 + 0.78 * smoothstep( 0.0, 0.025, vn ), uCrack * 0.85 );
            diffuseColor.rgb *= vein; em *= vein; }
          em += uHover * ( 0.18 * uCore + 0.2 * fres );
          totalEmissiveRadiance += em;
        }`)
      .replace('#include <opaque_fragment>', /* glsl */`
        outgoingLight = mix( outgoingLight, vec3( dot( outgoingLight, vec3( 0.3, 0.59, 0.11 ) ) ), uDim * 0.6 ) * ( 1.0 - uDim * 0.35 );
        #include <opaque_fragment>`);
  };
  MATS.set(key, m);
  return m;
}

// ------------------------------------------------------------------ additive helpers
function addMat(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: true });
}
function glowSprite(color, opacity, size) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sp.scale.setScalar(size); sp.raycast = noRay; sp.renderOrder = 8;
  return sp;
}
function pointsMat(color, size, opacity = 0.85) {
  return new THREE.PointsMaterial({ color, size, map: discTex(), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
}
let torusGeo = null;
const ringGeo = () => (torusGeo ||= new THREE.TorusGeometry(1, 0.018, 6, 96));
let rayGeo = null;
function warmRayGeo() {
  if (rayGeo) return rayGeo;
  // a soft cone of light falling onto the stone (wide at the top, gathering at the stone)
  const g = new THREE.CylinderGeometry(0.9, 0.22, 1, 24, 1, true); g.translate(0, 0.5, 0);
  rayGeo = g; return g;
}
function rayMaterial(color, k) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uK: { value: k }, uTime: time },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vN = normalize( mat3( modelMatrix ) * normal ); vV = normalize( cameraPosition - w.xyz ); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uK, uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float e = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.6 ); float a = e * smoothstep( 0.0, 0.25, vUv.y ) * smoothstep( 1.0, 0.45, vUv.y ); a *= 0.8 + 0.2 * sin( vUv.x * 37.0 + uTime * 0.6 ); gl_FragColor = vec4( uColor * a * uK, 1.0 ); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
}

// ------------------------------------------------------------------ sacred sigils (the value law's figures)
const SIGILS = {};
function circleSegs(out, cx, cz, r, n = 48) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
    out.push(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r, cx + Math.cos(b) * r, 0, cz + Math.sin(b) * r);
  }
}
function hexCentres(d, rings) {
  const c = [[0, 0]];
  for (let k = 1; k <= rings; k++) for (let s = 0; s < 6; s++) for (let j = 0; j < k; j++) {
    const a0 = s * Math.PI / 3, a1 = (s + 1) * Math.PI / 3;
    c.push([k * d * Math.cos(a0) + j * d * (Math.cos(a1) - Math.cos(a0)), k * d * Math.sin(a0) + j * d * (Math.sin(a1) - Math.sin(a0))]);
  }
  return c;
}
export function sigilGeo(figure) {
  if (SIGILS[figure]) return SIGILS[figure];
  const v = [];
  if (figure === 'vesica') { circleSegs(v, -0.3, 0, 0.6); circleSegs(v, 0.3, 0, 0.6); circleSegs(v, 0, 0, 1.0, 64); }
  else if (figure === 'seed-of-life') { for (const [x, z] of hexCentres(0.42, 1)) circleSegs(v, x, z, 0.42); circleSegs(v, 0, 0, 0.88, 64); }
  else if (figure === 'metatron') {
    const cs = [[0, 0]];
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; cs.push([Math.cos(a) * 0.4, Math.sin(a) * 0.4], [Math.cos(a) * 0.8, Math.sin(a) * 0.8]); }
    for (const [x, z] of cs) circleSegs(v, x, z, 0.2, 32);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) v.push(cs[i][0], 0, cs[i][1], cs[j][0], 0, cs[j][1]);
  } else { for (const [x, z] of hexCentres(1 / 3, 2).filter(([x, z]) => Math.hypot(x, z) < 0.7)) circleSegs(v, x, z, 1 / 3); circleSegs(v, 0, 0, 1.0, 72); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  SIGILS[figure] = g; return g;
}

function firstWords(s, n = 7) {
  const w = String(s || '').replace(/\s+/g, ' ').trim().split(' ');
  return w.length <= n ? w.join(' ') : w.slice(0, n).join(' ') + '…';
}
function tierName(ctx) { return (ctx && ctx.tier && ctx.tier.name) || (ctx && ctx.engine && ctx.engine.tier && ctx.engine.tier.name) || 'high'; }
function publicStone(stone) {
  // the inspector card gets the stone as the temple API returned it, minus conversation transcripts
  const { user_push, assistant_shift, raw, ...rest } = stone || {};
  return rest;
}

// ------------------------------------------------------------------ makeStone
/**
 * Build a stone.  opts: scale=1, kind ('stone' | 'spark'), hue (persona hue 0..1, only tints stages that take it),
 * sigil=true (light figure beneath), sigilY (offset of the figure under the stone centre, default -1.12 r),
 * bob=true (gentle float), emanations (pre-budgeted list; default emanationsFor at the current tier).
 */
export function makeStone(ctx, stone, { scale = 1, kind, hue = null, sigil = true, sigilY = null, bob = true, emanations = null } = {}) {
  stone = stone || {};
  const k = kind || 'stone';
  const val = stone.value && typeof stone.value === 'object' ? stone.value : { value: typeof stone.value === 'number' ? stone.value : 0.15, stage: 'ore', held: 0 };
  const P = stoneParams(val, { hue, kind: k });
  const tier = tierName(ctx);
  const ems = emanations || emanationsFor(val, tier, { kind: k });
  const has = (id) => ems.find(e => e.id === id);
  const seed = valueSeed(val), rnd = seededRand(seed);
  const r = P.radius * scale;
  const core = hsl(P.core);
  const glint = has('prism-glints');
  const shadows = !!(ctx && ctx.engine && ctx.engine.tier.shadows > 0);

  const group = new THREE.Group(); group.name = 'stone';
  const body = new THREE.Group(); group.add(body);
  const mat = stoneMaterial(P, glint ? 1 + 0.6 * glint.intensity : 1);
  const mesh = new THREE.Mesh(geoFor(P.geometry, P.lump, seed), mat);
  mesh.scale.setScalar(r); mesh.castShadow = shadows; mesh.rotation.set(0, (seed % 360) * Math.PI / 180, 0);
  body.add(mesh);
  const own = [];                                      // per-stone materials and geometries to free
  if (P.geometry === 'compound-star') {
    const m2 = new THREE.Mesh(geoFor('dodeca'), mat);            // a faceted heart inside the points
    m2.rotation.set(Math.PI / 5, Math.PI / 3, 0); m2.scale.setScalar(0.7); mesh.add(m2);
    const heartM = new THREE.MeshBasicMaterial({ color: hsl([0.13, 0.6, 0.8]).multiplyScalar(2.2), fog: false }); own.push(heartM);
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), heartM); mesh.add(heart); own.push(heart.geometry);
  }
  if (P.modified) {                                    // bound ring: modified under challenge
    const m = new THREE.MeshStandardMaterial({ color: hsl([0.1, 0.5, 0.55]), metalness: 1, roughness: 0.3, emissive: hsl([0.1, 0.5, 0.3]), emissiveIntensity: 0.4 }); own.push(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 64), m); own.push(ring.geometry);
    ring.scale.set(r * 1.15, r * 1.15, r * 1.4); ring.rotation.x = Math.PI / 2.3; body.add(ring);
  }
  // inner light: a small additive heart so the core blooms (bloom-friendly, under the threshold at rest)
  if (P.glow > 0.05) {
    const sp = glowSprite(core.clone().multiplyScalar(0.9), Math.min(0.55, 0.18 + P.glow * 0.6), r * 1.6); own.push(sp.material);
    body.add(sp);
  }
  const aura = has('aura');
  if (aura || P.glow > 0.05) {
    const op = aura ? Math.min(0.5, (0.12 + P.glow * 0.3) * (0.8 + 0.4 * aura.intensity)) : Math.min(0.22, 0.06 + P.glow * 0.25);
    const sp = glowSprite(colorOf(aura && aura.color, core), op, r * (2.8 + P.glow * 2.4)); own.push(sp.material);
    body.add(sp);
  }
  const ray = has('warm-ray');
  if (ray) {                                           // first clarity: a soft cone of light from above
    const m = rayMaterial(colorOf(ray.color, core), 0.07 + 0.09 * ray.intensity); own.push(m);
    const cone = new THREE.Mesh(warmRayGeo(), m); cone.scale.set(r * 1.5, r * 7.5, r * 1.5); cone.position.y = r * 0.6;
    cone.raycast = noRay; cone.renderOrder = 7; group.add(cone);
  }
  const dyn = [];
  const dust = has('dust');
  if (dust && dust.particles) {                        // unrefined potential: grit drifting down
    const n = dust.particles, pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = rnd() * 6.283, rr = r * (0.8 + rnd() * 1.2); pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 2] = Math.sin(a) * rr; ph[i] = rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); own.push(g);
    const pm = pointsMat(colorOf(dust.color, core), 0.04 * Math.max(0.6, scale), 0.45); own.push(pm);
    const pts = new THREE.Points(g, pm); pts.raycast = noRay; pts.frustumCulled = false; group.add(pts); dyn.push({ kind: 'dust', obj: pts, ph, r });
  }
  if (glint && glint.particles) {                      // the idea refracts into uses: twinkling glints
    const n = glint.particles, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = i * 2.39996, y = (i / n - 0.5) * 1.6; pos[i * 3] = Math.cos(a) * r * 1.05; pos[i * 3 + 1] = y * r; pos[i * 3 + 2] = Math.sin(a) * r * 1.05; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); own.push(g);
    const pm = pointsMat(colorOf(glint.color, core).multiplyScalar(1.4), 0.09 * r); own.push(pm);
    const pts = new THREE.Points(g, pm); pts.raycast = noRay; body.add(pts); dyn.push({ kind: 'glint', obj: pts, base: 0.09 * r });
  }
  const mo = has('motes');
  if (mo && mo.particles) {                            // survived scrutiny: motes circling it
    const n = Math.max(6, Math.round(mo.particles * (0.5 + 0.5 * mo.intensity))), pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { ph[i] = rnd() * 6.283; pos[i * 3 + 1] = (rnd() - 0.5) * r * 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); own.push(g);
    const pm = pointsMat(colorOf(mo.color, core).multiplyScalar(1.6), 0.07 * Math.max(0.6, scale)); own.push(pm);
    const pts = new THREE.Points(g, pm); pts.raycast = noRay; pts.frustumCulled = false; group.add(pts); dyn.push({ kind: 'motes', obj: pts, ph, r });
  }
  const rg = has('rings');
  if (rg) {                                            // bound by tested arguments: one ring per hold
    const m = addMat(colorOf(rg.color, core).multiplyScalar(1.2), 0.7); own.push(m);
    for (let i = 0; i < Math.min(3, val.held || 0); i++) {
      const t = new THREE.Mesh(ringGeo(), m); t.scale.setScalar(r * (1.35 + 0.18 * i)); t.rotation.set(Math.PI / 2 + i * 0.7, i * 1.1, 0);
      t.raycast = noRay; body.add(t); dyn.push({ kind: 'ring', obj: t, w: 0.25 + 0.12 * i });
    }
  }
  const hr = has('halo-rings');
  if (hr) {                                            // points to the whole it transforms: a slow double halo
    const m = addMat(colorOf(hr.color, core).multiplyScalar(1.4), 0.6); own.push(m);
    for (let i = 0; i < 2; i++) {
      const t = new THREE.Mesh(ringGeo(), m); t.scale.setScalar(r * (0.75 + 0.3 * i)); t.rotation.x = Math.PI / 2; t.position.y = r * (1.6 + 0.25 * i);
      t.raycast = noRay; group.add(t); dyn.push({ kind: 'halo', obj: t, w: (i ? -1 : 1) * 0.4 });
    }
  }
  const sg = sigil && has('sigil');
  if (sg && sg.figure) {                               // its place in the sacred order, drawn in light beneath it
    const m = new THREE.LineBasicMaterial({ color: colorOf(sg.color, core).multiplyScalar(1.2), transparent: true,
      opacity: Math.min(0.7, 0.2 + 0.42 * sg.intensity), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); own.push(m);
    const l = new THREE.LineSegments(sigilGeo(sg.figure), m);
    l.scale.setScalar(r * (1.7 + 0.5 * Math.min(1, sg.intensity))); l.position.y = sigilY ?? -r * 1.12;
    l.raycast = noRay; l.renderOrder = 6; group.add(l); dyn.push({ kind: 'sigil', obj: l, w: 0.06 + 0.05 * sg.intensity });
  }

  // in doubt (ctx.doubts: ui/dreams.js, the owner's alone): a small dark moon goes round it until he has decided
  let moon = null, looked = 0;
  function doubted(t) {
    const on = !!(ctx && ctx.doubts && k !== 'spark' && ctx.doubts.has(Number(stone.id)));
    if (on === !!moon) return;
    if (!on) { group.remove(moon.obj); for (const o of moon.own) o.dispose(); moon = null; return; }
    const g = new THREE.IcosahedronGeometry(r * 0.17, 2), m = new THREE.MeshStandardMaterial({ color: 0x05060f, roughness: 0.22, metalness: 0.5, emissive: 0x2b3478, emissiveIntensity: 0.35 });
    const lm = addMat(new THREE.Color(0x7f8de0), 0.34), o = new THREE.Group(), path = new THREE.Mesh(ringGeo(), lm), ball = new THREE.Mesh(g, m);
    path.scale.setScalar(r * 1.62); path.rotation.x = Math.PI / 2; o.rotation.set(0.42, 0, 0.2); o.add(path, ball); for (const x of [path, ball]) x.raycast = noRay;
    group.add(o); moon = { obj: o, ball, own: [g, m, lm] };
  }

  const spin = 0.12 + 0.2 * (1 - (Number(val.value) || 0)) * 0.5, bobPh = (seed % 628) / 100;
  const title = firstWords(stone.claim) || (k === 'spark' ? 'A spark' : 'A stone');
  const interact = { kind: 'stone', id: stone.id, title, sub: (P.stage + (typeof val.value === 'number' ? ' · ' + val.value.toFixed(2) : '')) + (k === 'spark' ? ' · spark' : ''), data: publicStone(stone) };
  group.userData.stone = { radius: r, stage: P.stage };

  return {
    object: group, interact, radius: r, stage: P.stage, params: P, mesh,
    /** Brighten for hover / focus (0..1); shared materials, so it lights every stone of the same value. */
    setHover(on) { mat.userData.stone.uHover.value = on ? 1 : 0; },
    update(t, dt) {
      time.value = t;
      mesh.rotation.y += dt * spin;
      if (bob) body.position.y = Math.sin(t * 0.9 + bobPh) * 0.06 * r;
      if (t - looked > 1 || t < looked) { looked = t; doubted(t); }
      if (moon) { const a = t * 0.55 + bobPh; moon.ball.position.set(Math.cos(a) * r * 1.62, 0, Math.sin(a) * r * 1.62); }
      for (const d of dyn) {
        if (d.kind === 'ring' || d.kind === 'halo') d.obj.rotation.z += dt * d.w;
        else if (d.kind === 'sigil') d.obj.rotation.y += dt * d.w;
        else if (d.kind === 'glint') d.obj.material.size = d.base * (0.55 + 0.75 * Math.max(0, Math.sin(t * 3.1 + bobPh)));
        else if (d.kind === 'dust') {
          const p = d.obj.geometry.attributes.position;
          for (let i = 0; i < d.ph.length; i++) { const y = ((d.ph[i] - t * 0.12) % 1 + 1) % 1; p.setY(i, (y - 0.3) * d.r * 3); }
          p.needsUpdate = true;
        } else if (d.kind === 'motes') {
          const p = d.obj.geometry.attributes.position;
          for (let i = 0; i < d.ph.length; i++) {
            const a = d.ph[i] + t * (0.3 + (i % 5) * 0.08), rr = d.r * (1.5 + 0.5 * Math.sin(i * 1.7));
            p.setXYZ(i, Math.cos(a) * rr, Math.sin(a * 2 + i) * d.r * 0.9, Math.sin(a) * rr);
          }
          p.needsUpdate = true;
        }
      }
    },
    dispose() { for (const o of [...own, ...(moon ? moon.own : [])]) { try { o.dispose(); } catch (e) { /* already freed */ } } own.length = 0; moon = null; },
  };
}

// ------------------------------------------------------------------ shattered stones (the reliquary)
let shardGeo = null;
function shardGeometry() {
  if (shardGeo) return shardGeo;
  // a long, thin, broken sliver: a skewed bipyramid with a sheared top
  const g = new THREE.OctahedronGeometry(1, 0); g.scale(0.22, 1, 0.12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.5) p.setXYZ(i, p.getX(i) + 0.18, p.getY(i) * 0.7, p.getZ(i) + 0.05);
  g.computeVertexNormals(); shardGeo = g; return g;
}
/**
 * A shattered stone: a cluster of dark crystal slivers around a dim broken heart.
 * -> { object, update, dispose, interact, radius }
 */
export function makeShards(ctx, shattered, { scale = 1, hue = null } = {}) {
  shattered = shattered || {};
  const val = shattered.value && typeof shattered.value === 'object' ? shattered.value : { value: 0.3, stage: 'cut', held: 0 };
  const P0 = stoneParams(val, { hue });
  const P = { ...P0, crack: 1, dim: 1, glow: P0.glow * 0.6 + 0.08, facet: 1, lump: 0, held: 0 };
  const seed = valueSeed(val), rnd = seededRand(seed + 5);
  const r = P0.radius * scale;
  const group = new THREE.Group(); group.name = 'shards';
  const mat = stoneMaterial(P, 0.4);
  const shadows = !!(ctx && ctx.engine && ctx.engine.tier.shadows > 0);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(shardGeometry(), mat);
    const a = i / n * Math.PI * 2 + rnd() * 0.5, d = r * (0.25 + rnd() * 0.9), s = r * (0.5 + rnd() * 0.7);
    m.position.set(Math.cos(a) * d, s * 0.55, Math.sin(a) * d);
    m.rotation.set((rnd() - 0.5) * 1.6, rnd() * 6.28, (rnd() - 0.5) * 1.9 + (d > r * 0.7 ? Math.sign(Math.cos(a)) * 0.8 : 0));
    m.scale.setScalar(s); m.castShadow = shadows; group.add(m);
  }
  const core = hsl(P.core);
  const own = [];
  const ember = glowSprite(core.clone().lerp(new THREE.Color(1, 0.45, 0.3), 0.5), 0.28, r * 2.2); ember.position.y = r * 0.3; group.add(ember); own.push(ember.material);
  // the broken figure on the floor: an arc of the ring that was
  const lm = new THREE.LineBasicMaterial({ color: core.clone().multiplyScalar(0.8), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); own.push(lm);
  const v = []; for (let i = 0; i < 40; i++) { if (i % 9 === 4 || i % 13 === 7) continue; const a = i / 40 * 6.283, b = (i + 1) / 40 * 6.283; v.push(Math.cos(a), 0, Math.sin(a), Math.cos(b), 0, Math.sin(b)); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); own.push(lg);
  const ring = new THREE.LineSegments(lg, lm); ring.scale.setScalar(r * 1.9); ring.position.y = 0.01; ring.raycast = noRay; group.add(ring);
  const interact = { kind: 'stone', id: shattered.id, title: firstWords(shattered.claim) || 'A shattered stone', sub: 'shattered', data: { ...publicStone(shattered), shattered: true } };
  return {
    object: group, interact, radius: r,
    update(t) { time.value = t; ember.material.opacity = 0.2 + 0.08 * Math.sin(t * 0.7 + seed); },
    dispose() { for (const o of own) { try { o.dispose(); } catch (e) { /* freed */ } } },
  };
}

// ------------------------------------------------------------------ sparks (the quarry)
/** A spark from the quarry: a small ore stone with an ember of possibility.  -> same contract as makeStone */
export function makeSpark(ctx, spark, opts = {}) {
  spark = spark || {};
  const a = spark.assay || spark.raw || {};
  const keys = ['novelty', 'direction_change', 'hard_to_refute', 'usefulness', 'transcendence'];
  const nums = keys.map(k => Number(a[k])).filter(Number.isFinite);
  const v = nums.length ? nums.reduce((s, x) => s + x, 0) / nums.length : 0.2;
  const stone = { id: spark.id, claim: spark.claim, source: spark.source, timestamp: spark.timestamp, persona: spark.persona,
    value: { value: Math.round(v * 1000) / 1000, stage: 'ore', held: 0 }, assay: a.gate || a.reason ? { gate: a.gate, impact_tier: a.impact_tier } : undefined };
  const s = makeStone(ctx, stone, { ...opts, kind: 'spark' });
  const ember = glowSprite(new THREE.Color(1.0, 0.62, 0.32), 0.32, s.radius * 2.6); s.object.add(ember);
  const base = s.update, dispose = s.dispose, ph = (Math.round(v * 1000) % 100) / 16;
  s.update = (t, dt) => { base(t, dt); ember.material.opacity = 0.22 + 0.12 * Math.max(0, Math.sin(t * 2.3 + ph)); };
  s.dispose = () => { dispose(); ember.material.dispose(); };
  s.interact.sub = 'spark · ore' + (a.impact_tier ? ' · ' + a.impact_tier : '');
  return s;
}

export { tokens as stoneTokens };
