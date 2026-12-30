// THE WHOLE HOUSE, SEEN FROM ELSEWHERE: every dome, tower and wall of it in two draw calls, with lit lattices that the shader draws, for whoever looks
// out of one half at the rest; and the likeness of a hall behind a door.  Made once from one list (MASS, in the house's own metres), so that the house
// has the same outline from every window.  The Approach builds its own fine front before it; everybody else only looks.
import { THREE } from '../common.js';
import { V, prep, merge, place, box, lathe, STARS_GLSL } from '../palace-parts.js';
import { HALVES, fromHouse } from './plan.js';
import { doorView, VIEW_GLSL } from './doorviews.js';

// of: which half it is (leave out your own: omit).  b: [x0, z0, x1, z1, height, foot?]  d: dome [x, z, radius, foot, height]  t: tower [x, z, width, height]  p: pyramid roof [x, z, half width, foot, top]
export const MASS = [
  { of: 'court', b: [[-14, -17.4, 14, 17.4, 6.8], [-6.8, -31, 6.8, -16, 13.4], [-4.6, 16, 4.6, 24, 10], [13.6, 6, 20, 17, 11], [-20, 6, -13.6, 17, 11]], p: [[0, -24.6, 6.4, 16.9, 24], [0, 20, 4.9, 11.9, 16.6]], d: [[16.8, 11.5, 3.0, 11, 4.4], [-16.8, 11.5, 3.0, 11, 4.4]] },
  { of: 'approach', b: [[-9, 44, 9, 52, 14], [-15, 43, -9, 53, 9], [9, 43, 15, 53, 9]], d: [[-12, 48, 2.9, 9, 4.4], [12, 48, 2.9, 9, 4.4]], t: [[-19, 48, 5, 30], [19, 48, 5, 30]] },
  { of: 'heart', b: [[8, -64, 40, -32, 9]], d: [[24, -48, 14.5, 9, 17]], t: [[7.5, -33, 3.6, 25], [40.5, -33, 3.6, 25], [7.5, -64, 3.6, 25]] },
  { of: 'hall', b: [[9.6, -133, 38.4, -66, 19], [13, -131, 35, -68, 24]], d: [[24, -76, 6, 24, 8], [24, -90, 6, 24, 8], [24, -104, 6, 24, 8], [24, -118, 6, 24, 8]], t: [[9, -133, 6, 44], [39, -133, 6, 44]] },
  { of: 'moon', b: [[46, -108, 84, -70, 8]], d: [[65, -89, 20.5, 11, 19], [46, -108, 3.4, 8, 5.2], [84, -108, 3.4, 8, 5.2], [84, -70, 3.4, 8, 5.2]] },
  { of: 'banquet', b: [[90.6, -97.4, 123.4, -80.6, 10]], d: [[99, -89, 4.4, 10, 5.6], [107, -89, 4.4, 10, 5.6], [115, -89, 4.4, 10, 5.6]] },
  { of: 'atelier', b: [[-24.6, -84.6, 2.6, -63.4, 9.6]], p: [[-11, -74, 9, 9.6, 16]], t: [[-25.4, -85, 3.6, 24]] },
  { of: 'gowns', b: [[-24, -59.6, -4.4, -40, 7.6]], d: [[-14.2, -49.8, 7.6, 7.6, 9]] },
  { of: 'gallery', b: [[43.4, -57.6, 164.6, -38.4, 14]], d: [[62, -48, 7, 14, 9.6], [84, -48, 7, 14, 9.6], [106, -48, 9.4, 14, 14], [128, -48, 7, 14, 9.6], [150, -48, 7, 14, 9.6]], t: [[165, -58, 5.4, 38], [165, -38, 5.4, 38]] },
  { of: 'guests', b: [[68, -18, 100, 14, 7.6], [100, -17, 118, 13.4, 7.4], [69, 14, 99.4, 32, 7.4]], d: [[109, -9.5, 4.6, 7.4, 6], [109, 5.5, 4.6, 7.4, 6], [76.5, 23, 4.6, 7.4, 6], [91.5, 23, 4.6, 7.4, 6]], t: [[100, 14, 3.6, 22]] },
  { of: 'room', b: [[-30, -40.4, -7.4, -23, 7.4]], d: [[-22.7, -32.6, 6.4, 7.4, 7.6]] },
  { of: 'loggia', b: [[-34, -54.4, -23.4, -41, 6.4]], d: [[-31.8, -52, 2.8, 6.4, 4]] },
];

