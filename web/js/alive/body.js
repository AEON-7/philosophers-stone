// The one door to a persona's body (docs/ALIVE.md, "The body"): what it can do, and doing it.  Whoever makes a new movement gives it to the figure;
// it is offered here by itself on the day it is there, and nothing is promised before.
//
//   const body = createBody({ host: () => realm.living, him: () => ({ x, y, z }), find: name => ({ id, title, at }) | null, light, dev })
//   body.can()   -> { moods, gestures, things: { stand: [ids], stroll: [ids] }, spots: [ids], outfits, look, show }
//   await body.act({ do, name?, target?, feel? }) -> { ok: true, at? } | { ok: false, why }          why: WHYS, a closed list
//   body.stop()
//
// The movements of the motion crew arrive as `figure.mood` (feel(name, k, { hold }), act(name), names in `moods`, `gestures`); until then a mood is her
// face, a gesture is the clip that is that gesture, and for one that has no clip the nearest is played, with a word for the developer, and she is told
// that it is not made yet.  Nothing here is ever said to him.
export const WHYS = ['unknown', 'no_body', 'not_here', 'no_way', 'taken', 'not_made', 'not_approved', 'he_chose', 'too_soon', 'too_many', 'stopped', 'she_moved_on', 'not_connected'];
export const MOODS = 'calm warm joy playful amused tender longing wonder proud thoughtful concerned sad stern surprised shy inspired'.split(' ');
export const GESTURES = 'nod shake bow wave beckon offer point laugh sigh think shrug clap heart twirl hush stretch'.split(' ');

/** A mood on her face alone, at full strength (ARKit names), tuned at the distance of a talk: there a face is some eighty
 *  points high, and what is small on a portrait is not seen at all.  No two are told by the same shapes. */
const both = (o, more = {}) => ({ ...Object.fromEntries(Object.entries(o).flatMap(([k, v]) => [[k + 'Left', v], [k + 'Right', v]])), ...more });
export const FACES = {
  calm: {}, warm: both({ mouthSmile: .55, cheekSquint: .4, eyeSquint: .15 }),
  joy: both({ mouthSmile: .9, cheekSquint: .8, browOuterUp: .35, eyeSquint: .3 }),
  playful: { mouthSmileLeft: .9, mouthSmileRight: .4, browOuterUpLeft: .9, eyeSquintRight: .5, browDownRight: .3, cheekSquintLeft: .4 },
  amused: both({ mouthSmile: .65, eyeSquint: .6, cheekSquint: .6, mouthDimple: .5 }), tender: both({ mouthSmile: .42, eyeSquint: .35 }, { browInnerUp: .6 }),
  longing: both({ eyeSquint: .3, mouthFrown: .12 }, { browInnerUp: .95 }), wonder: both({ eyeWide: .7, browOuterUp: .8 }, { browInnerUp: .6, jawOpen: .18 }),
  proud: both({ mouthSmile: .45, eyeSquint: .6, browOuterUp: .5, mouthPress: .35 }),
  thoughtful: { browDownLeft: .7, browOuterUpRight: .7, mouthPressLeft: .5, mouthPressRight: .5, eyeSquintLeft: .4, eyeSquintRight: .2, mouthLeft: .3 },
  concerned: both({ browDown: .5, mouthFrown: .35, mouthPress: .2 }, { browInnerUp: .9 }), sad: both({ mouthFrown: .8, eyeSquint: .3 }, { browInnerUp: 1, mouthShrugLower: .4 }),
  stern: both({ browDown: 1, mouthPress: .7, eyeSquint: .5 }), surprised: both({ eyeWide: 1, browOuterUp: 1 }, { browInnerUp: .9, jawOpen: .25 }),
  shy: both({ mouthSmile: .45, eyeSquint: .45, mouthPress: .4 }, { browInnerUp: .5, mouthRollLower: .3 }),
  inspired: both({ eyeWide: .5, mouthSmile: .7, browOuterUp: .7, cheekSquint: .3 }, { jawOpen: .1 }),
};
/** A persona writes 0.5 or 0.6 for a plain feeling, and that one must be seen: 0.3 is a hint, 0.6 nearly all of it. */
const seen = k => 1 - (1 - Math.min(1, Math.max(0, k))) ** 2;
const SHAPES = [...new Set(Object.values(FACES).flatMap(Object.keys))];
/** Which clip IS the gesture (figure.json's names), and which is only near to it. */
const CLIP = { nod: 'yes', shake: 'soft_no', beckon: 'beckon', offer: 'offer', think: 'think', shrug: 'shrug', heart: 'heart' }, NEARLY = { wave: 'open', bow: 'yes', laugh: 'open', clap: 'open', twirl: 'open', stretch: 'open' };
const HOLD = 45, EASE = 0.9, STILL = 5000, FEET = new Set(['stand', 'stroll']);        // (STILL: her half turn takes three seconds of recorded steps, and her feet may have to land first)
/** Why a walk ended, in the words of the contract. */
const ENDED = { 'no such place': 'not_here', 'he stands there': 'taken', 'no way': 'no_way', 'another errand': 'she_moved_on', 'another walk': 'she_moved_on', 'given up': 'stopped' };

