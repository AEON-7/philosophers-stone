// THIS PLACE'S OWN CROWD OF THINGS (after ../sight.js, createField).  The same three thicknesses by distance, and the same look; what differs is the cost:
//   · what stands nearest is drawn first, so that a painted column behind a painted column, or a roll behind a roll, is never worked out;
//   · where nothing throws a shadow (the low tier) there is no shadow shape: the shared field waits for the shadows to be drawn before it puts that shape
//     away, and at low they never are, so every column stood in the picture twice, the ones behind the eye too;
//   · `tall`: cells are split by height as well, for a wall of rolls.
import { THREE } from '../common.js';

/** items: Matrix4[] (or { m, c: colour }[]); levels, near to far: [{ geo, mat, upto }]; o: { cell, tall, shadow: index of the level that throws the shadow or -1, name }.  -> { object, levels, count, update } */
export function createField(engine, items, levels, { cell = 12, tall = 0, shadow = -1, receive = true, name = 'field' } = {}) {
  const object = new THREE.Group(), n = items.length, cells = new Map(), v = new THREE.Vector3(), sph = new THREE.Sphere(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), wide = new THREE.PerspectiveCamera(), throws = shadow >= 0 && engine.tier.shadows > 0;
  const mats = items.map(i => i.isMatrix4 ? i : i.m), cols = items.some(i => i.c !== undefined) ? items.map(i => new THREE.Color(i.c ?? 0xffffff)) : null;
  object.name = name; object.userData.items = { geo: levels[levels.length - 1].geo, mats };                    // for the test: what stands where, wherever one looks
  let big = 0; for (const l of levels) { l.geo.computeBoundingSphere(); big = Math.max(big, l.geo.boundingSphere.radius + l.geo.boundingSphere.center.length()); }
  mats.forEach((m, i) => { v.setFromMatrixPosition(m); const k = Math.floor(v.x / cell) + ',' + Math.floor(v.z / cell) + ',' + (tall ? Math.floor(v.y / tall) : 0); let c = cells.get(k); if (!c) cells.set(k, c = { ids: [], box: new THREE.Box3() }); c.ids.push(i); c.box.expandByPoint(v); c.r = Math.max(c.r || 0, big * m.getMaxScaleOnAxis()); });
  const list = [...cells.values()].map(c => { c.box.getBoundingSphere(sph); return { ids: c.ids, far: c.ids.length > 1 ? new Map() : null, at: sph.center.clone(), r: sph.radius + c.r, flat: sph.radius, d: 0 }; });
  const im = levels.map((l, i) => { const m = new THREE.InstancedMesh(l.geo, l.mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (cols) { m.setColorAt(0, cols[0]); m.instanceColor.setUsage(THREE.DynamicDrawUsage); } m.frustumCulled = false; m.castShadow = false; m.receiveShadow = receive; m.count = 0; m.name = name + '-' + i; object.add(m); return m; });
  let caster = null, drawn = false;                                                                             // the shadow is thrown by all of them, once
  if (throws) { caster = new THREE.InstancedMesh(levels[shadow].geo, levels[shadow].mat, n); mats.forEach((m, i) => caster.setMatrixAt(i, m)); caster.castShadow = true; caster.receiveShadow = receive; caster.frustumCulled = false; caster.name = name + '-shadow'; caster.onAfterShadow = () => { drawn = true; }; object.add(caster); if (cols) mats.forEach((m, i) => caster.setColorAt(i, cols[i])); }
  const last = { x: 1e9, y: 0, z: 0, q: new THREE.Quaternion(0, 0, 0, 0), fov: 0, aspect: 0 };
  function fill(camera) {
    const p = camera.position; last.x = p.x; last.y = p.y; last.z = p.z; last.q.copy(camera.quaternion); last.fov = camera.fov; last.aspect = camera.aspect;
    wide.position.copy(p); wide.quaternion.copy(camera.quaternion); wide.fov = Math.min(150, camera.fov + 24); wide.aspect = camera.aspect * 1.15; wide.near = camera.near; wide.far = camera.far; wide.updateProjectionMatrix(); wide.updateMatrixWorld(true);
    fr.setFromProjectionMatrix(pm.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse)); const count = levels.map(() => 0);
    for (const c of list) c.d = Math.max(0, c.at.distanceTo(p) - c.flat); list.sort((a, b) => a.d - b.d);
    for (const c of list) {
      let l = 0; while (l < levels.length && c.d > levels[l].upto) l++; if (l === levels.length) continue;
      sph.center.copy(c.at); sph.radius = c.r + 2; if (!fr.intersectsSphere(sph)) continue;
      if (c.far && c.d < 9) { for (const i of c.ids) { const e = mats[i].elements; c.far.set(i, (e[12] - p.x) ** 2 + (e[13] - p.y) ** 2 + (e[14] - p.z) ** 2); } c.ids.sort((a, b) => c.far.get(a) - c.far.get(b)); }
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

/** For how many pictures has the eye stood still?  0 while it moves.  What is dear and hardly changes (a reflection, dust in the light) is then drawn in turn, one of them in each picture. */
export function eyeStill() {
  const at = new THREE.Matrix4(), lens = new THREE.Matrix4(); let n = 0; at.elements[0] = NaN;
  return camera => { camera.updateMatrixWorld(); if (at.equals(camera.matrixWorld) && lens.equals(camera.projectionMatrix)) return ++n; at.copy(camera.matrixWorld); lens.copy(camera.projectionMatrix); return (n = 0); };
}
