// The selected walker at the piano, or the masked visitor. All joint calculations
// are in the console's frame, in metres. Sound never waits for a hand to move.
import { THREE } from '../common.js';
import { outfit, palette } from '../../../core/player.js';
import { angleOf, ROWS } from './manuals.js';
import { isBlack } from './plan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0), clamp = THREE.MathUtils.clamp;
const across = [.049, .023, .002, -.019, -.038]; // thumb through little finger
const pad = [.0106, .0081, .0081, .0081, .0066];
const reach = [.092, .098, .103, .097, .087];
const keyAt = n => (angleOf(n.row, n.k) - Math.PI / 2) * ROWS[n.row].r;
const touch = (man, n) => man.tip(n.row, n.k, V(), isBlack(n.k) ? .26 : .245);
const centre = notes => (keyAt(notes[0]) + keyAt(notes.at(-1))) / 2;

// Split by pitch, not by MIDI channel. A chord on one manual can need
// both hands. Avoid switching a held note between hands when possible.
export function fingering(keys, previous = []) {
  const sorted = keys.slice().sort((a, b) => a.k - b.k || a.row.localeCompare(b.row));
  const choices = sorted.length <= 10 ? sorted : [...sorted.slice(0, 5), ...sorted.slice(-5)];
  function score(group, side) {
    if (!group.length) return 0;
    const spread = keyAt(group.at(-1)) - keyAt(group[0]);
    const crossed = group.filter(n => n.row !== group[0].row).length;
    const moved = group.filter(n => previous.some(p => p.k === n.k && p.row === n.row && p.side !== side)).length;
    return .04 + Math.abs(centre(group) + side * .14) + Math.max(0, spread - .168) * 30 + crossed * 3 + moved * .22;
  }
  let best = Infinity, split = 0;
  for (let i = Math.max(0, choices.length - 5); i <= Math.min(choices.length, 5); i++) {
    const cost = score(choices.slice(0, i), 1) + score(choices.slice(i), -1);
    if (cost < best) { best = cost; split = i; }
  }
  function assign(group, side) {
    if (!group.length) return [];
    const wide = keyAt(group.at(-1)) - keyAt(group[0]) > .083;
    const order = [[], [1], wide ? [0, 4] : [1, 2], wide ? [0, 2, 4] : [0, 1, 2], [0, 1, 2, 4], [0, 1, 2, 3, 4]][group.length];
    if (side === 1) order.reverse();
    return group.map((n, i) => ({ ...n, side, digit: order[i] }));
  }
  return [...assign(choices.slice(0, split), 1), ...assign(choices.slice(split), -1)];
}

// Two rigid links. Project the bending direction onto the plane normal to
// the reach, so an elbow cannot flip or a knuckle fold through the key.
function hinge(a, b, pole, upper, lower) {
  const axis = b.clone().sub(a), d = Math.max(.0001, axis.length());
  axis.multiplyScalar(1 / d);
  const along = clamp((upper * upper - lower * lower + d * d) / (2 * d), 0, upper);
  const normal = pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize();
  return a.clone().addScaledVector(axis, along).addScaledVector(normal, Math.sqrt(Math.max(0, upper * upper - along * along)));
}

function newHand(side) {
  return { side, wrist: V(side * .14, .993, .842), speed: V(), dir: V(0, 0, 1), contacts: [], idle: 0 };
}

