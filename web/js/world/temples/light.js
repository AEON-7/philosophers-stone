// THE LIGHT OF A HOUSE.  The measure is the main temple at night (core/hero.js, world/sanctum.js): one source leads, and it is a real one, whose beam in the air lies where its light falls on the stone;
// and over the threshold the balance changes: the open sky's fill goes far down, the haze goes, and the hall shines back only what it holds itself.  Pools of light, and real darkness between them.
//   lead(T, { from, to, r, … })       the lamp that leads: a round light from one point to another, with true shadows (drawn once), r metres wide where it lands
//   threshold(T, P)                   the change of balance: P.light = { r | room(x, z), top, in: { … }, out: { … } }
import { THREE } from '../../core/engine.js';
import { setFogSun } from '../../core/glsl.js';
import { ownEnvironment } from '../places/common.js';

const lerp = (a, b, k) => a + (b - a) * k;
/** k: how bright (the sun of a land is 2 to 4, the main temple's shaft 21); soft: the share of the edge that fades; near: how far below its source something may begin to throw a shadow; map: a picture it throws (coloured glass). */
export function lead(T, { from, to, r, k = 14, color = T.light, soft = 0.45, near = 1, size = 1024, bias = 0.02, map = null }) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = a.distanceTo(b); T.led = true;                // (the grounds then do without their two wandering lamps: a light more would be a light more for every stone)
  if (!T.shadows) {                                                             // a slow machine has no shadows: there the same light is arithmetic in the stones of the house alone, and what lies above its opening stays out of it
    const u = a.clone().sub(b).normalize(), f = v => v.toArray().map(x => x.toFixed(4)).join(', '), c = new THREE.Color(color).multiplyScalar(k), n = (T.beams ||= []).length;
    T.beams.push(`{ vec3 bU = vec3( ${f(u)} ), bV = P - vec3( ${f(b)} ); float bT = dot( bV, bU ), bR = length( bV - bU * bT ) * ${d.toFixed(3)} / max( ${d.toFixed(3)} - bT, 0.01 ) / ${r.toFixed(3)}; if ( bT < ${(d - near).toFixed(3)} && bR < 1.0 ) beam( bU, vec3( ${[c.r, c.g, c.b].map(x => x.toFixed(4)).join(', ')} ) * ( 1.0 - smoothstep( ${(1 - soft).toFixed(3)}, 1.0, bR ) ) ); }`); return n;
  }
  const s = new THREE.SpotLight(color, k, 0, Math.atan(r / d), soft, 0); s.position.copy(a); s.target.position.copy(b); s.name = 'leading-light'; if (map) s.map = map;
  s.castShadow = true; s.shadow.mapSize.setScalar(Math.min(size, T.engine.tier.shadows)); s.shadow.camera.near = near; s.shadow.camera.far = d + 4 + r; s.shadow.bias = -0.0002; s.shadow.normalBias = bias;
  T.scene.add(s, s.target); s.target.updateMatrixWorld(true); return s;
}

/** A light that leans in through a house shines on behind it, and there falls on a land that has the sun already: burnt grass, a burnt foot of the gate.  A curtain nobody sees takes it up where the house ends (r: how far that is).  Only such a light
 *  meets it: the rays of a land's own sun are straight, and in a shadow drawn without perspective the curtain folds itself away. */
export function takeUp(T, lamp, { r, y0 = -1, y1 = 14 }) {
  if (!lamp?.isSpotLight) return null; const from = lamp.position.clone().sub(lamp.target.position), away = Math.atan2(-from.x, -from.z), side = THREE.DoubleSide;
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, 48, 1, true, away - Math.PI / 2, Math.PI).translate(0, (y0 + y1) / 2, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side })), m = o.customDepthMaterial = new THREE.MeshDepthMaterial({ side });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n if ( projectionMatrix[2][3] == 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );'); }; m.customProgramCacheKey = () => 'curtain';
  o.castShadow = true; o.frustumCulled = false; o.raycast = () => {}; o.userData.noAO = true; o.name = 'curtain'; T.kept.add(o); lamp.shadow.camera.far = from.length() + r + 60; T.disposers.push(() => m.dispose()); return o;
}

