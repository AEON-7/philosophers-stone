// WHAT IS MADE, as one sees it in the Workshop: the ten looks, the piece in hand at its true size on the modelling bench, the same piece enlarged
// over the great stand, and on the print bench its layers.  Shapes come from the shelves, from a draft or from the patterns; nothing here makes
// one up.  The panel (web/js/ui/workshop.js) turns the knobs; without it everything here still stands and turns.
import { THREE } from '../common.js';
import { readGLB, weld, shaded, box, boxOf, overhangs } from './make/mesh.js';
import { cut, areaOf } from './make/slice.js';
import { lookOf } from './make/looks.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GOLD = 0xf0b850, VIOLET = 0x9a6cff, MARBLE = 0xcfd2e6;
/** A look: colour, roughness, how much of a metal, and what is drawn in it (1 wood, 2 brushed, 3 plastic, 4 the hatching of a cut). */
export const LOOK = {
  brass: [0xe0a444, 0.26, 0.86, 2], steel: [0xb4bfcf, 0.17, 1.0, 2], copper: [0xd07a4e, 0.30, 0.75, 2], aluminium: [0xd4d8de, 0.42, 0.62, 2], iron: [0x5c5c64, 0.50, 0.60, 2],
  'plastic-white': [0xe8e6e0, 0.46, 0, 3], 'plastic-black': [0x24242a, 0.42, 0, 3], wood: [0xa8713e, 0.55, 0, 1], glass: [0xa8d4dc, 0.08, 0.10, 0], plain: [0xb8b4c4, 0.50, 0, 0], cut: [0xb08e58, 0.70, 0, 4], amber: [0xff9a2a, 0.5, 0, 3], red: [0xe04030, 0.5, 0, 3], paper: [0xf4ead0, 0.5, 0, 3],
};
/** The one material of everything made: colour and look stand in the points, so that ten looks are one program and a shelf full of things one draw. */
export function madeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), u = { uCut: { value: new THREE.Vector4(0, 0, 0, 1e9) }, uHatch: { value: 2 } }; m.name = 'made'; m.userData.u = u;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLook; varying vec3 vLook, vMade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = aLook; vMade = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uCut; uniform float uHatch; varying vec3 vLook, vMade;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if ( vLook.z < 3.5 && dot( vMade, uCut.xyz ) > uCut.w ) discard;
        if ( vLook.z > 3.5 ) { float s = ( vMade.x + vMade.y * 0.62 + vMade.z ) / uHatch, f = abs( fract( s ) - 0.5 ), w = max( fwidth( s ), 0.0001 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.16, 0.10, 0.05 ), ( 1.0 - smoothstep( 0.10, 0.10 + w, f ) ) * min( 1.0, 0.30 / w ) ); }
        else if ( vLook.z > 0.5 && vLook.z < 1.5 ) { float r = length( vMade.yz * vec2( 1.0, 2.1 ) + 7.0 ) * 0.9 + sin( vMade.x * 0.05 ) * 0.8, g = sin( r ) * 0.5 + 0.5; diffuseColor.rgb *= mix( vec3( 0.62, 0.55, 0.50 ), vec3( 1.10 ), mix( 0.6, g, 1.0 - smoothstep( 0.6, 3.0, fwidth( r ) ) ) ); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x; if ( vLook.z > 1.5 && vLook.z < 2.5 ) { float s = vMade.x * 3.1 + vMade.y * 2.3; roughnessFactor += 0.06 * sin( s ) * ( 1.0 - smoothstep( 0.8, 3.0, fwidth( s ) ) ); }').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
      // metal is told by its reflections: fine brushing tilts them, and bright and dark in them are drawn apart
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if ( vLook.z > 1.5 && vLook.z < 2.5 ) { float s = vMade.x * 5.3 + vMade.y * 1.1 + sin( vMade.y * 0.9 ) * 0.7, w = 1.0 - smoothstep( 0.8, 3.0, fwidth( s ) ); normal = normalize( normal + vec3( 0.045, 0.02, 0.0 ) * ( vColor.r - vColor.b > 0.2 ? 0.3 : 1.0 ) * ( sin( s ) + 0.6 * sin( s * 2.7 ) ) * w ); }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( RE_IndirectSpecular )
          if ( vLook.z > 1.5 && vLook.z < 2.5 ) radiance *= mix( 0.50, 1.70, smoothstep( 0.05, 0.60, dot( radiance, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
        #endif`)
      // the room's lamps light everything as if it were stone (arithmetic, no reflection): a metal keeps a third of that; steel, which is
      // not brass, also gives back most of their warm colour; and the brushing shows as fine light and dark
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if ( vLook.z > 1.5 && vLook.z < 2.5 ) { float s = vMade.x * 5.3 + vMade.y * 1.1, w = 1.0 - smoothstep( 0.8, 3.0, fwidth( s ) ), grey = 1.0 - smoothstep( 0.10, 0.25, vColor.r - vColor.b ), b = 0.92 + mix( 0.02, 0.10, grey ) * w * sin( s + sin( s * 0.37 ) ); vec3 y = vec3( 0.2126, 0.7152, 0.0722 ), cool = vec3( 0.88, 0.99, 1.16 );
          reflectedLight.directDiffuse *= mix( 0.85, 0.52, grey );
          reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, cool * dot( reflectedLight.directDiffuse, y ), 0.85 * grey ) * b;
          reflectedLight.directSpecular = mix( reflectedLight.directSpecular, cool * dot( reflectedLight.directSpecular, y ), 0.85 * grey ) * b;
          reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, cool * dot( reflectedLight.indirectSpecular, y ), 0.70 * grey ) * b; }`); };
  m.customProgramCacheKey = () => 'works-made'; return m;
}
/** Points for drawing out of { position, normal }: every point says its look.  tell: (triangle) => name of a look, for walls that are thin and the like. */
export function dress(position, normal, look, tell) {
  const g = new THREE.BufferGeometry(), n = position.length / 3, c = new Float32Array(n * 3), l = new Float32Array(n * 3), col = new THREE.Color(); let was = '';
  let k = LOOK[look] || LOOK.plain; for (let i = 0; i < n; i++) { if (i % 3 === 0) { const now = (tell && tell(i / 3)) || look; if (now !== was) { was = now; k = LOOK[now] || LOOK.plain; col.set(k[0]); } } c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; l[i * 3] = k[1]; l[i * 3 + 1] = k[2]; l[i * 3 + 2] = k[3]; }
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aLook', new THREE.BufferAttribute(l, 3)); return g;
}
const STEPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500, 1000, 2000, 4000];
/** By which round factor a thing of `mm` is shown so that it is at most `room` metres. */
export const factor = (mm, room) => { const f = room * 1000 / mm; if (f >= 1) return STEPS.filter(s => s <= f).at(-1); const b = STEPS.find(s => 1 / s <= f) || 4000; return 1 / b; };
export const ratio = f => f >= 1 ? `${f} : 1` : `1 : ${Math.round(1 / f)}`;
/** Who made it, in the words the card and the plates use.  A name an agent gives itself is its claim. */
export const handOf = (d, name = v => v) => d.source === 'pattern' ? 'A pattern of the house' : d.hand === 'owner' ? 'Made by you' : d.hand === 'agent' ? (d.says ? `Made by an agent’s key that calls itself ${name(d.says)}` : 'Made by an agent’s key') : d.source === 'draft' ? 'A draft, not kept yet' : '';
/** The name of a part for reading: a recipe writes `box_` or `small_gear`, for `box` is a word of the modeller. */
export const called = n => String(n).replace(/_+/g, ' ').trim() || String(n);
export const edgeOf = d => d.source === 'pattern' ? MARBLE : d.hand === 'agent' ? VIOLET : GOLD;
/** What the check of the movement found, in one sentence, or ''. */
export function turning(facts) { const c = facts?.turn_check; if (!c || !facts.turns?.length) return ''; return c.most_shared_mm3 > 0 ? `The teeth run into each other: ${c.most_shared_mm3} mm³ at the worst.` : `Tried in ${c.positions} positions of one turn: the parts never touch.`; }

/** Words on a slate or a plate: a canvas, drawn again when what stands there changes.  lines: [{ text, size, color?, font? }]. */
export function plate(w, h, { px = 420, ground = '#101c46', edge = '#c79a4a' } = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px); const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: 0xb8b8b8 })); o.userData.own = t;
  o.write = lines => { const W = c.width, H = c.height, g = x.createLinearGradient(0, 0, W * 0.3, H); g.addColorStop(0, ground); g.addColorStop(1, '#0a1230'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.strokeStyle = edge; x.lineWidth = Math.max(2, H * 0.008); x.strokeRect(H * 0.035, H * 0.035, W - H * 0.07, H - H * 0.07); x.textBaseline = 'alphabetic'; let y = H * 0.09;
    for (const l of lines) { let s = l.size * px; const face = l.font === 'cap' ? 'Cinzel, serif' : '"Cormorant Garamond", serif', set = () => { x.font = `${l.font === 'cap' ? 500 : 600} ${s}px ${face}`; }; set(); const room = W - H * 0.24; while (s > 8 && x.measureText(l.text).width > room) { s *= 0.94; set(); } y += l.size * px * 1.18; x.fillStyle = l.color || '#e9d9ae'; x.textAlign = l.mid ? 'center' : 'left'; x.fillText(l.text, l.mid ? W / 2 : H * 0.12, y); } t.needsUpdate = true; };
  return o;
}

export function createThings({ engine, st, q, put, benches, stand, ink, gold, calm, redraw }) {
  const made = madeMaterial(), own = new Set(), soft = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, map: blob(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), ringMat = new THREE.MeshBasicMaterial({ color: GOLD }), T = {};
  function blob() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, 'rgba(4,3,10,0.62)'); g.addColorStop(0.55, 'rgba(4,3,10,0.30)'); g.addColorStop(1, 'rgba(4,3,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
  let sheet = null; const free = o => { o.traverse?.(c => { if (c.geometry && own.has(c.geometry)) { c.geometry.dispose(); own.delete(c.geometry); } }); o.clear?.(); }, keep = g => { own.add(g); return g; };

  // ------------------------------------------------------------------ the places where a piece stands
  const b = benches.model, B = { root: new THREE.Group(), turn: new THREE.Group(), body: new THREE.Group(), x: b.x - b.s * 0.28, z: b.z }, D = { root: new THREE.Group(), turn: new THREE.Group(), tilt: new THREE.Group(), body: new THREE.Group() };
  put(B.root, D.root); B.root.add(B.turn); B.turn.add(B.body); D.root.add(D.turn); D.turn.add(D.tilt); D.tilt.add(D.body); B.root.position.set(B.x, b.top + 0.0012, B.z); D.root.position.set(stand.x, 2.02, stand.z);
  const disc = (r, y, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r).rotateX(-Math.PI / 2), soft); m.position.set(x, y, z); m.renderOrder = 7; put(m); return m; }, shadowB = disc(0.1, b.top + 0.0022, B.x, B.z); disc(1.0, stand.top + 0.028, stand.x, stand.z);
  const rim = (r, t, x, y, z) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 96).rotateX(Math.PI / 2), ringMat); m.position.set(x, y, z); put(m); return m; }; rim(1.12, 0.012, stand.x, stand.top - 0.03, stand.z); const rimB = rim(1, 0.004, B.x, b.top + 0.001, B.z); rimB.scale.setScalar(0.1);
  const slateOf = k => { const s = benches[k].slate, o = plate(s.w, s.h); o.position.set(s.x, s.y, s.z); o.rotation.y = s.ry; put(o); return o; }, slate = { model: slateOf('model'), print: slateOf('print'), board: slateOf('board'), join: slateOf('join') };
  const tag = plate(1.7, 0.40, { px: 520, ground: '#5a3d16', edge: '#f0c878' }); tag.position.set(stand.x, 0.70, stand.z + 1.40); tag.rotation.x = -0.42; put(tag); { const back = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.48, 0.05), gold), foot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.46, 0.10), gold); back.position.copy(tag.position); back.rotation.copy(tag.rotation); back.translateZ(-0.03); foot.position.set(stand.x, 0.47, stand.z + 1.33); for (const o of [back, foot]) { if (!o.geometry.attributes.aOcc) o.geometry.setAttribute('aOcc', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2)); put(o); } }
  slate.board.write([{ text: 'The circuit bench', size: 0.16, font: 'cap' }, { text: 'Not connected yet.', size: 0.13 }, { text: 'Boards and their parts are planned here.', size: 0.10, color: '#b9b2d8' }]); slate.join.write([{ text: 'The joining bench', size: 0.16, font: 'cap' }, { text: 'Not connected yet.', size: 0.13 }, { text: 'Here kept things shall be put together.', size: 0.10, color: '#b9b2d8' }]);

  // under the piece lies a drawing sheet: a line for every centimetre, a stronger one for every five, and the sheet's own frame
  { const w = 0.96, h = 0.64, c = document.createElement('canvas'), px = q ? 2048 : 1024; c.width = px; c.height = Math.round(px * h / w); const x = c.getContext('2d'), k = px / w, W = c.width, H = c.height; x.fillStyle = '#1b2f72'; x.fillRect(0, 0, W, H); const g = x.createRadialGradient(W / 2, H / 2, H * 0.1, W / 2, H / 2, W * 0.6); g.addColorStop(0, 'rgba(120,150,235,0.30)'); g.addColorStop(1, 'rgba(8,12,44,0.42)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const line = (x0, y0, x1, y1, s, t) => { x.strokeStyle = s; x.lineWidth = t * k; x.beginPath(); x.moveTo(x0 * k, y0 * k); x.lineTo(x1 * k, y1 * k); x.stroke(); }, tone = i => i % 5 ? ['rgba(190,208,255,0.26)', 0.0005] : ['rgba(214,226,255,0.55)', 0.0007]; for (let i = -45; i <= 45; i++) line(w / 2 + i / 100, 0.03, w / 2 + i / 100, h - 0.03, ...tone(i)); for (let i = -29; i <= 29; i++) line(0.03, h / 2 + i / 100, w - 0.03, h / 2 + i / 100, ...tone(i));
    x.strokeStyle = 'rgba(226,234,255,0.42)'; x.lineWidth = 0.0007 * k; for (const r of [0.05, 0.10, 0.15, 0.20, 0.25]) { x.beginPath(); x.arc(W / 2, H / 2, r * k, 0, 7); x.stroke(); } x.strokeStyle = '#d9b062'; for (const [a, t] of [[0.012, 0.0022], [0.018, 0.0007]]) { x.lineWidth = t * k; x.strokeRect(a * k, a * k, W - 2 * a * k, H - 2 * a * k); }
    x.fillStyle = 'rgba(226,234,255,0.72)'; x.font = `600 ${0.0062 * k}px "Cormorant Garamond", serif`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; for (let i = -40; i <= 40; i += 5) if (i) x.fillText(String(Math.abs(i)), W / 2 + (i / 100 + 0.0012) * k, H / 2 - 0.0012 * k);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.72, metalness: 0 })); sheet.userData.own = t; sheet.rotation.y = -b.s * Math.PI / 2; sheet.position.set(B.x, b.top + 0.0010, B.z); sheet.receiveShadow = true; put(sheet); }

  // ------------------------------------------------------------------ the printer: a plate of 220 mm, four posts, a bridge that rides up with the layers
  const p = benches.print, R = { x: p.x - p.s * 0.28, z: p.z, y: p.top + 0.012, root: new THREE.Group(), body: new THREE.Group(), bridge: new THREE.Group(), head: new THREE.Group() }; R.bridge.add(R.head);
  { const bx = (sx, sy, sz, x, y, z, mat, to = R.root) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.setAttribute('aOcc', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); to.add(o); return o; };
    { const s = new THREE.Mesh(sheet.geometry, sheet.material); s.rotation.y = -p.s * Math.PI / 2; s.position.set(R.x, p.top + 0.001, R.z); s.receiveShadow = true; put(s); } bx(0.236, 0.004, 0.236, 0, -0.0045, 0, gold); bx(0.224, 0.006, 0.224, 0, -0.0035, 0, ink); for (const a of [-1, 1]) { bx(0.014, 0.34, 0.014, 0.155, 0.155, a * 0.185, gold); bx(0.014, 0.34, 0.014, -0.02 + 0.175, 0.155, a * 0.165, gold); } bx(0.02, 0.018, 0.40, 0.155, 0.33, 0, gold); bx(0.016, 0.020, 0.37, 0.150, 0.045, 0, gold, R.bridge); bx(0.15, 0.010, 0.014, 0.075, 0.045, 0, gold, R.head); bx(0.030, 0.034, 0.030, 0, 0.040, 0, ink, R.head); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.022, 16).rotateX(Math.PI), gold); tip.geometry.setAttribute('aOcc', new THREE.BufferAttribute(new Float32Array(tip.geometry.attributes.position.count * 2), 2)); tip.position.set(0, 0.012, 0); R.head.add(tip);
    const lines = []; for (let i = 0; i <= 22; i++) { const v = (i / 22 - 0.5) * 0.22; lines.push(v, 0, -0.11, v, 0, 0.11, -0.11, 0, v, 0.11, 0, v); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)); const grid = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x7a5c30 })); grid.position.y = 0.0002; R.root.add(grid);
    R.root.position.set(R.x, R.y, R.z); if (p.s < 0) R.root.rotation.y = Math.PI; R.root.add(R.body, R.bridge); R.body.rotation.x = -Math.PI / 2; R.body.scale.setScalar(0.001); put(R.root); }

  // ------------------------------------------------------------------ the piece in hand
  let piece = null, angle = 0, drive = 1, sway = 0, turnAsked = null, cutAt = null, explode = 0, clock = 0, layerAt = Infinity, plateAt = 1, sheets = null, laid = [], marks = null, listeners = new Set(), asked = 0; const said = () => { for (const f of listeners) f(T); };
  const read = async (url, how = 'arrayBuffer') => { const r = await fetch(url, { credentials: 'same-origin' }); if (!r.ok) throw new Error(r.status === 404 ? 'it is not there any more' : 'the Temple did not answer'); return r[how](); };
  const runs = () => piece?.facts.turns?.length && piece.facts.turn_check?.most_shared_mm3 === 0;

  function matrixOf(name, k) {                                                                         // where a part stands: turned about its axle, and drawn apart
    const t = runs() && piece.facts.turns.find(x => x.part === name), m = new THREE.Matrix4(); if (t && !cutAt) m.makeTranslation(t.about[0], t.about[1], 0).multiply(new THREE.Matrix4().makeRotationZ(angle * t.by)).multiply(new THREE.Matrix4().makeTranslation(-t.about[0], -t.about[1], 0));
    if (explode) { const c = k.middle, a = piece.middle, d = [0, 1, 2].map(i => (c[i] - a[i]) * explode * 0.8); if (piece.parts.length > 1 && Math.hypot(...d) < piece.most * 0.05 * explode) d[2] += piece.most * 0.35 * explode * piece.parts.indexOf(k) / piece.parts.length; m.premultiply(new THREE.Matrix4().makeTranslation(...d)); } return m;
  }
  const place = () => { if (!piece) return; for (const o of [B, D]) o.body.children.forEach(c => { if (c.userData.part) { c.matrix.copy(matrixOf(c.userData.part.name, c.userData.part)); c.matrixWorldNeedsUpdate = true; } }); };

  /** d: { title, facts, base (address of its files), source: 'pattern'|'draft'|'shelf', id?, version?, hand?, says?, recipe? } */
  async function take(d) {
    const mine = ++asked, bytes = await read(d.base + 'shape.glb'), facts = d.facts || await read(d.base + 'facts.json', 'json'); if (mine !== asked) return null;
    const parts = readGLB(bytes).map(weld).map(m => { const bb = box(m), s = shaded(m), look = lookOf(m.look); return { name: m.name, look, m, middle: bb.lo.map((v, i) => (v + bb.hi[i]) / 2), geo: keep(dress(s.position, s.normal, look)) }; }), all = boxOf(parts.map(x => x.m));
    const was = piece; piece = { ...d, title: d.title || facts.title, facts, parts, middle: all.lo.map((v, i) => (v + all.hi[i]) / 2), size: all.size, foot: all.lo[2], most: Math.max(...all.size) }; sheets = null; laid = []; layerAt = Infinity; plateAt = 1; angle = 0; if (!was || was.title !== piece.title) { cutAt = null; explode = 0; } measured();
    for (const o of [B, D]) { free(o.body); for (const k of parts) { const mesh = new THREE.Mesh(k.geo, made); mesh.matrixAutoUpdate = false; mesh.userData.part = k; mesh.receiveShadow = true; o.body.add(mesh); } }
    const fb = piece.most > 1200 ? factor(piece.most, 1.2) : 1, fs = factor(Math.hypot(...piece.size), 1.75); piece.bench = fb; piece.stand = fs;
    B.body.rotation.x = D.body.rotation.x = -Math.PI / 2; B.body.scale.setScalar(fb / 1000); D.body.scale.setScalar(fs / 1000); const [mx, my, mz] = piece.middle; B.body.position.set(-mx, -piece.foot, my).multiplyScalar(fb / 1000); D.body.position.set(-mx, -mz, my).multiplyScalar(fs / 1000);
    const [sx, sy, sz] = piece.size, flat = sz < 0.6 * Math.min(sx, sy); D.tilt.rotation.x = flat ? 1.02 : 0.20; const rr = Math.hypot(sx, sy) / 2 * fb / 1000; shadowB.scale.setScalar(rr * 1.35 / 0.1); rimB.scale.setScalar(rr * 1.12 + 0.006); ringMat.color.set(edgeOf(piece)); made.userData.u.uHatch.value = Math.max(0.6, piece.most / 45);
    // where the visitor's eye goes at the bench: as near as the piece asks for (the same arrays the stop holds)
    const e = T.eye.model; e.mid = B.z; const dist = Math.max(0.17, Math.min(1.9, piece.most * fb / 1000 * (narrow() ? 3.4 : 1.95))); e.pos.splice(0, 3, B.x - b.s * dist * 0.90, b.top + 0.02 + dist * 0.52, B.z + dist * 0.22); e.look.splice(0, 3, B.x - (narrow() ? b.s * dist * 0.10 : 0), b.top + sz * fb / 2000 - (narrow() ? dist * 0.26 : 0), B.z + dist * (narrow() ? 0 : 0.17));
    write(); if (cutAt) T.cut(cutAt); else made.userData.u.uCut.value.w = 1e9; place(); layersDrawn(); redraw(); said(); return piece;
  }
  const narrow = () => typeof innerWidth === 'number' && innerWidth < 760, mm = v => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.0+$/, '');
  function write() {
    const f = piece.facts, size = piece.size.map(mm).join(' × ') + ' mm', closed = f.parts.every(x => x.closed), turn = turning(f), who = handOf(piece, T.nameOf), gone = f.parts.filter(x => x.look_unknown).map(x => x.look_unknown);
    slate.model.write([{ text: piece.title, size: 0.15, font: 'cap' }, { text: `${size}${piece.bench === 1 ? ', shown at its true size' : `, shown ${ratio(piece.bench)}`}`, size: 0.10 }, { text: `${f.parts.length} ${f.parts.length === 1 ? 'part' : 'parts'}: ${f.parts.slice(0, 5).map(x => `${called(x.name)} (${x.look})`).join(', ')}`, size: 0.09 }, { text: turn || (closed ? 'Closed all round.' : 'Not closed: it could not be printed.'), size: 0.09, color: f.turn_check?.most_shared_mm3 > 0 || !closed ? '#ff9a7a' : '#a9c8ff' }, { text: gone.length ? `Unknown look: ${gone.join(', ')}; drawn plain.` : who + (piece.version ? `, version ${piece.version}` : ''), size: 0.09, color: '#c9b6e8' }]);
    tag.write([{ text: piece.title, size: 0.092, font: 'cap', mid: true }, { text: `${ratio(piece.stand)}   ·   ${piece.source === 'pattern' ? 'pattern' : who}`, size: 0.066, mid: true, color: '#fff0cc' }, { text: turn || size, size: 0.058, mid: true, color: '#f0d8a8' }]);
    writePrint();
  }
  /** What the slate by the printer says; the scale stands there whenever the picture on the plate is not the true size. */
  function writePrint() {
    if (job) { slate.print.write([{ text: job.name, size: 0.11, font: 'cap' }, { text: job.title, size: 0.11 }, { text: job.percent === undefined ? job.state : `${Math.round(job.percent)} %  ·  ${job.state}`, size: 0.17, color: '#ffe2a0' }, { text: job.left !== undefined && job.percent < 100 ? `${toGo(job.left)} left, says the printer` : '', size: 0.09, color: '#a9c8ff' }]); return; }
    if (!piece) return;
    const f = piece.facts, pr = f.print || {}, bad = f.parts.filter(x => !x.closed), n = T.plates, large = f.parts.filter(x => x.print && !x.print.fits), scale = R.count && R.f !== 1 ? ` Drawn ${ratio(R.f)}.` : ''; slate.print.write([{ text: 'What a printer would need', size: 0.14, font: 'cap' }, { text: pr.grams ? `About ${pr.grams} g in ${String(pr.material || 'pla').toUpperCase()}, 2 walls, 15 % filled` : 'No weight: it is not closed.', size: 0.10 }, { text: pr.hours_guess ? `A guess: ${hours(pr.hours_guess)}. No printer was asked.` : '', size: 0.10 }, { text: bad.length ? `Open: ${bad.map(x => called(x.name)).join(', ')}` : large.length ? `${large.map(x => called(x.name)).join(', ')}: larger than a plate of 220 × 220 × 250 mm.${scale}` : n > 1 ? `It needs ${n} plates; this is plate ${plateAt}.${scale}` : `Closed all round, and it fits a common plate.${scale}`, size: 0.10, color: bad.length || large.length ? '#ff9a7a' : '#a9c8ff' }]);
  }
  /** While something is on the real printer the slate tells of that: { name, title, percent?, left?, state } or null. */
  let job = null, jobWas = 'null';
  const toGo = secs => { const m = Math.max(1, Math.round(secs / 60)); return m < 90 ? `${m} minute${m === 1 ? '' : 's'}` : `${(m / 60).toFixed(1)} hours`; };
  const hours = ([a, c]) => c < 1.5 ? `${Math.max(1, Math.round(a * 60))} to ${Math.max(2, Math.round(c * 60))} minutes` : `${a.toFixed(1)} to ${c.toFixed(1)} hours`;

  // ------------------------------------------------------------------ layers: the outlines of the printed line, as walls of their own height
  async function layersDrawn() {
    free(R.body); R.bridge.position.y = 0.02; R.count = 0; if (!piece) return; const mine = asked; let doc; try { doc = sheets || await read(piece.base + 'layers.json', 'json'); } catch (e) { return; } if (mine !== asked) return; sheets = doc; laid = doc.parts.filter(s => (s.plate || 1) === plateAt);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, count = 0, points = 0; for (const s of laid) { count = Math.max(count, s.order.length); for (const l of s.shapes) for (const o of l) for (let i = 0; i < o.length; i += 2) { x0 = Math.min(x0, o[i]); x1 = Math.max(x1, o[i]); y0 = Math.min(y0, o[i + 1]); y1 = Math.max(y1, o[i + 1]); } for (const k of s.order) for (const o of s.shapes[k]) points += o.length / 2; }
    if (!count) return; const every = Math.max(1, Math.ceil(points / (q ? 45000 : 14000))), pos = [], nor = [], ends = new Uint32Array(count + 1), h = doc.parts[0].height, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    for (let k = 0; k < count; k++) { if (k % every === 0) for (const s of laid) { if (k >= s.order.length) continue; const z0 = k * h, z1 = z0 + h * 0.86 * Math.min(every, s.order.length - k); for (const o of s.shapes[s.order[k]]) for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) { const ax = (o[j] - cx) / 100, ay = (o[j + 1] - cy) / 100, bx = (o[i] - cx) / 100, by = (o[i + 1] - cy) / 100, l = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / l, ny = -(bx - ax) / l; pos.push(ax, ay, z0, bx, by, z0, bx, by, z1, ax, ay, z0, bx, by, z1, ax, ay, z1); for (let c = 0; c < 6; c++) nor.push(nx, ny, 0); } } ends[k + 1] = pos.length / 3; }
    const g = keep(dress(new Float32Array(pos), new Float32Array(nor), 'paper')), mesh = new THREE.Mesh(g, printMat); R.body.add(mesh); Object.assign(R, { mesh, ends, count, h, cx, cy, top: null, size: Math.max(x1 - x0, y1 - y0) / 100, large: Math.max(x1 - x0, y1 - y0) / 100 > 400 });
    const f = R.large ? factor(R.size, 0.3) : 1; R.body.scale.setScalar(f / 1000); R.f = f; R.head.position.z = -Math.min(0.165, R.size * f / 2000 + 0.03); const e = T.eye.print; e.mid = R.z; const d = Math.max(0.42, Math.min(1.5, Math.max(R.size, count * h) / 1000 * f * (narrow() ? 3.4 : 2.0))); e.pos.splice(0, 3, R.x - p.s * d * 0.84, R.y + d * 0.62, R.z + d * 0.22); e.look.splice(0, 3, R.x - (narrow() ? p.s * d * 0.10 : 0), R.y + Math.min(0.12, count * h * f / 2600) - (narrow() ? d * 0.26 : 0), R.z + d * (narrow() ? 0 : 0.17)); showLayer(layerAt); writePrint(); said();
  }
  const printMat = madeMaterial(); printMat.userData.u.uCut.value.w = 1e9;
  /** Everything up to layer n (counted from 1), and that layer's own face, hatched. */
  function showLayer(n) {
    layerAt = n; if (!R.mesh || !R.count) return; const k = Math.max(1, Math.min(R.count, Math.round(n))); R.mesh.geometry.setDrawRange(0, R.ends[k]); if (R.top) { R.body.remove(R.top); R.top.geometry.dispose(); own.delete(R.top.geometry); R.top = null; }
    const pos = [], nor = []; for (const s of laid) if (k <= s.order.length) for (const t of filled(s.shapes[s.order[k - 1]].map(o => o.map((v, i) => (v - (i % 2 ? R.cy : R.cx)) / 100)))) { pos.push(t[0], t[1], k * R.h); nor.push(0, 0, 1); } if (pos.length) { R.top = new THREE.Mesh(keep(dress(new Float32Array(pos), new Float32Array(nor), 'cut')), printMat); R.body.add(R.top); }
    R.bridge.position.y = Math.min(0.25, k * R.h * R.f / 1000) + 0.001; printMat.userData.u.uHatch.value = Math.max(0.8, R.size / 60);
  }
  /** Flat outlines (counterclockwise round what is solid, clockwise round holes) as triangles: [[x, y], ...], three a triangle. */
  function filled(loops) {
    const out = [], l = loops.map(o => ({ a: areaOf(o), p: Array.from({ length: o.length / 2 }, (_, i) => new THREE.Vector2(o[i * 2], o[i * 2 + 1])), holes: [] })), solid = l.filter(o => o.a > 0).sort((x, y) => x.a - y.a), inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i].y > pt.y) !== (poly[j].y > pt.y) && pt.x < (poly[j].x - poly[i].x) * (pt.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) c = !c; return c; };
    for (const o of l) if (o.a < 0) solid.find(s => s.a > -o.a && inside(o.p[0], s.p))?.holes.push(o.p); for (const s of solid) { const all = [...s.p, ...s.holes.flat()]; for (const f of THREE.ShapeUtils.triangulateShape(s.p, s.holes)) for (const i of f) out.push([all[i].x, all[i].y]); } return out;
  }

  // ------------------------------------------------------------------ measuring: points one has clicked, and the line between them
  function measured(points = []) { if (marks) { for (const o of [B]) o.body.remove(marks); marks.children.forEach(c => c.geometry.dispose()); marks = null; } if (!points.length) return; marks = new THREE.Group(); const r = piece.most * 0.012, dot = p => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), markMat); m.position.set(...p); m.renderOrder = 20; marks.add(m); }; points.forEach(dot); if (points.length === 2) { const a = V(...points[0]), c = V(...points[1]), l = a.distanceTo(c); if (l > 1e-6) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.35, l, 8), markMat); m.position.copy(a).lerp(c, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), c.sub(a).normalize()); m.renderOrder = 20; marks.add(m); } } B.body.add(marks); }
  const markMat = new THREE.MeshBasicMaterial({ color: 0xff5a4a, depthTest: false, transparent: true }), ray = new THREE.Raycaster();

  // one of everything is drawn from the first moment on, so that nothing is prepared while somebody walks
  { const warm = keep(dress(new Float32Array(9), new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 'plain')); for (const m of [made, printMat]) { const o = new THREE.Mesh(warm, m); o.position.set(stand.x, 0.4, stand.z); o.receiveShadow = true; o.frustumCulled = false; o.castShadow = false; put(o); } const s = new THREE.Mesh(new THREE.SphereGeometry(0.001, 3, 2), markMat); s.position.set(stand.x, 0.4, stand.z); s.frustumCulled = false; put(s); }

  const face = {
    LOOK, eye: { model: { pos: [B.x - b.s * 0.6, 1.5, B.z], look: [B.x, b.top, B.z] }, print: { pos: [R.x - p.s * 0.6, 1.5, R.z], look: [R.x, R.y, R.z] } }, nameOf: v => v, take, get piece() { return piece; }, get count() { return R.count || 0; }, get height() { return R.h || 0.2; }, get layer() { return Math.min(R.count || 0, layerAt); }, layerTo: showLayer,
    /** How many plates its parts need, which one lies there, and by which scale it is drawn ('' at its true size). */
    get plates() { return piece?.facts.print?.plates?.length || 1; }, get plate() { return plateAt; }, plateTo(n) { plateAt = Math.max(1, Math.min(T.plates, Math.round(n))); layerAt = Infinity; return layersDrawn(); }, get printScale() { return R.count && R.f !== 1 ? ratio(R.f) : ''; },
    get angle() { return angle; }, get runs() { return !!runs(); }, hours, turning: () => turning(piece?.facts),
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    progress(j) { const now = JSON.stringify(j); if (now === jobWas) return; jobWas = now; job = j; writePrint(); },
    /** How fast it turns: 0 still, 1 as it comes. */
    drive(v) { if (v !== undefined) drive = v; return drive; },
    /** The great stand: null turns by itself, a number (radians) holds it there. */
    turnStand(v) { turnAsked = v; }, turnBench(v) { B.turn.rotation.y = v; },
    apart(v) { explode = v; place(); },
    /** Cut it open: { axis: 0|1|2, at: 0..1 through its size } or null. */
    cut(c) {
      cutAt = c; for (const o of [B, D]) for (const m of o.body.children.filter(x => x.userData.cap)) { o.body.remove(m); if (own.has(m.geometry)) { m.geometry.dispose(); own.delete(m.geometry); } } const u = made.userData.u.uCut.value; if (!c || !piece) { u.set(0, 0, 0, 1e9); place(); return; } place();
      const lo = piece.middle[c.axis] - piece.size[c.axis] / 2, d = lo + piece.size[c.axis] * Math.min(0.9999, Math.max(0.0001, c.at)) + 1e-5, n = [0, 0, 0]; n[c.axis] = 1; u.set(...n, d); const a = (c.axis + 1) % 3, e = (c.axis + 2) % 3, pos = [], nor = [];
      for (const k of piece.parts) { const { loops } = cut(k.m, n, d); for (const t of filled(loops.map(l => { const o = []; for (let i = 0; i < l.length; i += 3) o.push(l[i + a], l[i + e]); return o; }))) { const v = [0, 0, 0]; v[c.axis] = d; v[a] = t[0]; v[e] = t[1]; pos.push(...v); nor.push(...n); } } T.cutArea = 0; for (let i = 0; i < pos.length; i += 9) T.cutArea += Math.abs((pos[i + 3 + a] - pos[i + a]) * (pos[i + 6 + e] - pos[i + e]) - (pos[i + 6 + a] - pos[i + a]) * (pos[i + 3 + e] - pos[i + e])) / 2;
      if (pos.length) { const g = keep(dress(new Float32Array(pos), new Float32Array(nor), 'cut')); for (const o of [B, D]) { const m = new THREE.Mesh(g, made); m.userData.cap = true; m.matrixAutoUpdate = false; o.body.add(m); } }
    },
    /** Colour what a printer would find hard: 'overhang' (what leans out more than 45 degrees), or nothing. */
    tell(what) { if (!piece) return; for (const k of piece.parts) { const s = shaded(k.m), which = what === 'overhang' ? new Set(overhangs(k.m).which) : null, g = keep(dress(s.position, s.normal, k.look, which && (i => which.has(i) ? 'amber' : null))), old = k.geo; k.geo = g; for (const o of [B, D]) for (const c of o.body.children) if (c.userData.part === k) c.geometry = g; old.dispose(); own.delete(old); } },
    /** What lies under the pointer on the bench: { mm: [x, y, z], part, corner: whether it caught a corner }.  x, y from -1 to 1. */
    pick(x, y) {
      if (!piece) return null; ray.setFromCamera(new THREE.Vector2(x, y), engine.camera); const u = made.userData.u.uCut.value, hit = ray.intersectObjects(B.body.children.filter(c => c.userData.part || c.userData.cap), false).find(i => { if (i.object.userData.cap) return true; const l = i.object.worldToLocal(i.point.clone()); return l.x * u.x + l.y * u.y + l.z * u.z <= u.w; }); if (!hit) return null;
      const l = hit.object.worldToLocal(hit.point.clone()), g = hit.object.geometry.attributes.position; let best = null, bd = Infinity; for (const i of [hit.face.a, hit.face.b, hit.face.c]) { const c = V().fromBufferAttribute(g, i), dd = c.distanceTo(l); if (dd < bd) { bd = dd; best = c; } } const px = piece.bench / 1000 * bd / hit.distance / Math.tan(engine.camera.fov * Math.PI / 360) * (engine.renderHeight || 720) / 2, corner = px < 12; const m = corner ? best : l; m.applyMatrix4(hit.object.matrix); return { mm: m.toArray(), part: hit.object.userData.part?.name || '', corner };
    },
    mark: measured,
    update(t, dt, still) { if (!piece) return; if (!still) { clock += dt; sway += dt * 0.085; } D.turn.rotation.y = turnAsked ?? (still ? 0 : sway); if (runs() && !cutAt && drive && !still) { angle += dt * 0.55 * drive; place(); } },
    dispose() { for (const g of own) g.dispose(); own.clear(); listeners.clear(); soft.map.dispose(); [soft, ringMat, markMat, made, printMat].forEach(m => m.dispose()); for (const o of [tag, sheet, ...Object.values(slate)]) { o.userData.own.dispose(); o.material.dispose(); o.geometry.dispose(); } },
  };
  return Object.defineProperties(T, Object.getOwnPropertyDescriptors(face));
}
