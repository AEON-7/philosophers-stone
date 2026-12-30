// WHAT THE WING "ARTS" IS BUILT WITH (the Heart, the Atelier, the Hall of Gowns): walls for rooms of eight sides, the great pierced lantern, hoops of
// glass lamps, and small things that shine.  Everything else comes from the palace's own kit (palace.js).
import { THREE } from '../common.js';
import { V, TAU, prep, merge, place, box, cyl, lathe, dressed, TILE, STARS_GLSL, MeshBuilder, mulberry32 } from '../palace-parts.js';
import { M } from './tools.js';

/** The kit's wall for rooms whose sides stand at any eighth of a turn (the kit's own reads x or z and would tear on a slanted side): cut tile to the breast, a gilt band, lace over a lapis
 *  ground, a frieze of tile under the top.  top: height of the wall; cell: metres of one star of the lace; calm: [from, to] heights where the plaster stays smooth; ground: colour behind the lace; tint: colour of the plaster. */
export function octWall(S, { top = 9, cell = 0.62, ground = [0.020, 0.050, 0.26], tint = [0.95, 0.87, 0.74], dado = 1.5, frieze = 0.36, calm = null, calmTint = [0.62, 0.58, 0.55], tag = '' } = {}) {
  const v3 = a => `vec3( ${a.map(x => x.toFixed(3)).join(', ')} )`, f = x => x.toFixed(3);
  return dressed(S, 'pearl', { glow: 0, vein: 0.2, lustre: 0.1, roughness: 0.55 }, 'arts-wall-' + tag + [top, cell, dado, frieze, ground, tint, calm, calmTint].join('_'), /* glsl */`
    float an = floor( atan( wN.z, wN.x ) / 0.78539816 + 0.5 ) * 0.78539816; vec3 T = vec3( - sin( an ), 0.0, cos( an ) ); vec2 q = vec2( dot( vWPos, T ), vWPos.y );
    if ( abs( wN.y ) < 0.6 ) { float y = q.y;
      if ( y < ${f(dado)} ) { tile( vec2( q.x, y - 0.14 ) / 0.34, 0.022, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 ); if ( y < 0.14 ) { diffuseColor.rgb = vec3( 0.02, 0.05, 0.28 ); metalnessFactor = 0.0; roughnessFactor = 0.2; } }
      else if ( y > ${f(top - frieze - 0.06)} && y < ${f(top - 0.06)} ) tile( vec2( q.x, y - ${f(top - frieze - 0.06)} ) / ${f(frieze)}, 0.028, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 );
      else if ( y < ${f(dado + 0.12)} || y > ${f(top - frieze - 0.15)} ) { diffuseColor.rgb = vec3( 0.80, 0.50, 0.15 ); metalnessFactor = 0.6; roughnessFactor = 0.32; }${calm ? `
      else if ( y > ${f(calm[0])} && y < ${f(calm[1])} ) { diffuseColor.rgb *= ${v3(calmTint)} * ( 0.78 + 0.44 * texture( uNoiseA, q * 0.16 ).r ); s.f0 = 0.04; s.film = vec3( 1.0 ); if ( y < ${f(calm[0] + 0.05)} || y > ${f(calm[1] - 0.05)} ) { diffuseColor.rgb = vec3( 0.80, 0.50, 0.15 ); metalnessFactor = 0.6; roughnessFactor = 0.32; } }` : ''}
      else {
        float px = max( length( fwidth( q ) ) / ${f(cell)}, 1e-4 ), e = max( 0.012, px * 0.7 ); vec2 g = q / ${f(cell)}; float h = gebs( g ), hx = gebs( g + vec2( e, 0.0 ) ), hy = gebs( g + vec2( 0.0, e ) ), keep = 1.0 - smoothstep( 0.05, 0.16, px );
        vec3 n = normalize( wN - ( T * ( hx - h ) + vec3( 0.0, hy - h, 0.0 ) ) / e * 0.085 * keep ); normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz ); float up = smoothstep( 0.10, 0.62, h );
        diffuseColor.rgb = mix( mix( ${v3(ground)}, diffuseColor.rgb * ${v3(tint)}, 0.42 ), mix( ${v3(ground)}, diffuseColor.rgb * ${v3(tint)}, up ), keep ); s.cav = max( s.cav, ( 1.0 - h ) * 0.40 * keep ); roughnessFactor = mix( 0.28, 0.6, up ); s.f0 = 0.04; s.film = vec3( 1.0 );
      }
    }`, { pars: TILE });
}

