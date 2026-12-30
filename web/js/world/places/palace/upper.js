// OVER THE ARCADES OF THE COURT: a gallery on either side at 7.2 m, open to the sky, reached by a stair tower in each south corner; on the east side it leads
// to the Roof Walk.  Between the rail and the back wall one walks in the open; behind five arches there is a roofed place to sit, with lamps and lit lattices.
// THE PREVIEW VIEW (e-celina-2) SEES NOTHING OF IT, and must not: from the eye at 1.25, 1.45, 13.6 the eaves hide everything north of z = 13.6 that lies
// below hidden(x); and whatever stands on the west side below y = -x - 1.5 throws no new shadow into the court.
import { THREE, createMason } from '../common.js';
import { archTo } from './palace.js';
import { archWall, prep, merge, place, box, lathe, trim, ROPE, MeshBuilder, V, dressed, TILE } from '../palace-parts.js';
import { M } from './tools.js';
import { greens, bush, curtain, latticeGlow, archPlate, netDome, spindle } from './approach-parts.js';

export const LEVEL = 7.2;
/** The height below which the eaves hide a thing at x from the preview view (only for |x| > 10.4 and z < 13.6). */
export const hidden = x => (x < 0 ? 1.45 + 0.585 * (1.25 - x) : 1.45 + 0.788 * (x - 1.25)) - 0.1;
/** The opening in the arcade's outer wall that leads to the stair: middle z, clear width, height. */
export const STAIR_DOOR = { z: 14.0, w: 2.5, h: 3.8 };
/** The two lanterns of each stair: x, y, z, the height they hang from. */
export const STAIR_LAMPS = [[16.1, 4.7, 14.35, 6.64], [16.9, 6.45, 4.7, 7.5]];

/** The stone of the stairs, the rails and the stair-heads: cut tile that climbs with the steps, a gilt band over it, then the lace of the court up to its frieze; a row of tile in every riser and a
 *  carpet of tile on the two landings.  Where the foot of a wall lies it reckons from where the wall stands: the numbers are those of upper(). */
