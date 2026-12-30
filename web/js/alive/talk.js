// What makes a talk one with somebody who is there: the direct line, the note of the place, the marks in a reply, the picture, and "What she knows"
// (docs/ALIVE.md).  ui/chat.js calls it; everything of the realm it needs is read here and nowhere else in the talk.
//
//   const alive = createAlive({ ctx, api, live, follow, outfits, moved })      moved(): the talk's own height has changed
//   alive.meet(persona, who, meta) / alive.leave()        a talk opened, closed.  Stone enables world context with its own companions switch.
//   alive.direct(sid) -> bool                             does this conversation go on the persona's direct line?
//   alive.send(sid, text, opts, { plain, whole })         the same shape as api.chat.send (`whole`: his words with a note under them that he can see); falls back to the older line only if nothing was ever sent on this one
//   const r = alive.reply({ voice, said, each, dollars }) one reply; each(part): its parts in their order, { say } { open: 'board' } { line, block } { close }
//                                                         `said`: his sentence, a yes to her offer takes him there (consent.js):  r.event(name, data)   r.feed(piece) -> what is spoken   r.shown   r.text(whole) -> the finished reply as the page shows it   r.end(whole) -> what is spoken   r.stop()
//   alive.text(text, sid)                                 the same for a reply of an earlier hour
//   both(q): a talk of all three begins (ui/circle.js); both(): may it at all?  Offered where somebody else lives than who took him there
//   alive.stop() / alive.answers() / alive.interrupted()  his Stop; he begins to type or to speak; he speaks over her: his word wins, he is never moved against it
//   alive.frame({ heard, quiet })                         once a frame
import { createFilter, clean } from '../lib/talk-marks.js';
import { collect, createSense, addressOf, openPlaces, routeOf, things, asksToSee, points, readView } from './sense.js';
import { createBody } from './body.js';
import { createActs, resolve, pickName, isNamed } from './acts.js';
import { createGuess, LASTS } from './mood.js';
import { consents, declines } from './consent.js';
import { wish, promised } from './wish.js';
import { goalIn, leadWords } from './lead-words.js';
import { PLACES, scopeOf } from '../world/places/index.js';
import { roomNamed, roomTitle, roomWords } from '../world/places/rooms.js';
import { withRealm } from '../stone/world.js';

const TURN = 'temple/turn@1', EYE = 'temple/eye@1', LINE_KEY = sid => 'temple-chat-line:' + sid, NAMES_KEY = 'temple-place-names';
const PICTURE_S = 60, PICTURE_WAIT = 1800, FAR = 3, BEGIN = 2500, BACK = 20000, ARRIVE = 120000;
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ss = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
/** Blocks this page keeps out of the words: her journal's.  What somebody draws (ui/board.js; ui/study.js: form, chart) stays on the page and is
 *  handed on; it never reaches the voice. */
const BLOCKS = ['journal'], DRAWN = ['board', 'form', 'chart'];

