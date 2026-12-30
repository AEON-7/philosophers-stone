// THE INSTRUMENT: a ring of 88 keys one can walk on, and from every key a gold string, straight, to the crown: 88 straight lines that together make a
// curved bell.  A key that is trodden or touched goes down, glows, and its string stands in loops between its nodes while its note dies away.
// When nobody plays, four strings glow without a sound, and change about four times a minute.
import { THREE } from '../common.js';
import { V, lerp, clamp, sstep, mesh, instanced, basis } from '../mystics-tools.js';
import { MeshBuilder, Profile, lathe, merge } from '../../../core/geo.js';
import { sheen } from './tune.js';
import { KEYS, KEY0, KEY1, DY, DW, WHITE_H, BLACK_Y, BLACK_H, YC, STRING_R, stringFoot, stringHead, keyAt } from './plan.js';

const REST = [[15, 27, 63, 70], [12, 31, 60, 67], [8, 32, 56, 72], [10, 34, 58, 70]], REST_SECS = 15, WAIT = 9, DOWN = 0.036, WIDE = 0.24;

/** One key, lying round angle 0: top, front, back and two sides; it goes a little into the dais, so that nothing opens when it is pressed. */
function keyGeometry(half, r0, r1, y0, y1) {
  const g = new MeshBuilder(), n = 4, up = V(0, 1, 0), c = 0.010, P = (r, a, y) => V(r * Math.cos(a), y, r * Math.sin(a)), h1 = half - c / ((r0 + r1) / 2);
  for (let i = 0; i < n; i++) {
    const a = lerp(-half, half, i / n), b = lerp(-half, half, (i + 1) / n), a1 = lerp(-h1, h1, i / n), b1 = lerp(-h1, h1, (i + 1) / n), o = V(1, 0, 0), m = V(1, 0.9, 0);
    g.flat(P(r0 + c, a1, y1), P(r1 - c, a1, y1), P(r1 - c, b1, y1), P(r0 + c, b1, y1), undefined, 0, up);
    g.flat(P(r1, a, y0), P(r1, b, y0), P(r1, b, y1 - c), P(r1, a, y1 - c), [0.4, 0.4, 0, 0], 0, o); g.flat(P(r0, a, y0), P(r0, b, y0), P(r0, b, y1 - c), P(r0, a, y1 - c), [0.4, 0.4, 0, 0], 0, o.clone().negate());
    g.flat(P(r1, a, y1 - c), P(r1, b, y1 - c), P(r1 - c, b1, y1), P(r1 - c, a1, y1), undefined, 0, m); g.flat(P(r0, a, y1 - c), P(r0, b, y1 - c), P(r0 + c, b1, y1), P(r0 + c, a1, y1), undefined, 0, V(-1, 0.9, 0));
  }
  for (const s of [-1, 1]) { const a = s * half, b = s * h1, t = V(0, 0, s); g.flat(P(r0, a, y0), P(r1, a, y0), P(r1, a, y1 - c), P(r0, a, y1 - c), [0.5, 0.5, 0, 0], 0, t); g.flat(P(r0, a, y1 - c), P(r1, a, y1 - c), P(r1 - c, b, y1), P(r0 + c, b, y1), undefined, 0, V(0, 0.9, s)); }
  return g.build();
}
/** The stone of a key that can glow: the attribute aOn (0..1) of every instance turns it to lit gold. */
export function glowing(m) {
  const before = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m), old = k(); m.customProgramCacheKey = () => 'musickey-' + old;
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOn; varying float vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = aOn;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOn;').replace('#include <lights_physical_fragment>', 'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0, 0.70, 0.36 ), vOn * 0.9 ); totalEmissiveRadiance += vec3( 1.10, 0.42, 0.055 ) * vOn;\n#include <lights_physical_fragment>');
  };
  return m;
}

