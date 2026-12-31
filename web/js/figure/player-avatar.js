// A second instance of the selected figure, never a second resident. The walker
// and the console hand this one rig back and forth, including during a film.
import * as T from '../../vendor/three/three.module.js';
import { prefetchFigure } from './host.js';
import { createFigure } from './figure.js';
import { createUploader, nextFrame } from './prepare.js';
import { createHand } from './hand.js';
import { aimWorld, clamp, rotateWorld, setWorldQuat, solveTwoBone, worldPos, worldQuat } from './rig.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const headMesh = /^(skin_face|skin_head|eyeball|teeth|gums|brows|lashes|tear|tongue|hair|beard|gold_|ornament_(moon|nemes))/i;
const bench = { y: .56, z0: .07, z1: .51, half: .35 };

export async function loadAvatar(engine, id, signal) {
  const R = engine.renderer, tier = engine.tier.name;
  const pre = prefetchFigure(id, tier, R);
  pre.opened();
  signal.addEventListener('abort', pre.release, { once: true });
  let fig, alive, uploader;
  const step = async () => { await nextFrame(); return !signal.aborted; };
  try {
    const got = await pre.parsed;
    signal.throwIfAborted();
    alive = got.alive;
    fig = createFigure({ gltf: got.figure, motion: got.motion, tier, manner: alive?.manner,
      lead: alive?.lead, defer: nextFrame, ground: () => fig?.state.y || 0 });
    pre.taken = true;
    clearTimeout(pre.late);
    alive?.place({ ground: () => fig.state.y, state: fig.state, adopt: fig.adopt });
    await fig.ready;
    signal.throwIfAborted();
    // The resident loader defers texture decoding. Never show the underlying
    // suit while the actual outfit and the GPU skin pass are still preparing.
    uploader = createUploader({ R, fig, step });
    if (!await uploader.first() || (alive && !await alive.prime({ R, step })) || !await uploader.rest())
      throw new Error('Figure preparation stopped');
    signal.throwIfAborted();
    return bindAvatar(engine, fig, alive);
  } catch (error) {
    if (fig) { alive?.dispose(); fig.dispose(); }
    else if (!signal.aborted) pre.release();
    throw error;
  } finally {
    signal.removeEventListener('abort', pre.release);
    uploader?.close();
  }
}

// Fit a single bending plane to each digit. The last joint curls with the
// middle one, instead of aiming three independent joints at a visitor glove.
function pianoDigit(bones, i, sign, scale, tipAxis) {
  const [base, mid, end] = bones;
  if (!base || !mid || !end) return null;
  const rest = bones.map(b => b.quaternion.clone());
  const a = worldPos(base).distanceTo(worldPos(mid)), b = worldPos(mid).distanceTo(worldPos(end));
  // No tip bone: length to the centre of the pad, scaled to this hand.
  const c = [.028, .024, .025, .024, .019][i] * scale;
  const thumb = i === 0, ratio = thumb ? .73 : .62;
  const relaxed = [sign * [-.58, -.08, 0, .075, .17][i], thumb ? .25 : .04, thumb ? .13 : .44];
  const pose = relaxed.slice();
  return (goal, forward, across, dt) => {
    let [spread, lift, curl] = relaxed;
    if (goal) {
      const delta = goal.sub(worldPos(base));
      const yaw = Math.atan2(delta.dot(across) * sign, delta.dot(forward));
      spread = sign * (thumb ? clamp(yaw, -1.12, -.27) : clamp(yaw, -.34, i === 4 ? .57 : .34));
      // The chord length decreases monotonically as the finger closes.
      // Limit the bend even if a key is unreachable during a large jump.
      const distanceSq = delta.lengthSq();
      let lo = .06, hi = thumb ? .83 : 1.43, x, y;
      for (let k = 0; k < 8; k++) {
        curl = (lo + hi) * .5;
        x = a + b * Math.cos(curl) + c * Math.cos(curl * (1 + ratio));
        y = b * Math.sin(curl) + c * Math.sin(curl * (1 + ratio));
        if (x * x + y * y > distanceSq) lo = curl; else hi = curl;
      }
      lift = clamp(Math.atan2(-delta.y, Math.hypot(delta.x, delta.z)) - Math.atan2(y, x), -.22, .95);
    }
    const t = 1 - Math.exp(-dt * (goal ? 55 : 28));
    spread = pose[0] += (spread - pose[0]) * t;
    lift = pose[1] += (lift - pose[1]) * t;
    curl = pose[2] += (curl - pose[2]) * t;
    const plane = forward.clone().multiplyScalar(Math.cos(spread)).addScaledVector(across, Math.sin(spread));
    const direction = angle => plane.clone().multiplyScalar(Math.cos(angle)).setY(-Math.sin(angle));
    bones.forEach((bone, j) => bone.quaternion.copy(rest[j]));
    base.updateMatrixWorld(true);
    aimWorld(base, worldPos(mid).sub(worldPos(base)), direction(lift));
    aimWorld(mid, worldPos(end).sub(worldPos(mid)), direction(lift + curl));
    aimWorld(end, tipAxis.clone().applyQuaternion(worldQuat(end)), direction(lift + curl * (1 + ratio)));
  };
}