function position(man, hand, notes, upcoming, dt) {
  const { wrist, speed, side, dir } = hand;
  const targets = notes.length ? notes : upcoming;
  if (targets.length) hand.idle = 0; else hand.idle += dt;
  // Allow short gaps between notes without pulling the hand back to centre.
  const goal = V(side * .14, .993, .842);
  if (targets.length) {
    const mid = centre(targets), row = targets[0].row;
    const angle = mid / ROWS[row].r;
    const forward = V(-Math.sin(angle), 0, Math.cos(angle));
    dir.lerp(forward, 1 - Math.exp(-32 * dt)).normalize();
    goal.set(0, 0, 0);
    for (const n of targets) {
      const p = touch(man, n);
      const offset = side * across[n.digit];
      p.x += forward.z * offset;
      p.z -= forward.x * offset;
      p.y += .062 + (notes.length ? .008 * (1 - n.level) : .017);
      goal.add(p.addScaledVector(forward, -.128));
    }
    goal.divideScalar(targets.length);
  } else if (hand.idle < .35) {
    goal.copy(wrist); goal.y = Math.max(wrist.y, .97);
  } else dir.lerp(V(0, 0, 1), 1 - Math.exp(-6 * dt)).normalize();
  // Closed-form critically damped wrist. Rehearsed jumps start in the gap
  // before a note. Very large live jumps take time instead of stretching.
  const w = notes.length ? 82 : upcoming.length ? 42 : 11;
  const decay = Math.exp(-w * dt), delta = wrist.clone().sub(goal);
  const temp = speed.clone().addScaledVector(delta, w).multiplyScalar(dt);
  speed.addScaledVector(temp, -w).multiplyScalar(decay).clampLength(0, 4);
  const step = delta.add(temp).multiplyScalar(decay).add(goal).sub(wrist);
  wrist.add(step.clampLength(0, dt * 4));
}

function fingers(man, hand, notes, dt) {
  const { wrist, dir, side } = hand, right = V(-dir.z, 0, dir.x);
  hand.contacts = [];
  hand.fingers = across.map((offset, i) => {
    const playing = notes.find(n => n.digit === i);
    const knuckle = wrist.clone().addScaledVector(dir, i === 0 ? .069 : .084)
      .addScaledVector(right, side * offset).addScaledVector(up, i === 0 ? -.012 : .004);
    const target = playing ? touch(man, playing).addScaledVector(up, pad[i])
      : knuckle.clone().addScaledVector(dir, .058).addScaledVector(up, -.032);
    // Relax a released finger over a few frames, following the rising key.
    if (!playing && hand.fingers) target.lerp(hand.fingers[i][4], Math.exp(-49 * dt));
    const tip = knuckle.clone().add(target.clone().sub(knuckle).clampLength(0, reach[i]));
    const joint = hinge(knuckle, tip, up, reach[i] * .52, reach[i] * .48);
    const distal = joint.clone().lerp(tip, .54).addScaledVector(up, .002);
    if (playing) hand.contacts.push({ ...playing, tip, gap: tip.distanceTo(target) });
    return [wrist, knuckle, joint, distal, tip];
  });
}

