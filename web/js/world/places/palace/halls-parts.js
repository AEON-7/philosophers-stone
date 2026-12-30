// WHAT THE THREE HALLS ARE BUILT WITH (wing "halls"): a honeycomb over any ceiling one can write as a height, so that it opens into domes and comes down in
// stalactites; star lanterns as large as a room; falling light that costs next to nothing; one piece of furniture set down many times.
import { THREE, createField } from '../common.js';
import { V, TAU, clamp, STARS_GLSL, MeshBuilder, fixWinding, prep, merge, place, box, cyl, lathe, dressed, trim, cloth, archLine } from '../palace-parts.js';
import { M, divan as divanMesh, pillow, nicheOf, FLAT_RIM } from './tools.js';

const F = v => (Number.isInteger(v) ? v + '.0' : String(+v.toFixed(4)));
export const glslVec = (...a) => `vec3( ${a.map(F).join(', ')} )`;

/** Rows of niches along the contour lines of a ceiling.  H(x, z) is its height; box [x0, z0, x1, z1]; ys: the heights of the rows.  Where the ceiling rises from its walls to a middle this is a vault, where it
 *  hangs down to a point it is a stalactite.  -> { cells: Matrix4[], shell: the ceiling behind them }.  keep(x, z, y): false leaves a niche out. */
