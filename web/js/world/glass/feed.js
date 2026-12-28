// THE FEED: asks for what the glass shows, and only while somebody stands before it.  No timer runs: whoever draws calls tick() each frame, so a hall that is
// left, a tab that is hidden and a page that is closed ask for nothing.  A guest's page never asks (the switches are named to the owner alone, in /x/meta).
// Nothing is kept anywhere but in this object.
import { api } from '../../core/api.js';
import { answer } from '../../core/switched.js';

const EVERY = { live: 20000, consoles: 5000, consolesFar: 20000, board: 9000, hall: 60000, run: 1600 }, SOON = 2500, MISSES = 4;
export async function createFeed({ ask = api.x, clock = () => Date.now(), wait = 4500, tries = 3, pause = 700 } = {}) {
  const how = { wait, tries, pause }, meta = typeof ask.hall === 'function' ? await answer(() => ask.meta(), how) : null, on = { watch: !!meta?.switches?.watch, warroom: !!meta?.switches?.warroom };
  const D = { W: null, S: {}, L: {}, board: null, consoles: null, plans: null, made_up: false, now: clock() / 1000, run: null, first: { live: true, board: true, desks: true } }, due = {}, busy = new Set(), heard = new Set(), missed = {}; let shift = 0, hall = null;
  const feed = { D, on, any: false, onChange: fn => { heard.add(fn); return () => heard.delete(fn); }, tell(what) { for (const f of heard) f(what); } };
  const hallIn = h => { D.W = h.words; D.plans = h.plans; D.made_up = D.made_up || !!h.made_up; };
  if (on.watch || on.warroom) { hall = await answer(() => ask.hall(), how); if (hall?.words) { hallIn(hall); feed.any = true; } }
  if (feed.any && on.watch) { const c = await answer(() => ask.liveCatalog(), { wait, tries: 1 }); for (const s of c?.sources || []) D.S[s.id] = s; }
  // until each has answered once, a pane says that it looks, and neither that there is nothing nor that something failed
  D.first = { live: !on.watch, board: !on.warroom, desks: !on.warroom };
  const once = async (k, every, fn) => { if (busy.has(k) || clock() < (due[k] || 0)) return; busy.add(k); due[k] = clock() + every; try { await fn(); } catch (e) { /* asked again when it is due */ } finally { busy.delete(k); } };
  /** An answer that did not come says nothing: the glass goes on looking and asks again soon.  Only when several stayed away it says that nobody answers. */
  const nobody = (what, k) => { missed[what] = (missed[what] || 0) + 1; if (D.first[what]) return; if (missed[what] < MISSES) due[k] = clock() + SOON; else { D.first[what] = true; feed.tell(what); } };
  const at = t => { if (Number.isFinite(t)) shift = t - clock() / 1000; };
  /** near: the desks are close enough to be read; run: { id } the window whose lines are wanted. */
  feed.tick = ({ near = false, board = true, run = null } = {}) => {
    D.now = clock() / 1000 + shift; if (!feed.any) return;
    once('hall', EVERY.hall, async () => { if (!due.hallOnce) { due.hallOnce = 1; return; } const h = await ask.hall(); if (h?.words) { hallIn(h); feed.tell('plans'); } });
    if (on.watch) once('live', EVERY.live, async () => { const ids = Object.keys(D.S); if (!ids.length) { const c = await ask.liveCatalog(); for (const s of c?.sources || []) D.S[s.id] = s; if (!Object.keys(D.S).length) { nobody('live', 'live'); return; } } const a = await ask.live(Object.keys(D.S)); if (!a) nobody('live', 'live'); else { D.first.live = true; at(a.now); for (const e of a.live) { D.L[e.id] = e; D.made_up = D.made_up || !!e.made_up; } } for (const e of Object.values(D.L)) if (e.state === 'live' && D.now - e.at > e.fresh_s) e.state = 'stale'; feed.tell('live'); });
    if (on.warroom && board) once('board', EVERY.board, async () => { const b = await ask.hall('board', D.board?.rev ? '?rev=' + D.board.rev : ''); if (!b && !D.board) { nobody('board', 'board'); return; } D.first.board = true; if (b?.at) at(b.at); if (b?.same) { D.board.at = b.at; if (D.board.old) { D.board.old = false; feed.tell('board'); } return; } if (!b || b.state === 'failed') { due.board = clock() + SOON; if (D.board?.cards) { if (!D.board.old) { D.board.old = true; feed.tell('board'); } } else { D.board = b || { state: 'failed' }; feed.tell('board'); } return; } D.board = b; D.made_up = D.made_up || !!b.made_up; feed.tell('board'); });
    if (on.warroom) once('consoles', near ? EVERY.consoles : EVERY.consolesFar, async () => { const c = await ask.hall('consoles'); if (!c && !D.consoles) { nobody('desks', 'consoles'); return; } D.first.desks = true; if (c?.at) at(c.at); if (!c || c.state === 'failed') { due.consoles = clock() + SOON; if (D.consoles?.agents) D.consoles.old = true; else D.consoles = c || { state: 'failed', agents: [] }; } else D.consoles = c; feed.tell('desks'); });
    if (on.warroom && near && due.consoles - clock() > EVERY.consoles) due.consoles = clock() + 500;
    if (on.warroom && run?.id) { if (D.run?.id !== run.id) { D.run = { id: run.id, lines: null, next: null }; due.run = 0; } once('run', EVERY.run, async () => { const r = D.run, a = await ask.hall('console/' + r.id, r.next ? '?after=' + r.next : ''); if (D.run !== r || !a || a.state === 'failed') return; const fresh = a.lines.length || a.cut || !r.lines; r.lines = a.cut || !r.lines ? a.lines : [...r.lines, ...a.lines].slice(-400); r.next = a.next; r.state = a.state; if (fresh) feed.tell('run'); }); } else D.run = null;
  };
  return feed;
}
