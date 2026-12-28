// THE STILL POND.  A small realm to learn from (docs/REALMS.md): a sky, water, a ring of columns, seven lamps one can wake.
// Everything comes from the building blocks a realm is given (ctx); there is nothing to load.
import { THREE } from '/js/core/engine.js';
import { hitProxy, placePart } from '/js/world/place.js';

const LAMPS = 7, WATER = 11, WALK = 17, RING = 20, TAU = Math.PI * 2;

export async function build(ctx, { sub } = {}) {
  const { K, F, labels } = ctx, scene = new THREE.Scene(), interactables = [], pois = [], colliders = [], triggers = [];
  const still = K.mesh ? o => { o.updateMatrix(); scene.add(o); return o; } : o => o;          // what the kit makes stands still: say so after moving it

  // the sky, and the light that comes from it
  const sky = ctx.createSky('bluehour'); scene.add(sky.object); scene.environment = sky.env;
  const key = new THREE.DirectionalLight(sky.colors.key, 1.6); key.position.copy(sky.sunDir).multiplyScalar(80);
  scene.add(new THREE.HemisphereLight(sky.colors.fill, 0x0c0a14, 0.5), key);

  // the ground, the rim and the water
  const flat = (g, y = 0) => g.rotateX(-Math.PI / 2).translate(0, y, 0);
  still(K.mesh(flat(new THREE.RingGeometry(WATER, WALK + 1, 96, 1)), 'paving', { cast: false }));
  still(K.mesh(flat(new THREE.RingGeometry(WALK + 1, 260, 96, 1), -0.05), 'grass', { cast: false }));
  still(K.mesh(new THREE.TorusGeometry(WATER, 0.28, 12, 120).rotateX(Math.PI / 2).translate(0, 0.08, 0), 'alabaster'));
  const water = new THREE.Mesh(flat(new THREE.CircleGeometry(WATER, 96), -0.06), new THREE.MeshStandardMaterial({ color: 0x07131d, roughness: 0.07, metalness: 0.4, envMapIntensity: 1.5 })); scene.add(water);
  colliders.push({ type: 'circle', x: 0, z: 0, r: WATER });

  // a ring of columns with one gap, where the gate home stands
  for (let i = 1; i < 14; i++) {
    const a = Math.PI / 2 + TAU * i / 14, x = Math.cos(a) * RING, z = Math.sin(a) * RING;
    colliders.push(...placePart(scene, K.column({ height: 5.6, radius: 0.36, order: 'ionic', stone: 'alabaster' }), { x, z }).colliders);
  }
  colliders.push(...placePart(scene, K.gate({ width: 3.6, height: 6.4, hue: 0.12 }), { x: 0, z: RING + 1, rot: Math.PI }).colliders);
  triggers.push({ x: 0, z: RING + 1, r: 1.3, go: '#/hall' });
  labels.add({ pos: [0, 7.4, RING + 1], text: 'Home', sub: 'back to your world', kind: 'title', far: 60 });
  pois.push({ id: 'home', title: 'Home', kind: 'gate', pos: [0, RING + 1], go: '#/hall' });

  // the lamps
  const lamps = Array.from({ length: LAMPS }, (_, i) => {
    const a = Math.PI / 2 + TAU * (i + 0.5) / LAMPS, r = WATER - 2.6, x = Math.cos(a) * r, z = Math.sin(a) * r, warm = new THREE.Color().setHSL(0.09 + 0.02 * Math.sin(i * 2.1), 0.9, 0.6);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0x223044 })), bowl = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 12, 0, TAU, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9a45e, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide }));
    const halo = F.glow({ color: warm, size: 3.4, intensity: 0 }), light = new THREE.PointLight(warm, 0, 12, 2), boat = new THREE.Group();
    bowl.position.y = 0.42; flame.position.y = 0.46; halo.position.y = 0.6; light.position.y = 0.9; boat.add(bowl, flame, halo, light); boat.position.set(x, 0, z); scene.add(boat);
    const lamp = { boat, flame, halo, light, warm, glow: 0, on: false, i };
    const it = { kind: 'object', id: 'lamp-' + (i + 1), title: `Lamp ${i + 1}`, sub: 'asleep', act: () => wake(lamp), data: { note: 'It wakes when you touch it.' } }; lamp.thing = it;
    const box = hitProxy(it, { w: 1.6, h: 1.8, d: 1.6, pos: [x, 0.6, z] }); scene.add(box); interactables.push(box);
    pois.push({ id: it.id, title: it.title, kind: 'object', pos: [x * 1.5, z * 1.5] });
    return lamp;
  });
  let done = 0;
  function wake(l) {
    if (l.on) return; l.on = true; l.thing.sub = 'awake'; const n = lamps.filter(x => x.on).length;
    ctx.hud.toast(n < LAMPS ? `${n} of ${LAMPS} lamps are awake.` : 'All seven are awake. The water remembers the way.'); if (n === LAMPS) done = 1;
  }

  const shaft = F.shaft({ radius: 1.4, height: 34, color: 0xffd9a0, intensity: 0 }), motes = F.motes({ count: 160, box: [30, 7, 30] }); scene.add(shaft, motes);
  const rise = shaft.material?.uniforms?.uI || null; let light = 0;

  return {
    id: 'still-pond', title: 'The Still Pond', subtitle: 'seven lamps on dark water', scene, colliders, triggers, interactables, pois, bounds: { r: RING + 6 }, look: { exposure: 1.05 },
    spawn: { pos: [0, 15.2], yaw: 0 },
    onRoute(s) { const l = lamps[Number(/^lamp-(\d)$/.exec(s)?.[1]) - 1]; if (l) wake(l); },
    update(t, dt, camera) {
      sky.update(t, dt, camera);
      for (const l of lamps) {
        l.glow += ((l.on ? 1 : 0) - l.glow) * Math.min(1, dt * 1.6); const f = l.glow * (1 + 0.06 * Math.sin(t * 7 + l.i * 2) + 0.04 * Math.sin(t * 13 + l.i));
        l.light.intensity = 9 * f; l.flame.material.color.setHex(0x223044).lerp(l.warm, l.glow).multiplyScalar(1 + 2.2 * f); if (l.halo.material.uniforms?.uI) l.halo.material.uniforms.uI.value = 0.75 * f; else l.halo.visible = l.glow > 0.05;
        l.boat.position.y = -0.03 + 0.035 * Math.sin(t * 0.7 + l.i * 1.3); l.boat.rotation.z = 0.03 * Math.sin(t * 0.5 + l.i);
      }
      light += (done - light) * Math.min(1, dt * 0.5); if (rise) rise.value = 0.7 * light; else shaft.visible = light > 0.05;
    },
  };
}
