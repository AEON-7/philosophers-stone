// A persona who has no body of their own yet, called to the visitor (docs/SUMMON.md, "Who has no body yet"). The form says what it
// is: nobody's face and nobody's body, somebody under silk, and it glides and does not pretend to walk. Two forms, one switch:
//
//   light    a slender veiled figure of pearl light with a gold edge; the persona's own colour is only a breath in the folds and the halo
//   veiled   the same figure in heavy pearl silk, solid, which the realm's own lamps light
//
// Both bear the persona's portrait on the breast, in gold, lit from within and always turned to him. The silk breathes, trails behind
// while it glides; in greeting they bow a little and the portrait brightens.
//
//   const f = await makeForm(ctx, { persona, name, color, portrait, form })   -> { object, height, set({ k, talk, t, speed, greet, turn }), dispose() }
//   k: 0..1 how far they are here.  portrait: { url, face: [x, y, h] } (the face kit's own still and where the face is in it) or null
import { THREE } from '../core/engine.js';
import { veiled } from '../world/places/mystics-veil.js';

export const FORMS = ['light', 'veiled'];
const TALL = 1.8;

/** What the silk does, the same in both forms: a slow breath, a sway at the hem, and a train while it glides. */
const MOVE = `
uniform float uTime, uSpeed;
vec3 silk( vec3 p ) {
  float h = clamp( p.y / 1.8, 0.0, 1.0 ), low = 1.0 - h, low2 = low * low, back = 0.5 - 0.5 * clamp( p.z * 5.0, -1.0, 1.0 );
  float chest = smoothstep( 0.95, 1.2, p.y ) * ( 1.0 - smoothstep( 1.3, 1.5, p.y ) );
  p.z += chest * ( 0.007 + 0.007 * sin( uTime * 1.25 ) ); p.x *= 1.0 + chest * 0.012 * sin( uTime * 1.25 );
  float a = p.x * 9.0 + p.z * 7.0;
  p.x += low2 * ( 0.016 * sin( uTime * 0.8 + a ) ) + 0.012 * sin( uTime * 0.42 ) * h; p.z += low2 * 0.014 * sin( uTime * 1.05 + a * 1.4 );
  p.z -= uSpeed * low2 * ( 0.07 + 0.30 * back ) * ( 1.0 + 0.10 * sin( uTime * 3.1 + p.x * 14.0 ) );
  return p;
}`;
const VERT = `
attribute vec2 aOcc; varying vec3 vN, vV, vW, vP; varying float vH, vO; ${MOVE}
void main() {
  vec3 p = silk( position ); vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  vN = normalize( normalMatrix * normal ); vW = normalize( mat3( modelMatrix ) * normal ); vV = -mv.xyz; vH = position.y; vP = position; vO = aOcc.x;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform vec3 uColor; uniform float uTime, uK, uTalk; varying vec3 vN, vV, vW, vP; varying float vH, vO;
void main() {
  // they gather from the hem upward as they come, and go the same way
  float k = smoothstep( 0.0, 0.25, uK * 1.25 - vH / 1.9 * 0.999 ); if ( k < 0.012 ) discard;
  vec3 n = normalize( vN ), w = normalize( vW ); float face = clamp( abs( dot( n, normalize( vV ) ) ), 0.0, 1.0 ), f = 1.0 - face, rim = f * f * f;
  float up = 0.5 + 0.5 * w.y, side = 0.5 + 0.5 * dot( w, vec3( 0.54, 0.40, 0.74 ) ), fold = smoothstep( 0.02, 0.62, vO ), h = clamp( vH / 1.8, 0.0, 1.0 );
  // pearl: warm where it faces, cool as it turns away, deep in the folds, where their own colour lies as a breath and gathers toward the hem
  vec3 pearl = mix( vec3( 0.74, 0.76, 0.96 ), vec3( 1.0, 0.92, 0.80 ), face * face );
  float low = 1.0 - smoothstep( 0.1, 1.25, vH ), climb = 0.5 + 0.5 * sin( vH * 4.2 - uTime * 0.8 );
  float lit = ( 0.05 + 0.47 * side * side * side + 0.06 * up ) * ( 1.0 - 0.9 * fold );
  vec3 c = pearl * lit * ( 1.0 + 0.35 * uTalk ) + uColor * ( fold * ( 0.16 + 0.16 * climb + 0.22 * uTalk ) + 0.10 * low );
  // where a face would be there is only light, soft, behind the silk
  vec2 q = vec2( vP.x / 0.062, ( vP.y - 1.655 ) / 0.088 ); float glow = exp( -dot( q, q ) ) * smoothstep( 0.0, 0.05, vP.z );
  c += vec3( 1.0, 0.83, 0.58 ) * glow * ( 0.60 + 0.30 * uTalk );
  c += vec3( 1.0, 0.64, 0.22 ) * ( rim * 1.5 + 0.34 * f * f ) * ( 0.65 + 0.35 * h );
  float edge = k * ( 1.0 - k ) * 4.0; c += vec3( 1.0, 0.80, 0.48 ) * edge * 0.7;
  gl_FragColor = vec4( c, k * mix( 0.66, 0.96, clamp( rim + 0.75 * h * h, 0.0, 1.0 ) ) * mix( 0.25, 1.0, smoothstep( 0.0, 0.45, vH ) ) );
}`;