/** The lamps of a house are arithmetic in its stones; a living figure is none of its stones and would stand there in the dark.  So whoever lives here has one real light of its own, soft and round, from above and a little from the side it faces.  It goes
 *  with the figure (head: where the head is), unhurried, and never goes out; on a seat it is weaker, for there a wall may be close behind and would show it.  Made before the first picture and only where a figure will come: a light more later would make every stone's shader anew. */
export function companion(T, { k = 2.1, color = 0xffe4c6, abroad = 0, edge = 0 } = {}) {          // abroad: further from the house than this the sun lights him, and the lamp stays behind.  edge: the lamp stands behind him instead, as seen by whoever looks, and draws his outline (for dark cloth, which a light from the front does not wake); so strong
  const s = T.statue, l = new THREE.SpotLight(color, k, 0, Math.atan(1.25 / 3.5), 0.9, 0), to = new THREE.Vector3(s.x, s.y + 1.1, s.z), from = new THREE.Vector3(), want = new THREE.Vector3(); let yaw = s.yaw; l.name = 'companion'; if (edge) k = edge;
  // (by night there is no sun that shows his face, and a lamp behind him would paint the ground before him: then it stands in front of him as it does in every other house)
  const by = edge, day = l.color.clone(), dusk = new THREE.Color(0xffe4c6); let nightly = false;
  const lay = () => { l.target.position.copy(to); if (edge) l.position.copy(to).add(from.set(Math.sin(yaw) * 2.6, 0.75, Math.cos(yaw) * 2.6)); else l.position.copy(to).add(from.set(Math.sin(yaw + 0.55) * 2.2, 2.7, Math.cos(yaw + 0.55) * 2.2)); l.updateMatrixWorld(true); l.target.updateMatrixWorld(true); }; if (edge) yaw += Math.PI - 0.6; lay(); T.scene.add(l, l.target);
  return { light: l, follow(st, dt, head, cam) {
    if (by && nightly !== (T.dark?.k > 0.5)) { nightly = !nightly; edge = nightly ? 0 : by; k = nightly ? 3.0 : by; l.color.copy(nightly ? dusk : day); l.intensity = 0; to.set(0, 1e4, 0); }
    const e = 1 - Math.exp(-dt * 5), sits = st.pose === 'sit', goal = edge ? (cam ? Math.atan2(st.x - cam.position.x, st.z - cam.position.z) - 0.62 : yaw) : st.yaw, turn = Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw)); if (head) want.set(head.x, head.y - 0.55, head.z); else want.set(st.x, st.y + 1.1, st.z);
    l.intensity += ((sits ? 0.45 : 1) * k * (!edge && !nightly && abroad && Math.hypot(st.x, st.z) > abroad ? 0.12 : 1) - l.intensity) * (1 - Math.exp(-dt * 1.2)); if (to.distanceTo(want) > 4) { to.copy(want); yaw = goal; } else { to.lerp(want, e); yaw += turn * (1 - Math.exp(-dt * 2.2)); } lay(); } };
}

/** Light without a highlight: what a floor or a wall gives back has none, and without it a lamp costs a tenth.  Only metal, which has nothing but its highlight, gets the whole lamp.  To be put before everything that uses soft() or softLamp(). */
export const SOFT = `
  #define outward( away ) ( dot( geometryNormal, ( viewMatrix * vec4( away, 0.0 ) ).xyz ) > 0.5 * length( away ) )      // (a stone that looks out of the house: the lamps behind it do not reach it)
  #define soft( toward, col ) { if ( metalnessFactor > 0.5 ) beam( toward, col ) else reflectedLight.directDiffuse += max( dot( geometryNormal, normalize( ( viewMatrix * vec4( toward, 0.0 ) ).xyz ) ), 0.0 ) * ( col ) * BRDF_Lambert( material.diffuseColor ); }
  #define softLamp( at, col, reach ) { vec3 sV = ( at ) - P; float sD = dot( sV, sV ), sK = sD / ( ( reach ) * ( reach ) ), sF = clamp( 1.0 - sK * sK, 0.0, 1.0 ); if ( sF > 0.0 ) soft( sV, ( col ) * sF * sF / max( sD, 0.05 ) ) }
`;

/** How much the glow behind a head swells with speech.  Where nobody stands it is the only sign that somebody speaks, and follows every syllable.  Somebody who lives there has a mouth and hands: then it comes up once,
 *  slowly, stays while the talk lasts and sinks again; following the voice it would be a white veil that pumps over the whole picture. */
