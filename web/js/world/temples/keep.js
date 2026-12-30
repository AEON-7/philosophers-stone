// WHAT EVERY TEMPLE KEEPS, wherever it stands and whatever it looks like: the altar with the stone its persona values most, the persona beside it, a chapel for each
// room, the Reliquary, the Quarry, the threads between stones, the gate home.  The rules and words are those of the rotunda (sanctum.js); here a building says
// only WHERE each thing goes, and the things are set down there.
import { THREE } from '../../core/engine.js';
import { Profile, lathe, prep, merge, box, place, TAU } from '../../core/geo.js';
import { placePart, hitProxy, mulberry32, hashStr, toWorld } from '../place.js';
import { makeStone, makeShards, makeSpark } from '../stones.js';
import { chapelApse, motifDressing, rockGeo } from '../sanctum-parts.js';
import { createFace } from './face.js';
import { ROOMS } from './rooms.js';
import { nightPane } from './lib.js';
import { column, speechGlow } from './light.js';

const EYE = 1.65, cap = s => String(s || '').replace(/(^|[-_ ])(\w)/g, (m, a, b) => (a ? ' ' : '') + b.toUpperCase()).trim();
const WARM = new THREE.Color(1, 0.9, 0.7);

/** The rooms of a temple, with the two that every temple has: what chapels a building must find a place for. */
export function chapelList(data) {
  return [{ kind: 'reliquary', id: 'reliquary', title: 'The Reliquary', sub: 'shattered stones' }, { kind: 'quarry', id: 'quarry', title: 'The Quarry', sub: 'sparks and ore' },
    ...data.rooms.map((room, k) => ({ kind: 'room', id: String(room.id || 'room-' + k), room, title: room.name || cap(room.id) || 'Chapel', sub: room.discipline ? cap(room.discipline) : (room.motif || '') }))];
}

/** Put a stone (or shards, or a spark) into the world and remember where it is, for threads and addresses. */
export function setStone(T, s, parent, at, focus) {
  s.object.position.copy(at); parent.add(s.object); T.stones.push(s); parent.updateMatrixWorld(true);
  const wp = parent.localToWorld(at.clone()), interact = { ...s.interact, focus };
  T.touch(interact, { w: s.radius * 2.2, h: s.radius * 3.0, d: s.radius * 2.2, pos: [wp.x, wp.y, wp.z] });
  if (s.interact.id !== undefined && s.interact.id !== null) T.stoneAt.set(String(s.interact.id), { pos: wp, focus, interact });
  return wp;
}