// Drive the original bones from the existing key/VR targets. Never scale
// fingers or forearms to fill a gap; each character keeps its own proportions.
function armOf(fig, side) {
  const hand = createHand({ bones: fig.bones, side });
  if (!hand) return null;
  const sign = side === 'L' ? 1 : -1;
  const fingers = Array.from({ length: 5 }, (_, i) =>
    [1, 2, 3].map(j => fig.bones.get(`finger${i + 1}-${j}${side}`)));
  // These rigs stop at the last knuckle. Cache the terminal finger axis in
  // that bone's own bind frame so it can still point at the contact pad.
  const tips = fingers.map(([, mid, end]) => mid && end &&
    worldPos(end).sub(worldPos(mid)).applyQuaternion(worldQuat(end).invert()));
  const wristBone = fig.bones.get(`wrist${side}`), neutral = wristBone.quaternion.clone();
  const elbow = fig.bones.get(`lowerarm01${side}`), forearm = fig.bones.get(`lowerarm02${side}`);
  const knuckles = fingers.slice(1).map(([base]) => base && worldPos(base));
  const complete = knuckles.every(Boolean);
  const palmLength = complete ? knuckles[1].distanceTo(worldPos(wristBone)) : .084;
  const digits = fingers.map((bones, i) => pianoDigit(bones, i, sign, palmLength / .108, tips[i]));
  function frame(axis, down) {
    const cross = axis.clone().cross(down).normalize();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(axis, cross.clone().cross(axis), cross));
  }
  // Measure the palm plane from the knuckles, not the curl of a fist.
  let palmBind;
  if (complete) {
    const axis = knuckles.reduce((v, p) => v.add(p), V()).multiplyScalar(.25).sub(worldPos(wristBone)).normalize();
    const down = axis.clone().cross(knuckles[0].clone().sub(knuckles[3])).multiplyScalar(sign);
    palmBind = frame(axis, down).invert().multiply(worldQuat(wristBone));
  }
  function turnPalm(along, palm) {
    if (!palmBind) return;
    const target = frame(along, palm).multiply(palmBind);
    if (forearm && wristBone.parent === forearm) {
      // Pronation happens along the forearm, not at the cuff. Extract the
      // axial part of the rotation, keeping the solved elbow and wrist in place.
      const axis = worldPos(wristBone).sub(worldPos(elbow)).normalize();
      const delta = target.clone().multiply(worldQuat(forearm).multiply(neutral).invert());
      const axial = axis.x * delta.x + axis.y * delta.y + axis.z * delta.z;
      const roll = clamp(2 * Math.atan2(axial * (delta.w < 0 ? -1 : 1), Math.abs(delta.w)), -1.65, 1.65);
      rotateWorld(elbow, new T.Quaternion().setFromAxisAngle(axis, roll * .42));
      const lower = worldPos(wristBone).sub(worldPos(forearm)).normalize();
      rotateWorld(forearm, new T.Quaternion().setFromAxisAngle(lower, roll * .5));
    }
    setWorldQuat(wristBone, target);
  }
  return {
    reach(point, forward, weight) {
      const along = point.clone().sub(hand.shoulder()).normalize();
      hand.apply({ at: point.clone().addScaledVector(along, -.09), along, palm: V(0, -1, 0), grip: .08, w: weight }, forward);
    },
    follow(parent, sample, forward, dt) {
      const point = p => p.clone().applyMatrix4(parent.matrixWorld);
      const wrist = point(sample.wrist), chains = sample.fingers;
      if (sample.contacts) {
        const dir = sample.dir.clone().transformDirection(parent.matrixWorld);
        const palm = V(0, -1, 0), across = dir.clone().cross(palm).normalize();
        const along = dir.clone().addScaledVector(palm, .09).normalize();
        wrist.addScaledVector(dir, .08 - palmLength).addScaledVector(across, sign * .01);
        const pole = V(0, -1, 0).addScaledVector(across, sign * .5).addScaledVector(forward, -.35);
        hand.apply({ at: wrist.addScaledVector(along, .082), along, palm, elbow: pole, deep: 0, grip: 0 }, forward);
        turnPalm(along, palm);
        digits.forEach((play, i) => {
          const key = sample.contacts.find(n => n.digit === i);
          play?.(key && point(key.tip), dir, across, dt);
        });
        return;
      }
      const along = point(chains[2][1]).sub(wrist).normalize();
      const palm = along.clone().cross(point(chains[1][1]).sub(point(chains[4][1]))).multiplyScalar(sign).normalize();
      if (along.lengthSq() < .5 || palm.lengthSq() < .5) return;
      hand.apply({ at: wrist.addScaledVector(along, .082), along, palm, deep: 0, grip: 0 }, forward);
      turnPalm(along, palm);
      fingers.forEach((bones, i) => {
        const chain = chains[i];
        const [base, mid, end] = bones;
        if (!base || !mid || !end) return;
        // Match tracked directions, not absolute joint locations: the
        // player's physical fingers can be longer or shorter than the rig.
        for (let j = 0; j < 2; j++) {
          const bone = bones[j], next = bones[j + 1];
          const k = chain.length - 3 + j;
          aimWorld(bone, worldPos(next).sub(worldPos(bone)), point(chain[k]).sub(point(chain[k - 1])));
        }
        aimWorld(end, tips[i].clone().applyQuaternion(worldQuat(end)), point(chain.at(-1)).sub(point(chain.at(-2))));
      });
    },
  };
}

