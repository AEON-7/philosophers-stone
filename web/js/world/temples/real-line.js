// THE DIVIDED LINE: what a persona has thought, laid out by how far each thought has come.  Four pieces of one line, cut twice in the same measure, as he says it is
// to be cut: images, things, reasoning, insight.  On it stand the persona's own sparks and stones, the very ones the house keeps; nothing is made up, and where
// there is nothing the piece is bare and says so.  From here one takes a thought up again: the talk opens with the words laid ready, and nothing is sent.
import { THREE, V, mesh, box, cyl, place, prep, merge, lathe, Profile, goldWords, goldPlate, TAU } from './lib.js';
import { makeStone, makeSpark } from '../stones.js';
import { sayTo } from './index.js';

const PHI = (1 + Math.sqrt(5)) / 2;
export const PIECES = [
  { id: 'images', greek: 'ΕΙΚΑΣΙΑ', name: 'Images', what: 'What was glimpsed in talk and not yet looked at: the sparks of the quarry.', none: 'No spark waits in the quarry.', ask: c => `In our talk this came up: "${c}" It is only a glimpse so far. What is it a shadow of? Help me look at the thing itself.` },
  { id: 'things', greek: 'ΠΙΣΤΙΣ', name: 'Things', what: 'What was cut into a claim and can be pointed at, but has not been tried hard: raw and cut stones.', none: 'No claim has been cut and left untried.', ask: c => `You hold this: "${c}" What would have to be true for it to be true? Question me until we find where it gives way.` },
  { id: 'reasoning', greek: 'ΔΙΑΝΟΙΑ', name: 'Reasoning', what: 'What stood up to questions and follows from its grounds: the crystals.', none: 'No claim has stood up to questions yet.', ask: c => `"${c}" has stood up to questions. Which assumption does it still lean on that we have never examined?` },
  { id: 'insight', greek: 'ΝΟΗΣΙΣ', name: 'Insight', what: 'What holds from first principles, as far as anybody here can see: the radiant stones.', none: 'Nothing here has come so far. That is the honest state of the line, not a fault in it.', ask: c => `"${c}" is among the best things you have found. Show me, in three steps, what else follows from it.` },
];
const STEP = { ore: 1, cut: 1, crystal: 2, radiant: 3, transcendent: 3 };
/** Every thought of the persona that the house shows, in the four pieces.  Pure: tests/js/temples.test.mjs */
export function sortLine({ quarry = [], rooms = [], stone = null }) {
  const out = [[], [], [], []], seen = new Set(); for (const s of quarry) if (s && s.claim) out[0].push({ kind: 'spark', thing: s, claim: String(s.claim) });
  for (const s of [stone, ...rooms.flatMap(r => [r.altar_stone, ...(Array.isArray(r.niche_stones) ? r.niche_stones : [])])]) { const id = s && s.id; if (!s || !s.value || seen.has(id)) continue; seen.add(id); out[STEP[s.value.stage] ?? 1].push({ kind: 'stone', thing: s, claim: String(s.claim || '') }); }
  return out;
}
export function lengths(total) { const u = total / (1 + 2 * PHI + PHI * PHI); return [u, u * PHI, u * PHI, u * PHI * PHI]; }

