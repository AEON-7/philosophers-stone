// A local, first-person walking outfit. Never takes over a resident, a chat
// session, or a persona's memory. Coordinates are metres, forward is -Z.
import * as T from '../../vendor/three/three.module.js';
import { meetsFigure } from './local.js';

const KEY = 'stone-walker', DEFAULT = 'visitor';
const travel = new Set(['gate', 'portal', 'door', 'exit', 'entrance', 'travel', 'route', 'realm', 'temple', 'waypoint']);
export function touchable(thing) {
  return !!thing && !thing.go && !thing.route && !thing.look && !travel.has(thing.kind)
    && (thing.kind !== 'place' || !!(thing.use || thing.act || thing.open));
}
const V = (x, y, z) => new T.Vector3(x, y, z);
const up = V(0, 1, 0);
const digits = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const joints = digits.map((name, i) => ['metacarpal', 'phalanx-proximal', ...(i ? ['phalanx-intermediate'] : []),
  'phalanx-distal', 'tip'].map(part => name + '-' + part));

// Read an entire skeleton at one instant. If tracking is lost, discard that
// frame instead of leaving fingertips hanging where they were last seen.
export function readHand(frame, source, space) {
  if (!frame?.getJointPose || !source?.hand || !space) return null;
  const point = name => {
    const joint = source.hand.get(name);
    const p = joint && frame.getJointPose(joint, space)?.transform.position;
    return p && V(p.x, p.y, p.z);
  };
  const wrist = point('wrist');
  if (!wrist) return null;
  const fingers = joints.map(chain => chain.map(point));
  return fingers.every(chain => chain.every(Boolean)) ? { wrist, fingers } : null;
}

const outfits = new Map([
  ['visitor', [0x29485a, 0xeec17a]], ['celina', [0x58396f, 0xffcf82]],
  ['thoth', [0x185554, 0xffbf44]], ['tesla', [0x22314c, 0x98d7ff]],
  ['einstein', [0x786452, 0xeddcc0]], ['plato', [0xe7dac0, 0xb07340]],
]);
export function palette(id) {
  const hue = [...id].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 360, 0) / 360;
  const [cloth, trim] = outfits.get(id) || [new T.Color().setHSL(hue, .5, .17), new T.Color().setHSL((hue + .4) % 1, .6, .6)];
  const coat = new T.Color(cloth);
  return { coat, trim: new T.Color(trim), glove: coat.clone().lerp(new T.Color(0x553e31), .6), boot: new T.Color(0x33271f) };
}