/** A finished text as the page shows it: marks and stage directions gone; `page`: her journal's block too (it is in her journal). */
export const shownText = (text, page = true, knows) => clean(text, { blocks: page ? BLOCKS : [], knows }).text;
// How much of a reply is read as more than words.  A persona that was told where it is (`here`, or a conversation held on its own line) writes marks, and now and
// then *smiles*; the others were taught nothing, so nothing of theirs is taken away: with the switch off a reply is what it is, letter by letter.
const AS_IT_IS = { push: p => ({ say: p, show: p, acts: [], odd: [] }), end: () => ({ say: '', show: '', acts: [], odd: [] }) };
/** The keys that walk or turn him (core/nav.js), and what else is his hand on the world. */
const STEPS = new Set(['w', 'a', 's', 'd', 'q', 'e', ' ', 'm', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']), HAND = ['keydown', 'pointerdown', 'mousedown', 'touchstart', 'click', 'wheel'];
const writing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };

export function createAlive({ ctx, api, live = () => null, follow = () => false, outfits = () => null, both = null, moved = () => {} }) {
  const realm = () => { try { return window.__empyrean?.realms?.current || null; } catch (e) { return null; } };
  const dev = t => console.info('alive: ' + t), faults = new Set();
  /** Her senses and her body are never worth his words or hers: a fault there is a line for the developer, and the talk goes on. */
  const safe = (what, fn, or) => { try { return fn(); } catch (e) { const t = `${what} failed: ${e && e.message}`; if (!faults.has(t)) { faults.add(t); dev(t); } return or; } };
  let persona = null, who = '', on = null,                       // on: null not known yet, false no, else { line, names, eye }
    stood = null, over = false,                                   // where he stood when the reply began; over: he has spoken over it
    seen = createSense(), feeling = { calm: 0.5 }, feltAt = 0, wantsPicture = false, pictureAt = -1e9, card = null, cardT = 0, lit = null, litT = 0;
  let known = {}; try { known = JSON.parse(ss.get(NAMES_KEY)) || {}; } catch (e) { /* none yet */ }                       // the names of places as they were last told: they serve until the server has answered
  const usable = sid => !!(on && persona && on.line.includes(persona)), ours = () => !!(persona && api.own && api.own.has(persona));       // ours: one of the people of the house (core/local.js): they stay in their hall, and take him nowhere
  const him = () => { const n = ctx.nav?.state; return n ? { x: n.x, y: n.y ?? 1.65, z: n.z } : null; };
  const find = name => { const r = realm(); if (!r) return null; const f = live()?.figure; const sp = ((f && f.places) || []).map(p => ({ id: p.id, title: p.title || '', at: [p.pos[0], (p.y ?? p.pos[2] ?? 0) + 1.3, p.pos[1]] })); return pickName(name, [...things(r), ...sp]); };
  /** Its label is lit for some seconds; nobody's camera moves. */
  function light(t, seconds) { const L = ctx.labels; if (!L || !L.attend) return; L.attend('shown', { id: t.id, focus: { look: t.at } }); lit = L; litT = performance.now() + seconds * 1000; }
  const body = createBody({ host: live, him, find, light, dev });
  const guess = createGuess();
  const place = () => { const r = realm(), f = live()?.figure, st = r && r.place, half = (st && st.halves && st.halves.length > 1 && st.half) || '';
    return { place: addressOf(r), half, halves: (st && st.halves) || [], him: him() || { x: 0, z: 0 }, persona, names: (on && on.names) || known, may: may(), led: leads(), spots: body.here ? ((f && f.places) || []).map(p => ({ id: p.id, title: p.title || '' })) : [], things: r ? safe('the things here', () => things(r), []) : [] }; };
  /** Is this the name of something here?  Then [go balcony] with one bracket is a mark too; [go home] is speech. */
  const knows = name => safe('names', () => { const w = place(), o = outfits() || []; return !!roomNamed(name) || isNamed(name, [...w.spots, ...w.things, ...[...w.halves, ...Object.keys(w.names)].map(id => ({ id })), ...o]); }, false);
  const may = () => (ours() ? [] : openPlaces(persona, { owner: withRealm('forge') }));
  const acts = createActs({ body, world: place, offer, arrived, onward, picture: () => { wantsPicture = true; }, felt: f => { feeling = f; feltAt = performance.now(); guess.own(); live()?.life?.feel?.(f); }, dev });

  /* ---- one small line under the talk: an offer, never a deed ---- */
  const strip = h('div', 'av-strip'); strip.hidden = true; strip.setAttribute('role', 'status');
  let offered = null, accepted = null, brought = null;            // the place she offers; the one he has just said yes to; the card with the way back
  // What he asked for in his own words (wish.js).  asked: a wish that waits for her to say where; gone: this turn has taken him somewhere; led: her marks take care of it;
  // spoke: the place her last words promised; last: where he was before she brought him
  let asked = null, gone = false, led = false, from = '', spoke = null, last = '', turned = null;      // turned: { id, done }: the stop his words have turned a walk to
  let auto = null;                                                // an offer that begins by itself: { ask, hash, at }; until it has begun, whatever he does ends it
  function unask() { clearTimeout(cardT); cardT = 0; card = null; offered = brought = null; watch(null); const was = strip.hidden; strip.hidden = true; strip.textContent = ''; if (!was) moved(); }
  function watch(a) { if (!auto !== !a) for (const k of HAND) window[a ? 'addEventListener' : 'removeEventListener']?.(k, hand, true); auto = a; }
  /** His hand on the world: a walking key, a click, a touch, the wheel.  (The talk's own panel is no part of the world.) */
  function hand(ev) {
    if (ev.type === 'keydown') { if (writing() || ev.metaKey || ev.ctrlKey || ev.altKey || !STEPS.has(String(ev.key).toLowerCase())) return; } else if (ev.target && ev.target.closest && ev.target.closest('.ch')) return;
    unask();
  }
  const walks = () => { const n = ctx.nav?.state; return !!n && !!n.moving; };
  /** He has left the spot, by himself: a glide (she brought him to her a moment ago) is no step of his. */
  function strayed() { const n = ctx.nav?.state; if (location.hash !== auto.hash) return true; if (!n || !auto.at) return false; if (n.mode === 'glide') { auto.at = him(); return false; } return walks() || Math.hypot(n.x - auto.at.x, n.z - auto.at.z) > 1; }
  /** He begins to answer, by hand or by mouth: it does not begin by itself any more, it asks. */
  function answers() { if (auto && !auto.asked) { const a = auto; a.ask(); watch({ ...a, asked: true }); } }
  function ask(text, ...buttons) {
    unask(); const me = card = {}; strip.append(h('span', 'av-t', text));
    for (const [label, fn] of buttons) { const b = h('button', 'av-b', label); b.type = 'button'; b.addEventListener('click', () => { if (card === me) { unask(); fn && fn(); } }); strip.append(b); }
    strip.hidden = false; moved(); return me;
  }
  const OLD = { hall: 'the Hall', forge: 'the Forge' };
  const placeOf = address => PLACES.find(x => scopeOf(x) === address)?.id;
  const people = () => { try { return (ctx.hud?.ui?.personas || []).filter(p => p && p.persona).map(p => ({ id: String(p.persona), name: String(p.name || p.display_name || p.persona) })); } catch (e) { return []; } };
  const nameOf = t => { const room = t.is === 'half' ? roomTitle(realm()?.place?.id, t.id) : t.half ? roomTitle(placeOf(t.id), t.half) : ''; if (room) return room.replace(/^The /, 'the ').replace(/^Her /, 'her ');
    if (t.is === 'half') return 'the ' + t.id.replace(/-/g, ' '); const p = PLACES.find(x => !x.local && scopeOf(x) === t.id); if (p) return p.title.replace(/^The /, 'the ');
    const o = t.id.startsWith('temple:') && t.id !== 'temple:' + persona && people().find(x => 'temple:' + x.id === t.id); return OLD[t.id] || `${o ? o.name : who}\u2019s ${o ? '' : 'own '}temple`; };
  /** The page's address for it: a place, a half of this one, and where it was named so, a half or a stop inside. */
  function way(t) {
    const r = realm(), pl = r && r.place;
    if (t.is === 'half') return !pl || !pl.address ? '' : t.stop ? routeOf(addressOf(r)) + '/' + t.id + '/' + t.stop : pl.address(t.id);
    const to = routeOf(t.id); return to && t.half ? to + '/' + t.half + (t.stop ? '/' + t.stop : '') : to;
  }
  /** He goes there, and she with him: together.js sets her beside him where they arrive. */
  const goTo = async hash => {
    try {
      if (ctx.together?.travel && persona) return await ctx.together.travel(hash, persona);
      ctx.go(hash);
    } catch { return { ok: false }; }
  };
  /** The way to another place or half: { title, back, go, bring }, or null if there is none or he is there. */
  function journey(t) {
    const to = way(t), r = realm(); if (!to || to === location.hash || (t.is === 'place' && !t.half && t.id === addressOf(r)) || (t.is === 'half' && !t.stop && r && r.place && r.place.half === t.id)) return null;
    const back = location.hash, title = nameOf(t);
    const bring = () => {
      watch(null); gone = true; asked = null; last = back; been(t.id);
      const home = () => goTo(back);
      const b = brought = ask(`On the way to ${title}…`, ['Go back', home]);
      b.waits = { is: t.is, id: t.id, half: t.half, to, title, home, most: performance.now() + ARRIVE };
      goTo(to).then(result => { if (card === b && result?.ok === false) unask(); });
    };
    const destination = t.is === 'half' ? `${addressOf(r)}/${t.id}` : t.id + (t.half ? '/' + t.half : '');
    return { title, back, bring, destination };
  }
  /** Another place or half: he is asked, unless he has asked himself.  With Follow on it begins by itself, visibly, and can be undone. */
  function offer(t) {
    const j = journey(t); if (!j || (gone && t.is !== 'half')) return;      // (he said yes, or asked, and is on his way: she says it once more)
    const { title, back, bring } = j;
    const names = (on && on.names) || known, mine = over ? null : { bring, destination: j.destination, place: [title, ...(t.half ? roomWords(placeOf(t.id), t.half) : []), ...(t.is === 'half' ? [t.id, ...roomWords(realm()?.place?.id, t.id)] : Object.keys(names).filter(k => names[k] === t.id))] };      // (spoken over: a yes of his was no answer to this)
    const question = () => { ask(`${who} would like to show you ${title}.`, ['Come along', bring], ['Stay here']); offered = mine; };
    if (asked && !over && !walks() && location.hash === from) { bring(); return; }
    if (!follow() || over || walks()) { question(); return; }
    const me = ask(`On the way to ${title}…`, ['Stay here']); offered = mine; watch({ ask: question, hash: back, at: him() });
    cardT = setTimeout(() => {
      if (card !== me || !auto) return; if (strayed()) { unask(); return; } if (!follow()) { question(); return; }
      bring();
    }, BEGIN);
  }

  /* ---- he asks to be taken: his own words are enough, whether she writes her mark or forgets it ---- */
  const BEEN = 'temple-been', SHOWN = PLACES.filter(p => !p.local).map(scopeOf);
  const seenPlaces = () => { try { const l = JSON.parse(ss.get(BEEN)); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; } catch (e) { return []; } };
  function been(id) { ss.set(BEEN, JSON.stringify([...seenPlaces().filter(x => x !== id), id].slice(-SHOWN.length + 2))); }
  /** 'Take me somewhere', and she named no place: one he has not been shown for the longest time. */
  function anywhere() { const here = addressOf(realm()), can = may(), l = SHOWN.filter(x => x !== here && can.includes(x)), old = seenPlaces(), fresh = l.filter(x => !old.includes(x)); return fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : old.find(x => l.includes(x)) || null; }
  const world = () => { const r = realm(); return { who, persona, place: addressOf(r), people: people() }; };
  const open = t => t && (t.is === 'half' || may().includes(t.id) || people().some(p => 'temple:' + p.id === t.id));
  /** His sentence, read once as the turn begins.  A place he names is where they go, as his words go out; else the wish waits for hers. */
  function asks(his) {
    asked = turned = null; gone = led = false; from = location.hash;
    // An explicit visitor request only needs the local route map. During a
    // rolling update an older server can still provide figures but no sheet.
    if (!his || ours() || !(usable() || ctx.comes?.(persona))) return null;
    const w = safe('his wish', () => wish(his, world()), null);
    const T = ctx.together;
    if (T?.lead && ctx.nav?.mode === 'pilgrim' && ctx.comes?.(persona)) {
      const command = leadWords(his, { people: [{ id: persona, name: who, short: persona }], walking: T.state?.walk?.persona === persona });
      if (command?.do === 'stop') return { bring: () => T.end() };
      if (command?.do === 'on') return { bring: () => T.walkOn() };
      const f = w?.there ? spoke : w;
      const local = f?.stop && hereabouts(f.to) ? f.stop : null;
      if (local || (command?.to && !f?.to && !f?.there && !f?.back)) {
        const { things, spots } = place();
        const id = local || (goalIn(command.to, things) || goalIn(command.to, spots))?.id;
        // Writing owns the approach; a simultaneous guided tour would drag
        // the writer back to the visitor's side of the board.
        if (command?.activity && id === 'board' && ctx.board?.writes?.(persona)) return null;
        if (id) return { bring() {
          gone = true;
          turned = { id, done: walkTo(id) };
        } };
      }
    }
    if (!w || (!usable() && !w.to)) return null;
    if (w.back && last && last !== from) { const to = last; return { bring: () => { gone = true; last = from; goTo(to); } }; }
    const f = w.to ? w : w.there ? spoke : null;
    const j = f && open(f.to) ? journey({ ...f.to, stop: f.stop }) : null; if (j) return j;
    if (!w.to && !w.back) asked = w;
    return null;
  }
  /** Her reply is over, he had asked, and nothing of hers has taken him: what she promised in her words, else what he said, else a place of the realm. */
  function fulfil(said) {
    if (!said.trim() || ours()) return;
    const f = safe('her promise', () => promised(said, world(), !!(asked && asked.any)), null); spoke = gone ? null : f;
    if (!asked || gone || led || over) return;
    if (f && open(f.to)) { offer({ ...f.to, stop: f.stop }); if (gone || offered) return; }
    if (asked.open) { const w = place(), ws = String(asked.open).split(' '); for (let n = ws.length; n; n--) { const s = pickName(ws.slice(0, n).join(' '), w.spots); if (s) { acts.take([{ do: 'go', target: s.id }]); return; } } }
    if (asked.any) { const id = anywhere(); if (id) offer({ is: 'place', id }); }
  }
  /** Is he there, and is it drawn?  From then on he has twenty seconds to say `Go back`; a great place takes longer than that to be built. */
  function landed({ is, id, half, to }) {
    const r = realm(); return location.hash === to && window.__templeReady !== false && (is === 'half' ? !!(r && r.place && r.place.half === id) : addressOf(r) === id && (!half || r.place?.half === half));
  }
  function goBackEnds() {
    if (!brought || card !== brought || !brought.waits) return;
    const b = brought, w = b.waits, r0 = realm();
    if (!landed(w)) { if (performance.now() > w.most) unask(); return; }
    w.at ||= performance.now(); if (r0 && r0.lives && r0.lives !== persona && both && !r0.living && performance.now() - w.at < 5000) return; b.waits = null; let mine = b;
    strip.children[0].textContent = `${who} brought you to ${w.title}.`;
    // somebody else is at home here, in person: a talk of all three is one press away
    const q = safe('who lives here', () => { const r = realm(); return (r && r.living && r.living.state !== 'failed' && (r.lives || (r.avatar && r.avatar.persona))) || null; }, null), n = q && q !== persona && both && !ours() && both() && people().find(p => p.id === q);
    if (n) { mine = ask(`${who} brought you to ${w.title}. ${n.name} is at home here.`, ['Talk with both', () => both(q)], ['Go back', w.home]); brought = mine; }
    cardT = setTimeout(() => { if (card === mine) unask(); }, n ? 3 * BACK : BACK); }
  /** She walked to a spot and stands more than a few steps from him.  With Follow on he is brought to her, but only if he waited where he was. */
  function arrived() {
    const at = body.at, n = him(); if (!at || !n || auto || Math.hypot(at.x - n.x, at.z - n.z) <= FAR) return;
    const go = () => { const p = (realm()?.pois || []).find(x => x.kind === 'persona' && x.id === (ours() ? persona : 'speak')); if (p && p.focus && ctx.nav.focus) ctx.nav.focus(p.focus, null); };
    const waited = stood && !over && !walks() && ctx.nav.state.mode !== 'glide' && location.hash === stood.hash && ctx.nav.focused === stood.focused && Math.hypot(n.x - stood.x, n.z - stood.z) <= FAR;
    if ((follow() || asked) && waited) { asked = null; go(); } else ask(`${who} is there.`, [`Go to ${who}`, go], ['Stay here']);
  }
  /** She is leading him on a walk (L), and he goes with her: the spot her own words name is where the walk goes next, and he with her.  Otherwise null: she goes there by herself. */
  const leads = () => { const w = ctx.together?.state?.walk; return !!w && w.persona === persona && w.inStep && !w.paused; };
  function onward(id) {
    if (/^(board|slate\d*)$/.test(id) && (ctx.board?.state?.approaching || ctx.board?.state?.pen?.idle === false)) return Promise.resolve({ ok: true });
    if (turned && turned.id === id) return turned.done;                  // (his words have said so already)
    if (asked?.open && !over && !walks() && location.hash === from && ctx.together?.lead && ctx.comes?.(persona)) {
      asked = null;
      return walkTo(id);
    }
    const spot = leads() && own(id); return spot ? walkTo(spot) : null;
  }
  const own = id => (live()?.figure?.places || []).find(p => p.id === id);
  const walkTo = to => ctx.together.lead({ persona, to, quiet: true }).then(r => (r.ok ? r.there || { ok: true } : { ok: false, why: r.why === 'not_here' ? 'not_here' : 'no_way' }), () => ({ ok: false, why: 'no_way' }));
  /** Is that where they are now: this half of this place? */
  const hereabouts = t => { const r = realm(), pl = r && r.place; return !!pl && (t.is === 'half' ? pl.half === t.id : t.is === 'place' && t.id === addressOf(r) && (!t.half || pl.half === t.half)); };
  /** His Stop: what waits is dropped, she stops where she is, and no offer is left (only the way back, if she has brought him).  Nothing of this reply begins any more. */
  function stop() { accepted = asked = null; if (!brought || card !== brought) unask(); safe('stopping', () => { acts.stop(); body.stop(); }); }

  /** A mark of hers that will move them: a place, a half, a spot that there is. */
  const goes = a => { if (a.do !== 'go' && !(a.do === 'be' && a.target)) return false; const t = resolve(a.target, place()); return !!t && t.is !== 'here' && t.is !== 'shut'; };

  /* ---- what is sent ---- */
  function hangs() {
    const r = realm(), a = addressOf(r), scope = { hall: 'plaza', 'realm:network': 'network' }[a] || a;
    return ((r && r.pois) || []).filter(p => /^ex-[0-9a-f]{8}$/.test(p.id)).map(p => ({ scope, id: p.id }));
  }
  function note(text) {
    const r = realm(); if (!r || !addressOf(r) || !ctx.nav) return null;
    if (performance.now() - feltAt > 120000) feeling = { calm: 0.5 };
    const view = safe('view targets', () => readView(ctx.nav, text), null);
    return seen.note(collect({ realm: r, nav: ctx.nav, view, inspected: ctx.hud?.inspected || null, persona, host: live(), body, may: may(), exhibits: hangs(), feel: feeling, board: ctx.board?.writes?.(persona), ...(ours() ? { others: (r.people || []).filter(p => p !== persona) } : {}) }), text, acts.since());
  }
  /** A picture from where she stands, along what the sheet calls ahead, or at what he points at; without her own body in it. */
  async function picture(sid, text, why) {
    const E = ctx.engine, r = realm(); if (!on || !on.eye || !E || !E.glimpse || !r || performance.now() - pictureAt < PICTURE_S * 1000) return false;
    const w = collect({ realm: r, nav: ctx.nav, inspected: ctx.hud?.inspected || null, persona, host: live(), body, may: [] }), me = w.me, f = live()?.figure, y0 = me.body ? f.state.y : (him()?.y ?? 1.65) - 1.65;
    let eye = [me.x + Math.sin(me.yaw) * 0.12, y0 + 1.6, me.z + Math.cos(me.yaw) * 0.12];
    if (me.body) { const b = f.bones && f.bones.get && f.bones.get('head'); if (b) { const e = b.matrixWorld.elements; eye = [e[12] + Math.sin(me.yaw) * 0.12, e[13] + 0.06, e[14] + Math.cos(me.yaw) * 0.12]; } }
    else if (!me.beside) eye = [me.x + Math.sin(me.yaw) * 1.3, y0 + 1.6, me.z + Math.cos(me.yaw) * 1.3];
    const t = points(text) && w.him.looks && w.him.looks.at, look = t && Math.hypot(t[0] - eye[0], t[2] - eye[2]) > 0.5 ? t : [eye[0] + Math.sin(me.yaw) * 10, eye[1] - 0.8, eye[2] + Math.cos(me.yaw) * 10];
    const blob = await E.glimpse(eye, look, { hide: f ? [f.object, f.shadow] : [] }); if (!blob) return false;
    pictureAt = performance.now();
    const raw = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < raw.length; i += 8192) s += String.fromCharCode(...raw.subarray(i, i + 8192));
    await api.x.alive.eye(persona, { spec: EYE, session_id: sid, why, w: 512, h: 288, jpeg: btoa(s) }); return true;
  }
  async function send(sid, text, opts, { plain = false, whole = text } = {}) {
    const p = persona, used = () => ss.get(LINE_KEY(sid)) === '1';
    const mine = { ...opts };
    if (!plain && on?.eye && (wantsPicture || asksToSee(text))) {
      const why = wantsPicture ? 'her_word' : 'asked'; wantsPicture = false;
      await Promise.race([picture(sid, text, why).catch(e => dev('no picture: ' + (e && e.message))), new Promise(r => setTimeout(r, PICTURE_WAIT))]);
      if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
    }
    const here = plain || !usable() ? null : safe('her senses', () => note(text), null); let went = false;
    if (pending && !accepted && !plain && !over && from === location.hash) accepted = asks(text);
    pending = false;
    const destination = accepted?.destination;
    if (accepted) { const a = accepted; accepted = null; a.bring(); }                              // he said yes: she was told where they stood when he said it, and now they go
    // One ordinary Stone chat, including files, history and context budgeting. /x/alive/send is the separate breathing guide.
    if (on?.stone || !on) {
      const active = on;
      if (active) active.sheet = '';
      if (here) {
        const state = ctx.together?.state;
        const mode = state?.walk?.persona === p ? (state.walk.paused ? 'paused' : 'leading') : state?.following === p ? 'following' : '';
        mine.here = { ...here, mode, destination };
      }
      mine.onEvent = (name, data) => {
        went = true;
        if (name === 'here' && active && active === on) { active.sheet = data.text; ss.set(LINE_KEY(sid), '1'); }
        opts.onEvent(name, data);
      };
      try { return await api.chat.send(p, sid, whole, mine); }
      catch (e) { if (!went && here && active === on) acts.back(here.since); throw e; }
    }
    mine.onEvent = (name, data) => { went = true; ss.set(LINE_KEY(sid), '1'); opts.onEvent(name, data); };
    try { return await api.x.alive.send(p, { spec: TURN, session_id: sid, text: whole, ...(plain ? { plain: true } : here ? { here } : {}) }, mine); }
    catch (e) {
      if (!went && here) acts.back(here.since);
      // `no_line`, or a 404 without a word (the switch is off): nothing was sent.  Only a conversation that never spoke on the direct line may go on over
      // the older one; one that did is not gone, it waits for its line
      const off = e && e.status === 404 && !e.why;
      if (off && used()) throw Object.assign(new Error('the direct line is off'), { status: 409, why: 'line_off' });
      if (e && (e.why === 'no_line' || off) && !used()) { dev('no direct line: the older one is used'); if (on) on = { ...on, line: on.line.filter(x => x !== p) }; return api.chat.send(p, sid, whole, opts); }
      throw e;
    }
  }

  /* ---- one reply ---- */
  let pending = false; // The first message may have been typed before /x/meta arrived.
  function reply({ voice = false, said: his = '', each = null, dollars = false } = {}) {
    pending = on === null;
    const wished = asks(his);
    // A new, explicit destination overrides a pending invitation elsewhere.
    accepted = wished || (offered && his && consents(his, { place: offered.place, who }) ? offered : null);
    if (accepted) asked = null; if (auto || accepted || asked || (offered && declines(his))) unask();   // a new sentence of his
    over = false;
    // Two readers of the same words.  The ear: what is heard and done, with a drawn block handed on line by line.  The eye: what stands on the page, where that
    // block stays.  Beside such a block nothing of an untold persona's words is read as more than words (AS_IT_IS above); `here` changes both readers.
    let own = [], more = on ? { marks: true, knows } : null, first = true, shown = '', said = '', ended = false, g = null;
    const readers = () => [createFilter({ blocks: [...own, ...DRAWN], dollars, ...more }), more ? createFilter({ blocks: own, ...more }) : AS_IT_IS];
    let [ear, eye] = readers();
    const give = (r, seen_) => {
      shown += seen_.show; said += r.say; if (each) for (const p of r.parts) safe('a part of a reply', () => each(p));
      if (g && !ended) safe('a mark', () => { if (asked && r.acts.some(goes)) led = true; acts.take(r.acts); acts.odd(r.odd); const m = guess.hear(said); if (m) body.act({ do: 'feel', feel: m, hold: LASTS }); });
      return r.say;
    };
    return {
      event(name, data) {
        if (first) { first = false; if (name === 'here') { own = BLOCKS; more = { marks: true, sheet: (data && typeof data.text === 'string' && data.text) || '', knows }; [ear, eye] = readers(); g = true; safe('a reply', () => { stood = him() && { ...him(), hash: location.hash, focused: ctx.nav.focused }; guess.begin(); acts.begin({ hold: voice }); }); return true; } }
        if (g && name === 'wear') safe('her clothes', () => acts.heard(data));
        return name === 'here';
      },
      feed(piece) { return ended ? '' : give(ear.push(piece), eye.push(piece)); },
      text: t => (more ? clean(t, { blocks: own, ...more }).text : t),
      get shown() { return shown; }, get acting() { return !!g; },
      get guiding() { return !!accepted; },
      /** The reply is over. `whole`: a text that came at once, not in pieces. -> what is still to be spoken */
      end(whole = null) { if (ended) return ''; let s = whole ? give(ear.push(whole), eye.push(whole)) : ''; s += give(ear.end(), eye.end()); safe('his wish', () => fulfil(said)); ended = true; return s; },
      stop() { ended = true; stop(); },
    };
  }

  /* ---- what she knows: the last sheet, word for word ---- */
  const button = h('button', 'ch-tg', 'What she knows'); button.type = 'button'; button.hidden = true; button.setAttribute('aria-pressed', 'false');
  const panel = h('div', 'av-know'); panel.hidden = true;
  const words = h('pre', 'av-sheet'); words.tabIndex = 0; const about = h('p', 'av-about'); panel.append(about, words);
  async function look() {
    const p = persona; about.textContent = 'Asking…'; words.textContent = '';
    const d = on?.stone ? { ok: true, sheet: on.sheet } : await api.x.alive.here(p); if (p !== persona || panel.hidden) return;
    about.textContent = d && d.ok && d.sheet ? `This location note went to ${who} with your message.` : `Nothing yet: ${who} is told where you both are with your next message.`;
    words.textContent = (d && d.ok && d.sheet) || '';
  }
  button.addEventListener('click', () => { panel.hidden = !panel.hidden; button.classList.toggle('on', !panel.hidden); button.setAttribute('aria-pressed', String(!panel.hidden)); moved(); if (!panel.hidden) look(); });

  return {
    strip, button, panel, body, acts, note, knows, stop, answers, asked: () => card,
    /** She has just offered him a place, and his next words may be the answer to that. */
    expects: () => !!offered,
    /** He speaks over her: she may walk on, but nothing of this reply moves him by itself any more. */
    interrupted() { over = true; answers(); },
    meet(p, name, meta) {
      if (p !== persona) this.leave(); persona = p; who = name;
      const stone = meta?.caller === 'here' && meta.switches?.companions;
      const a = (stone || (meta?.caller === 'owner' && meta.switches?.alive)) && meta.alive;
      on = a && Array.isArray(a.line) ? { stone, line: a.line, names: a.names || {}, eye: !stone && !!a.eye } : meta ? false : null;
      if (on && !ours()) { known = on.names; ss.set(NAMES_KEY, JSON.stringify(known)); }
      const m = usable(); button.hidden = !m; button.textContent = `What ${who} knows`; button.title = `The note about this place that ${who} is given with your message`;
    },
    leave() { if (persona) safe('leaving', () => { acts.stop(); acts.since(); body.calm(); }); unask(); accepted = asked = spoke = null; pending = gone = led = false; last = ''; persona = null; on = null; stood = null; seen.forget(); wantsPicture = false; feeling = { calm: 0.5 }; panel.hidden = true; button.hidden = true; words.textContent = about.textContent = ''; button.classList.remove('on'); button.setAttribute('aria-pressed', 'false'); if (lit) { lit.attend('shown', null); lit = null; } },
    /** The older line has no note and no marks, but he is taken where he asks to go all the same. */
    depart() { if (accepted) { const a = accepted; accepted = null; a.bring(); } },
    direct: usable, used: sid => !!sid && ss.get(LINE_KEY(sid)) === '1', send, reply,
    text(t, sid) { return this.used(sid) ? clean(t, { blocks: BLOCKS, sheet: '', knows }).text : on ? clean(t, { blocks: [], knows }).text : t; },
    after() { if (!panel.hidden) look(); },
    frame({ heard = false, quiet = false } = {}) {
      if (!persona || on === false) return;
      if (auto && strayed()) unask();
      goBackEnds();
      safe('a frame', () => { if (acts.held && (heard || quiet)) acts.sound(); acts.tick(); body.step(); });
      if (lit && performance.now() > litT) { lit.attend('shown', null); lit = null; }
    },
  };
}