/** A monogram on a dark field in the persona's colour: for whoever has no portrait. */
function monogram(g, S, name, css) {
  const gr = g.createRadialGradient(S / 2, S * 0.42, S * 0.05, S / 2, S / 2, S * 0.6); gr.addColorStop(0, css); gr.addColorStop(1, '#0b0a14');
  g.fillStyle = gr; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#f6e6bd'; g.font = `600 ${Math.round(S * 0.5)}px Cinzel, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText((String(name).replace(/^the\s+/i, '')[0] || '?').toUpperCase(), S / 2, S * 0.53);
}
/** The medallion's face: the portrait cropped round to the head, else the monogram. */
async function medallionTexture(name, css, portrait) {
  const S = 512, O = 1.24, c = document.createElement('canvas'); c.width = S; c.height = Math.round(S * O); const g = c.getContext('2d');
  let img = null;
  if (portrait && portrait.url) try { img = new Image(); img.decoding = 'async'; img.src = portrait.url; await img.decode(); } catch (e) { img = null; }
  if (img && img.naturalWidth) {
    const [fx, fy, fh] = Array.isArray(portrait.face) && portrait.face.length === 3 && portrait.face.every(Number.isFinite) ? portrait.face : [0.5, 0.38, 0.6];
    const tall = Math.min(img.naturalHeight, img.naturalWidth * O, img.naturalHeight * Math.max(0.35, Math.min(1, fh * 1.25))), wide = tall / O;
    const sx = Math.max(0, Math.min(img.naturalWidth - wide, fx * img.naturalWidth - wide / 2)), sy = Math.max(0, Math.min(img.naturalHeight - tall, fy * img.naturalHeight - tall * 0.47));
    g.drawImage(img, sx, sy, wide, tall, 0, 0, S, S * O);
    g.save(); g.scale(1, O); const v = g.createRadialGradient(S / 2, S / 2, S * 0.36, S / 2, S / 2, S * 0.51); v.addColorStop(0, 'rgba(8,6,16,0)'); v.addColorStop(1, 'rgba(8,6,16,.6)'); g.fillStyle = v; g.fillRect(0, 0, S, S); g.restore();
  } else { g.save(); g.scale(1, O); monogram(g, S, name, css); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** The figure's own cut, over height: how wide and how deep the hall's silk is drawn in. A neck, sloping shoulders, a waist, a long skirt. */
const CUT = [[0, 1.02, 1.0], [0.35, 0.86, 0.86], [0.75, 0.74, 0.76], [0.98, 0.63, 0.66], [1.08, 0.62, 0.66], [1.22, 0.74, 0.74], [1.36, 0.82, 0.80], [1.44, 0.74, 0.80], [1.52, 0.72, 0.84], [1.6, 0.86, 0.94], [1.72, 0.9, 0.96], [1.9, 0.9, 0.96]];
const cut = (y, k) => { let i = 0; while (i < CUT.length - 2 && CUT[i + 1][0] < y) i++; const [a, b] = [CUT[i], CUT[i + 1]], f = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), e = f * f * (3 - 2 * f); return a[k] + (b[k] - a[k]) * e; };
export function silkShape() {
  const geo = veiled({ height: TALL, bow: 0.22, seed: 11, segs: 116, rows: 92, cling: 0.4 }), p = geo.attributes.position, o = geo.attributes.aOcc;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const occ = Math.min(1, o.getX(i)), fall = Math.max(0, 1 - y / 1.0);
    // the folded hands of the hall's figure are laid flat: this one has its hands free
    const flat = 0.165 + 0.10 * Math.max(0, 1 - y / 0.9) + 0.05 * Math.max(0, (y - 1.42) / 0.3), over = z - flat * 0.8; if (over > 0 && y < 1.5) z = flat * 0.8 + flat * 0.2 * (1 - Math.exp(-over / (flat * 0.2)));
    const deep = 1 - 0.17 * occ * Math.min(1, fall * 1.6); x *= cut(y, 1) * deep; z *= cut(y, 2) * deep; if (z < 0) z *= 1 + 0.75 * fall * fall;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  // the two edges that meet at the side share one normal: no seam
  const n = geo.attributes.normal, met = new Map(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 5000)).join(); const l = met.get(key); if (l) l.push(i); else met.set(key, [i]); }
  for (const l of met.values()) if (l.length > 1) { let x = 0, y = 0, z = 0; for (const i of l) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } const d = Math.hypot(x, y, z) || 1; for (const i of l) n.setXYZ(i, x / d, y / d, z / d); }
  return geo;
}
let shape = null;                                                        // (the silk is worked out once; every form wears the same)
const silkOf = () => (shape ||= silkShape());
/** A line round the figure at a height, lying on the silk (a circlet, a girdle); dip: how much lower it is in front. */
export function round(geo, y, out = 0.004, dip = 0) {
  const p = geo.attributes.position, N = 40, R = new Array(N).fill(0), at = a => y - dip * Math.max(0, Math.sin(a)) ** 3;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = Math.round((a / (2 * Math.PI) + 1) * N) % N; if (Math.abs(p.getY(i) - at(a)) < 0.022) R[k] = Math.max(R[k], Math.hypot(x, z)); }
  for (let n = 0; n < N; n++) for (let k = 0; k < N; k++) if (!R[k]) R[k] = R[(k + 1) % N] || R[(k + N - 1) % N];
  const S = R.map((r, k) => Math.max(r, (R[(k + 1) % N] + R[(k + N - 1) % N]) / 2)); return S.map((r, k) => { const a = k / N * 2 * Math.PI; return new THREE.Vector3(Math.cos(a) * (r + out), at(a), Math.sin(a) * (r + out)); });
}
/** How far forward the silk stands at a height, a little beside the middle. */
function front(geo, x, y) { const p = geo.attributes.position; let z = 0, best = 9; for (let i = 0; i < p.count; i++) { if (p.getZ(i) < 0) continue; const d = Math.hypot(p.getX(i) - x, p.getY(i) - y); if (d < best) { best = d; z = p.getZ(i); } } return z; }