// One draw call, including all tracked finger joints. A sleeve and cuff
// connect the player's shoulder to the wrist without moving a tracked hand.
export function outfit() {
  const mesh = new T.InstancedMesh(new T.SphereGeometry(1, 12, 8), new T.MeshStandardMaterial({ roughness: .78 }), 128);
  mesh.frustumCulled = false;
  mesh.userData.noAO = true;
  mesh.name = 'First-person walker';
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const m = new T.Matrix4(), scale = V(), axis = V(), center = V(), rot = new T.Quaternion();
  function part(p, x, y, z, color, q) {
    m.compose(p, q || rot.identity(), scale.set(x, y, z));
    mesh.setMatrixAt(mesh.count, m); mesh.setColorAt(mesh.count++, color);
  }
  function span(a, b, radius, color, width = radius) {
    axis.subVectors(b, a);
    const len = axis.length();
    if (len < .0001) return;
    part(center.lerpVectors(a, b, .5), width, len / 2 + radius * .72, radius, color, rot.setFromUnitVectors(up, axis.normalize()));
  }
  function hand({ wrist, fingers }, colors) {
    const { glove } = colors;
    for (const [i, chain] of fingers.entries()) {
      span(wrist, chain[1], .019, glove);
      for (let j = 1; j < chain.length; j++) {
        const r = (i === 0 ? .013 : i === 4 ? .009 : .0105) - .0006 * j;
        span(chain[j - 1], chain[j], r, glove);
        part(chain[j], r, r, r, glove);
      }
    }
  }
  function arm(side, at, swing, tracked, target, reach, colors) {
    const { coat, trim } = colors;
    const shoulder = at(side * .19, -.2, .055);
    let wrist = tracked?.wrist;
    if (!wrist) {
      wrist = at(side * .275, -.67 + Math.abs(swing) * .04, -.16 + swing * .14);
      const direction = V(-side * .12, -.75, -.65).normalize();
      if (target && reach) {
        const aim = target.clone().sub(shoulder);
        const distance = Math.min(.81, aim.length());
        aim.normalize();
        wrist.lerp(shoulder.clone().addScaledVector(aim, Math.max(.08, distance - .185)), reach);
        direction.lerp(aim, reach).normalize();
      }
      const across = V().crossVectors(direction, up).normalize().multiplyScalar(side);
      const normal = V().crossVectors(across, direction).multiplyScalar(side);
      const fingers = digits.map((_, i) => {
        const length = [.128, .185, .19, .18, .165][i], x = [-.052, -.03, -.01, .01, .029][i];
        return [.25, .54, .76, .91, 1].map(k => wrist.clone()
          .addScaledVector(direction, length * k)
          .addScaledVector(across, x * (.45 + k * .65))
          .addScaledVector(normal, -(Math.max(0, k - .55) ** 2) * (i === 1 ? .09 * (1 - reach) : .18)));
      });
      tracked = { wrist, fingers };
    }
    const elbow = shoulder.clone().lerp(wrist, .5);
    const bend = Math.sqrt(Math.max(0, .315 ** 2 - shoulder.distanceToSquared(wrist) * .25));
    elbow.addScaledVector(V(side * .45, -.65, .65), bend);
    span(shoulder, elbow, .078, coat);
    span(elbow, wrist, .059, coat);
    part(elbow, .066, .065, .066, coat);
    const cuff = wrist.clone().lerp(elbow, .1);
    span(cuff, wrist, .041, trim);
    hand(tracked, colors);
  }
  function draw(head, yaw, swing, hands, target, reach, colors) {
    mesh.count = 0;
    const at = (x, y, z) => V(x, y, z).applyAxisAngle(up, yaw).add(head);
    part(at(0, -.49, .085), .223, .391, .153, colors.coat);
    part(at(0, -.642, .075), .222, .05, .16, colors.trim);
    for (const side of [-1, 1]) {
      const left = side < 0, phase = side * swing;
      const hip = at(side * .105, -.72, .06), knee = at(side * .115, -1.15, -.04 - phase * .105);
      const foot = at(side * .115, -head.y + .068 + .055 * Math.max(0, phase), -.037 - phase * .21);
      span(hip, knee, .1, colors.coat);
      span(knee, foot, .078, colors.coat);
      part(foot, .078, .064, .15, colors.boot, rot.setFromAxisAngle(up, yaw));
      const key = left ? 'left' : 'right';
      arm(side, at, phase, hands[key], target?.hand === key ? target.point : null, reach, colors);
    }
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }
  return { mesh, draw, part, span, hand };
}

async function loadPlayerFigure(ctx, id, signal) {
  if (!await meetsFigure(ctx, id) || signal.aborted) return null;
  const { loadAvatar } = await import('../figure/player-avatar.js');
  return signal.aborted ? null : loadAvatar(ctx.engine, id, signal);
}

