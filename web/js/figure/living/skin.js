// The light in the skin, the wet eye and the fine hair, as small additions to three.js physical materials (r187).
// dress(root, THREE, opts): takes the scene of a head.glb made by ../build.py and gives its meshes their materials.
// Nothing is downloaded, no dependency but three.js. Every number that is a matter of taste is in LOOK.
export const LOOK = {
  skin: {
    glow: 0.045,                          // a trace of the skin's own colour given back in shadow: "lit from within"
    hold: [0.75, 0.45, 0.20],            // how far pigment, skin in sky light and skin in lamp light keep their own colour (0: as the light is)
    scatter: [0.42, 0.17, 0.10],          // how far light creeps round a form of 1 cm radius: red far, blue hardly
    thin: [4.2, 1.35, 0.75],              // mm of flesh after which light from behind falls to 1/e
    thinGain: 1.0,
    dew: 0.36, dewRough: 0.66,            // share and tightness of the second, wetter gloss
    selfShadow: 1.0, normal: 1.0,
    leaf: [0.30, 900.0],                 // gold leaf: how crumpled, and facets to one unit of the map (about 0.3 mm each)
    gloss: [0.06, 0.20],                   // the lamp behind her glances off the side of her face: its gloss is held back above the first number and rises at most by the second
    knee: [0.62, 0.30], ember: [1.40, 0.90, 0.46],      // the hot shine on the cheeks: above the first number it is held back (the second: by how much at most it still rises) and turns to gold
    lip: [0.95, 1.12, 0.325],                     // the skin over the upper lip in sky light: how far it keeps its own warm colour, a little more of it, and how much green there may be to the red
    sheen: [0.16, 0.075, 0.04], sheenRough: 0.42, specular: 0.9, ior: 1.42, env: 1.0,
  },
  eye: { iris: { lid: [74, 25, 3], deep: [148, 66, 5], gold: [226, 136, 22], burn: [255, 200, 74], rim: [46, 14, 3], pupil: [30, 9, 3] }, glow: 0.9, pupil: [0.18, 0.33], irisDepth: 0.22, white: [0.86, 0.75, 0.66], corner: [0.58, 0.30, 0.23], catch: 2.2, catchDir: [-0.16, 0.44, 0.88], catchSize: 0.012, env: 0.35 },
  mouth: { soft: [0.44, 0.44], teeth: [1.0, 0.77, 0.49], teethShade: [1.0, 0.69, 0.53], teethLight: 3.1, teethRough: 0.32, teethDeep: 0.026, tongue: [0.84, 0.205, 0.150], tongueLight: 1.45, tongueDeep: 0.026, gum: [0.42, 0.115, 0.095], glow: 0.05, lining: [0.50, 0.10], dark: [0.020, 0.020], floor: [0.042, 0.0088, 0.0063] },   // lining: light on it behind the lips and at the back, mouth open
  gold: { stone: 1.0, metal: 0.35, env: 1.9, worn: 0.12, lamp: [[150, 66, 6], [236, 150, 26], [255, 206, 84]] },   // a stone from its edge to its heart, as shown on the screen
};
// What the scene must give so that the realm's tone curve (AgX, exposure 1) shows exactly this sRGB colour: the curve run
// backwards. A burning gold asked for directly comes out peach, because the curve pales bright colours on purpose.
export function shown(rgb, k = 1) {
  const mul = (m, v) => [0, 1, 2].map(i => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]);
  const inv = (m) => { const [a, b, c] = m, d = a[0] * (b[1] * c[2] - c[1] * b[2]) - b[0] * (a[1] * c[2] - c[1] * a[2]) + c[0] * (a[1] * b[2] - b[1] * a[2]);
    return [[(b[1] * c[2] - c[1] * b[2]) / d, (c[1] * a[2] - a[1] * c[2]) / d, (a[1] * b[2] - b[1] * a[2]) / d], [(c[0] * b[2] - b[0] * c[2]) / d, (a[0] * c[2] - c[0] * a[2]) / d, (b[0] * a[2] - a[0] * b[2]) / d], [(b[0] * c[1] - c[0] * b[1]) / d, (c[0] * a[1] - a[0] * c[1]) / d, (a[0] * b[1] - b[0] * a[1]) / d]]; };
  const to2020 = [[0.6274, 0.0691, 0.0164], [0.3293, 0.9195, 0.0880], [0.0433, 0.0113, 0.8956]], IN = [[0.856627153315983, 0.137318972929847, 0.11189821299995], [0.0951212405381588, 0.761241990602591, 0.0767994186031903], [0.0482516061458583, 0.101439036467562, 0.811302368396859]], OUT = [[1.1271005818144368, -0.1413297634984383, -0.14132976349843826], [-0.11060664309660323, 1.157823702216272, -0.11060664309660294], [-0.016493938717834573, -0.016493938717834257, 1.2519364065950405]];
  const curve = (x) => 15.5 * x ** 6 - 40.14 * x ** 5 + 31.96 * x ** 4 - 6.868 * x ** 3 + 0.4298 * x * x + 0.1191 * x - 0.00232;
  let c = rgb.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); c = mul(to2020, c).map(v => Math.max(v, 0) ** (1 / 2.2)); c = mul(inv(OUT), c);
  c = c.map(y => { let a = 0.02, b = 0.97; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; curve(m) < y ? a = m : b = m; } return 2 ** ((a + b) / 2 * 16.5 - 12.47393); });
  return mul(inv(to2020), mul(inv(IN), c)).map(v => v * k);
}
const f3 = (a) => 'vec3(' + a.map(x => Number(x).toFixed(5)).join(',') + ')';

