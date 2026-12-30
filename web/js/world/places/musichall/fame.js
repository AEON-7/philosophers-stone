// THE GOLDEN DISCS on the lapis wall of the walk (docs/MUSIC-HALL.md): one for each piece he kept, the first in the middle of the first bay to the left of the entrance and so on round the house, then the
// places beside them; 33 in all, the rest stand in the list.  No new wall and no new light: the bays between the tall windows were empty.  Behind the switch `keys`; hall.js fetches this file for nobody else.
//   const F = createFame(ctx, { scene, L, q });   F.touch: their boxes, for the clicks   F.stop: the one stop with a name   F.update(dt)   F.dispose()
import { THREE } from '../common.js';
import { hitProxy } from '../../place.js';
import { lathe } from '../../../core/geo.js';
import { RW, SOUTH, TAU, TOP, polar } from './plan.js';
const R = 0.60, K = 1.36, Y = TOP + 2.42, SIDE = 2.12 / RW, V = (...a) => new THREE.Vector3(...a);
/** Where they hang: angle on the wall, for 33 of them. */
export const HOOKS = [0, -1, 1].flatMap(s => Array.from({ length: 11 }, (_, i) => SOUTH + (i + 1) / 12 * TAU + s * SIDE));

export function createFame(ctx, { scene, L, q }) {
  const group = new THREE.Group(); group.name = 'golden discs'; scene.add(group); const owned = [], own = x => { owned.push(x); return x; }; let gone = false, off = () => {}, offS = () => {}, songs = ctx.songs || null, spun = null;
  // ---- the disc: a rim, five bands of grooves with a smooth line between them, the round field for the picture
  const pts = [[0.0, 0.010, 0, true], [0.215, 0.010, 0, true], [0.222, 0.016, 0, true]]; { const bands = 5, n = [3, 4, 6][q] ?? 4; let r = 0.24; for (let b = 0; b < bands; b++) { const w = 0.056; for (let i = 0; i < n; i++) { const a = r + w * i / n, e = w / n; pts.push([a, 0.016, 0, true], [a + e * 0.5, 0.0205, 0, true], [a + e, 0.016, 0, true]); } r += w + 0.012; pts.push([r, 0.016, 0, true]); } pts.push([R - 0.012, 0.024, 0, true], [R, 0.018, 0, true], [R, -0.01, 0, true]); }
  const disc = own(lathe(pts.reverse(), [40, 64, 96][q] || 64).rotateX(Math.PI / 2).scale(K, K, 1)), gold = own(L.get('gold', { roughness: 0.24 }).clone()); gold.emissive = new THREE.Color(0x6b4a16); gold.emissiveIntensity = 0.5; const discs = new THREE.InstancedMesh(disc, gold, HOOKS.length); discs.name = 'discs'; discs.count = 0; discs.castShadow = false; discs.receiveShadow = true; discs.frustumCulled = false; group.add(discs); own(discs);
  const round = own(new THREE.CircleGeometry(0.212 * K, 48)), plate = own(new THREE.PlaneGeometry(1.24 * 1.15, 0.2 * 1.15)), blank = (() => { const c = document.createElement('canvas'); c.width = c.height = 4; return own(new THREE.CanvasTexture(c)); })();
  const face = map => { const m = own(new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.6, metalness: 0 })); return m; }, letters = map => own(new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.7, metalness: 0, transparent: true, depthWrite: false }));
  { const a = new THREE.Mesh(round, face(blank)), b = new THREE.Mesh(plate, letters(blank)); a.position.y = b.position.y = -40; group.add(a, b); }          // so that their shaders are made with the hall and not when the first piece hangs
  const slots = HOOKS.map((a, i) => { const [x, z] = polar(a, RW - 0.045), turn = Math.atan2(-Math.cos(a), -Math.sin(a)), box = hitProxy({ kind: 'place', id: 'disc-' + (i + 1), title: '', sub: 'a golden disc', verb: 'Hear it', data: {}, golden: true, open: () => open(i) }, { w: 1.75, h: 2.1, d: 0.4, pos: [x, Y - 0.17, z] }); box.rotation.y = turn; box.updateMatrixWorld(true); box.visible = false; box.name = 'golden disc'; return { a, x, z, turn, box, rec: null, pic: null, text: null }; }), m4 = new THREE.Matrix4();
  function open(i) { const s = slots[i]; if (s.rec && songs) songs.open({ rec: s.rec.id }); }
  function pose(a) { const wide = innerWidth > 760, [ex, ez] = polar(a, RW - 3.3), [dx, dz] = polar(a, RW), k = wide ? 0.72 : 0; return { pos: [ex, TOP + 1.66, ez], look: [dx - Math.sin(a) * k, Y - (wide ? 0.1 : 0.75), dz + Math.cos(a) * k], fov: wide ? 48 : 62 }; }          // the disc to the left, the panel to the right
  const tex = c => { const t = own(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  function plaque(r) { const c = document.createElement('canvas'); c.width = 992; c.height = 160; const g = c.getContext('2d'); g.textAlign = 'center'; let px = 66; g.fillStyle = '#f3d692'; do { g.font = `500 ${px}px Cinzel, "Times New Roman", serif`; px -= 2; } while (g.measureText(r.title).width > 960 && px > 28); g.fillText(r.title, 496, 76, 960); g.font = 'italic 40px "Cormorant Garamond", Georgia, serif'; g.fillStyle = '#cbb98f'; g.fillText(new Date(r.made).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }), 496, 132, 960); return tex(c); }
  async function hang(s, r) {
    s.rec = r; s.box.visible = true; Object.assign(s.box.userData.interact, { title: r.title, focus: pose(s.a), data: { summary: 'A golden disc.' } }); const turned = [Math.sin(s.turn), Math.cos(s.turn)];
    if (!s.pic) { s.pic = new THREE.Mesh(round, face(blank)); s.pic.position.set(s.x + turned[0] * 0.013, Y, s.z + turned[1] * 0.013); s.pic.rotation.set(0, s.turn, 0, 'YXZ'); s.text = new THREE.Mesh(plate, letters(blank)); s.text.position.set(s.x + turned[0] * 0.012, Y - 1.02, s.z + turned[1] * 0.012); s.text.rotation.y = s.turn; group.add(s.pic, s.text); } s.pic.visible = s.text.visible = true;
    try { await document.fonts.load('500 60px Cinzel'); } catch (e) { /* other letters */ } if (gone || s.rec !== r) return; s.text.material.map = s.text.material.emissiveMap = plaque(r);
    const im = new Image(); im.src = songs.discs.url(r.id, 'cover.jpg'); try { await im.decode(); } catch (e) { return; } if (gone || s.rec !== r) return; const c = document.createElement('canvas'); c.width = c.height = 320; c.getContext('2d').drawImage(im, im.width * 0.16, im.height * 0.12, im.width * 0.68, im.height * 0.68, 0, 0, 320, 320); s.pic.material.map = s.pic.material.emissiveMap = tex(c);
  }
  function draw() {
    if (gone || !songs) return; const l = songs.discs.records.slice(0, HOOKS.length);          // the oldest first: a disc keeps its place
    slots.forEach((s, i) => { const r = l[i] || null; if (!r) { s.rec = null; s.box.visible = false; if (s.pic) s.pic.visible = s.text.visible = false; return; } if (s.rec?.id !== r.id || s.rec.title !== r.title) hang(s, r); else s.rec = r; discs.setMatrixAt(i, m4.makeRotationY(s.turn).setPosition(s.x, Y, s.z)); }); discs.count = l.length; discs.instanceMatrix.needsUpdate = true;
  }
  function meet(S) { if (gone) return; songs = S; off = S.discs.on(draw); S.discs.load().then(draw, () => {}); }
  if (songs) meet(songs); else { let n = 0; const t = setInterval(() => { if (gone || ++n > 60) clearInterval(t); else if (ctx.songs) { clearInterval(t); meet(ctx.songs); } }, 250); }          // main.js makes them beside the first picture
  const a0 = HOOKS[0], [sx, sz] = polar(a0, RW - 0.35), [px, pz] = polar(a0 - 0.02, RW - 4.0), [lx, lz] = polar(a0, RW);
  return {
    group, slots, touch: slots.map(s => s.box), draw,
    stop: { id: 'fame', title: 'The golden discs', sub: 'what was played here', note: 'Every piece you keep hangs on this wall as a golden disc, from here round the house.', at: [sx, TOP + 4.05, sz], size: [2.6, 0.7, 0.7], turn: slots[0].turn, open: () => songs?.open({}), focus: { pos: [px, TOP + 1.65, pz], look: [lx, Y + 0.2, lz], fov: 60 }, lift: 0.5, far: 11 },
    /** The disc that sounds turns, slowly. */
    update(dt) { const id = songs?.now?.record?.id; if (id !== spun?.id) { if (spun) { const s = slots.find(x => x.rec?.id === spun.id); if (s?.pic) s.pic.rotation.z = 0; } spun = id ? { id, a: 0 } : null; } if (!spun) return; const s = slots.find(x => x.rec?.id === spun.id); if (s?.pic) { spun.a -= dt * 0.9; s.pic.rotation.z = spun.a; } },
    dispose() { gone = true; off(); offS(); if (songs?.now?.by === 'hand') songs.stop(); songs?.panel?.close(); for (const o of owned) o.dispose?.(); },
  };
}
void V;
