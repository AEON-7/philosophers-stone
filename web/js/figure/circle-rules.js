// Who stands where and who looks at whom in a talk of several: plain arithmetic, no three.js, no page (tests/js/circle-figures.test.mjs).
const D = Math.PI / 180, SHOULDER = 0.42, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** The part of his picture that no leaf covers, as angles to his left (+) and right (-) of the line he looks along: { left, right } in radians.  w, h: the page; leaf: { left, right, top } of the panel; half: tan of half his picture's width. */
export function freePart({ w, leaf, half }) {
  const at = x => Math.atan((0.5 - x / w) * 2 * half); let a = 0.04 * w, b = 0.96 * w;
  if (leaf && w > 700 && leaf.right - leaf.left > 60 && leaf.left > w * 0.3) b = leaf.left - 0.01 * w; return { left: at(a), right: at(b) };
}
/** How far one stands before another in his picture: 0 side by side, 1 one right behind the other.  l: [{ b: angle, s: half his width as an angle }] */
const hidden = l => { let m = 0; for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) m = Math.max(m, 1 - Math.abs(l[i].b - l[j].b) / ((l[i].s + l[j].s) * 0.8)); return Math.max(0, m); };
/** How far he may step back to see so many of them. */
export const farthest = (n, free) => Math.min(6, (free.left - free.right < 34 * D ? 5 : 4) + Math.max(0, n - 2) * 0.55);
/** Where he stands to see all of them in the free part: the nearest such spot on his own side of them.  people: [{ x, z }], him: { x, z }, stand(x, z): can one stand there, and is nothing between?
 *  -> { x, z, yaw } (yaw 0 looks to -Z), or null when there is none within `most` metres; of three and more he is given the spot from which he sees most of them, when no spot shows them all. */
export function groupView({ people, him, free, stand = () => true, least = 1.9, most = 4 }) {
  const c = people.reduce((s, p) => ({ x: s.x + p.x / people.length, z: s.z + p.z / people.length }), { x: 0, z: 0 }), a0 = Math.atan2(him.x - c.x, him.z - c.z), d0 = Math.hypot(him.x - c.x, him.z - c.z), wide = free.left - free.right, many = people.length > 2; let best = null;
  for (const turn of [0, 15, -15, 30, -30, 50, -50, 75, -75]) for (let d = Math.max(least, Math.min(d0, most)); d <= most + 1e-6; d += 0.15) {
    const a = a0 + turn * D, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; let lo = Infinity, hi = -Infinity, near = Infinity; const each = [], mid = Math.atan2(-(c.x - x), -(c.z - z));
    for (const p of people) { const r = Math.hypot(p.x - x, p.z - z), b = wrap(Math.atan2(-(p.x - x), -(p.z - z)) - mid), s = Math.asin(Math.min(1, SHOULDER / Math.max(r, 0.5))); near = Math.min(near, r); each.push({ b, s }); lo = Math.min(lo, b - s); hi = Math.max(hi, b + s); }
    const over = hi - lo - wide; if (near < least - 0.4 || (over > 0 && !many) || !stand(x, z)) continue;
    const cost = Math.hypot(x - him.x, z - him.z) * 0.6 + Math.abs(turn) * 0.01 + (d > 3.2 ? (d - 3.2) * 0.25 : 0) + hidden(each) * 4 + (over > 0 ? 1.5 + over * 6 : 0); if (!best || cost < best.cost) best = { x, z, yaw: wrap(mid + (lo + hi) / 2 - (free.left + free.right) / 2), cost }; if (!many || (over <= 0 && hidden(each) < 0.05)) break;
  }
  return best && { x: best.x, z: best.z, yaw: best.yaw };
}
/** Does he see each of them whole in the free part from where he is, and nobody behind another? */
export const seesAll = ({ people, him, free }) => { const l = []; return people.every(p => { const r = Math.hypot(p.x - him.x, p.z - him.z), a = wrap(Math.atan2(-(p.x - him.x), -(p.z - him.z)) - him.yaw), s = Math.asin(Math.min(1, SHOULDER * 0.8 / Math.max(r, 0.5))); return l.push({ b: a, s: s / 0.8 }) && r > 1.2 && a + s <= free.left + 0.03 && a - s >= free.right - 0.03; }) && hidden(l) < 0.25; };

/** Where one more comes to stand: at arm's length beside somebody who is there already, as near to him as that one, so that a glance takes in both.  stand(x, z): is there room, and is the way from him free?
 *  -> { x, z, deg (to his left +, off the line he looks along), d } or null: then wherever somebody stands who is called. */
export function besideIn({ him, others, free, stand = () => true }) {
  const from = (x, z) => ({ d: Math.hypot(x - him.x, z - him.z), a: wrap(Math.atan2(-(x - him.x), -(z - him.z)) - him.yaw) }), mid = (free.left + free.right) / 2, list = [];
  for (const o of others) { const q = from(o.x, o.z); if (q.d > 5) continue; for (const r of [1.3, 1.15, 1.5, 1.75, 2.05]) for (let k = 0; k < 24; k++) {
    const x = o.x + Math.sin(k * 15 * D) * r, z = o.z + Math.cos(k * 15 * D) * r, p = from(x, z); if (p.d < 1.9 || p.d > (others.length > 2 ? 5 : 4) || others.some(n => Math.hypot(n.x - x, n.z - z) < 1.1)) continue;
    const s = v => Math.asin(Math.min(1, SHOULDER / Math.max(v, 0.5))), out = Math.max(0, p.a + s(p.d) - free.left, free.right - (p.a - s(p.d)));
    list.push({ x, z, deg: p.a / D, d: p.d, cost: out * 2.2 + hidden([{ b: p.a, s: s(p.d) }, ...others.map(n => { const m = from(n.x, n.z); return { b: m.a, s: s(m.d) }; })]) * 4 + Math.abs(p.d - q.d) * (others.length > 2 ? 0.45 : 0.9) + Math.abs(r - 1.3) * 0.8 + Math.abs(p.a - mid) * 0.15 });
  } }
  list.sort((a, b) => a.cost - b.cost); const c = list.find(c => stand(c.x, c.z)); return c ? { x: c.x, z: c.z, deg: c.deg, d: c.d } : null;
}

/** Whose eyes go where (pure).  speaking: who is heard, or null; next: who is about to answer; to: 'him', 'another', or a persona; all: who is there in person; t: seconds of this line.
 *  -> { p: persona | null }   null: at him, as the figure does by itself.  Whoever speaks looks at the one meant, and now and then at him; the others look at whoever speaks. */
export function eyes({ speaking, next = null, to = null, all, t = 0, was = null }) {
  const out = {}, there = p => p && all.includes(p);
  for (const p of all) {
    if (speaking && p !== speaking) out[p] = there(speaking) ? speaking : null;            // (a voice without a body has no place: then they look at him)
    else if (speaking === p) { const whom = there(to) ? to : to === 'another' ? (there(was) && was !== p ? was : all.find(q => q !== p) || null) : null; out[p] = whom && t % 9 < 6 ? whom : null; }
    else out[p] = next && next !== p && there(next) ? next : null;
  }
  return out;
}