export function combOver({ H, box: [x0, z0, x1, z1], ys, width = 0.7, grid = 0.14, deep = 1.4, keep = () => true, shell = [36, 20], raise = 0.12, back = 0.45 }) {
  const nx = Math.ceil((x1 - x0) / grid), nz = Math.ceil((z1 - z0) / grid), gx = (x1 - x0) / nx, gz = (z1 - z0) / nz, h = new Float32Array((nx + 1) * (nz + 1)), at = (i, j) => h[j * (nx + 1) + i];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) h[j * (nx + 1) + i] = H(x0 + i * gx, z0 + j * gz);
  const cells = [], grad = (x, z) => { const e = 0.05, a = H(x + e, z) - H(x - e, z), b = H(x, z + e) - H(x, z - e); return [a / (2 * e), b / (2 * e)]; };
  for (let k = 0; k < ys.length - 1; k++) {
    const y = ys[k + 1], dy = ys[k + 1] - ys[k], links = new Map(), pt = new Map(), cut = (i, j, v) => { const id = (j * (nx + 1) + i) * 2 + v; if (!pt.has(id)) { const a = at(i, j), b = v ? at(i, j + 1) : at(i + 1, j), t = clamp((y - a) / ((b - a) || 1e-9), 0, 1); pt.set(id, [x0 + (i + (v ? 0 : t)) * gx, z0 + (j + (v ? t : 0)) * gz]); } return id; };
    const join = (a, b) => { (links.get(a) || links.set(a, []).get(a)).push(b); (links.get(b) || links.set(b, []).get(b)).push(a); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = at(i, j) > y, b = at(i + 1, j) > y, c = at(i + 1, j + 1) > y, d = at(i, j + 1) > y, e = []; if (a !== b) e.push(cut(i, j, 0)); if (b !== c) e.push(cut(i + 1, j, 1)); if (d !== c) e.push(cut(i, j + 1, 0)); if (a !== d) e.push(cut(i, j, 1)); if (e.length === 2) join(e[0], e[1]); else if (e.length === 4) { const m = (at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1)) / 4 > y; if (m === a) { join(e[0], e[1]); join(e[2], e[3]); } else { join(e[0], e[3]); join(e[1], e[2]); } } }
    const left = new Set(links.keys()), run = id => { const l = [id]; left.delete(id); for (let n = id; ;) { const nxt = links.get(n).find(q => left.has(q)); if (nxt === undefined) break; left.delete(nxt); l.push(nxt); n = nxt; } return l; };
    const lines = []; for (const id of [...left].filter(i => links.get(i).length === 1)) if (left.has(id)) lines.push(run(id).map(i => pt.get(i))); while (left.size) { const id = left.values().next().value, l = run(id).map(i => pt.get(i)); l.push(l[0]); l.loop = true; lines.push(l); }
    for (const l of lines) { const s = [0]; for (let i = 1; i < l.length; i++) s.push(s[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); const L = s[s.length - 1]; if (L < width * 0.5) continue; const n = Math.max(1, Math.round(L / width)), w = L / n; let q = 0;
      for (let c = 0; c < n; c++) { const u = Math.min(L - 1e-6, (c + (l.loop && k % 2 ? 0.02 : 0.5)) * w); while (q < s.length - 2 && s[q + 1] < u) q++; if (s[q] > u) q = 0; const f = (u - s[q]) / Math.max(1e-9, s[q + 1] - s[q]), x = l[q][0] + (l[q + 1][0] - l[q][0]) * f, z = l[q][1] + (l[q + 1][1] - l[q][1]) * f; if (!keep(x, z, y)) continue;
        const [a, b] = grad(x, z), g = Math.hypot(a, b); if (g < 1e-3) continue; const inn = V(a / g, 0, b / g), d = clamp(dy / g + 0.06, 0.22, deep), X = V(0, 1, 0).cross(inn); cells.push(new THREE.Matrix4().makeBasis(X.multiplyScalar(w * 1.01), V(0, dy, 0), inn.multiplyScalar(d)).setPosition(x, ys[k], z)); } } }
  const mb = new MeshBuilder(), step = ys[1] - ys[0]; mb.grid(shell[0], shell[1], (u, v) => { const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v, [a, b] = grad(x, z), n = V(a, -1, b).normalize(); return { p: V(x, H(x, z) + step + raise, z), n, occ: back }; });
  return { cells, shell: mb.build() };
}
/** A niche with the flat stone round its foot: the corners between its hollow and the rows beside it are closed, so that one who stands under a gently rising ceiling sees carved work and no gaps.  Else like nicheOf(). */
export function closedNiche(nu, nv, N, rim = FLAT_RIM) {
  const o = nicheOf(nu, nv, N, rim), mb = new MeshBuilder(), D = V(0, -1, 0), HX = 0.51, HZ = 1.03, c = Math.atan2(HZ, HX), at = f => V(Math.cos(f) * 0.455, 0, -Math.sin(f) * 0.94), out = f => { const x = Math.cos(f), z = Math.sin(f), t = Math.min(HX / Math.max(1e-6, Math.abs(x)), HZ / Math.max(1e-6, z)); return V(x * t, 0, -z * t); }, tri = (...p) => mb.tri(...p.map(([q, occ]) => mb.vv(q, D, occ, 0)));
  for (let i = 0; i < nu; i++) { const a = i / nu * Math.PI, b = (i + 1) / nu * Math.PI, A = [at(a), 0.10], B = [at(b), 0.10], line = [[out(a), 0.02], ...[c, Math.PI - c].filter(f => f > a + 1e-4 && f < b - 1e-4).map(f => [out(f), 0.02]), [out(b), 0.02]]; for (let k = 0; k < line.length - 1; k++) tri(A, line[k], line[k + 1]); tri(A, line[line.length - 1], B); }
  return { shell: merge([o.shell, fixWinding(mb.build())]), rim: o.rim };
}
/** Gold leaf on the edges of the honeycomb, amber in its cups, lapis at the bottom of them.  k: how much of the lapis. */
export const combMaterial = (S, { tag = 'gold', edge = [0.93, 0.74, 0.44], cup = [0.80, 0.47, 0.16], deep = [0.02, 0.07, 0.36], k = 1, glow = [0.030, 0.014, 0.003] } = {}) => dressed(S, 'pearl', { glow: 0, vein: 0.1, lustre: 0, roughness: 0.42 }, 'comb-' + tag, /* glsl */`
  { float o = clamp( vOcc.x, 0.0, 1.0 ); vec3 c = mix( ${glslVec(...edge)}, ${glslVec(...cup)}, smoothstep( 0.02, 0.26, o ) ); c = mix( c, ${glslVec(...deep)}, smoothstep( 0.30, 0.46, o ) * ${F(k)} ); diffuseColor.rgb = c * ( 0.90 + 0.2 * texture( uNoiseA, vWPos.xz * 0.21 + vWPos.y * 0.13 ).g ); s.f0 = 0.09; s.film = vec3( 1.0, 0.80, 0.52 ); totalEmissiveRadiance += ${glslVec(...glow)} * ( 1.0 - o ); }`);

