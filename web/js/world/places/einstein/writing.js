// HIS HAND AT THE BLACKBOARD.  Attached when the writer is present (room.js, `met`; web/js/figure/resident.js).  The lesson (ui/board.js) knows nothing
// of it: it writes as it always did, and this puts the writer under the chalk.
//
// The board is six metres wide and its upper edge three metres high; a man of his height reaches up to two.  So he writes as lecturers did who had such a wall:
// with a stick of chalk in a brass holder that draws out like a telescope, which he keeps in his breast pocket.  The chalk of the lesson is the chalk in that
// holder: its tip is where the line grows, in every frame, and his hand holds the other end.
//
//   const w = atTheBoard({ scene, surface, live, brass });      w.dispose()      w.state 'off' | 'going' | 'out' | 'writing' | 'carry' | 'away' (for tests)
//
// The order of it: the lesson wants to write -> it is held (surface.hold), he gets up or breaks off and goes to that side of the board, takes the holder out, and the
// chalk begins; he takes a small step along when the line goes away from him, and walks when it begins again at the other end; when nothing more comes he puts it away and goes to stand beside his board, so that
// what he wrote can be read. PATIENCE is the time he can be stuck on the way in, CATCH the wait when he changes sides, then the page can finish quietly
// (measured on one lesson that leaps from side to side: longer waits made it stand still for a minute in all, 0.12.0; shorter ones, and he walked behind it and wrote nothing himself).
import { THREE } from '../../../core/engine.js';
import { BOARD } from './board.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const PATIENCE = 9, CATCH = 3.5, OUT = 1.15, LINGER = 2.2, LONG = 1.45, SHORT = 0.15, FAR = 1.8;          // seconds, metres: the holder at its longest and in the pocket; FAR: so long the chalk waits while he goes along the board to a line out of his reach
const STAND = 4.45, FIRST = ['slate', -2.5];          // the first line starts at the upper left, out of reach from the middle
const ALONG = [FIRST, ['slate2', -1.2], ['slate3', 0.1], ['slate4', 1.25]], WALKS = 1.75, CARRY = 0.55;          // the spots before the board: further than WALKS metres he does not shuffle, he walks, the holder drawn in and carried before him

/** The brass holder: three tubes that draw out of one another, and the chalk in the last.  It lies along +y, its chalk's tip at 0. */
function holder(brass) {
  const g = new THREE.Group(); g.name = 'chalk-holder'; const tubes = [[0.0068, 0], [0.0052, 1], [0.0038, 2]].map(([r, k]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10, 1), brass); m.userData.k = k; g.add(m); return m; });
  const chalk = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0056, 0.035, 10), new THREE.MeshStandardMaterial({ color: 0xece8dc, roughness: 0.95 })); chalk.position.y = 0.0175; g.add(chalk);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 12), brass); g.add(ring); for (const m of g.children) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; }
  return { group: g, chalk, set(L) { const each = Math.max(0.05, (L + 0.06 - 0.03) / 3); tubes.forEach((m, i) => { const top = L + 0.06 - i * each; m.scale.y = each + (i ? 0.02 : 0); m.position.y = top - each / 2 + (i ? 0.01 : 0); }); ring.position.y = L + 0.055; }, dispose() { g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); chalk.material.dispose(); } };
}

