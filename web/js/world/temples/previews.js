// Public architectural models for the Hall. Read only the same validated cards
// as sanctum.js. Never build the rooms, fetch their contents or run their tools.
import { THREE } from '../../core/engine.js';
import { box, cyl, merge, place, TAU } from '../../core/geo.js';
import { shrineTier } from '../shrines.js';
import { steppedPlatform } from '../plaza-parts.js';
import { cardFor } from './words.js';
import { crescent, domeLine, hoop, spin } from './parts.js';

export async function previewCards(ctx, people) {
  const cards = new Map();
  let cursor = 0, closed = false, timer;
  async function read() {
    while (!closed && cursor < people.length) {
      const id = people[cursor++].persona;
      const card = await cardFor(ctx, id).catch(() => null);
      if (!closed && card?.persona === id) cards.set(id, card);
    }
  }
  // A slow or older server must not hold the whole plaza behind a sequence
  // of card timeouts. Outstanding reads cannot change an already built lot.
  const reads = Promise.all(Array.from({ length: Math.min(4, people.length) }, read));
  await Promise.race([reads, new Promise(resolve => { timer = setTimeout(resolve, 2500); })]);
  closed = true;
  clearTimeout(timer);
  return cards;
}

export function previewTemple({ engine, K, M }, p, card) {
  const plan = card.building.plan, tier = shrineTier(p.glory), s = tier.s;
  const object = new THREE.Group(), batches = new Map(), colliders = [], occluders = [];
  object.name = `temple-${plan}`;
  const n = engine.tier.detail ? 48 : 24, sides = [-1, 1];
  const stone = 'travertine', pearl = 'alabaster', lapis = 'lapis', gold = 'gold';
  const accent = new THREE.Color(card.colors.accent || '#e7c97a');
  const shine = M.get('alabaster', { color: accent.getHex(), emissive: accent.getHex(), emissiveIntensity: 1.2 });
  const light = M.get('alabaster', { emissive: card.colors.light || '#ffd6a0', emissiveIntensity: 1.7 });
  const put = (mat, geo, x, y, z, rot = 0) => {
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(place(geo, [x, y, z], rot));
  };
  const block = (mat, x, y, z, w, h, d, rot) => put(mat, box(w, h, d, { occBottom: .24 }), x, y, z, rot);
  const post = (mat, x, y, z, r, h, top = r) => put(mat, cyl(top, r, h, 10), x, y, z);
  const ring = (mat, r, y, tube) => put(mat, hoop(r, tube, n, 5), 0, y, 0);
  const pillar = (x, z, r) => colliders.push({ type: 'circle', x: x * s, z: z * s, r: r * s });
  const round = plan !== 'court', radius = 8.55, floor = .6;
  let height, doorZ, ground;
  if (round) {
    for (let k = 0; k < 3; k++) put(pearl, cyl(radius - k * .45, radius - k * .45, .2, n), 0, k * .2, 0);
    ground = (x, z) => {
      const d = radius - Math.hypot(x, z) / s;
      return d < 0 ? undefined : Math.min(3, Math.floor(d / .45) + 1) * .2 * s;
    };
    ring(gold, 7.63, .56, .042);
    doorZ = 6.64;
  } else {
    const slab = steppedPlatform(14.4, 14.8, 3, .2, .45);
    put(pearl, slab.geo, 0, 0, 0);
    ground = (x, z) => {
      const h = slab.ground(x / s, z / s);
      return h === undefined ? undefined : s * h;
    };
    doorZ = 6.75;
  }

  if (plan === 'court') {
    // The long sight line through the colonnade to the half dome and the
    // divided line. The desert and olive courts share an order, not a palette.
    const desert = card.land.kind === 'desert-moon';
    const shaft = desert ? stone : pearl, roof = desert ? lapis : 'velvet';
    const column = (x, z) => {
      post(shaft, x, floor, z, .27, 3.28, .213);
      post(shaft, x, 3.88, z, .225, .21, .38);
      block(shaft, x, 4.09, z, .77, .19, .77);
      pillar(x, z, .28);
    };
    for (const side of sides) {
      for (const x of [1.95, 3.95, 5.95]) column(side * x, doorZ);
      for (let i = 1; i <= 6; i++) column(side * 3.95, doorZ - i * 2.08);
      block(shaft, side * 5.36, 4.28, 0, 3.62, .53, 14.65);
      block(roof, side * 5.36, 4.81, 0, 3.78, .24, 14.8);
      block(gold, side * 3.55, 4.45, 0, .12, .1, 14.6);
      for (let i = 0; i < 5; i++) {
        const z = -5 + 2.5 * i;
        block(shaft, side * 6.65, floor, z, .73, 3.7, 2);
        block(roof, side * 7.04, 1.01, z, .09, 2.74, 1.39);
        block(shine, side * 7.1, 2.49, z, .08, .1, 1.39);
        pillar(side * 6.65, z, .95);
      }
    }
    block(shaft, 0, 4.28, doorZ, 14.5, .7, 1.09);
    block(lapis, 0, 4.43, 7.31, 12.6, .35, .06);
    block(gold, 0, 4.98, doorZ, 14.7, .09, 1.33);
    for (let i = -12; i <= 12; i++) block(i % 3 ? gold : shine, i * .49, 4.49, 7.36, .145, .22, .06);
    block(shaft, 0, 4.28, -5.84, 13, .61, 2.5);
    put(roof, new THREE.SphereGeometry(3, n, 10, 0, TAU, 0, Math.PI / 2), 0, 4.85, -4.15);
    put(gold, hoop(3, .1, n), 0, 4.94, -4.15);
    block(gold, 0, floor, 0, 1.35, .022, 12);
    block(shine, 0, floor + .022, 0, .99, .01, 12);
    for (const z of [-2, -.4, 2.1, 3.75]) block(lapis, 0, .634, z, 1.32, .014, .1);
    height = 7.9;
  } else if (plan === 'moon') {
    const wall = new THREE.CylinderGeometry(5.17, 5.17, 4.9, n, 1, true, .33, TAU - .66);
    put(stone, wall, 0, 3.05, 0);
    const barrier = { type: 'ring', x: 0, z: 0, r: 5.17 * s, t: .23, gaps: [[Math.PI / 2 - .33, Math.PI / 2 + .33]] };
    colliders.push(barrier); occluders.push({ ...barrier, y1: 5.5 * s });
    for (let i = 0; i < 12; i++) {
      const a = (i + .5) * TAU / 12, x = 6.37 * Math.sin(a), z = 6.37 * Math.cos(a);
      post(pearl, x, floor, z, .245, 4.16, .185); pillar(x, z, .27);
      post(gold, x, 4.76, z, .2, .6, .45);
      put(lapis, spin(domeLine('onion', .83, 1.54), { segs: 12, nv: 8 }), x, 5.43, z);
      post(gold, x, 6.94, z, .08, .51, .01);
      const b = i * TAU / 12;
      put(pearl, new THREE.TorusGeometry(1.65, .18, 5, 16, Math.PI), 6.15 * Math.sin(b), 3.56, 6.15 * Math.cos(b), b);
    }
    put(pearl, cyl(6.96, 6.63, .29, n), 0, 5.24, 0);
    ring(gold, 6.97, 5.53, .1);
    const keel = domeLine('keel', 5.42, 7.15);
    put(pearl, spin(v => keel(v * .9), { segs: n, nv: 15 }), 0, 5.54, 0);
    const [r, top] = keel(.9);
    ring(gold, r, top + 5.54, .15);
    put(shine, crescent(1.84, .52, .5).gold, 0, 13.94, 0);
    put(light, new THREE.SphereGeometry(.93, 24, 12), 0, 13.86, 0);
    height = 15.65;
  } else {
    // The sixteen bays leave an opening on the approach axis.
    const curve = plan === 'curve', k = .415, rs = 1.55;
    const sheet = r => floor + k * (7.2 + 1.22 * Math.sqrt(4 * rs * Math.max(0, r - rs)));
    const rim = curve ? sheet(17.2) : floor + 21.5 * k;
    for (let i = 0; i < 16; i++) {
      const a = (i + .5) * TAU / 16, x = Math.sin(a) * 6.51, z = Math.cos(a) * 6.51;
      if (curve) {
        post(pearl, x, floor, z, .132, rim - floor, .09);
        post(gold, x, floor, z, .24, .54, .16);
        for (const side of sides) {
          const g = cyl(.066, .09, 1.41, 6).rotateZ(side * .42);
          put(pearl, g, x, rim - 1.29, z, a);
        }
      } else {
        block(stone, x, floor, z, .84, .37, .84, a);
        for (let j = 0; j < 4; j++) {
          const w = .71 - j * .091, y = .97 + j * 1.69;
          block(pearl, x, y, z, w, 1.66, w, a);
          block(gold, x, y + 1.66, z, w + .03, .04, w + .03, a);
        }
        post('bronze', x, 7.71, z, .17, 1.7);
        for (let j = 0; j < 5; j++) post(j === 4 ? shine : 'bronze', x, 7.72 + .24 * j, z, .34, .115);
      }
      pillar(x, z, curve ? .24 : .43);
    }
    if (curve) {
      const profile = t => { const r = rs + (17.2 - rs) * t ** 1.6; return [k * r, sheet(r)]; };
      put(lapis, spin(profile, { segs: n, nv: 16 }), 0, 0, 0);
      put(pearl, spin(profile, { segs: n, nv: 16, inside: true }), 0, .09, 0);
      for (let i = 0; i <= 8; i++) { const [r, y] = profile(i / 8); ring(gold, r, y, .036); }
      for (let j = 0; j < 5; j++) {
        const r = 1.24 + j * .77;
        ring(gold, r, 3, .023);
        put(j % 2 ? shine : light, new THREE.SphereGeometry(.17, 10, 6), r * Math.sin(j * 2), 3, r * Math.cos(j * 2));
      }
    } else {
      ring('bronze', 6.51, rim, .53);
      for (const offset of [-.34, .34]) ring(shine, 6.91, rim + offset, .055);
      post(shine, 0, .96, 0, .055, rim - .96);
    }
    height = rim + .68;
  }

  post(gold, 0, floor, 0, .77, .42, .63);
  post(light, 0, 1.02, 0, .55, .12);
  pillar(0, 0, .76);
  for (const [mat, list] of batches) object.add(K.mesh(merge(list).scale(s, s, s), mat));
  const halfW = radius * s, halfD = halfW;
  return { object, ground, colliders, occluders, info: {
    arch: plan, tier, s, hue: accent.getHSL({}).h, halfW, halfD, height: height * s,
    radius: Math.hypot(halfW, halfD), banners: [], crown: [0, (height + .46) * s, plan === 'court' ? -4.15 * s : 0],
    door: { x: 0, y: floor * s, z: doorZ * s, w: (round ? 1.85 : 3.2) * s, h: 3.36 * s },
  } };
}
