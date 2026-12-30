// THE STONEWORK OF HER GARDENS (wing "private"): terraces with their walls, stairs whose hand-rails carry running water, balustrades of pierced marble, still
// pools, and the marbles they are made of.  Everything that is stone here also stands in the walk, from the same numbers.
import { THREE, createField } from '../common.js';
import { V, lerp, MeshBuilder, prep, merge, place, box, dressed, TILE, fixWinding } from '../palace-parts.js';
import { M } from './tools.js';
import { lattice } from './room.js';
import { MOON } from './private-sea.js';
import { BODY } from './palace.js';

/** How high the garden lies at x, on its axis: the shaders ask the same line the masons did. */
export const LEVEL = 'float lvl( float x ){ return x < 35.0 ? 0.0 : x < 41.0 ? - 3.2 * ( x - 35.0 ) / 6.0 : x < 55.0 ? -3.2 : x < 61.0 ? -3.2 - 3.2 * ( x - 55.0 ) / 6.0 : x < 77.0 ? -6.4 : x < 87.0 ? -6.4 - 5.4 * ( x - 77.0 ) / 10.0 : -11.8; }';
export const level = x => x < 35 ? 0 : x < 41 ? -3.2 * (x - 35) / 6 : x < 55 ? -3.2 : x < 61 ? -3.2 - 3.2 * (x - 55) / 6 : x < 77 ? -6.4 : x < 87 ? -6.4 - 5.4 * (x - 77) / 10 : -11.8;

