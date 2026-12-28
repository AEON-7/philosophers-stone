// THE SHELVES: everything that was kept, on forty-eight places in three racks, and on four plinths patterns of the house to begin from.  A shelf
// is one draw: the far forms of its things are put together into one mesh whenever something is added or rests.  Every thing stands enlarged by a
// round factor, and its plate says by which.  Nobody's thing is made up here: when nothing was kept, the shelves are empty and say so.
import { THREE } from '../common.js';
import { hitProxy } from '../../place.js';
import { readGLB, weld, shaded, box, boxOf } from './make/mesh.js';
import { lookOf } from './make/looks.js';
import { madeMaterial, dress, factor, ratio, handOf, LOOK } from './things.js';

LOOK['edge-owner'] = [0xf0b850, 0.35, 0.4, 0]; LOOK['edge-agent'] = [0x8a5cf0, 0.45, 0.1, 0]; LOOK['edge-pattern'] = [0xc8ccda, 0.4, 0, 0]; LOOK.tile = [0xe4dfe6, 0.35, 0, 0];
const PER = 16, HOUSE = ['spool', 'box', 'knob', 'hook'], V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createShelves({ engine, st, q, put, racks, plinths, things, redraw }) {
  const mat = madeMaterial(), shapes = new Map(), hits = []; let list = [], half = null, state = 'asking', ctx = null, stamp = '', gone = false, bare = false, busy = false, again = false;
  // one sheet of plates for each rack, and one for the plinths: sixteen little brass plates on a canvas
  const sheet = (cells, w, h) => { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.ceil(cells.length / 4) * 128; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const g = new THREE.BufferGeometry(), p = [], uv = [], ix = [], rows = Math.ceil(cells.length / 4);
    cells.forEach(({ at, ry, lean = 0 }, i) => { const m = new THREE.Matrix4().makeRotationY(ry).multiply(new THREE.Matrix4().makeRotationX(lean)).setPosition(...at), b = p.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(...V(x * w / 2, y * h / 2, 0).applyMatrix4(m).toArray()); uv.push((i % 4 + (x + 1) / 2) / 4, 1 - (Math.floor(i / 4) + (1 - y) / 2) / rows); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: 0xc8c8c8, transparent: true, alphaTest: 0.5 })); o.renderOrder = 1; put(o); const x = c.getContext('2d');
    const write = texts => { x.clearRect(0, 0, c.width, c.height); texts.forEach((l, i) => { if (!l) return; const X = i % 4 * 256, Y = Math.floor(i / 4) * 128; x.fillStyle = '#3c2a12'; x.fillRect(X + 3, Y + 3, 250, 122); x.strokeStyle = l.edge; x.lineWidth = 5; x.strokeRect(X + 7, Y + 7, 242, 114); x.textAlign = 'center'; let s = 38; const fit = (text, size, y, color) => { s = size; do { x.font = `600 ${s}px "Cormorant Garamond", serif`; s -= 1; } while (s > 14 && x.measureText(text).width > 226); x.fillStyle = color; x.fillText(text, X + 128, Y + y); }; const words = l.title.split(' '); let a = l.title, b = ''; x.font = '600 34px "Cormorant Garamond", serif'; if (x.measureText(a).width > 226 && words.length > 1) { const k = Math.ceil(words.length / 2); a = words.slice(0, k).join(' '); b = words.slice(k).join(' '); } if (b) { fit(a, 34, 40, '#ffeec4'); fit(b, 34, 72, '#ffeec4'); } else fit(a, 36, 56, '#ffeec4'); fit(l.sub, 27, 104, '#dcb878'); }); t.needsUpdate = true; };
    write([]); return { write, o, t }; };
  const spots = racks.map(r => Array.from({ length: PER }, (_, i) => { const row = Math.floor(i / 4), order = [2, 1, 3, 0][row]; return { x: r.x - r.s * 0.02, y: r.boards[order], z: r.z + (r.s < 0 ? -1 : 1) * (1.95 - (i % 4) * 1.3), s: r.s, w: 0.98, d: 0.44, h: 0.50, rack: r }; })), house = plinths.map((p, i) => ({ x: p.x, y: p.y, z: p.z, s: 0, w: 0.80, d: 0.80, h: 0.72, id: HOUSE[i], south: p.z > -86 }));
  const sheets = spots.map(l => sheet(l.map(p => ({ at: [p.x - p.s * 0.30, p.y - 0.10, p.z], ry: -p.s * Math.PI / 2 })), 0.34, 0.17)), front = sheet(house.map(p => ({ at: [p.x, 0.42, p.z + (p.south ? 0.468 : -0.468)], ry: p.south ? 0 : Math.PI })), 0.62, 0.31);
  const empty = () => { const m = new THREE.Mesh(dress(new Float32Array(9), new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 'plain'), mat); m.receiveShadow = true; m.castShadow = true; m.renderOrder = 1; put(m); return m; }, meshes = racks.map(empty), stands = empty();

  /** The far form of a thing, read once and kept as points for drawing. */
  async function shape(url) { if (!shapes.has(url)) shapes.set(url, (async () => { const r = await fetch(url, { credentials: 'same-origin' }); if (!r.ok) throw new Error(String(r.status)); const parts = readGLB(await r.arrayBuffer()).map(weld), b = boxOf(parts); return { size: b.size, mid: b.lo.map((v, i) => (v + b.hi[i]) / 2), parts: parts.map(m => ({ ...shaded(m), look: lookOf(m.look), box: box(m) })) }; })().catch(e => { shapes.delete(url); throw e; })); return shapes.get(url); }
  /** Where a thing stands on its place: lifted onto its edge when it is flat, turned to the room, enlarged by a round factor. */
  function stood(s, spot) {
    const [sx, sy, sz] = s.size, flat = sz < 0.45 * Math.min(sx, sy), lean = flat ? 1.25 : 0, turn = spot.s ? 0.42 : 0.35, C = Math.cos(turn), D = Math.sin(turn), deep = flat ? sy * Math.cos(lean) + sz : sy, w = sx * C + deep * D, h = flat ? sy * Math.sin(lean) + sz * Math.cos(lean) : sz, d = sx * D + deep * C, f = Math.min(factor(w, spot.w * 0.84), factor(h, spot.h * 0.92), factor(d, spot.d * 0.96));
    const ry = turn + (spot.s ? -spot.s * Math.PI / 2 : spot.south ? 0 : Math.PI); return { f, m: new THREE.Matrix4().makeRotationY(ry).setPosition(spot.x, spot.y + 0.014 + h * f / 2000, spot.z).multiply(new THREE.Matrix4().makeRotationX(lean - Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(f / 1000, f / 1000, f / 1000)).multiply(new THREE.Matrix4().makeTranslation(...s.mid.map(v => -v))) };
  }
  const slab = (w, h, d, x, y, z, ry, look) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.rotateY(ry); g.translate(x, y, z); return dress(g.attributes.position.array, g.attributes.normal.array, look); };
  /** Everything on one rack as one mesh. */
  function join(mesh, pieces) {
    const n = pieces.reduce((k, g) => k + g.attributes.position.count, 0), o = new THREE.BufferGeometry(); for (const [k] of [['position'], ['normal'], ['color'], ['aLook']]) { const a = new Float32Array(Math.max(9, n * 3)); let at = 0; for (const g of pieces) { a.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, 3)); } mesh.geometry.dispose(); mesh.geometry = o; pieces.forEach(g => g.dispose());
  }
  function laid(s, spot, edge) { const { f, m } = stood(s, spot), nm = new THREE.Matrix3().getNormalMatrix(m), out = [], v = V(0, 0, 0); for (const p of s.parts) { const a = new Float32Array(p.position.length), b = new Float32Array(p.normal.length); for (let i = 0; i < a.length; i += 3) { v.fromArray(p.position, i).applyMatrix4(m).toArray(a, i); v.fromArray(p.normal, i).applyMatrix3(nm).normalize().toArray(b, i); } out.push(dress(a, b, p.look)); }
    const ry = spot.s ? -spot.s * Math.PI / 2 : 0, w = spot.w * 0.86, d = spot.d * 0.96; out.push(slab(w, 0.014, d, spot.x, spot.y + 0.007, spot.z, ry, 'tile'), slab(w + 0.012, 0.006, d + 0.012, spot.x, spot.y + 0.006, spot.z, ry, edge)); return { f, out }; }

  async function build() {
    if (busy) { again = true; return; } busy = true;
    try {
      const on = list.filter(d => !d.rest), taken = new Map(), rest = []; for (const d of on) if (Number.isInteger(d.place) && d.place < 48 && !taken.has(d.place)) taken.set(d.place, d); else rest.push(d); rest.sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0)); for (let i = 0; i < 48 && rest.length; i++) if (!taken.has(i)) taken.set(i, rest.shift());
      const next = racks.map(() => ({ pieces: [], text: [], hits: [] })); await Promise.all([...taken].map(async ([i, d]) => { const r = Math.floor(i / PER), spot = spots[r][i % PER]; let s; try { s = await shape(`/x/workshop/${d.id}/v${d.version}/far.glb`); } catch (e) { next[r].text[i % PER] = { title: d.title, sub: 'its shape cannot be read', edge: '#e04030' }; return; } const { f, out } = laid(s, spot, d.hand === 'agent' ? 'edge-agent' : 'edge-owner'); next[r].pieces.push(...out); next[r].text[i % PER] = { title: d.title, sub: ratio(f), edge: d.hand === 'agent' ? '#9a6cff' : '#f0c060' }; next[r].hits.push({ d, spot, f }); }));
      if (gone) return; for (const h of hits.splice(0)) { h.parent?.remove(h); h.geometry.dispose(); const k = half?.interactables.indexOf(h) ?? -1; if (k > -1) half.interactables.splice(k, 1); }
      next.forEach((n, r) => { join(meshes[r], n.pieces); sheets[r].write(n.text); for (const { d, spot, f } of n.hits) touch({ kind: 'object', id: d.id, title: d.title, sub: `${handOf(d, things.nameOf) || 'Shown to guests'} · ${ratio(f)}`, focus: { pos: [spot.x - spot.s * 1.25, spot.y + 0.42, spot.z], look: [spot.x, spot.y + 0.22, spot.z], fov: 46 }, open: () => things.open?.('shelf', d.id), data: {} }, spot); }); redraw();
    } finally { busy = false; if (again && !gone) { again = false; build(); } }
  }
  function touch(it, spot) { const p = hitProxy(it, { w: spot.s ? spot.d : spot.w, h: spot.h, d: spot.w, pos: [spot.x, spot.y + spot.h / 2, spot.z] }); p.updateMatrixWorld(true); st.scene.add(p); if (half) half.interactables.push(p); hits.push(p); return p; }
  async function patterns() {
    const pieces = [], text = []; await Promise.all(house.map(async (p, i) => { try { const s = await shape(`/assets/workshop/${p.id}/far.glb`), f = await (await fetch(`/assets/workshop/${p.id}/facts.json`)).json(), r = laid(s, p, 'edge-pattern'); pieces.push(...r.out); text[i] = { title: f.title, sub: `pattern · ${ratio(r.f)}`, edge: '#c8ccda' }; const h = touch({ kind: 'object', id: 'pattern-' + p.id, title: f.title, sub: 'a pattern of the house', focus: { pos: [p.x + 0.25, 1.62, p.z + (p.south ? 1.7 : -1.7)], look: [p.x, 1.15, p.z], fov: 48 }, open: () => things.open?.('patterns', p.id), data: {} }, { ...p, w: 1.0, d: 1.0 }); hits.splice(hits.indexOf(h), 1); } catch (e) { /* a pattern that cannot be read leaves its plinth bare */ } }));
    bare = !text.some(Boolean); if (!gone && !bare) { join(stands, pieces); front.write(text); redraw(); }
  }

  const S = {
    get list() { return list; }, get state() { return state; }, maker: null, yours: false, on: null,
    async begin(c, h) { ctx = c; half = h; try { const p = await c.once?.('personas', () => c.api.personas()); const names = new Map((p || []).map(x => [x.persona, x.display_name || x.persona])); things.nameOf = id => names.get(id) || id; } catch (e) { /* names are a nicety */ } await Promise.all([patterns(), S.ask().catch(() => {})]); },      // while the house is away the room stands all the same, and asks again
    /** Read the shelves again; what stands there is built anew only when something changed. */
    async ask() { const d = await ctx.api.x.workshop(); if (gone || (!d && state === 'read')) return null; state = d ? 'read' : 'away'; S.maker = d?.maker || null; S.yours = !!d?.yours; list = d?.things || []; const now = JSON.stringify(list.map(x => [x.id, x.version, x.title, x.place, x.pin, x.rest])); if (now !== stamp) { stamp = now; await build(); } if (bare) { bare = false; patterns(); } S.on?.(); return d; },
    /** What the card of a rack says. */
    say(id) { const r = racks.findIndex(x => x.id === id), n = list.filter(d => !d.rest).length; if (state === 'asking') return 'One moment: the shelves are being read.'; if (state === 'away') return 'The Temple does not answer just now; the shelves will be asked for again.'; if (!n) return 'Nothing has been made here yet.'; const here = hits.filter(h => /^th-/.test(h.userData.interact.id) && Math.abs(h.position.x - racks[r].x) < 1 && Math.abs(h.position.z - racks[r].z) < 3).length; return `${here ? here : 'None'} of ${n} ${n === 1 ? 'thing' : 'things'} kept stand${here === 1 ? 's' : ''} here.`; },
    update(t, dt) { wait -= dt; if (wait < 0 && ctx) { wait = state === 'read' ? 20 : 6; if (typeof document === 'undefined' || !document.hidden) S.ask().catch(() => {}); } },
    dispose() { gone = true; for (const m of [...meshes, stands]) m.geometry.dispose(); for (const s of [...sheets, front]) { s.t.dispose(); s.o.material.dispose(); s.o.geometry.dispose(); } mat.dispose(); },
  };
  let wait = 6; return S;                                                          // no answer may only be a slow machine or a house that is being renewed: it asks on, for who is here has the Workshop
}
