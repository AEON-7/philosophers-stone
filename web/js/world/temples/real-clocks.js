// THE CLOCKS OF THE HOUSE: one for each machine.  From the middle a bead of light runs to every clock and back, and it takes as long as that machine really took to answer,
// slowed so many times that an eye can follow.  The truth is the Network's (/api/realm/network), asked again every half minute.
import { THREE, V, bez, chain, lerp, mesh, merge, prep, spin, TAU } from './parts.js';
import { askAgain, seen, thing } from './lay.js';
import { readHouse } from './real-lamps.js';

export const SLOWED = 200, C = 299792.458;                                        // so many times slower than it was; kilometres of light in a second
/** What an answer of `ms` thousandths of a second means, in words.  Pure. */
export function lightWay(ms) {
  if (!Number.isFinite(ms)) return null; const km = C * ms / 1000, n = Math.round(ms);
  return { km, words: ms < 1 ? 'It answered in less than a thousandth of a second. Light goes 300 kilometres in one.' : `It answered after ${n === 1 ? 'one thousandth' : n + ' thousandths'} of a second. In that time light goes ${Math.round(km).toLocaleString('en-GB')} kilometres${km > 40075 ? ', once round the Earth and more' : km > 12742 ? ', more than the Earth is thick' : ''}.` };
}
export async function set(T, P, card) {
  const { ctx, S, FX } = T, ask = () => ctx.api.network(); let house = readHouse(await Promise.resolve(ask()).catch(() => null)); const n = Math.min(house.lamps.length, P.clocks.length), g = new THREE.Group(); T.kept.add(g);
  const said = () => (house.said ? `${house.lamps.filter(l => l.on).length} of ${house.lamps.length} clocks go` : 'the house does not say how its machines are'), look = { pos: [0, P.FL + 1.65, 11.4], look: [0, P.FL + 2.6, 0], fov: 68 };
  T.pois.push({ id: 'clocks', title: card.title, kind: 'place', pos: [0, 10], focus: look }); T.routes.clocks = () => ctx.nav.focus(look);
  if (!n) { thing(T, { id: 'clocks-none', title: card.title, sub: said(), at: P.clocks[0].at, focus: seen(T, P.clocks[0].at, [0, 0], 2.4), note: 'No clock stands here, because this world gave no list of its services just now. ' + card.says, poi: false }); return; }
  const white = [], gold = [], hands = [], beads = [], its = [], Y = 2.15;
  for (let i = 0; i < n; i++) {
    const { at: [x, y, z], a } = P.clocks[i], rot = Math.atan2(-Math.cos(a), -Math.sin(a)), put = (l, o, yy = 0, zz = 0) => { o.translate(0, 0, zz); o.rotateY(rot); o.translate(x, y + yy, z); l.push(prep(o)); };
    put(white, spin(chain(bez([0.30, 0], [0.30, 0.07], [0.10, 0.10], [0.07, 0.24]), v => [lerp(0.07, 0.05, v), lerp(0.24, Y - 0.42, v)]), { segs: 20, nv: 14 })); put(white, new THREE.CylinderGeometry(0.46, 0.46, 0.13, 48).rotateX(Math.PI / 2), Y); put(gold, new THREE.TorusGeometry(0.47, 0.032, 8, 64), Y); put(gold, new THREE.TorusGeometry(0.40, 0.008, 5, 48), Y, 0.07);
    for (let k = 0; k < 12; k++) { const b = new THREE.BoxGeometry(k % 3 ? 0.010 : 0.022, k % 3 ? 0.045 : 0.075, 0.012); b.translate(0, 0.345, 0.07); b.rotateZ(-k / 12 * TAU); put(gold, b, Y); }
    const h = new THREE.Group(); h.position.set(x + Math.sin(rot) * 0.078, y + Y, z + Math.cos(rot) * 0.078); h.rotation.y = rot; const arm = (l, w, d) => { const b = prep(new THREE.BoxGeometry(w, l, 0.008)); b.translate(0, l / 2 - 0.05, d); return mesh(b, S.get('gold', {}), { cast: false }); }, big = arm(0.36, 0.014, 0.012), small = arm(0.24, 0.026, 0.004); h.add(big, small, mesh(prep(new THREE.SphereGeometry(0.024, 12, 8)), S.get('gold', {}), { cast: false })); g.add(h); hands.push({ big, small, t: i * 3.1 });
    const bead = FX.glow({ color: 0xffe0a8, size: 0.42, intensity: 1 }); g.add(bead); beads.push({ o: bead, from: V(x * 0.08, y + 2.6, z * 0.08), to: V(x, y + Y, z), t: i * 0.37 }); T.colliders.push({ type: 'circle', x, z, r: 0.34 });
    its.push(thing(T, { id: 'clock-' + house.lamps[i].id, title: house.lamps[i].name, sub: '', at: [x, y, z], size: [1.0, 2.7, 0.7], say: 2.85, far: 12, route: false, focus: seen(T, [x, y, z], [0, 0], 2.0, 1.75, Y - 0.05, 46), card: ({ h: el, btn, parts, acts }) => { const m = house.lamps[i]; parts.length = 0; parts.push(el('p', { class: 'lede', text: !m || !m.on ? 'This clock has stopped: the service does not answer.' : m.sealed ? 'This clock goes. Its name and its work are for the owner only.' : m.ms === 0 ? 'This is the clock one stands beside: the house itself. Its answer has no way to go.' : lightWay(m.ms)?.words || 'This clock goes; how long its answer took, the house does not say.' })); if (m?.role) parts.push(el('p', { text: 'What it does here: ' + m.role + '.' })); parts.push(el('p', { text: card.says })); acts.push(btn('Who answers, and where', () => ctx.go('#/begin'), 'primary')); } }));
  }
  g.add(mesh(merge(white), S.get('pearl', { color: 0xf6f1ea, vein: 0.25 })), mesh(merge(gold), S.get('gold', {}), { cast: false })); const tag = T.label({ pos: [0, P.FL + 5.0, 6.4], text: card.title, sub: said(), kind: 'title', far: 24 });
  const show = () => { for (let i = 0; i < n; i++) { const m = house.lamps[i], it = its[i]; it.title = m ? m.name : 'A clock without a task'; it.sub = !m || !m.on ? 'stands still' : Number.isFinite(m.ms) ? (m.ms < 1 ? 'answers at once' : `answers in ${Math.round(m.ms)} ms`) : 'goes'; it.tag?.set?.(it.title, it.sub); } tag?.set?.(card.title, said()); };
  show(); askAgain(T, ask, a => { const h = readHouse(a); if (h.said) { house = h; show(); } }, 30);
  T.updaters.push((t, dt) => { for (let i = 0; i < n; i++) {
    const m = house.lamps[i], h = hands[i], b = beads[i], on = !!m?.on; if (on) h.t += dt * (0.35 + (m.work || 0)); h.big.rotation.z = -h.t * TAU / 12; h.small.rotation.z = -h.t * TAU / 144;
    const way = on && m.ms > 0 ? Math.min(12, Math.max(0.25, m.ms / 1000 * SLOWED)) : 0; b.o.visible = way > 0; if (!way) continue; b.t += dt; const u = (b.t % (way + 1.6)) / way, k = u >= 1 ? -1 : 1 - Math.abs(2 * u - 1); b.o.visible = k >= 0; if (k >= 0) { b.o.position.lerpVectors(b.from, b.to, k); b.o.position.y += Math.sin(k * Math.PI) * 0.35; }
  } });
}