export function createPianist(engine, con, man) {
  const suit = outfit(), { mesh, part, span } = suit;
  mesh.name = 'Console performer'; mesh.visible = false; con.add(mesh);
  let hands = [newHand(1), newHand(-1)], last = [], score = null, next = 0, clock = 0;
  let costume, colors;
  const head = V(), centreHands = V(), body = V();
  const visible = () => engine.player?.id !== 'off' && !engine.player?.loading;
  function hide() {
    mesh.visible = false;
    const figure = engine.player?.avatar?.object;
    if (figure?.parent === con) figure.removeFromParent();
  }
  function draw(dt, eyes) {
    if (!visible()) { hide(); return; }
    const avatar = engine.player?.avatar;
    const id = engine.player?.id || 'visitor';
    if (id !== costume) { costume = id; colors = palette(id); }
    const { coat, trim, boot, glove } = colors;
    const notes = fingering([...man.pressed.values()], last);
    if (notes.length) last = notes;
    let ahead = [];
    if (score) {
      while (next < score.length && score[next].at <= clock) next++;
      if (score[next]?.at < clock + .18) {
        const chord = [];
        for (let i = next; i < score.length && score[i].at < score[next].at + .027 && chord.length < 10; i++) chord.push(score[i]);
        ahead = fingering(chord, last);
      }
    }
    for (const hand of hands) {
      const onSide = n => n.side === hand.side;
      position(man, hand, notes.filter(onSide), ahead.filter(onSide), dt);
    }
    const [left, right] = hands;
    // Keep the palms apart on the same manual. One above the other is
    // fine when the hands occupy different rows.
    if (Math.abs(left.wrist.z - right.wrist.z) < .097 && left.wrist.x - right.wrist.x < .093) {
      const x = (left.wrist.x + right.wrist.x) / 2;
      left.wrist.x = x + .0465; right.wrist.x = x - .0465;
    }
    centreHands.lerpVectors(left.wrist, right.wrist, .5);
    const lean = clamp(centreHands.x * .48, -.19, .19);
    body.lerp(V(lean, 1.195, .42 + Math.max(0, centreHands.z - .83) * .64), 1 - Math.exp(-12 * dt));
    head.copy(body).add(V(0, .254 - .012 * Math.min(1, notes.length), .068));
    mesh.visible = true; mesh.count = 0;
    // The stool belongs to the console, not to the selected body.
    const seat = V(0, .5, .29);
    part(seat, .35, .06, .22, boot); span(V(0, .04, .29), seat, .09, trim);
    part(V(0, .045, .29), .31, .045, .23, boot);
    if (!avatar) {
      span(V(0, .65, .31), body, .15, coat, .217);
      part(body, .225, .087, .133, coat);
      if (!eyes) {
        span(body, head, .087, glove);
        part(head, .137, .167, .137, coat);
        part(head.clone().add(V(0, -.018, .059)), .108, .131, .096, trim);
      }
    }
    for (const hand of hands) {
      const { side, wrist } = hand;
      const shoulder = body.clone().add(V(side * .177, 0, 0));
      wrist.sub(shoulder).clampLength(.095, .631).add(shoulder);
      const elbow = hinge(shoulder, wrist, V(side * .55, -1, -.3), .328, .31);
      hand.elbow = elbow; hand.shoulder = shoulder;
      fingers(man, hand, notes.filter(n => n.side === side), dt);
      if (avatar) continue;
      if (!eyes) part(head.clone().add(V(side * .045, -.012, .146)), .03, .009, .009, boot);
      const knee = V(side * .123, .539, .705);
      span(V(side * .1, .617, .28), knee, .096, coat);
      span(knee, V(side * .123, .098, .646), .068, coat);
      part(V(side * .123, .068, .705), .069, .063, .135, boot);
      span(shoulder, elbow, .074, coat); part(elbow, .063, .065, .063, coat);
      span(elbow, wrist, .053, coat);
      span(wrist.clone().lerp(elbow, .12), wrist, .038, trim);
      suit.hand(hand, colors);
    }
    avatar?.play(con, dt, eyes, body, hands, head);
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }
  body.set(0, 1.195, .42);
  function reset() {
    hands = [newHand(1), newHand(-1)]; last = []; next = clock = 0;
    body.set(0, 1.195, .42); hide();
  }
  return {
    get hands() { return hands; }, get playback() { return !!score; }, get visible() { return mesh.visible; },
    live(dt, view) { if (!score) draw(dt, view === 'eyes'); },
    start(take, lead) {
      reset();
      score = take.notes.filter(n => n.part !== 'drums' && n.row !== 'ring' && Number.isInteger(n.note) && n.note >= 21 && n.note <= 108)
        .map(n => ({ at: n.at + lead, k: n.note - 21, level: n.vel ?? .8, row: n.row || (n.note < 60 ? 'lower' : 'upper') }))
        .filter(n => n.row === 'lower' || n.row === 'upper').sort((a, b) => a.at - b.at);
    },
    step(t, dt) { clock = t; man.update(dt); draw(dt, false); },
    stop() { score = null; reset(); },
    where() {
      if (!mesh.visible) return null;
      const world = v => con.localToWorld(v.clone()).toArray();
      return { head: world(head), handL: world(hands[0].fingers[2][1]), handR: world(hands[1].fingers[2][1]),
        hands: world(centreHands), both: world(head.clone().lerp(centreHands, .5)) };
    },
    dispose() { hide(); mesh.removeFromParent(); mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