export function speechGlow(avatar, lives, dt) { avatar.calm = (avatar.calm || 0) + ((avatar.speaking ? 0.12 : 0) - (avatar.calm || 0)) * Math.min(1, dt * 0.8); return lives ? avatar.calm : avatar.pulse; }
/** And from near by a glow is no longer behind a head but all over the picture: it steps back.  d: metres from the eye to the figure. */
export const nearGlow = d => { const x = Math.min(1, Math.max(0, (d - 1.0) / 3.0)); return 0.25 + 0.75 * x * x * (3 - 2 * x); };

/** What the lit floor gives back: a wide warm light from below the middle, which falls off slowly and reaches the walls, so that every pillar, joint and vein has a lit and a dark side (the main temple's bounce, as arithmetic
 *  in the stones of the house alone).  -> a piece for P.lamps.glsl.  The floor itself looks away from it: no burnt spot in the mirror. */
export const answer = ({ at = [0, 0, 0], k = 10, color = 0xffc890, fall = 1.1, only = '' }) => { const c = new THREE.Color(color).multiplyScalar(k), f = l => l.map(x => x.toFixed(4)).join(', '); return `{ vec3 aD = vec3( ${f(at)} ) - P; float aL = max( length( aD ), 1.5 ); ${only ? `if ( ${only} ) ` : ''}soft( aD / aL, vec3( ${f([c.r, c.g, c.b])} ) / pow( aL, ${fall.toFixed(2)} ) ); }\n`; };

/** A soft light over the two things that stand left and right before the altar, a little to the side one comes from, so that their faces are seen: one lamp for both, because they mirror each other. */
export const overBoth = ({ x, y, z, k = 4.5, reach = 5.6, color = 0xffd2a0 }) => { const c = new THREE.Color(color).multiplyScalar(k), n = v => v.toFixed(3); return `softLamp( vec3( ( P.x < 0.0 ? -1.0 : 1.0 ) * ${n(x)}, ${n(y)}, ${n(z)} ), vec3( ${[c.r, c.g, c.b].map(n).join(', ')} ), ${n(reach)} );\n`; };
/** Many small lamps for the price of one: whatever is lit takes the nearest of the list.  A flame that burns before a wall lights that wall (T.flames), and a panel of dark lapis has its own pale light from above (T.panels: under a flame alone
 *  blue stone is black).  list: [x, y, z] each.  -> a piece for P.lamps.glsl */
export function nearest(list, { k, reach, color, soft = false }) {
  // (written out lamp by lamp: an array that is built and walked through for every pixel costs a small graphics chip more than all the rest)
  if (!list?.length || !k) return ''; const n = v => v.toFixed(3), c = new THREE.Color(...color).multiplyScalar(k), at = p => `vec3( ${p.map(n).join(', ')} )`, lo = Math.min(...list.map(p => p[1])) - reach, hi = Math.max(...list.map(p => p[1])) + reach;
  return `if ( P.y > ${n(lo)} && P.y < ${n(hi)} ) { vec3 nB = ${at(list[0])}, nV = nB - P; float nD = dot( nV, nV ), nQ; ${list.slice(1).map(p => `nV = ${at(p)} - P; nQ = dot( nV, nV ); nB = nQ < nD ? ${at(p)} : nB; nD = min( nD, nQ );`).join(' ')} if ( nD < ${n(reach * reach)} ) ${soft ? 'softLamp' : 'lamp'}( nB, vec3( ${[c.r, c.g, c.b].map(n).join(', ')} ), ${n(reach)} ); }\n`;
}

/** A slow machine draws no shadows, so the sun would shine through every wall and lie on the floor of the hall as a bright strip.  There the stones of the house do not count the sun where the house would have kept it out.
 *  P.light.shade: where that is, in GLSL (P: the point), or false for a house that stands open.  P.light.sunlit: a piece that sets sM (0..1) where it does come in, through arches or under eaves.  -> what to put before P.lamps.glsl */