/** The lantern as large as a room: brass pierced with rows of stars between eight ribs, a gilt foot open to the floor, a crown.  1 unit from foot to neck.  -> { body, solid } */
export function greatLantern(high) {
  const P = [[0.16, 0.06, 0, true], [0.27, 0.12, 0, false], [0.38, 0.24, 0, false], [0.43, 0.38, 0, false], [0.42, 0.50, 0, false], [0.36, 0.61, 0, false], [0.26, 0.70, 0, false], [0.16, 0.76, 0, false], [0.12, 0.84, 0, true]], n = high ? 96 : 48, body = lathe(P, n);
  const s = [lathe([[0.13, 0.03, 0, true], [0.18, 0.02, 0, true], [0.195, 0.05, 0, false], [0.17, 0.085, 0, true], [0.13, 0.08, 0, true]], n / 2), lathe([[0.425, 0.355, 0, true], [0.455, 0.37, 0, false], [0.46, 0.40, 0, false], [0.45, 0.43, 0, false], [0.42, 0.445, 0, true]], n), lathe([[0.115, 0.82, 0, true], [0.16, 0.85, 0, true], [0.17, 0.88, 0, false], [0.10, 0.93, 0, false], [0.05, 1.0, 0, false], [0.03, 1.1, 0, true]], n / 2)];
  for (let k = 0; k < 8; k++) { const mb = new MeshBuilder(), a = k / 8 * TAU, c = Math.cos(a), d = Math.sin(a), w = 0.011; for (let i = 0; i < P.length - 1; i++) { const [r0, y0] = P[i], [r1, y1] = P[i + 1], q = (r, y, o, u) => V((r + o) * c - d * u, y, (r + o) * d + c * u); mb.flat(q(r0, y0, 0.012, -w), q(r0, y0, 0.012, w), q(r1, y1, 0.012, w), q(r1, y1, 0.012, -w), [0, 0, 0, 0], 0, V(c, 0, d)); for (const e of [-1, 1]) mb.flat(q(r0, y0, 0, e * w), q(r0, y0, 0.012, e * w), q(r1, y1, 0.012, e * w), q(r1, y1, 0, e * w), [0.3, 0, 0, 0.3], 0, V(-d * e, 0, c * e)); } s.push(mb.build()); }
  return { body, solid: merge(s) };
}
/** Its skin: brass, and gold light behind three sizes of stars.  Needs the point in the lamp's own unit (vLan): giveLocal of celina-parts. */
export const greatSkin = (S, { colour = 0xffa648, k = 2.0, around = 24, rows = 9 } = {}) => dressed(S, 'gold', { roughness: 0.3 }, 'great-lantern', /* glsl */`
    float a = atan( vLan.z, vLan.x ) / 6.2831853; vec2 q = vec2( a * ${around.toFixed(1)}, vLan.y * ${rows.toFixed(1)} ), q2 = q * 3.0; float px = length( vec2( dFdx( vLan.y ), dFdy( vLan.y ) ) ) * ${rows.toFixed(1)}, id, d = zel( q, id );
    float big = smoothstep( 0.035 - px * 0.5, 0.045 + px * 0.5, d ), fine = pierced( q2, clamp( px * 3.0, 0.02, 0.2 ) ), hole = id == 1.0 ? big : id == 0.0 ? big * fine : big * fine * 0.8; hole = mix( hole, 0.45, smoothstep( 0.25, 0.7, px ) ) * smoothstep( 0.09, 0.12, vLan.y ) * smoothstep( 0.80, 0.77, vLan.y );
    float hot = exp( - pow( abs( vLan.y - 0.38 ) * 3.6, 2.0 ) ); totalEmissiveRadiance += uLanC * hole * ( 0.30 + hot ); diffuseColor.rgb *= 1.0 - hole * 0.9; metalnessFactor *= 1.0 - hole;`, { pars: 'varying vec3 vLan; uniform vec3 uLanC;', uniforms: { uLanC: { value: new THREE.Color(colour).multiplyScalar(k) } } });

