// gown.js: an outfit file (<name>.glb and, for afar, <name>_far.glb) put on a living figure and taken off again. One program for every outfit: what an outfit
// needs of it stands in its own file, in scene.extras.ct_outfit.
//   const files = await fetchGown('/x/figures/<persona>');                                 // { near, far }: read once
//   const gown = new Gown(files, { bones, root, createSheets, keyOf, ground, tier });      // bones: Map keyOf(name) -> her bone; root: her object
//       with the living body: { live: lively.live, glsl, rest: { suit_cloth: geometry, skin_body: geometry }, renderer }  what lies on her then follows
//       the same breath, muscle and soft flesh as her skin (fitted.js);  contact: her hand guard;  patch(material): the light and shade of the figure;
//       skin(group): the figure's own skin put on every `skin_*` in the group, for an outfit that shows her shoulders or her back
//   lively.addClothes('gown', gown.clothes); lively.setClothes('gown');                    // hides the suit in the same frame; 'suit' takes the gown off
//   gown.update(dt, floorY)     each frame AFTER she is posed (Lively calls gown.clothes.move(dt) itself). ground(x, z) and floorY are heights in the
//       world; without floorY the height of her object counts, or gown.floorY when it is set. A chair is never part of `ground`:
//   gown.setSeat({ y, z0, z1, half }, matrixWorld)  one second or more BEFORE she begins to sit (she stands before it, her back to it), kept until she has
//       walked away, then gown.setSeat(null). The train is drawn to one side, then the seat is solid to the cloth. With `lively` given to the constructor this is
//       done by lively.setSeat itself, and her resting hands are laid higher by what the cloth takes (seated.js)
//   gown.setFar(true|false);  gown.setTier('high'|'med'|'low'|'still');  gown.reset() after a jump;  gown.dispose()
//
// The meshes: gown_skirt and gown_cloak are loose, a sheet each of the temple's own cloth solver (figure/sheets.js; its capsules are in the file,
// scene.extras.ct_physics). All others lie on her: gown_bodice, gown_hose, gown_regalia, and gown_skin, a patch of her own skin where the figure has suit.
// ct_outfit, all optional but the first two:
//   id, title, says, occasion, degree                                          who it is (server/wardrobe.py reads the card beside the file, not this)
//   format: 'ct-outfit-2'     the newer handling: laid outside her legs when it is put on, taken over from file to file, pressed finer (seated.js, SECOND).
//                             Without it a file is handled as the first gown and the linen were approved (FIRST): not a point of them moves otherwise
//   hides_materials: [...]    what of the figure lies under it (else her suit); hair_room: m her hair is kept off her trunk, for a cape
//   takes_off: ['pendant']    her own sun pendant comes off, where the outfit brings a jewel for that place
//   fine: true, keep: .74     the loose cloth is DRAWN four times as fine as it is solved (fine.js), near by only
//   seated: { train, front, layers, over, mantle, close }                      how it lies when she sits, and cloth against cloth (seated.js, order.js)
// She is never without clothes: the gown is shown and the suit hidden in one call, and a file that does not load changes nothing.
import * as THREE from './three.js';
import { Seated, FIRST, SECOND } from './seated.js';
import { Fitted, plainKey } from './fitted.js';
import { lay, carry } from './laid.js';
import { fine } from './fine.js';
import { SKIRT, CLOAK } from './order.js';
export const FORMAT = 'ct-outfit-2';
const loose = (m) => m.name === SKIRT || m.name === CLOAK, meshes = (g, hit) => g.traverse(m => { if (m.isMesh) hit(m); });

export async function fetchGown(folder, { GLTFLoader, get = (u) => fetch(u, { cache: 'no-store' }), far = true, name = 'gown' } = {}) {
  const raw = async (n) => { const r = await get(folder + '/' + n); if (!r.ok) throw new Error('gown: ' + n + ' ' + r.status); return r; };
  const read = async (n) => { const b = await (await raw(n)).arrayBuffer(), g = await new Promise((ok, no) => new GLTFLoader().parse(b, '', ok, no)); if (!g.scene.userData.ct_outfit) throw new Error('gown: ' + n + ' is no outfit'); return g.scene; };
  const [near, away] = await Promise.all([read(name + '.glb'), far ? read(name + '_far.glb') : null]); return { near, far: away };
}