export function createPlayer(ctx, load = ctx.once ? loadPlayerFigure : null) {
  const { engine, nav } = ctx, { xr } = engine.renderer;
  const rig = new T.Group(), xrCamera = new T.PerspectiveCamera();
  rig.add(xrCamera);
  let id = DEFAULT, colors = palette(id), suit, reach = null, stride = 0, pace = 0, session = null;
  const reduced = () => engine.tier.name === 'still' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let request, avatar = null, ready = Promise.resolve();
  function choose(value) {
    request?.abort();
    avatar?.dispose();
    avatar = null; request = null;
    id = value; colors = palette(value); reach = null;
    ready = Promise.resolve();
    suit?.mesh.removeFromParent();
    if (id !== DEFAULT && id !== 'off' && load) {
      const job = request = new AbortController();
      ready = load(ctx, value, job.signal).then(model => {
        if (job.signal.aborted) { model?.dispose(); return; }
        avatar = model;
        if (!model) ctx.hud?.ui?.toast?.('This companion has no available figure. Using the visitor outfit.');
      }).catch(error => {
        if (!job.signal.aborted) {
          console.warn('Player figure unavailable:', error.message);
          ctx.hud?.ui?.toast?.('Could not load this figure. Using the visitor outfit.');
        }
      }).finally(() => { if (request === job) { request = null; engine.poke(); } });
    }
    engine.poke();
    return ready;
  }
  const reset = () => { reach = null; };
  nav.on('ground', reset);
  nav.on('interact', ({ thing, point, hand }) => {
    reset();
    if (nav.mode !== 'pilgrim' || !touchable(thing) || !point || reduced()) return;
    reach = { point: point.clone(), scene: engine.scene, hand: hand === 'left' ? 'left' : 'right', age: 0 };
  });
  function select(e) {
    const pose = e.frame.getPose(e.inputSource.targetRaySpace, xr.getReferenceSpace());
    if (!pose) return;
    const matrix = new T.Matrix4().fromArray(pose.transform.matrix).premultiply(rig.matrixWorld);
    nav.selectRay(V().setFromMatrixPosition(matrix), V(0, 0, -1).transformDirection(matrix), e.inputSource.handedness);
  }
  const player = {
    xrCamera, get id() { return id; }, get presenting() { return !!session; },
    get avatar() { return avatar; }, get loading() { return !!request; }, get ready() { return ready; },
    init(ui) {
      const saved = ui.ls.get(KEY, DEFAULT);
      if (saved === 'off') choose(saved);
      else if (saved !== DEFAULT) ui.loadPersonas().then(list => {
        if (ui.ls.get(KEY, DEFAULT) === saved && list.some(p => p.persona === saved)) choose(saved);
      });
    },
    wear(value) { ctx.hud.ui.ls.set(KEY, value); return choose(value); },
    async enterVR() {
      if (session) return;
      const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] });
      session = s;
      s.addEventListener('end', () => { s.removeEventListener('select', select); session = null; reset(); }, { once: true });
      try {
        xr.setReferenceSpaceType('local-floor');
        await xr.setSession(s);
        s.addEventListener('select', select);
      } catch (err) { session = null; await s.end().catch(() => {}); throw err; }
    },
    beforeDraw(scene, t, dt, frame) {
      const state = nav.state, vr = !!frame;
      if (state.mode === 'oracle' || id === 'off' || scene !== reach?.scene || player.seated) reset();
      rig.position.set(state.x, state.foot, state.z);
      rig.rotation.y = state.yaw;
      rig.updateMatrixWorld(true);
      xrCamera.near = .035; xrCamera.far = engine.camera.far;
      if (id === 'off' || player.seated || state.mode === 'oracle' || (!vr && state.mode === 'glide' && !reach)) return;
      const hands = {}, head = V(0, state.y - state.foot, 0);
      let yaw = 0;
      if (vr) {
        const space = xr.getReferenceSpace(), pose = frame.getViewerPose(space);
        if (!pose) return;
        head.copy(pose.transform.position);
        yaw = new T.Euler().setFromQuaternion(new T.Quaternion().copy(pose.transform.orientation), 'YXZ').y;
        for (const source of frame.session.inputSources) if (source.hand) hands[source.handedness] = readHand(frame, source, space);
      }
      if (reach && (reach.age += dt) >= .68) reset();
      const target = reach && { hand: reach.hand, point: rig.worldToLocal(reach.point.clone()) };
      const weight = reach ? Math.sin(Math.PI * reach.age / .68) ** 2 : 0;
      pace += ((state.moving && !reduced() ? 1 : 0) - pace) * (1 - Math.exp(-10 * dt));
      stride += pace * dt * 6.3;
      if (avatar) avatar.walk(rig, dt, head, yaw, pace > .25, hands, target, weight);
      else if (!request) {
        suit ||= outfit();
        suit.draw(head, yaw, Math.sin(stride) * pace, hands, target, weight, colors);
        rig.add(suit.mesh);
      }
      scene.add(rig);
    },
    afterDraw() { rig.removeFromParent(); },
  };
  return player;
}