const SKIN_PARS = /* glsl */`
  varying vec4 vVisA, vVisB; varying vec3 vVisC;
  uniform mat3 normalMatrix;
  uniform vec2 uShutW; uniform vec4 uShutB; uniform sampler2D uShutT;     // the lids' other coat of paint: how far each lid is shut (her left, right), where the picture lies, the picture
  uniform vec2 uFold;                                  // the line of the upper lids' fold, her left and right: 1 open, less as the lid shuts
  uniform vec3 uScatter, uThin; uniform vec4 uSkinA;     // uSkinA: dew, dewRough, selfShadow, thinGain
  uniform vec3 uHold;                                   // pigment, sky, lamp: how far each keeps its own colour in coloured light
  vec3 ctNs = vec3(0.0), ctNw = vec3(0.0); float ctPig = 0.0, ctLeaf = 0.0, ctBlue = 0.0, ctLip = 0.0, ctWide = 0.0; vec3 ctC = vec3(0.0, 60.0, 0.0);   // paint on the skin 0..1; gold leaf 0..1; sky's last term, flesh mm (never below 0: see main), curvature
  float ctLum(vec3 c){ return dot(c, vec3(0.30, 0.55, 0.15)); }
  float ctH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float ctV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ctH(i), ctH(i + vec2(1, 0)), f.x), mix(ctH(i + vec2(0, 1)), ctH(i + vec2(1, 1)), f.x), f.y) * 2.0 - 1.0; }
  vec2 ctNoise2(vec2 p){ return vec2(ctV(p), ctV(p + 41.7)); }
  float ctSH(vec3 d, float a1, float a2){                 // sky seen in direction d (head space); a1, a2: 1 for a ray, 2/3 and 1/4 for a dome
    return 0.282095 * vVisA.x + a1 * 0.488603 * (vVisA.y * d.y + vVisA.z * d.z + vVisA.w * d.x)
      + a2 * (1.092548 * (vVisB.x * d.x * d.y + vVisB.y * d.y * d.z + vVisB.w * d.x * d.z) + 0.315392 * vVisB.z * (3.0 * d.z * d.z - 1.0) + 0.546274 * vVisC.x * (d.x * d.x - d.y * d.y));
  }
#ifdef CT_REST_N                                         // a bent limb: from the way the surface looks now to the way it looked when its shade was baked
  vec3 ctRest(vec3 v){ vec3 d = normalize(v * normalMatrix), a = normalize(vNowN), b = normalize(vRestN), c = cross(a, b); float h = dot(a, b); return h < -0.95 ? d : d + cross(c, d) + cross(c, cross(c, d)) / (1.0 + h); }
#else
  vec3 ctRest(vec3 v){ return normalize(v * normalMatrix); }
#endif
  float ctVis(vec3 L){ return mix(1.0, smoothstep(0.02, 0.98, ctSH(ctRest(L), 1.0, 1.0)), uSkinA.z); }
  float ctDome(vec3 N){ return mix(1.0, clamp(ctSH(ctRest(N), 0.6667, 0.25), 0.0, 1.0), uSkinA.z); }
  vec3 ctBleed(float s){ s = clamp(s, 1e-4, 1.0); return vec3(pow(s, 0.72), pow(s, 1.0), pow(s, 1.12)); }        // a shadow's edge on skin is warm
`;
const RE_SKIN = /* glsl */`
void RE_Direct_Skin( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 L = directLight.direction; float v = ctVis(L), skin = 1.0 - ctPig, fine = dot(geometryNormal, L), broad = dot(ctNs, L);
  vec3 nd = mix(vec3(fine), vec3(broad), vec3(0.85, 0.55, 0.35));
  vec3 w = clamp(uScatter * (0.35 + 0.9 * clamp(ctC.z, 0.0, 1.6)) + ctWide * vec3(1.0, 0.8, 0.7), 0.0, 0.9) * skin;
  vec3 q = clamp((nd + w) / (1.0 + w), 1e-4, 1.0); vec3 diff = pow(q, 1.0 + w) / (1.0 + 0.35 * w);
  vec3 vis = mix(ctBleed(v), vec3(v), ctPig);
  vec3 back = skin * exp(-ctC.y / uThin) * clamp(0.25 - broad, 0.0, 1.0) * uSkinA.w * (0.25 + 0.75 * v);
  // three's own gloss, sheen and Fresnel, with their shared terms reckoned once
  vec3 irr = saturate(fine) * v * directLight.color, H = normalize(L + geometryViewDir);
  float nl = saturate(fine), nv = saturate(dot(geometryNormal, geometryViewDir)), nh = saturate(dot(geometryNormal, H)), vh = saturate(dot(geometryViewDir, H));
  #ifdef USE_SHEEN
    sheenSpecularDirect += skin * irr * material.sheenColor * (D_Charlie(material.sheenRoughness, nh) * V_Neubelt(nv, nl));
  #endif
  #ifdef CT_LITE      /* the light version for weak chips: one gloss in place of two */
  float g = D_GGX(pow2(max(material.roughness, 0.045)), nh) * V_GGX_SmithCorrelated(pow2(max(material.roughness, 0.045)), nl, nv);
  #else
  float dew = min(uSkinA.x * mix(0.35, 1.7, smoothstep(0.56, 0.42, material.roughness)) * mix(1.0, 0.45, ctLip) * skin, 0.9);   // wetter where the map is smoother: brow, nose, cheekbone, lips
  float a1 = pow2(max(material.roughness, 0.045)), a2 = pow2(max(material.roughness * uSkinA.y, 0.12));
  float g = mix(D_GGX(a1, nh) * V_GGX_SmithCorrelated(a1, nl, nv), D_GGX(a2, saturate(dot(ctNw, H))) * V_GGX_SmithCorrelated(a2, saturate(dot(ctNw, L)), saturate(dot(ctNw, geometryViewDir))), dew);
  #endif
  reflectedLight.directSpecular += irr * g * mix(1.0, 0.30, ctPig * (1.0 - ctLeaf)) * F_Schlick(material.specularColorBlended, material.specularF90, vh);
  vec3 F = F_Schlick(material.specularColor, material.specularF90, vh);
  vec3 lc = mix(directLight.color, vec3(ctLum(directLight.color)) * mix(vec3(1.06, 0.98, 0.88), vec3(0.92, 0.98, 1.10), ctPig), mix(uHold.z, uHold.x, ctPig));
  reflectedLight.directDiffuse += lc * (diff * vis + back) * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
}
`;

