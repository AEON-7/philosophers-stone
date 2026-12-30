// THE EVENING ROUND THE HALL: a terrace one can walk, a rail, the outer wall, the sea a few metres below, and far rocks with a lamp or two.
import { THREE, sparks, lampLight } from '../common.js';
import { V, lerp, clamp, sstep, TAU, mulberry32, mesh, instanced } from '../mystics-tools.js';
import { MeshBuilder, Profile, lathe, merge, box, cyl, prep, place, fixWinding } from '../../../core/geo.js';
import { rocky } from './tune.js';
import { RO, EDGE, RAIL, TOP, SOUTH, YS, FOYER, polar } from './plan.js';

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y); return lerp(lerp(hash(X, Y), hash(X + 1, Y), u), lerp(hash(X, Y + 1), hash(X + 1, Y + 1), u), v); };
/** The lamps on the outer wall, one over every sheaf of strings: how far from the middle of the house, and how high. */
export const SCONCE = { r: RO - 0.16 + 0.78, y: TOP + 5.86 };
/** A tall rock that stands in the sea: flat on top, broken into ledges. */
const rockAt = (r, h, seed) => (u, v) => { const a = u * TAU, c = Math.cos(a), s = Math.sin(a), g = v * 6 + noise(c * 2 + seed, s * 2) * 1.4, k = (Math.floor(g) + sstep(0.55, 1, g % 1)) / 7, n = noise(c * 2.2 + seed * 3, s * 2.2 + v * 3.1) * 0.55 + noise(c * 5 + seed, s * 5 + v * 9) * 0.25, w = v > 0.93 ? lerp(1, 0.02, (v - 0.93) / 0.07) : 1; return V(c * r * (1.15 - 0.55 * k + (n - 0.4) * 0.7) * w, h * Math.min(1, v / 0.93) + (v > 0.93 ? n * 1.2 : 0), s * r * (1.15 - 0.55 * k + (n - 0.4) * 0.7) * w); };
function rock(r, h, seed, q) {
  const mb = new MeshBuilder(), nu = q === 2 ? 84 : q ? 60 : 26, nv = q === 2 ? 44 : q ? 30 : 14, P = rockAt(r, h, seed);
  mb.grid(nu, nv, (u, v) => { const e = 0.012, p = P(u, v), n = P(u, Math.min(1, v + e)).sub(P(u, Math.max(0, v - e))).cross(P(u + e, v).sub(P(u - e, v))); if (n.lengthSq() < 1e-12) n.set(0, 1, 0); n.normalize(); if (n.x * p.x + n.z * p.z < 0 && v < 0.93) n.negate(); if (v >= 0.93 && n.y < 0) n.negate(); return { p, n, occ: 0.3 * (1 - v) }; });
  return fixWinding(mb.build());
}
export const ROCKS = [[-58, -292, 26, 34], [62, -240, 17, 27], [-228, -120, 30, 46], [-120, 214, 24, 30], [214, -40, 22, 40], [150, 210, 30, 36], [-20, -520, 60, 60]];