/** The dome of the house: a little drawn in at its foot, pointed like a bud, a gilt spindle on top. */
const domeGeo = (r, h) => lathe([[r * 0.94, 0, 0, true], [r * 1.02, h * 0.10, 0, false], [r * 1.04, h * 0.22, 0, false], [r * 0.97, h * 0.40, 0, false], [r * 0.78, h * 0.60, 0, false], [r * 0.48, h * 0.77, 0, false], [r * 0.18, h * 0.89, 0, false], [r * 0.045, h * 0.95, 0, false], [r * 0.03, h * 1.12, 0, false], [0.001, h * 1.22, 0, true]], 28);

/** The house without the halves in `omit`, standing where it stands seen from `half`.  o: { moon: direction [x, y, z] in the half, haze: metres at which a third of it is lost in the air, air: its colour, k: strength of the lit windows, sink: metres it
 *  lies lower (a half built above the others), near: for whoever stands right before it: lace on the walls, a gilt line at every storey, dark slabs on the roofs }.  -> a group of two meshes (`soft`: nobody walks there).  About 9 thousand triangles. */
export function silhouette(S, half, { omit = [half], moon = [-0.62, 0.62, 0.30], haze = 420, air = 0x1a2050, k = 1, sink = 0, near = false } = {}) {
  const f = HALVES[half], walls = [], domes = [], add = (l, g, x, y, z) => l.push(place(prep(g), [x, y, z]));
  for (const m of MASS) { if (omit.includes(m.of)) continue;
    for (const [x0, z0, x1, z1, h, y = -1] of m.b || []) { add(walls, box(x1 - x0, h - y, z1 - z0), (x0 + x1) / 2, y, (z0 + z1) / 2); add(walls, box(x1 - x0 + 0.9, 0.5, z1 - z0 + 0.9), (x0 + x1) / 2, h, (z0 + z1) / 2); }
    for (const [x, z, r, y, h] of m.d || []) { add(walls, new THREE.CylinderGeometry(r * 1.02, r * 1.02, r * 0.35, 28).translate(0, r * 0.175, 0), x, y, z); add(domes, domeGeo(r, h), x, y + r * 0.35, z); }
    for (const [x, z, w, y, t] of m.p || []) { const g = lathe([[w * Math.SQRT2, 0, 0, true], [0.4, t - y, 0, true], [0.05, t - y + 0.2, 0, true], [0.001, (t - y) * 1.3, 0, true]], 4); g.rotateY(Math.PI / 4); add(domes, g, x, y, z); }
    for (const [x, z, w, h] of m.t || []) { add(walls, box(w, h + 1, w), x, -1, z); add(walls, box(w * 1.22, w * 0.18, w * 1.22), x, h, z); add(walls, box(w * 0.55, w * 0.95, w * 0.55), x, h + w * 0.18, z); add(domes, domeGeo(w * 0.34, w * 0.62), x, h + w * 1.13, z); } }
  const pars = `uniform vec3 uMoon, uAir, uLit; uniform float uHaze, uTime; varying vec3 vP, vN, vW; float h2( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }${near ? STARS_GLSL : ''}`;
  const mk = body => new THREE.ShaderMaterial({ fog: false, uniforms: { uMoon: { value: V(...moon).normalize() }, uAir: { value: new THREE.Color(air) }, uLit: { value: new THREE.Color(0xffa450).multiplyScalar(1.5 * k) }, uHaze: { value: haze }, uTime: S.uniforms.uTime },
    vertexShader: 'varying vec3 vP, vN, vW; void main(){ vP = position; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: pars + `void main(){ vec3 n = normalize( vN ), c, e = vec3( 0.0 ); float d = distance( vW, cameraPosition ), m = max( dot( n, uMoon ), 0.0 ), px = max( length( fwidth( vP ) ), 1e-4 ); ${body} c = mix( c + e, uAir * 0.55, 1.0 - exp( - d / uHaze * 0.4 ) ); gl_FragColor = vec4( c, 1.0 );\n#include <tonemapping_fragment>\n}` });
  const lace = near ? `{ float sn = 1.0 - smoothstep( 0.03, 0.16, px ), y4 = fract( vP.y / 4.6 + 0.02 ) * 4.6; if ( abs( n.y ) < 0.5 ) { float s1 = abs( dFdx( vP.x ) ) + abs( dFdy( vP.x ) ) < abs( dFdx( vP.z ) ) + abs( dFdy( vP.z ) ) ? vP.z : vP.x, id1, d1 = zel( vec2( s1, vP.y ) / 1.15, id1 ), g1 = 1.0 - smoothstep( 0.030, 0.050 + px, d1 ); c = vec3( 0.20, 0.21, 0.37 ) * ( 0.10 + 0.62 * m ) * mix( 0.66, mix( 0.46, 1.10, g1 ), sn ); if ( y4 < 0.16 ) c = vec3( 0.42, 0.26, 0.08 ) * ( 0.22 + 0.8 * m ); } else { vec2 sl = abs( fract( vP.xz / 1.6 ) - 0.5 ); c = vec3( 0.030, 0.034, 0.075 ) * ( 0.35 + 1.1 * m ) * ( 1.0 - 0.5 * sn * smoothstep( 0.47, 0.49, max( sl.x, sl.y ) ) ); } }` : '';
  const wm = mk(`c = vec3( 0.34, 0.36, 0.52 ) * ( 0.10 + 0.55 * m ); c = mix( c, vec3( 0.03, 0.06, 0.22 ) * ( 0.4 + m ), smoothstep( 0.55, 0.70, n.y ) ); ${lace}
      if ( abs( n.y ) < 0.5 ) { float s = abs( dFdx( vP.x ) ) + abs( dFdy( vP.x ) ) < abs( dFdx( vP.z ) ) + abs( dFdy( vP.z ) ) ? vP.z : vP.x; /* along the wall in its own frame: n is turned with the half, vP is not */ vec2 q = vec2( s / 3.4, vP.y / 4.6 ), g = fract( q ) - vec2( 0.5, 0.42 ), id = floor( q ); g *= vec2( 3.4, 4.6 ); float r = 0.78, top = g.y > 0.35 ? length( vec2( g.x, ( g.y - 0.35 ) * 0.86 ) ) - r : max( abs( g.x ) - r * 0.90, - g.y - 1.15 ), on = step( 0.42, h2( id + floor( n.xz * 3.0 ) ) ), w = 1.0 - smoothstep( - px, px, top ), lat = mix( 0.55 + 0.45 * smoothstep( -0.3, 0.3, cos( g.x * 22.0 ) * cos( g.y * 22.0 ) ), 0.62, smoothstep( 0.05, 0.25, px ) );
        w = mix( w, 0.20, smoothstep( 0.6, 2.4, px ) ); e = uLit * w * on * lat * ( 0.55 + 0.6 * h2( id + 7.0 ) ) * ( 0.94 + 0.06 * sin( uTime * 1.7 + id.x * 5.0 + id.y * 3.0 ) ); ${near ? 'e *= mix( 0.8, 0.10 + 1.25 * pierced( vec2( s, vP.y ) / 0.62, 0.05 ), 1.0 - smoothstep( 0.03, 0.14, px ) );' : ''} e += uLit * 0.05 * exp( - max( vP.y, 0.0 ) * 0.22 ); }`);
  const dm = mk(`float fr = 1.0 - max( dot( n, normalize( cameraPosition - vW ) ), 0.0 ); c = vec3( 0.0040, 0.0095, 0.042 ) * ( 0.5 + 1.1 * m ) + vec3( 0.06, 0.08, 0.20 ) * fr * fr * 0.30 + vec3( 0.9, 0.95, 1.1 ) * pow( max( dot( reflect( - uMoon, n ), normalize( cameraPosition - vW ) ), 0.0 ), 40.0 ) * 0.30; // dark lapis, as the near domes are
      { vec2 g = vec2( atan( n.z, n.x ) * 3.8197, vP.y * 0.62 ); g.x += 0.5 * mod( floor( g.y ), 2.0 ); vec2 u = fract( g ) - 0.5; /* the net of gold between the stars: two families of slanting ribs, each star in the middle of a mesh */ vec2 r2 = vec2( atan( n.z, n.x ) * 3.8197 ) + vec2( -0.5, 0.5 ) * vP.y * 0.62, rl = abs( fract( r2 + vec2( -0.25, 0.25 ) ) - 0.5 ); float rib = min( rl.x, rl.y ), pr = px * 0.55; c = mix( c, vec3( 0.30, 0.18, 0.052 ) * ( 0.32 + 0.9 * m ) + vec3( 0.03, 0.018, 0.006 ), mix( 1.0 - smoothstep( 0.055, 0.075 + pr, rib ), 0.24, smoothstep( 0.30, 0.9, pr ) ) * step( n.y, 0.97 ) );
        float a = abs( u.x ) + abs( u.y ), st = min( a, max( abs( u.x ), abs( u.y ) ) * 1.35 ); e = uLit * 0.75 * mix( 1.0 - smoothstep( 0.16, 0.20 + px * 0.3, st ), 0.10, smoothstep( 0.5, 2.2, px ) ) * step( n.y, 0.92 ); }`);
  const group = new THREE.Group(); group.name = 'the house from afar'; group.userData.soft = true; const [ox, , oz] = fromHouse(half, [0, 0, 0]);
  for (const [l, m] of [[walls, wm], [domes, dm]]) { if (!l.length) continue; const o = new THREE.Mesh(merge(l), m); o.castShadow = o.receiveShadow = false; o.userData.soft = o.userData.noAir = true; group.add(o); }
  group.position.set(ox, -f.at[1] - sink, oz); group.rotation.y = -f.turn * Math.PI / 180; group.updateMatrixWorld(true); return group;
}

/** What one sees through a door that leads on: four arches one behind the other, a warm floor, light at the end, with true depth as one passes.  One quad, no light, no texture.
 *  w, h: the size of the quad; arch: [clear width, height] of the door before it; color: the light at the end; depth: metres between the arches;
 *  view: doorView(...) of doorviews.js, a picture of what really lies there; the arches are then only what stands there until it has been fetched. */
export function glimpse(S, { w = 3, h = 4.4, arch = [2.2, 3.8], color = 0xffa050, depth = 3.2, k = 1, view = null } = {}) {
  const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), m = new THREE.ShaderMaterial({ fog: false, uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k) }, uA: { value: new THREE.Vector3(arch[0] / 2, arch[1], depth) }, uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, ...(view || doorView('', '', [])).uniforms },
    vertexShader: 'varying vec3 vO, vE; void main(){ vO = position; vE = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform vec3 uC, uA; uniform sampler2D uNoiseA; uniform float uTime; varying vec3 vO, vE; ${VIEW_GLSL}
      float gate( vec2 p ){ float a = uA.x, y0 = uA.y - a * 1.35; vec2 q = vec2( p.x, max( p.y - y0, 0.0 ) * 0.78 ); return length( q ) - a * ( p.y < y0 ? 0.92 : 1.0 ); }
      void main(){ vec3 d = normalize( vO - vE ); d.z = min( d.z, -0.05 ); vec3 c = uC * 0.55; float seen = 1.0; vec3 sum = vec3( 0.0 );
        if ( uOn > 0.5 ) { sum = beyond( vO, d ); seen = 0.0; } else {
        for ( int i = 0; i < 4; i++ ) { float z = ( float( i ) + 0.35 ) * uA.z; vec3 p = vO + d * ( z / - d.z ); float f = exp( - float( i ) * 0.42 ), lit = 0.05 + 0.20 * ( 1.0 - f );
          if ( p.y < 0.0 ) { vec3 q = vO + d * ( vO.y / max( - d.y, 1e-3 ) ); float gl = exp( - abs( q.x ) * 1.1 ) * smoothstep( 0.0, uA.z * 3.5, - q.z + vO.z ); sum += seen * ( vec3( 0.030, 0.022, 0.030 ) + uC * 0.30 * gl ); seen = 0.0; break; }
          float g = gate( p.xy ), px = 0.003 + 0.0014 * ( z + length( vO - vE ) ), open = 1.0 - smoothstep( - px, px, g ), rim = exp( - abs( g - 0.05 ) * 26.0 ); vec2 u = p.xy * 1.7; float lace = 0.55 + 0.45 * smoothstep( -0.4, 0.4, cos( u.x * 6.2831 ) * cos( u.y * 6.2831 ) + 0.4 * cos( ( u.x + u.y ) * 6.2831 ) );
          vec3 wall = uC * lit * lace * ( 0.5 + 0.7 * exp( - abs( p.y - uA.y * 0.45 ) * 0.5 ) ) + uC * rim * 0.45 * ( 0.4 + 0.6 * ( 1.0 - f ) ); sum += seen * ( 1.0 - open ) * wall; seen *= open; } }
        vec3 e = vO + d * ( uA.z * 4.6 / - d.z ); c *= 0.35 + 0.95 * exp( - length( ( e.xy - vec2( 0.0, uA.y * 0.42 ) ) * vec2( 0.45, 0.28 ) ) * 1.3 ); gl_FragColor = vec4( sum + seen * c, 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = false; o.userData.noAir = true; return o;
}