/** A star lantern: a body of twelve five-sided spikes, one of them pointing down, 1 from the middle to the tips.  Its faces are pierced; ridge and rim are solid brass (the shader knows them by aOcc). */
export function starLantern(reach = 1, core = 0.42) {
  const mb = new MeshBuilder(), g = (1 + Math.sqrt(5)) / 2, tips = []; for (const a of [-1, 1]) for (const b of [-g, g]) tips.push(V(0, a, b), V(a, b, 0), V(b, 0, a)); const turn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, g).normalize(), V(0, -1, 0)); tips.forEach(t => t.normalize().applyQuaternion(turn));
  const corners = []; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if ([[i, j], [j, k], [i, k]].every(([p, q]) => tips[p].dot(tips[q]) > 0.4)) corners.push({ at: tips[i].clone().add(tips[j]).add(tips[k]).normalize().multiplyScalar(core * 1.08), of: [i, j, k] });
  tips.forEach((t, i) => { const c = corners.filter(q => q.of.includes(i)).map(q => q.at), X = c[0].clone().addScaledVector(t, -c[0].dot(t)).normalize(), Y = t.clone().cross(X), ang = p => Math.atan2(p.dot(Y), p.dot(X)); c.sort((a, b) => ang(a) - ang(b)); const apex = t.clone().multiplyScalar(reach);
    for (let k = 0; k < 5; k++) { const A = c[k], B = c[(k + 1) % 5], n = B.clone().sub(A).cross(apex.clone().sub(A)).normalize(); mb.tri(mb.vv(A, n, 1, 0), mb.vv(B, n, 0, 1), mb.vv(apex, n, 0, 0)); } });
  return mb.build();
}
/** The skin of the star lantern: brass, and light behind the holes. */
export function starSkin(S, colour = 0xffa040, k = 2.4) {
  const m = new THREE.MeshStandardMaterial({ color: 0xc98f3c, metalness: 0.8, roughness: 0.32 }); m.name = 'star-lantern'; const uL = { value: new THREE.Color(colour).multiplyScalar(k) }; m.userData.light = uL;
  m.onBeforeCompile = sh => { sh.uniforms.uStarC = uL; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOcc; varying vec2 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = aOcc;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uStarC; varying vec2 vB;\n' + STARS_GLSL).replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
      { float t = 1.0 - vB.x - vB.y, e = min( min( vB.x, vB.y ) * 0.75, t * 1.6 ); vec2 q = vec2( ( vB.x - vB.y ) * 0.29, t * 0.72 ) / 0.115; float px = max( length( fwidth( q ) ), 1e-4 ), hole = mix( pierced( q, clamp( px, 0.01, 0.2 ) ), 0.5, smoothstep( 0.25, 0.7, px ) ) * smoothstep( 0.035, 0.05, e );
        totalEmissiveRadiance += uStarC * hole * ( 0.30 + 1.1 * ( 1.0 - t ) * ( 1.0 - t ) ); diffuseColor.rgb *= 1.0 - hole * 0.9; }`); };
  m.customProgramCacheKey = () => 'star-lantern'; return m;
}

/** Falling light without a march: a soft round column, reckoned from how near the look passes to its middle.  Whoever stands in it sees the hall, not the haze: only overhead it still glows.  lid: the height of its upper end, below the vault it falls from (else one sees that end).  For the many; for the one, take pour(). */
export function softShaft(S, { radius = 1.6, top = 0.9, height = 16, color = 0xffb75e, k = 0.5, rays = 1, head = 1.2, foot = 0.25, lid = height - 0.05 } = {}) {
  const R = Math.max(radius, top) * 2.1, g = merge([prep(new THREE.CylinderGeometry(R, R, lid, 24, 1, true).translate(0, lid / 2, 0)), prep(new THREE.CircleGeometry(R, 24).rotateX(-Math.PI / 2).rotateY(Math.PI / 24).translate(0, lid, 0))]), u = { uC: { value: new THREE.Color(color) }, uK: { value: k }, uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false,
    vertexShader: `varying vec3 vO, vE; varying float vIn; void main(){ vO = position; vE = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; vIn = 1.0 - smoothstep( ${F(radius * 0.55)}, ${F(radius * 1.9)}, length( vE.xz ) ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: `uniform vec3 uC; uniform float uK, uTime; uniform sampler2D uNoiseA; varying vec3 vO, vE; varying float vIn; void main(){ vec3 d = normalize( vO - vE ); float l = max( length( d.xz ), 0.05 ); vec2 e = d.xz / l; float a = vE.x * e.y - vE.z * e.x, t = - dot( vE.xz, e ), y = clamp( ( vE.y + d.y / l * t ) / ${F(height)}, 0.0, 1.0 ), r = mix( ${F(radius)}, ${F(top)}, y ), q = a / r;
      float n = texture2D( uNoiseA, vec2( q * 0.11 * ${F(rays)} + 0.31, y * 0.02 + uTime * 0.0012 ) ).r * 0.6 + texture2D( uNoiseA, vec2( q * 0.31 * ${F(rays)} + 0.6, 0.4 - uTime * 0.0017 ) ).g * 0.4, i = exp( - q * q * 2.4 ) * mix( 0.45, 1.75, smoothstep( 0.36, 0.66, n ) ) * smoothstep( - r * 2.0, r * 0.6, t ) * min( 1.0 / l, 2.2 );
      i *= ( 1.0 + ${F(head)} * exp( ( y - 1.0 ) * 7.0 ) + ${F(foot)} * exp( - y * 9.0 ) ) * smoothstep( 1.0, 0.985, y ) * mix( 1.0, 0.06 + 0.17 * smoothstep( 0.40, 0.97, d.y ), vIn ); gl_FragColor = vec4( uC * uK * i, 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(g, m); o.renderOrder = 10; o.userData.soft = o.userData.noAir = true; o.userData.light = u; return o;
}

/** GLSL for a floor made with dressed(): a great sixteen-pointed star of lapis, pearl and gold about `g` = 0, 4.6 across its radius times `size`.  Wants c, ln, mi, px and LINE in scope. */
export const MEDAL = `
  #define MEDAL( g, size ) { float rr = length( g ) / ( size ) + 1e-4; if ( rr < 4.6 ) { float qx = px / ( size ), an = atan( ( g ).y, ( g ).x + 1e-5 ) / 6.2831853, f = abs( fract( an * 16.0 ) - 0.5 ) * 2.0, f2 = abs( fract( an * 16.0 + 0.5 ) - 0.5 ) * 2.0, s1 = mix( 2.30, 4.05, f * f ), s2 = mix( 1.45, 2.95, f2 * f2 ), s3 = mix( 0.75, 1.55, f * f ); vec3 L = vec3( 0.014, 0.045, 0.30 ) * ( 0.7 + 0.8 * texture( uNoiseA, ( g ) * 0.23 ).r ); \\
    c = vec3( 0.86, 0.82, 0.75 ) * 0.8; mi = 0.7; ln = 0.0; if ( rr < s1 ) { c = L; mi = 0.5; } if ( rr < s2 ) { c = vec3( 0.88, 0.80, 0.72 ) * 0.86; mi = 0.7; } if ( rr < s3 ) { c = vec3( 0.03, 0.20, 0.28 ); mi = 0.5; } if ( rr < 0.42 ) c = vec3( 0.88, 0.84, 0.78 ); \\
    ln = max( max( MLINE( rr - 4.55, 0.035 ), MLINE( rr - 4.25, 0.014 ) ), max( max( MLINE( rr - s1, 0.020 ), MLINE( rr - s2, 0.018 ) ), max( MLINE( rr - s3, 0.015 ), MLINE( rr - 0.42, 0.014 ) ) ) ); } }
  #define MLINE( d, w ) ( ( 1.0 - smoothstep( ( w ), ( w ) + qx, abs( d ) ) ) * min( 1.0, ( w ) * 2.4 / qx + 0.1 ) )
`;

/** What a builder of one piece hands to mesh(): kept by material, so that the piece can be set down a hundred times.  -> { mesh, put(many, matrices) } */
export function mould() {
  const sets = new Map(); return { mesh(g, mat, { m } = {}) { g = prep(g.clone ? g.clone() : g); if (m) { g.applyMatrix4(m); } (sets.get(mat) || sets.set(mat, []).get(mat)).push(g); return g; },
    put(many, ms, o = {}) { return [...sets].map(([mat, l]) => many(merge(l), mat, ms, o)); }, parts: () => [...sets].map(([mat, l]) => ({ mat, geo: merge(l) })) };
}
/** The honeycomb's niches in three finenesses, chosen by how far one stands: near, mid (metres); rims: how far their gilt edges are drawn; closed: with the flat stone between them. */
export function combField(K, cells, skin, { near = 13, mid = 26, rims = 34, cell = 8, closed = false } = {}) {
  const N = closed ? closedNiche : nicheOf, a = N(5, 5, 8, FLAT_RIM), b = N(4, 4, 5, FLAT_RIM), c = N(3, 3, 3, FLAT_RIM), f = [createField(cells, K.high ? [{ geo: a.shell, mat: skin, upto: near }, { geo: b.shell, mat: skin, upto: mid }, { geo: c.shell, mat: skin, upto: 120 }] : [{ geo: b.shell, mat: skin, upto: near }, { geo: c.shell, mat: skin, upto: 120 }], { cell, name: 'comb' }), createField(cells, [{ geo: b.rim, mat: K.mat.gold, upto: K.high ? rims : rims * 0.6 }], { cell, name: 'comb-rim' })];
  for (const x of f) { K.root.add(x.object); K.parts.push(x); } return f;
}
/** Divans like those of the court, all alike, at `ms`: a handful of draw calls whatever their number, and only those in view. */
export function divans(K, HUE, ms, { len = 2.6, seed = 2, cover = HUE.night, hues = [HUE.cyan, HUE.pearl, HUE.saffron, HUE.wine] } = {}) { const b = mould(); divanMesh({ mesh: b.mesh, m: new THREE.Matrix4(), len, tile: K.mat.plaster, wood: K.mat.wood, cloth: K.mat.cloth(cover), colours: hues.map(K.mat.cloth), gold: K.mat.gold, seed }); const l = b.parts().map(({ mat, geo }, i) => createField(ms, [{ geo, mat, upto: 90 }], { cell: 5, name: 'divans-' + i })); for (const f of l) { K.root.add(f.object); K.parts.push(f); } return l; }

/** Four sides of a gilt frame, standing on the floor. */
export const frameLine = (a, b, y0 = 0) => [[a, y0], [a, b], [-a, b], [-a, y0]];
/** The same as a closed ring in the air. */
export const ringLine = (a, y0, y1) => [[a, y0], [a, y1], [-a, y1], [-a, y0], [a, y0]];
/** Little lights that stand still: what sparks() wants, from a line. */
export const along = (a, b, n) => Array.from({ length: n }, (_, i) => a.map((v, k) => v + (b[k] - v) * (n < 2 ? 0.5 : i / (n - 1))));

/** The house's sky, the band of the galaxy a little stronger: as over the court. */
export function clearNight(st) { const m = st.sky.object.material; m.fragmentShader = m.fragmentShader.replace('normalize( vec3( 0.3, 0.2, 0.93 ) )', 'normalize( vec3( 0.86, 0.10, 0.36 ) )').replace('galN ) * 0.07', 'galN ) * 0.16').replace('c += ( starC', 'galN = mix( galN, texture( uNoiseA, cd.xz * 0.55 + 0.2 ).r, smoothstep( 0.6, 0.86, abs( cd.y ) ) );\n  c += ( starC'); }

/** Light behind pierced work: a sheet (or many, merged) that glows through eight-pointed stars.  cell: metres; flat: true for one that lies overhead (its pattern runs in x and z). */
export function glowLattice(S, { color = 0xffb25a, k = 1.4, cell = 0.42, flat = false, back = 0.05, tag = '' } = {}) {
  const u = { uC: { value: new THREE.Color(color).multiplyScalar(k) }, uB: { value: back } }, m = new THREE.ShaderMaterial({ uniforms: u, fog: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; varying float vS; void main(){ vec4 p = vec4( position, 1.0 );\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n p = modelMatrix * p; vP = p.xyz; vec3 n = normal;\n#ifdef USE_INSTANCING\n n = mat3( instanceMatrix ) * n;\n#endif\n vS = abs( n.x ) > abs( n.z ) ? 1.0 : 0.0; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform vec3 uC; uniform float uB; varying vec3 vP; varying float vS;\n${STARS_GLSL}\nvoid main(){ vec2 q = ${flat ? 'vP.xz' : 'vec2( mix( vP.x, vP.z, vS ), vP.y )'} / ${F(cell)}; float px = max( length( fwidth( q ) ), 1e-4 ), h = mix( pierced( q, clamp( px, 0.01, 0.2 ) ), 0.55, smoothstep( 0.25, 0.7, px ) ); gl_FragColor = vec4( uC * ( uB + h ), 1.0 );\n#include <tonemapping_fragment>\n}` });
  m.name = 'glow-lattice' + tag; m.userData.light = u; return m;
}