export const towerMaterial = S => dressed(S, 'pearl', { glow: 0, vein: 0.2, lustre: 0.1, roughness: 0.5 }, 'palace-tower', /* glsl */`
    vec3 w = vWPos; float ax = abs( w.x ), foot = 7.2, sl = 0.0, top = w.z < -10.0 ? 10.5 : 9.4, dado = 0.90; bool entry = w.z > 12.62 && w.y < 7.15;
    if ( entry ) { foot = 0.0; top = 6.80; dado = 1.50; } else if ( w.z > 3.42 && w.z < 12.62 && !( ax < 14.15 && w.y > 7.0 ) ) { if ( w.z < 6.55 ) foot = 3.6; else { sl = ax > 16.81 ? 0.6 : -0.6; foot = ax > 16.81 ? 0.6 * ( 12.6 - w.z ) : 3.6 + 0.6 * ( w.z - 6.6 ); } }
    float side = step( abs( wN.z ), abs( wN.x ) ), h = w.y - foot; vec2 q = vec2( mix( w.x, w.z, side ), h ); if ( sl != 0.0 && side > 0.5 ) q = vec2( ( w.z - sl * w.y ) * 0.8575, h * 0.8575 );
    vec3 T = side > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 ), gd = vec3( 0.80, 0.50, 0.15 ); float lid = ax > 16.81 && ax < 16.92 && sl != 0.0 ? w.y - 4.49 - 0.6 * ( w.z - 6.6 ) : -1.0;
    if ( abs( wN.y ) > 0.6 ) { // the carpets: under the lantern of the way in, and half way up
      vec2 e = entry ? min( w.xz * vec2( sign( w.x ), 1.0 ) - vec2( 13.5, 12.95 ), vec2( 19.6, 15.9 ) - w.xz * vec2( sign( w.x ), 1.0 ) ) : min( w.xz * vec2( sign( w.x ), 1.0 ) - vec2( 14.2, 3.8 ), vec2( 19.6, 6.5 ) - w.xz * vec2( sign( w.x ), 1.0 ) ); float b = min( e.x, e.y );
      if ( wN.y > 0.6 && sl == 0.0 && abs( h ) < 0.02 && w.z > 3.42 && w.y < 7.0 && b > 0.20 ) { if ( b < 0.27 ) { diffuseColor.rgb = gd; metalnessFactor = 0.5; roughnessFactor = 0.34; } else { tile( w.xz / 0.90, 0.014, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 ); diffuseColor.rgb *= 0.75; } }
    } else if ( sl != 0.0 && side < 0.5 ) { // a riser: one row of stars, a gilt nosing
      float r = w.y / 0.1714286; if ( fract( r ) > 0.88 ) { diffuseColor.rgb = gd; metalnessFactor = 0.5; roughnessFactor = 0.34; } else tile( vec2( w.x, w.y ) / 0.1714286, 0.030, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 );
    } else if ( lid > 0.0 || ( h > dado && h < dado + ( ax < 17.4 && ( ( w.y > 7.2 && w.z > 12.0 && w.z < 12.9 ) || ( ax > 14.12 && w.z > 6.4 && w.z < 6.75 ) ) ? 0.40 : 0.11 ) ) || ( w.y > top - 0.50 && w.y < top - 0.42 ) || w.y > top - 0.06 || ( side > 0.5 && ax > 19.0 && abs( w.z - 12.62 ) < 0.05 && w.y < 1.61 ) ) { diffuseColor.rgb = gd; metalnessFactor = 0.6; roughnessFactor = 0.32; }
    else if ( h < 0.07 ) { diffuseColor.rgb = vec3( 0.02, 0.05, 0.28 ); roughnessFactor = 0.2; }
    else if ( h < dado ) { tile( ( q - vec2( 0.0, 0.07 ) ) / ( entry ? 0.34 : 0.30 ), 0.022, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 ); diffuseColor.rgb *= 0.80; }
    else if ( w.y > top - 0.42 ) tile( vec2( mix( w.x, w.z, side ), w.y - top + 0.42 ) / 0.36, 0.028, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 );
    else {
      vec2 p = vec2( mix( w.x, w.z, side ), w.y ); float cell = 0.62, px = max( length( fwidth( p ) ) / cell, 1e-4 ), e = max( 0.012, px * 0.7 ); vec2 g = p / cell; float k = gebs( g ), kx = gebs( g + vec2( e, 0.0 ) ), ky = gebs( g + vec2( 0.0, e ) ), keep = 1.0 - smoothstep( 0.05, 0.16, px );
      vec3 n = normalize( wN - ( T * ( kx - k ) + vec3( 0.0, ky - k, 0.0 ) ) / e * 0.085 * keep ); normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz );
      diffuseColor.rgb *= vec3( 0.93, 0.86, 0.75 ) * mix( 0.62, mix( 0.24, 1.0, smoothstep( 0.0, 0.9, k ) ), keep ); s.cav = max( s.cav, ( 1.0 - k ) * 0.55 * keep ); roughnessFactor = 0.6; s.f0 = 0.04; s.film = vec3( 1.0 );
    }`, { pars: TILE });

