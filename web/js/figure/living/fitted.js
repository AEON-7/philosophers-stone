// fitted.js: the parts of an outfit that lie on her (bodice, collar, jewels, sleeves, a patch of her own bare skin) follow the same breath, muscle and soft
// flesh as her skin: one small pass of points a frame, worked out on the graphics card by the figure's own program for skin and suit.
//   const f = new Fitted(meshes, { live, glsl, rest, places });     rest: { suit_cloth: geometry, skin_body: geometry };  places: 1 or 3
//   f.on(material, meshName);   f.update(renderer);   f.dispose()
// What a point lives with is told by its number _OWN: 0 the suit, 1 its own bones, 2 skin or suit, whichever is nearer, 3 her skin alone (a sleeve: else its
// underside follows her ribs when she lifts the arm). places: how many of the nearest points of the living surface carry it. One is enough for cloth; where a
// patch of skin meets her own, one place alone made steps, seen as a torn line, and three with their shares lie smooth.
import * as THREE from './three.js';
export const plainKey = (n) => String(n).replace(/[.\s\[\]:\/]/g, '');

/** The nearest rest points of the living surface for every point of a garment (a lattice of 2 cm cells). */
class Near {
  constructor(sets) {
    this.c = .02; this.cells = new Map(); this.sets = sets;
    sets.forEach((s, k) => { const P = s.pos; for (let i = 0; i < P.length / 3; i++) { const key = this.key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); let l = this.cells.get(key); if (!l) this.cells.set(key, l = []); l.push(k, i); } });
  }
  key(x, y, z) { const c = this.c; return (Math.floor(x / c) + 512) * 1048576 + (Math.floor(y / c) + 512) * 1024 + Math.floor(z / c) + 512; }
  /** every point within `r` cells: hit(mesh, point, squared distance) */
  around(x, y, z, r, hit) {
    const c = this.c;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      const l = this.cells.get(this.key(x + i * c, y + j * c, z + k * c)); if (!l) continue;
      for (let m = 0; m < l.length; m += 2) { const P = this.sets[l[m]].pos, n = l[m + 1] * 3; hit(l[m], l[m + 1], (P[n] - x) ** 2 + (P[n + 1] - y) ** 2 + (P[n + 2] - z) ** 2); }
    }
  }
  /** the nearest one, [mesh, point] or null; only: of this mesh alone */
  find(x, y, z, only) {
    let best = 9, b = null;
    for (let r = 1; r < 5 && !b; r++) this.around(x, y, z, r, (k, p, d) => { if ((only === undefined || k === only) && d < best) { best = d; b = [k, p]; } });
    return b;
  }
  /** the nearest one or three places of ONE mesh and their shares: [[mesh, point, share] ...], or null */
  places(count, x, y, z, only) {
    const b = this.find(x, y, z, only); if (!b) return null; if (count === 1) return [[...b, 1]];
    const k0 = b[0], P = this.sets[k0].pos, best = [];
    const same = (p, q) => (P[p * 3] - P[q * 3]) ** 2 + (P[p * 3 + 1] - P[q * 3 + 1]) ** 2 + (P[p * 3 + 2] - P[q * 3 + 2]) ** 2 < 1e-10;      // (a seam keeps one place twice)
    for (let r = 1; r < 3 && best.length < 3; r++) {
      best.length = 0;
      this.around(x, y, z, r, (k, p, d) => { if (k !== k0 || (best.length === 3 && d >= best[2][1]) || best.some(q => same(q[0], p))) return; best.push([p, d]); best.sort((m, n) => m[1] - n[1]); if (best.length > 3) best.pop(); });
    }
    if (!best.length) return [[k0, b[1], 1]];
    const lim = Math.sqrt(best[0][1]) * 2.5 + .006; let sum = 0;
    const w = best.map(q => { const d = Math.sqrt(q[1]), g = d > lim ? 0 : 1 / (d + 1e-5); sum += g; return g; });
    return best.map((q, i) => [k0, q[0], w[i] / sum]);
  }
}

const HEAD = 'in vec4 bpIx; in vec4 bpW; in vec4 bpIx2; in vec4 bpW2; in float bpAt;';      // what the figure's program reads of a point
/** The program: her own (living.js), fed with the places a garment's point lives with. One place is read as the figure reads her own points. Of three, a bone and its
 *  weight share one number (bone + weight / 2): else they would not fit into what a card can read. */