/** Hoops of brass with little glass lamps hanging from them, the old light of great halls: [{ r, y, n, up }] (radius, height, lamps, height the chains go to), round x, z.  Pushes the flames to K.flames. */
export function hoops(K, list, { x = 0, z = 0, glass = 0x2f7fc4, size = 0.52 } = {}) {
  const { high, S, mat } = K, cups = [], threads = [], chains = [], g = [];
  for (const { r, y, n, up, upR = r * 0.4 } of list) {
    g.push(place(lathe([[r - 0.05, 0, 0, true], [r + 0.05, 0, 0, true], [r + 0.07, 0.06, 0, true], [r + 0.05, 0.14, 0, true], [r - 0.05, 0.14, 0, true], [r - 0.07, 0.06, 0, true], [r - 0.05, 0, 0, true]], high ? 96 : 48), [x, y, z]));
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, d = 0.42 + 0.10 * (i % 2); cups.push(M(X, y - d - 0.22, Z, a)); threads.push(M(X, y - d / 2 - 0.02, Z, 0, [1, d, 1])); K.flames.push({ at: [X, y - d + 0.06, Z], size, k: 1.0, color: 0xffb060 }); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, A = V(x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r), B = V(x + Math.cos(a) * upR, up, z + Math.sin(a) * upR), c = B.clone().sub(A); chains.push(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), c.clone().normalize()), V(1.6, c.length(), 1.6))); }
  }
  K.mesh(merge(g), mat.gold, { cast: false }); const thread = prep(new THREE.CylinderGeometry(0.005, 0.005, 1, 4, 1, true)); K.many(thread, mat.gold, [...threads, ...chains], { cast: false, noAir: true });
  const cup = lathe([[0.001, 0, 0, true], [0.03, 0.01, 0, false], [0.055, 0.07, 0, false], [0.05, 0.14, 0, false], [0.075, 0.24, 0, true], [0.062, 0.24, 0, true], [0.04, 0.14, 0.4, true]], high ? 12 : 7); const gl = new THREE.MeshStandardMaterial({ color: glass, roughness: 0.18, emissive: 0x3a2208, emissiveIntensity: 1.0 }); K.many(cup, gl, cups, { cast: false }); return cups.length;
}

/** Water that slides over a carved slope: fish scales of marble under a thin moving skin.  Stands on the plane it is given; u across, y down. */
export const chuteMaterial = (S, glow = [0.10, 0.42, 0.50]) => dressed(S, 'pearl', { glow: 0, vein: 0.2, roughness: 0.16 }, 'arts-chute', /* glsl */`
    vec2 q = vec2( vWPos.z, vWPos.y ) / vec2( 0.26, 0.15 ); float row = floor( q.y ); q.x += mod( row, 2.0 ) * 0.5; vec2 g = fract( q ) - vec2( 0.5, 1.0 ); float r = length( g * vec2( 1.0, 0.72 ) ), edge = smoothstep( 0.42, 0.52, r );
    float run = texture( uNoiseA, vec2( vWPos.z * 0.9, vWPos.y * 0.22 + uTime * 0.16 ) ).g, fine = texture( uNoiseA, vec2( vWPos.z * 2.6, vWPos.y * 0.7 + uTime * 0.42 ) ).r, w = smoothstep( 0.46, 0.72, run * 0.6 + fine * 0.4 );
    diffuseColor.rgb = mix( diffuseColor.rgb * vec3( 0.55, 0.78, 0.86 ), vec3( 0.03, 0.12, 0.30 ), edge * 0.8 ); roughnessFactor = 0.10; totalEmissiveRadiance += vec3( ${glow.map(v => v.toFixed(3)).join(', ')} ) * ( 0.10 + 0.75 * w ) * ( 0.5 + 0.5 * ( 1.0 - edge ) );
    normal = normalize( normal + ( viewMatrix * vec4( 0.0, ( fine - 0.5 ) * 0.5, ( run - 0.5 ) * 0.6 + g.x * 0.25, 0.0 ) ).xyz );`);
/** Still dark water in a raised basin, a slow ring running out from `at` ([x, z]). */
export const basinMaterial = (S, at, tag) => dressed(S, 'pearlfloor', { color: 0x04222c, vein: 0, glow: 0, lustre: 0, slab: null, roughness: 0.05 }, 'arts-basin-' + tag, /* glsl */`
    vec2 q = vWPos.xz - vec2( ${at[0].toFixed(2)}, ${at[1].toFixed(2)} ); float r = length( q ), w = exp( - r * 0.9 ) * cos( r * 24.0 - uTime * 3.2 ); vec2 g = q / max( r, 0.05 ) * w * 0.09 + ( texture( uNoiseA, vWPos.xz * 0.5 + uTime * 0.012 ).rg - 0.5 ) * 0.05; normal = normalize( ( viewMatrix * vec4( normalize( vec3( g.x, 1.0, g.y ) ), 0.0 ) ).xyz ); s.f0 = 0.05; totalEmissiveRadiance += vec3( 0.004, 0.030, 0.040 );`);
/** Petals adrift: [[x, y, z], ...] */
export function petals(K, list, color = 0xf0d8d6) { const r = mulberry32(9); K.many(prep(new THREE.SphereGeometry(1, 8, 5)), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), list.map(([x, y, z]) => M(x, y, z, r() * 6, [0.042, 0.007, 0.028])), { cast: false, soft: true, noAir: true }); }
export { V, TAU, prep, merge, place, box, cyl, lathe, dressed, TILE, MeshBuilder, mulberry32, M };