export function shade(T, P) {
  const L = P.light || {}; if (T.shadows || L.shade === false) return ''; const n = v => v.toFixed(3);
  return `if ( ${L.shade || `length( P.xz ) < ${n((L.r ?? P.within?.[2] ?? 12) + 0.2)} && P.y > ${n(P.FL - 0.02)} && P.y < ${n(P.FL + (L.top ?? 40))}`} ) { reflectedLight.directDiffuse = vec3( 0.0 ); reflectedLight.directSpecular = vec3( 0.0 ); if ( P.y < ${n(P.FL + 0.05)} ) soft( vec3( 0.0, 1.0, 0.0 ), vec3( 0.42, 0.55, 1.0 ) * ( ${n(L.floor ?? 1.1)} * clamp( 1.0 - 3.0 * material.diffuseColor.g, 0.0, 1.0 ) ) )${L.sunlit ? (() => { const s = sunward(T), c = T.st.key.color.clone().multiplyScalar(T.st.key.intensity * (L.in?.key ?? 1)); return ` float sM = 0.0; ${L.sunlit} beam( vec3( ${[s.x, s.y, s.z].map(n).join(', ')} ), vec3( ${[c.r, c.g, c.b].map(n).join(', ')} ) * sM );`; })() : ''} }\n`;
}

/** Lit air in a round shaft, narrower or wider at the top: threads of light that keep their place from top to bottom, drifting dust, brighter under the opening; from inside it thins, so that one can stand in it and see.
 *  Worked out along the line of sight instead of walked through: read at two places on the way through the shaft, each for half of it.  A tenth of the reading of pour(), and no grain. */