/** After finish(): gilt lines, honeycomb, cloth and lamps are left out of the contact shadows (they would be drawn a second time for nothing).  -> the small things that stand below `low`, for the mirror to leave out */
export function lighten(root, { low = 0.9, fine = true } = {}) {
  const small = [], b = new THREE.Box3(); root.updateMatrixWorld(true); root.traverse(o => { if (!o.isMesh) return; const m = [].concat(o.material)[0], n = m.name || ''; if (!m.isMeshStandardMaterial || !n || /gold|comb|lantern|silk|glow|night|feast/i.test(n)) o.userData.noAO = true; if (o.isInstancedMesh && !o.userData.keep) { o.computeBoundingBox(); b.copy(o.boundingBox).applyMatrix4(o.matrixWorld); if ((b.max.y < low && o.count > 3) || (fine && (!n || n === 'gold'))) small.push(o); } }); return small;
}
/** Takes the triangles out of a geometry whose middle `out(x, y, z)` says so. */
export function cutOut(g, out) { const p = g.attributes.position, ix = g.index.array, l = []; for (let i = 0; i < ix.length; i += 3) { const c = [0, 1, 2].map(k => (p.getComponent(ix[i], k) + p.getComponent(ix[i + 1], k) + p.getComponent(ix[i + 2], k)) / 3); if (!out(...c)) l.push(ix[i], ix[i + 1], ix[i + 2]); } g.setIndex(l); return g; }

