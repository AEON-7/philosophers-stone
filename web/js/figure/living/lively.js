// lively.js: takes the scene of a figure.glb (figure.py) and makes it the living figure: materials, soft body, joints, breath, face, eyes, hands that
// never pass into the body, hair, a light of her own, distance versions, clothes. Works with the temple's figure runtime and with any other player.
//   const parts = await fetchParts(url => fetch(url), folder);             // figure.json and what it names beside figure.glb and motion.glb
//   const live = new Lively(gltf.scene, parts, { hair: true });            // once, in the rest pose, BEFORE createFigure (its dissolve then goes over these materials)
//   each frame, after the player has posed her (fig.step) and before the realm is drawn:  live.update({ renderer, camera, dt, talk: 0..1 })
//   live.setClothes('suit' | 'gown');  live.setSeat({ y, z0, z1, half }, matrixInHerSpace) | live.setSeat(null);  live.reset() after a jump;  live.dispose()
import * as THREE from './three.js';
import { lightAtPoints } from './atpoints.js'; import { Living, Surface, onSurface } from './living.js';
import { contactFromBones } from './contact.js';
import { dress } from './skin.js';
import { suitCloth } from './suit.js';
import { herLight } from './light.js';
import { Tresses } from './tresses.js';

export async function fetchParts(folder, get = (u) => fetch(u, { cache: 'no-store' })) {
  const need = async (n) => { const r = await get(folder + '/' + n); if (!r.ok) throw new Error(n + ': ' + r.status); return r; }, J = await (await need('figure.json')).json(), F = J.files, out = { manifest: J };
  await Promise.all(Object.entries({ living: 'living.json', contact: 'contact.json', look: 'look.json' }).map(async ([k, n]) => { out[k] = await (await need(F[n] ? n : n)).json(); }));
  await Promise.all(Object.entries({ livingBin: 'living.bin', hairBin: 'hair.bin' }).map(async ([k, n]) => { out[k] = await (await need(n)).arrayBuffer(); })); return out;
}
const HELD = ['clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'upperleg01', 'upperleg02'].flatMap(n => [n + '.L', n + '.R']);
const clamp01 = (x) => Math.min(1, Math.max(0, x)), key = (n) => n.replace(/[.\s\[\]:\/]/g, '');
// from these distances on (metres, as through a 45 degree lens): the large forms of the body; brows, lashes, gold, eyes; the gown
const STEPS = [2.1, 4.5, 7.5], LARGE = /^(skin_body|suit_)/, LAST = /^(brows|lashes)/;      // body and cloth first, then face, gold and eyes, last the brows
const m1 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

export class Lively {
  constructor(root, parts, opt = {}) {
    this.root = root; this.parts = parts; this.on = { girdle: true, contact: true, face: true, hair: opt.hair !== false }; root.updateMatrixWorld(true);
    const L = parts.look, bones = this.bones = new Map(), mesh = this.mesh = {}; root.traverse(o => { if (o.isBone) bones.set(key(o.name), o); if (o.isMesh) mesh[o.name] = o; }); this.bone = (n) => bones.get(key(n));
    // ---- materials
    this.face = dress(root, THREE, L.look || {}); this.rules = root.userData.face?.rules || {}; const suit = mesh.suit_cloth; suit.material = suitCloth(THREE, L.suit);
    root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    const own = this.light = herLight(THREE, root, { settings: L.her });
    // ---- hair: made before the last patches, for it shades skin, cloth and gold
    if (this.on.hair && parts.hairBin) { this.hair = new Tresses(parts.hairBin, L.hair, { head: this.bone('head'), chest: this.bone('spine01'), root }, { ...(L.hair_levels || {}), look: L.hair_over, ...(opt.hairLevels || {}) }); own.patch(this.hair.object); this.hair.shade(root); if (opt.hairLight !== 'pixels') lightAtPoints(THREE, this.hair.material); this.hair.object.renderOrder = -1; root.add(this.hair.object); }
    // ---- the soft body
    const live = this.live = new Living(parts.living, parts.livingBin); this.surf = new Surface(live, (n) => mesh[n].geometry); for (const p of parts.living.parts) onSurface(mesh[p.mesh].material, this.surf, p.mesh);
    const sk = suit.skeleton, nb = live.nb; this.lb = parts.living.bones.map(n => this.bone(n)); this.inv = this.lb.map(b => sk.boneInverses[sk.bones.indexOf(b)]); this.Mw = new Float32Array(nb * 16); this.Mf = new Float32Array(nb * 16); this.q = new Float32Array(nb * 4);
    const fr = new THREE.Quaternion(); root.getWorldQuaternion(fr).invert(); this.W0 = this.lb.map(b => { b.getWorldQuaternion(q1); return q1.clone().premultiply(fr); }); this.W0i = this.W0.map(q => q.clone().invert()); this.L0 = this.lb.map(b => b.quaternion.clone()); this.L0i = this.L0.map(q => q.clone().invert());
    this.held = HELD.map(n => ({ b: this.bone(n), i: live.ix[n], was: new THREE.Quaternion(9, 9, 9, 9), own: new THREE.Quaternion() })); this.turnIx = this.held.map((h, k) => k).filter(k => /clavicle|shoulder01|upperarm|upperleg/.test(HELD[k]));
    // ---- hands and arms stay outside
    this.contact = contactFromBones(parts.contact, (n) => this.bone(n), root);
    // ---- eyes and shapes by name: the player writes one list of shapes in the order of the first mesh; each mesh here has only its own
    this.lead = mesh.skin_face; this.names = Object.entries(this.lead.morphTargetDictionary); this.others = []; root.traverse(o => { if (o.isMesh && o !== this.lead && o.morphTargetDictionary && Object.keys(o.morphTargetDictionary).length) this.others.push([o.morphTargetInfluences, Object.entries(o.morphTargetDictionary).map(([n, i]) => [i, this.lead.morphTargetDictionary[n]])]); }); this.w = {}; this.lastW = new Float64Array(this.names.length).fill(-1);
    for (const s of 'LR') { const b = this.bone('eye_' + s), o = mesh['eyeball_' + s], rest = b.quaternion.clone().invert(); o.onBeforeRender = () => { o.material.userData.uniforms.uTurn.value.setFromMatrix4(m1.makeRotationFromQuaternion(q1.copy(rest).multiply(b.quaternion))); }; }
    // ---- distance versions: other triangles of the same points
    this.far = {}; for (const n in mesh) { const a = live.a['far|' + n]; this.far[n] = { near: mesh[n].geometry.index, far: a && a.length ? new THREE.BufferAttribute(new (mesh[n].geometry.index.array.constructor)(a), 1) : null }; }
    this.level = 0; this.clothes = { suit: null }; this.wear = 'suit'; this.hiddenParts = new Set(); this.k = 0; this.cost = 0; this.quality = 0; this.auto = !!opt.auto; if (opt.quality) this.setQuality(opt.quality);
  }
  /** 0 all of it, 1 lighter, 2 lightest: hair first (fewer, wider strands with fewer points), then the skin's shine, then the distances of the simpler versions. The realm's own watch over the frame time calls this;
      with { auto: true } she steps down by herself when, near by, pictures come slower than 30 a second for three seconds. She never steps up by herself */
  setQuality(q) {
    q = Math.max(0, Math.min(2, q | 0)); this.quality = q; if (this.hair) { this.hair.share = [1, .6, .36][q]; this.hair.coarse = [1, 1.6, 2.6][q]; }
    for (const n of ['skin_face', 'skin_head', 'skin_body']) this.lite(this.mesh[n].material); for (const n in this.clothes) this.clothes[n]?.skins?.forEach(m => this.lite(m));
  }
  /** a skin of hers as light as the others are just now (an outfit that shows her shoulders brings a patch of it) */
  lite(m) { const lite = this.quality > 0; if (!!m.defines.CT_LITE === lite) return; if (lite) { m.defines.CT_LITE = ''; m.sheen = 0; } else { delete m.defines.CT_LITE; m.sheen = 1; } m.needsUpdate = true; }
  watch(d) { const t = performance.now(), e = t - (this.lastT || t); this.lastT = t; if (e <= 0 || e > 500 || d > 4) return; this.pace = (this.pace || 20) + (e - (this.pace || 20)) * .03; this.slow = this.pace > 33 ? (this.slow || 0) + e : 0; if (this.slow > 3000 && this.quality < 2) { this.slow = 0; this.pace = 20; this.setQuality(this.quality + 1); } }
  get hairObject() { return this.hair ? this.hair.object : null; }
  /** clothes: { hide: [mesh names that lie under it], objects: [meshes of its own], move(dt), far(true|false), pad: metres it lies over the suit where hands rest and hair falls, reset(): laid on her anew after a jump,
      hairPad: more than `pad` for the hair alone (a cape), takesOff: ['pendant'] what of her own jewels comes off for it, skins: [materials] patches of her own skin it brings } */
  addClothes(name, c) { this.clothes[name] = c; c.skins?.forEach(m => this.lite(m)); for (const o of c.objects || []) o.visible = name === this.wear; }
  setClothes(name) { if (!(name in this.clothes)) return false; this.wear = name; for (const n in this.clothes) for (const o of this.clothes[n]?.objects || []) o.visible = n === name; this.hiddenParts = new Set(this.clothes[name]?.hide || []); this.pendant(!this.clothes[name]?.takesOff?.includes('pendant')); this.setLevel(this.level, true); return true; }
  /** her own sun pendant with its chain and its glow, off where an outfit brings a jewel for that place. It is what lies below the lamp that hangs at her breast, and 7 cm over it; brow sun and earrings stay */
  pendant(on) {
    if (on === (this.pendantOn ?? true)) return; const lamps = (this.light.settings.jewels || []).filter(j => j.bone === 'spine01'); if (!lamps.length) return; this.pendantOn = on;
    if (!this.noPendant) { const top = Math.max(...lamps.map(j => j.at[1])) + .07; this.noPendant = Object.keys(this.mesh).filter(n => /^gold_/.test(n)).map(n => { const P = this.mesh[n].geometry.getAttribute('position'), cut = (ix) => { if (!ix) return null; const a = ix.array, k = []; for (let t = 0; t < a.length; t += 3) if (Math.max(P.getY(a[t]), P.getY(a[t + 1]), P.getY(a[t + 2])) > top) k.push(a[t], a[t + 1], a[t + 2]); return new THREE.BufferAttribute(new a.constructor(k), 1); }, f = this.far[n]; return { f, all: { ...f }, bare: { near: cut(f.near), far: cut(f.far) } }; }); this.glow = lamps.map(j => [j, j.power]); }
    for (const { f, all, bare } of this.noPendant) Object.assign(f, on ? all : bare); for (const [j, p] of this.glow) j.power = on ? p : 0;
  }
  setSeat(s, place) { this.live.setSeat(s, place); if (this.hair) { const u = this.hair.U; if (s) { u.seat.value.set(s.y, s.z0, s.z1, s.half); u.seatInv.value.copy(place).invert(); } else u.seat.value.set(-99, 0, 0, 0); } }
  setLevel(l, again) { if (l === this.level && !again) return; this.level = l; for (const n in this.mesh) { const far = l > (LARGE.test(n) ? 0 : LAST.test(n) ? 2 : 1); const o = this.mesh[n], f = this.far[n]; if (!f) continue; const show = !this.hiddenParts.has(n) && (!far || !!f.far); o.visible = show; const thick = o.material.userData.uniforms?.uThick; if (thick) thick.value = far && n === 'brows' ? 2.2 : 1; if (show) { const ix = far ? f.far : f.near; if (o.geometry.index !== ix) o.geometry.setIndex(ix); if (o.material.transparent && o.material.side === 2) o.material.forceSinglePass = l > 0;      /* brows and lashes: back and front in one draw, but for close talk */ } } this.farDue = true; this.surf.hidden = new Set(this.live.j.parts.map(p => p.mesh).filter(n => this.hiddenParts.has(n))); }
  reset() { this.live.reset(); this.contact.reset(); if (this.hair) this.hair.reset(); this.clothes[this.wear]?.reset?.(); }
  update({ renderer, camera, dt = 1 / 60, talk = 0 }) {
    const t0 = performance.now(), { live, lb, root } = this, nb = live.nb;
    // what this module did to a bone last frame is taken back where the player has not written it anew
    for (const h of this.held) { if (h.b.quaternion.equals(h.own)) h.b.quaternion.copy(h.was); else h.was.copy(h.b.quaternion); }
    // collarbones, shoulder blades and the turn of the long bones (told in the figure's own axes)
    if (this.on.girdle) {
      const q = this.q; for (const k of this.turnIx) { const h = this.held[k], i = h.i; q1.copy(this.W0[i]).multiply(q2.copy(this.L0i[i]).multiply(h.b.quaternion)).multiply(this.W0i[i]); q1.toArray(q, i * 4); }
      live.girdle(q); for (const k of this.turnIx) { const h = this.held[k], i = h.i; q1.fromArray(q, i * 4); h.b.quaternion.copy(this.L0[i]).multiply(q2.copy(this.W0i[i]).multiply(q1).multiply(this.W0[i])).normalize(); }
    }
    root.updateWorldMatrix(true, false); root.updateMatrixWorld(true); if (this.on.contact) { this.contact.margin = .002 + (this.clothes[this.wear]?.pad || 0);      /* the cloth has a thickness too */ this.contact.update(dt); }
    for (const h of this.held) h.own.copy(h.b.quaternion);
    // bones -> matrices, in the world (for what swings) and in her own space (for the picture)
    const Fi = m1.copy(root.matrixWorld).invert().elements, W = this.Mw, F = this.Mf;
    for (let i = 0; i < nb; i++) { const a = lb[i].matrixWorld.elements, b = this.inv[i].elements, o = i * 16; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) W[o + c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) F[o + c * 4 + r] = Fi[r] * W[o + c * 4] + Fi[4 + r] * W[o + c * 4 + 1] + Fi[8 + r] * W[o + c * 4 + 2] + Fi[12 + r] * W[o + c * 4 + 3]; }
    live.step(dt, W); live.place(F);
    // face
    if (this.on.face) { const I = this.lead.morphTargetInfluences; let same = true; for (let k = 0; k < this.names.length; k++) if (I[k] !== this.lastW[k]) { same = false; break; }
      if (!same) { const w = this.w; for (const [n, i] of this.names) w[n] = I[i] || 0; const g = (n) => w[n] || 0; w.mouthFV = Math.min(1, g('mouthRollLower') / .42) * Math.min(1, .5 * (g('mouthUpperUpLeft') + g('mouthUpperUpRight')) / .24) * Math.max(0, 1 - g('jawOpen') / .2); const R = this.rules; for (const n in R.limits || {}) if (n in w) w[n] = Math.min(w[n], R.limits[n]); for (const p of R.pairs || []) if (p.a in w) w[p.a] = Math.min(w[p.a], Math.max(0, p.m - p.k * g(p.b)));
        for (const [n, i] of this.names) this.lastW[i] = I[i] = w[n]; for (const [J, L] of this.others) for (const [i, k] of L) J[i] = k === undefined ? 0 : I[k]; this.face.face(w); } }
    // how near she is: other triangles from afar; the hair chooses for itself, smoothly
    camera.updateMatrixWorld(); const d = this.distance = v1.setFromMatrixPosition(camera.matrixWorld).distanceTo(v2.setFromMatrixPosition(this.bone('head').matrixWorld)) * Math.tan(camera.fov * Math.PI / 360) / .4142; if (this.auto) this.watch(d); if (this.fixed === undefined) { const d = this.distance * [1, 1.35, 2][this.quality]; let l = this.level; while (l < 3 && d > STEPS[l] * 1.05) l++; while (l > 0 && d < STEPS[l - 1] * .95) l--; this.setLevel(l); } else this.setLevel(this.fixed);
    if (this.farDue && !this.bent()) { this.farDue = false; this.clothes[this.wear]?.far?.(this.level > 2); }      // the other skirt is laid on her anew, which only fits straight legs: seated, the change waits until she stands
    this.surf.update(renderer, this.level > 0); this.k = talk; if (this.hair) this.hair.update({ renderer, camera, dt, live, distance: this.hairDistance ?? d, pad: this.clothes[this.wear]?.hairPad ?? this.clothes[this.wear]?.pad ?? 0 }); this.light.update(root, camera, talk);
    if (this.clothes[this.wear]?.move) this.clothes[this.wear].move(dt); this.cost += (performance.now() - t0 - this.cost) * .05;
  }
  /** a thigh is lifted by more than 50 degrees (sitting): a garment put on or laid anew now would start inside her legs */
  bent() { for (const n of ['upperleg01.L', 'upperleg01.R']) { const i = this.live.ix[n]; if (i !== undefined && this.lb[i].quaternion.angleTo(this.L0[i]) > .87) return true; } return false; }
  dispose() { this.surf.dispose(); if (this.hair) this.hair.dispose(); }
}
