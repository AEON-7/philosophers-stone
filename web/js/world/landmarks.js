// Exterior studies for the Hall. Share the actual builders' curves and
// stonework without starting any of their interiors, lights or data feeds.
import { THREE } from '../core/engine.js';
import { box, cyl, merge, place, TAU, lathe } from '../core/geo.js';
import { steppedPlatform } from './plaza-parts.js';
import { netDome, spindle } from './places/palace/approach-parts.js';
import { openColumn, crownOf } from './places/thoth/parts.js';
import { tower } from './places/tesla/tower.js';
import { SMAX, vault } from './places/musichall/vault.js';
import { RV, YS } from './places/musichall/plan.js';
import { star } from './temples/parts.js';

export const RADIUS = 184, PORCH = 4, EYE_BACK = 24, RETURN = 15;
const sides = [-1, 1];

// Leave the southern arrival clear. Keep the five axes through the gardens;
// additional buildings take the widest vacant frontages on the promenade.
export function frontages(realms, axes, forgeOpen) {
  const available = realms.filter(r => r.id !== 'forge' || forgeOpen);
  const sites = axes.slice();
  while (sites.length < available.length) {
    const sorted = [Math.PI / 2, ...sites].sort((a, b) => a - b);
    let widest = 0, mid = 0;
    sorted.forEach((a, i) => {
      const gap = (sorted[i + 1] ?? sorted[0] + TAU) - a;
      if (gap > widest) { widest = gap; mid = a + gap / 2; }
    });
    // A crowded custom install still needs a full-width approach for each
    // entrance. Leave excess custom worlds in the Codex, not overlapping.
    if (widest * (RADIUS - EYE_BACK) < 68) break;
    sites.push(Math.atan2(Math.sin(mid), Math.cos(mid)));
  }
  const reserved = available.filter(r => !r.id.startsWith('own-')).length;
  let custom = Math.max(0, sites.length - reserved);
  return available.filter(r => !r.id.startsWith('own-') || custom-- > 0).map((r, i) => ({ ...r, a: sites[i] }));
}

