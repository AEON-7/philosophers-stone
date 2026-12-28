// light.js: a light of her own. Lamps that reach only her materials (skin, eyes, hair, gown, gold), so a close talk can
// have its portrait light while the realm keeps its look to the last pixel: no light is added to the scene, no other
// material is compiled again, no shadow map is drawn. Shade comes from what is baked in her skin and hair.
//   const own = herLight(THREE, root, { hair, settings });      // after dress(), BEFORE hair.shade(root)
//   own.update(root, camera, k);                                // once a frame; k 0 = only her jewels glow, 1 = close talk
// settings (metres and degrees; colours are linear, scene units):
//   realm, env: how much of the realm's direct light and of its sky she keeps at k = 1
//   lamps: [{ az, el, follow, col, power }]   up to 3; az from her front (follow 0) or from the camera (follow 1), + = her left when she faces you
//   veil: 0..1, a dusk behind her at k = 1; add own.veil to the scene once if it is wanted
//   jewels: [{ at: [x,y,z] in her rest space, col, power, r, bone }]   up to 6: small lamps, always lit; each goes with its bone (head if none is named)
export const HER = {
  realm: 0.38, env: 0.38, hair: [0.55, 0.11, 0.4],                                        // hair: pale hair and pale cloth take this share of each lamp
  lamps: [
    { az: -40, el: 34, follow: 1, col: [1, 0.84, 0.7], power: 2.0 },     // soft warm key
    { az: 124, el: 10, follow: 1, col: [1, 0.52, 0.17], power: 7.0 },     // the warm rim behind
    { az: -128, el: 26, follow: 1, col: [0.52, 0.72, 1], power: 1.6 },     // a cool edge on the other side
  ],
  jewels: [                                                                   // brow sun, earrings, pendant
    { at: [0, 1.6543, 0.226], col: [1, 0.46, 0.09], power: 1.7, r: 0.008 },
    { at: [0.0782, 1.522, 0.147], col: [1, 0.46, 0.09], power: 3.2, r: 0.012 },
    { at: [-0.0782, 1.522, 0.147], col: [1, 0.46, 0.09], power: 3.2, r: 0.012 },
    { at: [0, 1.3515, 0.205], col: [1, 0.46, 0.09], power: 3.2, r: 0.025 },
  ],
  veil: 0,                                                                    // 0 none (the realm untouched). Up to 1: a soft dusk hung behind her in a close talk, the owner's choice
  veilColour: [0.010, 0.018, 0.045],
};
export function herLight(THREE, root, opt = {}) {
  const S = { ...HER, ...(opt.settings || {}) }, EYE = opt.eye || S.eye || 1.55, NL = 3, NJ = Math.max(1, S.jewels.length), V4 = () => new THREE.Vector4(), V3 = () => new THREE.Vector3();
  const U = { herLDir: { value: Array.from({ length: NL }, V3) }, herLCol: { value: Array.from({ length: NL }, V3) }, herJPos: { value: Array.from({ length: NJ }, V4) }, herJCol: { value: Array.from({ length: NJ }, V3) }, herLKeep: { value: new THREE.Vector3(1, 1, 0) }, herLSoft: { value: V3().set(...S.hair) } };
  const PARS = `uniform vec3 herLDir[${NL}], herLCol[${NL}], herJCol[${NJ}]; uniform vec4 herJPos[${NJ}]; uniform vec3 herLKeep; uniform vec3 herLSoft;\n`;
  // gold sees a lamp as a broad shine, not a point.  fill: a soft light from the camera's other side, for cloth that asks for it (material.userData.fill, the
  // newer outfits). The key stands on one side and the rim behind her: pale cloth that faces neither went dark in a close talk, a smudge on her side.
  const FILL = 0.45;
  // S.fill (a person's own look.json, `her`; absent: nothing changes): the same thought for whoever's cloth is not named above: a wide soft light from the side his key leaves
  // dark and a little from below, so that folds and the hollows of the knees keep their colour.
  const OWN = (S.fill > 0 ? S.fill : 0), side = -Math.sign((S.lamps[0] || {}).az || -1) * 0.62;
  const LOOP = (hairy, skin, strands, fill, own) => /* glsl */`
    ${skin ? 'ctWide = 0.42;                         // her own lamps are large and near: their edge on skin is soft' : ''}
    reflectedLight.directDiffuse *= herLKeep.x; reflectedLight.directSpecular *= herLKeep.x;
    for (int i = 0; i < ${strands ? 2 : NL}; i++) if (herLKeep.z > 0.0) { directLight.visible = true; directLight.direction = normalize((viewMatrix * vec4(herLDir[i], 0.0)).xyz); directLight.color = herLCol[i]${hairy ? ' * herLSoft[i]' : ''};
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      ${hairy ? '' : 'reflectedLight.directSpecular += material.specularColorBlended * material.metalness * herLCol[i] * 0.30 * pow(max(0.5 + 0.5 * dot(reflect(-geometryViewDir, geometryNormal), directLight.direction), 0.0), 5.0);'} }
    ${fill ? `reflectedLight.directDiffuse += herLCol[0] * herLSoft[0] * ${FILL.toFixed(2)} * saturate(( dot(geometryNormal, vec3(0.70, -0.14, 0.70)) + 0.5 ) / 1.5) * BRDF_Lambert(material.diffuseContribution);` : ''}${own ? `
    reflectedLight.directDiffuse += herLCol[0] * ${OWN.toFixed(3)} * saturate(( dot(geometryNormal, vec3(${side.toFixed(2)}, -0.35, 0.70)) + 0.9 ) / 1.9) * BRDF_Lambert(material.diffuseContribution);` : ''}
    for (int i = 0; i < ${NJ}; i++) { vec3 jl = (viewMatrix * vec4(herJPos[i].xyz, 1.0)).xyz - geometryPosition; float d2 = dot(jl, jl), rr = herJPos[i].w * herJPos[i].w, fall = rr / (d2 + rr);
      ${strands ? 'reflectedLight.directDiffuse += diffuseColor.rgb * herJCol[i] * fall * 0.12; }' : skin ? 'jl = normalize(jl + ctNs * herJPos[i].w * 0.6); reflectedLight.directDiffuse += herJCol[i] * fall * saturate((dot(ctNs, jl) + ctWide) / (1.0 + ctWide)) * ctVis(jl) * BRDF_Lambert(material.diffuseContribution); }' : `if (fall > 0.002) { directLight.visible = true; directLight.direction = normalize(jl + geometryNormal * herJPos[i].w * 0.6); directLight.color = herJCol[i] * fall;
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      ${hairy ? '' : 'totalEmissiveRadiance += material.specularColorBlended * material.metalness * herJCol[i] * fall * 0.35;'} } }`}
  `;
  const done = new WeakSet();
  const patch = (m) => { if (!m || done.has(m)) return; done.add(m); const cloth = /gown|sleeve|cloth|satin/.test(m.name), fill = cloth && !!m.userData.fill, own = OWN > 0 && !cloth && !!m.userData.worn, was = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = function (s, r) { was.call(this, s, r); Object.assign(s.uniforms, U); let f = s.fragmentShader; const strands = f.includes('void hairLight('), loop = LOOP(strands || cloth, f.includes('float ctPig'), strands, fill, own);
      f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);
      f = f.includes('/*HER*/') ? f.replace('/*HER*/', loop) : f.replace('#include <lights_fragment_maps>', loop + '\n#include <lights_fragment_maps>');
      f = f.replace('#include <lights_fragment_end>', 'irradiance *= herLKeep.y; iblIrradiance *= herLKeep.y; radiance *= herLKeep.y;\n#include <lights_fragment_end>');
      const o = f.includes('#include <opaque_fragment>') ? '#include <opaque_fragment>' : 'gl_FragColor = vec4(outgoingLight, diffuseColor.a);';
      f = f.replace(o, '{ float t = outgoingLight.r + outgoingLight.g + outgoingLight.b; if (!(t > -1e3 && t < 1e6)) outgoingLight = diffuseColor.rgb * 0.2; outgoingLight = clamp(outgoingLight, vec3(-4.0), vec3(64.0)); }   // one endless pixel would black out the realm\'s bloom\n' + o);
      s.fragmentShader = PARS + f; };
    m.customProgramCacheKey = () => key + (cloth ? '|her4-cloth' + (fill ? '-fill' : '') : '|her4' + (own ? '-own' + OWN.toFixed(3) + side.toFixed(2) : '')) + (NJ > 1 ? '|j' + NJ : ''); m.needsUpdate = true; };      // (the number of jewel lamps stands in the text, so it stands in the key: else who comes after her gets her program with too short a list)
  const walk = (o) => o.traverse(q => { if (q.isMesh && q.material && q.material.isMeshStandardMaterial && !/^(brows|lashes|tear_)/.test(q.material.name)) patch(q.material); });
  walk(root); if (opt.hair) walk(opt.hair);
  let veil = null; if (S.veil > 0) { veil = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { c: { value: V3().set(...S.veilColour) }, a: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 v; uniform vec3 c; uniform float a; void main(){ gl_FragColor = vec4(c, a * (1.0 - smoothstep(0.18, 0.5, length(v)))); }' })); veil.userData.noAO = true; veil.frustumCulled = false; veil.renderOrder = 5; root.traverse(o => { if (o.isMesh && o.material.transparent) o.renderOrder += 10; }); }
  const bones = {}, m4 = new THREE.Matrix4(); root.traverse(o => { if (o.isSkinnedMesh && !bones.sk) { bones.sk = o.skeleton; o.skeleton.bones.forEach((b, i) => { bones[b.name] = [b, o.skeleton.boneInverses[i]]; }); } });
  const p = new THREE.Vector3(), q = new THREE.Vector3(), qt = new THREE.Quaternion(), lerp = (a, b, t) => a + (b - a) * t;
  return { veil, settings: S, uniforms: U, patch: walk, update(at, cam, k = 0) {
    at.updateWorldMatrix(true, false); at.getWorldQuaternion(qt); const yaw = Math.atan2(2 * (qt.w * qt.y + qt.x * qt.z), 1 - 2 * (qt.y * qt.y + qt.x * qt.x)); p.set(0, EYE, 0.1).applyMatrix4(at.matrixWorld); cam.getWorldPosition(q); q.sub(p); if (veil) { veil.position.copy(q).setY(0).normalize().multiplyScalar(-1.1).add(p); cam.getWorldQuaternion(veil.quaternion); veil.material.uniforms.a.value = S.veil * k; veil.visible = k > 0.001; } let d = Math.atan2(q.x, q.z) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    U.herLKeep.value.set(lerp(1, S.realm, k), lerp(1, S.env, k), k);
    for (let i = 0; i < NL; i++) { const l = S.lamps[i], c = U.herLCol.value[i]; if (!l) { c.set(0, 0, 0); continue; } const a = yaw + d * (l.follow ?? 1) + l.az * Math.PI / 180, e = l.el * Math.PI / 180; U.herLDir.value[i].set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); c.set(...l.col).multiplyScalar(l.power * k); }
    for (let i = 0; i < NJ; i++) { const l = S.jewels[i], c = U.herJCol.value[i]; if (!l) { c.set(0, 0, 0); U.herJPos.value[i].set(0, -100, 0, 0.01); continue; } { const b = bones[l.bone || 'head']; p.set(...l.at); if (b) p.applyMatrix4(m4.multiplyMatrices(b[0].matrixWorld, b[1])); else p.applyMatrix4(at.matrixWorld); } U.herJPos.value[i].set(p.x, p.y, p.z, l.r ?? 0.02); c.set(...l.col).multiplyScalar(l.power); }
  } };
}