const soften = (e, r) => { const x = Math.min(1, Math.max(0, (r - e) / (1 - e))); return 1 - x * x * (3 - 2 * x); }, three = e => 0.4444 + 0.5556 * soften(e, 0.7746), two = e => soften(e, 0.5774);      // (what a line through the middle gives, read at three places and at two: so that a beam is as bright as it was)
export function column(stage, { radius = 1.9, top = 1.5, height = 20, color = 0xffd6a0, strength = 0.34, edge = 0.4, comb = 0.75, rays = 7, head = 0.8, headLength = 4, foot = 0.3, fadeTop = 0.4, up = [0, 1, 0], cut = 0 } = {}) {
  const big = Math.max(radius, top), n = v => v.toFixed(4), m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: strength }, uNoiseA: stage.S.uniforms.uNoiseA, uTime: stage.S.uniforms.uTime },
    vertexShader: 'varying vec3 vO, vC; void main(){ vO = position; vC = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform vec3 uC; uniform float uK, uTime; uniform sampler2D uNoiseA; varying vec3 vO, vC;
      float wide( float y ){ return mix( ${n(radius)}, ${n(top)}, clamp( y / ${n(height)}, 0.0, 1.0 ) ); }
      float part( vec3 p ){ vec2 e = p.xz / wide( p.y ), t = texture2D( uNoiseA, e * ${n(0.075 * rays)} + vec2( 0.17, 0.43 ) + uTime * 0.0006 ).rg;       // how much light one place gives: the thread, times how near the middle, times the height
        return mix( 1.0, 0.25 + 2.1 * smoothstep( 0.38, 0.68, t.r * 0.6 + t.g * 0.4 ), ${n(comb)} ) * ( 1.0 - smoothstep( ${n(edge)}, 1.0, length( e ) ) )${head > 0 || foot > 0 ? ` * ( 1.0${head > 0 ? ` + ${n(head)} * exp( ( p.y - ${n(height)} ) / ${n(headLength)} )` : ''}${foot > 0 ? ` + ${n(foot)} * exp( - p.y * ${n(5 / height)} )` : ''} )` : ''} * ( 1.0 - smoothstep( ${n(height * (1 - fadeTop))}, ${n(height)}, p.y ) ); }
      void main(){
        vec3 ro = vC, rd = normalize( vO - vC ); float B = ${n(big)}, c = dot( ro.xz, ro.xz ) - B * B; bool inside = length( ro.xz ) < B + 0.42 && ro.y > -0.42 && ro.y < ${n(height + 0.42)}; if ( inside == gl_FrontFacing ) discard;
        float a = max( dot( rd.xz, rd.xz ), 1e-6 ), b = dot( ro.xz, rd.xz ), q = b * b - a * c; if ( q <= 0.0 ) discard; q = sqrt( q );
        float ya = - ro.y / rd.y, yb = ( ${n(height)} - ro.y ) / rd.y, t0 = max( max( ( - b - q ) / a, min( ya, yb ) ), 0.0 ), t1 = min( ( - b + q ) / a, max( ya, yb ) );
        float yo = dot( ro, vec3( ${up.map(n).join(', ')} ) ) + ${n(cut)}, yd = dot( rd, vec3( ${up.map(n).join(', ')} ) ), tf = - yo / ( abs( yd ) < 1e-5 ? 1e-5 : yd ); if ( yd < 0.0 ) t1 = min( t1, tf ); else if ( yo < 0.0 ) t0 = max( t0, tf ); if ( t1 <= t0 ) discard;      // (a leaning one ends at the floor)
        float l = t1 - t0; vec3 p2 = ro + rd * ( t0 + l * 0.5 );       // two places, each for half of the way (Gauss)
        float dust = 0.78 + 0.44 * texture2D( uNoiseA, vec2( p2.x + p2.z * 0.6, p2.y * 0.55 - uTime * 0.05 ) * ${n(0.9 / big)} ).r;
        float acc = l * ${n(0.5 * three(edge) / two(edge))} * ( part( ro + rd * ( t0 + l * 0.2113 ) ) + part( ro + rd * ( t0 + l * 0.7887 ) ) ) * dust;
        float eH = clamp( ro.y / ${n(height)}, 0.0, 1.0 ), eIn = ( 1.0 - smoothstep( 0.5, 2.4, length( ro.xz ) - mix( ${n(radius)}, ${n(top)}, eH ) ) ) * smoothstep( -1.0, 0.0, ro.y ) * smoothstep( 0.0, 1.0, ${n(height)} - ro.y ); acc *= mix( 1.0, 0.07 + 0.33 * smoothstep( 0.45, 0.97, rd.y ), eIn );
        float g = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5; gl_FragColor = vec4( max( uC * acc * uK / ${n(1.5 * big)} + g * 0.0015, 0.0 ), 1.0 );
        #include <tonemapping_fragment>
      }`, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const o = new THREE.Mesh(new THREE.CylinderGeometry(big, big, height, 48, 1, true).translate(0, height / 2, 0), m); o.name = 'shaft'; o.renderOrder = 10; o.frustumCulled = false; o.userData.noAO = true; return o;
}

/** The same, leaning: from an opening to the place where its light falls.  r1: how wide at `from`, r0: at `to`; floor: where it ends. */
export function ray(T, { from, to, r0 = 1.6, r1 = 1.2, floor = to[1], strength = 0.2, color = T.light, ...o }) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = a.clone().sub(b), h = d.length(); d.normalize(); const more = Math.min(r0 * Math.sqrt(Math.max(0, 1 - d.y * d.y)) / Math.max(0.12, d.y), 9), root = b.clone().addScaledVector(d, -more), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn.clone().invert());
  const m = column(T.st, { radius: r0, top: r1, height: h + more, strength, color, head: 0.2, headLength: 3, foot: 0.0, fadeTop: 0.35, ...o, up: up.toArray(), cut: root.y - floor }); m.position.copy(root); m.quaternion.copy(turn); m.name = 'ray'; T.kept.add(m); return m;
}

/** Which way the land's light comes from: rays that show it must lean as it does, or the air tells another story than the floor. */
export const sunward = (T) => T.st.key.position.clone().sub(T.st.key.target.position).normalize();
/** The sun through a ring of openings, for machines without shadows (P.light.sunlit): lit where the line towards the sun leaves the hall through an opening, or above the wall. */
export function throughRing(T, { R, n, w, top, over = 1e3, turn = Math.PI / 2 }) {
  const s = sunward(T), f = v => v.toFixed(4), st = Math.PI * 2 / n; return `{ vec2 rS = vec2( ${f(s.x)}, ${f(s.z)} ); float rA = dot( rS, rS ), rB = dot( P.xz, rS ), rC = dot( P.xz, P.xz ) - ${f(R * R)}, rT = ( - rB + sqrt( max( rB * rB - rA * rC, 0.0 ) ) ) / rA; vec2 rQ = P.xz + rS * rT; float rY = P.y + ${f(s.y)} * rT, rW = atan( rQ.y, rQ.x ) - ${f(turn)}, rD = abs( rW - floor( rW / ${f(st)} + 0.5 ) * ${f(st)} ) * ${f(R)};
    sM = max( ( 1.0 - smoothstep( ${f(w / 2 - 0.12)}, ${f(w / 2 + 0.05)}, rD ) ) * ( 1.0 - smoothstep( ${f(top - 0.7)}, ${f(top)}, rY + 0.35 * rD * rD ) ), smoothstep( ${f(over)}, ${f(over + 0.15)}, rY ) ); }`;
}
/** The sun into a court that is open above: lit where the line towards the sun leaves through the opening x0..x1, z0..z1 at height y. */
export function throughRoof(T, { x: [x0, x1], z: [z0, z1], y }) {
  const s = sunward(T), f = v => v.toFixed(4), e = 0.12, side = (v, a, b) => `smoothstep( ${f(a - e)}, ${f(a + e)}, ${v} ) * ( 1.0 - smoothstep( ${f(b - e)}, ${f(b + e)}, ${v} ) )`; return `{ vec2 oQ = P.xz + vec2( ${f(s.x / s.y)}, ${f(s.z / s.y)} ) * max( ${f(y)} - P.y, 0.0 ); sM = ${side('oQ.x', x0, x1)} * ${side('oQ.y', z0, z1)}; }`;
}
/** The sun under the eaves of a square hall: lit where the line towards the sun leaves between two posts, below the eave.  posts: how far apart they stand along x and along z. */
export function underEaves(T, { hx, hz, z0, eave, posts: [px, pz], r = 0.24 }) {
  const s = sunward(T), f = v => v.toFixed(4), sx = Math.sign(s.x) || 1, sz = Math.sign(s.z) || 1; return `{ float eX = ( ${f(sx * hx)} - P.x ) / ${f(s.x)}, eZ = ( ${f(z0 + sz * hz)} - P.z ) / ${f(s.z)}, eT = min( eX, eZ ); vec3 eQ = P + vec3( ${f(s.x)}, ${f(s.y)}, ${f(s.z)} ) * eT; float eU = eX < eZ ? ( eQ.z - ${f(z0 - hz)} ) / ${f(pz)} : ( eQ.x + ${f(hx)} ) / ${f(px)}, eD = abs( eU - floor( eU + 0.5 ) ) * ( eX < eZ ? ${f(pz)} : ${f(px)} );
    sM = smoothstep( ${f(r - 0.08)}, ${f(r + 0.08)}, eD ) * ( 1.0 - smoothstep( ${f(eave - 0.3)}, ${f(eave)}, eQ.y ) ); }`;
}

const INSIDE = { hemi: 0.07, rim: 0.10, key: 1, fog: 0.00045, haze: 0.00005, fogColor: 0x1a1418, env: 1.0 }, BLEND_S = 0.5, SLACK = 0.6;
/** The sun mirrored in polished stone is a point a hundred times as bright as the stone; the bloom makes a white cloud of it that swallows half a hall.  The glint stays, the cloud goes: stone may shine only so far, metal further. */
export const GLINT = `{ float top = max( reflectedLight.directSpecular.r, max( reflectedLight.directSpecular.g, reflectedLight.directSpecular.b ) ), most = mix( 2.0, 5.0, metalnessFactor ); if ( top > most ) reflectedLight.directSpecular *= most / top;
#ifdef USE_CLEARCOAT
 clearcoatSpecularDirect = min( clearcoatSpecularDirect, vec3( 2.0 ) );
#endif
}`;

/** Only numbers change (lights, fog, how strongly the surroundings shine back) and one picture of the surroundings for another of the same size: no shader is made anew.  Blended over half a second, with some slack at the door, so that
 *  nothing flickers for whoever stands on the line.  P.light.in and .out: { hemi, rim, key (a share of the land's own), fog, haze, fogColor, env }. */
export function threshold(T, P) {
  const { st, scene, engine } = T, L = P.light || {}, u = st.sky.uniforms, fogSun = (haze) => setFogSun(st.sun || st.sky.sunDir, u.uFogSun ? u.uFogSun.value : new THREE.Color(0), 0, haze);
  const own = { hemi: st.hemi.intensity, rim: st.rim.intensity, key: 1, fog: scene.fog.density, haze: st.haze ?? 0.0004, fogColor: scene.fog.color.clone(), env: scene.environmentIntensity }, set = (o) => ({ ...o, fogColor: new THREE.Color(o.fogColor) });
  const out = set({ ...own, ...(L.out || {}) }), inn = set({ ...INSIDE, ...(L.in || {}) }), key = st.key.intensity, room = L.room || ((x, z, e) => Math.hypot(x, z) < (L.r ?? P.within?.[2] ?? P.hall?.Ri ?? 12) + e), top = L.top ?? 40;
  // the hour may change (T.dark, night.js): P.light.night = { out, in: what is other than by day, key: how much of its light is left when the moon has it }.  In the darkest moment there is none, for then it changes its place
  const N = L.night, dayOut = { ...out, fogColor: out.fogColor.clone() }, dayIn = { ...inn, fogColor: inn.fogColor.clone() }, nightOut = N && set({ ...out, ...N.out }), nightIn = N && set({ ...inn, ...N.in }); let dark = 0, left = 1;
  const hour = d => { dark = d; left = d < 0.5 ? 1 - THREE.MathUtils.smoothstep(d, 0, 0.46) : (N.key ?? 0.3) * THREE.MathUtils.smoothstep(d, 0.54, 1); for (const [to, a, b] of [[out, dayOut, nightOut], [inn, dayIn, nightIn]]) for (const n of Object.keys(a)) { if (n === 'fogColor') to.fogColor.copy(a.fogColor).lerp(b.fogColor, d); else to[n] = lerp(a[n], b[n], d); } };
  let k = -1, want = false, env = null, half = null, seen = 1, sunny = 1, sky = scene.environment; const bySun = sky, flat = o => o.position.clone().sub(o.target?.position || new THREE.Vector3()).setY(0).normalize(), rimAt = flat(st.rim), sunAt = (st.sun || st.sky.sunDir).clone().setY(0).normalize();
  // whoever stands where the side light comes from sees all the stone lit full in the face: the eye closes a little there, so that pearl stays pearl and does not burn.  From the road nothing changes
  const eye = (p, at, by) => { const l = Math.hypot(p.x, p.z); return l < 1 ? 1 : 1 - by * THREE.MathUtils.smoothstep((p.x * at.x + p.z * at.z) / l, 0.25, 0.95); }, look = (p) => { const a = eye(p, rimAt, L.squint?.[0] ?? 0.55), b = eye(p, sunAt, L.squint?.[1] ?? 0.2), moved = Math.abs(a - seen) + Math.abs(b - sunny) > 0.003; if (moved) { seen = a; sunny = b; } return moved; };
  const apply = (v) => {
    const e = v * v * (3 - 2 * v); st.hemi.intensity = lerp(out.hemi, inn.hemi, e); st.rim.intensity = lerp(out.rim * seen, inn.rim, e); st.key.intensity = key * left * lerp(out.key * sunny, inn.key, e); scene.fog.density = lerp(out.fog, inn.fog, e); scene.fog.color.copy(out.fogColor).lerp(inn.fogColor, e); fogSun(lerp(out.haze, inn.haze, e));
    scene.environmentIntensity = lerp(out.env, inn.env, e); const i = e >= 0.5; if (i !== half) { half = i; scene.environment = i && env ? env : sky; }
  };
  const snap = (is) => { want = is; k = is ? 1 : 0; half = null; apply(k); }, at = (p) => p.y < P.FL + top && room(p.x, p.z, want ? SLACK : 0);
  return {
    get inside() { return want; },
    /** What the hall shines back is taken in its own light, not in the land's. */
    capture(cam) { snap(true); if (P.envAt) { ownEnvironment(engine, st, P.envAt, inn.env, T.still); env = scene.environment; } look(cam.position); snap(at(cam.position)); },
    /** Other surroundings outside (null: the land's own). */
    surroundings(e) { sky = e || bySun; half = null; apply(Math.max(k, 0)); },
    update(dt, cam) { if (N && T.dark && T.dark.k !== dark) { hour(T.dark.k); apply(Math.max(k, 0)); } want = at(cam.position); const g = want ? 1 : 0, moved = k < 1 && look(cam.position); if (k === g && !moved) return; k = g > k ? Math.min(1, k + dt / BLEND_S) : Math.max(0, k - dt / BLEND_S); apply(k); },
  };
}