export function set(T, P, card) {
  const { S, FX, name } = T, FL = P.FL, from = 13.4, to = -13.4, L = lengths(from - to), rows = sortLine(T.data), sealed = T.data.kept('quarry'), g = new THREE.Group(), gold = [], posts = []; T.kept.add(g); let z = from;
  const say = (words) => sayTo(T, words), short = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
  PIECES.forEach((p, k) => {
    const len = L[k], a = z, b = z - len, mid = (a + b) / 2, items = rows[k], shut = k === 0 && sealed; z = b;
    gold.push(place(box(0.09, 0.022, len - 0.12), [0, FL, mid])); gold.push(place(box(1.5, 0.022, 0.06), [0, FL, a])); if (k === 3) gold.push(place(box(1.5, 0.022, 0.06), [0, FL, b]));
    const pl = goldPlate(T, goldWords(p.greek, 512, 96, { size: 70, spread: 10 }), 1.5, 0.28, 0.8); pl.rotation.x = -Math.PI / 2; pl.position.set(-1.16, FL + 0.012, a - 0.42); g.add(pl);
    const card = o => { const { h, btn, parts, acts, canChat } = o; parts.length = 0; parts.push(h('p', { class: 'lede', text: p.what })); if (shut) parts.push(h('p', { text: 'What lies here is for the owner only.' })); else if (!items.length) parts.push(h('p', { text: p.none })); else parts.push(h('div', { class: 'section-h', text: items.length === 1 ? 'One thought stands here' : items.length + ' thoughts stand here' }), h('ol', { class: 'lineage' }, items.slice(0, 6).map(i => h('li', { text: short(i.claim, 150) }))));
      if (canChat) acts.push(btn(items.length ? 'Take the first one up' : 'Begin one with ' + name, () => say(items.length ? p.ask(short(items[0].claim, 400)) : 'I would like to think something through with you, from the first glimpse of it. May I tell you what I have noticed?'), 'primary')); };
    const focus = { pos: [0, FL + 1.65, a + 2.6], look: [0, FL + 0.5, mid], fov: 58 }, note = shut ? 'for the owner only' : items.length ? items.length + (items.length === 1 ? ' thought' : ' thoughts') : 'nothing here yet';
    T.touch({ kind: 'place', id: 'line-' + p.id, title: p.name, sub: note, focus, data: { note: p.what, card } }, { w: 2.6, h: 0.3, d: len - 0.2, pos: [0, FL + 0.12, mid] }); T.pois.push({ id: 'line-' + p.id, title: 'The Divided Line: ' + p.name, kind: 'place', pos: [0, mid], focus });
    T.label({ pos: [0, FL + 0.62, a - 0.5], text: p.name, sub: note, kind: 'plaque', far: 11 });
    // the thoughts themselves, on small posts by the line
    items.slice(0, Math.max(3, Math.floor(len / 0.95))).forEach((i, n) => {
      const side = n % 2 ? 1 : -1, px = side * 1.5, pz = a - 0.95 - n * Math.min(0.95, (len - 1.3) / Math.max(1, items.length - 1)); posts.push(V(px, FL, pz)); const s = i.kind === 'spark' ? makeSpark(T.ctx, i.thing, { hue: T.hue, scale: 0.42 }) : makeStone(T.ctx, i.thing, { hue: T.hue, scale: 0.32, sigil: false }), y = FL + 0.86 + s.radius * 1.15; s.object.position.set(px, y, pz); g.add(s.object); T.stones.push(s);
      const f = { pos: [px * 0.15, FL + 1.5, pz + 1.9], look: [px, y, pz], fov: 50 }, own = o => { const { h, btn, parts, acts, canChat } = o; parts.length = 0; parts.push(h('p', { class: 'lede', text: i.claim }), h('p', { text: `It stands among the ${p.name.toLowerCase()}. ${p.what}` })); if (canChat) acts.push(btn('Take it up with ' + name, () => say(p.ask(short(i.claim, 400))), 'primary')); };
      T.touch({ kind: 'object', id: 'line-' + p.id + '-' + n, title: 'A thought on the line', sub: p.name, focus: f, data: { card: own, note: i.claim } }, { w: 0.6, h: 1.5, d: 0.6, pos: [px, FL + 0.75, pz] }); T.colliders.push({ type: 'circle', x: px, z: pz, r: 0.22 });
    });
  });
  if (posts.length) { const p = lathe(new Profile(0.17, 0, 3).up(0.05).cavetto(0.06, -0.06).to(0.085, 0.70).ovolo(0.06, 0.05).to(0.15, 0.80).to(0, 0.80), 24), c = lathe(new Profile(0.155, 0.795, 2).up(0.03).to(0.0, 0.815), 24), M = posts.map(v => new THREE.Matrix4().makeTranslation(v.x, v.y, v.z)), I = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, M.length); M.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; g.add(m); }; I(p, S.get('pearl', {})); I(c, S.get('gold', {})); }
  g.add(mesh(merge(gold), S.get('gold', { roughness: 0.25 }), { cast: false })); T.routes.line = id => { const p = T.pois.find(o => o.id === 'line-' + (id || 'images')); if (p) T.ctx.nav.focus(p.focus); };
  T.label({ pos: [0, FL + 2.6, from + 0.6], text: card.title, sub: rows.reduce((n, l) => n + l.length, 0) + ' thoughts of ' + name + ' on it', kind: 'title', far: 24 }); void FX; void cyl; void prep; void TAU;
}
