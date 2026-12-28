// What need not be drawn is not drawn: groups that show only from where they can be seen, and instanced things in three
// thicknesses (near, middle, far).  Neither ever changes a material or a light, so nothing is compiled while walking.
import { THREE } from '../../core/engine.js';
import { shapeOf } from './walk.js';

/** Zones: `zone(object, shapes, { y: [low, high] })` shows the object only while the eye is inside one of the shapes (the shapes of walk.js).
 *  It appears at once and goes half a second after the eye has left, so a border never flickers.  Give a zone every spot from which
 *  the thing can be seen, a little generously.  A light may not be in a zone: that would change every shader in the place. */
export function createZones() {
  const list = [];
  return {
    list,
    zone(object, shapes, { y = [-1e9, 1e9] } = {}) {
      object.traverse(o => { if (o.isLight) throw new Error('zones: a light (' + (o.name || o.type) + ') may not be hidden; put it outside the group'); });
      const z = { object, shapes: [].concat(shapes).map(shapeOf), y, late: 0 }; list.push(z); return z;
    },
    update(t, dt, camera) {
      const p = camera.position;
      for (const z of list) {
        const inside = p.y >= z.y[0] && p.y <= z.y[1] && z.shapes.some(s => s.has(p.x, p.z));
        if (inside) { z.late = 0.5; z.object.visible = true; } else if (z.object.visible && (z.late -= dt) <= 0) z.object.visible = false;
      }
    },
    /** Everything shown (before the shadows and the reflections are drawn once). */
    all() { for (const z of list) { z.object.visible = true; z.late = 0.5; } },
  };
}

/** Instanced things without number.  items: Matrix4[] (or { m: Matrix4, c: colour }[]).  levels, near to far: [{ geo, mat, upto: 14 }, { geo, mat, upto: 60 }, { geo, mat, upto: 400 }]
 *  (metres; beyond the last nothing is drawn; `mat` should be the same material wherever it can).  o: { cell: 12, shadow: index of the level whose shape throws the shadow, or -1, still: true }.
 *  The shadow is thrown by all of them, once, wherever the visitor looks (still: true, with stillShadows); with moving shadows only what is drawn throws one.
 *  Returns { object, update(t, dt, camera) }: add the object, and put the field in the half's `parts`. */
export function createField(items, levels, { cell = 12, shadow = -1, still = true, receive = true, name = 'field' } = {}) {
  const object = new THREE.Group(), n = items.length, cells = new Map(), v = new THREE.Vector3(), sph = new THREE.Sphere(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), wide = new THREE.PerspectiveCamera(); object.name = name; object.userData.items = { geo: levels[levels.length - 1].geo, mats: items.map(i => i.isMatrix4 ? i : i.m) };      // for the test: what stands where, wherever one looks
  const mats = items.map(i => i.isMatrix4 ? i : i.m), cols = items.some(i => i.c !== undefined) ? items.map(i => new THREE.Color(i.c ?? 0xffffff)) : null;
  let big = 0; for (const l of levels) { l.geo.computeBoundingSphere(); big = Math.max(big, l.geo.boundingSphere.radius + l.geo.boundingSphere.center.length()); }
  mats.forEach((m, i) => { v.setFromMatrixPosition(m); const k = Math.floor(v.x / cell) + ',' + Math.floor(v.z / cell); let c = cells.get(k); if (!c) cells.set(k, c = { ids: [], box: new THREE.Box3() }); c.ids.push(i); c.box.expandByPoint(v); c.r = Math.max(c.r || 0, big * m.getMaxScaleOnAxis()); });
  const list = [...cells.values()].map(c => { c.box.getBoundingSphere(sph); return { ids: c.ids, at: sph.center.clone(), r: sph.radius + c.r, flat: sph.radius }; });
  const im = levels.map((l, i) => { const m = new THREE.InstancedMesh(l.geo, l.mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (cols) { m.setColorAt(0, cols[0]); m.instanceColor.setUsage(THREE.DynamicDrawUsage); } m.frustumCulled = false; m.castShadow = !still && i === shadow; m.receiveShadow = receive; m.count = 0; m.name = name + '-' + i; object.add(m); return m; });
  let caster = null, drawn = false;
  if (still && shadow >= 0) { caster = new THREE.InstancedMesh(levels[shadow].geo, levels[shadow].mat, n); mats.forEach((m, i) => caster.setMatrixAt(i, m)); caster.castShadow = true; caster.receiveShadow = receive; caster.frustumCulled = false; caster.name = name + '-shadow'; caster.onAfterShadow = () => { drawn = true; }; object.add(caster); if (cols) mats.forEach((m, i) => caster.setColorAt(i, cols[i])); }
  const last = { x: 1e9, y: 0, z: 0, q: new THREE.Quaternion(0, 0, 0, 0), fov: 0, aspect: 0 };
  function fill(camera) {
    const p = camera.position; last.x = p.x; last.y = p.y; last.z = p.z; last.q.copy(camera.quaternion); last.fov = camera.fov; last.aspect = camera.aspect;
    wide.position.copy(p); wide.quaternion.copy(camera.quaternion); wide.fov = Math.min(150, camera.fov + 24); wide.aspect = camera.aspect * 1.15; wide.near = camera.near; wide.far = camera.far; wide.updateProjectionMatrix(); wide.updateMatrixWorld(true);
    fr.setFromProjectionMatrix(pm.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse)); const count = levels.map(() => 0);
    for (const c of list) {
      const d = Math.max(0, c.at.distanceTo(p) - c.flat); let l = 0; while (l < levels.length && d > levels[l].upto) l++; if (l === levels.length) continue;
      sph.center.copy(c.at); sph.radius = c.r + 2; if (!fr.intersectsSphere(sph)) continue;
      for (const i of c.ids) { im[l].setMatrixAt(count[l], mats[i]); if (cols) im[l].setColorAt(count[l], cols[i]); count[l]++; }
    }
    im.forEach((m, i) => { m.count = count[i]; m.visible = count[i] > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
  return { object, count: n, levels: im,
    update(t, dt, camera) {
      if (caster && caster.visible && drawn) caster.visible = false;
      const p = camera.position, moved = Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z);
      if (moved > 1.5 || Math.abs(last.q.dot(camera.quaternion)) < 0.9976 || Math.abs(last.fov - camera.fov) > 4 || Math.abs(last.aspect - camera.aspect) > 0.05) fill(camera);
    } };
}