export function buildLandmark({ K, M, engine }, realm) {
  const object = new THREE.Group(), shell = new Map(), close = new Map(), distant = new Map(), colliders = [], occluders = [];
  let batches = shell;
  const low = engine.tier.detail === 0, n = low ? 12 : 24;
  object.name = 'landmark-' + realm.id;
  const stone = 'travertine', white = 'alabaster', dark = 'nero', brass = 'gold', timber = 'bark', copper = 'bronze', blue = 'lapis';
  const lamp = (color, intensity) => M.get('alabaster', { color, emissive: color, emissiveIntensity: intensity });
  const amber = lamp(0xffab50, 1.5), ice = lamp(0x83ceff, 1.55), ember = lamp(0xff5016, 2.2);
  const put = (mat, geo, x, y, z, rot = 0) => {
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(place(geo, [x, y, z], rot));
  };
  const slab = (mat, x, y, z, w, h, d) => put(mat, box(w, h, d, { occBottom: .2 }), x, y, z);
  const drum = (mat, x, y, z, r, h, top = r) => put(mat, cyl(top, r, h, n), x, y, z);
  function rod(mat, a, b, radius) {
    const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const geo = cyl(radius, radius, dir.length(), 8);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    put(mat, geo, ...a);
  }
  const hoop = (mat, x, y, z, r, tube, flat = false) =>
    put(mat, new THREE.TorusGeometry(r, tube, 6, n * 2), x, y, z, flat ? [Math.PI / 2, 0, 0] : 0);
  const arc = (mat, x, y, z, r, tube) => put(mat, new THREE.TorusGeometry(r, tube, 5, n, Math.PI), x, y, z);
  const line = (mat, points, radius) => put(mat, new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points), points.length, radius, 4, false), 0, 0, 0);
  const detail = add => { batches = close; add(); batches = shell; };
  function dome(mat, x, y, z, r, h) {
    const cap = new THREE.SphereGeometry(r, n, n / 2, 0, TAU, 0, Math.PI / 2);
    put(mat, cap.scale(1, h / r, 1), x, y, z);
    drum(brass, x, y - .15, z, r + .16, .3);
    drum(brass, x, y + h - .1, z, .27, 1.3, .04);
  }
  // Four pitched faces with a short ridge, also used for the snow roofs.
  function roof(mat, x, y, z, w, d, h, ridge = 0, depth = .05) {
    const geo = new THREE.CylinderGeometry(1, 1, h, 4, 1, false, Math.PI / 4);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const top = p.getY(i) > 0;
      p.setXYZ(i, p.getX(i) * (top ? ridge : w) / Math.SQRT2, p.getY(i), p.getZ(i) * (top ? depth : d) / Math.SQRT2);
    }
    const flat = geo.toNonIndexed();
    flat.computeVertexNormals();
    put(mat, flat, x, y + h / 2, z);
  }
  const wall = (x1, z1, x2, z2, y1) => {
    const c = { type: 'seg', x1, z1, x2, z2, t: .24 };
    colliders.push(c); occluders.push({ ...c, y1 });
  };
  const plinth = steppedPlatform(27, 20, 3, .2, .58), base = plinth.top;
  put(stone, plinth.geo, 0, 0, 0);
  const id = realm.id, cave = id === 'cave', snow = id === 'dojo', lab = id === 'tesla';
  const frost = lab || id === 'celina' || id === 'thoth';
  const light = frost ? ice : id === 'forge' || cave ? ember : amber;
  const body = ({ dojo: timber, cave: dark, forge: dark, tesla: dark, musichall: 'velvet', celina: white, thoth: stone })[id] ||
    M.get(stone, { ashlar: { course: .52, block: 1.32, joint: .009, strength: .7 } });
  const trim = snow ? 'velvet' : brass;

  // A recessed, walkable entry, not a portal in front of a sealed model.
  // Local +Z faces the Commons. The trigger is just inside the front wall.
  slab(body, 0, base, -3.5, 23, 8, 9);
  slab(body, 0, 6.6, 2.5, 23, 2, 3);
  wall(-11.5, -8, 11.5, -8, 9);
  wall(-2.5, 1, 2.5, 1, 7);
  slab(dark, 0, base, 1.08, 5, 6, .14);
  slab(trim, 0, 6.55, 4.14, 5.7, .27, .44);
  slab(trim, 0, base, 5.8, 4.9, .036, 8.2);
  slab(dark, 0, base, 5.8, 4.55, .05, 8.2);
  for (const s of sides) {
    slab(body, s * 7, base, 2.5, 9, 6, 3);
    wall(s * 11.5, -8, s * 11.5, 4, 9);
    wall(s * 11.5, 4, s * 2.5, 4, 9);
    wall(s * 2.5, 4, s * 2.5, 1, 7);
    slab(trim, s * 2.65, base, 4.14, .3, 6, .44);
    slab(light, s * 2.42, base, 2.4, .09, 5.9, .12);
    slab(trim, s * 7, base, 4.13, 8.8, .44, .36);
  }
  function pillar(x, z, h, mat, r = .48) {
    drum(stone, x, base, z, r * 1.42, .45);
    drum(mat, x, base + .45, z, r, h - base - 1, r * .85);
    drum(trim, x, h - .55, z, r * 1.4, .55, r * 1.65);
    colliders.push({ type: 'circle', x, z, r: r * 1.42 });
    detail(() => {
      for (const y of [base + .47, base + .67, h - .69]) drum(trim, x, y, z, r * 1.12, .088);
      slab(mat, x, h - .18, z, r * 3.3, .18, r * 3.3);
    });
  }
  function windows(s, x, count, step, h, y = 1.65) {
    for (let i = 0; i < count; i++) {
      const a = s * (x + i * step);
      slab(dark, a, y - .19, 4.1, 1.59, h + .38, .24);
      slab(light, a, y, 4.25, 1.24, h, .13);
      slab(copper, a, y, 4.35, .1, h, .1);
      slab(copper, a, y + h * .6, 4.35, 1.32, .12, .1);
    }
  }
  function gallery(mat, h = 8.6) {
    for (const s of sides) for (const x of [3.6, 7.2, 10.8]) pillar(s * x, 7.15, h, mat);
    slab(mat, 0, h, 0, 24.9, .6, 16.6);
    slab(trim, 0, h + .6, 0, 25.3, .16, 17);
    detail(() => {
      for (let i = -19; i <= 19; i++) slab(mat, i * .63, h + .1, 8.44, .32, .33, .32);
      for (let i = -3; i <= 3; i++) slab(trim, i * 3.6, h - .1, 6.1, .14, .15, 4.1);
    });
  }
  function basin(x, z, w, d) {
    slab(brass, x, base, z, w, .072, d);
    slab(M.get('obsidian', { color: 0x15576c, roughness: .15 }), x, base + .073, z, w - .17, .008, d - .17);
  }
  function beacon(x, z) {
    drum(stone, x, base, z, 1.14, 7.8, .7);
    drum(brass, x, 8.4, z, 1.11, .33);
    drum(amber, x, 8.73, z, .68, 1.45);
    drum(copper, x, 10.18, z, 1.16, 1.48, .025);
    colliders.push({ type: 'circle', x, z, r: 1.15 });
    for (const i of sides) for (const j of sides) slab(copper, x + .54 * i, 8.7, z + .54 * j, .123, 1.48, .123);
  }

  if (id === 'library') {
    gallery(white);
    // Reading rotunda above two tiers of open shelves.
    for (const s of sides) for (let row = 0; row < 5; row++) {
      const y = 1.34 + row * 1.29;
      slab(timber, s * 7.1, y, 4.37, 8, .18, .69);
      for (let j = 0; j < 14; j++) {
        const x = s * (3.55 + .545 * j), h = .72 + .09 * ((j + row) % 4);
        slab(['velvet', blue, copper, 'verdigris'][(j * 3 + row) % 4], x, y + .18, 4.32, .49, h, .46);
        slab(brass, x, y + .38, 4.57, .46, .065, .045);
      }
    }
    drum(stone, 0, 9.35, 0, 7, 3.1);
    for (let i = 0; i < 18; i++) {
      const a = TAU * i / 18;
      put(amber, box(.94, 2.16, .18), 7 * Math.sin(a), 9.9, 7 * Math.cos(a), a);
    }
    dome('verdigris', 0, 12.45, 0, 7.3, 6.7);
    // The harbour's Cleft rises through the roofline, between twin colonnades.
    for (const s of sides) {
      slab(white, s * 1.76, 9.35, 7.04, 2.3, 4.5, 2.7);
      slab(amber, s * .57, 9.35, 7.96, .14, 4.43, 1);
      slab(brass, s * 1.76, 13.85, 7.04, 2.55, .19, 3.06);
      pillar(s * 3.6, 9.36, 8.6, white);
      slab(white, s * 3.6, 8.6, 8.96, 1.65, .61, 2.36);
      beacon(s * 12.05, -5.9);
      basin(s * 7.7, 9.17, 5.84, 1.43);
    }
    detail(() => {
      for (let i = 0; i < 18; i++) {
        const a = i * TAU / 18;
        line(brass, Array.from({ length: 13 }, (_, j) => {
          const v = j * Math.PI / 24, r = Math.cos(v) * 7.32;
          return new THREE.Vector3(r * Math.cos(a), 12.47 + 6.7 * Math.sin(v), r * Math.sin(a));
        }), .059);
      }
    });
  } else if (id === 'thoth') {
    // A sun disc between battered pylons, with the pyramid above and behind.
    roof(stone, 0, 8.6, -2, 22, 14, 13);
    roof(brass, 0, 19.65, -2, 3.34, 2.2, 2.05);
    for (const s of sides) {
      roof(stone, s * 7.6, base, 2, 9.1, 6.5, 11.9, 7.7, 4.8);
      const crown = crownOf(-3.85, 3.85, -2.4, 2.4, 0, .97, .76);
      put(blue, crown.reeds, s * 7.6, 12.42, 2);
      put(brass, crown.stone, s * 7.6, 12.42, 2);
      wall(s * 3, 5.25, s * 12.1, 5.25, 12);
      wall(s * 12.1, 5.25, s * 11.5, -1.2, 12);
      const col = s * 4.18;
      put(stone, openColumn(8.84, 1.56, low ? 10 : 22), col, base, 7.33);
      colliders.push({ type: 'circle', x: col, z: 7.33, r: 1.1 });
      for (const [y, mat] of [[1.65, blue], [1.87, brass], [6.94, blue], [7.16, brass]]) drum(mat, col, y, 7.33, y < 3 ? .81 : .705, .18);
      detail(() => {
        for (let j = 0; j < 12; j++) {
          const a = j * TAU / 12;
          put(j % 2 ? blue : 'verdigris', box(.26, .91, .08), col + .72 * Math.sin(a), 7.49, 7.33 + .72 * Math.cos(a), [0, a, 0]);
        }
        for (let j = 0; j < 7; j++) put(brass, star(5).scale(.35, .35, 1), s * (4.4 + j * 1.06), 13.15, 5.2);
      });
      for (const j of [-1, 0, 1]) put(brass, box(.22, 9, .17), s * 7.6 + 1.55 * j, 2, 5.14, [-.071, 0, 0]);
      const x = s * 10;
      roof(stone, x, base, 8, 1.45, 1.45, 13.5, .88, .88);
      roof(brass, x, 14.1, 8, .91, .91, 1.35);
      colliders.push({ type: 'circle', x, z: 8, r: 1 });
      for (let i = 0; i < 3; i++) slab(blue, s * 2.1, 8.65 + i * .32, 4.6, 3.9 + i * .72, .27, .3);
    }
    slab(stone, 0, 9.44, 7.2, 10.72, 1.32, 1.98);
    for (const s of sides) for (let i = 0; i < 10; i++) {
      put(i % 2 ? brass : blue, box(.42, .48 + i * .04, .18), s * (1.09 + i * .41), 9.62 + i * .055, 8.26, [0, 0, -s * .36]);
    }
    put(amber, new THREE.SphereGeometry(1.14, n, 10), 0, 10.06, 8.37);
  } else if (id === 'celina') {
    gallery(white);
    const bud = (x, y, z, r, h, m) => {
      const cap = netDome(r, h, { m, rib: .067, seg: m * 3, depth: .064, flat: low });
      put(blue, cap.skin, x, y, z);
      put(brass, cap.ribs, x, y, z);
      put(brass, spindle(r > 3 ? 1.1 : .64, 10), x, y + cap.tip, z);
      detail(() => {
        for (const matrix of cap.stars) put(ice, star(8, .38).applyMatrix4(matrix), x, y, z);
      });
    };
    drum(white, 0, 9.35, -1, 6.4, 2.45);
    bud(0, 11.8, -1, 6.55, 8.7, low ? 8 : 16);
    for (let i = 0; i < 28; i++) {
      const a = i * TAU / 28;
      put(blue, box(.93, 1.65, .18), 6.4 * Math.sin(a), 9.75, 6.4 * Math.cos(a) - 1, a);
      put(ice, box(.25, 1.34, .19), 6.42 * Math.sin(a), 9.9, 6.42 * Math.cos(a) - 1, a);
    }
    for (const s of sides) {
      windows(s, 4.6, 3, 2.6, 5.4);
      const x = s * 9.45;
      drum(white, x, 9.35, 2, 2.15, 7.6, 1.66);
      for (const y of [11.4, 14.32, 16.72]) drum(brass, x, y, 2, 2.38, .32);
      bud(x, 17.04, 2, 1.9, 3.56, low ? 5 : 9);
      for (const j of [5.4, 9]) arc(white, s * j, 6.5, 7.14, 1.78, .29);
      basin(s * 7.86, 8.98, 9.38, 1.89);
      detail(() => {
        for (let i = 0; i < 12; i++) {
          const a = TAU * i / 12;
          put(blue, box(.67, 1.71, .3), x + 1.71 * Math.sin(a), 14.81, 2 + 1.71 * Math.cos(a), a);
          put(ice, box(.26, 1.37, .32), x + 1.73 * Math.sin(a), 15, 2 + 1.73 * Math.cos(a), a);
        }
        for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
          const cx = s * (4.6 + i * 2.6);
          put(blue, box(.88, .88, .081), cx, 1.86 + j * .86, 4.47, [0, 0, Math.PI / 4]);
          put(brass, star(8).scale(.39, .39, 1), cx, 2.48 + j * .86, 4.52);
        }
      });
    }
    arc(white, 0, 5.1, 7.16, 3.56, .36);
    arc(brass, 0, 5.1, 7.31, 3.15, .09);
  } else if (id === 'tesla') {
    // The workshop's copper vault and the Hall of Coils' own winding,
    // bell, lobed crown and lightning rod on its central pedestal.
    slab(copper, 0, 8.6, -2, 24, .52, 13);
    detail(() => {
      const coil = tower({ q: 0 });
      for (const [part, mat] of Object.entries({ dark, stone: white, bright: brass, copper, gold: brass })) {
        put(mat, coil[part].scale(.65, .65, .65), 0, 9.12, -1.81);
      }
    });
    batches = distant;
    drum(dark, 0, 9.12, -1.81, 4.8, .63, 3.63);
    drum(white, 0, 9.75, -1.81, 1.76, 1.54, 1.4);
    drum(copper, 0, 11.29, -1.81, 1.01, 9.45, .8);
    drum(copper, 0, 20.74, -1.81, .8, 1.52, 2.39);
    hoop(brass, 0, 22.25, -1.81, 2.96, .94, true);
    dome(copper, 0, 22.24, -1.81, 2.12, .81);
    batches = shell;
    hoop(ice, 0, 22.2, -1.81, 4.02, .063, true);
    for (const s of sides) {
      windows(s, 4, 4, 2.15, 5.8);
      const x = s * 8.3;
      drum(dark, x, base, 7, 1.03, 9);
      colliders.push({ type: 'circle', x, z: 7, r: 1.56 });
      for (let j = 0; j < 14; j++) drum(j % 4 ? copper : ice, x, 1.3 + j * .56, 7, 1.18, .29);
      hoop(copper, x, 10.15, 7, 1.57, .68, true);
      drum(ice, x, 9.6, 7, .11, 2.5);
      for (const z of [-7, -4, -1, 2, 4.25]) {
        const arch = new THREE.TorusGeometry(11.29, .19, 5, n, Math.PI * .359);
        put(copper, arch, 0, 9.11, z, [0, 0, s === 1 ? 0 : Math.PI * .641]);
      }
      detail(() => {
        for (let i = 0; i <= 8; i++) {
          const a = i * .14, y = 9.11 + 11.3 * Math.sin(a);
          rod(i % 3 ? 'verdigris' : brass, [s * 11.3 * Math.cos(a), y, -7], [s * 11.3 * Math.cos(a), y, 4.25], .082);
        }
        for (let i = 0; i < 6; i++) {
          const a = i * TAU / 6;
          rod(brass, [x + 1.4 * Math.sin(a), 1, 7 + 1.4 * Math.cos(a)], [x + 1.4 * Math.sin(a), 9.89, 7 + 1.4 * Math.cos(a)], .051);
        }
      });
    }
    for (const z of [-7, 4.25]) rod(copper, [-4.85, 19.3, z], [4.85, 19.3, z], .17);
  } else if (snow) {
    for (const s of sides) {
      windows(s, 4, 4, 2.12, 4.85);
      for (const x of [3.45, 10.4]) pillar(s * x, 7, 8.65, 'velvet');
    }
    for (let k = 0; k < 3; k++) {
      const y = 8.6 + k * 4.4, w = 27 - k * 6.6, d = 19 - k * 4.5;
      if (k) slab('velvet', 0, y - 2.3, 0, w - 6, 2.3, d - 5);
      slab(timber, 0, y, 0, w, .45, d);
      roof(dark, 0, y + .45, 0, w, d, 2.9, w - 8, 1);
      roof(white, 0, y + .72, 0, w - .6, d - .4, 2.95, w - 8, 1);
      for (const s of sides) rod(timber, [s * (w / 2 - 3), y + .3, d / 2], [s * (w / 2 + .33), y + 1.23, d / 2], .24);
      detail(() => {
        for (let i = -Math.floor(w / 1.6); i <= Math.floor(w / 1.6); i++) {
          slab(timber, .78 * i, y - .22, d / 2 - 1.34, .24, .37, 3.06);
          slab(brass, .78 * i, y - .2, d / 2 + .2, .19, .26, .051);
        }
        if (k) for (let i = -3; i <= 3; i++) slab(amber, i * (w - 6) / 7, y - 1.36, (d - 5) / 2, (w - 6) / 9, .94, .105);
      });
    }
    // Cedar gate on the lantern road; paper screens and caps of snow.
    for (const s of sides) {
      const x = s * 3.64;
      pillar(x, 9.21, 6.53, 'velvet', .34);
      for (const i of [0, 1, 2, 3]) {
        const px = s * (4 + i * 2.12);
        for (let j = 1; j < 8; j++) slab(timber, px, 1.65 + .59 * j, 4.41, 1.35, .073, .11);
      }
      for (const px of [5.54, 8.87]) {
        drum(stone, s * px, base, 8.12, .42, 1.37, .21);
        slab(amber, s * px, 1.97, 8.12, .58, .88, .58);
        roof(dark, s * px, 2.85, 8.12, 1.39, 1.39, .58);
        roof(white, s * px, 2.96, 8.12, 1.28, 1.28, .61);
        colliders.push({ type: 'circle', x: s * px, z: 8.12, r: .47 });
      }
    }
    slab('velvet', 0, 5.34, 9.21, 9.54, .31, .37);
    slab(timber, 0, 6.53, 9.21, 10.7, .46, .86);
    slab(white, 0, 6.99, 9.21, 10.88, .16, .91);
    drum(brass, 0, 21, 0, .29, 2.65, .05);
  } else if (id === 'einstein') {
    // Shuttered Alpine house with a clock tower and a deep wooden balcony.
    const tile = 'velvet';
    roof(tile, 0, 8.6, -1.5, 25.5, 14.8, 5.8, 25.5);
    slab(stone, 0, 8.4, 1.7, 6, 7.9, 6);
    // Open lantern above the clock and the mirrored sun in its frame.
    slab(copper, 0, 16.3, 1.7, 6.87, .32, 6.87);
    for (const s of sides) for (const t of sides) drum(stone, 2.39 * s, 16.62, 1.7 + 2.39 * t, .31, 2.89);
    put(amber, new THREE.IcosahedronGeometry(1.08, 1), 0, 18, 1.7);
    roof(tile, 0, 19.51, 1.7, 7.3, 7.3, 5.48);
    put(amber, cyl(1.94, 1.94, .2, n), 0, 12.88, 4.7, [Math.PI / 2, 0, 0]);
    hoop(copper, 0, 12.88, 4.95, 1.94, .17);
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      put(dark, box(.13, i % 3 ? .25 : .42, .086), -1.38 * Math.sin(a), 12.88 + 1.38 * Math.cos(a), 4.96, [0, 0, a]);
    }
    for (const [x, y] of [[-1.1, 13.54], [.84, 14.23]]) rod(dark, [0, 12.88, 5], [x, y, 5], .095);
    for (const s of sides) {
      windows(s, 4.15, 3, 2.72, 2.37);
      windows(s, 4.15, 3, 2.72, 2.2, 5.85);
      slab(timber, s * 7.1, 5.22, 5.4, 9, .42, 3.2);
      slab(timber, s * 7.1, 6.72, 6.84, 9, .22, .25);
      for (let i = 0; i < 13; i++) slab(timber, s * (2.9 + i * .7), 5.6, 6.84, .21, 1.2, .23);
      for (const x of [3, 10.8]) pillar(s * x, 6.5, 5.22, timber, .28);
      arc(stone, s * 6.9, 2.42, 6.45, 3.48, .28);
      detail(() => {
        for (const row of [1.65, 5.85]) for (let i = 0; i < 3; i++) {
          const x = s * (4.15 + 2.72 * i);
          for (const edge of sides) {
            slab('verdigris', x + edge, row, 4.21, .46, 2.3, .19);
            for (let j = 0; j < 6; j++) slab(timber, x + edge, row + .21 + j * .35, 4.34, .44, .06, .12);
          }
        }
        for (let j = 0; j < 3; j++) {
          const x = s * (4.2 + j * 2.9);
          slab(copper, x, 6.26, 7.12, 2.4, .38, .49);
          for (let k = 0; k < 7; k++) put(k % 2 ? 'foliage' : 'velvet', new THREE.IcosahedronGeometry(.25), x - .98 + k * .327, 6.72, 7.14);
        }
      });
    }
  } else if (id === 'musichall') {
    // Project the real sunflower vault and its two opposing rib families
    // onto the smaller drum. Leave the oculus open above the pipes.
    const point = (a, t, outward = 0) => {
      const p = vault(a, t * SMAX, -outward).p;
      return new THREE.Vector3(p.x * 10.32 / RV, 9.34 + (p.y - YS) * .88, p.z * 10.32 / RV - 1.22);
    };
    const profile = Array.from({ length: 20 }, (_, i) => {
      const p = point(0, i / 19); return [p.x, p.y];
    });
    put(blue, lathe(profile, n * 2), 0, 0, -1.22);
    drum(copper, 0, 8.6, -1.22, 10.36, .74);
    hoop(brass, 0, profile.at(-1)[1], -1.22, profile.at(-1)[0], .23, true);
    for (const [count, slope, mat] of [[21, -34 / 21, brass], [34, 21 / 34, white]]) {
      for (let i = 0; i < count; i++) {
        const m = low ? 13 : 28, rib = t => point(TAU * i / count + slope * t * SMAX, t, .012);
        if (low && count === 34) batches = close;
        line(mat, Array.from({ length: m + 1 }, (_, j) => rib(j / m)), .067);
        batches = shell;
        if (count === 21) detail(() => {
          for (let j = 1; j < 7; j++) put(amber, new THREE.OctahedronGeometry(.109), ...rib(j / 7).toArray());
        });
      }
    }
    for (let i = -11; i <= 11; i++) {
      const h = 2.3 + Math.abs(i) * .61 + 1.42 * Math.cos(i * .62);
      const z = 8.2 - .016 * i * i;
      drum(brass, i, 7.83, z, .43, h);
      drum(amber, i, 7.73 + h, z, .47, .16);
      slab(dark, i, 8.43, z + .39, .4, .74, .1);
      slab(white, i, 7.18, 6, .95, .67, 4);
      if (![2, 6].includes((i + 14) % 7)) slab(dark, i + .5, 7.82, 5.45, .56, .44, 2.9);
    }
    for (const s of sides) {
      pillar(s * 10.7, 7, 7.2, brass);
      windows(s, 4.2, 3, 2.45, 4.7);
    }
    slab(brass, 0, 6.96, 6, 23.7, .22, 4.3);
  } else if (cave) {
    // A dark cleft under a broken limestone ridge, crowned by a radiant sun.
    for (const s of sides) for (let i = 0; i < 5; i++) {
      const h = 5.6 + Math.sin(i * 3.7 + s) * 1.9;
      const rock = new THREE.IcosahedronGeometry(1, 0).rotateY(i * 2.7).scale(3, h, 4.7);
      put(i % 2 ? copper : 'paving', rock, s * (5.55 + i * 1.55), h * .72, 1.85 - i * .48);
    }
    for (let i = -3; i <= 3; i++) {
      const rock = new THREE.DodecahedronGeometry(1).rotateY(i * 1.4).scale(3.65, 3.5, 5.5);
      put('paving', rock, i * 3.1, 10.45 + Math.cos(i * .85), .25);
    }
    for (const s of sides) {
      wall(s * 2.8, 6.27, s * 11.5, 4.34, 8);
      basin(s * 7.3, 8, 8.65, 3.2);
      for (let i = 0; i < 7; i++) drum(stone, s * (3.83 + 1.14 * i), base, 8 + Math.sin(i * 1.66) * .37, .51, .17);
      // A miniature cliff-top city above the mouth.
      for (let i = 0; i < 6; i++) {
        const x = s * (5.89 + i * 1.18), y = 15.4 + Math.sin(i * 2.1 + s) * 1.6;
        slab(white, x, 9, -1, 1.1, y - 9, 2.8);
        roof(brass, x, y, -1, 1.2, 2.9, 1.28);
        slab(amber, x, y - 1.95, .43, .34, 1.21, .14);
      }
    }
    put(amber, new THREE.SphereGeometry(2.5, n, 10), 0, 17.55, -2);
    for (let i = 0; i < 8; i++) arc(i % 2 ? brass : amber, 0, 17.55, -2.15, 3.28 + i * .59, .051);
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * i / 12, ray = r => [r * Math.cos(a), 17.55 + r * Math.sin(a), -2];
      rod(brass, ray(3), ray(i % 2 ? 4 : 5), .12);
    }
  } else if (id === 'forge') {
    for (const s of sides) {
      const x = s * 8;
      drum(dark, x, 8.6, -2, 2.9, 12, 1.7);
      for (let i = 0; i < 4; i++) drum(copper, x, 10 + i * 3, -2, 2.98 - i * .29, .46);
      drum(ember, x, 20.6, -2, 1.9, .44);
      windows(s, 4, 4, 2.12, 4.55);
      pillar(x, 7, 8.6, copper, .85);
    }
    slab(copper, 0, 8.6, 0, 25, .65, 17);
    drum(copper, 0, 9.25, 0, 5, 4.9, 3.85);
    for (const y of [10, 11.3, 12.6]) hoop(ember, 0, y, 0, 5.2 - (y - 9.25) * .23, .17, true);
    put(dark, lathe([[4.1, 14.15], [4.22, 14.66], [3.57, 15.94], [2.28, 16.75], [1.26, 16.9]], n), 0, 0, 0);
    hoop(ember, 0, 16.94, 0, 1.26, .16, true);
    for (const s of sides) {
      const x = s * 4.71;
      drum(dark, x, base, 8, 1.02, 1.6, .63);
      drum(copper, x, 2.2, 8, .72, 1.43, 1.42);
      drum(ember, x, 3.64, 8, 1.27, .066);
      hoop(brass, x, 3.7, 8, 1.4, .138, true);
      colliders.push({ type: 'circle', x, z: 8, r: 1.47 });
      detail(() => {
        for (const y of [1.16, 3.44, 6.01, 8.12]) drum(brass, s * 8, y, 7, .94, .21);
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8;
          rod(copper, [s * 8 + Math.cos(a) * 2.89, 9.25, -2 + Math.sin(a) * 2.89],
            [s * 8 + Math.cos(a) * 1.79, 20.55, -2 + Math.sin(a) * 1.79], .16);
        }
      });
    }
    arc(copper, 0, 5.3, 4.65, 2.88, .42);
    arc(ember, 0, 5.3, 4.96, 2.65, .066);
  } else {
    gallery(stone);
    for (const s of sides) windows(s, 4.3, 3, 2.7, 5);
    dome('verdigris', 0, 9.42, 0, 7.1, 5.9);
  }
  // Small relief and latticework use separate, shadowless batches which
  // only draw along this stretch of the promenade. Silhouettes never swap.
  const details = [], substitutes = [];
  let height = 0;
  for (const group of [shell, close, distant]) for (const [mat, list] of group) {
    const geo = merge(list);
    geo.computeBoundingBox();
    height = Math.max(height, geo.boundingBox.max.y);
    const mesh = K.mesh(geo, mat, { cast: group === shell });
    if (group === close) { details.push(mesh); mesh.visible = false; }
    if (group === distant) substitutes.push(mesh);
    object.add(mesh);
  }
  function update(eye) {
    if (!details.length) return;
    const d = eye.distanceToSquared(object.position);
    const near = d < ((low ? 52 : 83) + (details[0].visible ? 9 : 0)) ** 2;
    if (details[0].visible === near) return;
    for (const mesh of details) mesh.visible = near;
    for (const mesh of substitutes) mesh.visible = !near;
  }
  return { object, colliders, occluders, height, base, ground: plinth.ground, update };
}