function bodyOfLight(color) {
  const geo = silkOf().clone(), u = { uColor: { value: color.clone() }, uTime: { value: 0 }, uK: { value: 0 }, uTalk: { value: 0 }, uSpeed: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: true, side: THREE.FrontSide, fog: false }), m = new THREE.Mesh(geo, mat); m.renderOrder = 7;
  return { mesh: m, geo, u, own: [geo, mat], gather: () => {} };
}
function bodyOfSilk(color) {
  const geo = silkOf().clone(), u = { uTime: { value: 0 }, uK: { value: 0 }, uTalk: { value: 0 }, uSpeed: { value: 0 }, uColor: { value: color.clone() } };
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xd8cdbc, roughness: 0.36, metalness: 0, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xffd79a), iridescence: 0.35, iridescenceIOR: 1.4 });
  mat.customProgramCacheKey = () => 'summon-silk';
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOcc; varying float vSO, vSH;' + MOVE).replace('#include <begin_vertex>', 'vec3 transformed = silk( position ); vSO = aOcc.x; vSH = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSO, vSH; uniform vec3 uColor; uniform float uK, uTalk;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif ( uK * 1.05 * 1.85 - vSH < 0.0 ) discard; diffuseColor.rgb *= mix( vec3( 1.0 ), 0.16 * vec3( 1.0 ) + 0.42 * uColor, smoothstep( 0.04, 0.6, vSO ) );')
      // enough light of its own that nobody stands there as a black shape, and a gold line where the silk turns away
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float sf = 1.0 - clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.0, 1.0 ); totalEmissiveRadiance += diffuseColor.rgb * ( 0.07 + 0.05 * uTalk ) + vec3( 1.0, 0.68, 0.28 ) * sf * sf * sf * 0.5 + vec3( 1.0, 0.8, 0.48 ) * smoothstep( 0.06, 0.0, uK * 1.05 * 1.85 - vSH ) * 0.9; }'); };
  const m = new THREE.Mesh(geo, mat); return { mesh: m, geo, u, own: [geo, mat] };
}