/** o: { at: [x, y, z] (the floor it stands on), stand (metres in front), back: false (no steps: the building made its own), step: material, sign: from how far its sign is read, where the door is near and other signs hang there }  */
export function setAltar(T, { at: [x, y, z], stand = 5.6, steps = true, top = 0, sign = 0 }) {
  const { K, S, FX, data, name } = T, g = new THREE.Group(); g.name = 'altar'; g.position.set(x, y, z); T.building.add(g); let h = top;
  if (steps) { const st = K.steps({ radius: 2.3, count: 3, rise: 0.2, run: 0.36, inner: 0, wea: 0, stone: S.get('lapisfloor') }), sp = placePart(g, st, {}); T.grounds.push((px, pz) => (Math.hypot(px - x, pz - z) < 2.3 ? y + sp.ground(px - x, pz - z) : undefined)); h = 0.6; }
  placePart(g, K.plinth({ w: 1.25, h: 1.05, round: true, stone: 'alabaster' }), { y: h }); T.colliders.push({ type: 'circle', x, z, r: 0.95 });
  const band = lathe(new Profile(0.98, 0, 3).torus(0.12, 0.04).to(0.0, 0.12), 64); band.translate(0, h - 0.02, 0);
  const cr = new Profile(0.0, 0, 3); cr.to(0.42, 0).cyma(0.12, 0.08, true).up(0.03).to(0.26, 0.24).to(0, 0.2); const cradle = lathe(cr, 48); cradle.translate(0, h + 1.05, 0); g.add(K.mesh(merge([band, cradle]), 'gold'));
  const cup = y + h + 1.25, words = (data.sanctum && data.sanctum.name) || 'Central Sanctum', focus = { pos: [x, y + EYE, z + stand], look: [x, cup + 0.9, z], fov: 58 }, stone = data.stone; T.altarFocus = focus;
  if (stone) {
    const probe = makeStone(T.ctx, stone, { scale: 1.9, hue: T.hue, sigil: false }), rr = probe.radius, stage = probe.stage; probe.dispose();
    const sy = cup + rr * (stage === 'crystal' ? 1.4 : 1.1) + 0.1, s = makeStone(T.ctx, stone, { scale: 1.9, hue: T.hue, sigilY: cup + 0.03 - sy });
    focus.look = [x, sy, z]; setStone(T, s, T.kept, new THREE.Vector3(x, sy, z), { pos: [x, y + EYE, z + Math.min(stand - 1, 4.6 + s.radius * 2)], look: [x, sy + s.radius * 0.35, z], fov: 60 });
    T.label({ pos: [x, y + 0.9, z + 1.75], text: words, sub: 'the stone ' + name + ' values most', kind: 'plaque', far: sign || 14 });
  } else {
    const glow = FX.glow({ color: T.light, size: 1.4, intensity: 0.32 }); glow.position.set(x, cup + 0.25, z); T.kept.add(glow);
    T.label({ pos: [x, y + 0.9, z + 1.75], text: 'The altar awaits its first stone', sub: 'no stone has been set in the Temple of ' + name + ' yet', kind: 'plaque', far: sign || 16 });
    T.touch({ kind: 'altar', id: 'altar', title: 'The altar awaits its first stone', sub: words, data: { note: 'When ' + name + ' sets a first stone, it will rest here, ' + (T.where || 'in the light') + '.' }, focus }, { w: 1.6, h: 2.4, d: 1.6, pos: [x, y + 1.2, z], round: true });
  }
  T.pois.push({ id: 'altar', title: (data.sanctum && data.sanctum.name) || 'The altar', kind: 'altar', pos: [x, z], focus });
  return { cup };
}