/** A rose, 1 across: petals in rings, the inner ones closed, the outer ones open.  rings: petals in each; seg: how finely a petal is bent. */
export function rose(rings = [3, 4, 5], seg = 2) {
  const mb = new MeshBuilder(), K = rings.length; rings.forEach((n, k) => { const o = (k + 1) / K, h = 0.62 - 0.20 * o; for (let i = 0; i < n; i++) { const a0 = (i + (k % 2) * 0.5) / n * TAU + k * 0.7, w = Math.PI / n * 1.28, f = (u, v) => { const a = a0 + (u - 0.5) * 2 * w * (1 - 0.35 * v * v), e = 1 - Math.pow(Math.abs(u - 0.5) * 2, 2), r = 0.5 * (0.10 + (0.22 + 0.68 * o) * Math.pow(v, 0.7) * (0.80 + 0.20 * e)); return V(Math.cos(a) * r, h * v * (0.72 + 0.28 * e) - 0.16 * o * v * v * v, Math.sin(a) * r); }, d = 0.02;
    mb.grid(seg, seg, (u, v) => { const n3 = f(Math.min(1, u + d), v).sub(f(Math.max(0, u - d), v)).cross(f(u, Math.min(1, v + d)).sub(f(u, Math.max(0, v - d)))); if (n3.lengthSq() < 1e-14) n3.set(0, 1, 0); n3.normalize(); if (n3.y < 0) n3.negate(); return { p: f(u, v), n: n3, occ: 0.6 * (1 - v) }; }); } }); return mb.build();
}

/** The stops of a hall, their sentence where the card of a place looks for it. */
export const withCards = stops => stops.map(s => ({ ...s, data: { summary: s.note, ...(s.data || {}) } }));