export function stonesOf(S) {
  /** Marble slabs with a border of cut tile along every edge of a terrace (rects: [x0, z0, x1, z1]) and a great net of gold and lapis stars between. */
  const floor = (tag, rects, { cell = 2.4, extra = '', inlay = 1 } = {}) => dressed(S, 'pearl', { glow: 0, vein: 0.5, lustre: 0, roughness: 0.34, color: 0xd8cfc4, slab: { w: 1.2, d: 1.2, joint: 0.4 } }, 'garden-floor-' + tag, /* glsl */`
    if ( wN.y > 0.5 ) { vec2 p = vWPos.xz; float b = -1.0; ${rects.map(r => `{ vec2 e = min( p - vec2( ${r[0].toFixed(2)}, ${r[1].toFixed(2)} ), vec2( ${r[2].toFixed(2)}, ${r[3].toFixed(2)} ) - p ); b = max( b, min( e.x, e.y ) ); }`).join(' ')}
      vec3 c = diffuseColor.rgb * 0.66, em = vec3( 0.0 ); float r = roughnessFactor, m = 0.0, px = length( fwidth( p ) );
      if ( b > 0.30 && b < 0.84 ) { tile( p / 0.54, 0.018, c, r, m, em, 0.0 ); c *= 0.85; } else if ( b > 0.24 && b < 0.90 ) { c = vec3( 0.80, 0.50, 0.15 ); m = 0.5; r = 0.35; }
      else if ( b >= 0.90 ) { float id, d = zel( p / ${cell.toFixed(2)}, id ), w = 0.0045, q = px / ${cell.toFixed(2)}, ln = ( 1.0 - smoothstep( w, w + q, d ) ) * min( 1.0, w * 2.2 / q + 0.15 ) * ${inlay.toFixed(2)}; if ( id < 0.5 || id == 3.0 ) { c = mix( c, vec3( 0.03, 0.08, 0.40 ), 0.8 ); r = 0.2; } else if ( id == 1.0 ) c *= 0.80; c = mix( c, vec3( 0.80, 0.50, 0.15 ), ln ); m = ln * 0.55; }
      ${extra} diffuseColor.rgb = c; roughnessFactor = r; metalnessFactor = m; }`, { pars: TILE });
  /** The flank of the house over the terraces: tile to the breast, lace above, a frieze under the eave; its foot follows the garden down. */
  const flank = top => dressed(S, 'pearl', { glow: 0, vein: 0.2, lustre: 0.1, roughness: 0.55 }, 'garden-flank-' + top, /* glsl */`
    float side = step( abs( wN.z ), abs( wN.x ) ); vec2 q = vec2( mix( vWPos.x, vWPos.z, side ), vWPos.y ); vec3 T = side > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
    if ( abs( wN.y ) < 0.6 ) { float ft = vWPos.x < 36.0 ? 0.0 : -3.2, y = q.y - ft, tp = uFlankY - ft;
      if ( y < 1.62 ) { if ( y < 1.50 ) tile( vec2( q.x, y - 0.14 ) / 0.34, 0.022, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 ); else { diffuseColor.rgb = vec3( 0.80, 0.50, 0.15 ); metalnessFactor = 0.6; roughnessFactor = 0.32; } }
      else if ( y > tp - 0.9 && y < tp - 0.2 ) tile( vec2( q.x, y - tp + 0.9 ) / 0.70, 0.024, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 );
      else if ( y > tp - 1.0 ) { diffuseColor.rgb = vec3( 0.80, 0.50, 0.15 ); metalnessFactor = 0.6; roughnessFactor = 0.32; }
      else { float cell = 0.92, px = max( length( fwidth( q ) ) / cell, 1e-4 ), e = max( 0.012, px * 0.7 ); vec2 g = q / cell; float h = gebs( g ), hx = gebs( g + vec2( e, 0.0 ) ), hy = gebs( g + vec2( 0.0, e ) ), keep = 1.0 - smoothstep( 0.05, 0.16, px );
        vec3 n = normalize( wN - ( T * ( hx - h ) + vec3( 0.0, hy - h, 0.0 ) ) / e * 0.085 * keep ); normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz ); diffuseColor.rgb *= vec3( 0.93, 0.88, 0.80 ) * mix( 0.62, mix( 0.24, 1.0, smoothstep( 0.0, 0.9, h ) ), keep ); s.cav = max( s.cav, ( 1.0 - h ) * 0.55 * keep ); roughnessFactor = 0.6; s.f0 = 0.04; s.film = vec3( 1.0 ); } }`, { pars: TILE + '\nuniform float uFlankY;', uniforms: { uFlankY: { value: +top.toFixed(2) } }, kind: 'garden-flank' });
  /** Marble cut like lace on both sides, for arches that stand free in the open. */
  const lace = dressed(S, 'pearl', { glow: 0, vein: 0.2, lustre: 0.1, roughness: 0.5, color: 0xf0e9de }, 'garden-lace', /* glsl */`
    float ag = floor( atan( wN.x, - wN.z + 1e-6 ) / 0.7853982 + 0.5 ) * 0.7853982; vec2 t2 = vec2( cos( ag ), sin( ag ) ); vec2 q = vec2( dot( vWPos.xz, t2 ), vWPos.y ); vec3 T = vec3( t2.x, 0.0, t2.y ); if ( abs( wN.y ) < 0.6 ) { float cell = 0.60, px = max( length( fwidth( q ) ) / cell, 1e-4 ), e = max( 0.012, px * 0.7 ); vec2 g = q / cell; float h = gebs( g ), hx = gebs( g + vec2( e, 0.0 ) ), hy = gebs( g + vec2( 0.0, e ) ), keep = 1.0 - smoothstep( 0.05, 0.16, px );
      vec3 n = normalize( wN - ( T * ( hx - h ) + vec3( 0.0, hy - h, 0.0 ) ) / e * 0.075 * keep ); normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz ); diffuseColor.rgb *= mix( 0.75, mix( 0.34, 1.0, smoothstep( 0.0, 0.9, h ) ), keep ); s.cav = max( s.cav, ( 1.0 - h ) * 0.5 * keep ); }`);
  const riser = dressed(S, 'pearl', { glow: 0, vein: 0.2, lustre: 0, roughness: 0.4 }, 'garden-riser', /* glsl */`{ float side = step( abs( wN.z ), abs( wN.x ) ); tile( vec2( mix( vWPos.x, vWPos.z, side ), vWPos.y ) / 0.16, 0.030, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 ); }`, { pars: TILE });
  const ashlar = S.get('pearl', { glow: 0, vein: 0.35, lustre: 0, roughness: 0.62, color: 0xcfc4b6, ashlar: { course: 0.55, block: 1.4, joint: 0.008, strength: 1 } });
  /** A dome of lapis pierced with gold-rimmed stars, a light within.  c: [x, z], y0..y1: where the stars are, n: how many round it, row: rows a metre. */
  const pierced = (tag, c, y0, y1, n = 24, row = 0.95, k = 1.5) => dressed(S, 'lapis', { scale: 0.7 }, 'pierced-' + tag, /* glsl */`{ vec2 g = vec2( atan( vWPos.z - ( ${c[1].toFixed(2)} ), vWPos.x - ( ${c[0].toFixed(2)} ) ) / 6.2831853 * ${n.toFixed(1)}, ( vWPos.y - ( ${y0.toFixed(2)} ) ) * ${row.toFixed(3)} ); g.x += 0.5 * mod( floor( g.y ), 2.0 ); vec2 u = fract( g ) - 0.5; float a = abs( u.x ) + abs( u.y ), px = length( fwidth( g ) ), st = min( a, max( abs( u.x ), abs( u.y ) ) * 1.36 ), k = mix( 1.0 - smoothstep( 0.20 - px, 0.20 + px, st ), 0.13, smoothstep( 0.6, 1.6, px ) ), rim = ( 1.0 - smoothstep( 0.02, 0.02 + px, abs( st - 0.24 ) ) ) * ( 1.0 - smoothstep( 0.3, 0.9, px ) ); float inR = smoothstep( ${y1.toFixed(2)}, ${(y1 - 0.15 * (y1 - y0)).toFixed(2)}, vWPos.y ) * step( ${y0.toFixed(2)}, vWPos.y ); diffuseColor.rgb = mix( diffuseColor.rgb * 1.2, vec3( 0.86, 0.55, 0.16 ), rim * inR ); metalnessFactor = mix( metalnessFactor, 0.6, rim * inR ); totalEmissiveRadiance += vec3( 1.0, 0.56, 0.20 ) * ${k.toFixed(2)} * k * inR; }`);
  const post = S.get('pearl', { glow: 0, vein: 0.45, lustre: 0, roughness: 0.55, color: 0xe6ddd0 });   // for what stands level in the moon: it must not mirror it
  return { floor, flank, lace, riser, ashlar, pierced, post };
}

