import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { THREE, disposeTree } from '../../web/js/core/engine.js';
import { createMaterials } from '../../web/js/core/materials.js';
import { createFx } from '../../web/js/core/fx.js';
import { createKit } from '../../web/js/core/kit.js';
import { chosen, resolve } from '../../web/js/core/nav.js';
import { GATES, HALL_REALMS } from '../../web/js/stone/world.js';
import { frontages, buildLandmark, RADIUS } from '../../web/js/world/landmarks.js';
import { build } from '../../web/js/world/plaza.js';
import { previewCards, previewTemple } from '../../web/js/world/temples/previews.js';

const axes = GATES.map(g => g.a);
function hallContext(allowed) {
  const engine = { tier: { name: 'low', detail: 0, shadows: 0, fx: .4 } };
  const M = createMaterials(engine, { noise: { A: new THREE.Texture(), N: new THREE.Texture() } });
  const F = createFx(engine, M), K = createKit(engine, M, F);
  const colors = Object.fromEntries(['horizon', 'fog', 'fill', 'rim', 'key'].map(k => [k, new THREE.Color()]));
  const empty = async () => null;
  return { engine, M, F, K, once: (_, fn) => fn(), labels: { add() {} },
    nav: { focus(pose, thing) { this.last = thing; } },
    api: { personas: async () => [{ persona: 'celina', display_name: 'Celina', hue: .2, arch: 'dome', glory: 1 }],
      temple: empty, x: { overlay: empty, presence: empty, pulse: empty, forge: async () => ({ allowed }) } },
    createSky: () => ({ colors, object: new THREE.Group(), sunDir: new THREE.Vector3(1, 1, 1), moonDir: new THREE.Vector3(-1, 1, -1) }) };
}

test('all enabled realms get different landmarks, with no dormant, private or overlapping lots', () => {
  const ctx = hallContext(true);
  const sites = frontages(HALL_REALMS, axes, true);
  assert.equal(sites.length, 9);
  const sizes = new Set();
  for (const site of sites) {
    const part = buildLandmark(ctx, site);
    const bounds = new THREE.Box3().setFromObject(part.object);
    assert.ok(bounds.min.x >= -15 && bounds.max.x <= 15 && bounds.min.z > -12 && bounds.max.z < 12);
    assert.ok(part.height >= 16 && part.height < 26);
    const triangles = () => part.object.children.reduce((sum, m) => sum + (m.visible ? m.geometry.index.count / 3 : 0), 0);
    for (const mesh of part.object.children) {
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
    }
    const far = triangles();
    sizes.add(far);
    assert.ok(far < 9000, site.title);
    part.update(new THREE.Vector3(0, 1.7, 24));
    const near = triangles();
    assert.ok(near >= far && near < 30000, site.title);
    part.update(new THREE.Vector3(0, 1.7, 184));
    assert.equal(triangles(), far);
    disposeTree(part.object);
  }
  assert.equal(sizes.size, sites.length);
  const custom = { id: 'own-garden', go: '#/realm/garden', title: 'Garden', hue: .3 };
  const places = frontages([...HALL_REALMS, custom], axes, false);
  assert.ok(places.some(s => s.id === custom.id));
  assert.ok(!places.some(s => s.id === 'forge' || !s.go));
  for (const p of places) for (const a of [Math.PI / 2, ...places.filter(q => q !== p).map(q => q.a)]) {
    assert.ok(Math.abs(2 * Math.sin((p.a - a) / 2) * RADIUS) > 34);
  }
  assert.deepEqual(frontages([], axes, false), []);
});

