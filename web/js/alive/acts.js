// The one gatekeeper between what a reply asks for and what happens (docs/ALIVE.md, "Words that act").  A mark becomes a movement of its own speaker,
// an offer to him, or nothing; what was not possible is kept for the next sheet, so she is told.  He is never told about it, and is never carried off.
//
//   const acts = createActs({ body, names, world, offer, show, arrived, onward, picture, dev })
//                               onward(id): she is leading him on a walk, and the walk goes on to that spot of hers -> Promise<{ ok, why? }>; null: she is not leading, she goes there by herself
//   acts.begin({ hold })        a reply to him has begun on the direct line; hold: a voice will speak it, so hands and feet wait for the first sound
//   acts.take(list)             the marks of a piece (lib/talk-marks.js), in their order
//   acts.sound()                the voice is heard; or: no voice will come.  What was held goes on
//   acts.end() / acts.stop()    the reply is over / he pressed Stop: what waits is dropped
//   acts.tick()                 once a frame: he walked away, or something waited too long
//   acts.since()                what was not possible since the last message: [{ do, target?, ok: false, why }], and it is empty again
import { ROOMS, roomNamed } from '../world/places/rooms.js';
import { placeById, scopeOf } from '../world/places/index.js';

export const LIMITS = { feel: 4, gesture: 3, go: 2, wear: 1, show: 2, look: 3 };
const WAITING = 4, STALE = 20, AWAY = 12;
const kindOf = a => (a.do === 'be' ? 'go' : a.do);
const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]s?\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w && !SMALL.has(w));
const SMALL = new Set(['the', 'a', 'an', 'of', 'to', 'at', 'in', 'on', 'by', 'her', 'his', 'your', 'my', 'is']);

/** One of `list` ({ id, title }) by the name a mark gave it: its id, then all of its title, then words that only one of them has.  null: none, or not clear. */
export function pickName(name, list) {
  const id = String(name || '').toLowerCase().trim().replace(/\s+/g, '-'), w = words(name); if (!id) return null;
  const same = list.find(x => x.id === id) || list.find(x => x.id.replace(/_/g, '-') === id); if (same) return same;
  if (!w.length) return null;
  const exact = list.filter(x => [x.title, x.also].some(t => t && words(t).join(' ') === w.join(' '))); if (exact.length) return exact[0];
  const part = list.filter(x => { const t = new Set([...words(x.title), ...words(x.id)]); return w.every(y => t.has(y)); });
  return part.length === 1 ? part[0] : null;
}
/** Is `name`, word for word, the id or the title of one of them? */
export function isNamed(name, list) { const n = words(name).join(' '); return !!n && list.some(x => words(x.id).join(' ') === n || words(x.title).join(' ') === n); }
/** What a mark's target means here, in this order: a spot of this half by its id, a room of a great house by its whole name (world/places/rooms.js), a spot
 *  by words of its title, a half of this place, a place of the realm by its name on the sheet.  A room of a house one is not in: { is: 'place', id, half }. */
export function resolve(target, { spots = [], halves = [], half = '', names = {}, persona = '', may = [], place = '' }) {
  const r = roomNamed(target), house = r && scopeOf(placeById(r.place)), own = spots.find(x => x.id === String(target || '').toLowerCase().trim().replace(/\s+/g, '-'));
  if (r && !own) return house === place ? (r.half === half ? { is: 'here', id: place } : halves.includes(r.half) ? { is: 'half', id: r.half } : null) : may.includes(house) ? { is: 'place', id: house, half: r.half, name: r.name } : { is: 'shut', id: house };
  const s = pickName(target, spots); if (s) return { is: 'spot', id: s.id };
  const key = String(target || '').toLowerCase().trim().replace(/^the[ -]/, '').replace(/\s+/g, '-');
  if (halves.length > 1 && halves.includes(key) && key !== half) return { is: 'half', id: key };
  const list = Object.keys(names).map(id => ({ id, title: id.replace(/-/g, ' ') })), n = pickName(key, list) || pickName(key.replace(/-/g, ' '), list);
  if (!n && ROOMS[persona]?.[key] && scopeOf(placeById(persona)) !== place) return resolve(ROOMS[persona][key][1], { may, place, half });                       // her own house, from elsewhere: [[go garden]] is hers
  if (!n) return null;
  const [at, room = ''] = (names[n.id] === 'temple:*' ? 'temple:' + persona : names[n.id]).split('/');                      // (einstein-office: one room of a place)
  if (at === place) return !room || room === half ? { is: 'here', id: at } : halves.includes(room) ? { is: 'half', id: room } : { is: 'here', id: at };
  return may.includes(at) ? { is: 'place', id: at, name: n.id, ...(room ? { half: room } : {}) } : { is: 'shut', id: at };
}

