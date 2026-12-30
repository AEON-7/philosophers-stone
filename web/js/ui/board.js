// THE LESSON: what is written on Einstein's blackboard, by whom, and when.  main.js makes it as ctx.board.
//   ctx.board.attach(surface) / detach(surface)     the room gives its board (world/places/einstein/board.js) and takes it back
//   ctx.board.card          what the stop "The Blackboard" puts on its card (ui/inspector.js calls it)
//   ctx.board.slate(lines)  a ```board block of a conversation, drawn small, with the button "On the board" (ui/chat.js calls it)
//   ctx.board.show(lines)   those lines as a page, open          ctx.board.writes(persona)   can it write here now?
// The conversation tells it what a reply carries (chat.on('block' …)); it lays pages (lib/board-page.js), holds the chalk
// (lib/board-pen.js) and tells the surface what to draw.  It listens to the window, which a place may not.
//
// WHERE IT LIVES.  A page belongs to the conversation it came from, and lives in this tab's memory: it is in no address, no title, no
// storage.  After a reload it is laid again from the conversation's own history.  What he wrote or drew himself is gone with the tab
// unless he pressed Keep, which sends the page to the server (server/study.py, behind the switch `study`).
import { THREE } from '../core/engine.js';
import { createLayout, layPages } from '../lib/board-page.js';
import { pagesOf, ownLine, parse, LIMITS, NOTE, GUEST_NOTE, AGAIN, pageNote, lessonIntent, lessonLines, formLesson } from '../lib/board-talk.js';
import { currentForm } from '../alive/sense.js';
import { createPen } from '../lib/board-pen.js';
import { PICTURES } from '../world/places/einstein/board-pictures.js';
import { demoSwitch } from '../core/local.js';

export const ROUTE = '#/house/einstein/room/board', WHO = 'einstein', PATIENCE = 12, POLL = 15;
const HUES = { w: 'rgb(236,232,220)', y: 'rgb(246,214,128)', b: 'rgb(150,190,235)', r: 'rgb(240,160,140)' };
const DEMO = ['title A moving clock runs slow', 'picture lightclock', "math t' = \\frac{t}{\\sqrt{1 - v^2/c^2}}", 'write v small: nothing to see', 'math v = 0.87 c \\Rightarrow t\' = 2 t (yellow)', 'write The light has a longer way to go, and it cannot hurry.'];
const capital = s => String(s || '').replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, c => c.toUpperCase());