test('persona exteriors use the same permitted, valid card as the corresponding temple', async t => {
  const ctx = hallContext(false);
  const plans = { thoth: 'court', plato: 'court', celina: 'moon', tesla: 'crown', einstein: 'curve' };
  const people = [...Object.keys(plans), 'other'].map(persona => ({ persona, arch: 'pagoda', glory: 0 }));
  ctx.api.personas = async () => people;
  const x = ctx.api.x;
  let calls = 0;
  x.templeCard = async persona => {
    calls++;
    if (persona === 'other') return { card: null };
    const path = new URL(`../../packs/companions/personas/${persona}/temple.json`, import.meta.url);
    return { card: { ...JSON.parse(await readFile(path)), persona } };
  };
  x.meta = async () => ({ switches: {} });
  assert.equal((await previewCards(ctx, people)).size, 0);
  assert.equal(calls, 0);
  x.meta = async () => ({ switches: { temples: true } });
  const cards = await previewCards(ctx, people);
  assert.equal(cards.size, 5);
  for (const [persona, card] of cards) {
    const part = previewTemple(ctx, { persona }, card);
    assert.equal(part.info.arch, plans[persona]);
    const bounds = new THREE.Box3().setFromObject(part.object);
    assert.ok(bounds.max.x <= part.info.halfW + 1e-5 && bounds.max.z <= part.info.halfD + 1e-5);
    assert.ok(bounds.max.y > 7 && bounds.max.y <= part.info.height + .1);
    for (let z = 12; z > part.info.door.z; z -= .1) assert.equal(resolve({ x: 0, z }, part.colliders), false);
    assert.ok(part.ground(0, part.info.door.z) > 0);
    disposeTree(part.object);
  }
  const hall = await build(ctx);
  t.after(() => { hall.dispose(); disposeTree(hall.scene); });
  for (const { persona } of people) {
    const route = `#/temple/${persona}`;
    const thing = hall.interactables.find(o => o.userData.interact.go === route).userData.interact;
    assert.equal(thing.data.arch, 'pagoda', 'the inspector still gets the unmodified record');
    if (cards.has(persona)) assert.ok(thing.sub.includes(cards.get(persona).name));
    const trigger = hall.triggers.find(t => t.go === route);
    assert.equal(resolve({ x: trigger.x, z: trigger.z }, hall.colliders), false, persona);
  }
});

test('real Hall: landmarks are selectable, walkable and have separate return and persona routes', async t => {
  const ctx = hallContext(true), hall = await build(ctx, { from: 'place:celina' });
  t.after(() => { hall.dispose(); disposeTree(hall.scene); });
  const houses = hall.pois.filter(p => p.id.startsWith('realm-'));
  assert.equal(houses.length, HALL_REALMS.length);
  for (const site of HALL_REALMS) {
    const p = houses.find(p => p.go === site.go);
    const doors = hall.triggers.filter(g => g.go === site.go);
    assert.equal(doors.length, 1, site.id);
    const [door] = doors;
    assert.deepEqual(p.pos, [door.x, door.z]);
    const from = new THREE.Vector3(...p.focus.pos);
    const toward = new THREE.Vector3(...p.focus.look).sub(from).normalize();
    const hit = chosen(new THREE.Raycaster(from, toward), hall.interactables);
    assert.equal(hit?.thing.go, site.go, site.id);
    hall.onRoute(p.id);
    assert.equal(ctx.nav.last.go, site.go);
    let last = 0;
    for (let i = 0; i <= 100; i++) {
      const x = from.x + (door.x - from.x) * i / 100, z = from.z + (door.z - from.z) * i / 100;
      assert.equal(resolve({ x, z }, hall.colliders), false, `${site.id} approach ${i}`);
      const y = hall.ground(x, z);
      assert.ok(y >= last && y - last < .23, `${site.id} step ${i}`);
      last = y;
    }
    assert.ok(last > .59);
  }
  hall.onRoute('celina');
  assert.equal(ctx.nav.last, null, 'her shrine is still distinct from her palace');
  const [x, z] = hall.spawn.pos, palace = houses.find(p => p.id === 'realm-celina');
  assert.ok(Math.abs(Math.hypot(x - palace.pos[0], z - palace.pos[1]) - 11) < .001);
  assert.ok(hall.triggers.every(p => Math.hypot(x - p.x, z - p.z) > p.r));
  assert.equal(resolve({ x, z }, hall.colliders), false);
});