export function upper({ root, walk, occluders, high, mats: { plaster, tower, gold, marble, wood } }) {
  const group = new THREE.Group(); group.name = 'upper'; root.add(group); const m = createMason({ parent: group, walk, occluders, mat: tower }), Y = LEVEL, F = { mat: marble }, noSee = createMason({ parent: group, walk, occluders: [], mat: tower }), cop = [], line = [], wd = [], posts = [], lids = new MeshBuilder(), put = (l, ...a) => l.push(place(...a));
  for (const s of [-1, 1]) {
    const X = (a, b) => s > 0 ? [a, b] : [-b, -a], rect = (x0, z0, x1, z1) => { const [a, b] = X(x0, x1); return { rect: [a, z0, b, z1] }; }, W = (a, b, o) => noSee.wall([s * a[0], a[1]], [s * b[0], b[1]], { t: 0.15, ...o });
    // the gallery: 10.5 to 16.4, narrower beside the stair tower
    m.floor(rect(10.45, -15.7, 16.4, 3.5), Y, F); m.floor(rect(10.45, 3.5, 13.95, 12.6), Y, F); m.floor(rect(10.45, 12.6, 19.7, 15.8), Y, F);
    m.parapet([[s * 10.65, -15.7], [s * 10.65, 15.65], [s * 19.6, 15.65]], { y: Y, h: 1.0, t: 0.15 }); m.parapet([[s * 13.95, 12.5], [s * 13.95, 3.4], [s * 16.25, 3.4], [s * 16.25, -15.55]], { y: Y, h: 1.0, t: 0.15 });
    if (s < 0) m.parapet([[s * 16.25, -15.55], [s * 10.65, -15.55]], { y: Y, h: 1.0, t: 0.15 }); else m.parapet([[10.65, -15.55], [13.0, -15.55]], { y: Y, h: 1.0, t: 0.15 });
    // the tower: in from the arcade, up to a half landing, turn, and up to the gallery
    m.floor(rect(12.9, 12.6, 19.7, 16.0), 0); m.floor(rect(14.1, 3.7, 19.7, 6.6), Y / 2, { t: Y / 2 });
    m.stair([s * 18.3, 0, 12.6], [s * 18.3, Y / 2, 6.6], { width: 2.6, rails: true, base: 0 }); m.stair([s * 15.5, Y / 2, 6.6], [s * 15.5, Y, 12.6], { width: 2.6, rails: true, base: 0 });
    W([19.85, 3.55], [19.85, 16.15], { h: 9.4 }); W([13.95, 3.55], [19.85, 3.55], { h: 9.4 }); W([13.35, 16.15], [19.85, 16.15], { h: Y + 1 }); W([13.98, 3.55], [13.98, 12.45], { h: Y - 0.32, t: 0.12 });
    W([13.35, 12.55], [16.85, 12.55], { h: Y - 0.35 }); // before the end of the upper flight, which reaches to 12.63: its bare stone must not stand out of the lace
    // the side of the upper flight as one sees it from the lower one, and what closes the slits between rails and walls
    { const X0 = s * 16.82, N = V(s, 0, 0), foot = z => 0.6 * (12.6 - z), up = z => 3.6 + 0.6 * (z - 6.6); lids.flat(V(X0, 0, 6.6), V(X0, 0, 12.6), V(X0, up(12.6) + 0.9, 12.6), V(X0, up(6.6) + 0.9, 6.6), [0.35, 0.35, 0, 0.1], 0, N); for (const [x0, x1, f] of [[16.80, 17.04, foot], [19.58, 19.72, foot], [14.08, 14.22, up]]) lids.flat(V(s * x0, f(6.6) + 0.93, 6.6), V(s * x1, f(6.6) + 0.93, 6.6), V(s * x1, f(12.6) + 0.93, 12.6), V(s * x0, f(12.6) + 0.93, 12.6), [0.3, 0.3, 0.3, 0.3], 0, V(0, 1, 0)); }
    // a coping on every wall that ends under the sky, with a gilt line and small crenels
    for (const [x, z, w, d, y] of [[19.85, 9.85, 0.42, 13.0, 9.4], [16.9, 3.55, 6.3, 0.42, 9.4], [16.6, 16.15, 6.9, 0.42, Y + 1]]) { put(cop, box(w, 0.12, d), [s * x, y, z]); put(line, box(w + 0.04, 0.035, d + 0.04), [s * x, y + 0.03, z]); }
    { const c = new THREE.Shape((high ? [[-0.24, 0], [0.24, 0], [0.24, 0.17], [0.16, 0.17], [0.16, 0.32], [0.08, 0.32], [0.08, 0.47], [-0.08, 0.47], [-0.08, 0.32], [-0.16, 0.32], [-0.16, 0.17], [-0.24, 0.17]] : [[-0.25, 0], [0.25, 0], [0.09, 0.47], [-0.09, 0.47]]).map(p => new THREE.Vector2(...p))), g = prep(new THREE.ExtrudeGeometry(c, { depth: 0.2, bevelEnabled: false }).translate(0, 0, -0.1)), n = high ? 20 : 13, k = high ? 9 : 6; for (let i = 0; i < n; i++) put(cop, g, [s * 19.85, 9.51, 3.7 + (i + 0.5) * 12.4 / n], Math.PI / 2); for (let i = 0; i < k; i++) put(cop, g, [s * (14.1 + (i + 0.5) * 5.5 / k), 9.51, 3.55]); }
    // the way in has a ceiling of cedar beams under the gallery
    put(posts, box(0.16, 0.95, 0.12), [s * 14.15, Y, 12.62]); put(wd, box(6.6, 0.10, 3.4), [s * 16.4, 6.79, 14.35]); for (let i = 0; i < 9; i++) put(wd, box(0.14, 0.17, 3.4), [s * (13.6 + i * 0.75), 6.63, 14.35]);
    walk.wall([s * 14.0, 3.6], [s * 14.0, 6.7], { t: 0.12, y0: 0, y1: Y });
  }
  m.add(merge([lids.build(), ...posts])); m.add(merge(cop), { mat: plaster }); m.add(merge(line), { mat: gold, cast: false }); m.add(merge(wd), { mat: wood, cast: false });
  return group;
}

