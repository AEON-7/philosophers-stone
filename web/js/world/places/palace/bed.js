// The bed: 2.8 x 2.6 m on two steps of lapis, head to the east (+x).  A gold crescent hangs in the light; silk falls from it to four slim posts.
// It is lain in: two pillows of linen where a head and shoulders come to rest (x 0.2 to 0.7, their tops at 1.36), and nothing else on the cover between them and
// the foot but the roll in the middle (|z| < 0.27).  Her places in spots.js and the pillows in room.js are measured on this; move the three together.
import { THREE } from '../common.js';
import { V, lerp, clamp, smooth, TAU, MeshBuilder, mulberry32, prep, merge, place, fixWinding, box, cyl, lathe, Profile, archLine, trim, ROPE, silkMaterial, cloth } from '../palace-parts.js';
import { pillow as cushion, FLAT_RIM } from './tools.js';

export function buildBed({ S, bed, mesh, many, M, gold, wood, lapis, high, dressed }) {
  const fine = high ? 0.55 : 0.32, N = n => Math.max(6, Math.round(n * fine));
  const on = { parent: bed }, PX = 1.42, PZ = 1.32, PH = 3.35, RY = 4.55, RR = 0.78;
  const rim = (w, d, y) => [mesh(place(box(w, 0.035, 0.035), [0, y, d / 2]), gold, on), mesh(place(box(w, 0.035, 0.035), [0, y, -d / 2]), gold, on), mesh(place(box(0.035, 0.035, d), [w / 2, y, 0]), gold, on), mesh(place(box(0.035, 0.035, d), [-w / 2, y, 0]), gold, on)];
  mesh(box(4.5, 0.17, 4.3, { occBottom: 0.3 }), lapis, on); rim(4.51, 4.31, 0.13); mesh(place(box(3.7, 0.17, 3.5, { occBottom: 0.3 }), [0, 0.17, 0]), lapis, on); rim(3.71, 3.51, 0.30);
  // the frame: cedar, a carved rail, short gilt feet
  const y0 = 0.34; mesh(merge([place(box(2.78, 0.30, 2.58), [0, y0 + 0.12, 0]), place(box(2.86, 0.06, 2.66), [0, y0 + 0.40, 0])]), wood, on); rim(2.87, 2.67, y0 + 0.42); rim(2.80, 2.60, y0 + 0.13);
  // mattress and covers
  const top = y0 + 0.46; mesh(cushionBox(2.58, 0.25, 2.38, top), new THREE.MeshStandardMaterial({ color: 0xe9dfce, roughness: 0.8 }), on);
  const noise = (x, z) => 0.030 * Math.sin(x * 3.1 + z * 1.7) + 0.022 * Math.sin(x * 5.3 - z * 4.1 + 1.0) + 0.012 * Math.sin(x * 11 + z * 7 + 2) + 0.010 * Math.sin(z * 13 - x * 5), calm = 0.55;
  const quilt = (x0, x1, lift, hang, seed) => cloth(N(120), N(110), (u, v) => { // lies over the bed, falls down both sides and over the foot
    const x = lerp(x0, x1, u), w = 1.24, s = (v - 0.5) * 2, L = w + hang, a = Math.abs(s) * L, over = Math.max(0, a - w), foot = Math.max(0, -1.33 - x); let y = top + 0.36 + lift + noise(x + seed, s * 1.3) * (over > 0 ? 0.3 : calm), z = Math.sign(s) * Math.min(a, w);
    const fold = 0.045 * Math.sin(x * 10 + seed + Math.sin(x * 3)) * smooth(0, 0.25, over); y -= over; z += Math.sign(s) * (0.13 * (1 - Math.exp(-over * 12)) + fold + 0.05 + lift * 0.6 * smooth(0, 0.05, over)); let X = Math.max(x, -1.33 - 0.19 * (1 - Math.exp(-foot * 12))); if (foot > 0) { y = Math.min(y, top + 0.36 + lift - foot + 0.02 * Math.sin(z * 9)); X -= 0.045 * Math.sin(z * 10 + seed) * smooth(0, 0.25, foot); }
    return V(X, Math.max(y, y0 + 0.02), z); });
  const velvet = dressed(S, 'cloth', { color: 0x2446d8, roughness: 0.7, side: 'double' }, 'night-velvet', /* glsl */`
    { vec2 q = vec2( vWPos.x - max( 0.0, 1.13 - vWPos.y ) * smoothstep( 1.30, 1.36, - vWPos.x ) + clamp( vWPos.y - 1.21, 0.0, 0.3 ), vWPos.z + max( 0.0, 1.13 - vWPos.y ) * sign( vWPos.z ) * smoothstep( 1.22, 1.29, abs( vWPos.z ) ) ) / 0.46; float id, d = zel( q, id ), px = length( fwidth( q ) ), ln = 1.0 - smoothstep( 0.016, 0.016 + px, d ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.80, 0.50, 0.16 ), ln * 0.9 ); if ( id == 3.0 || id < 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.40, 0.14 ), 0.55 ); float g = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ); totalEmissiveRadiance += vec3( 0.006, 0.012, 0.05 ) * g * g; metalnessFactor = ln * 0.4; }`);
  mesh(quilt(-1.95, 0.55, 0.0, 0.62, 1), velvet, on); const linen = new THREE.MeshStandardMaterial({ color: 0xf2e9da, roughness: 0.62, side: THREE.DoubleSide }); mesh(quilt(0.40, 1.24, 0.022, 0.44, 1), linen, on); // the sheet, turned back over the coverlet: the same folds, a finger higher
  // cushions against the head
  // (each is worked out in the bed's own metres and all of one cloth are one mesh, which is not baked: they give way under whoever lies there, `press`)
  const soft = new Map(), c = (w, h, d, x, y, z, rz, ry, mat, s) => { const g = cushion(w, h, d, s, high ? 52 : 30, high ? 30 : 18); g.applyMatrix4(M(x, y, z, ry, 1, 0, rz)); (soft.get(mat) || soft.set(mat, []).get(mat)).push(g); }, cyan = new THREE.MeshStandardMaterial({ color: 0x8fd0d4, roughness: 0.5 }), pearl = new THREE.MeshStandardMaterial({ color: 0xf1e7d8, roughness: 0.55 }), amber = new THREE.MeshStandardMaterial({ color: 0xc88838, roughness: 0.55 }), down = new THREE.MeshStandardMaterial({ name: 'down', color: 0xcfc3b0, roughness: 0.75 });
  for (const z of [-0.66, 0.66]) { c(0.86, 0.30, 1.05, 1.02, top + 0.62, z, 0.95, 0, pearl, 1 + z); c(0.66, 0.26, 0.78, 0.72, top + 0.58, z * 0.98, 0.85, 0.05, cyan, 2 + z); }
  // the two in the middle can be laid aside when two people lie there and look at each other (`aside`, 0 .. 1): both to the foot of the bed
  const middle = [[mesh(cushion(0.52, 0.22, 0.52, 5), amber, { ...on, m: M(0.45, top + 0.53, 0.02, 0.05, 1, 0, 0.75) }), M(-1.0, top + 0.475, -0.62, 0.4, 1, 0, 0.04)], [mesh(place(prep(new THREE.CapsuleGeometry(0.12, 0.28, 5, 16)), [0, 0, 0]), velvet, { ...on, m: M(0.16, top + 0.485, 0.01, 0.08, 1, Math.PI / 2) }), M(-1.12, top + 0.485, 0.01, 0.08, 1, Math.PI / 2)]].map(([o, m], i) => { o.userData.keep = true; o.name = i ? 'bed_roll' : 'bed_amber'; const e = new THREE.Object3D(); e.applyMatrix4(m); return { o, p: o.position.clone(), q: o.quaternion.clone(), P: e.position, Q: e.quaternion }; });
  const aside = (k) => { for (const { o, p, q, P, Q } of middle) { o.position.lerpVectors(p, P, k); o.quaternion.slerpQuaternions(q, Q, k); o.updateMatrix(); o.updateMatrixWorld(true); } };
  for (const z of [-0.70, 0.70]) c(0.50, 0.19, 0.76, 0.455, top + 0.455, z, 0.24, z * 0.03, down, 7 + z);
  // what lies a finger deep in a cushion (hair, the edge of a sleeve) is still seen: its cloth is drawn as far behind itself as `sunk` says, in depth only, and only while somebody lies there
  const sunk = { value: 0 }; for (const m of soft.keys()) m.onBeforeCompile = (sh) => { sh.uniforms.uSunk = sunk; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSunk;').replace('#include <project_vertex>', '#include <project_vertex>\nif (uSunk > 0.0) { vec4 far_ = projectionMatrix * vec4(mvPosition.xyz * (1.0 + uSunk / max(length(mvPosition.xyz), 0.05)), 1.0); gl_Position.z = far_.z / far_.w * gl_Position.w; }'); };
  const press = giving([...soft].map(([mat, l]) => { const o = mesh(merge(l), mat, on); o.userData.keep = true; o.name = 'bed_cushions'; return o; }), top + 0.37);
  // the headboard: a lobed arch of pierced cedar with a sun of gold in it
  { const l = archLine({ a: 1.24, h: 0.62, horse: 0.02, point: 0.10, lobes: 9, amp: 0.12, n: high ? 144 : 72 }), sh = new THREE.Shape(l.map(p => new THREE.Vector2(...p))), g = prep(new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false })), m = M(1.44, y0 + 0.40, 0, -Math.PI / 2);
    mesh(g, dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, color: 0x3a1c0e, roughness: 0.4 }, 'headboard', /* glsl */`{ vec2 c = vec2( vWPos.z, vWPos.y - 1.30 ); float r = length( c ), a = atan( c.y, c.x ) / 6.2831853 * 40.0, px = length( fwidth( vWPos.zy ) ), ray = abs( fract( a ) - 0.5 ) * 6.2831853 * r / 40.0, sc = 0.90 + 0.075 * abs( cos( a * 3.14159265 * 0.5 ) );
      float ln = max( 1.0 - smoothstep( 0.005, 0.005 + px, ray ), 1.0 - smoothstep( 0.010, 0.010 + px, min( min( abs( r - 0.34 ), abs( r - 0.40 ) ), abs( r - sc ) ) ) ); float up = step( 0.34, r ) * step( r, sc ); ln *= max( up, 1.0 - smoothstep( 0.010, 0.012 + px, min( abs( r - 0.34 ), abs( r - sc ) ) ) ); ln = max( ln, 1.0 - step( 0.30, r ) );
      vec3 c1 = mix( vec3( 0.03, 0.09, 0.55 ), vec3( 0.42, 0.34, 0.24 ), step( 0.5, fract( a * 0.5 + 0.25 ) ) * up * 0.8 ); diffuseColor.rgb = mix( c1, vec3( 0.88, 0.56, 0.17 ), ln ); metalnessFactor = ln * 0.5; roughnessFactor = 0.25; }`), { ...on, m });
    mesh(trim(l, ROPE.map(([a, b]) => [a * 1.1, b * 1.1])), gold, { ...on, m: M(1.44, y0 + 0.40, 0, -Math.PI / 2).multiply(M(0, 0, 0.07)) }); }
  // four slim posts
  const p = new Profile(0.075, 0, 6); p.up(0.10).torus(0.06, 0.025).to(0.045, p.y).cyma(0.5, -0.008).torus(0.05, 0.02).to(0.034, p.y).to(0.030, PH * 0.62).torus(0.07, 0.022).to(0.030, p.y).to(0.026, PH - 0.16).cavetto(0.08, 0.035).torus(0.05, 0.015).to(0.035, p.y).ovolo(0.05, 0.03).cyma(0.13, -0.06).to(0.0, PH + 0.16);
  for (const x of [-PX, PX]) for (const z of [-PZ, PZ]) mesh(lathe(p, high ? 16 : 10), gold, { ...on, m: M(x, y0, z), noBeam: true }); // so slim that its shadow in the haze would be drawn as a line
  // the crescent: lying in the light, open to the foot of the bed, its horns thin
  { const mb = new MeshBuilder(); mb.grid(high ? 56 : 32, high ? 10 : 6, (u, v) => { const a = Math.PI + (u - 0.5) * 2 * Math.PI * 0.86 + Math.PI, w = 0.012 + 0.115 * Math.pow(Math.cos((u - 0.5) * Math.PI), 0.8), h = 0.012 + 0.03 * Math.cos((u - 0.5) * Math.PI), f = v * TAU, r = RR + 0.10 + Math.cos(f) * w; return { p: V(Math.cos(a) * r, RY + Math.sin(f) * h, Math.sin(a) * r), n: V(Math.cos(a) * Math.cos(f) * h, Math.sin(f) * w, Math.sin(a) * Math.cos(f) * h).normalize() }; });
    mesh(fixWinding(mb.build()), gold, on); mesh(lathe([[RR - 0.02, RY - 0.012, 0, true], [RR + 0.02, RY - 0.012, 0, true], [RR + 0.02, RY + 0.012, 0, true], [RR - 0.02, RY + 0.012, 0, true], [RR - 0.02, RY - 0.012, 0, true]], 56), gold, on);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, A = V(Math.cos(a) * RR, RY, Math.sin(a) * RR), E = V(Math.cos(a) * 0.86, 11.7, Math.sin(a) * 0.86), d = E.clone().sub(A), g = cyl(0.006, 0.006, d.length(), 6); g.applyMatrix4(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); mesh(g, gold, { ...on, cast: false, noAir: true }); } }
  // ---- silk
  const pearlSilk = silkMaterial(S, { color: 0xf6ecdc, sheer: 0.50, tag: 'silk-pearl', glow: 1.0 }), cyanSilk = silkMaterial(S, { color: 0xb6dfe2, sheer: 0.42, tag: 'silk-cyan', glow: 1.0 }), veil = silkMaterial(S, { color: 0xeae6ea, sheer: 0.20, tag: 'silk-veil', glow: 1.2 });
  // for whoever lies under it the silk is thinner than for whoever stands before it: `thin` 0 .. 1, one number for all of it (room.js, `update`)
  const thin = { value: 0 }; for (const [m, k] of [[pearlSilk, 0.050], [cyanSilk, 0.050], [veil, 0.10]]) { const b = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { b.call(m, sh, r); sh.uniforms.uThin = thin; sh.fragmentShader = sh.fragmentShader.replace('uniform float uSheer,', 'uniform float uThin, uSheer,').replace('1.0 - pow( 1.0 - uSheer,', `1.0 - pow( 1.0 - mix( uSheer, ${k.toFixed(3)}, uThin ),`); }; }
  const sm = (g, mat, order = 5) => { const o = mesh(g, mat, { ...on, cast: false, receive: true, soft: true, noAir: true }); o.renderOrder = order; return o; };
  const corner = [[PX, PZ], [-PX, PZ], [-PX, -PZ], [PX, -PZ]], top3 = y0 + PH - 0.02;
  // the sails: between two posts and the ring, their lower edge hanging in a curve
  for (let i = 0; i < 4; i++) {
    const A = corner[i], B = corner[(i + 1) % 4], a0 = Math.atan2(A[1], A[0]); let a1 = Math.atan2(B[1], B[0]); while (a1 < a0) a1 += TAU;
    sm(cloth(N(90), N(40), (u, v) => { const a = lerp(a0, a1, u), P = V(Math.cos(a) * RR, RY, Math.sin(a) * RR), Q = V(lerp(A[0], B[0], u), top3, lerp(A[1], B[1], u)), dip = 4 * u * (1 - u), q = P.clone().lerp(Q, v); const sag = 0.30 * Math.sin(v * Math.PI) + 0.42 * dip * v * v, f = 0.035 * Math.sin(u * TAU * 6 + i) * Math.sin(Math.min(1, v * 1.4) * Math.PI * 0.6) * (0.4 + dip); q.y -= sag - f; const o = V(q.x, 0, q.z).normalize(); q.addScaledVector(o, f * 0.8 - 0.10 * dip * v); return q; }, (u, v) => v * 4 * u * (1 - u) * 0.5), i % 2 ? pearlSilk : cyanSilk, 6 + (i > 1 ? 0 : 1));
  }
  // the falls: at each post the cloth is gathered, tied, and let go to the floor
  corner.forEach(([x, z], i) => {
    const wind = i === 1 ? 1 : i === 2 ? 0.45 : 0.12, dir = V(x, 0, z).normalize(), t = V(-dir.z, 0, dir.x), tie = 0.52;
    sm(cloth(high ? 76 : 36, N(70), (u, v) => { const h = lerp(top3 + 0.02, 0.03, v), a = (u - 0.5) * 2, pinch = 1 - 0.80 * Math.exp(-Math.pow((v - tie) / 0.10, 2)), w = lerp(0.10, 0.50, smooth(0, 0.35, v)) * pinch * (1 + 0.75 * smooth(tie, 1, v)), f = Math.sin(a * 17 + i * 2 + 0.6 * Math.sin(v * 5)) * 0.055 * (0.35 + v) * (0.35 + 0.65 * pinch), blow = wind * smooth(tie - 0.05, 1, v);
      const q = V(x, h, z).addScaledVector(t, a * w + blow * 0.35 * a).addScaledVector(dir, 0.07 + f + 0.10 * smooth(tie, 1, v) - a * a * 0.12 * pinch); q.x -= blow * 0.75 * (0.6 + 0.4 * a) ; q.z += blow * 0.55 * (0.5 + 0.5 * Math.sin(a * 2 + 1)); q.y += blow * (0.30 + 0.20 * Math.sin(a * 3 + v * 4)); if (v > 0.93) q.addScaledVector(dir, (v - 0.93) * 2.6 * (0.6 + 0.4 * Math.sin(a * 9))); return q; }, (u, v) => smooth(tie, 1, v)), i % 2 ? cyanSilk : pearlSilk, i === 1 || i === 0 ? 9 : 4);
    mesh(prep(new THREE.TorusGeometry(0.085, 0.018, 7, 20).rotateX(Math.PI / 2)), gold, { ...on, m: M(x + dir.x * 0.05, lerp(top3, 0.03, tie), z + dir.z * 0.05) });
  });
  // a veil behind the head, almost air
  sm(cloth(high ? 72 : 36, N(40), (u, v) => { const z = lerp(-PZ, PZ, u), f = 0.05 * Math.sin(u * TAU * 9) * (0.4 + 0.6 * v); return V(PX + 0.10 + f, lerp(top3 - 0.42 * 4 * u * (1 - u), 0.36, v), z); }, (u, v) => 0.2 * v), veil, 3);
  return { silk: [pearlSilk, cyanSilk, veil], sm, thin, aside, press, sunk };
  function cushionBox(w, h, d, y) { const g = prep(new THREE.BoxGeometry(w, h, d, 12, 4, 12)), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i) / w * 2, Y = q.getY(i) / h * 2, z = q.getZ(i) / d * 2, k = Math.pow(Math.abs(Y), 4) * 0.02; q.setXYZ(i, q.getX(i) * (1 - k), q.getY(i) + y + h / 2, q.getZ(i) * (1 - k)); } g.computeVertexNormals(); return g; }
}