/** A beam that follows a line from A to B ([x, y, z]), w wide, from h0 to h1 over that line. */
export function slope(A, B, w, h0, h1, off = 0) {
  const mb = new MeshBuilder(), dx = B[0] - A[0], dz = B[2] - A[2], l = Math.hypot(dx, dz), sx = -dz / l, sz = dx / l, P = (p, s, h) => V(p[0] + sx * (off + s * w / 2), p[1] + h, p[2] + sz * (off + s * w / 2)), side = V(sx, 0, sz), fwd = V(dx / l, 0, dz / l);
  mb.flat(P(A, -1, h1), P(B, -1, h1), P(B, 1, h1), P(A, 1, h1), [0, 0, 0, 0], 0, V(0, 1, 0)); for (const s of [-1, 1]) mb.flat(P(A, s, h0), P(B, s, h0), P(B, s, h1), P(A, s, h1), [0.45, 0.45, 0, 0], 0, side.clone().multiplyScalar(s));
  mb.flat(P(A, -1, h0), P(A, 1, h0), P(A, 1, h1), P(A, -1, h1), [0.4, 0.4, 0, 0], 0, fwd.clone().negate()); mb.flat(P(B, -1, h0), P(B, 1, h0), P(B, 1, h1), P(B, -1, h1), [0.4, 0.4, 0, 0], 0, fwd); return fixWinding(mb.build());
}