export async function makeForm(ctx, { name, color = '#e7c97a', portrait = null, form = 'light' }) {
  const col = new THREE.Color(color), hsl = {}; col.getHSL(hsl); col.setHSL(hsl.h, Math.min(0.62, Math.max(0.25, hsl.s)), Math.min(0.6, Math.max(0.45, hsl.l)));
  const solid = form === 'veiled', body = solid ? bodyOfSilk(col) : bodyOfLight(col), tex = await medallionTexture(name, color, portrait), g = new THREE.Group(), own = [...body.own, tex], gold = ctx.M.get('gold');
  g.name = 'light-form'; body.mesh.castShadow = body.mesh.receiveShadow = false; g.add(body.mesh);
  // the medallion on the breast: gilt rim, the face under it, on a fine chain that lies on the silk
  const R = 0.072, my = 1.265, mz = Math.max(front(body.geo, 0, my - R * 1.2), front(body.geo, 0, my), front(body.geo, 0, my + R * 1.2)) + 0.016, medal = new THREE.Group(), oval = q => q.scale(1, 1.24, 1);
  const disc = oval(new THREE.CircleGeometry(R, 64)), faceM = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, fog: false, toneMapped: true }), face = new THREE.Mesh(disc, faceM), rimG = oval(new THREE.TorusGeometry(R * 1.05, R * 0.085, 14, 80)), rim = new THREE.Mesh(rimG, gold);
  const backM = new THREE.MeshBasicMaterial({ color: 0x9c7a38, transparent: true, opacity: 0, side: THREE.BackSide, fog: false }), back = new THREE.Mesh(disc, backM);
  face.position.z = 0.004; for (const m of [face, rim, back]) { m.renderOrder = 9; m.castShadow = m.receiveShadow = false; medal.add(m); }
  medal.position.set(0, my, mz); g.add(medal); own.push(disc, faceM, rimG, backM);
  const chain = new THREE.Group(); for (const s of [-1, 1]) { const pts = [[0.012, my + R * 1.3], [0.04, 1.40], [0.068, 1.445], [0.088, 1.485]].map(([x, y]) => new THREE.Vector3(s * x, y, front(body.geo, s * x, y) + 0.008)); pts[0].z = mz; const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0032, 6), m = new THREE.Mesh(tube, gold); m.renderOrder = 8; m.castShadow = false; chain.add(m); own.push(tube); } g.add(chain);
  // what holds the silk: a circlet on the brow with a small stone's drop, a girdle that dips in front
  const bands = [[1.715, 0.0042, 0.012], [1.045, 0.0062, 0.045]].map(([y, w, dip]) => { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(round(body.geo, y, 0.002, dip), true), 120, w, 8, true), m = new THREE.Mesh(t, gold); m.renderOrder = 8; m.castShadow = false; m.userData.y = y; g.add(m); own.push(t); return m; });
  // a thin halo behind the head: gold, and a breath of their colour
  const haloG = new THREE.TorusGeometry(0.205, 0.0026, 8, 120), haloM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd890).lerp(col, 0.28), transparent: true, opacity: 0, fog: false, depthWrite: false }), halo = new THREE.Mesh(haloG, haloM); halo.position.set(0, TALL * 0.945, -0.1); halo.renderOrder = 6; g.add(halo); own.push(haloG, haloM);
  const aura = ctx.F.glow({ color: new THREE.Color(0xffe6c2).lerp(col, 0.22).getHex(), size: 1, intensity: 0.2 }), auraC = aura.material.color.clone(); aura.position.set(0, 1.15, -0.2); aura.scale.set(1.35, 2.3, 1); g.add(aura);
  const pool = ctx.F.glow({ color: 0xffd9a0, size: 1, intensity: 0.3 }), poolC = pool.material.color.clone(); pool.position.set(0, 0.06, 0); pool.scale.set(1.3, 0.3, 1); g.add(pool);
  own.push(aura.material, pool.material);
  g.traverse(o => { o.userData.noAO = true; });
  let trail = 0, last = null;
  return {
    object: g, height: 1.98, form, color: col,
    set({ k, talk = 0, t = 0, speed = 0, greet = 0, turn = 0 }) {
      const dt = last === null ? 0 : Math.max(0, Math.min(0.1, t - last)); last = t; trail += (speed - trail) * (1 - Math.exp(-dt * 2.6));            // the train follows late, and settles late
      const u = body.u; u.uK.value = k; u.uTalk.value = talk; u.uTime.value = t; u.uSpeed.value = trail; body.mesh.visible = k > 0.004;
      const m = Math.max(0, Math.min(1, k * 1.8 - 0.8)); faceM.opacity = backM.opacity = m; faceM.color.setScalar(1.12 + 0.25 * talk + 0.35 * greet); rim.scale.setScalar(Math.max(0.001, m)); medal.visible = chain.visible = m > 0.01; for (const b of bands) b.visible = m > 0.5; haloM.opacity = m * (0.75 + 0.15 * talk + 0.1 * greet);
      aura.material.color.copy(auraC).multiplyScalar(k * (solid ? 0.45 : 0.8) * (1 + talk * 0.5)); pool.material.color.copy(poolC).multiplyScalar(k);
      const breath = 0.007 + 0.007 * Math.sin(t * 1.25); medal.position.z = mz + breath; chain.position.z = breath; const lean = 0.012 * Math.sin(t * 0.42) / 1.8; medal.position.x = lean * my; chain.position.x = lean * 1.4; for (const b of bands) b.position.x = lean * b.userData.y; halo.position.x = lean * 1.7; medal.rotation.y = Math.max(-0.6, Math.min(0.6, turn));
    },
    dispose() { ctx.F.forget?.(g); g.removeFromParent(); for (const o of own) o.dispose?.(); },
  };
}