/** The persona's place: a dais in its own light, which the living figure takes for whoever may meet it.  o: { at: [x, y, z], toward: [x, z] } */
export function setPersona(T, { at: [x, y, z], toward }) {
  const { K, S, FX, data, name, persona, primary } = T, dh = 0.36, yaw = Math.atan2(toward[0] - x, toward[1] - z), f = [Math.sin(yaw), Math.cos(yaw)], along = (d, h) => [x + f[0] * d, h, z + f[1] * d];
  const dais = placePart(T.building, K.steps({ radius: 1.35, count: 2, rise: dh / 2, run: 0.3, inner: 0, wea: 0, stone: S.get('lapisfloor', { roughness: 0.6 }) }), { x, z, y }); T.grounds.push((px, pz) => (Math.hypot(px - x, pz - z) < 1.35 ? dais.ground(px, pz) : undefined));
  // Nobody stands in for anybody here: until the living figure comes (living.js), and in a house whose persona has none yet, the dais is free and waits in its own light.  `head`: where the face of a person standing there would be.
  const head = y + dh + 1.70, tone = primary.clone().lerp(WARM, 0.4), empty = new THREE.Group(), body = { type: 'circle', x, z, r: 0.55 }; empty.position.set(x, y + dh, z); T.building.add(empty); T.colliders.push(body);
  const wait = column(T.st, { radius: 0.86, top: 0.60, height: 5.2, color: tone.clone().lerp(WARM, 0.75), strength: 0.30, edge: 0.15, comb: 0.45, rays: 5, head: 0.2, headLength: 2, foot: 0.5, fadeTop: 0.85 }), glint = wait.material.uniforms.uK, full = glint.value; wait.position.set(x, y + dh, z); wait.name = 'waiting-light'; wait.raycast = () => {}; T.kept.add(wait);
  const nimbus = FX.glow({ color: tone, size: 1.5, intensity: 0.5 }); nimbus.position.set(...along(-0.22, head + 0.05)); T.kept.add(nimbus);
  const halo = FX.glow({ color: primary, size: 3.8, intensity: 0.16 }); halo.position.set(...along(-0.35, y + dh + 1.25)); T.kept.add(halo);
  const focus = { pos: along(2.9, y + EYE), look: [x, head - 0.3, z], fov: 55 }, av = data.avatar, act = () => { try { T.ctx.chat?.open?.(persona); } catch (e) { /* no talk here */ } };
  const proxy = T.touch({ kind: 'persona', id: persona, title: name, sub: av.title || data.epithet || 'speak', focus, act, data: { persona, greeting: av.greeting || '', epithet: data.epithet || '', title: data.title || '' } }, { w: 1.1, h: 2.5, d: 1.1, pos: [x, y + dh + 1.25, z] });
  const poi = { id: 'speak', title: 'Speak with ' + name, kind: 'persona', pos: [x, z], focus, data: { persona } }; T.pois.push(poi);
  const tag = T.label({ pos: [x, head + 0.55, z], text: name, sub: av.title || data.epithet || 'click to speak', kind: 'name', far: 26, priority: 3 });
  const face = createFace({ K, FX, parent: T.kept, at: along(0, head + 0.02), yaw, glow: tone }); T.disposers.push(() => face.dispose());      // (a live picture while they talk: at the height of a face)
  const avatar = { persona, speaking: false, level: 0, pulse: 0, portrait: av.portrait ? '/' + String(av.portrait).replace(/^\/+/, '') : '', greeting: av.greeting || '',
    setSpeaking(b) { avatar.speaking = !!b; }, setLevel(l) { avatar.level = Math.max(0, Math.min(1, Number(l) || 0)); }, setFace(canvas, crop) { return face.set(canvas || null, crop); } };
  T.updaters.push((t, dt) => {
    glint.value += ((T.statue.figureIn ? 0 : full * (0.8 + 0.2 * Math.sin(t * 0.9) + 0.8 * avatar.pulse)) - glint.value) * Math.min(1, dt * 1.6); wait.visible = glint.value > 0.002; avatar.pulse += ((avatar.speaking ? 0.45 + avatar.level * 0.6 : 0) - avatar.pulse) * Math.min(1, dt * 6); const breath = 0.5 + 0.5 * Math.sin(t * 0.9), p = avatar.pulse, q = speechGlow(avatar, T.statue.figureIn, dt);
    nimbus.material.color.copy(tone).multiplyScalar(0.32 + 0.12 * breath + 0.6 * q); nimbus.scale.setScalar(1.4 + 0.08 * breath + 0.5 * q); halo.material.color.copy(primary).multiplyScalar(0.055 + 0.025 * breath + 0.22 * q); face.update(dt, T.statue.figureIn ? 0 : p, T.statue.figureIn);
  });
  // (for a living figure, living.js: whose place it takes and what then goes with it)
  T.statue = { object: empty, collider: body, x, y, z, yaw, nimbus, halo, proxy, poi, tag: { h: tag, pos: [x, head + 0.55, z] }, figureIn: false };
  return Object.assign(T, { avatar, personaFocus: focus, speak: act });
}

const NICHES = [Math.PI + 0.3, Math.PI + 0.62, Math.PI + 0.94, Math.PI + 1.2, TAU - 1.2, TAU - 0.94, TAU - 0.62, TAU - 0.3], CORNERS = [Math.PI + 0.5, TAU - 0.5, Math.PI + 1.0, TAU - 1.0];
/** One chapel with everything that belongs in it.  `at`: { x, y, z, rot }, its mouth on the floor, looking out along +Z of its own frame.  size: { w, h, d }.
 *  o.shell: false when the building made the room itself (then `info` says its measures as chapelApse would). */