export function createInstrument(st, put, q, H, voice) {
  const { L } = st, gold = L.get('gold'), black = sheen(L.get('ink', { scale: 1.7 })), inlaid = st.S.get('gold', { roughness: 0.3 }), rot = new THREE.Matrix4(), N = 88;
  const seg = q ? 160 : 72;
  // ---- the dais: two black steps, gold lips, and the player's floor
  { const p = new Profile(KEY1 + 0.75, 0, 4); p.up(0.13).out(0.03).up(0.03).to(KEY1 + 0.40, 0.16).up(0.13).out(0.03).up(0.03).to(KEY1 + 0.03, 0.32).up(DY - 0.33).to(0, DY - 0.012); const d = mesh(lathe(p, seg), black); d.name = 'dais'; put(d);
    const ring = (r, y, h, b) => { const p = new Profile(r, y, q ? 4 : 2); p.torus(h, b); return lathe(p, seg); };
    put(mesh(merge([ring(KEY1 + 0.30, DY - 0.07, 0.07, 0.035), ring(KEY0 - 0.03, DY - 0.01, 0.07, 0.03), lathe(new Profile(2.55, DY - 0.004, 2).to(2.45, DY - 0.004), seg)]), inlaid)); }

  // ---- the keys
  const whites = KEYS.filter(k => !k.black), blacks = KEYS.filter(k => k.black), on = new Float32Array(N), bed = [];
  const row = (list, geo, mat) => { const im = instanced(geo, glowing(mat), list.map(k => new THREE.Matrix4().makeRotationY(-k.th))); const a = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1); a.setUsage(THREE.DynamicDrawUsage); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aOn', a); im.boundingSphere = new THREE.Sphere(V(0, DY, 0), KEY1 + 0.2); put(im); list.forEach((k, i) => { bed[k.n] = { im, i, a, th: k.th }; }); return im; };
  const W = row(whites, keyGeometry(DW / 2 - 0.006, KEY0, KEY1, DY - 0.06, DY + WHITE_H), L.get('pearl', { roughness: 0.2, vein: 0.5, bump: 0.99 }));
  const B = row(blacks, keyGeometry(DW * 0.29, KEY0 + 0.62, KEY1 - 0.02, DY + 0.03, DY + BLACK_Y + BLACK_H), L.get('ink', { roughness: 0.08 }));

  // ---- the strings at rest, on their pegs
  const quiet = [], pegs = [], ends = [];
  for (const k of KEYS) {
    const a = V(...stringFoot(k)), b = V(...stringHead(k)), d = b.clone().sub(a), len = d.length(), y = d.clone().normalize(), x = V(0, 1, 0).cross(y).normalize(), z = x.clone().cross(y), r = lerp(0.0135, 0.0065, k.n / 87);
    ends.push([a, b]); quiet.push(new THREE.Matrix4().makeBasis(x.multiplyScalar(r), y.multiplyScalar(len), z.multiplyScalar(r)).setPosition(a)); pegs.push(basis(V(1, 0, 0), V(0, 1, 0), V(0, 0, 1), V(STRING_R * Math.cos(k.th), DY - 0.02, STRING_R * Math.sin(k.th)), 1));
  }
  const sg = new THREE.CylinderGeometry(1, 1, 1, q ? 6 : 4, q === 2 ? 1 : 8, true).translate(0, 0.5, 0), sOn = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); sOn.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('aOn', sOn);
  const sm = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(H.strings) }, uTop: { value: YC } },
    vertexShader: 'attribute float aOn; varying vec3 vP, vN; varying float vS, vOn; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4( position, 1.0 ); vP = w.xyz; vN = normalize( mat3( instanceMatrix ) * vec3( position.x, 0.0, position.z ) ); vS = float( gl_InstanceID ); vOn = aOn; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uC; uniform float uTop; varying vec3 vP, vN; varying float vS, vOn;
      void main(){ float r = length( vP.xz ), beam = exp( - pow( max( r - 1.2, 0.0 ) / 0.95, 2.0 ) ), up = vP.y / uTop; vec3 V = normalize( cameraPosition - vP );
        float g = 0.5 + 0.5 * sin( vS * 2.4 + vP.y * 0.35 ), rim = pow( max( 1.0 - abs( dot( normalize( vN ), V ) ), 0.0 ), 1.5 );
        vec3 c = uC * ( 0.10 + 0.16 * g + 0.10 * rim ) * ( 0.7 + 0.6 * exp( - vP.y * 0.35 ) ) + vec3( 1.0, 0.78, 0.45 ) * beam * ( 0.45 + 0.5 * g ) * ( 0.5 + 0.8 * up ) + vec3( 0.9, 0.5, 0.16 ) * vOn * 0.7;
        gl_FragColor = vec4( c, 1.0 ); }` });
  if (q < 2) { // no fine sampling here: a string is never drawn thinner than a pixel, and is the fainter for it.  Its edge is soft over a pixel, so it stays a line and breaks neither into dots nor into steps
    sm.uniforms.uPx = { value: 450 }; sm.transparent = true; sm.depthWrite = false;
    sm.vertexShader = sm.vertexShader.replace('attribute float aOn;', 'attribute float aOn; uniform float uPx; varying float vK, vR; varying vec3 vA;').replace('vP = w.xyz;', 'vec4 mid = modelMatrix * instanceMatrix * vec4( 0.0, position.y, 0.0, 1.0 ); float rad = length( instanceMatrix[ 0 ].xyz ), one = max( - ( viewMatrix * mid ).z, 0.2 ) / ( projectionMatrix[ 1 ][ 1 ] * uPx ), want = max( rad, 0.35 * one ) + 0.75 * one; vK = min( 1.0, 2.4 * rad / one ); vR = want / one; vA = normalize( instanceMatrix[ 1 ].xyz ); w.xyz = mid.xyz + ( w.xyz - mid.xyz ) * want / rad; vP = w.xyz;');
    sm.fragmentShader = sm.fragmentShader.replace('varying vec3 vP, vN;', 'varying float vK, vR; varying vec3 vA, vP, vN;').replace('gl_FragColor = vec4( c, 1.0 );', 'vec3 Q = normalize( V - vA * dot( V, vA ) + 1e-5 ); float d = dot( normalize( vN ), Q ), off = sqrt( max( 1.0 - d * d, 0.0 ) ); gl_FragColor = vec4( c, vK * clamp( vR * ( 1.0 - off ) * 0.9, 0.0, 1.0 ) );');
  }
  const strings = instanced(sg, sm, quiet, { cast: false, receive: false }); if (q < 2) { strings.renderOrder = 5; strings.onBeforeRender = r => { const t = r.getRenderTarget(); sm.uniforms.uPx.value = (t ? t.height : st.engine.renderHeight) * 0.5; sm.uniformsNeedUpdate = true; }; } strings.frustumCulled = false; strings.name = 'strings'; put(strings);
  { const p = new Profile(0.05, 0, 3); p.up(0.03).to(0.022, 0.05).up(0.06).torus(0.05, 0.02).to(0, p.y); put(instanced(lathe(p, q ? 10 : 6), gold, pegs)); }

  // ---- a string that sounds: its loops, drawn as they are; all 88 in one draw, the silent ones folded away
  const n = q ? 180 : 90, uv = [], ix = []; for (let i = 0; i <= n; i++) for (const e of [-1, 1]) uv.push(e, i / n, 0); for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  const wg = new THREE.InstancedBufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(uv, 3)); wg.setIndex(ix); wg.instanceCount = N;
  wg.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(ends.flatMap(e => e[0].toArray())), 3)); wg.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(ends.flatMap(e => e[1].toArray())), 3));
  const loops = KEYS.map(k => { const c = REST[0].indexOf(k.n); return c >= 0 ? 2 + c : 2 + Math.floor(k.n / 18) + (k.n % 2); }), wv = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); wv.setUsage(THREE.DynamicDrawUsage); KEYS.forEach((k, i) => { wv.array[i * 2] = loops[i]; }); wg.setAttribute('aW', wv);
  const waves = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Vector3(...H.sound) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aA, aB; attribute vec2 aW; varying vec2 vU; varying float vA, vK;
      void main(){ vK = smoothstep( 0.0, 0.06, aW.y ); if ( aW.y < 0.002 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
        vec3 p = mix( aA, aB, position.y ), s = normalize( cross( normalize( aB - aA ), cameraPosition - p ) ); vA = abs( sin( 3.14159265 * position.y * aW.x ) ) * aW.y * ( 1.0 - 0.5 * position.y ); vU = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4( p + s * position.x * ( vA + 0.03 ), 1.0 ); }`,
    fragmentShader: 'uniform vec3 uC; varying vec2 vU; varying float vA, vK; void main(){ float w = vA + 0.03, x = abs( vU.x ) * w, px = fwidth( x ) + 0.004; float edge = exp( - pow( abs( x - vA ) / ( px * 1.3 ), 2.0 ) ) * 0.8, core = exp( - pow( x / ( px * 1.2 + 0.006 ), 2.0 ) ) * 1.3, body = ( 1.0 - smoothstep( vA, vA + px, x ) ) * 0.07 / ( 0.25 + vA * 4.0 ); gl_FragColor = vec4( uC * ( edge + core * 0.7 + body ) * 0.5 * vK, 1.0 ); }' }));
  waves.renderOrder = 11; waves.frustumCulled = false; waves.name = 'waves'; put(waves);

  // ---- playing
  const ring = new Float32Array(N), rest = new Float32Array(N), press = new Float32Array(N), hold = new Float32Array(N), held = new Uint8Array(N); let quietFor = WAIT + REST_SECS, chord = 0, chordFor = 0, under = -1, first = true, played = 0;
  for (const k of REST[0]) rest[k] = 1;
  const I = {
    waves, strings, keys: [W, B],
    /** Sound key n (0..87).  level 0..1; later: seconds from now. */
    strike(k, level = 0.8, later = 0) { if (k < 0 || k >= N) return false; ring[k] = Math.max(ring[k], 0.45 + 0.55 * level); hold[k] = 0.22; quietFor = 0; played++; return voice.play(KEYS[k].midi, level, later); },
    /** Somebody plays at the console (play.js): key n stands in light, and is down, until release(n); its sound is not ours. */
    show(k, level = 0.8) { if (k < 0 || k >= N) return; ring[k] = Math.max(ring[k], 0.45 + 0.55 * level); held[k] = 1; quietFor = 0; }, release(k) { if (k >= 0 && k < N) held[k] = 0; }, letAll() { held.fill(0); }, still() { ring.fill(0); held.fill(0); quietFor = 0; rest.fill(0); },
    /** While somebody plays the four resting strings stay out. */
    awake() { quietFor = 0; },
    /** Which key does a click from o along d mean?  [n, distance] or null. */
    aim(o, d) { if (d.y > -1e-3) return null; const t = (DY + WHITE_H - o.y) / d.y; if (t < 0) return null; const k = keyAt(o.x + d.x * t, o.z + d.z * t, 0.4); return k < 0 ? null : [k, t * Math.hypot(d.x, d.y, d.z)]; },
    get played() { return played; }, get under() { return under; }, level: k => ring[k],
    /** feet: [x, z, y] of a visitor who is walking, or null. */
    update(dt, feet) {
      const now = feet && Math.abs(feet[2] - DY - 0.1) < 0.2 ? keyAt(feet[0], feet[1]) : -1; if (now !== under) { if (now >= 0) I.strike(now, 0.62); under = now; }
      quietFor += dt; const idle = quietFor > WAIT; if (idle) { chordFor += dt; if (chordFor > REST_SECS) { chordFor = 0; chord = (chord + 1) % REST.length; } } else chordFor = 0;
      let moved = first; first = false; const m = [false, false];
      for (let k = 0; k < N; k++) {
        const tau = 2.4 - 1.6 * k / 87; ring[k] *= Math.exp(-dt / tau); if (ring[k] < 0.004) ring[k] = 0; const want = idle && REST[chord].includes(k) ? 1 : 0; rest[k] += (want - rest[k]) * (1 - Math.exp(-dt * (want ? 0.9 : 2.2))); if (rest[k] < 0.004 && !want) rest[k] = 0;
        hold[k] -= dt; const g = Math.max(ring[k], rest[k]), p = Math.max(under === k || held[k] || hold[k] > 0 ? 1 : 0, rest[k]), was = press[k]; press[k] += (p - was) * (1 - Math.exp(-dt * 18)); if (Math.abs(press[k] - p) < 0.003) press[k] = p;
        const e = bed[k]; if (g !== on[k]) { on[k] = g; e.a.array[e.i] = Math.min(1, g * 1.05); sOn.array[k] = g; wv.array[k * 2 + 1] = WIDE * g; m[1] = true; }
        if (press[k] !== was || moved) { rot.makeRotationY(-e.th).setPosition(0, -DOWN * press[k], 0); e.im.setMatrixAt(e.i, rot); m[0] = true; }
      }
      if (m[0]) W.instanceMatrix.needsUpdate = B.instanceMatrix.needsUpdate = true; if (m[1]) W.geometry.attributes.aOn.needsUpdate = B.geometry.attributes.aOn.needsUpdate = sOn.needsUpdate = wv.needsUpdate = true;
    },
  };
  I.update(1, null); void clamp; void sstep; return I;
}