function program(own, count, W, H) {
  const put = `vP = p; vN = n; gl_PointSize = 1.; gl_Position = vec4((float(gl_VertexID % ${W}) + .5) / ${W}. * 2. - 1., (float(gl_VertexID / ${W}) + .5) / ${H}. * 2. - 1., 0., 1.); }`;
  if (count === 1) return own + `in vec4 gwOwn; out vec3 vP; out vec3 vN; void main() { vec3 p = position, n = normal;
      if (gwOwn.w > .5) { mat4 B = mat4(0.); for (int k = 0; k < 4; k++) if (bpW[k] > 0.) B += bpBone(int(bpIx[k] + .5)) * bpW[k]; p = (B * vec4(p, 1.)).xyz; n = normalize(mat3(B) * n); } else bodyMove(p, n); ` + put;
  if (!own.includes(HEAD)) throw new Error('gown: living.js has another program');
  const S = Array.from({ length: count }, (_, s) => s), read = (s) => `bpIx = floor(gwIx${s}); bpIx2 = floor(gwIy${s}); bpW = fract(gwIx${s}) * 2.; bpW2 = fract(gwIy${s}) * 2.; bpAt = gwAt[${s}];`;
  const live = `vec3 P_ = vec3(0.), N_ = vec3(0.); ${S.map(s => `if (gwOwn[${s}] > .001) { ${read(s)} vec3 a = position, b = normal; bodyMove(a, b); P_ += a * gwOwn[${s}]; N_ += b * gwOwn[${s}]; }`).join(' ')} p = P_; n = normalize(N_);`;
  return own.replace(HEAD, `vec4 bpIx, bpW, bpIx2, bpW2; float bpAt; in vec3 gwAt; in vec4 gwOwn; ${S.map(s => `in vec4 gwIx${s}, gwIy${s};`).join(' ')}`) + `out vec3 vP; out vec3 vN;
    void main() { vec3 p = position, n = normal;
      if (gwOwn.w > .5) { mat4 B = mat4(0.); for (int k = 0; k < 4; k++) { float q = fract(gwIx0[k]) * 2.; if (q > 0.) B += bpBone(int(gwIx0[k])) * q; } p = (B * vec4(p, 1.)).xyz; n = normalize(mat3(B) * n); }
      else { ${live} }
      ` + put;
}