export function createActs({ body, names = () => ({}), world, offer = () => {}, arrived = () => {}, onward = () => null, picture = () => {}, felt = () => {}, dev = () => {}, clock = () => performance.now() / 1000 }) {
  let n = {}, over = false, held = false, on = false, wait = [], busy = null, from = null, notes = [], era = 0;
  const say = (a, why, target = a.target) => { if (notes.length < 8) notes.push({ do: a.do, ...((a.do === 'gesture' || a.do === 'be' ? a.name : target) ? { target: String(a.do === 'gesture' || a.do === 'be' ? a.name : target).toLowerCase().replace(/\s+/g, '-').slice(0, 40) } : {}), ok: false, why }); };
  const drop = why => { for (const a of wait) say(a.act, why); wait = []; };

  async function run(a) {
    const w = world(), mine = era;
    let r;
    if (a.do === 'go' || (a.do === 'be' && a.target && (a.name === 'stand' || a.name === 'stroll' || a.name === 'invite'))) {
      const t = a.target ? resolve(a.target, w) : null;
      if (!t) r = { ok: false, why: a.target ? 'not_here' : 'unknown' };
      else if (t.is === 'here') r = { ok: true };
      else if (t.is === 'shut') r = { ok: false, why: 'not_here' };
      else if (t.is === 'place' || t.is === 'half') { offer(t); r = { ok: true }; }
      else {
        const led = onward(t.id);
        // (what follows in her reply is meant for the place they go to: it has waited for the way, however long that was)
        if (led) { r = await led; if (r.ok) for (const q of wait) q.t = clock(); } else { r = await body.act({ do: 'go', target: t.id }); if (r.ok && mine === era) arrived(t.id); }
      }
    } else if (a.do === 'be') r = await body.act({ do: 'be', name: a.name });
    else if (a.do === 'show') { const t = pickName(a.target, w.things || []), room = !t && roomNamed(a.target) ? resolve(a.target, w) : null;             // [[show ballroom]]: a room is shown by going there, and he is asked
      if (room && (room.is === 'half' || room.is === 'place')) { offer(room); r = { ok: true }; } else r = t ? await body.act({ do: 'show', target: t.id }) : { ok: false, why: body.here ? 'not_here' : 'no_body' }; }
    else if (a.do === 'look') {
      const t = a.target === 'him' ? { id: 'him' } : pickName(a.target, [...(w.things || []), ...(w.spots || [])]);
      r = t ? await body.act({ do: 'look', target: t.id }) : { ok: false, why: body.here ? 'not_here' : 'no_body' };
    } else if (a.do === 'gesture') r = await body.act({ do: 'gesture', name: a.name });
    else r = { ok: false, why: 'unknown' };
    if (!r.ok && mine === era) { say(a, r.why); dev(`${a.do} ${a.name || a.target || ''}: ${r.why}`); }
  }
  function go() {
    while (!busy && wait.length && !held) {
      const { act, t } = wait.shift();
      if (clock() - t > STALE) { say(act, 'she_moved_on'); continue; }
      const me = busy = run(act).catch(e => dev(String(e && e.message))).finally(() => { if (busy === me) busy = null; go(); });
    }
  }
  return {
    begin({ hold = false } = {}) { era++; n = {}; over = false; held = !!hold; on = true; wait = []; const w = world(); from = { x: w.him.x, z: w.him.z, place: w.place, half: w.half }; },
    take(list) {
      if (!on) return;
      for (const a of list || []) {
        const k = kindOf(a); if (!(k in LIMITS)) continue;
        n[k] = (n[k] || 0) + 1;
        if (n[k] > LIMITS[k]) { if (!over) { over = true; say(a, 'too_many'); } continue; }
        if (a.do === 'wear') continue;                                                    // the server reads that one itself, in her own words (server/home.py)
        if (a.do === 'feel') { felt(a.feel); body.act({ do: 'feel', feel: a.feel }).then(r => { if (!r.ok && r.why !== 'no_body') say(a, r.why, null); }); continue; }
        if (a.do === 'look' && a.target === 'around') { picture(); continue; }              // (a picture for his next message: nothing of hers moves)
        if (wait.length >= WAITING) { if (!over) { over = true; say(a, 'too_many'); } continue; }
        wait.push({ act: a, t: clock() }); go();
      }
    },
    /** A mark that is no word of ours: she is told once. */
    odd(list) { if (on && list && list.length && !notes.some(x => x.do === 'word')) notes.push({ do: 'word', ok: false, why: 'unknown' }); },
    /** What the server said of her clothes ({ id, ok, why }). */
    heard(d) { if (d && d.ok === false && d.why) say({ do: 'wear', target: d.id || undefined }, d.why); },
    sound() { if (held) { held = false; for (const w of wait) w.t = clock(); go(); } },
    end() { if (held) this.sound(); },
    stop() { drop('stopped'); held = false; on = false; era++; },
    tick() {
      if (!on || !from) return;
      const w = world(); if (!w) return; if (w.led) { from.x = w.him.x; from.z = w.him.z; }      // (she leads him: he does not walk away from her words, he walks with them)
      if (wait.length && (w.place !== from.place || w.half !== from.half || Math.hypot(w.him.x - from.x, w.him.z - from.z) > AWAY)) drop('she_moved_on');
      if (!held && wait.length && !busy) go();
    },
    since() { const s = notes; notes = []; return s.slice(0, 4); },
    /** The message they were for never went out. */
    back(list) { notes = [...(list || []), ...notes].slice(0, 8); },
    get waiting() { return wait.length; }, get held() { return held; }, get busy() { return !!busy; },
  };
}
