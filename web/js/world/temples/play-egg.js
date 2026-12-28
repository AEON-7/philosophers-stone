// THE EGG THAT STANDS: an egg of copper on a table of lapis.  Turn on the field and it begins to spin, staggers, and gets up on its end, as it does when the field under it
// turns fast enough; let the field go and it lies down again.  From here one may also ask the sky for one stroke, and count until the thunder comes.
import { THREE, V, mesh, box, cyl, place, prep, merge, lathe, Profile, TAU, clamp, smooth } from './lib.js';

const L = 0.30, B = 0.215;                                                       // half its length, half its width
/** How the egg is, `s` seconds after the field came on: { spin (turns a second), tilt (0 lying, 1 upright), sway }.  Pure. */
export function eggAt(s) { const spin = 5.2 * (1 - Math.exp(-s / 2.3)), tilt = smooth(3.4, 6.4, s), sway = 0.34 * smooth(1.4, 3.6, s) * (1 - smooth(5.0, 8.2, s)); return { spin, tilt, sway, stands: s > 7.6 }; }

export function set(T, P, card) {
  const { S, FX } = T, FL = P.FL, x = 5.9, z = 5.3, H = 0.98, g = new THREE.Group(); g.position.set(x, FL, z); T.building.add(g);
  const pearl = [lathe(new Profile(0.70, 0, 4).up(0.08).cyma(0.14, -0.20, true).to(0.30, 0.36).to(0.30, H - 0.34).cyma(0.18, 0.40).to(0.92, H - 0.10).to(0.92, H - 0.03).to(0.88, H - 0.03), 56)], lap = [lathe(new Profile(0.885, H - 0.05, 2).to(0.885, H).to(0, H), 64)], gold = [];
  for (const r of [0.30, 0.56, 0.80]) { const q = prep(new THREE.RingGeometry(r, r + 0.014, 64).rotateX(-Math.PI / 2)); q.translate(0, H + 0.002, 0); gold.push(q); } { const t = new THREE.TorusGeometry(0.905, 0.022, 8, 72); t.rotateX(Math.PI / 2); t.translate(0, H - 0.01, 0); gold.push(prep(t)); }
  const coil = []; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, c = cyl(0.055, 0.055, 0.30, 14); c.translate(Math.cos(a) * 0.42, H - 0.52, Math.sin(a) * 0.42); coil.push(c); } g.add(mesh(merge(pearl), S.get('pearl', {})), mesh(merge(lap), S.get('lapis', { roughness: 0.12 })), mesh(merge(gold), S.get('gold', {}), { cast: false }), mesh(merge(coil), T.copper || S.get('gold', { color: 0xc8683a }))); T.colliders.push({ type: 'circle', x, z, r: 1.02 });
  const eg = prep(new THREE.SphereGeometry(1, 48, 32)), p = eg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = B * (1 - 0.13 * y); p.setXYZ(i, p.getX(i) * k, y * L, p.getZ(i) * k); } eg.computeVertexNormals();
  const belt = []; for (const [y, r] of [[-0.05, 0.004], [0.05, 0.004]]) { const t = new THREE.TorusGeometry(B * (1 - 0.13 * y / L) * Math.sqrt(1 - (y / L) ** 2), r, 6, 48); t.rotateX(Math.PI / 2); t.translate(0, y, 0); belt.push(prep(t)); } for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, b = box(0.008, 0.09, 0.008); b.translate(Math.cos(a) * B * 1.0, -0.045, Math.sin(a) * B * 1.0); belt.push(b); }
  const egg = new THREE.Group(); egg.add(mesh(eg, S.get('gold', { color: 0xe08a52, roughness: 0.13 }), { cast: false }), mesh(merge(belt), S.get('gold', {}), { cast: false })); g.add(egg); const aura = FX.glow({ color: T.accent, size: 2.3, intensity: 0 }); aura.position.set(x, FL + H + 0.32, z); T.kept.add(aura);
  // four small worlds that the field also takes along
  const balls = [0, 1, 2, 3].map(k => { const b = mesh(prep(new THREE.SphereGeometry([0.05, 0.036, 0.044, 0.03][k], 18, 12)), S.get(k % 2 ? 'shell' : 'gold', {}), { cast: false }); g.add(b); return b; });
  const st = { on: false, s: 0, turn: 0, k: 0, up: false, walk: 0 }, drive = { k: 0 }; T.sounds.push({ kind: 'hum', level: 0.075, at: [x, FL + H, z], reach: 5, drive });
  const flip = () => { st.on = !st.on; if (st.on) { st.s = 0; st.up = false; } if (T.crown) T.crown.want = st.on ? 1 : 0.45; return st.on; }, said = () => (st.on ? (st.up ? 'It stands. It will stand as long as the field turns.' : 'The field turns; give it a moment.') : 'The egg lies on its side. It has never yet stood up by being asked.');
  const own = ({ h, btn, parts, acts }) => {
    parts.length = 0; const say = h('p', { class: 'lede', text: said() }), more = h('p', { text: card.says }); parts.push(say, more); let timer = 0; const watch = () => { clearInterval(timer); timer = setInterval(() => { if (!say.isConnected) { clearInterval(timer); return; } if (st.up) { say.textContent = said(); clearInterval(timer); } }, 300); }; if (st.on) watch();
    const b = btn(st.on ? 'Let the field go' : 'Turn on the field', () => { const on = flip(); b.lastChild.textContent = on ? 'Let the field go' : 'Turn on the field'; say.textContent = said(); watch(); }, 'primary'); acts.push(b);
    if (T.sky?.strike) acts.push(btn('Ask the sky for one stroke', () => { if (T.sky.calm) { say.textContent = 'The sky keeps still: this machine is set to show as little motion as possible.'; return; } const o = T.sky.strike(1); more.textContent = `It came down ${Math.round(o.far)} metres from here. Sound needs ${o.secs.toFixed(1)} seconds for that way: count, and see if the thunder agrees.`; }));
  };
  const focus = { pos: [x - 1.5, FL + 1.68, z + 1.9], look: [x, FL + H + 0.16, z], fov: 48 }; T.touch({ kind: 'object', id: 'egg', title: card.title, sub: 'turn on the field', focus, data: { note: card.says, card: own } }, { w: 2.0, h: 1.8, d: 2.0, pos: [x, FL + 0.9, z] }); T.pois.push({ id: 'egg', title: card.title, kind: 'object', pos: [x, z], focus }); T.label({ pos: [x, FL + 2.15, z], text: card.title, sub: 'turn on the field', kind: 'plaque', far: 15 });
  T.routes.egg = a => { ctxFocus(T, focus, 'egg'); if (a === 'on' && !st.on) flip(); }; T.egg = { flip, state: st };
  const qY = new THREE.Quaternion(), qT = new THREE.Quaternion(), qS = new THREE.Quaternion(), Yv = V(0, 1, 0), Xv = V(1, 0, 0);
  T.updaters.push((t, dt) => {
    st.k += ((st.on ? 1 : 0) - st.k) * Math.min(1, dt * 0.9); drive.k = st.k; if (st.on) st.s += dt; else st.s = Math.max(0, Math.min(st.s, 8.2) - dt * 1.7);
    const e = eggAt(st.s), w = e.spin * (st.on ? 1 : st.k); st.turn += w * TAU * dt * 0.62; st.walk += dt * w * 0.5; const stands = st.on && e.stands; if (stands && !st.up) { st.up = true; T.sounds.bell?.tone(396, 0.09, 3); }
    const lie = Math.PI / 2 * (1 - e.tilt), wob = e.sway * Math.sin(st.walk * 2.6), a = lie + wob * (0.35 + 0.65 * e.tilt) + (st.on ? 0 : 0.03 * Math.sin(t * 0.8) * (1 - e.tilt)), r = Math.sqrt((B * Math.sin(a)) ** 2 + (L * Math.cos(a)) ** 2), drift = 0.13 * smooth(0.6, 3, st.s) * (1 - e.tilt);
    qY.setFromAxisAngle(Yv, -st.turn * (1 - 0.75 * e.tilt)); qT.setFromAxisAngle(Xv, a); qS.setFromAxisAngle(Yv, -st.turn); egg.quaternion.copy(qY).multiply(qT).multiply(qS); egg.position.set(Math.cos(st.walk) * drift, H + r, Math.sin(st.walk) * drift);
    balls.forEach((b, k) => { const R = [0.72, 0.68, 0.76, 0.64][k], q = -st.walk * (0.8 + 0.23 * k) + k * 1.57; b.position.set(Math.cos(q) * R, H + [0.05, 0.036, 0.044, 0.03][k], Math.sin(q) * R); }); aura.material.color.copy(T.accent).multiplyScalar(0.30 * st.k * (0.85 + 0.15 * Math.sin(t * 13)));
  }); void clamp; void place;
}
const ctxFocus = (T, f, id) => T.ctx.nav.focus(f, T.interactables.map(o => o.userData.interact).find(i => i.id === id));