/** Water that runs: ribbons between points, one draw call.  add(points [[x, y, z], ...], width); lamps lie on it where the shader is told (every `every` metres of x). */
export function runningWater(S) {
  const P = [], U = [], I = []; let n = 0;
  return {
    add(pts, w = 0.26) { let d = 0; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, sx = -(b[2] - a[2]) / l, sz = (b[0] - a[0]) / l; if (i) d += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]); const steep = Math.abs(b[1] - a[1]) / l; for (const s of [-1, 1]) { P.push(p[0] + sx * s * w / 2, p[1], p[2] + sz * s * w / 2); U.push(s, d, steep); } if (i) { const k = n; I.push(k - 2, k, k - 1, k - 1, k, k + 1); } n += 2; }); },
    build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(U, 3)); g.setIndex(I);
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uM: { value: MOON } }, vertexShader: 'attribute vec3 aW; varying vec3 vW, vP; void main(){ vW = aW; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uM; varying vec3 vW, vP; float hN( vec2 p, float sp ){ return texture2D( uNoiseA, vec2( p.x * 0.10 + vP.z * 0.03, p.y * 0.16 - uTime * sp ) ).r * 0.6 + texture2D( uNoiseA, vec2( p.x * 0.31, p.y * 0.5 - uTime * sp * 2.3 ) ).g * 0.4; }
          void main(){ float st = clamp( vW.z * 1.8, 0.0, 1.0 ), sp = mix( 0.045, 0.20, st ), h = hN( vW.xy, sp ), hx = hN( vW.xy + vec2( 0.10, 0.0 ), sp ), hy = hN( vW.xy + vec2( 0.0, 0.05 ), sp ); vec3 n = normalize( vec3( ( h - hy ) * 5.0, 1.0, ( h - hx ) * 3.0 ) ), v = normalize( vP - cameraPosition ), r = reflect( v, n ); float f = 0.06 + 0.94 * pow( 1.0 - clamp( dot( - v, n ), 0.0, 1.0 ), 4.0 );
          vec3 c = vec3( 0.006, 0.030, 0.045 ) + vec3( 0.06, 0.09, 0.22 ) * f + vec3( 0.8, 0.9, 1.15 ) * ( pow( max( dot( r, uM ), 0.0 ), 60.0 ) * 1.2 ); float foam = smoothstep( 0.52, 0.72, h ) * st; c += vec3( 0.26, 0.32, 0.46 ) * foam;
          float lx = abs( fract( vP.x / 3.0 ) - 0.5 ) * 3.0; c += vec3( 1.0, 0.50, 0.16 ) * exp( - lx * lx * 5.0 ) * ( 0.05 + 0.75 * smoothstep( 0.50, 0.72, h ) ) * step( vP.x, 88.0 ) * 0.28; c *= 1.0 - 0.6 * smoothstep( 0.7, 1.0, abs( vW.x ) ); gl_FragColor = vec4( c, 1.0 );\n#include <tonemapping_fragment>\n}` });
      const o = new THREE.Mesh(g, m); o.userData.soft = o.userData.noAir = true; o.name = 'running water'; return o; },
  };
}

