// THE VAULT ON THE SHELVES (docs/LIBRARY.md): every note in the vault of this world is a book here, and so is what was kept in it.  Loaded only where the server says so (the switch `library`).
//   const V = createVault(ctx, engine, { uniforms })      uniforms: those books.js reads the printed spines from (titleUniforms there)
//   V.touch      the four boxes one can click: they lie before the shelves nearest to one's eyes        V.stops      what the table, the desk and the shelves say now
//   V.update(t, dt, camera)   V.show('book/<id>')   V.open(id)   V.leave()   V.dispose()
// Titles stand on the spines of the nearest cases only: each of these has a picture of its own, drawn when one comes near.  From further off a book is a book.
import { THREE } from '../common.js';
import { hitProxy } from '../../place.js';
import { cases, spines, first, under, stand, CASE, COLS, ROWS } from './shelf-rules.js';
import { createReader } from '../../../ui/reader.js';

const CW = 64, CH = 320, NEAR = 11, FONT = '"Cormorant Garamond", "EB Garamond", Georgia, serif';

export function createVault(ctx, engine, { uniforms, count = 4 }) {
  const api = ctx.api.x.library, ui = ctx.hud.ui, P = cases(), empty = { books: [], byId: new Map(), at: new Map(), cases: [], who: [], version: '' }; Object.assign(uniforms, { cols: COLS, rows: ROWS }); let lib = empty, gone = false, loading = null;
  const nameOf = w => w === '*' ? 'Your notes' : w[0] === '*' ? w.slice(1).replace(/[-_]+/g, ' ').replace(/^\p{L}/u, c => c.toUpperCase()) : ui.personaName(w);

  /* ------------------------------------------------------------------ what stands where */
  function take(d) {
    const byId = new Map(), at = new Map(), books = d.books.map(b => ({ id: b[0], title: b[1], who: d.who[b[2]], kind: d.kinds[b[3]], case: b[4], n: b[5], at: b[6], set: b[7] < 0 ? '' : d.sets[b[7]], vol: b[8], part: b[9] }));
    for (const b of books) { byId.set(b.id, b); let c = at.get(b.case); if (!c) at.set(b.case, c = []); c[b.n] = b; }
    const was = lib; lib = { books, byId, at, cases: d.cases.map(([w, sort]) => ({ who: d.who[w], sort })), who: d.who, version: d.version, vault: d.vault };
    for (const s of slots) if (s.c >= 0) s.stale = true; chosen = -1; reader?.fresh();
    if (was !== empty) { const add = books.filter(b => !was.byId.has(b.id)); if (add.length) ctx.hud.toast(add.length === 1 ? `A new book stands in the library: “${add[0].title}”, on the shelves of ${nameOf(add[0].who)}.` : `${add.length} new books stand in the library.`); }
    return lib;
  }
  const load = () => (loading ||= api.all().then(d => (gone ? lib : take(d))).finally(() => { loading = null; }));
  let last = performance.now(); async function pulse() { last = performance.now(); try { const p = await api.pulse(); if (!gone && p.version !== lib.version) await load(); } catch (e) { /* next time */ } }

  /* ------------------------------------------------------------------ the printed spines */
  const slots = Array.from({ length: count }, (_, k) => {
    const cv = document.createElement('canvas'); cv.width = COLS * CW; cv.height = ROWS * CH; const tex = new THREE.CanvasTexture(cv); tex.format = THREE.RGFormat; tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4; tex.name = 'spines ' + k;
    uniforms.uSpines[k].value = tex; const box = hitProxy({ kind: 'shelf', id: 'vault-' + k, title: '' }, { w: 1, h: 1, d: 1 }); box.name = 'vault case'; box.visible = false; return { k, cv, g: cv.getContext('2d', { alpha: false }), tex, box, c: -1, p: null, tag: null, stale: false };
  });
  const cut = (g, t, w) => { if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  function lines(g, text, w) {
    g.font = `600 27px ${FONT}`; if (g.measureText(text).width <= w) return [27, [text]]; g.font = `600 22px ${FONT}`;
    const ws = text.split(/\s+/); let a = ''; while (ws.length && g.measureText(a ? a + ' ' + ws[0] : ws[0]).width <= w) a = a ? a + ' ' + ws.shift() : ws.shift(); if (!a) a = cut(g, ws.shift(), w); return [22, ws.length ? [a, cut(g, ws.join(' '), w)] : [a]];
  }
  function print(s) {
    const { g, cv, p } = s, here = lib.at.get(s.c) || [], S = spines(p); s.stale = false; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.textAlign = 'center'; g.textBaseline = 'middle';
    here.forEach((b, n) => {
      const q = S[n]; if (!q) return; const x = (q.i - first(p, q.row)) * CW, y = (ROWS - 1 - q.row) * CH, vol = b.vol >= 0 && b.set; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0f0'; g.fillRect(x, y, CW, CH); g.fillStyle = '#ff0';
      const across = 0.705 / q.wide, room = vol ? 190 : 232, mid = vol ? 142 : 160;        // a spine is narrower than its picture: the letters are drawn wider, and come out right
      g.setTransform(0, 1, -across, 0, x + CW / 2, y + mid); const [size, l] = lines(g, vol ? b.set : b.title, room); l.forEach((t, k) => g.fillText(t, 0, (k - (l.length - 1) / 2) * size * 0.98));
      if (vol) { g.setTransform(across, 0, 0, 1, x + CW / 2, y + 266); g.font = `600 25px ${FONT}`; g.fillText(String(b.vol), 0, 0); }
    });
    g.setTransform(1, 0, 0, 1, 0, 0); s.tex.needsUpdate = true;
  }
  /** What a case holds, in a few words, for the plaque over it. */
  function holds(c) {
    const l = (lib.at.get(c) || []).filter(Boolean); if (!l.length) return 'room for what comes'; const by = new Map(); for (const b of l) { const k = b.set || (b.part || b.kind).replace(/[-_]+/g, ' '); let v = by.get(k); if (!v) by.set(k, v = []); v.push(b); }
    const say = [...by].sort((a, b) => b[1].length - a[1].length).slice(0, 2).map(([k, v]) => { const n = v.map(b => b.vol).filter(x => x >= 0); return v[0].set ? `${k.length > 34 ? k.slice(0, 33).trimEnd() + '…' : k}${n.length > 1 ? ` ${Math.min(...n)}–${Math.max(...n)}` : ''}` : k; }); return say.join(' · ');
  }
  function give(s, c) {
    s.tag?.remove(); s.tag = null; s.c = c; uniforms.uCase.value[s.k].w = 0; s.box.visible = false; if (c < 0) return; const p = s.p = P[c]; print(s);
    uniforms.uCase.value[s.k].set(p.at[0], p.y, p.at[2], p.half); uniforms.uCaseU.value[s.k] = p.u0;
    s.box.position.set(p.at[0] + p.n[0] * 0.02, p.y + 1.6, p.at[2] + p.n[1] * 0.02); s.box.rotation.y = Math.atan2(p.n[0], p.n[1]); s.box.scale.set(p.half * 2, 3.2, 0.08); s.box.updateMatrixWorld(true); s.box.visible = true;
    const w = lib.cases[c]; if (w && ctx.labels) s.tag = ctx.labels.add({ pos: [p.at[0] + p.n[0] * 0.3, p.y + 3.5, p.at[2] + p.n[1] * 0.3], text: nameOf(w.who), sub: holds(c), kind: 'plaque', far: 13, priority: 2, sight: false });
  }
  let chosen = -1, rest = 0; const want = [];
  function choose(cam) {                                                                    // the cases nearest to him, on his own floor; what he looks at comes before what lies behind him
    const e = cam.position, fx = -cam.matrixWorld.elements[8], fz = -cam.matrixWorld.elements[10]; want.length = 0;
    for (let c = 0; c < Math.min(P.length, lib.cases.length); c++) { const p = P[c], dx = p.at[0] - e.x, dz = p.at[2] - e.z, dy = e.y - p.y; if (dy < -0.6 || dy > 3.6) continue; const d = Math.hypot(dx, dz); if (d < NEAR) want.push([d + (dx * fx + dz * fz < 0 ? 7 : 0) + (dx * p.n[0] + dz * p.n[1] > 0 ? 9 : 0), c]); }
    want.sort((a, b) => a[0] - b[0]); const keep = new Set(want.slice(0, count).map(w => w[1]));
    for (const s of slots) if (s.c >= 0 && !keep.has(s.c)) { give(s, -1); } for (const s of slots) if (s.c >= 0) keep.delete(s.c);
    const free = slots.find(s => s.c < 0), next = [...keep][0]; if (free && next !== undefined) { give(free, next); return true; } const old = slots.find(s => s.c >= 0 && s.stale); if (old) { give(old, old.c); return true; } return false;       // one picture at a time
  }

  /* ------------------------------------------------------------------ the hand on a spine */
  const things = new Map(), ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), view = engine.renderer.domElement, U = uniforms.uMark.value; let held = null, warm = null;
  function meet(s, origin, dir) { const g = s.c >= 0 && under(s.p, [origin.x, origin.y, origin.z], [dir.x, dir.y, dir.z]); if (!g) return null; const n = spines(s.p).findIndex(q => q.i === g.i && q.row === g.row); return { ...g, s, book: n >= 0 && n < CASE ? (lib.at.get(s.c) || [])[n] || null : null }; }
  function best(origin, dir) { let b = null; for (const s of slots) { const g = meet(s, origin, dir); if (g && (!b || g.dist < b.dist)) b = g; } return b; }
  const thing = (b, s) => { const k = b ? b.id : 'case-' + s.c; let t = things.get(k); if (!t) things.set(k, t = { kind: 'shelf', id: 'vault-' + k, title: b ? b.title : nameOf(lib.cases[s.c]?.who || '*'), sub: b ? (b.set && b.vol >= 0 ? `${b.set}, ${b.vol}` : `${nameOf(b.who)}, ${b.kind.replace(/[-_]+/g, ' ')}`) : 'not written yet', verb: b ? 'open the book' : 'step closer', act: hit => pressed(hit) }); return t; };
  function pressed(hit) { const cam = engine.camera, d = hit.point.clone().sub(cam.position).normalize(), g = best(cam.position, d); if (g?.book) open(g.book.id); else if (g) ctx.nav.focus(stand(g.s.p), null); }
  for (const s of slots) s.box.userData.interact = thing(null, { c: -1 });
  function moved(e) {
    if (e.pointerType === 'touch' || e.target !== view) { warm = null; return; } ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, engine.camera);
    const g = best(ray.ray.origin, ray.ray.direction); warm = g?.book ? g : null; if (g) g.s.box.userData.interact = thing(g.book, g.s);
  }
  window.addEventListener('pointermove', moved, true);
  const placeOf = b => { const p = b && P[b.case], s = p && spines(p)[b.n]; return s ? [p, s] : null; };
  function light(dt) {                                                                      // the open book, else the one under the hand, stands in a warm light
    const b = held && placeOf(held), s = b && slots.find(s => s.c === held.case), w = s ? [s.k, b[1].row, b[1].i] : warm && warm.s.c >= 0 ? [warm.s.k, warm.row, warm.i] : null;
    if (w && (U.x !== w[0] || U.y !== w[1] || U.z !== w[2])) U.set(...w, 0); U.w += ((w ? (s ? 1 : 0.55) : 0) - U.w) * Math.min(1, dt * 7);
  }

  /* ------------------------------------------------------------------ opening one */
  let reader = null; const read = () => (reader ||= createReader(ctx, { api, lib: () => lib, nameOf, onOpen: id => { held = lib.byId.get(id) || null; address(id); walk(id); }, onShelf: id => walk(id, true), onClose: () => { held = null; address(''); } }));
  const here = () => /^#\/library\/hall/.test(location.hash), address = id => { if (here()) history.replaceState(null, '', '#/library/hall' + (id ? '/book/' + id : '')); };
  /** To the shelf where it stands.  He is not moved when it is under his eyes already. */
  function walk(id, sure = false) {
    const at = placeOf(lib.byId.get(id)); if (!at || !here()) { if (sure) ctx.hud.toast('It has no place on a shelf yet.'); return; } const r = reader?.isOpen && innerWidth > 760 ? reader.el.getBoundingClientRect().width + 14 : 0, v = stand(...at, r / innerWidth, innerWidth / innerHeight), s = ctx.nav.state;
    if (sure || Math.hypot(v.pos[0] - s.x, v.pos[2] - s.z) > 1.2 || Math.abs(v.pos[1] - 1.65 - s.y) > 1.5) ctx.nav.focus(v, null);
  }
  async function open(id) { if (!lib.version) await load().catch(() => 0); if (!gone) read().open(id); }
  const catalogue = async () => { if (!lib.version) await load().catch(() => 0); if (!gone) read().catalogue(); }, lastRead = () => ui.ls.get('empyrean-library-last', '');
  const ready = load().then(() => { if (!gone && !lib.books.length) ctx.hud.toast('No book stands here yet. The first one writes itself when you talk with somebody.'); }).catch(() => ctx.hud.toast('The vault cannot be read just now; the books stay closed.'));

  /** Two neighbours on the ground floor, the fullest there are: this is what `shelves` shows. */
  function pair() {
    const full = c => (lib.at.get(c) || []).filter(Boolean).length; let best = 0, most = -1; for (let c = 0; c + 1 < P.length && P[c + 1].k === 0; c++) { const n = Math.min(full(c), full(c + 1)); if (n > most && Math.hypot(P[c].at[0] - P[c + 1].at[0], P[c].at[2] - P[c + 1].at[2]) < 4) { most = n; best = c; } }
    const [p, q] = [P[best], P[best + 1]], m = [(p.at[0] + q.at[0]) / 2, (p.at[2] + q.at[2]) / 2], d = Math.hypot(...m), k = (d - 4.4) / d; return { at: [m[0], 4.6, m[1]], size: [0.8, 0.5, 0.8], focus: { pos: [m[0] * k, 1.65, m[1] * k], look: [m[0], 1.9, m[1]], fov: 60 } };      // its own box hangs over them, out of the way of the hand
  }
  const total = () => lib.books.length.toLocaleString('en-US'), late = () => performance.now() - last > 45000 && !document.hidden;
  return {
    ready: Promise.race([ready, new Promise(r => setTimeout(r, 2500))]), touch: slots.map(s => s.box), get lib() { return lib; }, get slots() { return slots; }, get reader() { return reader; }, open, catalogue, load,
    get stops() { return {
      table: { open: catalogue, now: () => ({ note: lib.books.length ? `The catalogue: ${total()} ${lib.books.length === 1 ? 'book' : 'books'}, by shelf and by kind, with a search through every page.` : 'The catalogue is still empty. Open it: it says how the first book comes to be.' }), note: 'The catalogue of the library.' },
      'open-book': { open: () => (lastRead() ? open(lastRead()) : catalogue()), note: 'The book you read last lies open here.' },
      shelves: { title: 'The shelves of your vault', ...pair(), note: lib.books.length ? 'Every book with a title on its spine is one of your notes, or something that was kept in this world: click it and it opens. Those without a title are not written yet.' : 'These shelves wait for your books. Those without a title are not written yet: a talk, a stone or a note of yours will stand here.' },
      'reading-place': { note: 'Sit down; the lamp is lit. The book you open stays with you.' },
    }; },
    show(id) { const m = /^book\/([0-9a-f]{12})$/.exec(id); if (m) { open(m[1]); return true; } if (id === 'catalogue') { catalogue(); return true; } return false; },
    update(t, dt, cam) { if (gone) return; light(dt); if ((rest -= dt) <= 0 && lib.version) rest = choose(cam) ? 0.06 : 0.3; if (late()) pulse(); },
    leave() { reader?.close(); for (const s of slots) give(s, -1); },
    dispose() { gone = true; window.removeEventListener('pointermove', moved, true); reader?.dispose(); for (const s of slots) { s.tag?.remove(); s.tex.dispose(); } },
  };
}