export function atTheBoard({ scene, surface, live, brass }) {
  const fig = live.figure, st = fig.state, stick = surface.stick, h = holder(brass); h.group.visible = false; scene.add(h.group);
  let state = 'off', t = 0, asked = 0, last = null, idle = 0, err = null, w = 0, L = SHORT, stuck = 0, dead = false, steps = 0, walks = 0, waited = 0, behind = 0, out = 0, first = 3;
  const tip = V(), slow = V(), hand = V(), dir = V(), S = V(), palm = V(), chest = V(), cA = V(), q = new THREE.Quaternion(), up = V(0, 1, 0), at = V(), al = V(), look = V(), f = V(), pocketDir = V(), before = V(), goal = V(), shown = V(); let off_ = true, rise = 1; const carry = V(), aside = V();
  // ---- the lesson, listened to
  const nib0 = surface.nib; surface.nib = (p, down, col) => { last = p ? [p[0], p[1], down] : null; nib0(p, down, col); };
  const upTo = (n) => { state = n; t = 0; };
  // A companion can start across the room, facing the visitor. Give the walk
  // its normal errand deadline, but still release the lesson if he stalls.
  let lastX, lastZ, lastYaw;
  function progress() {
    lastX = st.x; lastZ = st.z; lastYaw = st.yaw; waited = 0;
  }
  surface.hold = () => {
    if (dead) return false; asked = 0.25; if (state === 'writing') return (out > 0.12 && behind < FAR) || rise < 1; if (state === 'off') begin();
    if (state === 'out') return true;
    return waited < (state === 'carry' ? CATCH : PATIENCE) && state !== 'refused';
  };
  function begin() {
    progress(); upTo('going'); err = fig.errand(FIRST[0]); if (err.state === 'ended') upTo('refused');
  }
  function gone() { fig.hold(null); fig.watch(null); fig.work(false); h.group.visible = false; stick.visible = true; w = 0; }

  /** Where the pocket is: on his left breast, a hand before the ribs. */
  function pocket(out) { const c = fig.bones.get('spine01') || fig.bones.get('spine02'), e = c.matrixWorld.elements; f.set(Math.sin(st.yaw), 0, Math.cos(st.yaw)); return out.set(e[12], e[13], e[14]).addScaledVector(f, 0.20).add(cA.set(f.z, 0, -f.x).multiplyScalar(0.075)).add(cA.set(0, -0.02, 0)); }

  /** Asked by the figure each frame, after its clips: where the hand is. */
  function holds(dt, H) {
    if (dead || !(dt > 0)) dt = Math.max(dt || 0, 0); H.shoulder(S); f.set(Math.sin(st.yaw), 0, Math.cos(st.yaw));
    // the chalk's tip: the lesson's own stick, which stands on the line
    if ((state === 'writing' || state === 'out') && last) tip.copy(stick.position);
    // (a line further off than arm and holder reach: he points toward it while he goes there)
    cA.copy(tip).sub(S); const span = cA.length(), most = H.reach * 0.94 + LONG; out = Math.max(0, span - most); goal.copy(tip); if (out > 0) goal.copy(S).addScaledVector(cA, most / span); if (off_ || out > 0) { shown.lerp(goal, 1 - Math.exp(-dt / 0.09)); if (off_ && out === 0 && shown.distanceTo(goal) < 0.012) off_ = false; if (out > 0) off_ = true; } else shown.copy(goal);
    const wants = shown;
    if (!slow.lengthSq()) slow.copy(wants); slow.lerp(wants, 1 - Math.exp(-dt / 0.16));
    // the hand: before the shoulder, on the line to the chalk; the holder gives the rest
    dir.copy(slow).sub(S); const far = dir.length(); dir.multiplyScalar(1 / Math.max(far, 1e-4)); const arm = Math.min(H.reach * 0.86, Math.max(0.24, far - SHORT)); hand.copy(S).addScaledVector(dir, arm); hand.y -= 0.03; hand.addScaledVector(cA.set(-f.z, 0, f.x), 0.02);
    const want = clamp(hand.distanceTo(wants), SHORT, LONG); L += (want - L) * (1 - Math.exp(-dt / (state === 'out' ? 0.18 : 0.45 - 0.38 * clamp((Math.abs(want - L) - 0.15) / 0.4, 0, 1))));
    dir.copy(hand).sub(wants).normalize(); hand.copy(wants).addScaledVector(dir, L); cA.copy(hand).sub(S); const reach = H.reach * 0.985; if (cA.length() > reach) hand.copy(S).addScaledVector(cA.normalize(), reach);
    al.copy(wants).sub(hand).normalize(); palm.set(0, -1, 0).addScaledVector(cA.set(f.z, 0, -f.x), 0.55);
    rise = clamp(rise + (state === 'carry' ? -dt : dt) / CARRY, 0, 1);
    if (state === 'writing' || state === 'carry') {
      w = Math.min(1, w + dt / 0.3); at.copy(hand); if (rise >= 1) { show(at, al, at.distanceTo(wants)); return { at, along: al, palm, w: 1, grip: 1, skew: 35 }; }
      // on his way along the board: before him at the height of his ribs, the chalk up
      const e = ease(rise), l = at.distanceTo(wants); pocket(carry); carry.addScaledVector(f, 0.10).addScaledVector(aside.set(-f.z, 0, f.x), 0.21); carry.y -= 0.13; at.lerp(carry, 1 - e); at.addScaledVector(f, 0.05 * Math.sin(Math.PI * e));
      al.lerp(aside.set(f.x * 0.45 + f.z * 0.25, 0.85, f.z * 0.45 - f.x * 0.25), 1 - e).normalize(); palm.lerp(aside.set(f.z, 0, -f.x), 1 - e); show(at, al, SHORT + 0.07 + (l - SHORT - 0.07) * ease((rise - 0.25) / 0.75)); return { at, along: al, palm, w: 1, grip: 1, skew: 35 };
    }
    // out of the pocket and back into it: k 0 the arm hangs, 1 at the pocket, 2 at the board
    const k = state === 'out' ? t / OUT * 2 : (1 - t / OUT) * 2; pocket(chest); pocketDir.set(f.z, 0.25, -f.x).normalize(); before.copy(f).negate();
    if (k <= 1) { w = ease(k); h.group.visible = false; return { at: chest, along: pocketDir, palm: before, w, grip: 0.25 + 0.6 * ease(k), skew: 35 }; }
    const e = ease(k - 1); at.copy(chest).lerp(hand, e); at.y += 0.05 * Math.sin(Math.PI * e); al.copy(pocketDir).lerp(cA.copy(wants).sub(at).normalize(), ease((k - 1) * 1.3)).normalize(); const l = SHORT + (Math.min(L, at.distanceTo(wants) - 0.02) - SHORT) * ease((k - 1.35) / 0.65); show(at, al, Math.max(SHORT, l));
    palm.lerp(before, 1 - e); return { at, along: al, palm, w: 1, grip: 1, skew: 35 };
  }
  function show(p, d, l) { h.group.visible = true; h.set(l); h.group.position.copy(p).addScaledVector(d, l); h.group.quaternion.copy(q.setFromUnitVectors(up, cA.copy(d).negate())); h.chalk.material.color.copy(stick.material.color); }

  return {
    // Let the lesson use its non-moving fallback when a distant line
    // exceeded the wait budget, just as for a blocked approach.
    get unavailable() { return state === 'writing' && out > 0.12 && behind >= FAR; },
    get state() { return state; }, get steps() { return steps; }, get walks() { return walks; }, get length() { return L; }, get hand() { return hand; }, get tip() { return h.group.position; },
    /** Called by the room before he moves. */
    update(dt) {
      if (dead) return; if (first >= 0) { h.group.visible = first > 0; h.group.position.y = -40; first--; if (state === 'off') return; }      // (drawn once far below the floor when he comes in: its two shaders are made then, not in the middle of a lesson)
      t += dt; asked = Math.max(0, asked - dt); const writes = !!last || asked > 0; idle = writes ? 0 : idle + dt; if (state !== 'off' && state !== 'refused' && state !== 'writing') waited += dt; const alone = !!last && ((state === 'carry' && waited >= CATCH) || (state === 'writing' && out > 0.12 && behind >= FAR)); stick.visible = alone || !(state === 'writing' || state === 'carry' || (state === 'away' && h.group.visible) || (state === 'out' && h.group.visible));
      if (state === 'refused') { fig.watch(last ? stick.position : null); if (idle > 1) { fig.watch(null); upTo('off'); } return; }
      if (state === 'going') {
        if (err.state === 'ended') { fig.watch(null); upTo('refused'); return; }
        if (waited < PATIENCE && (Math.hypot(st.x - lastX, st.z - lastZ) > 0.1 || Math.abs(st.yaw - lastYaw) > 0.25)) progress();
        if (err.state === 'there' && st.mode === 'idle' && !st.rs.leg) { tip.copy(stick.position); if (tip.x < 5.4) tip.set(BOARD.x - 0.01, 1.9, FIRST[1] + 0.4); slow.set(0, 0, 0); shown.copy(tip); off_ = true; fig.work(true); fig.hold(holds, 'R'); fig.watch(look.copy(tip)); upTo('out'); L = SHORT; }
        else if (idle > 6) { fig.dropErrand('nothing to write'); upTo('off'); }
        return;
      }
      if (state === 'out') { if (last) { tip.copy(stick.position); } look.lerp(tip, 1 - Math.exp(-dt / 0.2)); if (t >= OUT) upTo('writing'); return; }
      if (state === 'writing') {
        look.lerp(last ? stick.position : tip, 1 - Math.exp(-dt / 0.12)); if (last) tip.copy(stick.position);
        // along the board, a small step at a time: the line has gone out of the easy reach of his arm
        behind = out > 0 ? behind + dt : 0; const off = clamp((last ? stick.position.z : slow.z) * 0.5 + slow.z * 0.5 - 0.62, -2.75, 1.35) - st.z, back = STAND - st.x; stuck = Math.abs(off) > (st.mode === 'idle' && Math.abs(off) > 0.9 ? 0.4 : 0.42) ? stuck + dt : 0;
        const far = last ? clamp(stick.position.z - 0.62, -2.75, 1.35) : st.z;
        if (Math.abs(far - st.z) > WALKS && st.mode === 'idle' && !st.rs.leg) { const z = far, to = ALONG.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a)); if (Math.abs(to[1] - st.z) > 0.8) { err = fig.errand(to[0]); if (err.state !== 'ended') { waited = 0; stuck = 0; walks++; fig.watch(null); upTo('carry'); return; } } }
        if (stuck > (Math.abs(off) > 0.9 ? 0.05 : 0.25) && last && fig.sidestep(clamp(back, -0.1, 0.1), clamp(off * 0.85, -0.24, 0.24), 0.95)) { stuck = 0; steps++; }
        if (idle > LINGER) upTo('away'); return;
      }
      if (state === 'carry') { if (err.state === 'ended' || (err.state === 'there' && st.mode === 'idle' && !st.rs.leg)) { slow.copy(last ? stick.position : tip); shown.copy(slow); off_ = false; look.copy(slow); fig.watch(look); behind = 0; upTo('writing'); } return; }
      if (state === 'away') {
        if (writes && t < 0.2) { upTo('writing'); return; } if (t < OUT) return; gone(); slow.set(0, 0, 0); upTo('off'); if (!writes) { const e = fig.errand('board'); if (e.state === 'ended') fig.watch(null); }
      }
    },
    dispose() { if (dead) return; dead = true; surface.nib = nib0; surface.hold = null; try { gone(); } catch (e) { /* he is gone already */ } scene.remove(h.group); h.dispose(); },
  };
}