/** One line saying whose a page is. */
export function whose(p) {
  const when = at => (at ? ', ' + new Date(at * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''), mine = p.own ? (p.from ? ', with your own lines' : '') : '';
  return p.demo ? 'a demonstration: nobody said this' : p.kept && p.by === 'agent' ? (p.who ? `sent by an agent that calls itself ${capital(p.who)}` : 'sent by an agent that gave no name') + when(p.at) : p.from ? `from your conversation with ${capital(p.from.persona)}${when(p.from.at)}${mine}` : 'your own';
}

/** The lines of a block that stand on none of these pages yet.  left: [the lines of a page that were said, in their order]; what is found is taken out of them,
 *  so that a line said twice is not taken for the same one.  A run is only one when it begins and ends where the block or the page does. */
export function unsaid(lines, left) {
  const good = lines.filter(x => x.trim() && parse(x).k !== 'bad'), l = good.map(x => String(x).slice(0, LIMITS.line)), out = l.map(() => true);
  for (const t of left) for (let i = 0; i < l.length; i++) { const j = out[i] ? t.indexOf(l[i]) : -1; if (j < 0 || (i && j)) continue; let k = 0; while (i + k < l.length && j + k < t.length && out[i + k] && l[i + k] === t[j + k]) k++; if (i + k === l.length || j + k === t.length) { out.fill(false, i, i + k); t.splice(j, k); i += k - 1; } }
  return out.every(Boolean) ? lines : good.filter((_, i) => out[i]);
}

export function createBoard(ctx) {
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'js/ui/board.css'; document.head.appendChild(l); }
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), demo = demoSwitch('board') === 'demo';
  const pen = createPen(), pages = []; let layout = createLayout({ pictures: PICTURES }), taken = 0, open = -1, S = null, told = false, talk = null, events = [], started = false, lastTick = -1, clock = 0, sendPage = null, near = false, away = false, talkOn = null, said = false, carried = null, refresh = null, thing = null, known = [];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const say = text => ctx.hud?.toast?.(text), paint = () => { if (refresh) refresh(); };
  // The room owns the surface until detach. Its entrance and the 3D table are both
  // farther than seven metres from the slate, but lessons work there too.
  const here = () => {
    if (!S) return false;
    const place = window.__empyrean?.realms?.current?.place;
    // The room stays cached when walking back down to the square.
    return place ? place.id === WHO && place.half === 'room' : performance.now() / 1000 - lastTick < 1.2;
  };
  const now = () => Math.floor(Date.now() / 1000), current = () => pages[open] || null;

  /* ------------------------------------------------------------------ pages */
  /** Pages the layout has begun since last time get their place on the rail; what they carry goes to the pen (or, `silent`, is there at once). */
  function gather(who, silent, own) {
    for (const p of layout.pages) if (!pages.includes(p)) { Object.assign(p, { hand: [], done: [], at_: now(), rev: 0, ...who }); pages.push(p); }
    const acts = layout.acts.slice(taken); taken = layout.acts.length; for (const a of acts) { a.on.dirty = true; a.own = !!own; if (silent) { if (a.k !== 'turn') a.on.done.push(a); } } if (!silent) pen.add(acts); return acts;
  }
  const settle = pieces => { for (const p of pieces) if (!p.act.on.done.includes(p.act)) p.act.on.done.push(p.act); };
  /** These pieces are done: on the page he looks at they are drawn, on any other they lie there, marked as new. */
  function draw(l) {
    const p = current(); let here_ = false, there = false; settle(l); S?.nib(null);
    for (const x of l) if (x.act.on === p) { here_ = true; if (S && !S.busy) S.stroke(x.act, x.i, x.to); } else { x.act.on.fresh = there = true; }
    if (here_ && S && S.busy) S.show({ acts: p.done, hand: p.hand }, 'now');                  // the slate was still turning, and what it paints was settled before this
    if (there) rail();
  }
  /** All that waits is there at once, and he stays on his page. */
  const catchUp = () => { const l = pen.finish(); draw(l); return l; };
  function finish() { const l = catchUp(); if (!l.length) return; const last = l[l.length - 1].act.on; if (last !== current()) turnTo(last); }
  function turnTo(p, how) { const i = pages.indexOf(p); if (i < 0) return; open = i; p.fresh = false; if (S) S.show({ acts: p.done, hand: p.hand }, how || (calm() ? 'now' : 'turn')); rail(); paint(); }
  function noon() { open = -1; if (S) S.show({ noon: true }, calm() ? 'now' : 'turn'); rail(); paint(); }
  function view() { const from = Math.max(0, Math.min(open < 0 ? pages.length - 12 : open - 6, pages.length - 12)); return { from, list: pages.slice(from, from + 12) }; }
  function rail() { if (!S) return; const v = view(); S.pages(v.list.map(p => ({ title: p.name || p.title || firstWords(p), fresh: p.fresh })), open - v.from); }
  const firstWords = p => { const l = p.lines.find(x => /^\s*write/i.test(x)); return l ? l.replace(/^\s*write:?\s+/i, '').replace(/\s*\(\w+\)$/, '') : p.lines.length ? 'a sketch' : 'a page'; };
  /** Look at another page.  What was being written is finished without a sound. */
  async function go(i) {
    if (i === open || i >= pages.length) return; catchUp(); away = !pages[i] || pages[i] !== talkOn; if (i < 0) return noon(); let p = pages[i];
    if (p.kept && !p.loaded) { try { const d = await ctx.api.x.study(p.kept); p = adopt(p, d); } catch (e) { if (e && (e.status === 401 || e.status === 404)) forget(p); else say('That page could not be fetched just now.'); return; } }
    if (pages.includes(p)) turnTo(p);
  }
  function adopt(p, d) { const q = layout.lay(d.lines); taken = layout.acts.length; Object.assign(q, p, { acts: q.acts, lines: q.lines, title: q.title, missed: q.missed, strokes: q.strokes, at_: d.at, hand: d.hand || [], done: q.acts.slice(), loaded: true, rev: d.rev, dirty: false }); const i = pages.indexOf(p); if (i >= 0) pages[i] = q; return q; }
  function forget(p) { const i = pages.indexOf(p); if (i < 0) return; const was = i === open; pages.splice(i, 1); layout.drop(p); if (open > i) open--; if (was) { open = -1; noon(); } else rail(); paint(); }
  /** A conversation is over, or another begins: its pages go, what he added himself stays. */
  function putAway() { lesson = null; events = []; talkOn = null; settle(pen.finish()); S?.nib(null); const keep = current(); for (const p of pages.slice()) if (p.from && !p.kept && !p.own) { known.push({ who: p.from.persona, told: p.told || [], at: p.from.at, sent: p === sendPage, seen: p === keep }); known.splice(0, known.length - 60); pages.splice(pages.indexOf(p), 1); layout.drop(p); } open = pages.indexOf(keep); if (keep && open < 0) noon(); else rail(); started = false; paint(); }
  /** The page he writes on: the open one, or a new one when the afternoon's drawings hang there. */
  function mine() {
    layout.flush(); gather({}, false); catchUp();                                             // what was being written stands there whole before his hand comes
    if (open < 0) { leaf(); gather({ from: null, by: 'human' }); turnTo(layout.on); } else layout.open(current()); const p = current(); p.own = true; p.dirty = true; return p;
  }

  /* ------------------------------------------------------------------ what a reply carries */
  const fromTalk = p => ({ from: { persona: p, at: now() }, by: 'talk' });
  let lesson = null;
  const approaching = () => !!lesson && !lesson.received && !lesson.off && !away && !layer && performance.now() < lesson.until;
  /** Only the current live answer can supply fallback chalk. Starting the walk
   * doesn't wipe anything: wait for real material before turning the page. */
  function prepare(persona, question) {
    lesson = null;
    if (!persona || !here() || layer) return null;
    const intent = lessonIntent(question);
    const exhibit = persona === WHO && intent !== 'off' && formLesson(question,
      currentForm(window.__empyrean?.realms?.current?.place), ctx.nav?.focused?.id || ctx.hud?.inspected?.id);
    if (!intent && !exhibit) return null;
    if (persona !== WHO && intent !== 'off' && !/\b(?:chalk|(?:black|chalk)?board)\b/i.test(question)) return null;
    away = false;
    const turn = lesson = { persona, off: intent === 'off', received: false, until: performance.now() + 45000 };
    return (answer, hasBlock = false) => {
      if (lesson !== turn) return;
      lesson = null;
      if (turn.off || turn.received || hasBlock || !answer || !here() || away || layer) return;
      const lines = exhibit || lessonLines(answer);
      if (lines.length) {
        lesson = turn;
        try { ctx.chat.lay(persona, lines); } finally { lesson = null; }
      }
    };
  }
  function heard(ev) {
    if ((ev.block || ev.open || ev.close) !== 'board') return;
    const turn = ev.persona === lesson?.persona && lesson;
    if (turn?.off) return;
    const fresh = !!(turn && !turn.received && ev.open);
    if (fresh) turn.received = true;
    events.push({ ...ev, fresh, after: turn ? 0 : ev.after, t: performance.now() });
    if (!here()) drain(true);
  }
  function drain(all) {
    while (events.length) {
      const e = events[0]; if (!all && e.open && !started_(e)) return; events.shift();
      if (started && talkOn && layout.on !== talkOn && layout.pages.includes(talkOn)) layout.open(talkOn, true);      // he wrote on another page meanwhile: the answer goes on where it was
      if (e.open) {
        const p = layout.pages.includes(current()) ? current() : null;
        if (e.fresh) { layout.reply(); layout.page(true, true); started = true; }
        else if (!started) { layout.reply(); if (!p || !p.from || p.kept || p.from.persona !== e.persona) { if (pages.length || p) leaf(); } else layout.open(p); started = true; }
        else layout.block();
      }
      else if ('line' in e) layout.line(e.line, { by: e.persona }); else layout.flush();
      talkOn = layout.on; gather(fromTalk(e.persona), all);
    }
    if (all) { const p = layout.on; if (p && pages.includes(p)) { if (S) turnTo(p, 'now'); else { open = pages.indexOf(p); paint(); } } }
  }
  /** The sentence before a block is heard first; but nobody waits longer than twelve seconds for it. */
  const started_ = e => (ctx.chat ? ctx.chat.spoken : Infinity) >= e.after || performance.now() - e.t > PATIENCE * 1000;
  function fromHistory({ persona, items }) {
    putAway(); talk = persona; told = items.some(m => m.by === 'you' && m.text.includes(NOTE.slice(0, 40)));
    // a page he wrote on, or kept, still stands: what was said on it is not laid a second time.  A page that is made again is the same page to him: it keeps its hour, and goes along if he had chosen it
    const stay = current(), stands = pages.filter(p => p.from && p.from.persona === persona && p.told?.length), left = stands.map(p => p.told.slice()), turn = new Map(), old = known; known = []; let again = null, seen = null;
    items.forEach((m, k) => {
      if (m.by === 'you') return; const full = left.map(t => t.length), blocks = pagesOf(m.text, { dollars: persona === WHO }).map(b => unsaid(b.lines, left)).filter(l => l.some(x => x.trim())); left.forEach((t, i) => { if (t.length < full[i] && !turn.has(stands[i])) turn.set(stands[i], k); }); if (!blocks.length) return;
      layout.reply(); const p = layout.on, from = pages.length; if (p && (!p.from || pages.includes(p) && !turn.has(p) || stands.includes(p))) layout.page(false, true); for (const lines of blocks) { layout.block(); for (const l of lines) layout.line(l, { by: persona }); layout.flush(); } gather({ from: { persona, at: 0 }, by: 'talk' }, true);
      for (const p of pages.slice(from)) turn.set(p, k);
    });
    for (const p of turn.keys()) if (!stands.includes(p)) { const mine_ = old.filter(o => o.who === persona && o.told.length), o = mine_.findLast(o => o.told.join('\n') === (p.told || []).join('\n')) || mine_.findLast(o => o.told[0] === p.told?.[0]); if (o) { p.from.at = o.at; if (o.sent && !pages.includes(sendPage)) again = p; if (o.seen) seen = p; } }
    { const l = pages.filter(p => turn.has(p)).sort((a, b) => turn.get(a) - turn.get(b)); pages.forEach((p, i) => { if (turn.has(p)) pages[i] = l.shift(); }); } if (again) sendPage = again;                  // in the order in which they were said
    const last = (pages.includes(stay) && stay) || seen || again || pages.filter(p => p.from && !p.kept).pop(); open = pages.indexOf(stay); if (last && last !== stay) { if (here()) turnTo(last); else open = pages.indexOf(last); } rail(); paint();
  }
  let joined = null;
  function join() {
    const c = ctx.chat; if (!c || c === joined || !c.on) return; joined = c;
    c.on('block', heard); c.on('history', fromHistory); c.on('new', () => { putAway(); told = false; known = []; }); c.on('lost', () => { told = false; }); c.on('turn', () => { started = false; away = said = false; });
    // only an answer shows that the note arrived: a message that failed leaves everything as it was, and the next try carries it again
    c.on('heard', e => { if (e.noted && carried) { if (carried.full) told = true; if (sendPage === carried.page) sendPage = null; paint(); } carried = null; });
    c.on('opened', e => { if (e.persona !== talk) { lesson = null; putAway(); talk = e.persona; told = false; } }); c.on('stop', () => { lesson = null; events = []; layout.block(); gather({}, false); draw(pen.halt()); });
    c.listens = p => !!p && here();
    // The "Show Einstein" control must never include that page for guests.
    c.noteFor = p => {
      carried = null;
      if (!c.listens(p)) return '';
      const page = p === WHO && sendPage && pages.includes(sendPage) ? sendPage : null;
      carried = { full: !told, page };
      if (p !== WHO) return GUEST_NOTE;
      return [told ? AGAIN : NOTE, page ? pageNote(page) : ''].filter(Boolean).join('\n\n');
    };
  }

  /* ------------------------------------------------------------------ kept pages (server/study.py) */
  let allowed = false, polled = -1e9, asking = false, rev = '';
  window.addEventListener('empyrean:meta', () => { polled = -1e9; rights(); });
  async function rights() { const m = await ctx.api.x.meta(); allowed = !!(m && m.switches && m.switches.study); if (!allowed) for (const p of pages.filter(q => q.kept)) forget(p); paint(); }
  async function poll() {
    if (asking || !allowed || document.hidden) return; asking = true;
    try { const d = await ctx.api.x.study(); if (d.rev !== rev) { rev = d.rev; const ids = new Set(d.pages.map(h => h.id)); for (const p of pages.filter(q => q.kept && !ids.has(q.kept))) forget(p); for (const h of d.pages.slice().reverse()) { const p = pages.find(q => q.kept === h.id); if (p) { if (p.name !== h.name) p.name = h.name; } else pages.unshift({ kept: h.id, name: h.name, title: h.name, by: h.by, who: h.who, at: h.at, rev: h.rev, from: h.from, lines: [], hand: [], done: [], acts: [], missed: 0, fresh: h.by === 'agent' }), open += open >= 0 ? 1 : 0; } rail(); paint(); } }
    catch (e) { if (e && (e.status === 401 || e.status === 404)) { allowed = false; for (const p of pages.filter(q => q.kept)) forget(p); } } finally { asking = false; }
  }
  async function keep() {
    const p = current(); if (!p) return; const body = { do: 'page.put', lines: p.lines, hand: p.hand, from: p.from ? { persona: p.from.persona, at: p.from.at || now() } : null }; if (p.kept && p.by !== 'agent') Object.assign(body, { id: p.kept, rev: p.rev }); else body.name = p.title || firstWords(p);
    try { const d = await ctx.api.x.studyDo(body); p.kept = d.page.id; p.rev = d.page.rev; p.name = d.page.name; p.by = p.from ? 'talk' : 'human'; p.loaded = true; p.dirty = false; rev = ''; say(d.left_out ? `Kept. ${d.left_out} lines could not be drawn and were left out.` : 'Kept. It lies on the rail when you come back.'); } catch (e) { say(e && [400, 409, 413].includes(e.status) && e.message ? e.message : 'It could not be kept just now.'); }
    rail(); paint();
  }
  async function burn() { const p = current(); if (!p || !p.kept) return; try { await ctx.api.x.studyDo({ do: 'page.remove', id: p.kept, rev: p.rev }); } catch (e) { if (!e || e.status !== 404) { say(e?.status === 409 ? 'This page changed in another window. Reopen it before removing it.' : 'It could not be removed just now.'); return; } } forget(p); say('Removed from the study.'); }

  /* ------------------------------------------------------------------ the pace of it: called by the room, once a frame, while he is in it */
  let waitingPage = null, waited = 0;
  function frame(t, dt) {
    clock = performance.now() / 1000; const gap = lastTick > 0 ? clock - lastTick : 0; lastTick = clock; join(); if (gap > 5) finish();                // he was in the square: it was written meanwhile
    drain(false); S.sound.speed = 0; const act = pen.act;
    const writer = act || approaching() ? S.writer?.(act ? act.on.from?.persona : lesson.persona) : null;
    // A loading speaker is not a voice-only guest. Give the room time to
    // bind its writer before the pen consumes even the first stroke.
    if (act && writer === 'loading') {
      if (waitingPage !== act.on) { waitingPage = act.on; waited = 0; }
      waited += dt;
      if (waited < PATIENCE) return;
    } else waitingPage = null;
    if (!act && approaching() && !calm()) S.hold?.();
    if (act && !S.busy) {
      if (act.on !== current() && !act.own && (away || layer)) { catchUp(); if (!said) { said = true; say('The lesson goes on beside this page. You find it on the rail.'); } return; }      // he looks at a page of his own, or has the chalk in his hand: nothing is turned under it
      if (act.on !== current()) { const wipe = layout.acts.find(a => a.k === 'turn' && a.on === act.on)?.wipe && open >= 0; turnTo(act.on, calm() ? 'now' : wipe ? 'wipe' : open < 0 ? 'wipe' : 'turn'); return; }
      // A blocked or failed approach should still leave a readable page,
      // but never pass the physical chalk to an invisible second writer.
      const quiet = calm() || (writer && writer !== 'writing');
      const k = pen.taps, l = pen.step(quiet ? dt * 40 : Math.min(dt, 0.1));
      for (const p of l) { S.stroke(p.act, p.i, p.to); if (!p.act.on.done.includes(p.act)) p.act.on.done.push(p.act); }
      if (!quiet) { S.sound.speed = pen.speed; S.sound.taps += pen.taps - k; }
      S.nib(quiet ? null : pen.at, !quiet && pen.down, (act.strokes[0] && act.strokes[0].col) || act.col);
      if (pen.idle) { S.nib(null); rail(); paint(); }
    }
    S.lesson(open >= 0 || !!act); if (allowed && (t - polled > POLL || t < polled)) { polled = t; poll(); } fit(t);
  }

  /* ------------------------------------------------------------------ where the eye stands: the whole board in the part of the frame that is free */
  let fitted = '', looked = 0, half = false, side = 0;                                        // half: only one half of the page fits (or is wanted); side: which
  function pose() {
    const W = innerWidth, H = innerHeight, chat = ctx.chat && ctx.chat.isOpen ? document.querySelector('.ch:not(.mini)') : null, c = chat && chat.getBoundingClientRect(), r = (document.querySelector('.card.on') && ctx.hud?.freeRect && ctx.hud.freeRect(thing)) || { x0: 0, y0: 0, x1: W, y1: H };        // the card steps aside while they speak
    let { x0, y0, x1, y1 } = r; if (r.card) { x0 = 0; y0 = 56; y1 = H; if (r.card.x1 > W * 0.5) y1 = r.card.y0; } if (c && c.left > W * 0.4) x1 = Math.min(x1, c.left); else if (c) y1 = Math.min(y1, c.top);
    const fov = 62, f = H / 2 / Math.tan(fov * Math.PI / 360), was = half; half = near || f * 6.45 / Math.max(200, x1 - x0) > 6.8; if (pen.act) side = pen.at[0] < 150 ? 0 : 1; if (was !== half) setTimeout(paint, 0); const wide = half ? 3.1 : 6.45, high = half ? 2.0 : 2.75; let d = Math.max(near ? 2.0 : 0, f * wide / Math.max(200, x1 - x0), f * high / Math.max(140, y1 - y0));
    // the docked card stands at the lower left: the board goes above it when there is room, else right of it
    if (r.card && r.card.x1 <= W * 0.5) { const above = Math.max(f * wide / Math.max(200, x1), f * high / Math.max(100, r.card.y0 - y0)), beside = Math.max(f * wide / Math.max(200, x1 - r.card.x1), f * high / Math.max(140, H - y0)); if (above <= beside * 1.08) { y1 = r.card.y0; d = above; } else { x0 = r.card.x1; d = beside; } }
    d = Math.max(near ? 2.0 : 3.2, Math.min(5.9, d)); const cx = (x0 + x1) / 2 - W / 2, cy = (y0 + y1) / 2 - H / 2, b = S.board, z = half ? b.left + (side ? 4.45 : 1.5) : b.z, y = half ? 1.98 : 2.06;
    const aside = Math.max(-1.9, Math.min(1.9, cx / f * d)), rest = cx / f * d - aside; return { pos: [b.x - d, 1.65, z - aside], look: [b.x, y + cy / f * d, z - aside - rest], fov };
  }
  function fit(t) {
    const fo = ctx.nav?.state?.focused; if (!thing || fo !== thing || ctx.shot) { fitted = ''; return; } if (t - looked < 0.3 && t >= looked) return; looked = t; const p = pose(), key = [...p.pos, ...p.look].map(v => v.toFixed(1)).join();
    if (key !== fitted && ctx.nav.refocus(p, 0.7)) { fitted = key; thing.focus = { ...p }; }
  }
  ctx.nav?.on('focus', th => { const is = !!th && th.id === 'board' && th.kind === 'board'; if (is) { thing = th; fitted = ''; } else { near = false; stopDraw(); if (!th) refresh = null; } });

  /* ------------------------------------------------------------------ his own chalk */
  let layer = null, tray = null, ink = 'w', stroke = null; const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const under = ev => { ndc.set(ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2); ray.setFromCamera(ndc, ctx.engine.camera); return S ? S.under(ray) : null; };
  function startDraw() {
    if (layer || !S) return; mine(); layer = el('div', 'bd-layer'); layer.setAttribute('aria-hidden', 'true'); tray = el('div', 'bd-tray'); tray.setAttribute('role', 'toolbar'); tray.setAttribute('aria-label', 'Chalk');
    for (const [k, name] of [['w', 'White chalk'], ['y', 'Yellow chalk'], ['b', 'Blue chalk'], ['r', 'Red chalk'], ['x', 'The cloth']]) { const b = el('button', 'bd-chalk' + (k === 'x' ? ' cloth' : '')); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.style.setProperty('--c', HUES[k] || ''); b.dataset.ink = k; b.onclick = () => pick(k); tray.append(b); }
    const undo = el('button', 'btn', 'Undo'), done = el('button', 'btn', 'Done'); undo.type = done.type = 'button'; undo.onclick = takeBack; done.onclick = stopDraw; tray.append(undo, done); const root = document.getElementById('hud'); root.append(layer, tray); pick(ink);
    layer.addEventListener('pointerdown', ev => { const u = under(ev); if (!u || !u.page || stroke) return; layer.setPointerCapture(ev.pointerId); stroke = { id: ev.pointerId, s: null }; begin(u.page); });
    layer.addEventListener('pointermove', ev => { if (!stroke || ev.pointerId !== stroke.id) return; for (const e of ev.getCoalescedEvents ? ev.getCoalescedEvents().concat(ev) : [ev]) { const u = under(e); if (!u || !u.page) { stroke.s = null; continue; } if (!stroke.s) begin(u.page); else on(u.page); } });
    const up = ev => { if (stroke && ev.pointerId === stroke.id) { if (stroke.s && stroke.s.pts.length === 2) stroke.s.pts.push(stroke.s.pts[0] + 0.3, stroke.s.pts[1] + 0.3); stroke = null; S?.nib(null); paint(); } }; layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', up); paint();
  }
  const round = v => Math.round(v * 10) / 10;
  function begin([x, y]) { const p = current(); if (p.hand.length >= 400) { say('This page is full of chalk. Take a new one.'); stroke = null; return; } stroke.s = { col: ink, pts: [round(x), round(y)] }; p.hand.push(stroke.s); p.dirty = true; if (S.sound) S.sound.taps++; }
  function on([x, y]) { const s = stroke.s, n = s.pts.length, a = [s.pts[n - 2], s.pts[n - 1]]; if (Math.hypot(x - a[0], y - a[1]) < 0.5) return; s.pts.push(round(x), round(y)); S.free(s.col, a, [round(x), round(y)], n); if (s.col !== 'x') S.nib([x, y], true, s.col); if (s.pts.length >= 400) { stroke.s = null; begin([x, y]); } }
  function pick(k) { ink = k; for (const b of tray.querySelectorAll('.bd-chalk')) b.setAttribute('aria-pressed', String(b.dataset.ink === k)); }
  function takeBack() { const p = current(); if (!p || !p.hand.length) return; p.hand.pop(); S.show({ acts: p.done, hand: p.hand }, 'now'); }
  function stopDraw() { if (!layer) return; layer.remove(); tray.remove(); layer = tray = stroke = null; S?.nib(null); paint(); }

  /* ------------------------------------------------------------------ the card */
  let writing = false;
  const speak = () => { join(); if (ctx.chat && ctx.chat.open) ctx.chat.open(WHO); else say('The conversation is not open yet; the voices are still being tuned.'); };
  function write(text) { const line = ownLine(text); if (!String(text).trim()) return; mine(); layout.line(line, { col: 'b', by: 'you' }); layout.flush(); gather({ from: null, by: 'human', own: true }, false, true); paint(); }
  function wipe() { if (open < 0 && !pages.length) return; blank(calm() ? 'now' : 'wipe'); }
  function fresh() { blank(); }
  const leaf = () => layout.page(false, !!(layout.on && layout.on.hand && layout.on.hand.length));
  /** An empty page of his own.  An answer that is still being given goes on where it was. */
  function blank(how) { layout.flush(); gather({}, false); catchUp(); leaf(); gather({ from: null, by: 'human', own: true }, false, true); away = true; turnTo(layout.on, how); }
  function card({ h, btn, speakBtn, parts, acts, ghost, canChat }) {
    if (!canChat) return; parts.length = 0;
    const lede = h('p', { class: 'lede', text: 'Ask, and the answer is written here in chalk. The drawings that hang here now are only drawings.' }), row = h('div', { class: 'bd-pages' }), by = h('p', { class: 'bd-by' }), warn = h('p', { class: 'bd-warn' }), hint = h('p', { class: 'bd-hint' }), key = (t, label, fn) => h('button', { class: 'bd-key', type: 'button', 'aria-label': label, title: label, onclick: fn }, t);
    const back = key('‹', 'The page before', () => go(open - 1)), forth = key('›', 'The next page', () => go(open + 1)), name = h('span', { class: 'bd-name' }), nr = h('span', { class: 'bd-nr' }); row.append(back, name, nr, forth);
    const input = h('input', { type: 'text', maxlength: '150', 'aria-label': 'Write on the board', placeholder: 'E = m c^2, or words', autocomplete: 'off' }), doneB = h('button', { class: 'bd-key', type: 'button', title: 'Close the line', onclick: () => { writing = false; paint(); } }, 'Done'), form = h('div', { class: 'bd-write' }, input, doneB);
    input.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); write(input.value); input.value = ''; } else if (ev.key === 'Escape') { ev.preventDefault(); writing = false; paint(); } });
    const speakB = speakBtn('Speak with Einstein', WHO, undefined, 'primary'), writeB = btn('Write', () => { writing = true; paint(); input.focus(); }), drawB = btn('Draw', () => (layer ? stopDraw() : startDraw())), wipeB = btn('Wipe', wipe), newB = btn('New page', fresh), nearB = btn('Nearer', () => { near = !near; fitted = ''; paint(); }), otherB = btn('The other half', () => { side = 1 - side; fitted = ''; }), keepB = btn('Keep this page', keep), sendB = btn('Show Einstein this page', () => { sendPage = sendPage === current() ? null : current(); paint(); });
    let sure = 0; const burnB = btn('Remove', () => { if (Date.now() - sure < 4000) { sure = 0; burn(); } else { sure = Date.now(); burnB.lastChild.textContent = 'Remove for good?'; setTimeout(paint, 4100); } });
    parts.push(lede, row, by, warn, form, hint); acts.push(speakB, writeB, drawB, wipeB, newB, nearB, otherB, keepB, sendB, burnB);
    const fill = () => {
      const p = current(); lede.hidden = !!pages.length && !!p; row.hidden = !pages.length; back.disabled = open < 0; forth.disabled = open >= pages.length - 1; name.textContent = p ? p.name || p.title || firstWords(p) : 'This afternoon'; nr.textContent = p ? `${open + 1} of ${pages.length}` : `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`;
      by.hidden = !p; if (p) by.textContent = whose(p) + (p.demo ? '' : p.kept && !p.dirty ? '. Kept in the study.' : allowed ? '. Not kept yet.' : '. It lives in this window only.'); warn.hidden = !p || !p.missed; if (p && p.missed) warn.textContent = (p.missed === 1 ? 'One line' : capital(['', '', 'two', 'three', 'four', 'five'][p.missed] || String(p.missed)) + ' lines') + ' of this page could not be drawn' + (p.from ? (p.missed === 1 ? '; it is' : '; they are') + ' in the conversation.' : '.');
      form.hidden = !writing; hint.hidden = !writing && sendPage !== p; hint.textContent = sendPage && sendPage === p ? 'These lines go along with what you say next.' + (p.hand.length ? ' Einstein is sent words, not your drawing.' : '') : 'A line with = or ^ is set as a formula. Also: title Falling bodies; plot x^2 from -2 to 2; arrow 10 20 to 60 80 light.';
      otherB.hidden = !half; nearB.hidden = half && !near; nearB.lastChild.textContent = near ? 'Step back a little' : 'Nearer'; drawB.lastChild.textContent = layer ? 'Put the chalk down' : 'Draw'; wipeB.hidden = !p; keepB.hidden = !allowed || !p || p.demo || !(p.lines.length || p.hand.length) || (p.kept && !p.dirty && p.by !== 'agent'); burnB.hidden = !(p && p.kept); burnB.lastChild.textContent = 'Remove'; sendB.hidden = !p || !p.lines.length; sendB.classList.toggle('on', sendPage === p && !!p); sendB.lastChild.textContent = sendPage === p && p ? 'Do not show it' : 'Show Einstein this page';
    };
    fill(); if (!ghost) refresh = () => { fill(); };
  }

  /* ------------------------------------------------------------------ keys and clicks, while he stands before it */
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
  window.addEventListener('keydown', ev => {
    if (!here() || ev.metaKey || ev.ctrlKey || ev.altKey) return; const k = ev.key.toLowerCase();
    if (layer && k === 'escape') { ev.preventDefault(); ev.stopImmediatePropagation(); stopDraw(); return; }      // the chalk goes down first, wherever the cursor blinks: the conversation stays open
    if (typing() || ev.repeat || !refresh || ctx.nav?.state?.focused !== thing || !thing) return;
    const a = document.activeElement; if (k === 'enter' && a && a.tagName === 'BUTTON') return;
    if (k === 't') speak(); else if (k === 'enter' && document.querySelector('.card.on')) { writing = true; paint(); document.querySelector('.bd-write input')?.focus(); } else if (k === 'p') (layer ? stopDraw() : startDraw()); else return; ev.preventDefault(); ev.stopImmediatePropagation();
  }, true);
  { const dom = ctx.engine.renderer.domElement; let at = null; dom.addEventListener('pointerdown', ev => { at = [ev.clientX, ev.clientY]; }); dom.addEventListener('click', ev => { if (!here() || !at || Math.hypot(ev.clientX - at[0], ev.clientY - at[1]) > 6) return; const u = under(ev); if (u && u.slate != null) { const v = view(); if (v.list[u.slate]) go(v.from + u.slate); } else if (u && !pen.idle) finish(); }); }

  /* ------------------------------------------------------------------ the small slate in a conversation */
  const NS = 'http://www.w3.org/2000/svg';
  function svg(strokes, x0, w) {
    const e = document.createElementNS(NS, 'svg'); let hi = 1e9, lo = -1e9; for (const [s] of strokes) for (const [, y] of Array.isArray(s) ? s : s.fill ? [[0, s.fill[1] - s.r], [0, s.fill[1] + s.r]] : [[0, s.at[1] - s.size], [0, s.at[1]]]) { hi = Math.min(hi, y); lo = Math.max(lo, y); } e.setAttribute('viewBox', `${x0} ${(hi - 3).toFixed(1)} ${w.toFixed(1)} ${(lo - hi + 6).toFixed(1)}`); e.setAttribute('aria-hidden', 'true');
    const by = new Map(); for (const [s, a] of strokes) { const c = HUES[s.col || a.col] || HUES.w; if (Array.isArray(s)) { const k = c + '|' + ((s.wd || a.wd || 0.3) * 1.9).toFixed(2) + '|' + (s.dash ? 1 : 0); by.set(k, (by.get(k) || '') + 'M' + s.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L')); } else if (s.fill) { const o = document.createElementNS(NS, 'circle'); o.setAttribute('cx', s.fill[0]); o.setAttribute('cy', s.fill[1]); o.setAttribute('r', s.r); o.setAttribute('fill', c); o.setAttribute('opacity', s.k ?? 0.7); e.append(o); } else { const o = document.createElementNS(NS, 'text'); o.setAttribute('x', s.at[0]); o.setAttribute('y', s.at[1]); o.setAttribute('font-size', s.size * 1.45); o.setAttribute('fill', c); o.textContent = s.sign; e.append(o); } }
    for (const [k, d] of by) { const [c, wd, dash] = k.split('|'), o = document.createElementNS(NS, 'path'); o.setAttribute('d', d); o.setAttribute('stroke', c); o.setAttribute('stroke-width', wd); if (dash === '1') o.setAttribute('stroke-dasharray', '1.4 1.6'); e.append(o); } return e;
  }
  function slate(lines) {
    const box = el('div', 'ch-slate'); let laid = []; try { laid = layPages(lines, { pictures: PICTURES }); } catch (e) { console.error(e); }
    for (const p of laid) { const all = p.acts.flatMap(a => a.strokes.map(s => [s, a])), xOf = ([s]) => (Array.isArray(s) ? s[0][0] : (s.fill || s.at)[0]), wide = p.acts.some(a => a.k === 'title' && a.strokes.some(s => Array.isArray(s) && s.some(q => q[0] > 156))); const left = all.filter(x => wide || xOf(x) < 151), right = wide ? [] : all.filter(x => xOf(x) >= 151); if (left.length) box.append(svg(left, 5, wide ? 290 : 146)); if (right.length) box.append(svg(right, 150, 146)); }
    const words = el('span', 'sr', 'On the blackboard: ' + lines.filter(l => l.trim()).join('; ')); box.append(words); if (!laid.some(p => p.acts.length)) { const pre = el('pre'); pre.textContent = lines.join('\n'); box.append(pre); return box; }
    const b = el('button', '', 'On the board'); b.type = 'button'; b.onclick = () => { show(lines); if (!here()) ctx.go?.(ROUTE); }; box.append(b); return box;
  }
  /** Those lines as an open page: the one they made already, or a new one. */
  function show(lines) { const l = lines.map(x => x.trim()).filter(Boolean), has = p => { const i = p.lines.map(x => x.trim()).indexOf(l[0]); return i >= 0; }; let p = pages.filter(q => q.from && !q.kept).reverse().find(has); if (!p) { catchUp(); layout.reply(); leaf(); for (const x of l) layout.line(x, { by: talk || '' }); layout.flush(); const n = pages.length; gather({ from: { persona: talk || WHO, at: 0 }, by: 'talk' }, true); p = pages[n]; } else if (pen.act && pen.act.on === p) { finish(); } if (p) { if (S) turnTo(p); else open = pages.indexOf(p); } }

  let ribbon = null;
  function play() { if (!demo || pages.length) return; ribbon ||= el('div', 'bd-ribbon', 'A demonstration: nobody said this'); document.body.append(ribbon); layout.reply(); for (const l of DEMO) layout.line(l); layout.flush(); const quick = ctx.shot && !new URLSearchParams(location.search).has('boardlive'); gather({ from: null, by: 'talk', demo: true }, quick); if (quick) turnTo(pages[0], 'now'); }
  const api = {
    card: { card }, slate, show, speak, prepare,
    /** Also advertised in the room note for group conversations. */
    writes: p => !!p && here(),
    attach(s) { S = s; s.tick = frame; fitted = ''; polled = -1e9; rights(); if (open >= 0) turnTo(current(), 'now'); rail(); play(); },
    detach(s) { if (S !== s) return; lesson = waitingPage = null; settle(pen.finish()); stopDraw(); s.tick = null; S = null; refresh = null; ribbon?.remove(); },
    /** For the tests and the curious. */
    get state() { return { pages, open, pen, events, approaching: approaching(), told, allowed, layout, here: here(), atBoard: here(), surface: S, near, drawing: !!layer }; }, finish, go, write, wipe, keep,
  };
  return api;
}