export function setChapel(T, d, at, size, o = {}) {
  const { K, S, FX, data, primary } = T, ap = chapelApse(K, S, { width: size.w, height: size.h, depth: size.d, wallStone: S.get('pearl', { ashlar: { course: 1.1, block: 2.4, joint: 0.003, strength: 0.35 } }) });
  ap.object.traverse(o => { if (o.material?.name === 'obsidian') o.material = S.get('lapis', {}); });     // black glass is a hole in a dim room; dark lapis still shows its gold
  const part = placePart(T.building, ap, at); T.colliders.push(...part.colliders); T.grounds.push(part.ground);
  const A = ap.info, g = new THREE.Group(); g.position.set(at.x, at.y, at.z); g.rotation.y = at.rot; T.building.add(g); g.updateMatrixWorld(true); const kg = new THREE.Group(); kg.position.copy(g.position); kg.rotation.y = at.rot; T.kept.add(kg); kg.updateMatrixWorld(true);
  const W = (lx, ly, lz) => g.localToWorld(new THREE.Vector3(lx, ly, lz)), za = A.centre - A.hw * 0.22, motif = d.kind === 'room' ? d.room.motif || 'columns' : d.kind === 'quarry' ? 'cavern' : 'reliquary', gilt = [], ph = 1.0, sy = A.rise + ph + 0.12;
  let perches = [], arm = null, filled = false;
  if (motif !== 'reliquary') {
    const seed = hashStr(d.id) % 9973, md = ROOMS[motif] ? ROOMS[motif](T, A, g, mulberry32(seed + 1)) : motifDressing(K, S, motif, A, { seed, shadows: T.shadows }); if (md.object) { md.object.traverse(o => { if (o.material?.name === 'obsidian') o.material = S.get('lapis', {}); }); g.add(md.object); }
    for (const c of md.colliders) { if (c.type === 'circle') { const [x, z] = toWorld(c.x, c.z, at); T.colliders.push({ ...c, x, z }); } else { const [x1, z1] = toWorld(c.x1, c.z1, at), [x2, z2] = toWorld(c.x2, c.z2, at); T.colliders.push({ ...c, x1, z1, x2, z2 }); } }
    if (md.update) T.updaters.push(md.update); arm = md.object?.userData.armillary || null; perches = (md.perches || []).slice().sort((p, q) => Math.abs(p.a - Math.PI * 1.5) - Math.abs(q.a - Math.PI * 1.5));
  }
  const pl = K.plinth({ w: 0.72, h: ph, round: true, stone: 'alabaster' }); pl.object.position.set(0, A.rise, za); pl.object.updateMatrix(); g.add(pl.object); { const w = W(0, 0, za); T.colliders.push({ type: 'circle', x: w.x, z: w.z, r: 0.55 }); }
  const cr = lathe(new Profile(0.0, 0, 3).to(0.26, 0).cyma(0.08, 0.05, true).up(0.02).to(0.16, 0.15).to(0, 0.12), 32); cr.translate(0, A.rise + ph, za); gilt.push(cr);
  const mouth = W(0, 0, 0), alt = W(0, A.rise + ph + 0.6, za), out = W(0, 0, o.stand ?? 3), focus = { pos: [out.x, at.y + EYE, out.z], look: [alt.x, alt.y + 0.9, alt.z], fov: 58 }, inner = W(0, 0, 1.3), near = w => ({ pos: [inner.x, at.y + EYE, inner.z], look: [w.x, w.y, w.z], fov: 50 });
  const glow = FX.glow({ color: new THREE.Color(0xffd8b0).lerp(primary, 0.2), size: 3.2, intensity: 0.07 }); glow.position.copy(W(0, A.rise + ph + 1.4, za - 0.3)); T.kept.add(glow);
  const put = (s, x, y, z) => setStone(T, s, kg, new THREE.Vector3(x, y, z), near(W(x, y, z)));
  if (d.kind === 'room') {
    const room = d.room;
    const stone = room.altar_stone?.value ? makeStone(T.ctx, room.altar_stone, { hue: T.hue, scale: 1.4 }) : null;
    let y = sy + (stone?.radius ?? 0) * 1.3;
    if (arm) {
      // The rotating rings belong above the cup even before the first stone arrives.
      const scale = Math.max(0.9, (stone?.radius ?? 0) * 1.6);
      y = Math.max(y, sy + scale); // outer ring radius including its tube is 0.95
      arm.position.set(0, y, za);
      arm.scale.setScalar(scale);
    }
    if (stone) { put(stone, 0, y, za); filled = true; }
    (Array.isArray(room.niche_stones) ? room.niche_stones : []).filter(s => s && s.value).slice(0, 8).forEach((ns, k) => {
      const a = NICHES[k], r = A.hw - 0.32, y = A.rise + 2.45 + (k % 2) * 0.55, x = Math.cos(a) * r, z = A.centre + Math.sin(a) * r, c = lathe(new Profile(0.0, -0.22, 3).to(0.05, -0.22).cyma(0.18, 0.12).up(0.02).to(0.0, -0.02), 24); c.translate(x, y - 0.02, z); gilt.push(c);
      const s = makeStone(T.ctx, ns, { scale: 0.62, hue: T.hue, sigil: false }); put(s, x, y + s.radius * 1.25, z);
    });
    if (room.art) {
      const fr = K.frame({ w: Math.min(2.2, A.hw * 0.95), h: 1.45, frame: 0.12 }), tex = new THREE.TextureLoader().load('/' + String(room.art).replace(/^\/+/, ''), t => { t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }, undefined, () => {}); T.disposers.push(() => tex.dispose());
      fr.picture.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }); fr.object.position.set(0, A.hv - 0.95, A.back + 0.1); fr.object.updateMatrix(); g.add(fr.object);
    }
  } else if (d.kind === 'reliquary') {
    const cush = new THREE.SphereGeometry(0.3, 24, 12); cush.scale(1, 0.32, 1); prep(cush); cush.translate(0, A.rise + ph + 0.08, za); g.add(K.mesh(cush, S.get('velvet', { color: primary.clone().multiplyScalar(0.35).getHex() })));
    data.reliquary.slice(0, 5).forEach((r, k) => { const s = makeShards(T.ctx, r, { hue: T.hue, scale: k ? 0.75 : 1 }); if (!k) put(s, 0, A.rise + ph + 0.14, za); else { const a = CORNERS[k - 1], rr = A.hw - 0.75; put(s, Math.cos(a) * rr, A.rise + 0.02, A.centre + Math.sin(a) * rr); } }); filled = data.reliquary.length > 0;
    g.add(K.mesh(merge(CORNERS.map(a => place(box(0.9, 0.04, 0.6), [Math.cos(a) * (A.hw - 0.75), A.rise, A.centre + Math.sin(a) * (A.hw - 0.75)], -a))), S.get('obsidian'), { cast: false }));
  } else {
    const beds = []; data.quarry.slice(0, 8).forEach((spark, k) => {
      const s = makeSpark(T.ctx, spark, { hue: T.hue, scale: 0.9 }); if (!k) { put(s, 0, sy + s.radius * 1.2, za); return; } const pc = perches[k - 1]; if (pc) { put(s, pc.x, pc.y + s.radius * 0.8, pc.z); return; }
      const a = NICHES[(k - 1) % 8], r = A.hw * 0.62, x = Math.cos(a) * r, z = A.centre + Math.sin(a) * r, h = 0.55 + (k % 3) * 0.18, b = rockGeo(mulberry32(97 + k * 13), { squash: 1, rough: 0.3 }); b.scale(0.32, 1, 0.32);
      const p = b.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.min(0.62, p.getY(i)) / 1.42 * h + h * 0.56); b.computeVertexNormals(); b.rotateY(k * 1.3); b.translate(x, A.rise, z); beds.push(b); put(s, x, A.rise + h + s.radius * 0.9, z);
    });
    if (beds.length) g.add(K.mesh(merge(beds), S.get('pearl', { roughness: 0.92, bump: 1.6, lustre: 0 }))); filled = data.quarry.length > 0;
  }
  g.add(K.mesh(merge(gilt), 'gold', { cast: false }));
  const sealed = d.kind !== 'room' && data.kept(d.kind), n = data.quarry.length;
  const wait = sealed ? 'for the owner only' : d.kind === 'reliquary' ? (filled ? data.reliquary.length + ' shattered' : 'no stone has shattered here') : d.kind === 'quarry' ? (filled ? n + (n === 1 ? ' spark' : ' sparks') + ' waiting to be cut' : 'the quarry is quiet: no sparks yet') : filled ? d.sub || 'chapel' : 'its altar awaits a stone';
  T.label({ pos: [mouth.x, at.y + (o.labelY ?? size.h + 0.35), mouth.z], text: d.title, sub: d.sub, kind: 'title', far: 20 }); { const w = W(0, A.rise + 0.55, za + 0.45); T.label({ pos: [w.x, w.y, w.z], text: d.title, sub: wait, kind: 'plaque', far: 9 }); }
  if (!filled) { const w = W(0, 0, za); T.touch({ kind: 'chapel', id: d.id, title: d.title, sub: wait, focus, data: d.kind === 'room' ? { discipline: d.room.discipline || '', motif: d.room.motif || '', note: d.room.description || 'Its altar awaits a stone of this discipline.' }
    : { note: !sealed ? wait : d.kind === 'quarry' ? 'Here lies what was struck in talk and is not yet cut. How much there is, and what it says, is for the owner only.' : 'Here lies what did not hold. Whether anything does, and why it broke, is for the owner only.' } }, { w: 1, h: 1.4, d: 1, pos: [w.x, at.y + A.rise + 0.7, w.z], round: true }); }
  T.pois.push({ id: d.kind === 'room' ? 'room/' + d.id : d.id, title: d.title, kind: 'chapel', pos: [mouth.x, mouth.z], focus }); T.chapels.push({ ...d, focus, mouth: at }); return A;
}

