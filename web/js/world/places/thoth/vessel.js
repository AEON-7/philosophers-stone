// THE BOAT AS A WAY TO TRAVEL.  A floor that moves is the hard part, and the answer here is that it does not: everybody on board stands, walks, talks and is clicked in the numbers of the
// berth where the boat last lay (`parked`), exactly as on any other floor.  Only while a picture is drawn (and while the place reckons its water, its mirror and its sky) are the eye, the
// people and the boat set down together where the boat really is, by one stiff matrix, and put back right after: begin() and end().  So nothing on board can slide, tremble or fall
// behind, and nobody needs to know how to ride.  Under way only the deck is a floor (walk.only), so nobody steps off.
//
//   const V = createVessel(ctx);                       one for the visit, handed to createPlace as `vessel`, and to the halves that have a berth
//   const dock = V.dock('river', { S, walk, q, sun });  -> { boat, stops, uniforms, flames }: a half's own copy of the boat; the half puts dock.boat.group into its scene
//   V.sail('sphinx' | 'drift')   V.stop()  V.on()  V.back()  V.arrive()         V.aboard   V.away   V.seatFor(persona)
import { THREE } from '../common.js';
import { createFerry, BERTHS, meantBy, orderIn, KNOWN } from './ferry.js';
import { buildBarque, DECK, PLACES, HIS, HIS_OF_SIX, SEAT, GANG } from './barque.js';
import { merge, place as put, box, cyl } from './parts.js';
import { hands } from './things.js';
import { SIGHTS } from './sights.js';

const WAIT = 12, FAR = 130, GATHER = 20000;
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
/** From the boat's own frame to the land, for a boat that lies at b: [x, z]. */
export const toLand = (b, x, z) => { const c = Math.cos(b.turn), n = Math.sin(b.turn); return [b.x + x * c + z * n, b.z - x * n + z * c]; };
export const toBoat = (b, x, z) => { const c = Math.cos(b.turn), n = Math.sin(b.turn), dx = x - b.x, dz = z - b.z; return [dx * c - dz * n, dx * n + dz * c]; };

