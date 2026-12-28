// suit.js: the dancer's suit: calm matte lapis cloth with the soft sheen of a close knit. Shade from what the cloth sees (nine baked numbers a point).
export function suitCloth(THREE, o = {}) {
  const c = { color: [.014, .050, .200], rough: .72, sheen: [.10, .17, .42], sheenRough: .45, spec: .35, bounce: [.10, .16, .30], ...o };
  const m = new THREE.MeshPhysicalMaterial({ name: 'suit_cloth', color: new THREE.Color().setRGB(...c.color), roughness: c.rough, metalness: 0, sheen: 1, sheenColor: new THREE.Color().setRGB(...c.sheen), sheenRoughness: c.sheenRough, specularIntensity: c.spec, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _visa, _visb; attribute vec3 _visc; varying vec4 vVisA, vVisB; varying float vVisC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvVisA = _visa; vVisB = _visb; vVisC = _visc.x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vVisA, vVisB; varying float vVisC;
uniform mat3 normalMatrix;
vec3 suRest(vec3 v) { vec3 d = normalize(v * normalMatrix);
#ifdef CT_REST_N
  vec3 a = normalize(vNowN), b = normalize(vRestN), c = cross(a, b); float h = dot(a, b); if (h > -0.95) d += cross(c, d) + cross(c, cross(c, d)) / (1.0 + h);
#endif
  return d; }
float suSH(vec3 v, float a1, float a2) { vec3 d = suRest(v); return 0.282095 * vVisA.x + a1 * 0.488603 * (vVisA.y * d.y + vVisA.z * d.z + vVisA.w * d.x) + a2 * (1.092548 * (vVisB.x * d.x * d.y + vVisB.y * d.y * d.z + vVisB.w * d.x * d.z) + 0.315392 * vVisB.z * (3.0 * d.z * d.z - 1.0) + 0.546274 * vVisC * (d.x * d.x - d.y * d.y)); }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
{ float ao = clamp(suSH(geometryNormal, 0.6667, 0.25), 0.0, 1.0); vec3 lift = pow(vec3(ao), vec3(1.0, .96, .88)); irradiance *= lift; iblIrradiance *= lift; radiance *= smoothstep(0.0, 0.9, suSH(reflect(-geometryViewDir, geometryNormal), 0.85, 0.6)); }`);
  }; m.customProgramCacheKey = () => 'her-suit2'; return m;
}