/** The little house round the door to the Roof Walk (its door is the court's portal, its sill at x, 7.2, z): walls of lace, a gilt cornice, a small dome of night with a net of gold.
 *  It keeps under the line of sight of the preview view (hidden). */
export function stairHead({ mesh, high, x, z, w = 3.4, h = 3.3, mats: { plaster, tower, gold, night } }) {
  const T = LEVEL + h, d = 1.5, b = (x0, x1, z0, z1, y0, y1) => place(box(x1 - x0, y1 - y0, z1 - z0), [(x0 + x1) / 2, y0, (z0 + z1) / 2]);
  mesh(merge([b(x - w / 2 - 0.02, x - w / 2 + 0.16, z - d, z - 0.02, LEVEL, T), b(x + w / 2 - 0.16, x + w / 2 + 0.02, z - d, z - 0.02, LEVEL, T), b(x - w / 2 - 0.02, x + w / 2 + 0.02, z - d - 0.12, z - d, LEVEL, T)]), tower);
  mesh(b(x - w / 2 - 0.02, x + w / 2 + 0.22, z - d - 0.3, z + 0.10, T, T + 0.10), plaster); mesh(merge([b(x - w / 2 - 0.04, x + w / 2 + 0.24, z - d - 0.32, z + 0.12, T + 0.035, T + 0.065), b(x - w / 2, x + w / 2, z, z + 0.05, T - 0.16, T - 0.08)]), gold, { cast: false });
  const n = netDome(1.12, 1.42, { m: high ? 12 : 10, rib: 0.055, depth: 0.05, seg: high ? 40 : 20, flat: !high }), o = M(x + 0.4, T + 0.10, z - d / 2 - 0.1); mesh(n.skin, night, { m: o }); mesh(n.ribs, gold, { m: o, cast: false }); mesh(spindle(0.16, high ? 12 : 8), gold, { m: o.clone().multiply(M(0, n.tip, 0)), cast: false });
}


/** What stands on the bare stone: five arches on slender columns, a lean-to roof behind them, lit lattices in the back wall, planters whose green hangs over the rail.  hands: { mesh, many } of the court.
 *  -> { lamps: matrices for the court's lanterns, flames for its sparks, seats: [[x, z, ry]] for its divans }.  About twelve draw calls: everything of one stone is one piece. */
