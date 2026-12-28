// Hero scene: the Commons.  A Pantheon-type rotunda at the centre of a great travertine plaza,
// built entirely from the kit.  Interior: coffered lapis dome, gilt Corinthian ring, polished nero
// floor with a Seed-of-Life inlay, an altar with a selenite crystal under a warm oculus shaft.
import { THREE } from './engine.js';
import { HeightFog, setFogSun } from './glsl.js';
import { createMaterials } from './materials.js';
import { createSky } from './sky.js';
import { createKit } from './kit.js';
import { createFx } from './fx.js';
import { createMirror } from './reflect.js';
import { mulberry32, TAU, lathe, Profile, prep } from './geo.js';

/** Instance every mesh of a Part at the given matrices (cheap groves, rows of props). */
function instancePart(p, matrices, shadows) {
  const grp = new THREE.Group();
  p.object.updateMatrixWorld(true);
  p.object.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m.clone().multiply(o.matrixWorld)));
    im.castShadow = shadows; im.receiveShadow = shadows; im.computeBoundingSphere();
    grp.add(im);
  });
  return grp;
}

export async function buildHero(engine, opts = {}) {
  const tier = engine.tier;
  const shadows = tier.shadows > 0;
  const scene = new THREE.Scene();
  const M = createMaterials(engine);
  const sky = createSky(engine, opts.preset || 'bluehour', M);
  const F = createFx(engine, M);
  const K = createKit(engine, M, F);

  // ------------------------------------------------------------------ dimensions
  const Ri = 18, T = 5, Ro = Ri + T, FL = 1.5, spring = 16, domeH = 20;

  // ------------------------------------------------------------------ atmosphere + light
  scene.add(sky.object);
  scene.environment = sky.env;
  scene.environmentIntensity = 1.0;
  setFogSun(sky.sunDir, sky.colors.horizon.clone().multiplyScalar(0.2), 0, 0.0005);
  const fog = new HeightFog(sky.colors.fog, 0.0036, 0.06);
  scene.fog = fog;

  const hemi = new THREE.HemisphereLight(sky.colors.fill, 0x0c0a14, 0.35);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(sky.colors.key, 2.4);
  key.position.copy(sky.sunDir).multiplyScalar(120);
  key.target.position.set(0, 0, 4);
  scene.add(key, key.target);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(tier.shadows, tier.shadows);
    const s = key.shadow.camera; s.left = -48; s.right = 48; s.top = 48; s.bottom = -48; s.near = 40; s.far = 230;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.05;
  }
  const rim = new THREE.DirectionalLight(sky.colors.rim, 0.45);
  rim.position.copy(sky.moonDir).multiplyScalar(100);
  scene.add(rim);

  // ------------------------------------------------------------------ ground, plaza, avenue
  const ground = new THREE.Mesh(prep(new THREE.CircleGeometry(1600, 96).rotateX(-Math.PI / 2)), M.get('grass'));
  ground.position.y = -0.03; ground.receiveShadow = shadows; ground.matrixAutoUpdate = false; ground.updateMatrix();
  scene.add(ground);
  const plazaR = 96;
  const plaza = K.floor({ radius: plazaR, material: 'paving', matOpts: { pattern: { kind: 'radial', w: 1.8, d: 1.2 } }, y: 0, segs: 192 });
  scene.add(plaza.object);
  // plaza curb
  const curb = new Profile(plazaR + 0.6, -0.03, 3); curb.up(0.22, 0.4).ovolo(0.06, 0.05).to(plazaR, curb.y).to(plazaR, 0.0);
  scene.add(K.mesh(lathe(curb, 256, { wea: 0.6 }), 'travertine', { cast: false }));
  // distant ridges close the horizon (two layers, fogged to silhouettes)
  scene.add(K.range({ radius: 1380, height: 300, seed: 5 }).object, K.range({ radius: 820, height: 120, seed: 11 }).object);
  // processional avenue: a raised way with curbs, from the portico steps to the south
  const avW = 11, av0 = 37.6, av1 = 240;
  {
    const av = new THREE.Mesh(prep(new THREE.BoxGeometry(avW, 0.06, av1 - av0).translate(0, 0.03, (av0 + av1) / 2)), M.get('paving', { pattern: { kind: 'grid', w: 2.1, d: 1.05, cz: 0.45 }, tint: 0xf4ece0 }));
    av.receiveShadow = shadows; av.matrixAutoUpdate = false; av.updateMatrix(); scene.add(av);
    const run = new THREE.Mesh(prep(new THREE.BoxGeometry(2.6, 0.02, av1 - av0).translate(0, 0.07, (av0 + av1) / 2)), M.get('paving', { pattern: { kind: 'grid', w: 2.6, d: 1.3 }, tint: 0x8c8496 }));
    run.receiveShadow = shadows; run.matrixAutoUpdate = false; run.updateMatrix(); scene.add(run);
    const cg = [];
    for (const sx of [-1, 1]) cg.push(prep(new THREE.BoxGeometry(0.5, 0.2, av1 - av0).translate(sx * (avW / 2 + 0.25), 0.1, (av0 + av1) / 2), 0, 0.6));
    const curbs = new THREE.Mesh(cg[0], M.get('travertine')); const curbs2 = new THREE.Mesh(cg[1], M.get('travertine'));
    for (const c of [curbs, curbs2]) { c.receiveShadow = shadows; c.castShadow = shadows; scene.add(c); }
  }

  // ------------------------------------------------------------------ the rotunda + portico
  const rot = K.rotunda({ radius: Ri, thickness: T, floorY: FL, springY: spring, domeHeight: domeH, oculus: 3.5, mirror: tier.name === 'high' || tier.name === 'med' });
  scene.add(rot.object);
  const Zp = 24.2;
  const por = K.portico({ width: 31, columns: 8, height: 11, depth: 11.6, floorY: FL, doorWidth: 5.6, doorHeight: 10.5, blockDepth: 6.2 });
  por.object.position.z = Zp; por.object.updateMatrix(); por.object.updateMatrixWorld(true);
  scene.add(por.object);
  const floorMesh = rot.object.children.find(c => c.material && c.material.name === 'nero');

  // ------------------------------------------------------------------ altar, crystal, shaft
  const altar = new THREE.Group(); scene.add(altar);
  const st = K.steps({ radius: 2.3, count: 3, rise: 0.2, run: 0.36, inner: 0, wea: 0, stone: M.get('nero', { roughness: 0.1 }) });
  st.object.position.y = FL; st.object.updateMatrix(); altar.add(st.object);
  const ped = K.plinth({ w: 1.25, h: 1.05, round: true, stone: 'alabaster' });
  ped.object.position.y = FL + 0.6; ped.object.updateMatrix(); altar.add(ped.object);
  // gilt band + cradle
  const band = lathe(new Profile(0.98, 0, 3).torus(0.12, 0.04).to(0.0, 0.12), 64);
  band.translate(0, FL + 0.6 - 0.02, 0); altar.add(K.mesh(band, 'gold'));
  const cr = new Profile(0.0, 0, 3); cr.to(0.42, 0).cyma(0.12, 0.08, true).up(0.03).to(0.26, 0.24).to(0, 0.2);
  const cradle = lathe(cr, 48); cradle.translate(0, FL + 1.65, 0); altar.add(K.mesh(cradle, 'gold'));
  const crystalY = FL + 1.65 + 0.2 + 0.62;
  const cg = new THREE.LatheGeometry([new THREE.Vector2(0, -0.62), new THREE.Vector2(0.24, -0.14), new THREE.Vector2(0.24, 0.14), new THREE.Vector2(0, 0.62)], 6).toNonIndexed();
  cg.computeVertexNormals(); prep(cg);
  const crystal = new THREE.Mesh(cg, M.get('crystal', { glow: 0.55, glowColor: 0xcfc2ff }));
  crystal.position.y = crystalY; crystal.rotation.y = 0.3; crystal.castShadow = shadows;
  altar.add(crystal);
  const crystalGlow = F.glow({ color: 0xd8ccff, size: 1.6, intensity: 0.22 }); crystalGlow.position.y = crystalY; scene.add(crystalGlow);

  const oculusTop = rot.info.oculusTop;
  const shaft = F.shaft({ radius: 3.25, height: oculusTop - FL + 2, color: 0xffd6a0, intensity: 2.0, bottomGlow: 0.0, baseFade: 0.3 });
  shaft.position.y = FL; scene.add(shaft);
  const motes = F.motes({ radius: 3.6, height: 22, y0: 0, count: 900, beamRadius: 3.2, size: 0.03, intensity: 1.2 });
  motes.position.y = FL; scene.add(motes);

  // oculus key: a shadow-casting spot straight down the shaft
  const spot = new THREE.SpotLight(0xffd6a0, 21, 0, Math.atan(3.3 / (oculusTop - FL)) * 1.12, 0.45, 0);
  spot.position.set(0, oculusTop + 1, 0); spot.target.position.set(0, FL, 0);
  scene.add(spot, spot.target);
  if (shadows) {
    spot.castShadow = true; spot.shadow.mapSize.set(Math.min(1024, tier.shadows), Math.min(1024, tier.shadows));
    spot.shadow.camera.near = 20; spot.shadow.camera.far = oculusTop + 2; spot.shadow.bias = -0.0002; spot.shadow.normalBias = 0.02;
  }
  // bounce from the sunlit floor disc: warms the column ring and lights the coffers from below
  // (it sits just *below* the floor plane: it lights everything the sunlit disc would, but never the
  //  polished floor itself, so it leaves no fake specular streak on the marble)
  const bounce = new THREE.PointLight(0xffc890, 12, 0, 1.1);
  bounce.position.set(0, FL - 1.6, 0); scene.add(bounce);
  // the sun must not also come through the oculus: an invisible shadow-only cap
  const capM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const cap = new THREE.Mesh(new THREE.CircleGeometry(9, 32).rotateX(-Math.PI / 2), capM);
  cap.position.y = oculusTop + 0.3; cap.castShadow = shadows; scene.add(cap);

  // ------------------------------------------------------------------ outside: braziers, beacons, shrines, trees, mist
  const zSteps = Zp + 11.6 + 0.3 + 6 * 0.42;
  const braziers = [];
  for (const sx of [-1, 1]) {
    const b = K.brazier({ scale: 1.25, light: tier.name === 'low' ? 0 : 9, distance: 16 });
    b.object.position.set(sx * 7.2, 0, zSteps + 1.6); scene.add(b.object); braziers.push(b);
  }
  for (const sx of [-1, 1]) {
    const pyl = K.obelisk({ height: 24, base: 1.15, beacon: true, hue: 0.11 });
    pyl.object.position.set(sx * 13, 0, 46); scene.add(pyl.object);
  }
  const shrines = K.tholosRing({ radius: 112, count: 8, phase: Math.PI / 2 + Math.PI / 8, templeRadius: 4.2, columns: 10, height: 6.5, detail: 0,
    hues: [0.08, 0.55, 0.8, 0.33, 0.95, 0.15, 0.62, 0.45] });
  scene.add(shrines.object);
  // shrine glows (cheap sprites)
  shrines.positions.forEach((p, i) => { const g = F.glow({ color: new THREE.Color().setHSL([0.08, 0.55, 0.8, 0.33, 0.95, 0.15, 0.62, 0.45][i], 0.7, 0.6), size: 7, intensity: 0.5 }); g.position.set(p.x, shrines.orbY, p.z); scene.add(g); });
  // cypress: an avenue double row and a crescent around the plaza
  {
    const rnd = mulberry32(41);
    const tree = K.tree({ kind: 'cypress', height: 13, seed: 3 });
    const mats = [];
    for (let z = 58; z <= 150; z += 9) for (const sx of [-1, 1]) { const s = 0.85 + rnd() * 0.3; mats.push(new THREE.Matrix4().compose(new THREE.Vector3(sx * (avW / 2 + 3.2), 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(s, s * (0.9 + rnd() * 0.25), s))); }
    for (let k = 0; k < 40; k++) {
      const a = Math.PI / 2 + 0.32 + k / 40 * (TAU - 0.64); const r = plazaR + 6 + rnd() * 3;
      const s = 0.8 + rnd() * 0.45;
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(s, s * (0.85 + rnd() * 0.35), s)));
    }
    scene.add(instancePart(tree, mats, shadows));
    // groves scattered over the plain (cheap: no shadows beyond the key frustum anyway)
    const far = [], farO = [];
    const olive = K.tree({ kind: 'olive', height: 5.5, seed: 9 });
    for (let k = 0; k < 260; k++) {
      const a = rnd() * TAU, r = 125 + Math.pow(rnd(), 0.7) * 420;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < 20 && z > 0) continue;                       // keep the avenue clear
      const cl = Math.sin(a * 5 + r * 0.02) + Math.sin(a * 11 - r * 0.013);
      if (cl < 0.2) continue;                                         // clumped into groves
      const s = 0.8 + rnd() * 0.6, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6);
      (rnd() < 0.55 ? far : farO).push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.8 + rnd() * 0.5), s)));
    }
    scene.add(instancePart(tree, far, false), instancePart(olive, farO, false));
  }
  const mist = F.mist({ inner: 36, outer: 230, y: 0.35, layers: 3, color: sky.colors.fog.clone().lerp(new THREE.Color(0xb0a4c8), 0.35), opacity: 0.1 });
  scene.add(mist);

  // ------------------------------------------------------------------ planar reflection on the nave floor
  const mirror = (tier.name === 'high' || tier.name === 'med') && floorMesh
    ? createMirror(engine, M, { y: FL + 0.002, scale: tier.name === 'high' ? 0.5 : 0.33, hide: [floorMesh], only: [sky.object, rot.object, altar] }) : null;

  // ------------------------------------------------------------------ interior / exterior balance
  // Inside and outside differ in fill, fog and environment. Crossing the threshold blends between them over half a
  // second (the environment texture switches at the midpoint), with hysteresis so standing on the line never
  // flickers. Nothing here changes a shader: the lights stay, the fog object stays, both environments are PMREMs
  // of the same size and the unmirrored floor gets its envMap at build time, never null -> texture during play.
  const outside = { hemi: 0.35, fogD: 0.0036, env: 1.0, col: sky.colors.fog.clone() };
  const inside = { hemi: 0.07, fogD: 0.00045, env: 1.0, col: new THREE.Color(0x1c1620) };
  const rIn = Ri + T - 0.9, rOut = Ri + T - 0.1;        // enter / leave radii around the old single threshold (Ri + T - 0.5)
  let interiorEnv = null, wantIn = false, blend = 0, applied = -1;
  if (!mirror && floorMesh) { floorMesh.material.envMap = sky.env; floorMesh.material.envMapIntensity = outside.env * 0.3; }
  function applyBlend(k) {
    if (k === applied) return; applied = k;
    hemi.intensity = THREE.MathUtils.lerp(outside.hemi, inside.hemi, k);
    fog.density = THREE.MathUtils.lerp(outside.fogD, inside.fogD, k);
    fog.color.copy(outside.col).lerp(inside.col, k);
    const sun = shadows ? 1 : 1 - k;                    // without shadows the sun would light the hall through the walls
    key.intensity = 2.4 * sun; rim.intensity = 0.45 * sun;
    scene.environment = k >= 0.5 && interiorEnv ? interiorEnv : sky.env;
    scene.environmentIntensity = THREE.MathUtils.lerp(outside.env, inside.env, k);
    // without the planar mirror the probe reflection washes the black floor out: keep it dark
    // (an explicit envMap is needed for a per-material intensity; scene.environment ignores it)
    if (!mirror && floorMesh) { floorMesh.material.envMap = scene.environment; floorMesh.material.envMapIntensity = scene.environmentIntensity * 0.3; }
  }
  function setInside(isIn, dt, snap) {
    wantIn = isIn;
    const target = isIn ? 1 : 0;
    blend = snap ? target : (target > blend ? Math.min(target, blend + dt * 2) : Math.max(target, blend - dt * 2));
    const e = blend * blend * (3 - 2 * blend);         // smoothstep: no kink at either end
    applyBlend(e);
  }
  /** Compile what the frame would draw right now, for the target the world is drawn into (engine.ready does the same). */
  function compileNow(eng) {
    const r = eng.renderer, prev = r.getRenderTarget();
    try { if (eng.composer) r.setRenderTarget(eng.composer.readBuffer); r.compile(scene, eng.camera); }
    catch (e) { /* compiles on first draw instead */ }
    finally { r.setRenderTarget(prev); }
  }

  const look = {
    exposure: 1.0,
    bloom: { strength: 0.24, radius: 0.42, threshold: 0.9 },
    ao: { radius: 1.2, intensity: 0.9, thickness: 1.0, scale: 1.0 },
    grade: { contrast: 1.07, saturation: 1.02, vignette: 0.32, grain: 0.03, shadows: [-0.004, 0.0, 0.018], highlights: [0.015, 0.006, -0.01] },
  };

  const views = {
    approach: { pos: [0, 1.65, 94], look: [0, 15, 0], fov: 50 },
    threshold: { pos: [0, FL + 1.65, 20.6], look: [0, FL + 5.5, 0], fov: 62 },
    nave: { pos: [0, FL + 1.65, 14.2], look: [0, FL + 6.6, 0], fov: 62 },
    oculus: { pos: [2.6, FL + 1.65, 7.5], look: [0, FL + 33, -3.0], fov: 66 },
    detail: { pos: [4.6, FL + 1.05, 16.2], look: [1.4, FL + 0.9, 8.0], fov: 55 },
    oracle: { pos: [96, 52, 124], look: [0, 12, 0], fov: 50 },
  };

  const hero = {
    scene, look, views, M, K, F, sky, info: rot.info, mirror, lights: { key, spot, bounce, hemi, rim },
    async afterPlace(eng) {
      // interior probe: capture the lit hall twice (second pass sees the first as its IBL)
      const hide = [motes, mist];
      hide.forEach(o => { o.visible = false; });
      setInside(false, 0, true);
      eng.renderer.shadowMap.needsUpdate = true;
      const at = new THREE.Vector3(0, FL + 3.5, 6);
      interiorEnv = eng.captureEnv(at, 256);
      scene.environment = interiorEnv;
      const second = eng.captureEnv(at, 256);
      interiorEnv.dispose(); interiorEnv = second;
      hide.forEach(o => { o.visible = true; });
      // warm-up while the page is still veiled: every lighting state the hall can be in, and the mirror pass in
      // each, so walking in compiles nothing (engine.ready() then compiles the state the visitor starts in)
      for (const k of [1, 0]) { applied = -1; applyBlend(k); compileNow(eng); if (mirror) mirror.warm(eng.camera, scene); }
      applied = -1;
      const r = Math.hypot(eng.camera.position.x, eng.camera.position.z);
      setInside(r < Ri + T - 0.5 && eng.camera.position.y < FL + 40, 0, true);
      hero.update(0, 0, eng.camera);
      if (shadows) { eng.renderer.shadowMap.autoUpdate = false; eng.renderer.shadowMap.needsUpdate = true; }
    },
    update(t, dt, camera) {
      sky.update(t, dt, camera); F.update(t, dt, camera); M.update(t);
      const r = Math.hypot(camera.position.x, camera.position.z), y = camera.position.y;
      const isIn = wantIn ? (r < rOut && y < FL + 41) : (r < rIn && y < FL + 40);
      setInside(isIn, dt, false);
      crystal.rotation.y = 0.3 + t * 0.05;
      if (mirror) { if (isIn || r < Ro + 16) mirror.render(camera, scene); else M.uniforms.uMirrorOn.value = 0; }
    },
    setDream(k) { sky.setDream(k); },
  };
  return hero;
}