/** Cushions that give way.  -> press(limbs, flat): limbs: [[ax, ay, az, bx, by, bz, r], ...] round bars in the bed's metres (a head, an arm, a back); flat: [0..1 at z < 0, 0..1 at z > 0], how far the pillow
 *  of that side is lain flat.  The cloth goes back along its own inside until the bar has room, softly all round it; nothing pressed: the very shape it was made in. */
export const GIVE = { round: 0.045, flat: 0.34, below: 0.02 };
function giving(meshes, floor) {
  const list = meshes.map(o => { const g = o.geometry, p = g.attributes.position; p.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage); const at = new Map(), same = new Int32Array(p.count); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e4)).join(); if (!at.has(k)) at.set(k, i); same[i] = at.get(k); } return { g, p, n: g.attributes.normal, P: Float32Array.from(p.array), N: Float32Array.from(g.attributes.normal.array), same, low: o.material.name === 'down' }; });
  let was = '';
  return (limbs = [], flat = [0, 0]) => {
    const key = limbs.length || flat[0] || flat[1] ? limbs.map(l => l.map(v => v.toFixed(3)).join()).join(';') + flat.map(v => v.toFixed(3)).join() : ''; if (key === was) return false; was = key;
    for (const { g, p, n, P, N, same, low } of list) {
      const a = p.array, w = GIVE.round; if (!key) { a.set(P); n.array.set(N); p.needsUpdate = n.needsUpdate = true; continue; }
      for (let j = 0; j < a.length; j += 3) {
        let x = P[j], y = P[j + 1], z = P[j + 2]; const f = low ? (z > 0 ? flat[1] : flat[0]) * GIVE.flat : 0; if (f) y = floor + (y - floor) * (1 - f); if (N[j + 1] < -0.25) { a[j] = x; a[j + 1] = y; a[j + 2] = z; continue; }
        for (let turn = 0; turn < 2; turn++) { let most = 0; for (const [ax, ay, az, bx, by, bz, r] of limbs) { const ux = bx - ax, uy = by - ay, uz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz || 1e-9))), dx = x - ax - ux * t, dy = y - ay - uy * t, dz = z - az - uz * t, d = r - Math.sqrt(dx * dx + dy * dy + dz * dz); if (d <= -w) continue; const e = d >= w ? d : (d + w) * (d + w) / (4 * w); if (e > most) most = e; } if (!most) break; if (turn) most *= 0.5; x -= N[j] * most; y -= N[j + 1] * most; z -= N[j + 2] * most; }
        a[j] = x; a[j + 1] = Math.max(y, Math.min(P[j + 1], floor - GIVE.below)); a[j + 2] = z;
      }
      p.needsUpdate = true; g.computeVertexNormals(); const m = n.array; for (let i = 0; i < same.length; i++) if (same[i] !== i) for (let k = 0; k < 3; k++) m[same[i] * 3 + k] += m[i * 3 + k]; for (let i = 0; i < same.length; i++) if (same[i] === i) { const j = i * 3, l = Math.hypot(m[j], m[j + 1], m[j + 2]) || 1; m[j] /= l; m[j + 1] /= l; m[j + 2] /= l; } for (let i = 0; i < same.length; i++) if (same[i] !== i) for (let k = 0; k < 3; k++) m[i * 3 + k] = m[same[i] * 3 + k];          // the seam is not a seam of the cloth
      n.needsUpdate = true;
    }
    return true;
  };
}