/** A still pool in the open: what the mirror (if there is one) or else the shader itself knows of the sky, the moon and her stars lies in it.  Takes sheetMirror of terraces-lib.js. */
export function poolWater(S, geo, y, { deep = 0x031420 } = {}) {
  const m = new THREE.ShaderMaterial({ fog: false, uniforms: { uNoiseN: { value: S.noise.N }, uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uMirrorTex: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uM: { value: MOON }, uCol: { value: new THREE.Color(deep) } }, vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uNoiseN, uNoiseA, uMirrorTex; uniform mat4 uMirrorMat; uniform float uMirrorOn, uTime; uniform vec3 uM, uCol; varying vec3 vP; float h21( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
      void main(){ vec3 v = vP - cameraPosition; float dist = length( v ); v /= dist; vec2 q = vP.xz; vec2 g = ( texture2D( uNoiseN, q * 0.045 + uTime * vec2( 0.0012, 0.0008 ) ).xy + 0.5 * texture2D( uNoiseN, q * 0.17 - uTime * vec2( 0.003, 0.002 ) ).xy - 0.75 ) * 0.030; vec3 n = normalize( vec3( g.x, 1.0, g.y ) ), r = reflect( v, n ); r.y = max( r.y, 0.002 ); float f = 0.22 + 0.78 * pow( 1.0 - max( dot( - v, n ), 0.0 ), 3.0 ); vec3 c;
        if ( uMirrorOn > 0.5 ) { vec4 mp = uMirrorMat * vec4( vP, 1.0 ); c = textureLod( uMirrorTex, clamp( mp.xy / mp.w + g * vec2( 1.0, 1.5 ), 0.002, 0.998 ), 0.0 ).rgb; }
        else { c = mix( vec3( 0.075, 0.075, 0.18 ), vec3( 0.012, 0.022, 0.10 ), smoothstep( 0.0, 0.5, r.y ) ); float md = dot( r, uM ); c += vec3( 1.0, 0.96, 0.90 ) * ( smoothstep( 0.99985, 0.99990, md ) * 2.6 + pow( max( md, 0.0 ), 400.0 ) * 0.5 + pow( max( md, 0.0 ), 30.0 ) * 0.05 ); vec2 sq = r.xz / ( r.y + 0.3 ) * 26.0, id = floor( sq ); float k = h21( id ); c += vec3( 0.8, 0.9, 1.1 ) * step( 0.93, k ) * ( 1.0 - smoothstep( 0.03, 0.14, length( fract( sq ) - 0.5 ) ) ) * 0.7; }
        gl_FragColor = vec4( uCol * 0.6 + c * f, 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(geo, m); o.position.y = y; o.updateMatrixWorld(true); o.userData.soft = o.userData.noAir = true; return o;
}

/** Marble balustrades with pierced stars: collects stretches, then sets them down as posts and caps (merged) and panels (a field in two thicknesses). */
export function balustrades({ K, parts, mat }) {
  const segs = [], stone = [], uses = [], gold = [];
  const R = BODY.rail;
  return {
    uses,
    /** a, b: [x, z]; y; lean: { out: [x, z], id, n } places to lean on it */
    add(a, b, y, { lean = null, ends = [1, 1] } = {}) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(1, Math.round(L / 1.9)), m = M((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, ry), put = g => stone.push(g.applyMatrix4(m));
      put(place(box(L + 0.12, 0.09, 0.38), [0, R - 0.09, 0])); put(place(box(L, 0.05, 0.28), [0, R - 0.14, 0])); put(place(box(L, 0.09, 0.26), [0, 0, 0]));
      for (let i = 0; i <= n; i++) { const end = i === 0 ? ends[0] : i === n ? ends[1] : 0, x = -L / 2 + L * i / n; put(place(box(end ? 0.34 : 0.17, R - 0.1, end ? 0.34 : 0.24), [x, 0, 0])); if (end) { put(place(box(0.44, 0.08, 0.44), [x, R, 0])); gold.push(M(a[0] + (b[0] - a[0]) * i / n, y + R + 0.08, a[1] + (b[1] - a[1]) * i / n)); } }
      for (let i = 0; i < n; i++) segs.push(m.clone().multiply(M(-L / 2 + L * (i + 0.5) / n, 0, 0, 0, [L / n / 1.9, 1, 1])));
      K.walk.wall(a, b, { t: 0.17, y0: y - 0.3, y1: y + 1.3 });
      if (lean) { const k = lean.n || Math.max(1, Math.floor(L / 1.8)), l = Math.hypot(...lean.out), ox = lean.out[0] / l, oz = lean.out[1] / l; for (let i = 0; i < k; i++) { const t = (i + 0.5) / k, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), w = i % 2 ? i : i + 1 < k ? i + 2 : i; uses.push({ id: `${lean.id}-${i + 1}`, title: lean.title || 'The balustrade', ...(lean.note ? { note: lean.note } : {}), use: 'lean', at: [x, y + 0.55, z], size: [L / k, 1.1, 0.46], turn: Math.atan2(-ox, -oz), focus: { pos: [x - ox * 0.37, y, z - oz * 0.37], look: [x + ox * 30, y - (lean.down ?? 1), z + oz * 30], fov: 62 }, up: [x - ox * 0.85, z - oz * 0.85, y], ...(w > 0 && w !== i + 1 ? { with: `${lean.id}-${w}` } : {}) }); } }
    },
    build() {
      K.mesh(merge(stone), mat); const near = lattice(-0.95, 0.09, 1.9, R - 0.2, 0.475, (x, y) => y > 0.09 && y < R - 0.14, { b: 0.034, t: 0.05 }), far = (() => { const g = []; for (let i = 0; i < 5; i++) g.push(place(box(0.07, R - 0.22, 0.04), [-0.76 + i * 0.38, 0.09, 0])); g.push(place(box(1.9, 0.07, 0.04), [0, 0.42, 0])); return merge(g); })();
      const f = createField(segs, K.high ? [{ geo: near, mat, upto: 16 }, { geo: far, mat, upto: 130 }] : [{ geo: far, mat, upto: 70 }], { cell: 6, name: 'pierced marble', shadow: K.high ? 0 : -1 }); K.root.add(f.object); parts.push(f);
      if (gold.length) K.many(prep(new THREE.SphereGeometry(0.095, K.high ? 14 : 8, K.high ? 10 : 6).translate(0, 0.09, 0)), K.mat.gold, gold, { cast: false });
    },
  };
}

/** A flight of marble steps with tile on every riser; its hand-rails are two runnels: water comes down in them, in small lamps' light.  from: the foot, to: the head ([x, y, z]). */
export function waterStair({ K, stones, water, from, to, width = 4, base = -1.2, rail = 0.50 }) {
  const rise = to[1] - from[1], dx = to[0] - from[0], dz = to[2] - from[2], run = Math.hypot(dx, dz), n = Math.round(rise / 0.16), r = rise / n, d = run / n, m = M(from[0], from[1], from[2], -Math.atan2(dz, dx)), tr = new MeshBuilder(), ri = new MeshBuilder(), w = width / 2;
  for (let i = 0; i < n; i++) { const x0 = i * d, x1 = (i + 1) * d, y0 = i * r, y1 = y0 + r; ri.flat(V(x0, y0, -w), V(x0, y0, w), V(x0, y1, w), V(x0, y1, -w), [0.35, 0.35, 0, 0], 0, V(-1, 0, 0)); tr.flat(V(x0 - 0.02, y1, -w), V(x0 - 0.02, y1, w), V(x1, y1, w), V(x1, y1, -w), [0, 0, 0.3, 0.3], 0, V(0, 1, 0)); }
  K.mesh(tr.build(), K.mat.marble, { m, cast: false }); K.mesh(ri.build(), stones.riser, { m, cast: false }); K.mesh(slope(from, to, width - 0.02, base, -0.06), stones.ashlar);
  K.walk.stair({ from, to, width, base: from[1] + base, name: 'stair' });
  const ux = dx / run, uz = dz / run, sx = -uz, sz = ux, H = 0.88;
  for (const s of [-1, 1]) { const o = s * (w + 0.06), A = [from[0], from[1], from[2]], B = [to[0], to[1], to[2]]; K.mesh(slope(A, B, rail, base, H - 0.10, o), stones.ashlar); for (const e of [-1, 1]) K.mesh(slope(A, B, 0.12, H - 0.10, H, o + e * (rail / 2 - 0.05)), K.mat.marble, { cast: false }); K.mesh(slope(A, B, rail + 0.03, H - 0.16, H - 0.13, o), K.mat.gold, { cast: false });
    water.add([[to[0] + sx * o, to[1] + H - 0.045, to[2] + sz * o], [from[0] + sx * o, from[1] + H - 0.045, from[2] + sz * o]].reduce((l, p, i, a) => { if (!i) return [p]; const N = 24; for (let k = 1; k <= N; k++) l.push([lerp(a[0][0], p[0], k / N), lerp(a[0][1], p[1], k / N), lerp(a[0][2], p[2], k / N)]); return l; }, []), rail - 0.22);
    const at = (p, q) => [p[0] + sx * o + ux * q, p[2] + sz * o + uz * q]; for (const [p, q] of [[from, -0.16], [to, 0.16]]) { const [x, z] = at(p, q); K.mesh(place(box(0.62, 1.02, 0.62), [x, p[1], z]), stones.post); K.mesh(place(box(0.72, 0.09, 0.72), [x, p[1] + 1.02, z]), stones.post); K.mesh(place(box(0.66, 0.035, 0.66), [x, p[1] + 0.985, z]), K.mat.gold, { cast: false }); K.walk.box({ x, z, w: 0.62, d: 0.62, y0: p[1] - 0.3, y1: p[1] + 1.3 }); }
    K.walk.wall([from[0] + sx * o, from[2] + sz * o], [to[0] + sx * o, to[2] + sz * o], { t: rail / 2, y0: Math.min(from[1], to[1]) - 0.4, y1: Math.max(from[1], to[1]) + 1.1 }); }
  return { off: w + 0.06, heads: [from, to] };
}

/** Few copies of a thing are cheaper as one piece: every instanced mesh in `root` with at most `most` copies is written out into plain meshes, which K.finish then joins by their
 *  stone.  Call it before finish(). */
export function fold(K, root, parts, { most = 12, tris = 40000 } = {}) {
  const fields = new Set(parts.map(p => p.object).filter(Boolean)), inField = o => { for (let p = o; p; p = p.parent) if (fields.has(p)) return true; return false; }, l = []; root.traverse(o => { if (o.isInstancedMesh && o.count > 0 && o.count <= most && !o.userData.soft && !Array.isArray(o.material) && !o.material.transparent && !o.material.isShaderMaterial && !/lantern/.test(o.material.name) && !inField(o)) { const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * o.count; if (n <= tris) l.push(o); } });
  const m = new THREE.Matrix4(); root.updateMatrixWorld(true); for (const o of l) { const inv = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(o.matrixWorld), gs = []; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); gs.push(o.geometry.clone().applyMatrix4(m.premultiply(inv))); } K.mesh(merge(gs), o.material, { parent: root, cast: o.castShadow, noAir: o.userData.noAir }); o.removeFromParent(); o.dispose?.(); }
  return l.length;
}