/** The way home, and the doors to neighbours.  `at`: { x, z, y, rot }: +Z of its frame is the side one goes out at.  draw: false when the building drew its own. */
export function setGate(T, { x, z, y = 0, rot = 0, go = '#/hall', id = 'hall', title = 'Return to the Hall of Temples', sub = 'gate', draw = true, w = 5.2, h = 8.6, r = 2.0, back = 6.5 }) {
  if (draw) { const gp = placePart(T.building, T.K.gate({ width: w, height: h, hue: T.hue }), { x, z, y, rot }); T.colliders.push(...gp.colliders); gp.object.traverse(o => { const u = o.material && o.material.uniforms; if (u && u.uI && u.uCol) { o.material.dispose(); o.material = nightPane(T.S.uniforms.uTime); } }); }
  const s = Math.sin(rot), c = Math.cos(rot), focus = { pos: [x - s * back, y + EYE, z - c * back], look: [x, y + Math.min(4.2, h * 0.5), z], fov: 58 };
  T.triggers.push({ x: x + s * 0.3, z: z + c * 0.3, r, go }); T.touch({ kind: 'gate', id, title, sub, go, focus, data: id === 'hall' ? {} : { card: ({ h: el, parts }) => { parts.length = 0; parts.push(el('p', { class: 'lede', text: 'A door of its own kind: one step, and one is at the neighbour’s.' })); } } }, { w: w + 0.2, h: h * 0.93, d: 0.8, pos: [x, y + h * 0.465, z], rot });
  T.pois.push({ id: id === 'hall' ? 'gate' : id, title, kind: 'gate', pos: [x, z], focus, go }); T.label({ pos: [x, y + h + 0.6, z], text: title, sub: id === 'hall' ? '' : sub, kind: id === 'hall' ? 'hint' : 'name', far: 40 });
}