export function createVessel(ctx, { most = 6 } = {}) {
  const { engine, nav } = ctx, calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, F = createFerry({ at: 'landing', calm });
  const docks = {}, heard = {}, offs = []; const sea = { v: 0, bend: 0, open: 0, row: -1, riding: false, strokes: 0 }; let left = null, leftAt = -9, place = null, card = null, gone = false, parked = 'landing', want = null, waited = 0, shown = '', told = new Set(), said = 0, wayUp = 0, time = 0, seats = new Map(), lift = 0;
  const emit = (n, a) => { for (const f of heard[n] || []) { try { f(a); } catch (e) { console.error(e); } } }, half = () => place?.half, dock = () => docks[half()];
  const riding = () => F.state === 'away', B = () => BERTHS[parked];

  // ---------------------------------------------------------------- one stiff matrix
  const T = new THREE.Matrix4(), P = new THREE.Matrix4(), M = new THREE.Matrix4(), qM = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q0 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), eyeP = new THREE.Vector3(), eyeR = new THREE.Euler();
  let deep = 0; const held = [];
  function reckon() {
    const o = F.pose, k = calm ? 0 : lift, bob = k * (0.016 * Math.sin(time * 0.83) + 0.007 * Math.sin(time * 1.31 + 1)), roll = k * (0.0052 * Math.sin(time * 0.61) - 0.030 * o.bend * Math.min(1, o.v / 4)), nod = k * 0.0026 * Math.sin(time * 0.47 + 2);
    T.compose(v.set(o.x, bob, o.z), q0.setFromEuler(e.set(roll, o.turn, nod)), one); P.compose(v.set(B().x, 0, B().z), q0.setFromEuler(e.set(0, B().turn, 0)), one).invert(); M.multiplyMatrices(T, P); qM.setFromRotationMatrix(M);
  }
  function carry(o) { o.position.applyMatrix4(M); o.quaternion.premultiply(qM); }
  function onBoard() { const l = ctx.summon?.bodies?.() || [], out = []; for (const c of l) { if (!c.body) continue; const p = c.body.at(), [x, z] = toBoat(B(), p.x, p.z); if (Math.abs(x) < 6 && Math.abs(z) < 1.7) { out.push(...c.body.roots); if (c.glow?.visible) out.push(c.glow); } } return out; }
  // (Given back as the three angles they had, never as a quaternion: beyond a quarter turn three.js reads that back as (180, 180 - y, 180), and whoever then sets only
  // rotation.y, as every figure does, stands mirrored in every second picture.)
  const around = {
    carry,
    begin() { if (deep++ || !riding()) return; const c = engine.camera; eyeP.copy(c.position); eyeR.copy(c.rotation); carry(c); c.updateMatrixWorld(true); held.length = 0; for (const o of [...onBoard(), nav.marker]) { if (!o || !o.parent) continue; held.push([o, o.position.clone(), o.rotation.clone()]); carry(o); o.updateMatrixWorld(true); } around.set = true; },
    end() { if (--deep || !around.set) return; around.set = false; const c = engine.camera; c.position.copy(eyeP); c.rotation.copy(eyeR); c.updateMatrixWorld(true); for (const [o, p, r] of held) { o.position.copy(p); o.rotation.copy(r); o.updateMatrixWorld(true); } held.length = 0; },
  };

  // ---------------------------------------------------------------- what of it is a floor just now
  function lay() {
    for (const [h, d] of Object.entries(docks)) { for (const [k, b] of Object.entries(d.berths)) { const here = parked === k, at = here && F.state === 'berth' && !want?.off; b.deck.on = here; for (const c of b.solids) c.on = here; for (const f of b.plank) f.on = at; } d.walk.only(h === half() && riding() ? [d.berths[parked]?.deck].filter(Boolean) : null); d.walk.changed(); }
  }
  const local = () => { const s = nav.state; return toBoat(B(), s.x, s.z); }, within = () => { const s = nav.state; if (half() !== BERTHS[parked].half) return false; const [x, z] = local(); return x > DECK.x0 - 0.9 && x < DECK.x1 + 0.6 && Math.abs(z) < DECK.w + 0.25 && s.foot > DECK.y - 0.2 && s.foot < DECK.y + 0.4; };
  let aboard = false;

  // ---------------------------------------------------------------- casting off, coming in
  function sail(goal) {
    if (riding()) { if (F.asked && goal === F.to) { F.on(); return true; } return false; } if (goal !== 'drift' && (!BERTHS[goal] || goal === F.at)) return false;
    want = { goal, t: 0, off: false }; if (!aboard) board(); emit('change'); preload(goal); return true;
  }
  function board() { const d = dock(); if (!d) return; const [x, z] = toLand(B(), ...his()), s = nav.state, near = Math.hypot(s.x - x, s.z - z) < 26 && d.walk.plan([s.x, s.z, s.foot], [x, z, DECK.y]); if (near && !ctx.shot) { nav.walkTo([x, z, DECK.y]); facing = true; } else step(); }
  const his = () => (company().length > 4 ? HIS_OF_SIX : HIS);
  /** On the deck at once, under a short veil: he was too far off to walk. */
  async function step() {
    const [x, z] = toLand(B(), ...his()), b = B(), look = B().turn - Math.PI / 2; await engine.fadeTo(1, { color: veil(), seconds: 0.35 }); if (gone) return; nav.place([x, z], look, 0.03, DECK.y); aboard = true; for (const c of ctx.summon?.bodies?.() || []) { const q = seatFor(c.persona); if (q) c.seat(q, yawAt(q)); } engine.fadeTo(0, { color: veil(), seconds: 0.6 });
  }
  const yawAt = q => { const s = nav.state; return Math.atan2(s.x - q.x, s.z - q.z); }, veil = () => (half() === 'river' ? [0.09, 0.06, 0.05] : [0.30, 0.26, 0.24]);
  function castOff() { want.off = true; want.t = 0; lay(); card?.close(); if (nav.focused && !String(nav.focused.id || '').startsWith('barque')) nav.release(); told = new Set(); emit('off'); ahead(); }
  /** He looks ahead as the boat puts off, turned there gently; whatever he does himself ends it. */
  function ahead(lying) {
    if (nav.mode !== 'pilgrim' || nav.focused || nav.carried || ctx.shot) return; const to = B().turn - Math.PI / 2; let t = 0;
    nav.carry({ left() {}, step(dt, s) { t += dt; const d = wrap(to - s.yaw); if (s.idle < 0.4 || t > 5 || !lying && !riding() && !want || Math.abs(d) < 0.02) { nav.carry(null); return null; } const w = Math.sign(d) * Math.min(Math.abs(d) * 1.1, 0.75) * Math.min(1, t * 1.6); return { x: s.x, z: s.z, y: s.y, yaw: s.yaw + w * dt, pitch: s.pitch + (0.03 - s.pitch) * Math.min(1, dt * 1.2) }; } });
  }
  function away() { const g = want.goal; want = null; if (!F.go(g)) { lay(); return; } engine.around = around; lay(); tags(false); emit('change'); }
  function tags(on) { const h = place.active(); if (h) for (const t of h.tags) t.label?.show?.(on || String(t.of || '').startsWith('barque')); boatTags(); }
  function boatTags() { const h = place?.active(); if (h) for (const t of h.tags) if (String(t.of || '').startsWith('barque')) t.label?.show?.(!riding() && berthOf(t.of) === parked); }
  const berthOf = id => { const d = dock(); if (!d) return null; for (const [k, b] of Object.entries(d.berths)) if (b.ids.includes(id)) return k; return null; };
  /** The boat lies at another berth than the one all on board were counted from: they and their numbers are moved over, all by the same. */
  function moor(k) {
    if (k === parked) return; const a = BERTHS[parked], b = BERTHS[k], turn = wrap(b.turn - a.turn), l = (ctx.summon?.bodies?.() || []).filter(c => c.body).map(c => { const p = c.body.at(); return [c, toBoat(a, p.x, p.z), c.body.yaw, p.y]; }), on = aboard; if (nav.focused) nav.release(); parked = k; lay(); if (!on) return;
    nav.shift([a.x, a.z], [b.x, b.z], turn); for (const [c, [x, z], yaw, y] of l) if (Math.abs(x) < 6 && Math.abs(z) < 1.7) { const p = toLand(b, x, z); c.seat({ x: p[0], z: p[1], y }, yaw + turn); }
  }
  function came() { const k = F.at; moor(k); engine.around = null; lay(); tags(true); boatTags(); emit('came', k); ctx.hud?.toast?.(k === 'landing' ? 'The boat lies at the landing stage again.' : k === 'sphinx' ? 'The white shore. The Sphinx lies before you; the plank is out.' : 'The Great Pyramid. The plank is out.'); emit('change'); try { history.replaceState(null, '', place.addr(half())); } catch (er) { /* a test without an address */ } }

  // ---------------------------------------------------------------- everybody's place on the deck
  function seatFor(persona) {
    if (!(aboard || riding()) || half() !== BERTHS[parked].half) return null; let i = seats.get(persona); if (i === undefined) { const free = PLACES.findIndex((_, n) => ![...seats.values()].includes(n)); if (free < 0) return null; seats.set(persona, i = free); }
    const [x, z] = toLand(B(), ...PLACES[i]); return { x, z, y: DECK.y };
  }
  /** Where somebody on board looks who is not being spoken with: for a while over the water, then at him again.  A yaw, or null: at him. */
  function gaze(persona) { const i = seats.get(persona); if (i === undefined || !riding()) return null; if (((time + i * 7.3) % 26) < 9) return null; const [x, z] = toLand({ x: 0, z: 0, turn: B().turn }, 1, (PLACES[i][1] > 0 ? 1 : -1) * 0.45); return Math.atan2(x, z); }
  function company() { return (ctx.summon?.bodies?.() || []).filter(c => c.state !== 'leaving' && c.state !== 'gone'); }
  const stands = c => { const q = seatFor(c.persona), p = c.body && c.body.at(); return !q || (p && Math.hypot(p.x - q.x, p.z - q.z) < 0.9); };

  // ---------------------------------------------------------------- the other half of the way
  let asked = null; const preload = goal => { const h = BERTHS[goal]?.half; if (h && h !== half() && !asked) asked = import('./' + (h === 'shore' ? 'shore' : 'river') + '.js').catch(() => null); };

  const V = {
    F, get aboard() { return aboard || riding(); }, get away() { return riding(); }, /* also in the dark of an "at once", when the way is over already */ get carries() { return riding() || landed; }, get parked() { return parked; }, get wants() { return want?.goal || null; }, get bound() { return want?.goal || (riding() ? (F.drifting ? 'drift' : F.to) : null); }, on: (n, f) => { (heard[n] ||= []).push(f); },
    /** How she goes, for the ear (sound.js) and for the two oars: speed, bend, how far the sail is set, and where in their stroke the oars are, 0..1, or -1. */
    sea, get pose() { return F.pose; },
    get card() { return card; }, set card(c) { card = c; }, get place() { return place; }, most, seatFor, gaze, sail, board, crew: () => [...seats.keys()],
    halt() { if (want && !want.off) { want = null; emit('change'); return true; } const r = F.stop(); emit('change'); return r; }, goOn() { const r = F.on(); emit('change'); return r; }, turnBack() { const r = F.back(); emit('change'); return r; },
    async arrive() { if (!riding() || F.cross) return false; emit('change'); await engine.fadeTo(1, { color: veil(), seconds: 0.5 }); if (gone) return false; const to = F.to, h = BERTHS[to].half; if (h === half()) { F.arrive(); came(); await engine.ready(2); engine.fadeTo(0, { color: veil(), seconds: 0.9 }); return true; } skip = true; place.go(h, ''); return true; },
    /** A sentence he wrote or said.  -> what was understood, in words */
    hear(text, m = meantBy(text, riding())) { if (!m) return KNOWN; if (m.go) { if (riding()) return m.go === F.to ? `We are on the way to ${BERTHS[F.to].say}.` : `We are under way to ${BERTHS[F.to]?.say || 'nowhere'}. Say "turn back", or choose again when we lie at a landing.`; if (m.go === F.at) return `We are there: ${BERTHS[m.go].say}.`; return sail(m.go) ? (m.go === 'drift' ? 'We let it drift.' : `To ${BERTHS[m.go].say}.`) : 'That way is not open.'; }
      return m.do === 'stop' ? (V.halt(), 'We hold still here.') : m.do === 'on' ? (V.goOn(), 'We go on.') : m.do === 'back' ? (V.turnBack() ? 'We turn round where there is room.' : 'From here we go on.') : (V.arrive(), 'At once.'); },
    /** His words in a talk with whoever is with him: an order to the boat, where it can carry it out, is carried out.  -> what it does, in words, or null: they are words like others. */
    takes(text) { if (!docks[half()] || nav.mode === 'oracle' || F.cross) return null; const m = orderIn(text, riding()); if (!m || (m.go && !riding() && (m.go === F.at || !BERTHS[m.go] && m.go !== 'drift'))) return null; if (m.go && riding() && m.go !== F.to) return null; return V.hear('', m); },
    /** For whoever tells the personas where they are. */
    get word() { return riding() ? (F.drifting ? 'drift' : F.to) : aboard ? 'lies' : ''; },
    /** True seconds to the berth, or null. */
    get left() { return left; },
    get tells() { if (riding()) return `on board Thoth's barque, ${F.drifting ? 'drifting on the river' : 'under way to ' + BERTHS[F.to].say}${F.stopped ? ', which stands still on the water' : ''}`; return aboard ? `on the deck of Thoth's barque at ${B().say || BERTHS[parked].say}` : null; },

    // ---- what a half with a berth takes
    dock(h, { S, walk, q, sun, root }) {
      const boat = buildBarque(engine, S, { q, uTime: S.uniforms.uTime, sun }), u = { uBoat: { value: new THREE.Vector4(0, -1e4, 1, 0) }, uWay: { value: new THREE.Vector4(0, 0, 0, 0) } }, d = docks[h] = { walk, boat, uniforms: u, berths: {}, stops: [], planks: {} };
      for (const [k, b] of Object.entries(BERTHS)) {
        if (b.half !== h) continue;      // (all of it is a floor while the place is raised and tried; lay() says afterwards which berth has the boat)
        const poly = l => ({ poly: l.map(([x, z]) => toLand(b, x, z)) }), s = b.side, g = GANG, name = 'barque-' + k, out = s * g.out, deck = walk.floor(poly([[DECK.x0, -DECK.w], [DECK.x1, -DECK.w], [DECK.x1, DECK.w], [DECK.x0, DECK.w]]), DECK.y, { name }), quay = b.quay ?? 0.45;
        const ramp = walk.floor(poly([[g.x - g.w / 2, s * 1.42], [g.x + g.w / 2, s * 1.42], [g.x + g.w / 2, out], [g.x - g.w / 2, out]]), (x, z) => { const a = Math.abs(toBoat(b, x, z)[1]); return a < g.side ? g.top : quay + 0.02 + (g.top - quay - 0.02) * Math.min(1, Math.max(0, (g.out - a) / (g.out - g.side))); }, { name: name + '-plank', head: false }), step_ = walk.floor(poly([[g.x - g.w / 2, s * 1.0], [g.x + g.w / 2, s * 1.0], [g.x + g.w / 2, s * 1.44], [g.x - g.w / 2, s * 1.44]]), DECK.y + 0.26, { name: name + '-step' });
        const post = (x, z, r, y1 = 3) => { const p = toLand(b, x, z); return walk.post({ x: p[0], z: p[1], r, y0: 0, y1 }); }, seat = toLand(b, -4.25, 0), solids = [post(-1.25, 0, 0.16), post(4.42, 0, 0.14), ...[-4.75, -2.15].flatMap(x => [-1.16, 1.16].map(z => post(x, z, 0.05))), walk.box({ x: seat[0], z: seat[1], w: 0.72, d: 1.9, ry: b.turn, y0: 0, y1: 1.2 })];
        const pose = (x, y, z, lx, ly, lz) => { const a = toLand(b, x, z), c = toLand(b, lx, lz); return { pos: [a[0], y, a[1]], look: [c[0], ly, c[1]] }; }, chart = toLand(b, 4.35, 0), sit = toLand(b, ...SEAT);
        d.berths[k] = { deck, plank: [ramp, step_], solids, ids: [name, name + '-seat'] };
        d.stops.push({ id: name, title: 'The barque', sub: 'choose a stop', note: `The great reed barque of the river. ${most === 6 ? 'It has room for you and six.' : 'It has room for you and four on this machine.'} Choose where it carries you on the chart, say it, or let it drift.`, at: [chart[0], 1.5, chart[1]], size: [1.3, 1.5, 1.3], lift: 1.2, listed: k !== 'pyramid', now: () => ({ verb: 'click to choose where it goes' }), open: () => card?.open(), focus: { ...pose(3.25, DECK.y + 1.62, 0.0, 7.2, 1.05, 0), fov: 62 } },
          { id: name + '-seat', title: 'The seat under the canopy', seat: true, label: false, listed: false, note: 'Sit down and let the river go by.', at: [sit[0], 1.0, sit[1]], size: [1.2, 1.1, 1.9], focus: { pos: [toLand(b, -4.2, 0)[0], DECK.y, toLand(b, -4.2, 0)[1]], look: pose(0, 0, 0, 4, 2.6, 0).look, fov: 62 }, up: [...toLand(b, -3.3, 0), DECK.y] });
        // the plank itself: it lies over the side while the boat lies there, and is drawn in onto the landing when it casts off
        const wood = boat.wood, G = new THREE.Group(); G.matrixAutoUpdate = false; root.add(G); const L = 2.12, Z = -s, parts = [put(box(g.w, 0.06, L), [0, -0.03, Z * L / 2])]; for (let i = 0; i < 6; i++) parts.push(put(box(g.w - 0.08, 0.035, 0.05), [0, 0.03, Z * (0.2 + i * 0.35)])); for (const x of [-1, 1]) parts.push(put(box(0.05, 0.10, L), [x * (g.w / 2 - 0.02), -0.05, Z * L / 2])); hands(S, G).mesh(merge(parts), wood, { cast: false, soft: true });
        const base = new THREE.Matrix4().makeRotationY(b.turn).setPosition(b.x, 0, b.z), tilt = Math.atan2(g.top - quay - 0.02, g.out - g.side) * s, mL = new THREE.Matrix4(), qL = new THREE.Quaternion(), eL = new THREE.Euler();
        d.planks[k] = w => { const u = w * w * (3 - 2 * w); mL.compose(new THREE.Vector3(g.x, quay + 0.045 + 0.10 * Math.sin(Math.PI * u), s * (g.out + 2.2 * u)), qL.setFromEuler(eL.set(tilt * (1 - u), 0, 0)), one); G.matrix.multiplyMatrices(base, mL); G.updateMatrixWorld(true); }; d.planks[k](1); d.drawn = d.drawn || {}; d.drawn[k] = 1;
      }
      d.gang = (at, w, lying) => { for (const k of Object.keys(d.planks)) { const to = k === at && lying ? w : 1; if (Math.abs(d.drawn[k] - to) > 1e-4) d.planks[k](d.drawn[k] = to); } };
      return d;
    },

    // ---- place.js asks
    bind(p) { place = p; }, raised(h) { h.land = new Set(h.interactables); }, freed(n) { docks[n]?.boat && delete docks[n]; },
    touchable(h) { const d = docks[h.name]; return h.interactables.filter(o => { const id = o.userData.interact?.id || ''; if (String(id).startsWith('barque')) { const b = d && d.berths[parked]; return !!b && b.ids.includes(id); } return !riding() || !h.land?.has(o); }); },
    get veil() { return veil(); }, get dark() { return skip ? 0.3 : 1.5; }, get light() { return skip ? 0.9 : 2.2; },
    waiting() { const s = document.querySelector('.veil-sub'), t = document.querySelector('.veil-title'); if (t) t.textContent = 'In the mist'; if (s) s.textContent = BERTHS[F.to].half === 'shore' ? 'The morning is being made ready…' : 'The night of the river is being made ready…'; },
    startIn(next) { if (!riding()) return null; const s = nav.state, [x, z] = local(), a = BERTHS[parked], to = BERTHS[F.to], p = toLand(to, x, z); parked = F.to; return { pos: p, y: s.foot, yaw: s.yaw + wrap(to.turn - a.turn), pitch: s.pitch }; },
    entered(n, h) {
      old = new Set((ctx.summon?.bodies?.() || []).map(c => c.body).filter(Boolean));
      const d = docks[n]; if (!riding()) { engine.around = null; aboard = false; seats.clear(); want = null; if (d && !(BERTHS[F.at].half === n)) { const k = nearest(n); F.lie(k); parked = k; } else if (d) parked = F.at; }
      lay(); if (d) { reckon(); d.boat.set(riding() ? 1 : 0, riding() ? 0.8 : 0); d.boat.group.matrix.copy(T); d.boat.group.updateMatrixWorld(true); } if (skip) { skip = false; F.arrive(); parked = F.at; engine.around = null; lay(); landed = true; }
    },
    /** Under the mist, until everybody who came along stands at their own place in the new half, all of them and not still coming out of the air: the veil lifts on them.  (Not those of the old half: as this begins, summon.js has not yet
     *  noticed that the half has changed, and all of them still are "here".)  Whoever is not ready by then appears at their place a little later. */
    async gathered() {
      const t0 = performance.now(), sm = engine.renderer.shadowMap, away = [], full = b => (b.live?.figure || b).fade >= 0.99, there = c => c.body && !old.has(c.body) && c.state !== 'asked' && stands(c) && full(c.body); if (company().every(there)) return;
      for (const o of place.active()?.scene.children || []) { let lit = false; o.traverse(x => { lit ||= x.isLight; }); if (o.visible && !lit) { o.visible = false; away.push(o); } }      // (in the dark the land is not drawn: their bodies get ready in half the time)
      try { while (!gone && performance.now() - t0 < GATHER && !company().every(there)) { engine.poke(); await new Promise(r => setTimeout(r, 60)); } } finally { for (const o of away) o.visible = true; if (!sm.autoUpdate) sm.needsUpdate = true; }
      for (let i = 0; i < 2 && !gone; i++) { engine.poke(); await new Promise(r => requestAnimationFrame(r)); }      // (the first whole picture is drawn while it is still dark)
    },
    goesOn(failed) { if (failed && riding()) { F.arrive(); F.lie(nearest(half()) || 'landing'); parked = F.at; aboard = within(); engine.around = null; lay(); } if (riding()) { F.crossed(); tags(false); } else tags(true); if (landed) { landed = false; came(); } emit('change'); },
    /** An address that is meant for the boat.  true: seen to; [half, rest]: go there first; else null. */
    route(sub, name) {
      const m = /^sail(?:\/([a-z]+))?$/.exec(String(sub || '')); if (!m) { if (riding() && !String(sub || '').startsWith('barque')) { F.arrive(); F.lie(F.at); parked = F.at; aboard = false; engine.around = null; lay(); } return null; }
      if (!docks[name]) return ['river', sub]; try { history.replaceState(null, '', place.addr(name)); } catch (er) { /* */ } const g = m[1] || ''; if (riding()) return true; if (!g || !(BERTHS[g] || g === 'drift')) { board(); setTimeout(() => card?.open(), 600); return true; } if (!sail(g)) ctx.hud?.toast?.('The boat lies there already.'); return true;
    },
    begin: () => around.begin(), end: () => around.end(),

    update(t, dt, h) {
      time = t; const d = docks[half()]; if (!d) return; const was = aboard; aboard = riding() || (nav.mode !== 'oracle' && within()); if (facing && !nav.state.moving) { facing = false; if (aboard && !want) ahead(true); } if (was !== aboard) { if (!aboard) { seats.clear(); if (want && !want.off) want = null; } emit('change'); }
      if (F.state === 'berth' && !aboard && !want && d.berths) { const k = nearest(half()); if (k && k !== parked) { const s = nav.state; if (Math.hypot(s.x - B().x, s.z - B().z) > FAR && Math.hypot(s.x - BERTHS[k].x, s.z - BERTHS[k].z) > FAR) { F.lie(k); parked = k; lay(); boatTags(); } } }
      if (want) { want.t += dt; if (!want.off) { if (aboard && !(nav.state.moving && want.t < 16)) { const all = company().filter(c => seatFor(c.persona)); if (all.every(stands) || want.t > WAIT) { for (const c of all) if (!stands(c)) { const q = seatFor(c.persona); c.seat(q, yawAt(q), true); } castOff(); } } else if (want.t > 45) { want = null; emit('change'); } } else if (want.t > 1.5) away(); }
      const before = F.state; F.step(dt); if (before === 'away' && F.state === 'berth') came(); if (F.cross && !place.crossing && !gone) place.go(F.cross, '');
      const o = F.pose, lying = F.state === 'berth', last = riding() ? (Math.abs(t - leftAt) > 0.4 || left === null ? (leftAt = t, left = F.left) : left) : (left = null); lift += ((riding() ? (last !== null && last < 7 ? 0 : 1) : aboard ? 0 : 0.5) - lift) * (1 - Math.exp(-dt * (riding() ? 0.35 : 1.2))); reckon(); d.boat.group.matrix.copy(T); d.boat.group.matrixWorldNeedsUpdate = true; d.boat.group.updateMatrixWorld(true);
      const open = riding() && !F.asked && !(last !== null && last < 13) ? 1 : 0; { const pull = riding() && !F.asked && !F.cross && (o.v < 3.4 && F.legs[0] === F.course && o.s < 40 || (last !== null && last < 13 && last > 2)); sea.riding = riding(); sea.v = sea.riding ? o.v : 0; sea.bend = o.bend; sea.open = want?.off ? 0.35 : open; if (pull || sea.row > 0) { const r = Math.max(0, sea.row) + dt / 3.1; if (sea.row < 0 || (r >= 1 && pull)) sea.strokes++; sea.row = r < 1 ? r : pull ? r - 1 : -1; } }
      d.boat.update(t, dt, { row: calm ? -1 : sea.row, open: want?.off ? 0.35 : open, full: Math.min(1, 0.35 + o.v / 9), bend: o.bend, x: o.x, z: o.z });
      d.uniforms.uBoat.value.set(o.x, o.z, Math.cos(o.turn), Math.sin(o.turn)); d.uniforms.uWay.value.set(o.v, 1, 0, 0);
      wayUp += ((want?.off || riding() ? 1 : 0) - wayUp) * (1 - Math.exp(-dt * 2.6)); d.gang(parked, wayUp < 0.002 ? 0 : wayUp, lying || F.from === parked);
      if (riding() && t - said > 5) { for (const s of SIGHTS) if (s.half === half() && !told.has(s.id) && Math.hypot(s.at[0] - o.x, s.at[1] - o.z) < s.r) { told.add(s.id); said = t; emit('sight', s); break; } }
      card?.update?.(t, dt);
    },
    dispose() { gone = true; engine.around = null; card?.dispose?.(); card = null; for (const f of offs) f(); for (const k of Object.keys(docks)) delete docks[k]; },
  };
  let skip = false, landed = false, facing = false, old = new Set();      // old: the bodies they had in the half that is left
  const nearest = h => { let best = null, bd = 1e9; const s = nav.state; for (const [k, b] of Object.entries(BERTHS)) if (b.half === h) { const l = Math.hypot(b.x - s.x, b.z - s.z); if (l < bd) { bd = l; best = k; } } return best; };
  offs.push(nav.on('escape', () => { if (riding() && !F.asked) { V.halt(); ctx.hud?.toast?.('We hold still here. "Go on" on the card, or press B.'); } else if (want && !want.off) V.halt(); }), nav.on('grounded', () => { if (riding()) ctx.hud?.toast?.('Not while the boat is moving.'); }));
  return V;
}