export function buildOutside(engine, st, put, q, H) {
  // stones of its own: they see the open sky, not the gold of the hall
  const { L } = st, sky = m => { m.envMap = st.sky.env; m.envMapIntensity = H.outside; return m; }, stone = sky(L.get('pearl', { vein: 0.75, roughness: 0.46 })), trim = sky(L.get('alabaster', { vein: 0.28, roughness: 0.4 })), gold = sky(L.get('gold', { roughness: 0.42 })), blue = sky(L.get('lapis', { scale: 1.7, roughness: 0.3 })), o = Math.asin((FOYER.hw + 2 * FOYER.t - 0.05) / RO), a0 = SOUTH + o * 0.80, a1 = SOUTH - o * 0.80 + TAU, seg = q ? 120 : 60, arc = (p, s = seg) => lathe(p, s, { a0, a1 });
  // the terrace: a floor with a worked edge, and the great round foot of the house going down into the water
  const foot = [[RO - 0.02, TOP - 0.003, 0.35, true], [EDGE, TOP - 0.003, 0, true], [EDGE + 0.05, TOP - 0.06, 0, true], [EDGE + 0.05, TOP - 0.22, 0.1, true], [EDGE - 0.12, TOP - 0.42, 0.45, true], [EDGE - 0.25, TOP - 0.60, 0.3, true], [EDGE - 0.25, TOP - 2.6, 0, true], [EDGE + 0.05, TOP - 2.7, 0, true], [EDGE + 0.05, TOP - 3.0, 0.1, true], [EDGE - 0.10, TOP - 3.2, 0.2, true], [EDGE + 0.6, -14, 0, true]].reverse();
  put(mesh(arc(foot), stone));
  const rail = [[RAIL + 0.17, TOP + 0.98, 0.2, true], [RAIL + 0.19, TOP + 1.03, 0, true], [RAIL + 0.15, TOP + 1.10, 0, true], [RAIL - 0.15, TOP + 1.10, 0, true], [RAIL - 0.19, TOP + 1.03, 0, true], [RAIL - 0.17, TOP + 0.98, 0.2, true], [RAIL + 0.17, TOP + 0.98, 0.3, true]], base = [[RAIL + 0.17, TOP - 0.01, 0.3, true], [RAIL + 0.17, TOP + 0.14, 0, true], [RAIL - 0.17, TOP + 0.14, 0, true], [RAIL - 0.17, TOP - 0.01, 0.4, true]];
  const g = [arc(rail), arc(base)], bays = 24;
  for (let i = 0; i <= bays; i++) { const a = lerp(a0 + 0.006, a1 - 0.006, i / bays), [x, z] = polar(a, RAIL); g.push(place(box(0.40, 1.16, 0.40), [x, TOP - 0.01, z], -a), place(box(0.48, 0.07, 0.48), [x, TOP + 1.15, z], -a)); }
  put(mesh(merge(g), trim));
  { const p = new Profile(0.075, 0.13, q ? 3 : 2); p.up(0.05).to(0.045, 0.21).ovolo(0.22, 0.05).to(0.04, 0.70).cavetto(0.14, 0.035).up(0.05).to(0.075, 0.99); const b = lathe(p, q === 2 ? 8 : q ? 6 : 5), per = q === 2 ? 12 : q ? 10 : 7, sectors = [[], [], [], [], [], []];
    for (let i = 0; i < bays; i++) for (let k = 1; k <= per; k++) { const a = lerp(a0, a1, (i + k / (per + 1)) / bays), [x, z] = polar(a, RAIL); sectors[Math.floor(i / 4)].push(new THREE.Matrix4().setPosition(x, TOP, z)); }
    for (const s of sectors) put(instanced(b, trim, s, { cast: false })); }
  // the cornice of the outer wall, and a gold line under it
  put(mesh(arc([[RO - 0.02, YS - 0.9, 0.2, true], [RO + 0.06, YS - 0.9, 0, true], [RO + 0.06, YS - 0.45, 0.2, true], [RO + 0.30, YS - 0.20, 0.3, false], [RO + 0.62, YS - 0.05, 0.1, true], [RO + 0.62, YS + 0.18, 0, true], [RO + 0.70, YS + 0.30, 0, true], [RO - 0.6, YS + 0.45, 0, true]]), trim), mesh(arc([[RO + 0.075, YS - 0.72, 0, true], [RO + 0.075, YS - 0.66, 0, true]]), gold, { cast: false }));

  gold.envMapIntensity = H.outside * 2.0; const leaf = sky(L.get('gold', { roughness: 0.46, emissive: 0xb06a1c, emissiveIntensity: 0.30 }));   // the gold of the sheaves has a little warmth of its own: it would mirror only the dark sky
  // ---- the outer wall between the windows: two flat pilasters, and a sunk field of lapis with a sheaf of gold strings
  { const w = [], g = [], b = [], y0 = TOP, H1 = YS - 0.9 - TOP; for (const x of [-2.55, 2.55]) { w.push(place(box(0.62, 0.42, 0.26), [x, y0, 0.05]), place(box(0.48, H1 - 0.42, 0.16), [x, y0 + 0.42, 0.04]), place(box(0.62, 0.12, 0.24), [x, y0 + H1 - 0.50, 0.05])); g.push(place(box(0.52, 0.16, 0.20), [x, y0 + H1 - 0.68, 0.05])); }
    b.push(place(box(2.7, 4.3, 0.05), [0, y0 + 1.15, 0.195])); for (const x of [-1.41, 1.41]) w.push(place(box(0.14, 4.58, 0.16), [x, y0 + 1.01, 0.15])); for (const y of [1.01, 5.45]) w.push(place(box(2.96, 0.14, y < 2 ? 0.26 : 0.16), [0, y0 + y, 0.15]));
    const N = q ? 15 : 9; for (let i = 0; i < N; i++) { const u = i / (N - 1) - 0.5, a = V(u * 2.3, y0 + 1.42, 0.235), c = V(-u * 0.5, y0 + 5.1, 0.235), d = c.clone().sub(a), l = d.length(), r = prep(new THREE.BoxGeometry(0.022, l, 0.022)); r.translate(0, l / 2, 0); r.rotateZ(-Math.atan2(d.x, d.y)); g.push(place(r, a.toArray())); } g.push(place(box(2.5, 0.05, 0.05), [0, y0 + 1.38, 0.235]), place(box(0.7, 0.05, 0.05), [0, y0 + 5.08, 0.235]));
    const at = Array.from({ length: 11 }, (_, i) => { const a = SOUTH + (i + 1) / 12 * TAU, [x, z] = polar(a, RO - 0.16); return new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition(x, 0, z); }); put(instanced(merge(w), trim, at, { cast: false }), instanced(merge(g), leaf, at, { cast: false }), instanced(merge(b), blue, at, { cast: false })); }
  { // the lamp over each sheaf: an arm of gold and a bowl that throws its light down the strings
    const arm = new THREE.CatmullRomCurve3([V(0, 5.62, 0.12), V(0, 5.72, 0.40), V(0, 6.02, 0.62), V(0, 6.10, 0.78)]), g = [prep(new THREE.TubeGeometry(arm, q ? 14 : 7, 0.022, q ? 8 : 5)), place(box(0.16, 0.30, 0.05), [0, 5.47, 0.13])], p = new Profile(0.0, 6.12, 3); p.to(0.05, 6.11).to(0.17, 5.99).to(0.19, 5.95).to(0.165, 5.96).to(0.05, 6.06).to(0, 6.07);
    const b = lathe(p, q ? 20 : 10); b.translate(0, 0, 0.78); g.push(b); const m = merge(g); m.translate(0, TOP, 0); const at = Array.from({ length: 11 }, (_, i) => { const a = SOUTH + (i + 1) / 12 * TAU, [x, z] = polar(a, RO - 0.16); return new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition(x, 0, z); });
    put(instanced(m, sky(L.get('gold', { roughness: 0.42, side: 'double' })), at, { cast: false }), sparks(engine, at.map((_, i) => { const [x, z] = polar(SOUTH + (i + 1) / 12 * TAU, SCONCE.r); return { at: [x, SCONCE.y + 0.08, z], size: 0.9, color: H.lamps, k: 1.0 }; }), { halo: 0.26, heart: 0.13 })); }
  // ---- the sea: one flat sheet a few metres below.  Its waves are the baked noise in three sizes; it gives back the sky, and the moon as a road of light
  const C = c => ({ value: new THREE.Color(c) }), sea = new THREE.Mesh(new THREE.RingGeometry(18, 2600, 64, 12).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
    uniforms: { uNoiseA: st.S.uniforms.uNoiseA, uTime: st.S.uniforms.uTime, uLow: C(H.sea.low), uHigh: C(H.sea.high), uFar: C(H.sea.far), uGlint: C(H.sea.glint), uM: { value: new THREE.Vector3(...H.stage.moon).normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }',
    fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uLow, uHigh, uFar, uGlint, uM; varying vec3 vP;
      vec2 slope( vec2 q, vec2 v ){ vec2 e = vec2( 0.006, 0.0 ), p = q + v * uTime; return vec2( texture( uNoiseA, p + e.xy ).r - texture( uNoiseA, p - e.xy ).r, texture( uNoiseA, p + e.yx ).r - texture( uNoiseA, p - e.yx ).r ); }
      void main(){ vec3 d = vP - cameraPosition; float l = length( d ), far = clamp( l / 520.0, 0.0, 1.0 ); vec3 V = d / l;
        vec2 s = slope( vP.xz * 0.011, vec2( 0.0011, 0.0007 ) ) * 1.1 + slope( vP.zx * 0.037, vec2( -0.0021, 0.0016 ) ) * 0.8 * ( 1.0 - 0.6 * far ) + slope( vP.xz * 0.13, vec2( 0.004, -0.003 ) ) * 0.5 * ( 1.0 - far );
        vec3 n = normalize( vec3( - s.x * 2.2, 1.0, - s.y * 2.2 ) ), r = reflect( V, n ); r.y = abs( r.y ); float f = 0.03 + 0.97 * pow( 1.0 - clamp( dot( - V, n ), 0.0, 1.0 ), 5.0 );
        vec3 sky = mix( uFar, uHigh, smoothstep( 0.0, 0.5, r.y ) ), c = mix( uLow, sky, f * 0.85 ); float m = max( dot( r, uM ), 0.0 ); c += uGlint * ( pow( m, 420.0 ) * 5.0 + pow( m, 40.0 ) * 0.16 ) * ( 0.35 + f );
        c = mix( c, uFar, 0.75 * ( 1.0 - exp( - l / 900.0 ) ) ); c = mix( c, uFar, smoothstep( 900.0, 2200.0, l ) ); gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
      }` })); sea.position.y = -9; sea.renderOrder = -5; sea.name = 'sea'; sea.userData.soft = true; sea.matrixAutoUpdate = false; sea.updateMatrix(); put(sea);
  // the haze that lies on the edge of the sea: without it the sky ends in a dark line
  { const m = new THREE.Mesh(new THREE.CylinderGeometry(2300, 2300, 900, 48, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, uniforms: { uFar: C(H.sea.far) },
      vertexShader: 'varying vec3 vP; void main(){ vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }',
      fragmentShader: `uniform vec3 uFar; varying vec3 vP; void main(){ float e = ( vP.y - cameraPosition.y ) / 2300.0; gl_FragColor = vec4( uFar, 0.92 * exp( - max( e, 0.0 ) / 0.028 ) );
        #include <tonemapping_fragment>
      }` })); m.renderOrder = -6; m.name = 'haze'; m.userData.soft = true; m.matrixAutoUpdate = false; m.updateMatrix(); put(m); }
  // ---- the rocks, each with a small house and its lamps
  const rs = [], hs = [], lamps = [], rnd = mulberry32(41);
  ROCKS.forEach(([x, z, r, h], i) => { rs.push(place(rock(r, h + 40, i + 1.3, q), [x, -40, z])); const n = i === 6 ? 5 : 2 + Math.floor(rnd() * 2); for (let k = 0; k < n; k++) { const a = rnd() * TAU, d = r * 0.42 * Math.sqrt(rnd()), w = 3 + rnd() * 3, t = 4 + rnd() * 7, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; hs.push(place(cyl(w * 0.5, w * 0.52, t, q ? 14 : 8), [px, h - 1, pz]), place(cyl(w * 0.64, w * 0.60, 0.5, q ? 14 : 8), [px, h - 1 + t, pz]), place(prep(new THREE.SphereGeometry(w * 0.5, q ? 14 : 8, q ? 6 : 4, 0, TAU, 0, Math.PI / 2)), [px, h - 0.5 + t, pz])); const L = Math.hypot(px, pz), ux = -px / L, uz = -pz / L; for (let j = 0; j < 3; j++) lamps.push({ at: [px + ux * (w * 0.62) - uz * (j - 1) * w * 0.3, h + 1 + rnd() * (t - 3), pz + uz * (w * 0.62) + ux * (j - 1) * w * 0.3], size: 2.2 + rnd() * 1.6, color: 0xffa85a, k: 0.9 }); } });
  const far = mesh(merge(rs), rocky(L.get('pearl', { color: 0x6a6684, vein: 0.2, lustre: 0, roughness: 0.9, glow: 0.9, glowColor: 0x38459c, scale: 0.12 })), { cast: false, receive: false }), town = mesh(merge(hs), L.get('pearl', { color: 0xc9c2d4, vein: 0.1, lustre: 0, roughness: 0.8, glow: 0.22, glowColor: 0x5060b0 }), { cast: false, receive: false }), lights = sparks(engine, lamps, { halo: 0.5, heart: 0.25 }); put(far, town, lights);
  // the moon draws one edge of each rock and house
  const md = V(...H.moonAt).normalize(), mc = new THREE.Color(H.moon[0]).multiplyScalar(H.rockMoon[engine.tier.shadows > 0 ? 0 : 1]); for (const o of [far, town]) { lampLight(o, { key: 'farmoon', glsl: `beam( vec3( ${md.toArray().map(x => x.toFixed(4)).join(', ')} ), vec3( ${mc.toArray().map(x => x.toFixed(4)).join(', ')} ) );` }); o.userData.noLamps = true; }
  // at their feet the sea breaks: a torn ring of foam on the water, and a little mist that stands up the stone
  { const p = [], e = [], ix = [], N = q ? 72 : 36, y0 = sea.position.y; ROCKS.forEach(([x, z, r, h], i) => { const P = rockAt(r, h + 40, i + 1.3), v = (y0 + 40) / (h + 40) * 0.93, wide = 5 + r * 0.16; for (const [kind, rows] of [[0, [[0.93, 0, 0.1, 0], [1, 0.35, 0.1, 0.35], [1, 1, 0.1, 1]]], [1, [[1.015, 0, 0, 0], [1.05, 0.2, 4, 0.35], [1.06, 0.3, 13, 1]]]]) { const base = p.length / 3;
      for (let k = 0; k <= N; k++) { const o = P(k / N, v), l = Math.hypot(o.x, o.z); for (const [f, out, up, t] of rows) { const s = f + out * wide / l; p.push(x + o.x * s, y0 + up, z + o.z * s); e.push(t, k / N * TAU * r, kind, i); } }
      for (let k = 0; k < N; k++) for (let j = 0; j < 2; j++) { const a = base + k * 3 + j; ix.push(a, a + 1, a + 4, a, a + 4, a + 3); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(e, 4)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { uNoiseA: st.S.uniforms.uNoiseA, uTime: st.S.uniforms.uTime, uFoam: C(H.sea.foam), uFar: C(H.sea.far) },
      vertexShader: 'attribute vec4 aE; varying vec4 vE; varying vec3 vP; void main(){ vE = aE; vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }',
      fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uFoam, uFar; varying vec4 vE; varying vec3 vP;
        void main(){ float e = vE.x, breath = 0.10 * sin( uTime * 0.55 + vE.w * 2.1 + vE.y * 0.06 ), n = texture( uNoiseA, vec2( vE.y * 0.016 + vE.w * 0.37, e * 0.20 - uTime * 0.006 ) ).r * 0.6 + texture( uNoiseA, vP.xz * 0.045 + uTime * 0.004 ).g * 0.4;
          float foam = smoothstep( 0.40, 0.66, n + 0.34 - ( e + breath ) * 0.62 ) * ( 1.0 - smoothstep( 0.55, 1.0, e ) ), side = abs( dot( normalize( cross( dFdx( vP ), dFdy( vP ) ) + 1e-7 ), normalize( cameraPosition - vP ) ) ), mist = smoothstep( 0.12, 0.6, side ) * ( 1.0 - e ) * ( 1.0 - e ) * ( 0.25 + 0.9 * n ) * 0.75;
          gl_FragColor = vE.z > 0.5 ? vec4( mix( uFar, uFoam, 0.18 ), mist ) : vec4( uFoam * 0.62, foam * 0.85 );
          #include <tonemapping_fragment>
        }` })); m.renderOrder = -4; m.name = 'surf'; m.userData.soft = true; m.matrixAutoUpdate = false; m.updateMatrix(); put(m); }
  void clamp; void sstep; return { sea, lights, stone };
}