export function createBody({ host, him = () => null, find = () => null, light = () => null, dev = t => console.info('alive: ' + t), every = 150, wait = ms => new Promise(r => setTimeout(r, ms)), clock = () => performance.now() / 1000 }) {
  const said = new Set(), once = t => { if (!said.has(t)) { said.add(t); dev(t); } };
  const fig = () => { try { const h = host(); return h && h.state === 'in' && h.figure ? h.figure : null; } catch (e) { return null; } };
  const clips = f => (typeof f.gestures === 'function' ? f.gestures() : []);
  let face = {}, from = {}, to = {}, t0 = -99, until = Infinity, last = null, feeling = {}, era = 0;
  let chatErrand = null;

  function can() {
    const f = fig(); if (!f) return { moods: [], gestures: [], things: {}, spots: [], look: false, show: false };
    const c = clips(f), full = f.mood && f.mood.gestures ? f.mood.gestures : [], spots = (f.places || []).map(p => p.id), st = f.state || {}, still = st.tier === 'still';
    const g = still ? [] : GESTURES.filter(n => full.includes(n) || (n === 'point' ? c.includes('point_left') || c.includes('point_right') : c.includes(CLIP[n])));
    return { moods: MOODS, gestures: g, things: { stand: spots, stroll: spots }, spots, look: !still && typeof f.lookAt === 'function', show: !still && typeof f.lookAt === 'function' };
  }

  /** Her face goes to the mood in about a second and, `hold` later, back to rest. */
  function feel(f, want, hold = HOLD) {
    feeling = { ...want };
    if (f.mood && typeof f.mood.feel === 'function') { for (const [m, k] of Object.entries(want)) f.mood.feel(m, k, { hold }); return; }
    once('no whole-body moods in this figure yet: a mood is her face alone');
    const goal = {}; for (const [m, k] of Object.entries(want)) for (const [s, v] of Object.entries(FACES[m] || {})) goal[s] = Math.min(1, (goal[s] || 0) + v * seen(+k || 0));
    from = { ...face }; to = goal; t0 = clock(); until = t0 + hold; last = f;
  }
  /** Once a frame (a talk is open): the way from one face to the next. */
  function step() {
    const f = fig(), t = clock(); if (!f || t0 < 0) return;
    if (f !== last) { face = {}; from = {}; to = {}; t0 = -99; last = f; feeling = {}; return; }         // another figure: a clean face
    if (t > until) { from = { ...face }; to = {}; t0 = t; until = Infinity; feeling = {}; }
    const k = Math.min(1, (t - t0) / EASE), e = k * k * (3 - 2 * k), w = {}; let moving = false;
    for (const s of SHAPES) { const v = (from[s] || 0) + ((to[s] || 0) - (from[s] || 0)) * e; if (Math.abs(v - (face[s] || 0)) > 1e-4) { w[s] = v; moving = true; } if (v) face[s] = v; else delete face[s]; }
    if (moving && typeof f.setFace === 'function') f.setFace(w);
  }

  /** She nods when she stands.  A look that turns her, a step or another gesture may just be ending: asked again for a moment before it is too soon. */
  async function soon(f, ask) {
    const mine = era; let r = ask();
    for (let t = 0; !r.ok && r.why === 'too_soon' && t < STILL; t += every) { await wait(every); if (mine !== era) return { ok: false, why: 'stopped' }; if (fig() !== f) return { ok: false, why: 'she_moved_on' }; r = ask(); }
    return r;
  }
  /** Her eyes, and her body if she must.  It is over when the turn has begun: what comes next waits for its end. */
  async function turnTo(f, a) { const r = await soon(f, () => look(f, a)); if (r.ok) await wait(every * 2); return r; }
  const sideOf = (f, at) => { const s = f.state, a = Math.atan2(at[0] - s.x, at[2] - s.z) - s.yaw; return Math.sin(a) >= 0 ? 'left' : 'right'; };
  function gesture(f, name, at = null) {
    if (f.mood && f.mood.gestures && f.mood.gestures.includes(name)) return f.mood.act(name) ? { ok: true } : { ok: false, why: 'too_soon' };
    const c = clips(f);
    let clip = CLIP[name];
    if (name === 'point') { const s = at ? sideOf(f, at) : 'right'; clip = c.includes('point_' + s) ? 'point_' + s : c.find(x => x.startsWith('point_')); }
    if (clip && c.includes(clip)) return f.gesture(clip) ? { ok: true } : { ok: false, why: 'too_soon' };
    const near = NEARLY[name]; if (near && c.includes(near)) f.gesture(near);
    once(`no movement for "${name}"${near && c.includes(near) ? `: the nearest, "${near}", was played` : ''}`);
    return { ok: false, why: 'not_made' };
  }
  async function walk(f, id) {
    if (!(f.places || []).some(p => p.id === id)) return { ok: false, why: 'not_here' };
    if (f.state.place === id && (f.state.mode === 'idle' || f.state.mode === 'wait')) return { ok: true, at: id };
    const e = chatErrand = f.errand(id);
    try {
      while (e.state === 'going') { await wait(every); if (fig() !== f) return { ok: false, why: 'she_moved_on' }; }
      return e.state === 'there' ? { ok: true, at: id } : { ok: false, why: ENDED[e.why] || 'no_way' };
    } finally { if (chatErrand === e) chatErrand = null; }
  }
  /** Her eyes, and her body if she must: to him, or to a thing with a place in the realm. */
  function look(f, a) {
    const p = a.target === 'him' ? him() : find(a.target); if (!p) return { ok: false, why: 'not_here' };
    const at = a.target === 'him' ? [p.x, p.y, p.z] : p.at;
    return f.lookAt(at, a.for || (a.target === 'him' ? 2 : 5)) ? { ok: true } : { ok: false, why: f.state.mode === 'idle' || f.state.mode === 'wait' ? 'not_made' : 'too_soon' };
  }
  async function act(a) {
    const f = fig();
    if (!f) return { ok: false, why: 'no_body' };
    try {
      switch (a && a.do) {
        case 'feel': feel(f, a.feel || {}, a.hold); return { ok: true };
        case 'gesture': return GESTURES.includes(a.name) ? await soon(f, () => gesture(f, a.name, a.target ? (find(a.target) || {}).at : null)) : { ok: false, why: 'unknown' };
        case 'go': return await walk(f, a.target);
        case 'be':
          if (!FEET.has(a.name)) { once(`"${a.name}" is not made yet`); return { ok: false, why: 'not_made' }; }
          return a.target ? await walk(f, a.target) : { ok: true };
        case 'look': return await turnTo(f, a);
        case 'show': {
          const p = find(a.target); if (!p) return { ok: false, why: 'not_here' };
          const r = await turnTo(f, a); if (!r.ok) return r;
          const g = await soon(f, () => gesture(f, 'point', p.at)); light(p, 8); return g.ok ? r : g;
        }
        default: return { ok: false, why: 'unknown' };
      }
    } catch (e) { dev(`${a && a.do} failed: ${e && e.message}`); return { ok: false, why: 'not_made' }; }
  }
  return {
    can, act, step, get here() { return !!fig(); }, get feeling() { return { ...feeling }; },
    /** Where she stands, or null. */
    get at() { const f = fig(); return f ? { x: f.state.x, y: f.state.y, z: f.state.z, yaw: f.state.yaw } : null; },
    calm() { const f = fig(); if (f && t0 >= 0) feel(f, {}, 1); feeling = {}; },
    // Closing or silencing chat must not cancel a walk started by the room
    // (e.g. a lesson), even if it replaced a chat request for the same spot.
    stop() {
      era++;
      const f = fig();
      if (chatErrand && f?.state?.errand === chatErrand) f.dropErrand?.('given up');
      chatErrand = null;
    },
  };
}