export class Fitted {
  constructor(meshes, { live, glsl, rest, places = 1 }) {
    const names = Object.keys(rest), find = new Near(names.map(n => ({ pos: rest[n].getAttribute('position').array }))), suit = names.indexOf('suit_cloth'), skin = names.indexOf('skin_body'), A = live.a; let n = 0;
    this.base = {}; for (const m of meshes) { this.base[m.name] = n; n += m.geometry.getAttribute('position').count; }
    const W = this.w = 128, H = Math.ceil(n / W), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), at = new Float32Array(n * 3), own = new Float32Array(n * 4);
    const bones = Array.from({ length: places }, () => new Float32Array(n * 8)), shares = bones.map(() => new Float32Array(n * 8)); let o = 0;      // of each place: eight bones and their weights
    for (const m of meshes) {
      const g = m.geometry, P = g.getAttribute('position'), N = g.getAttribute('normal'), J = g.getAttribute('skinIndex'), K = g.getAttribute('skinWeight'), O = g.getAttribute('_own');
      const bone = m.skeleton.bones.map(b => live.ix[b.userData.name || b.name] ?? live.ix[Object.keys(live.ix).find(q => plainKey(q) === plainKey(b.name))]);
      for (let v = 0; v < P.count; v++, o++) {
        const x = P.getX(v), y = P.getY(v), z = P.getZ(v), kind = O ? O.getX(v) : 0; pos.set([x, y, z], o * 3); nor.set([N.getX(v), N.getY(v), N.getZ(v)], o * 3);
        const q = kind > .5 && kind < 1.5 ? null : find.places(places, x, y, z, kind > 2.5 ? skin : m.name === 'gown_regalia' || kind > 1.5 ? undefined : suit);
        if (!q) { own[o * 4 + 3] = 1; for (let k = 0; k < 4; k++) { bones[0][o * 8 + k] = bone[J.getComponent(v, k)]; shares[0][o * 8 + k] = K.getComponent(v, k); } continue; }
        q.forEach(([mesh, p, share], s) => { const X = A[names[mesh] + '|ix'], U = A[names[mesh] + '|w']; for (let k = 0; k < 8; k++) { bones[s][o * 8 + k] = X[p * 8 + k]; shares[s][o * 8 + k] = U[p * 8 + k] / 65535; } at[o * 3 + s] = A[names[mesh] + '|at'][p]; own[o * 4 + s] = share; });
      }
    }
    const g = new THREE.BufferGeometry(), put = (name, a, size) => g.setAttribute(name, new THREE.BufferAttribute(a, size)); put('position', pos, 3); put('normal', nor, 3); put('gwOwn', own, 4);
    const four = (from, how) => Float32Array.from({ length: n * 4 }, (_, i) => how((i >> 2) * 8 + from + (i & 3)));      // the first or the last four of eight
    if (places === 1) { const [B, U] = [bones[0], shares[0]]; put('bpIx', four(0, i => B[i]), 4); put('bpIx2', four(4, i => B[i]), 4); put('bpW', four(0, i => U[i]), 4); put('bpW2', four(4, i => U[i]), 4); put('bpAt', Float32Array.from({ length: n }, (_, i) => at[i * 3]), 1); }
    else { put('gwAt', at, 3); bones.forEach((B, s) => { const both = (i) => B[i] + .5 * Math.min(shares[s][i], 1); put('gwIx' + s, four(0, both), 4); put('gwIy' + s, four(4, both), 4); }); }
    this.rt = new THREE.WebGLRenderTarget(W, H, { count: 2, type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: live.uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: program(glsl(live.j), places, W, H),
      fragmentShader: 'layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; in vec3 vP; in vec3 vN; void main() { o0 = vec4(vP, 1.); o1 = vec4(vN, 0.); }' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.pts); this.cam = new THREE.Camera(); this.uniforms = { bpPos: { value: this.rt.textures[0] }, bpNrm: { value: this.rt.textures[1] } }; this.open = live.open; this.count = places;
  }
  /** a material of the garment reads its points from the picture this pass has made */
  on(mat, name) {
    const was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '', base = { value: this.base[name] }, w = this.w, smooth = this.count > 1, texel = `ivec2((gl_VertexID + bpBase) % ${w}, (gl_VertexID + bpBase) / ${w})`;
    mat.onBeforeCompile = (s, r) => {
      if (was) was.call(mat, s, r); Object.assign(s.uniforms, this.uniforms, { bpBase: base });
      s.vertexShader = 'uniform highp sampler2D bpPos; uniform highp sampler2D bpNrm; uniform int bpBase;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `ivec2 bpT = ${texel}; vec3 objectNormal = texelFetch(bpNrm, bpT, 0).xyz;`).replace('#include <begin_vertex>', `vec3 transformed = texelFetch(bpPos, ${texel}, 0).xyz;`).replace('#include <skinbase_vertex>', '').replace('#include <skinnormal_vertex>', '').replace('#include <skinning_vertex>', '');
      if (!smooth) return;
      // under a lifted arm a carried direction can point away from the eye, and velvet then shone white: it is bent back to the horizon
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 gV = normalize(vViewPosition); float gC = dot(normal, gV); if (gC < .06) normal = normalize(normal + gV * (.06 - gC)); }');
      // a patch of her skin: its baked shade is read in the resting pose, as living.js does it for the skin beside it
      const shade = 'vVisA = _visa; vVisB = _visb;'; if (!s.vertexShader.includes(shade)) return;
      Object.assign(s.uniforms, this.open || {}); s.fragmentShader = '#define CT_REST_N\nvarying vec3 vRestN, vNowN;\n' + s.fragmentShader;
      s.vertexShader = 'varying vec3 vRestN, vNowN; uniform vec2 bpOpen, bpPit;\n' + s.vertexShader.replace(shade, 'vRestN = normal; vNowN = objectNormal; float ctO = (position.x > 0. ? bpOpen.x : bpOpen.y) * smoothstep(.55, .85, abs(position.x) / bpPit.x) * smoothstep(bpPit.y - .38, bpPit.y - .28, position.y); vVisA = mix(_visa, vec4(1.7725, 1.535 * normal.yzx), ctO); vVisB = _visb * (1. - ctO);');
    };
    mat.customProgramCacheKey = () => key() + (smooth ? '|gown-surface3' : '|gown-surface1'); mat.needsUpdate = true;
  }
  update(r) { const o = r.getRenderTarget(), a = r.autoClear, s = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(o); r.autoClear = a; r.shadowMap.autoUpdate = s; }
  dispose() { this.rt.dispose(); this.mat.dispose(); this.pts.geometry.dispose(); }
}