/** A material changed once more: what was done to it before stays. */
function change(mat, sign, how) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.onBeforeCompile = (s, r) => { if (was) was.call(mat, s, r); how(s); }; mat.customProgramCacheKey = () => key() + '|' + sign; mat.needsUpdate = true;
}
/** A lining: a loose mesh with the attribute _LINING (a second place in the same picture) shows that place on its inner side. */
function lining(m) {
  if (!m.geometry.getAttribute('_lining')) return;
  const maps = ['Map', 'NormalMap', 'RoughnessMap', 'MetalnessMap', 'AoMap'].map(n => `#ifdef USE_${n.toUpperCase()}\n#define v${n}Uv (gl_FrontFacing ? v${n}Uv : vLining)\n#endif\n`).join('');
  change(m.material, 'gown-lining1', (s) => { s.vertexShader = 'attribute vec2 _lining; varying vec2 vLining;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvLining = _lining;'); s.fragmentShader = 'varying vec2 vLining;\n' + s.fragmentShader.replace('void main() {', maps + 'void main() {'); });
}
/** The outer of two loose cloths is measured against the depth as if it lay `room` metres further out along its own outside: seen from without it stays before the inner cloth, seen from within behind it. Places do not move. */
function outermost(mat, room) {
  const r = room.toFixed(4); change(mat, 'gown-outer' + r, (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 ctO = projectionMatrix * vec4(mvPosition.xyz + normalize(transformedNormal) * ${r}, 1.); gl_Position.z = ctO.z / ctO.w * gl_Position.w; }`); });
}
/** The solved net drawn four times as fine: a mesh of its own in the place of the drawn one, written once a frame from the solver's points. */
function finer(sheet, keep) {
  const old = sheet.draw.geometry, two = (a) => a && Float32Array.from({ length: a.count * 2 }, (_, i) => i % 2 ? a.getY(i >> 1) : a.getX(i >> 1)), f = fine(old.index.array, two(old.attributes.uv), sheet.r2p, keep, two(old.attributes._lining)), g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(f.index, 1)); for (const n of ['position', 'normal']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(f.n * 3), 3).setUsage(THREE.DynamicDrawUsage)); if (f.uv) g.setAttribute('uv', new THREE.BufferAttribute(f.uv, 2)); if (f.uv2) g.setAttribute('_lining', new THREE.BufferAttribute(f.uv2, 2));
  g.boundingSphere = old.boundingSphere; sheet.draw.geometry = g; const p = g.attributes.position, n = g.attributes.normal;
  return { write() { if (!sheet.draw.visible) return; f.write(sheet.gPos.array, p.array, n.array); p.needsUpdate = n.needsUpdate = true; }, dispose() { g.dispose(); old.dispose(); } };
}

export class Gown {
  constructor(files, o) {
    const info = this.info = files.near.userData.ct_outfit, second = this.second = info.format === FORMAT, key = o.keyOf || plainKey, L = o.lively, me = this;
    this.help = new Seated({ bones: o.bones, keyOf: key, contact: o.contact || (L && L.contact) || null, ...(second ? SECOND : FIRST), ...(second && info.seated || {}), ...(o.seated || {}) });
    if (L) { const was = L.setSeat; L.setSeat = function (s, place) { was.call(this, s, place); me.setSeat(s, place); }; this.unhook = () => { L.setSeat = was; }; }
    Object.assign(this, { root: o.root, renderer: o.renderer || null, floorY: null, far: false, sets: [], skins: [] });
    for (const [k, scene] of [['near', files.near], ['far', files.far]]) if (scene) this.sets.push(this.dress(k, scene, o, key));
    this.away = this.light = false; this.lightFor = this.wait = 0; this.calm = o.calm || (() => true); this.shown = false; this.handle = { get visible() { return me.shown; }, set visible(v) { me.show(v); } };            // one switch for all of it: Lively sets .visible on its objects
    this.clothes = { hide: second && info.hides_materials || ['suit_cloth'], objects: [this.handle], move: (dt) => this.update(dt), far: (f) => this.setFar(f), pad: .009 };
    if (second) Object.assign(this.clothes, { hairPad: Math.max(.009, info.hair_room || 0), takesOff: info.takes_off || [], skins: this.skins, reset: () => this.reset() });
  }
  /** one file's meshes on her bones, its cloth in the solver -> what is drawn and moved of it */
  dress(k, scene, o, key) {
    const g = new THREE.Group(), found = [], info = this.info; g.name = 'gown_' + k; scene.updateMatrixWorld(true); meshes(scene, m => found.push(m));
    for (const m of found) {
      const bones = m.skeleton.bones.map(b => { const q = o.bones.get(key(b.userData.name || b.name)); if (!q) throw new Error('gown: she has no bone ' + b.name); return q; }), sk = new THREE.Skeleton(bones, m.skeleton.boneInverses);
      g.add(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
      if (m.name === 'gown_skin') { if (!o.skin) throw new Error('gown: it shows her skin, and nobody said how that is drawn'); const w = new THREE.Group(); w.add(m); o.skin(w); g.add(m); m.material.side = THREE.FrontSide; this.skins.push(m.material); }
      else { m.material = m.material.clone(); m.material.side = THREE.DoubleSide; }
    }
    const S = { g, phys: scene.userData.ct_physics, meta: scene.userData.ct_outfit, fitted: null, sheets: null, fine: [] }, lies = found.filter(m => !loose(m)), patch = o.patch || (() => {});
    if (o.live) {
      S.fitted = new Fitted(lies, { ...o, places: this.second ? 3 : 1 });
      for (const m of lies) { patch(m); S.fitted.on(m.material, m.name); m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); S.fitted.on(m.customDepthMaterial, m.name); }
    } else lies.forEach(patch);
    g.visible = false; this.root.add(g); this.root.updateMatrixWorld(true);
    S.sheets = o.createSheets(this.help.desc(S.phys), { root: g, nodes: this.help.nodes, frame: this.root, tier: o.tier || 'high', ground: o.ground || null, onWarn: (m) => console.warn('gown: ' + m) }); this.help.take(S.sheets);
    meshes(g, m => { if (m.userData.sheet) { m.frustumCulled = false; m.castShadow = m.receiveShadow = true; patch(m); } }); found.filter(loose).forEach(patch);
    if (!this.second) return S;
    const over = (info.seated || {}).over; meshes(g, m => { if (over && (m.userData.sheet === CLOAK || m.name === CLOAK)) outermost(m.material, over.room ?? .006); if (m.userData.sheet || loose(m)) lining(m); });
    if (info.fine && k === 'near') S.fine = S.sheets.sheets.filter(q => q.draw).map(q => finer(q, info.keep ?? .74));
    return S;
  }
  get set() { return this.far && this.sets[1] ? this.sets[1] : this.sets[0]; }
  /** the seat she is about to sit on (its block in the space of `place`), or null */
  setSeat(seat, place) { this.help.setSeat(seat, place || this.root.matrixWorld); }
  show(v) { const was = this.shown; this.shown = !!v; this.apply(); if (v && !was) this.reset(); if (!v && this.help.contact) this.help.contact.gownLift = 0; }
  apply() { for (const S of this.sets) S.g.visible = this.shown && S === this.set; }
  /** the other file takes over the shape the cloth has just now, sitting or walking (a first outfit is laid on her anew) */
  setFar(f) { this.away = !!f; f = this.away || this.light; if (this.sets.length < 2 || f === this.far) return; const was = this.set; this.far = f; this.apply(); const S = this.set; S.sheets.reset(); S.lay = this.second; S.from = was.live ? was : null; }
  /** the near file costs more than its time (whole.js, budget.dear): the light one is worn near by too. Tried again after a while, each time that fails twice as long after */
  spare(dt) {
    if (this.sets.length < 2) return; const B = this.sets[0].sheets.budget; this.lightFor += dt; if (!this.calm()) return;
    if (!this.light) { if (this.far || !(B.dear > 1)) return; this.light = true; this.wait = this.lightFor < 10 && this.wait ? Math.min(320, this.wait * 2) : 20; }
    else if (this.lightFor > this.wait) this.light = false; else return;
    B.dear = 0; this.lightFor = 0; this.setFar(this.away);
  }
  setTier(t) { for (const S of this.sets) S.sheets.setTier(t); this.wait = 0; }                    // (the light one is given up at the next calm moment)
  setWind(w) { for (const S of this.sets) S.sheets.setWind(w); }
  reset() { for (const S of this.sets) { S.sheets.reset(); S.lay = this.second; S.from = null; S.live = false; } }
  update(dt, floorY = this.floorY ?? this.root.matrixWorld.elements[13]) {
    if (!this.shown) return; this.spare(dt); const S = this.set, help = this.help; if (S.fitted && this.renderer) S.fitted.update(this.renderer); help.floorY = floorY;
    if (S.lay) { S.lay = false; if (S.from) carry(help, S.from.sheets, S.sheets, floorY); else lay(help, S.sheets, floorY); S.from = null; }
    S.live = true; help.before(S.sheets, dt); S.sheets.update(dt, floorY); help.after(S.sheets, dt); for (const f of S.fine) f.write();
  }
  check() { return this.set.sheets.check(); }
  dispose() { if (this.unhook) this.unhook(); if (this.help.contact) this.help.contact.gownLift = 0; for (const S of this.sets) { S.sheets.dispose(); for (const f of S.fine) f.dispose(); if (S.fitted) S.fitted.dispose(); meshes(S.g, m => { m.geometry.dispose(); m.material.dispose(); }); S.g.removeFromParent(); } this.sets = []; }
}