function skinMaterial(THREE, src, look, hasMaps = !!(src.map && src.normalMap && src.roughnessMap), inner = null) {
  const L = look.skin, isFace = hasMaps && /^skin_(0|face)/.test(src.name);
  const m = new THREE.MeshPhysicalMaterial({ name: src.name, color: src.color, map: src.map, roughness: src.roughness, roughnessMap: src.roughnessMap, metalness: /^skin_(0|face)/.test(src.name) && src.roughnessMap ? 1 : 0, metalnessMap: /^skin_(0|face)/.test(src.name) ? src.roughnessMap : null,
    normalMap: src.normalMap, normalScale: new THREE.Vector2(L.normal, -L.normal), sheen: 1, sheenColor: new THREE.Color(...L.sheen), sheenRoughness: L.sheenRough, specularIntensity: L.specular, ior: L.ior, envMapIntensity: L.env });
  for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) { t.anisotropy = 8; }
  const u = m.userData.uniforms = { uScatter: { value: new THREE.Vector3(...L.scatter) }, uThin: { value: new THREE.Vector3(...L.thin) }, uSkinA: { value: new THREE.Vector4(L.dew, L.dewRough, L.selfShadow, L.thinGain) }, uGlow: { value: L.glow }, uHold: { value: new THREE.Vector3(...L.hold) }, uLeaf: { value: new THREE.Vector2(...L.leaf) }, uFold: { value: new THREE.Vector2(1, 1) } }, fold = !!(src.userData && src.userData.fold), sb = src.emissiveMap && src.userData.shut;
  if (sb) { src.emissiveMap.anisotropy = 8; Object.assign(u, { uShutT: { value: src.emissiveMap }, uShutW: { value: new THREE.Vector2(0, 0) }, uShutB: { value: new THREE.Vector4(sb[0], 1 - sb[3], 1 / (sb[2] - sb[0]), 1 / (sb[3] - sb[1])) } }); }
  m.onBeforeCompile = (s, gpu) => {
    // a chip that hands on few rows from corner to pixel (some phones: 15) gets no second copies: the numbers themselves are then read inside the triangle
    const lean = !!inner && (look.lean || (gpu && gpu.capabilities && gpu.capabilities.maxVaryings < 24)), CV = lean ? 'centroid varying' : 'varying';
    Object.assign(s.uniforms, u, inner || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (inner ? 'uniform vec3 uFront; uniform float uOpen; centroid varying float vIn; ' + (lean ? '' : 'centroid varying vec4 vCenA, vCenB; centroid varying vec3 vCenC, vCenN; centroid varying vec2 vCenU; ') : '') + `attribute vec4 _visa, _visb; attribute vec3 _visc; ${CV} vec4 vVisA, vVisB; ${CV} vec3 vVisC;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVisA = _visa; vVisB = _visb; vVisC = _visc;' + (inner ? ` vIn = 0.0;
// the lining and the inner edge of the lips (points the baked light calls more or less shut in): as baked behind closed lips, the lining black; open, light comes in, warm in front and dark toward the throat
{ vec3 p = position - uFront, q = p / vec3(0.034, 0.018, 0.090); float d = max(-p.z, 0.0), t = 3.5449 * mix(${f1(look.mouth.lining[1])}, ${f1(look.mouth.lining[0])}, exp(-d / 0.019));
  if (dot(abs(_visa.yzw), vec3(1.0)) < 1e-4) { if (abs(p.x) < 0.045 && abs(p.y) < 0.036 && d < 0.115) { vVisA.x = t * uOpen; vIn = smoothstep(0.010, 0.026, d); } }      // the bag of the mouth
  else if (dot(q, q) < 1.0) { float k = smoothstep(2.1, 0.5, _visa.x) * smoothstep(1.0, 0.8, dot(q, q)) * uOpen; vVisA = mix(vVisA, vec4(max(t, _visa.x), 0.0, 0.0, 0.0), k); vVisB *= 1.0 - k; vVisC.x *= 1.0 - k; } }${lean ? '' : '\nvCenA = vVisA; vCenB = vVisB; vCenC = vVisC;'}` : ''));
    if (inner && !lean) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCenN = vNormal;\n#ifdef USE_MAP\nvCenU = vMapUv;\n#endif');
    const C = THREE.ShaderChunk;
    // The skin's maps share one set of coordinates, so they travel once. With a copy for each map, an Intel chip in the
    // realm now and then gave one triangle on her nose scrambled numbers (seen: view position, flesh), a dark speck. This makes it nearly nothing, not nothing.
    if (hasMaps) { const own = ['vNormalMapUv', 'vRoughnessMapUv', 'vMetalnessMapUv'], cut = (t, f) => own.reduce((q, v) => q.replace(new RegExp('varying vec2 ' + v + ';', 'g'), f(v)), t);
      s.vertexShader = s.vertexShader.replace('#include <uv_pars_vertex>', cut(C.uv_pars_vertex, v => 'vec2 ' + v + ';')); s.fragmentShader = s.fragmentShader.replace('#include <uv_pars_fragment>', cut(C.uv_pars_fragment, v => '#define ' + v + ' vMapUv')); }
    const lights = C.lights_fragment_begin.replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? [\s\S]*? : 1\.0);/g, 'directLight.color *= ctBleed( $1 );');
    s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n#ifdef USE_ROUGHNESSMAP\nctPig = 1.0 - smoothstep(0.08, 0.92, texelRoughness.r);\n#endif\n' + (sb ? `if (uShutW.x + uShutW.y > 0.0) { vec2 q = (vMapUv - uShutB.xy) * uShutB.zw, e = smoothstep(0.0, 0.03, q) * smoothstep(0.0, 0.03, 1.0 - q); vec3 c = texture2D(uShutT, clamp(q, 0.0, 1.0)).rgb; float k = mix(uShutW.y, uShutW.x, step(0.5, vMapUv.x)) * e.x * e.y * smoothstep(0.006, 0.03, distance(c, diffuseColor.rgb));
ctPig = mix(ctPig, max(smoothstep(0.02, 0.10, c.b - 0.6 * c.r), smoothstep(0.05, 0.02, ctLum(c))), k); diffuseColor.rgb = mix(diffuseColor.rgb, c, k); }
` : '') + 'metalnessFactor = smoothstep(0.12, 0.55, metalnessFactor) * 0.94; ctLeaf = metalnessFactor; ctLip = (1.0 - ctPig) * smoothstep(0.10, 0.02, abs(diffuseColor.g - diffuseColor.b) / max(diffuseColor.r, 0.05)); ctBlue = ctPig * (1.0 - ctLeaf) * smoothstep(0.02, 0.16, diffuseColor.b - 0.6 * diffuseColor.r);' + (fold && hasMaps ? '\n{ float fo = texture2D(normalMap, vNormalMapUv).b; fo = max(fo - 0.02, 0.0) * 2.7 * mix(uFold.y, uFold.x, step(0.5, vMapUv.x)); diffuseColor.rgb *= exp(-fo * vec3(0.60, 1.0, 1.18)); }' : '')); if (fold && hasMaps) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', C.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); mapN.xy *= normalScale;')); s.fragmentShader = s.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', 'uniform float uGlow; uniform vec2 uLeaf;\n' + C.lights_physical_pars_fragment + RE_SKIN + '\n#undef RE_Direct\n#define RE_Direct RE_Direct_Skin\n')
      .replace('#include <common>', '#include <common>\nfloat lipSkin = 0.0, lipCool = 0.0;\n' + SKIN_PARS)
      .replace('#include <lights_fragment_begin>', `ctNs = normalize(nonPerturbedNormal); ctC = vec3(vVisC.x, max(vVisC.y, 0.0), clamp(vVisC.z, -3.0, 3.0));   // at a triangle's edge the numbers run past their ends: flesh of -20 mm lit the realm blue
        #ifdef USE_MAP
        if (ctLeaf > 0.02) { vec2 c1 = ctNoise2(vMapUv * uLeaf.y), c2 = ctNoise2(vMapUv * uLeaf.y * 0.41 + 5.0); normal = normalize(normal + ctLeaf * uLeaf.x * vec3(c1 * 0.9 + c2, 0.0)); }
        #endif
        ctNw = normalize(mix(normal, ctNs, 0.65));
        ` + lights + '/*HER*/')
      .replace('#include <lights_fragment_maps>', C.lights_fragment_maps + `
        { float ao = ctDome(ctNs); vec3 aoc = mix(ctBleed(ao), vec3(ao), ctPig); vec3 own = mix(vec3(1.10, 0.97, 0.82), vec3(0.90, 0.98, 1.12), ctPig); float hd = mix(uHold.y, uHold.x, ctPig);` + (isFace ? `
          vec2 lq = (vMapUv - vec2(0.5, 0.478)) / vec2(0.125, 0.040); lipCool = irradiance.b / max(irradiance.r, 1e-4); lipSkin = smoothstep(1.0, 0.25, dot(lq, lq)) * smoothstep(0.4, 0.9, lipCool) * (1.0 - ctPig) * (1.0 - ctLip); hd = mix(hd, ${f1(L.lip[0])}, lipSkin); own = mix(own, vec3(1.22, 0.95, 0.72) * ${f1(L.lip[1])}, lipSkin); aoc = mix(aoc, sqrt(aoc), 0.5 * lipSkin);` : '') + `
          irradiance = mix(irradiance, ctLum(irradiance) * own, hd); iblIrradiance = mix(iblIrradiance, ctLum(iblIrradiance) * own, hd); irradiance *= aoc; iblIrradiance *= aoc;
          float so = smoothstep(0.0, 0.9, ctSH(ctRest(reflect(-geometryViewDir, geometryNormal)), 0.85, 0.6)); radiance *= mix(1.0, so, uSkinA.z) * mix(1.0, 0.30, ctPig * (1.0 - ctLeaf));
          totalEmissiveRadiance += diffuseColor.rgb * uGlow * (0.4 + 0.6 * aoc) * (1.0 - 0.6 * ctPig * (1.0 - ctLeaf)); }`);
    if (lean) s.fragmentShader = s.fragmentShader.replace('varying vec4 vVisA, vVisB; varying vec3 vVisC;', 'centroid varying vec4 vVisA, vVisB; centroid varying vec3 vVisC;');
    else if (inner) { const D = 'varying vec4 vVisA, vVisB; varying vec3 vVisC;', [a, b] = s.fragmentShader.split(D);      // centroid: at a triangle's edge the numbers are read inside it. Without it single pixels along her closed lips ran past their ends and flashed white. Only round the mouth: everything else stays to the pixel
      s.fragmentShader = a + D + ' centroid varying vec4 vCenA, vCenB; centroid varying vec3 vCenC, vCenN; centroid varying vec2 vCenU; vec4 ctVA, ctVB; vec3 ctVC;' + b.replace(/\bvVis([ABC])\b/g, 'ctV$1').replace('#include <logdepthbuf_fragment>', '#include <logdepthbuf_fragment>\n{ bool c = vIn > 0.0' + (isFace ? ' || (abs(vMapUv.x - 0.5) < 0.17 && vMapUv.y > 0.47 && vMapUv.y < 0.62)' : '') + '; ctVA = c ? vCenA : vVisA; ctVB = c ? vCenB : vVisB; ctVC = c ? vCenC : vVisC; ctNo = c ? vCenN : vNormal;\n#ifdef USE_MAP\nctUv = c ? vCenU : vMapUv;\n#endif\n}\n#define vNormal ctNo\n#ifdef USE_MAP\n#define vMapUv ctUv\n#endif\n').replace('#include <clipping_planes_fragment>', 'vec3 ctNo; vec2 ctUv;\n#include <clipping_planes_fragment>'); }
    if (inner) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\ncentroid varying float vIn;').replace('#include <opaque_fragment>', `if (vIn > 0.0) { float g = max(ctLum(outgoingLight), 1e-5), o = max(g - ${f1(look.mouth.dark[0])}, 0.0); outgoingLight *= mix(1.0, (g - o + o / (1.0 + o / ${f1(look.mouth.dark[1])})) / g, vIn); outgoingLight = max(outgoingLight, vec3(${look.mouth.floor.map(f1).join(', ')}) * min(${lean ? 'vVisA' : 'vCenA'}.x * 3.0, 1.0) * vIn); }   // the back is a deep red, not a hole (nothing when her lips are closed); her earrings' lamps do not shine through her cheek\n#include <opaque_fragment>`);
    if (isFace) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ float side = (1.0 - ctPig) * (1.0 - ctLip) * smoothstep(0.10, 0.15, abs(vMapUv.x - 0.5)) * smoothstep(0.300, 0.325, vMapUv.y), g = ctLum(reflectedLight.directSpecular), over = max(g - ${f1(L.gloss[0])}, 0.0); if (over > 0.0) reflectedLight.directSpecular *= mix(vec3(1.0), (g - over + over / (1.0 + over / ${f1(L.gloss[1])})) / g * vec3(1.10, 0.94, 0.70), side * smoothstep(0.0, 0.05, over)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', (isFace ? `{ float g = outgoingLight.g / max(outgoingLight.r, 1e-4), d = max(g - ${f1(L.lip[2])}, 0.0) * lipSkin; outgoingLight *= vec3(1.0 + 0.5 * d, 1.0 - 0.9 * d / max(g, 0.1), 1.0 - 1.1 * d / max(g, 0.1)); }\n{ float hot = ctLum(outgoingLight), over = max(hot - ${f1(L.knee[0])}, 0.0) * (1.0 - ctPig) * (1.0 - ctLip) * smoothstep(0.10, 0.15, abs(vMapUv.x - 0.5)) * smoothstep(0.300, 0.325, vMapUv.y); if (over > 0.0) { float to = hot - over + over / (1.0 + over / ${f1(L.knee[1])}); outgoingLight = mix(outgoingLight * (to / hot), ${f3(L.ember)} * to, smoothstep(0.0, 0.35, over) * 0.85); } }\n` : '') + 'outgoingLight = mix(outgoingLight, vec3(outgoingLight.r * 0.30, outgoingLight.g * 1.02, outgoingLight.b * 1.06), ctBlue);   // the tone curve turns blue toward violet: lapis is held blue\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'ct-skin-mouth3' + (isFace ? 'F' : '') + (hasMaps ? 'm' : '') + (fold ? 'f' : '') + (sb ? 's' : '') + (inner ? (look.lean ? 'il' : 'i') : '');
  return m;
}

/** One eye's settings: look.eye, and over it look.eye.L or look.eye.R if the card names them (two eyes of different colour); without them look.eye itself. */
export const eyeOf = (look, name) => { const c = look.eye, o = c[/_L$/.test(name) ? 'L' : 'R']; return o ? { ...c, ...o, iris: { ...c.iris, ...(o.iris || {}) } } : c; };
function eyeMaterial(THREE, src, e, look) {
  const L = eyeOf(look, src.name), n = e.up.length;
  const m = new THREE.MeshPhysicalMaterial({ name: src.name, map: src.map, roughness: 0.42, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: L.env, specularIntensity: 0.12 });
  src.map.anisotropy = 8;
  const u = m.userData.uniforms = { uE: { value: new THREE.Vector4(e.radius, e.limbus, L.irisDepth * e.limbus, L.glow) }, uWhite: { value: new THREE.Vector3(...L.white) }, uCorner: { value: new THREE.Vector3(...L.corner) },
    uUp: { value: new Float32Array(e.up) }, uLo: { value: new Float32Array(e.lo) }, uAz: { value: new THREE.Vector2(...e.az) }, uTurn: { value: new THREE.Matrix3() }, uCatch: { value: new THREE.Vector4(...new THREE.Vector3(...L.catchDir).normalize().toArray(), L.catch) }, uIris: { value: ['lid', 'deep', 'gold', 'burn', 'rim', 'pupil'].map(k => new THREE.Vector3(...shown(L.iris[k]))) }, uPupil: { value: new THREE.Vector2(...L.pupil) }, uCatchSize: { value: L.catchSize }, uSide: { value: e.side === 'L' ? 1 : -1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp, vEv, vEn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEp = position; vEn = normal; vEv = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vEp, vEv, vEn; uniform vec4 uE, uCatch; uniform vec3 uWhite, uCorner; uniform vec3 uIris[6]; uniform vec2 uPupil; uniform float uUp[${n}], uLo[${n}], uCatchSize, uSide; uniform vec2 uAz; uniform mat3 uTurn, normalMatrix;
      float eIris, eLid; vec2 eQ;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
      { vec3 en = normalize(vEn), ev = normalize(vEv); float R = uE.x, l = uE.y, rho = length(vEp.xy);
        vec3 rd = refract(-ev, en, 1.0 / 1.336); float zi = sqrt(max(R * R - l * l, 0.0)) - uE.z * 0.35; float t = (zi - vEp.z) / min(rd.z, -0.05); eQ = (vEp.xy + rd.xy * max(t, 0.0)) / l;
        eIris = vEp.z > 0.0 ? 1.0 - smoothstep(0.94, 1.05, rho / l) : 0.0;
        vec4 ir = texture2D(map, clamp(eQ, -1.0, 1.0) * 0.5 + 0.5);
        vec3 d = uTurn * vEp; float az = atan(d.x, d.z), el = atan(d.y, length(d.xz)), k = clamp((az - uAz.x) / (uAz.y - uAz.x), 0.0, 1.0) * float(${n - 1}); int i = int(min(k, float(${n - 2}))); float f = k - float(i);
        float up = mix(uUp[i], uUp[i + 1], f), lo = mix(uLo[i], uLo[i + 1], f);
        float inn = uSide > 0.0 ? k / float(${n - 1}) : 1.0 - k / float(${n - 1});             // 0 at the nose, 1 at the temple
        float ue = up - el; eLid = mix(0.10, 1.0, 0.45 * smoothstep(-0.03, 0.14, ue) + 0.55 * smoothstep(0.02, 0.42, ue)) * mix(0.72, 1.0, smoothstep(-0.02, 0.09, el - lo)) * mix(0.55, 1.0, smoothstep(0.0, 0.16, inn)) * mix(0.55, 1.0, smoothstep(1.0, 0.80, inn));
        vec2 sp = vEp.xy / R; float ve = vn(sp * vec2(9.0, 60.0) + 7.0 * vn(sp * 9.0)); ve = smoothstep(0.80, 0.97, ve) * smoothstep(0.45, 0.95, abs(sp.x));
        vec3 wh = mix(uWhite, uCorner, 0.75 * smoothstep(0.42, 1.0, abs(sp.x)) + 0.18 * ve); wh *= mix(vec3(0.42, 0.28, 0.20), vec3(1.0), smoothstep(0.98, 1.22, rho / l));
        diffuseColor.rgb = mix(wh, ir.rgb * 0.55, eIris); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, normalMatrix * normalize(vec3(-eQ * 0.45, 1.0)), eIris));`)
      .replace('#include <emissivemap_fragment>', `
        { float q = length(eQ), an = atan(eQ.y, eQ.x);
          float fib = 0.55 * vn(vec2(an * 13.0, q * 3.0)) + 0.45 * vn(vec2(an * 31.0 + 9.0, q * 5.0)), cr = 0.4 * vn(vec2(an * 5.0 + 3.0, q * 6.0)) + 0.6 * vn(eQ * 6.5 + 11.0);   // fine rays of the iris, and its larger folds
          vec2 b = (eQ - vec2(0.0, -0.50)) / vec2(0.66, 0.42); float burn = exp(-dot(b, b)), up = smoothstep(0.62, -0.25, eQ.y);               // burning below, dark amber under the lid: her portrait
          float heat = clamp((0.09 + 0.36 * up + 0.50 * burn) * (0.42 + 0.60 * fib + 0.62 * cr) + 0.10 * exp(-pow(abs(q - 0.40) / 0.08, 2.0)) * up, 0.0, 1.0);
          vec3 g = mix(uIris[0], uIris[1], smoothstep(0.06, 0.32, heat)); g = mix(g, uIris[2], smoothstep(0.30, 0.66, heat)); g = mix(g, uIris[3], smoothstep(0.70, 1.0, heat));
          g = mix(g, uIris[4], smoothstep(0.76, 0.99, q)); float pu = smoothstep(uPupil.x, uPupil.y, q); g = mix(uIris[5], g, pu);
          totalEmissiveRadiance = g * uE.w * eIris; diffuseColor.rgb *= 1.0 - 0.94 * eIris; }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.0; clearcoatSpecularDirect *= 0.0; clearcoatSpecularIndirect *= mix(1.0, 0.5, eIris);')
      .replace('#include <opaque_fragment>', `
        { outgoingLight *= eLid; vec3 r = reflect(-normalize(vViewPosition), normalize(vNormal)); float a = 1.0 - dot(r, uCatch.xyz);
          outgoingLight += vec3(1.0, 0.95, 0.88) * uCatch.w * smoothstep(uCatchSize, uCatchSize * 0.45, a) * smoothstep(0.35, 0.6, eLid); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ct-eye-light1-' + n;
  return m;
}

function hairMaterial(THREE, src, old) {      // old: a head whose hairs carry their direction in _tan (it does not follow a shape or a bone)
  const m = new THREE.MeshPhysicalMaterial({ name: src.name, color: src.color, roughness: 0.55, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.45, specularIntensity: 0.25 });
  const u = m.userData.uniforms = { uResY: { value: 1000 }, uThick: { value: 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (old ? 'attribute vec3 _tan; ' : '') + 'attribute float _hw, _along; uniform float uResY, uThick; varying float vA, vAl;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 T = normalize(${old ? 'normalMatrix * _tan' : 'transformedNormal'}), S = normalize(cross(T, normalize(-mvPosition.xyz)) + vec3(1e-6)); float px = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * uResY);
          float h0 = abs(_hw) * uThick, w = max(h0, 0.55 * px); vA = h0 / w; vAl = _along; mvPosition.xyz += S * sign(_hw) * w; gl_Position = projectionMatrix * mvPosition;
          vNormal = normalize(cross(S, T)); if (vNormal.z < 0.0) vNormal = -vNormal; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA, vAl;').replace('#include <map_fragment>', `diffuseColor.a *= min(1.0, vA * ${src.name === 'lashes' ? '2.2' : '1.25'}) * smoothstep(0.0, 0.03, vAl);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;');
  };
  m.customProgramCacheKey = () => 'ct-hair2-' + src.name + (old ? 'o' : '');
  return m;
}

// The inside of the mouth made by game/mouth/build.py: every point tells how much light from between the lips reaches it, what it is (0 gum, .5 floor, 1 tongue) and
// its place along the tongue (_visc). uLips: the lips' edges now (upper and lower at the middle, corner height, corner width; metres in her resting head), uOpen: how far they stand apart, 0..1.
const MOUTH_VERTEX = 'attribute vec3 _visc; centroid varying vec3 vM; centroid varying vec3 vPose;';
function insideMaterial(THREE, src, u, L) {
  const teeth = src.name === 'teeth', m = new THREE.MeshPhysicalMaterial({ name: src.name, color: 0xffffff, roughness: teeth ? L.teethRough : 0.40, metalness: 0, clearcoat: teeth ? 0.55 : 0.55, clearcoatRoughness: teeth ? 0.16 : 0.20, envMapIntensity: teeth ? 0.32 : 0.30, specularIntensity: 0.5 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MOUTH_VERTEX).replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvPose = transformed; vM = _visc;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      centroid varying vec3 vM; centroid varying vec3 vPose; uniform vec3 uFront; uniform vec4 uLips; uniform float uOpen; float mLight = 1.0, mGloss = 1.0, mLip = 1.0;
      float mH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float mV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mH(i), mH(i + vec2(1, 0)), f.x), mix(mH(i + vec2(0, 1)), mH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment + `\nuniform mat3 normalMatrix;
      void RE_Direct_In( const in IncidentLight l0, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight o ) { IncidentLight l = l0; l.color *= smoothstep(-0.05, 0.55, normalize(l.direction * normalMatrix).z); RE_Direct_Physical( l, p, n, v, cn, m, o ); }      // a lamp beside or behind her does not reach into her mouth
      #undef RE_Direct\n#define RE_Direct RE_Direct_In\n`)
      .replace('#include <map_fragment>', `{ float deep = max(uFront.z - vPose.z, 0.0), side = min(abs(vPose.x) / uLips.w, 1.0), q = side * side, up = mix(uLips.x, uLips.z, q), lo = mix(uLips.y, uLips.z, q);
        float reach = clamp(vM.x, 0.0, 1.0), near = 1.0 - smoothstep(0.004, 0.022, deep);
        float lip = mix(1.0, smoothstep(-0.0012, 0.0019, up - vPose.y) * smoothstep(-0.0010, 0.0014, vPose.y - lo), near);      // the lips' soft shade on what lies just behind them
        ${teeth ? `mLight = ${f1(L.teethLight)} * mix(0.42, 1.0, smoothstep(0.0, 0.34, reach)) * exp(-deep / ${f1(L.teethDeep)}) * mix(0.97, 1.0, uOpen); mLip = mix(0.34, 1.0, lip) * mix(0.72, 1.0, exp(-q * 0.9)) * mix(0.80, 1.0, max(smoothstep(0.12, 0.36, reach), smoothstep(0.010, 0.022, deep))); mGloss = mLight * mix(0.4, 1.0, near);
        diffuseColor.rgb = mix(${f3(L.teethShade)}, ${f3(L.teeth)}, clamp(mLight * 0.55, 0.0, 1.0)) * mix(vec3(1.0), vec3(0.94, 0.87, 0.74), smoothstep(0.25, 1.0, vM.y)) * mix(vec3(0.90, 0.93, 1.0), vec3(1.0), smoothstep(0.02, 0.22, vM.y));      /* the same ivory from front to back: only the light goes; a little warmer toward the gum, a little clearer at the edge */` : `float tongue = smoothstep(0.75, 0.95, vM.y), n = mV(vPose.xz * 2600.0) * 0.6 + mV(vPose.xz * 900.0) * 0.4;
        mLight = mix(mix(0.30, 1.0, sqrt(reach)) * exp(-deep / 0.016), ${f1(L.tongueLight)} * mix(0.70, 1.0, smoothstep(0.0, 0.3, reach)) * exp(-max(deep - 0.006, 0.0) / ${f1(L.tongueDeep)}), tongue) * mix(0.45, 1.0, lip) * mix(0.55, 1.0, uOpen); mGloss = mLight * mix(0.7, 1.0, tongue);
        diffuseColor.rgb = mix(${f3(L.gum)}, ${f3(L.tongue)} * (0.86 + 0.28 * n) * mix(0.72, 1.0, smoothstep(0.0, 0.0022, abs(vPose.x))), tongue);`} }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (teeth ? '' : '{ vec2 g = vPose.xz * 1500.0; normal = normalize(normal + 0.10 * smoothstep(0.75, 0.95, vM.y) * vec3(mV(g) - 0.5, mV(g + 7.0) - 0.5, 0.0)); }'))
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n{ const vec3 own = vec3(1.10, 0.97, 0.84); irradiance = mix(irradiance, dot(irradiance, vec3(0.30, 0.55, 0.15)) * own, 0.8); iblIrradiance = mix(iblIrradiance, dot(iblIrradiance, vec3(0.30, 0.55, 0.15)) * own, 0.8); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.80, 0.68) * ${f1(L.glow)};`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= mGloss; reflectedLight.indirectSpecular *= mGloss; clearcoatSpecularDirect *= mGloss; clearcoatSpecularIndirect *= mGloss;')
      .replace('#include <opaque_fragment>', `outgoingLight *= mLight; { float g = dot(outgoingLight, vec3(0.30, 0.55, 0.15)), o = max(g - ${f1(L.soft[0])}, 0.0); outgoingLight *= (g - o + o / (1.0 + o / ${f1(L.soft[1])})) / max(g, 1e-4); outgoingLight *= mix(vec3(1.06, 0.88, 0.70) * mLip, vec3(1.0), mLip); ${teeth ? '' : `outgoingLight = max(outgoingLight, vec3(${L.floor.map(f1).join(', ')}) * uOpen * smoothstep(0.004, 0.020, uFront.z - vPose.z));`} }   // never glaring, and shaded by the lips\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'ct-inside2-' + src.name; return m;
}
const f1 = (x) => Number(x).toFixed(5);
/** where the edges of her lips are for these weights: [upper, lower, corner height, corner width], metres */
export function lipsAt(L, w) { const r = L.rest.slice(); for (const n in L.move) { const m = L.move[n], a = w[n] || 0; if (n.endsWith('Left')) { const b = w[n.slice(0, -4) + 'Right'] || 0; r[0] += m[0] * (a + b); r[1] += m[1] * (a + b); r[2] += m[2] * (a + b) / 2; r[3] += m[3] * (a + b) / 2; } else if (a) for (let i = 0; i < 4; i++) r[i] += m[i] * a; } return r; }

// Teeth, gums and tongue: wet, warm, and darker the deeper they lie behind the lips (no lamp reaches the back of a mouth).
function mouthMaterial(THREE, src, front, u) {
  const teeth = src.name === 'teeth', m = new THREE.MeshPhysicalMaterial({ name: src.name, color: src.color, roughness: teeth ? 0.30 : 0.38, metalness: 0, clearcoat: teeth ? 0.35 : 0.22, clearcoatRoughness: teeth ? 0.22 : 0.34, envMapIntensity: teeth ? 0.45 : 0.40, specularIntensity: 0.6 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u, { uFront: { value: front } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (teeth ? '' : 'attribute float _kind; ') + 'varying float vKind; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vKind = ' + (teeth ? '0.0' : '_kind') + ';');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKind; varying vec3 vRest; uniform vec3 uFront; uniform float uJaw; float mDeep = 1.0;')
      .replace('#include <map_fragment>', `{ float d = uFront.z - vRest.z; mDeep = mix(1.0, ${teeth ? '0.55' : '0.40'}, smoothstep(${teeth ? '0.004, 0.038' : '0.006, 0.050'}, d)) * mix(0.62, 1.0, uJaw);
        ${teeth ? 'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.93, 0.82, 0.66), smoothstep(0.004, 0.0105, abs(vRest.y - uFront.y)));' : `float n = sin(vRest.x * 5200.0) * sin(vRest.z * 4700.0 + 2.0 * sin(vRest.x * 3100.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.205, 0.165) * (1.0 + 0.07 * n) * mix(0.80, 1.0, smoothstep(0.0, 0.0022, abs(vRest.x - uFront.x))), vKind);`} }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.62) * 0.05 * mDeep;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= mDeep;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'ct-mouth2-' + src.name; return m;
}

/** Give a head.glb its materials. Returns { set(look), eyes, resize(h) }. */
export function dress(root, THREE, over = {}) {
  const look = { skin: { ...LOOK.skin, ...(over.skin || {}) }, eye: { ...LOOK.eye, ...(over.eye || {}) }, gold: { ...LOOK.gold, ...(over.gold || {}) }, mouth: { ...LOOK.mouth, ...(over.mouth || {}) }, lean: !!over.lean };
  const hair = [], eyes = [], skins = [], jaw = { uJaw: { value: 0 } }, inner = { uFront: { value: new THREE.Vector3(0, -9, 0) }, uLips: { value: new THREE.Vector4(1, 0, 0, 1) }, uOpen: { value: 0 } }, bx = new THREE.Box3(), front = new THREE.Vector3();
  root.traverse(o => { if (o.isMesh && o.material.name === 'teeth') { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; front.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z); } });
  let lips = null; root.traverse(o => { if (o.isMesh && o.material.userData.mouth) { lips = o.material.userData.mouth; inner.uFront.value.set(...lips.front); inner.uLips.value.set(...lips.rest); } });
  root.traverse(o => {
    if (!o.isMesh) return; const src = o.material; o.frustumCulled = false; o.receiveShadow = true;
    if (/^skin_/.test(src.name)) { o.material = skinMaterial(THREE, src, look, undefined, lips && /^skin_(face|head)/.test(src.name) ? inner : null); skins.push(o.material); }
    else if (/^eye_[LR]$/.test(src.name)) { let e = o.userData; if (!e.up) e = o.parent.userData; o.material = eyeMaterial(THREE, src, e, look); eyes.push(o); const M = o.material; o.onBeforeRender = () => { o.updateMatrix(); M.userData.uniforms.uTurn.value.setFromMatrix4(o.matrix); }; }
    else if (/^(brows|lashes)$/.test(src.name)) { o.material = hairMaterial(THREE, src, !!o.geometry.attributes._tan); o.renderOrder = src.name === 'brows' ? 2 : 4; hair.push(o.material);
      o.onBeforeRender = (r) => { const t = r.getRenderTarget(); o.material.userData.uniforms.uResY.value = t ? t.height : r.domElement.height; }; }
    else if (/^tear_/.test(src.name)) { const m = new THREE.MeshPhysicalMaterial({ color: src.color, roughness: 0.06, transparent: true, opacity: 0.05, depthWrite: false, specularIntensity: 1, envMapIntensity: 0.7 }); o.material = m; o.renderOrder = 3; }
    else if (src.name === 'gold_stone') { const c = look.gold.lamp.map(k => shown(k, look.gold.stone)); src.color.multiplyScalar(0.1); src.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace('#include <lights_physical_fragment>',
      `{ float fc = saturate(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance = mix(mix(${f3(c[0])}, ${f3(c[1])}, smoothstep(0.10, 0.62, fc)), ${f3(c[2])}, smoothstep(0.70, 0.99, fc)); }\n#include <lights_physical_fragment>`); }; }
    else if (/^(teeth|gums)$/.test(src.name) && o.geometry.attributes._visc) o.material = insideMaterial(THREE, src, inner, look.mouth);
    else if (src.name === 'teeth' || (src.name === 'gums' && o.geometry.attributes._kind)) o.material = mouthMaterial(THREE, src, front, jaw);
    else if (src.name === 'gold') { src.emissiveIntensity = look.gold.worn; src.emissive.setRGB(1, 0.62, 0.16); }
    else if (/^gold_/.test(src.name)) { src.emissiveIntensity = look.gold.metal; src.envMapIntensity = look.gold.env; src.roughness = 0.44; src.flatShading = src.name === 'gold_rays'; }
  });
  // lids(k, side): the light in an eye goes out as its lids close (k 1 open, 0 shut); side 'L', 'R' or both. Call it with the blink.
  const lids = (k, side) => { k = Math.min(1, Math.max(0, k)); const f = k * k * (3 - 2 * k); for (const o of eyes) { if (side && !o.material.name.endsWith(side)) continue; const u = o.material.userData.uniforms; u.uE.value.w = look.eye.glow * f; u.uCatch.value.w = look.eye.catch * f; } };
  // face(w): w = the weights by name as the shapes get them (after the rules). Eye glow, the eye's shade under the lids, the fold of the lids and the light in the mouth follow.
  const face = (w) => { const g = (n) => w[n] || 0;
    for (const o of eyes) { const L = o.material.name.endsWith('L'), sd = L ? 'Left' : 'Right', e = o.userData.up ? o.userData : o.parent.userData, u = o.material.userData.uniforms, up = u.uUp.value, lo = u.uLo.value; lids(1 - g('eyeBlink' + sd) * 1.02, L ? 'L' : 'R');
      for (let i = 0; i < up.length; i++) { up[i] = e.up[i]; lo[i] = e.lo[i]; } if (e.lids) for (const n in e.lids) { const k = g(n); if (k) for (let i = 0; i < up.length; i++) { up[i] += k * e.lids[n][0][i]; lo[i] += k * e.lids[n][1][i]; } } }
    for (const m of skins) { const u = m.userData.uniforms, a = Math.min(1, g('eyeBlinkLeft')), b = Math.min(1, g('eyeBlinkRight')), f = (x) => { x = Math.min(1, Math.max(0, (x - 0.35) / 0.55)); return x * x * (3 - 2 * x); }; u.uFold.value.set(1 - 0.96 * a, 1 - 0.96 * b); if (u.uShutW) u.uShutW.value.set(f(a), f(b)); } jaw.uJaw.value = Math.min(1, 2.2 * g('jawOpen') + 0.6 * g('mouthLowerDownLeft') + 0.4 * g('mouthUpperUpLeft')); if (lips) { const r = lipsAt(lips, w), d = Math.min(1, Math.max(0, (r[0] - r[1] - 0.0004) / 0.0040)); inner.uLips.value.set(...r); inner.uOpen.value = d * d * (3 - 2 * d); } };
  return { eyes, look, lids, face };
}