export function bindAvatar(engine, fig, alive) {
  const { object, bones, motion } = fig;
  object.name = 'Player figure';
  object.userData.noAO = true;
  // Head distance is a poor LOD proxy for hands in a close-up. Keep the
  // player's full skin geometry and its matching deformation pass together.
  // Hair, shading and cloth budgets still follow the device's quality tier.
  if (alive) alive.body.fixed = 0;
  object.updateMatrixWorld(true);
  fig.setFade(1);
  const arms = { left: armOf(fig, 'L'), right: armOf(fig, 'R') };
  const headParts = [];
  object.traverse(o => {
    if (o.isMesh && (headMesh.test(o.name) || o === alive?.body.hairObject)) headParts.push([o, o.layers.mask]);
  });
  let seated = null, time = 0;
  const last = V();
  function begin(parent, dt, sitting, moving) {
    if (object.parent !== parent) parent.add(object);
    parent.updateWorldMatrix(true, false);
    const clip = sitting && motion.has('sit') ? 'sit' : moving && motion.has('walk') ? 'walk' : 'idle_breathe';
    if (motion.current !== clip) motion.play(clip, { fade: seated === sitting ? .18 : 0 });
    motion.update(dt);
    time += dt;
    fig.face.update(time, dt, sitting ? [0, 15] : [0, 0]);
    fig.state.y = parent.matrixWorld.elements[13];
    if (seated !== sitting || last.distanceToSquared(worldPos(parent)) > 4) {
      seated = sitting;
      alive?.reset();
      if (alive) alive.body.on.girdle = !sitting; // the shoulder solver otherwise moves both wrists off their keys
      alive?.body.setSeat(sitting ? bench : null, parent.matrixWorld);
      alive?.gownOf(alive.wears)?.setSeat(sitting ? bench : null, parent.matrixWorld);
    }
    worldPos(parent, last);
  }
  function finish(dt, eyes) {
    fig.sheets?.update(dt, fig.state.y + .004);
    alive?.setTier(engine.tier.name);
    alive?.update({ camera: engine.camera, dt, rest: .25 });
    // Preserve visibility choices made by the outfit and distance system.
    for (const [part, mask] of headParts) part.layers.mask = eyes ? 0 : mask;
  }
  return {
    object,
    walk(parent, dt, head, yaw, moving, hands, target, weight) {
      begin(parent, dt, false, moving);
      object.rotation.y = yaw + Math.PI;
      object.position.set(0, 0, .19).applyAxisAngle(V(0, 1, 0), yaw);
      object.position.x += head.x; object.position.z += head.z;
      object.updateMatrixWorld(true);
      const front = V(0, 0, 1).transformDirection(object.matrixWorld);
      for (const [name, arm] of Object.entries(arms)) {
        if (hands[name]) arm?.follow(parent, hands[name], front);
        else if (target?.hand === name) arm?.reach(parent.localToWorld(target.point.clone()), front, weight);
      }
      finish(dt, true);
    },
    play(parent, dt, eyes, body, hands, head) {
      begin(parent, dt, true, false);
      object.rotation.y = 0;
      object.position.set(0, 0, 0);
      object.updateMatrixWorld(true);
      const hips = worldPos(fig.legs[0].hip).lerp(worldPos(fig.legs[1].hip), .5);
      object.position.set(body.x * .35, .646, .36).sub(parent.worldToLocal(hips));
      object.updateMatrixWorld(true);
      const front = V(0, 0, 1).transformDirection(parent.matrixWorld);
      for (const leg of fig.legs) {
        const foot = parent.localToWorld(V(leg.s === 'L' ? .12 : -.12, leg.ankleY, .72));
        solveTwoBone(leg.hip, leg.knee, leg.foot, foot, front);
      }
      const spine = bones.get('spine04');
      if (spine) {
        const lean = new T.Euler(.18 + (body.z - .42) * 1.9, 0, -body.x * 1.45);
        const q = parent.getWorldQuaternion(new T.Quaternion());
        rotateWorld(spine, q.clone().multiply(new T.Quaternion().setFromEuler(lean)).multiply(q.invert()));
      }
      for (const hand of hands) arms[hand.side === 1 ? 'left' : 'right']?.follow(parent, hand, front, dt);
      finish(dt, eyes);
      parent.worldToLocal(fig.head(head));
    },
    dispose() { alive?.dispose(); fig.dispose(); },
  };
}
