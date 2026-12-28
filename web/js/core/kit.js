// The architecture kit: parametric classical builders that return Parts
//   { object, colliders, slots, ground(x,z) }   (see docs/KIT.md)
// Geometry is merged per material or instanced, so a whole rotunda is a handful of draw calls.
import { THREE } from './engine.js';
import { MeshBuilder, Profile, lathe, sweepLine, merge, place, prep, box, cyl, groundOcc, setWeather, fixWinding, TAU, mulberry32 } from './geo.js';
import { columnGeometry } from './kit-column.js';
import { domeGeometry, drumGeometry } from './kit-dome.js';
import { addProps } from './kit-props.js';
import { placeOccluders } from './sight.js';

export function createKit(engine, M, F = null) {
  const tierDetail = engine.tier.detail;
  const shadows = engine.tier.shadows > 0;
  const geoCache = new Map();

  function mesh(geo, mat, { cast = true, receive = true, name } = {}) {
    const m = new THREE.Mesh(geo, typeof mat === 'string' ? M.get(mat) : mat);
    m.castShadow = cast && shadows; m.receiveShadow = receive && shadows; if (name) m.name = name;
    m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
  function part(object, colliders = [], slots = [], ground = null, occluders = []) { return { object, colliders, slots, ground: ground || (() => 0), occluders }; }
  const D = (d) => Math.min(d ?? 2, tierDetail === 0 ? 1 : 2);

  // ------------------------------------------------------------------ entablature profile
  /** Closed cross-section (x outward, y up) of architrave + frieze + cornice, molded on both sides. */
  function entProfile(h, w, { sides = 2, res = 4 } = {}) {
    const p = new Profile(-w / 2, 0, res);
    const side = (q, s) => {
      // one face, bottom -> top, s = +1 (outer, +x) ; built in +x then mirrored
      const pts = [];
      const P = new Profile(w / 2, 0, res);
      P.up(0.09 * h, 0.1).out(0.012 * h).up(0.1 * h).out(0.012 * h).up(0.09 * h).cyma(0.035 * h, 0.03 * h, true).up(0.015 * h)
        .to(w / 2 + 0.01 * h, P.y).up(0.27 * h, 0.05)
        .ovolo(0.04 * h, 0.04 * h).up(0.06 * h, 0.35).ovolo(0.035 * h, 0.04 * h).out(0.02 * h)
        .out(0.2 * h, 0.4).up(0.11 * h).cyma(0.09 * h, 0.07 * h).up(0.02 * h).to(0, P.y);
      for (const pt of P.pts) pts.push([pt[0] * s, pt[1], pt[2], pt[3]]);
      return pts;
    };
    const right = side(p, 1);
    const pts = [[-w / 2, 0, 0.3, true], ...right];
    if (sides === 2) { const left = side(p, -1).reverse(); pts.push(...left.slice(1)); }
    else { pts.push([-w / 2, right[right.length - 1][1], 0, true]); }
    pts.push([-w / 2, 0, 0.3, true]);
    return pts;
  }

  const K = {
    M, mesh, part,
    /** Single column. opts: height=11, order='corinthian', flutes, detail=2, diameter, stone='travertine', capital=stone */
    column(o = {}) {
      const g = columnGeometry({ ...o, detail: D(o.detail) });
      const grp = new THREE.Group();
      grp.add(mesh(g.stone, o.stone || 'travertine'));
      if (g.capital) grp.add(mesh(g.capital, o.capital || o.stone || 'travertine'));
      return part(grp, [{ type: 'circle', x: 0, z: 0, r: g.D * 0.75 }], [], null);
    },

    /** Ring of instanced columns + optional ring entablature.
     *  opts: radius=13, count=16, height=11, order, phase (rad, default half a bay), skip:[i], entablature=true, stone, capital, detail */
    colonnadeRing(o = {}) {
      const R = o.radius ?? 13, n = o.count ?? 16, H = o.height ?? 11, phase = o.phase ?? Math.PI / n;
      const key = JSON.stringify(['col', H, o.order, o.flutes, D(o.detail), o.diameter]);
      let g = geoCache.get(key);
      if (!g) { g = columnGeometry({ height: H, order: o.order, flutes: o.flutes, detail: D(o.detail), diameter: o.diameter }); geoCache.set(key, g); }
      const skip = new Set(o.skip || []);
      const idx = []; for (let i = 0; i < n; i++) if (!skip.has(i)) idx.push(i);
      const grp = new THREE.Group();
      const mk = (geo, mat) => {
        const im = new THREE.InstancedMesh(geo, typeof mat === 'string' ? M.get(mat) : mat, idx.length);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
        idx.forEach((i, k) => { const a = phase + i * TAU / n; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); m4.compose(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(k, m4); });
        im.castShadow = shadows; im.receiveShadow = shadows; im.computeBoundingSphere();
        grp.add(im);
      };
      mk(g.stone, o.stone || 'travertine');
      if (g.capital) mk(g.capital, o.capital || o.stone || 'travertine');
      const colliders = idx.map(i => { const a = phase + i * TAU / n; return { type: 'circle', x: Math.cos(a) * R, z: Math.sin(a) * R, r: g.D * 0.75 }; });
      const slots = idx.map(i => { const a = phase + (i + 0.5) * TAU / n, r = R - 2.2; return { kind: 'floor', pos: [Math.cos(a) * r, 0, Math.sin(a) * r], normal: [-Math.cos(a), 0, -Math.sin(a)], w: 2, h: 3 }; });
      if (o.entablature !== false) {
        const e = K.entablature({ radius: R, height: o.entHeight ?? H * 0.2, width: g.D * 0.92, detail: o.detail, stone: o.entStone || o.stone });
        e.object.position.y = H; e.object.updateMatrix(); e.object.traverse(c => c.updateMatrix && c.updateMatrix());
        grp.add(e.object);
      }
      return part(grp, colliders, slots);
    },

    /** Entablature, round (radius) or straight (length).  opts: height=2.2, width=1.1, radius | length, sides=2, dentils=true, stone */
    entablature(o = {}) {
      const h = o.height ?? 2.2, w = o.width ?? 1.1, det = D(o.detail);
      const prof = entProfile(h, w, { sides: o.sides ?? 2, res: det >= 2 ? 4 : 2 });
      const geos = [];
      if (o.radius) {
        const R = o.radius;
        const segs = det >= 2 ? 192 : 96;
        geos.push(lathe(prof.map(p => [R + p[0], p[1], p[2], p[3]]), segs, { a0: o.a0 ?? 0, a1: o.a1 ?? TAU, wea: o.wea ?? 0 }));
        if (o.dentils !== false && det >= 1) {
          const yD = h * (0.09 + 0.1 + 0.09 + 0.035 + 0.015 + 0.27 + 0.04) + 0.003;
          const dw = 0.07 * h, dh = 0.06 * h, dd = 0.05 * h;
          for (const s of (o.sides ?? 2) === 2 ? [1, -1] : [1]) {
            const r = R + s * (w / 2 + 0.01 * h + 0.04 * h + dd / 2);
            const A0 = o.a0 ?? 0, A1 = o.a1 ?? TAU, full = A1 - A0 > TAU - 1e-3;
            const count = Math.max(1, Math.floor((A1 - A0) * r / (dw * 1.8)));
            for (let k = 0; k < count; k++) { const a = full ? k / count * TAU : A0 + (k + 0.5) / count * (A1 - A0); const b = box(dw, dh, dd); place(b, [Math.cos(a) * r, yD, Math.sin(a) * r], -a + Math.PI / 2); geos.push(b); }
          }
        }
      } else {
        const L = o.length ?? 10;
        const g = sweepLine(prof, L, { wea: o.wea ?? 0 }); geos.push(g);
        if (o.dentils !== false && det >= 1) {
          const yD = h * (0.09 + 0.1 + 0.09 + 0.035 + 0.015 + 0.27 + 0.04) + 0.003;
          const dw = 0.07 * h, dh = 0.06 * h, dd = 0.05 * h, z = w / 2 + 0.01 * h + 0.04 * h + dd / 2;
          const count = Math.floor(L / (dw * 1.8));
          for (let k = 0; k < count; k++) { const b = box(dw, dh, dd); place(b, [-L / 2 + (k + 0.5) * L / count, yD, z]); geos.push(b); }
        }
      }
      const g = merge(geos);
      if (o.wea) setWeather(g, o.wea);
      return part(mesh(g, o.stone || 'travertine'));
    },

    /** Coffered dome.  opts: radius=18, height=radius, springY=0, rings=5, coffers=28, oculus=3.5, shell='coffered'|'smooth',
     *  exterior=true, wall=5, extBase=2.5, ribStone='travertine', panel='lapis', rosette='gold', outer='travertine' */
    dome(o = {}) {
      const g = domeGeometry({ ...o, detail: D(o.detail) });
      const grp = new THREE.Group();
      grp.add(mesh(g.shell, o.ribStone || 'alabaster', { name: 'dome-shell' }));
      if (g.panels) grp.add(mesh(g.panels, o.panel || 'lapis'));
      if (g.rosettes) grp.add(mesh(g.rosettes, o.rosette || 'gold', { cast: false }));
      grp.add(mesh(merge([g.oculusLip]), o.rosette || 'gold'));
      grp.add(mesh(g.throat, o.ribStone || 'alabaster'));
      if (g.exterior) grp.add(mesh(g.exterior, o.outer || 'travertine', { name: 'dome-exterior' }));
      // sight: the outer shell (or the inner one when there is no exterior), open at the oculus
      const a = o.radius ?? 18, y0 = o.springY ?? 0;
      const p = part(grp, [], [], null, [{ type: 'dome', x: 0, z: 0, r: o.exterior === false ? a : a + (o.wall ?? 5) * 0.9, h: g.yOut - y0, y: y0, oculus: o.oculus ?? 3.5 }]);
      p.info = { yIn: g.yIn, yOut: g.yOut };
      return p;
    },

    /** Drum wall.  opts: radius=18 (inner), height=16, thickness=5, doors:[{angle,width,height}], niches:[{angle,width,height,sill,depth}] */
    drum(o = {}) {
      const g = drumGeometry({ ...o, detail: D(o.detail) });
      const grp = new THREE.Group();
      grp.add(mesh(merge([g.inner, g.reveals, g.top]), o.stone || 'travertine', { name: 'drum-inner' }));
      grp.add(mesh(g.outer, o.outerStone || o.stone || 'travertine', { name: 'drum-outer' }));
      const gaps = (o.doors || []).map(d => { const h = Math.asin(d.width / 2 / g.Ri) + 0.01; return [d.angle - h, d.angle + h]; });
      const gapsO = (o.doors || []).map(d => { const h = Math.asin(d.width / 2 / g.Ro) + 0.01; return [d.angle - h, d.angle + h]; });
      // sight: one wall as thick as the drum, open at the doors (parallel jambs) up to their heads
      const wall = { type: 'ring', x: 0, z: 0, r: (g.Ri + g.Ro) / 2, t: (g.Ro - g.Ri) / 2, y0: 0, y1: o.height ?? 16, doors: (o.doors || []).map(d => ({ angle: d.angle, width: d.width, top: d.height })) };
      return part(grp, [{ type: 'ring', x: 0, z: 0, r: g.Ri, gaps }, { type: 'ring', x: 0, z: 0, r: g.Ro, gaps: gapsO }], g.slots, null, [wall]);
    },

    /** Lathe a molding profile around the axis, split around door gaps.  arcs: [[a0,a1]...] */
    ringMolding(profile, { arcs = null, segs = 160, stone = 'travertine', wea = 0 } = {}) {
      const geos = [];
      if (!arcs) geos.push(lathe(profile, segs, { wea }));
      else for (const [a0, a1] of arcs) geos.push(lathe(profile, Math.max(4, Math.round(segs * (a1 - a0) / TAU)), { a0, a1, wea }));
      return part(mesh(merge(geos), stone));
    },

    /** Straight or round flight of steps.  opts: width=8, count=5, rise=0.18, run=0.42  | radius (round, outer) */
    steps(o = {}) {
      const n = o.count ?? 5, rise = o.rise ?? 0.18, run = o.run ?? 0.42;
      let g;
      if (o.radius) {
        const p = new Profile(o.radius, 0, 2);
        for (let k = 0; k < n; k++) { p.up(rise, k === 0 ? 0.3 : 0.15); p.out(-run); }
        p.to(o.inner ?? 0, p.y);
        g = lathe(p, o.segs ?? 128, { wea: o.wea ?? 0.6, a0: o.a0 ?? 0, a1: o.a1 ?? TAU });
      } else {
        const W = o.width ?? 8, geos = [];
        // stacked slabs rising toward -Z; the front (lowest) edge is at z = +run*n/2
        for (let k = 0; k < n; k++) { const depth = run * (n - k); const b = box(W, rise, depth, { occBottom: k === 0 ? 0.3 : 0.12, wea: o.wea ?? 0.5 }); place(b, [0, rise * k, -run * n / 2 + depth / 2]); geos.push(b); }
        g = merge(geos);
      }
      const ground = o.radius ? ((x, z) => { const r = Math.hypot(x, z); const k = Math.floor((o.radius - r) / run) + 1; return Math.max(0, Math.min(n, k)) * rise; })
        : ((x, z) => { const W = o.width ?? 8, depth = run * n; if (Math.abs(x) > W / 2 || Math.abs(z) > depth / 2) return 0; const k = Math.floor((depth / 2 - z) / run) + 1; return Math.min(n, Math.max(0, k)) * rise; });
      return part(mesh(g, o.stone || 'travertine'), [], [], ground);
    },

    /** Molded pedestal.  opts: w=1, h=1.1, d=w, round=false, stone='travertine' */
    plinth(o = {}) {
      const w = o.w ?? 1, h = o.h ?? 1.1, dd = o.d ?? w;
      let g;
      if (o.round) {
        const r = w / 2, p = new Profile(r * 1.15, 0, 4);
        p.up(h * 0.08, 0.3).cyma(h * 0.07, -r * 0.1, true).to(r * 0.95, p.y).up(h * 0.66).cyma(h * 0.08, r * 0.1).out(r * 0.06).up(h * 0.06).out(r * 0.04).up(h * 0.05).to(0, p.y);
        g = lathe(p, 64, { wea: o.wea ?? 0 });
      } else {
        const geos = [box(w * 1.16, h * 0.1, dd * 1.16, { occBottom: 0.35 }), place(box(w * 1.06, h * 0.06, dd * 1.06), [0, h * 0.1, 0]), place(box(w, h * 0.66, dd), [0, h * 0.16, 0]),
          place(box(w * 1.08, h * 0.08, dd * 1.08), [0, h * 0.82, 0]), place(box(w * 1.16, h * 0.1, dd * 1.16), [0, h * 0.9, 0])];
        g = merge(geos);
      }
      return part(mesh(g, o.stone || 'travertine'), [{ type: 'circle', x: 0, z: 0, r: Math.max(w, dd) * 0.62 }], [{ kind: 'plinth', pos: [0, h, 0], normal: [0, 1, 0], w, h: w }]);
    },

    /** Polished stone floor disc (or annulus) with an inlaid pattern.
     *  opts: radius=18, inner=0, y=0, material='nero', pattern: null|'seed' (+ seed, sectileIn, sectileOut, cells, styIn, styOut, slabs, ringStep, inlay), mirror=false, segs=128 */
    floor(o = {}) {
      const R = o.radius ?? 18;
      const geo = o.inner ? new THREE.RingGeometry(o.inner, R, o.segs ?? 128, 1) : new THREE.CircleGeometry(R, o.segs ?? 128);
      geo.rotateX(-Math.PI / 2); prep(geo);
      const pat = o.pattern ? { ...(typeof o.pattern === 'object' ? o.pattern : {}), cx: o.cx || 0, cz: o.cz || 0 } : null;
      const mat = (o.material || 'nero') === 'nero' ? M.get('nero', { pattern: pat, mirror: !!o.mirror }) : M.get(o.material, o.matOpts || {});
      const m = mesh(geo, mat, { cast: false });
      m.position.y = o.y ?? 0; m.updateMatrix();
      return part(m, [], [], () => o.y ?? 0);
    },
  };

  // ------------------------------------------------------------------ composite buildings
  /** Pantheon-type rotunda: podium, drum with doors + niches, inner colonnade, coffered dome, polished floor.
   *  opts: radius=18 (interior), thickness=5, springY=16, domeHeight=20, floorY=1.5, podiumSteps=6, oculus=3.5,
   *  columns:{count=16, radius=13, height=11, order='corinthian', capital='gold'}, doors:[...], niches=true, mirror */
  K.rotunda = function (o = {}) {
    const Ri = o.radius ?? 18, T = o.thickness ?? 5, Ro = Ri + T, F = o.floorY ?? 1.5, spring = o.springY ?? 16, dh = o.domeHeight ?? 20;
    const extBase = o.extBase ?? 2.6;
    const col = { count: 16, radius: 13, height: 11, order: 'corinthian', capital: 'gold', ...(o.columns || {}) };
    const doors = o.doors ?? [
      { angle: Math.PI / 2, width: 5.6, height: 10.5 }, { angle: -Math.PI / 2, width: 3.4, height: 6.8 },
      { angle: 0, width: 3.4, height: 6.8 }, { angle: Math.PI, width: 3.4, height: 6.8 }];
    const grp = new THREE.Group(); const colliders = []; const slots = []; const occluders = [];
    const add = (p, y = 0) => { p.object.position.y += y; p.object.updateMatrix(); grp.add(p.object); colliders.push(...p.colliders); slots.push(...p.slots.map(s => ({ ...s, pos: [s.pos[0], s.pos[1] + y, s.pos[2]] })));
      occluders.push(...placeOccluders(p.occluders, { y })); return p; };
    // niches in the bays between doors (bays are centred on multiples of 2pi/count)
    const niches = [];
    if (o.niches !== false) {
      const n = col.count;
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n;
        if (doors.some(d => Math.abs(Math.atan2(Math.sin(a - d.angle), Math.cos(a - d.angle))) < 0.2)) continue;
        niches.push({ angle: a, width: 2.6, height: 4.6, sill: 0.95, depth: 1.1 });
      }
    }
    // podium (round steps) under the whole building
    const pr = Ro + (o.podiumApron ?? 4), nSteps = o.podiumSteps ?? 6, rise = F / nSteps, run = 0.42;
    const pod = new Profile(pr + nSteps * run, 0, 2);
    for (let k = 0; k < nSteps; k++) { pod.up(rise, k === 0 ? 0.35 : 0.12); pod.out(-run); }
    pod.to(Ri + 0.2, F);
    add(part(mesh(lathe(pod, 192, { wea: 0.5 }), 'paving', { name: 'podium' })));
    // interior floor
    add(K.floor({ radius: Ri + 0.15, y: F + 0.002, pattern: { seed: 3.1, sectileIn: 7.4, sectileOut: 11.4, cells: 24, styIn: col.radius - 0.95, styOut: col.radius + 0.95, slabs: 32, ringStep: 1.7, inlay: 0.85, ...(o.floorPattern || {}) }, mirror: o.mirror, segs: 160 }));
    // thresholds through the door passages
    // (they tuck 3 cm under the floor's rim, 1 mm below it: the old 0.45 m overlap at exactly the floor's height z-fought)
    for (const d of doors) { const ax = [Math.cos(d.angle), Math.sin(d.angle)]; const r0 = Ri + 0.12, r1 = Ri + T + 0.3, L = r1 - r0; const b = box(d.width + 0.02, 0.05, L); place(b, [ax[0] * (r0 + L / 2), F - 0.049, ax[1] * (r0 + L / 2)], -d.angle + Math.PI / 2); add(part(mesh(b, 'paving', { cast: false }))); }
    // drum
    const drum = add(K.drum({ radius: Ri, thickness: T, height: spring + extBase, doors, niches, detail: o.detail, stone: o.wallStone || M.get('travertine', { tint: 0xb4a898, ashlar: { radial: true, course: 1.1, block: 2.4, joint: 0.003, strength: 0.35 } }), outerStone: o.outerStone || M.get('travertine', { ashlar: { radial: true, course: 0.9, block: 2.2, joint: 0.005, strength: 0.5 } }) }), F);
    // moldings: inner dado + base, inner springline cornice, exterior base, string course, top cornice
    const gapArcs = (R, margin = 0.02) => {
      const gaps = doors.map(d => { const h = Math.asin(d.width / 2 / R) + margin; return [d.angle - h, d.angle + h]; }).sort((a, b) => a[0] - b[0]);
      const arcs = []; for (let k = 0; k < gaps.length; k++) { const a0 = gaps[k][1], a1 = gaps[(k + 1) % gaps.length][0] + (k === gaps.length - 1 ? TAU : 0); arcs.push([a0, a1]); }
      return arcs;
    };
    const pIn = new Profile(Ri, 0, 3); pIn.to(Ri - 0.12, 0).up(0.22, 0.4).cyma(0.08, 0.1, true).to(Ri, pIn.y);
    const baseIn = pIn.pts.map(p => [p[0], p[1], p[2], p[3]]);
    add(K.ringMolding(baseIn, { arcs: gapArcs(Ri), stone: 'travertine' }), F);
    // inner sill course at niche sill height and the springline cornice
    const sc = new Profile(Ri, -0.18, 3); sc.to(Ri - 0.06, -0.18).up(0.1).cyma(0.08, -0.08).to(Ri, sc.y);
    const cor = new Profile(Ri, -1.0, 4); cor.to(Ri - 0.05, -1.0).up(0.3).out(-0.04).up(0.25).ovolo(0.12, -0.12).up(0.08).out(-0.35).up(0.18).cyma(0.12, -0.1).to(Ri, cor.y);
    add(K.ringMolding(cor.pts, { stone: 'alabaster', segs: 192 }), F + spring);
    // attic zone: pilasters between the colonnade entablature and the springline
    const attic0 = col.height + col.height * 0.2 + 0.05, atticH = spring - 1.0 - attic0;
    if (atticH > 0.6) {
      const geos = []; const n = col.count * 2;
      for (let i = 0; i < n; i++) { const a = (i + 0.5) * TAU / n; const b = box(0.7, atticH, 0.16); place(b, [Math.cos(a) * (Ri - 0.06), attic0, Math.sin(a) * (Ri - 0.06)], -a + Math.PI / 2); geos.push(b); }
      add(part(mesh(merge(geos), 'travertine')), F);
      const ab = new Profile(Ri, attic0 - 0.25, 3); ab.to(Ri - 0.2, ab.y).up(0.25).cyma(0.1, 0.15).to(Ri, ab.y);
      add(K.ringMolding(ab.pts, { stone: 'travertine', segs: 192 }), F);
    }
    // niche aediculae: slim pilasters + a little pediment over each niche
    if (niches.length) {
      const geos = [];
      for (const n of niches) {
        const ax = new THREE.Vector3(Math.cos(n.angle), 0, Math.sin(n.angle)), tg = new THREE.Vector3(-Math.sin(n.angle), 0, Math.cos(n.angle));
        const hw = n.width / 2 + 0.28, d = Math.sqrt(Ri * Ri - hw * hw) - 0.12;
        for (const s of [-1, 1]) { const b = box(0.36, n.sill + n.height + 0.1, 0.3); const c = ax.clone().multiplyScalar(d).addScaledVector(tg, s * hw); place(b, [c.x, 0, c.z], -n.angle + Math.PI / 2); geos.push(b); }
        const top = n.sill + n.height + 0.1, L = n.width + 1.0;
        const lint = sweepLine(new Profile(0.0, 0, 3).to(0.18, 0).up(0.3).ovolo(0.08, 0.08).up(0.06).out(0.06).up(0.1).to(-0.15, 0.54).to(-0.15, 0).pts.map(p => [p[0], p[1], p[2], p[3]]), L);
        const c = ax.clone().multiplyScalar(d + 0.02); place(lint, [c.x, top, c.z], -n.angle - Math.PI / 2); geos.push(lint);
        // pediment: triangular prism
        const tri = new THREE.Shape(); tri.moveTo(-L / 2, 0); tri.lineTo(L / 2, 0); tri.lineTo(0, 0.62); tri.lineTo(-L / 2, 0);
        const pg = new THREE.ExtrudeGeometry(tri, { depth: 0.32, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }); prep(pg);
        pg.translate(0, 0, -0.16);
        place(pg, [c.x, top + 0.54, c.z], -n.angle - Math.PI / 2); geos.push(pg);
      }
      add(part(mesh(merge(geos), 'travertine')), F);
    }
    // inner colonnade
    const ring = add(K.colonnadeRing({ ...col, phase: Math.PI / col.count, detail: o.detail, stone: col.stone || 'travertine', entStone: 'travertine' }), F);
    // dome
    const dome = add(K.dome({ radius: Ri, height: dh, springY: spring, oculus: o.oculus ?? 3.5, wall: T, extBase, drumOuter: Ro, rings: o.rings ?? 5, coffers: o.coffers ?? 28, detail: o.detail, ribStone: 'alabaster',
      outer: o.domeStone || M.get('travertine', { tint: 0xe8e2da, ashlar: { radial: true, course: 0.95, block: 2.3, joint: 0.006, strength: 0.55 } }) }), F);
    // exterior moldings (split at the doors)
    const eb = new Profile(Ro + 0.45, 0, 3); eb.up(0.35, 0.3).cyma(0.18, -0.2, true).up(0.12).to(Ro, eb.y);
    add(K.ringMolding(eb.pts, { arcs: gapArcs(Ro), stone: 'travertine', wea: 1 }), F);
    const strY = 11.6;
    const st = new Profile(Ro, strY - 0.4, 3); st.out(0.12).up(0.2).ovolo(0.15, 0.18).up(0.15).to(Ro, st.y);
    add(K.ringMolding(st.pts, { stone: 'travertine', wea: 1, segs: 192 }), F);
    const tc = new Profile(Ro, spring + extBase - 1.4, 4); tc.out(0.1).up(0.5).out(0.08).up(0.3).ovolo(0.12, 0.15).up(0.1).out(0.5).up(0.24).cyma(0.18, 0.16).up(0.05).to(Ro - 0.3, tc.y);
    add(K.ringMolding(tc.pts, { stone: 'travertine', wea: 1, segs: 192 }), F);
    colliders.push({ type: 'ring', x: 0, z: 0, r: pr + nSteps * run + 0.01, gaps: [[-Math.PI, Math.PI]] });
    const ground = (x, z) => { const r = Math.hypot(x, z); if (r < Ri + T + (o.podiumApron ?? 4)) return F; const k = Math.floor((pr + nSteps * run - r) / run); return Math.max(0, Math.min(nSteps, k)) * rise; };
    for (const w of occluders) if (w.type === 'ring') w.y0 = 0;                // the podium under the drum is as solid as the wall on it
    const p = part(grp, colliders, slots, ground, occluders);
    p.info = { Ri, Ro, F, spring, domeTop: dome.info.yIn + F, oculusTop: dome.info.yOut + F, podiumR: pr + nSteps * run, columns: col, doors, niches };
    return p;
  };

  addProps(K, { engine, M, F, mesh, part, D, shadows, geoCache, entProfile });
  return K;
}
