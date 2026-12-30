// What the persona he speaks with has around it: the page's note `temple/here@1`, sent with his message (docs/ALIVE.md).
// The server makes the TEMPLE SHEET of it (server/sheet.py); here are only ids, numbers and titles, and nothing is guessed.
//
//   const world = collect({ realm, nav, inspected, persona, host, body, may, exhibits })     the realm as it is now, in one shape for every place
//   const note = sense(world)                                                                pure: the note
//   const s = createSense();  s.note(world, text) -> note                                    the same, but it stays letter for letter the same until something matters
//   things(realm)   side(from, yaw, to)   points(text)   asksToSee(text)
//
// Frame: a figure's yaw is 0 looking along +z and grows to its left (web/js/figure/rig.js); the visitor's is 0 looking along -z.
import { placeById, scopeOf, PLACES, mayOpen } from '../world/places/index.js';

export const HERE = 'temple/here@1';
const NEAR = 8, REACH = 25, MOVED = 4, STRAYED = 6;
const ORDER = ['ahead', 'left', 'right', 'behind'];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const round1 = n => Math.round(n * 10) / 10;

/** Where a thing is for somebody who stands at `from` [x, z] and looks along `yaw`: left and right are his own. */
export function side(from, yaw, to) {
  const a = wrap(Math.atan2(to[0] - from[0], to[1] - from[1]) - yaw) * 180 / Math.PI;
  return Math.abs(a) < 40 ? 'ahead' : Math.abs(a) > 140 ? 'behind' : a > 0 ? 'left' : 'right';
}
/** Do his words point at something before him?  Then what he looks at counts at once. */
export const points = t => /\b(this|that|these|those|it|here|there|what|which|look|see|show)\b/i.test(String(t || ''));
/** Do his words ask what is seen?  Then a picture is worth its time. */
export const asksToSee = t => /\b(look(s|ing)?( at| around)?|see|view|picture|colou?rs?|what('s| is| are) (this|that|these|those|here|there|around|before|in front)|describe|around (you|us|here))\b/i.test(String(t || ''));

export function readView(nav, text) {
  if (!asksToSee(text) && !/\b(?:looking at|pointing at|what(?:'s|’s| is| are) (?:on|in|over)|this|that|these|those)\b/i.test(text)) return null;
  return nav.viewTargets?.() || null;
}

export function currentForm(place) {
  if (place?.id !== 'einstein' || place.half !== 'room') return null;
  return place.stops?.find(s => s.id === 'forms')?.data?.snapshot?.() || null;
}

/** The address of a realm on the sheet: 'hall', 'temple:<persona>', ... or '' when it is none of ours. */
export function addressOf(realm) {
  const id = String((realm && realm.id) || '');
  if (id.startsWith('place:')) { const p = placeById(id.slice(6)); return p && !p.local ? scopeOf(p) : ''; }
  if (id.startsWith('sanctum:')) return 'temple:' + id.slice(8);
  return { plaza: 'hall', forge: 'forge' }[id] || '';
}
/** The page's own address for a place of the sheet. */
export function routeOf(address) {
  const a = String(address || '');
  if (a.startsWith('temple:')) return /^[a-z0-9][a-z0-9_-]{0,39}$/.test(a.slice(7)) ? '#/temple/' + a.slice(7) : '';
  const own = { hall: '#/hall', forge: '#/forge' }[a];
  if (own) return own;
  const p = PLACES.find(x => !x.local && scopeOf(x) === a); return p ? p.route : '';
}
/** Every address he may open now; `forge`: only the owner has one. */
export const openPlaces = (persona, { owner = false } = {}) => ['hall', ...(owner ? ['forge'] : []), ...PLACES.filter(p => !p.local && mayOpen(p, { local: false })).map(scopeOf), 'temple:' + persona];

/** Something the overlay holds, hung or raised by a person or an agent. */
const WORK = /^(ex|st)-[0-9a-f]{8}$/;
const HUNG = new Set(['painting', 'sculpture', 'screen', 'music', 'inscription', 'structure']);
/** What stands in this realm and can be named: { id, title, at: [x, y, z], far }.  `called`: what she calls it, where the title over it would mislead her.  A place of the realm tells its stops and doors; the older realms their points of interest. */
export function things(realm) {
  const out = [], pl = realm && realm.place;
  const add = (id, title, at, focus, called) => { if (id && title && at && at.every(Number.isFinite)) out.push({ id: String(id), title: String(called || title).replace(/\s+/g, ' ').trim().slice(0, 80), ...(called ? { also: String(title) } : {}), at, far: !!(focus && focus.pos && focus.look && Math.hypot(focus.look[0] - focus.pos[0], focus.look[2] - focus.pos[2]) > REACH) }); };
  if (pl && pl.stops) {
    for (const s of pl.stops) add(s.id, s.title, s.at || (s.focus && s.focus.look), s.focus, s.called);           // (one without a place is left out)
    for (const d of pl.doors || []) add(d.id, d.title, d.at && [d.at[0], (d.at[1] || 0) + 1.6, d.at[2]]);
    return out;
  }
  for (const p of (realm && realm.pois) || []) {
    if (!p || p.kind === 'persona' || HUNG.has(p.kind) || WORK.test(p.id)) continue;
    const f = p.focus; add(p.id, p.title, p.pos && [p.pos[0], f && f.look ? f.look[1] : 1.4, p.pos[1]], f);
  }
  return out;
}

/** The realm as it is now.  host: the living figure's (figure/host.js) or null; body: what she can do (body.js). */
export function collect({ realm, nav, inspected = null, persona, host = null, body = null, may = [], exhibits = null, feel = {}, look = true, board = false, others = null, view = null }) {
  const place = addressOf(realm), n = nav.state, st = host && host.state === 'in' && host.figure ? host.figure.state : null, all = things(realm);
  const spots = st ? host.figure.places || [] : [], can = body ? body.can() : null;
  const spot = st && spots.find(s => s.id === st.place), walking = !!(st && st.mode !== 'idle' && st.mode !== 'wait');
  let me;
  if (st) me = { body: true, x: st.x, z: st.z, yaw: spot && !walking && Number.isFinite(spot.yaw) ? spot.yaw : st.yaw, spot: walking || !spot ? '' : spot.id, title: walking || !spot ? '' : spot.title || '', pose: walking ? 'walk' : 'stand' };
  else {
    // no figure: its own stone and light in its temple; anywhere else it is a voice beside him, and looks where he looks
    const own = ((realm && realm.pois) || []).find(p => p.kind === 'persona' && p.id === 'speak'), f = own && own.focus && own.focus.pos;
    me = place === 'temple:' + persona && own ? { body: false, x: own.pos[0], z: own.pos[1], yaw: f ? Math.atan2(f[0] - own.pos[0], f[2] - own.pos[1]) : 0 } : { body: false, beside: true, x: n.x, z: n.z, yaw: wrap(n.yaw + Math.PI) };
  }
  const targets = Object.fromEntries(Object.entries(view || {}).filter(([, id]) => all.some(t => t.id === id && !WORK.test(id))));
  const f = nav.focused, seen = f && f.kind && f.kind !== 'persona' ? f : inspected && inspected.kind !== 'persona' ? inspected : all.find(t => t.id === targets.center);
  const seenAt = seen?.focus?.look || seen?.at;
  const ours = seen && all.find(t => t.id === String(seen.id));
  const living = realm && realm.living, other = living && living.state === 'in' && realm.avatar && realm.avatar.persona !== persona ? [realm.avatar.persona] : [];
  return {
    form: board && persona === 'einstein' ? currentForm(realm?.place) : null,
    targets,
    place, half: (realm && realm.place && realm.place.halves && realm.place.halves.length > 1 && realm.place.half) || '', halves: (realm && realm.place && realm.place.halves) || [], me, feel,
    him: { x: n.x, z: n.z, looks: seen && seen.id && seen.title ? { id: String(seen.id), title: String(ours ? ours.title : seen.title).slice(0, 80), at: seenAt ? [...seenAt] : null, ...(WORK.test(seen.id) ? { kind: String(seen.kind || ''), by: String((seen.data && seen.data.by) || '') } : {}) } : null },
    things: all, others: others || other, exhibits: exhibits || [], spots: spots.map(s => ({ id: s.id, title: s.title || '' })), can, may, look, board: !!board,
  };
}

export function sense(w, since = []) {
  const { me, him } = w, from = [me.x, me.z], half = w.half && w.halves.includes(w.half) ? w.half : '';
  const every = w.things.filter(t => !(me.spot && t.id === me.spot)).map(t => { const m = Math.hypot(t.at[0] - me.x, t.at[2] - me.z); return { ...t, m, side: side(from, me.yaw, [t.at[0], t.at[2]]) }; });
  // (a wide place may have nothing within reach: then its two nearest things are named as they are, far away)
  const wide = !every.some(t => t.far || t.m <= REACH) ? every.sort((a, b) => a.m - b.m).slice(0, 2).map(t => ({ ...t, far: true })) : null;
  const list = (wide || every)
    .filter(t => t.far || (t.m <= REACH && t.m >= 0.6)).sort((a, b) => (a.far - b.far) || a.m - b.m || (a.id < b.id ? -1 : 1));
  const looks = him.looks, near = [], put = t => { if (t && near.length < NEAR && !near.includes(t)) near.push(t); };
  put(looks && list.find(t => t.id === looks.id));
  for (const s of ORDER) list.filter(t => t.side === s).slice(0, 2).forEach(put);
  near.sort((a, b) => ORDER.indexOf(a.side) - ORDER.indexOf(b.side) || (a.far - b.far) || a.m - b.m);
  const can = w.can || {}, names = Object.fromEntries((w.spots || []).filter(s => s.title).map(s => [s.id, s.title]));
  return {
    spec: HERE, place: w.place, half,
    ...(w.targets && Object.keys(w.targets).length ? { view: w.targets } : {}),
    ...(w.form ? { form: w.form } : {}),
    me: { body: !!me.body, ...(me.spot ? { spot: me.spot, title: me.title } : {}), pose: me.pose || 'stand', feel: Object.fromEntries(Object.entries(w.feel || {}).map(([k, v]) => [k, round1(v)])) },
    him: { ...(me.beside ? { m: 1 } : { side: side(from, me.yaw, [him.x, him.z]), m: Math.round(Math.hypot(him.x - me.x, him.z - me.z)) }), ...(looks ? { looks: { id: looks.id, title: looks.title, ...(looks.kind ? { kind: looks.kind, by: looks.by } : {}) } } : {}) },              // (whose hand hung it: the server looks for itself)
    near: near.map(t => ({ id: t.id, title: t.title, side: t.side, ...(t.far ? { far: true } : { m: Math.max(1, Math.round(t.m)) }) })),
    others: w.others, hangs: w.exhibits.slice(0, 40).map(e => ({ scope: e.scope, id: e.id })), since: since.slice(0, 4),
    can: { gestures: can.gestures || [], things: can.things || {}, spots: can.spots || [], halves: w.halves.length > 1 ? w.halves.filter(h => h !== half) : [], names, look: !!can.look, show: !!can.show, ...(w.board ? { board: true } : {}), places: w.may },
    ...(w.lead ? { lead: w.lead } : {}),                                       // in a talk of several: who walks ahead now, and where to (figure/circle.js)
  };
}

/** A note that keeps still.  Where she stands, what is near and where he is are told anew only when one of them moved for good, so the same sheet goes out again. */
export function createSense() {
  let last = null;                                       // { note, key, x, z, m }
  return {
    note(w, text = '', since = []) {
      const n = sense(w, since), key = JSON.stringify([n.place, n.half, n.me.body, n.me.spot || '', n.others, n.can, n.hangs, n.lead || 0, n.form, n.view, n.him.looks?.id]);
      const far = !last || Math.hypot(w.me.x - last.x, w.me.z - last.z) > MOVED || Math.abs((n.him.m ?? 0) - (last.note.him.m ?? 0)) > STRAYED;
      if (last && last.key === key && !far && !asksToSee(text)) return { ...last.note, me: { ...last.note.me, feel: n.me.feel }, since: n.since };
      last = { note: n, key, x: w.me.x, z: w.me.z }; return n;
    },
    forget() { last = null; },
  };
}