export function gallery({ engine, S, root, mesh, many, walk, high, mats: { plaster, marble, gold, roofTile } }) {
  const Y = LEVEL, B = 5, Z0 = 3.3, L = 15.85, w = L / B, XC = 14.05, XB = 16.42, HC = 1.88, HT = 2.78, line = flatArch(w - 0.34, HT - HC - 0.12, high ? 18 : 10), plA = [], mar = [], gil = [], til = [], heads = [], falls = [], panes = [], lamps = [], flames = [], seats = [], sg = high ? 16 : 8;
  const col = lathe([[0.17, 0, 0, true], [0.17, 0.10, 0, true], [0.11, 0.20, 0, false], [0.085, 0.26, 0, true], [0.078, HC - 0.30, 0, true], [0.11, HC - 0.26, 0, false], [0.085, HC - 0.20, 0, false], [0.16, HC - 0.04, 0, true], [0.18, HC, 0, true], [0.001, HC, 0, true]], sg), sh = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, HT - HC], [-w / 2, HT - HC]].map(p => new THREE.Vector2(...p))); sh.holes.push(new THREE.Path(line.map(([x, y]) => new THREE.Vector2(x, Math.max(0.002, y))))); const face = prep(new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: false }).translate(0, 0, -0.11)), rope = trim(line, ROPE.map(([a, b]) => [a * 0.6, b * 0.6]));
  const at = (g, m) => g.clone().applyMatrix4(m), pane = archTo(1.3, 1.9, { n: high ? 20 : 10 }), paneRope = trim(pane, ROPE.map(([a, b]) => [a * 0.7, b * 0.7])), planter = box(1.5, 0.52, 0.40), B1 = bush(7, { R: 0.42, n: high ? 34 : 14, size: high ? 0.30 : 0.46 }), C1 = curtain(9, { w: 1.4, len: 1.0, n: high ? 10 : 5, thick: high ? 0.14 : 0.26 });
  for (const s of [-1, 1]) { const ry = -s * Math.PI / 2; // z of a piece looks to the middle of the court
    for (let i = 0; i <= B; i++) { const z = Z0 - 0.05 - i * w; mar.push(at(col, M(s * XC, Y, z))); walk.post({ x: s * XC, z, r: 0.20, y0: Y - 0.4, y1: Y + 3 }); }
    for (let i = 0; i < B; i++) { const z = Z0 - 0.05 - (i + 0.5) * w, m = M(s * XC, Y + HC, z, ry); plA.push(at(face, m)); gil.push(at(rope, m.clone().multiply(M(0, 0, 0.11)))); const p = M(s * (XB - 0.14), Y + 0.62, z, ry); panes.push(p); gil.push(at(paneRope, p)); if (i % 2 === 0) { const l = [s * 15.0, Y + 1.92, z]; lamps.push(M(l[0], l[1] - 0.24, l[2], 0.3 * i, 0.62)); flames.push({ at: l, size: 0.62, k: 0.42, color: 0xffa24a }); gil.push(place(box(0.02, 0.8, 0.02), [l[0], l[1] + 0.12, l[2]])); } }
    // the back wall and the two ends, the roof: from 9.95 over the arches to 11.1 at the wall, under the line of sight and out of the moon's way
    const zm = Z0 - 0.05 - L / 2; plA.push(place(box(0.24, 3.75, L + 0.3), [s * (XB), Y, zm]), place(box(XB - XC, HT, 0.16), [s * (XB + XC) / 2, Y, Z0 + 0.06]), place(box(XB - XC, HT, 0.16), [s * (XB + XC) / 2, Y, Z0 - 0.16 - L]), place(box(0.34, 0.14, L + 0.4), [s * XC, Y + HT - 0.02, zm]));
    for (const z of [Z0 + 0.06, Z0 - 0.16 - L]) walk.wall([s * XC, z], [s * XB, z], { t: 0.10, y0: Y - 0.4, y1: Y + 3 });
    { const mb = new MeshBuilder(), a = [XC - 0.25, Y + HT + 0.03], b = [XB + 0.18, Y + HT + 1.10], z0 = zm - L / 2 - 0.2, z1 = zm + L / 2 + 0.2, n = V(-s * 0.4, 1, 0), P = ([x, y], z, d = 0) => V(s * x, y + d, z); mb.flat(P(a, z0), P(b, z0), P(b, z1), P(a, z1), [0, 0, 0, 0], 0, n); mb.flat(P(a, z0, -0.12), P(b, z0, -0.12), P(b, z1, -0.12), P(a, z1, -0.12), [0.4, 0.4, 0.4, 0.4], 0, n.clone().negate()); mb.flat(P(a, z0, -0.12), P(a, z1, -0.12), P(a, z1), P(a, z0), [0, 0, 0, 0], 0, V(-s, 0, 0)); til.push(mb.build()); { const gb = new MeshBuilder(), Q = (x, y, z) => V(s * x, y, z), y0 = Y + HT - 0.08; for (const [z, nz] of [[z0 + 0.12, -1], [z0 + 0.13, 1], [z1 - 0.12, 1], [z1 - 0.13, -1]]) gb.flat(Q(a[0], y0, z), Q(b[0], y0, z), Q(b[0], b[1] - 0.10, z), Q(a[0], a[1] - 0.10, z), [0.2, 0.2, 0.2, 0.2], 0, V(0, 0, nz)); plA.push(gb.build()); } /* its two gables */ const rb = prep(new THREE.CylinderGeometry(0.085, 0.085, Math.hypot(b[0] - a[0], b[1] - a[1]), high ? 6 : 4, 1, true).rotateZ(-s * (Math.PI / 2 - Math.atan2(b[1] - a[1], b[0] - a[0])))); for (let z = z0 + 0.15; z < z1; z += high ? 0.34 : 0.62) til.push(place(rb, [s * (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z])); }
    // planters along the rail, their green over its edge; low ones between the columns
    for (const z of [-13.2, -9.2, -5.2, -1.2, 5.6, 9.4]) { if (s > 0 && z === -13.2) continue; mar.push(at(planter, M(s * 11.0, Y, z, ry))); gil.push(at(box(1.54, 0.05, 0.44), M(s * 11.0, Y + 0.46, z, ry))); for (const u of [-0.42, 0.42]) heads.push(M(s * 11.0, Y + 0.42, z + u, z * 3 + u, 0.9)); falls.push(M(s * 10.54, Y + 1.0, z, ry)); walk.box({ x: s * 11.0, z, w: 0.46, d: 1.5, y0: Y - 0.3, y1: Y + 1.4 }); }
    seats.push([s * 15.82, Z0 - 0.05 - 1.5 * w, ry], [s * 15.82, Z0 - 0.05 - 3.5 * w, ry]); }
  // a lamp over the head of each stair
  for (const s of [-1, 1]) { const l = [s * 13.4, Y + 2.0, 14.2]; lamps.push(M(l[0], l[1] - 0.24, l[2], 0.4, 0.62)); flames.push({ at: l, size: 0.62, k: 0.42, color: 0xffa24a }); mar.push(place(box(0.16, 2.6, 0.16), [s * 13.4, Y, 15.45])); gil.push(place(box(0.05, 0.05, 1.4), [s * 13.4, Y + 2.5, 14.8]), place(box(0.02, 0.4, 0.02), [l[0], l[1] + 0.12, l[2]])); const w = [s * 13.45, Y + 2.0, 8.0]; lamps.push(M(w[0], w[1] - 0.24, w[2], 0.9, 0.62)); flames.push({ at: w, size: 0.62, k: 0.42, color: 0xffa24a }); gil.push(place(box(0.6, 0.05, 0.05), [s * 13.7, Y + 2.5, 8.0]), place(box(0.02, 0.4, 0.02), [w[0], w[1] + 0.12, w[2]])); }
  // a lantern in the way in, under the beams, and one over the half landing on an arm from the wall
  for (const s of [-1, 1]) for (const [x, y, z, top] of STAIR_LAMPS) { const k = 0.72; lamps.push(M(s * x, y - 0.42 * k, z, 0.5, k)); flames.push({ at: [s * x, y, z], size: 0.8, k: 0.42, color: 0xffa24a }); gil.push(place(box(0.02, top - y - 0.36, 0.02), [s * x, y + 0.36, z])); if (z < 6) gil.push(place(box(0.05, 0.05, z - 3.66), [s * x, top, (z + 3.66) / 2]), place(box(0.05, 0.42, 0.05), [s * x, top - 0.42, 3.72])); }
  mesh(merge(plA), plaster); mesh(merge(mar), marble); mesh(merge(gil), gold, { cast: false }); mesh(merge(til), roofTile); { const lm = greens(engine, S); for (const [g, l] of [[B1, heads], [C1, falls]]) { const o = new THREE.InstancedMesh(g, lm, l.length); l.forEach((m, i) => o.setMatrixAt(i, m)); o.computeBoundingSphere(); o.castShadow = false; o.receiveShadow = true; o.userData.soft = true; root.add(o); } } many(archPlate(pane), latticeGlow(S, { h: 1.9, k: 1.1 }), panes, { cast: false, soft: true });
  return { lamps, flames, seats };
}
/** A low arch of four centres, from the right foot over the crown to the left: there is no room for a high one under the line of sight. */
const flatArch = (w, h, n) => Array.from({ length: n * 2 + 1 }, (_, i) => { const t = i / n - 1, a = Math.abs(t); return [-t * w / 2, h * (0.78 * Math.pow(Math.max(0, 1 - Math.pow(a, 3.2)), 0.55) + 0.22 * (1 - a))]; });
/** Its light, for the court's lamps: asked only over 7.15 m. */
export const GALLERY_LIGHT = /* glsl */`else if ( abs( P.x ) > 13.25 && P.z > 3.45 && P.z < 16.2 && ( P.y < 7.1 || ( P.z < 12.62 && abs( P.x ) > 14.3 ) ) ) { // the stairs: their own two lanterns, and what falls in from the gallery's
        float sx = P.x > 0.0 ? 1.0 : -1.0; if ( P.y < 7.1 ) { if ( P.z > 12.4 ) { starNear( vec3( sx * 16.1, 4.7, 14.35 ), vec3( 19.0, 9.9, 3.8 ), 9.5, 0.4 ) } else if ( abs( P.x ) > 16.5 ) lamp( vec3( sx * 17.4, 4.7, 14.35 ), vec3( 9.0, 4.7, 1.8 ), 10.0 ); }
        if ( P.z < 12.7 ) { starNear( vec3( sx * 16.9, 6.45, 4.7 ), vec3( 13.0, 6.8, 2.6 ), 10.5, 0.9 ) if ( P.y > 4.6 ) { lamp( vec3( sx * 13.0, 9.2, 8.0 ), vec3( 5.0, 2.6, 1.0 ), 8.0 ); lamp( vec3( sx * 13.4, 9.2, 14.2 ), vec3( 5.0, 2.6, 1.0 ), 8.0 ); } } }
      else if ( P.y > 7.15 && abs( P.x ) > 10.4 && P.z > -16.3 && P.z < 16.1 ) { float sx = P.x > 0.0 ? 1.0 : -1.0; if ( P.z > 5.0 ) { lamp( vec3( sx * 13.4, 9.2, 14.2 ), vec3( 9.0, 4.7, 1.9 ), 9.0 ); } if ( P.z > 0.0 ) lamp( vec3( sx * 13.0, 9.2, 8.0 ), vec3( 7.0, 3.6, 1.4 ), 9.0 ); if ( P.z < 9.0 ) { float k = clamp( floor( ( 1.665 - P.z ) / 6.34 + 0.5 ), 0.0, 2.0 ), o = ( 1.665 - P.z ) / 6.34 - k > 0.0 ? 1.0 : -1.0; starNear( vec3( sx * 15.0, 9.12, 1.665 - 6.34 * k ), vec3( 8.5, 4.4, 1.75 ), 9.0, k ); if ( k + o > -0.5 && k + o < 2.5 ) lamp( vec3( sx * 15.0, 9.12, 1.665 - 6.34 * ( k + o ) ), vec3( 8.0, 4.1, 1.6 ), 9.0 ); } }`;
