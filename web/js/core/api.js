// Every call the client makes (docs/API.md). Tokens live in sessionStorage only, never in URLs.
import { forgeDemo, forgeStatusDemo } from './forge-fixture.js';
import { demoSwitch, own, road } from './local.js';

const TK = { write: 'temple-token', chat: 'temple-chat-token', x: 'empyrean-token' };
const store = {
  get(k) { try { return sessionStorage.getItem(TK[k]) || ''; } catch (e) { return ''; } },
  set(k, v) { try { v ? sessionStorage.setItem(TK[k], v.trim()) : sessionStorage.removeItem(TK[k]); } catch (e) { /* private mode */ } },
};

export class ApiError extends Error {
  constructor(status, message, retryAfter) { super(message); this.status = status; this.retryAfter = retryAfter; }
}

function headers(kind, json) {
  const h = { 'X-Requested-With': 'empyrean' };
  if (json) h['Content-Type'] = 'application/json';
  const w = store.get('write'), c = store.get('chat');
  if (kind === 'write' && w) h['X-Temple-Token'] = w;
  if (kind === 'chat') { if (c) h['X-Temple-Chat-Token'] = c; else if (w) h['X-Temple-Token'] = w; }
  if (kind === 'x' && store.get('x')) h['X-Empyrean-Token'] = store.get('x');
  return h;
}

/** Behind the sign-in proxy an expired session answers with a redirect to the login page, which a
 *  fetch cannot follow. Tell the HUD once, so it can ask for a reload instead of failing silently. */
let expiredTold = false;
function expired(r) {
  if (r.type !== 'opaqueredirect' && !(r.status >= 300 && r.status < 400)) return false;
  if (!expiredTold) { expiredTold = true; try { window.dispatchEvent(new CustomEvent('empyrean:login-expired')); } catch (e) { /* no window */ } }
  return true;
}

async function fail(r) {
  if (expired(r)) return new ApiError(401, 'Your sign-in has expired. Reload to sign in again.');
  let msg = r.statusText || 'request failed', why = '', wait = 0;
  try { const j = await r.json(); if (j && j.error) msg = j.error; if (j && typeof j.why === 'string') { why = j.why; wait = Number(j.retry_after) || 0; } } catch (e) { /* not JSON */ }
  const e = new ApiError(r.status, msg, Number(r.headers.get('Retry-After')) || wait || undefined); if (why) e.why = why;
  return e;
}

/** `ms` (optional) is a time limit: past it the request is dropped and the call fails. A browser keeps only a few
 *  connections to one site, and a request left waiting on a server that never answers holds one of them for good. */
async function get(path, kind, ms) {
  const ac = ms > 0 && typeof AbortController === 'function' ? new AbortController() : null;
  const to = ac ? setTimeout(() => ac.abort(), ms) : 0;
  try {
    const r = await fetch(road(path), { headers: headers(kind), credentials: 'same-origin', redirect: 'manual', ...(ac ? { signal: ac.signal } : {}) });
    if (!r.ok) throw await fail(r);
    return await r.json();
  } finally { if (to) clearTimeout(to); }
}
/** `signal` (optional) drops the request when it aborts; without one the call is as it always was. */
async function post(path, body, kind, signal) {
  const r = await fetch(road(path), { method: 'POST', headers: headers(kind, true), body: JSON.stringify(body || {}), credentials: 'same-origin', redirect: 'manual', ...(signal ? { signal } : {}) });
  if (!r.ok) throw await fail(r);
  return r.json();
}
/** GET that answers null instead of throwing (optional features, showcases). */
async function soft(path, kind, ms) { try { return await get(path, kind, ms); } catch (e) { return null; } }

/** POST that answers a server-sent-event stream. onEvent(name, data) per frame; resolves at the end. */
async function stream(path, body, kind, { signal, onEvent }) {
  const r = await fetch(road(path), { method: 'POST', headers: { ...headers(kind, true), Accept: 'text/event-stream' }, body: JSON.stringify(body || {}), signal, credentials: 'same-origin', redirect: 'manual' });
  if (!r.ok) throw await fail(r);
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const frame = buf.slice(0, i); buf = buf.slice(i + 2);
      let name = 'message', data = '';
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) name = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      let parsed = null;
      try { parsed = data ? JSON.parse(data) : {}; } catch (e) { parsed = { raw: data }; }
      onEvent(name, parsed);
    }
  }
}

/** `?forge=demo` in the address swaps the forge's answers for made-up ones (core/forge-fixture.js), on a local address only. */
function forgeIsDemo() { return demoSwitch('forge') === 'demo'; }
let forgeSeen = null, forgeSeenAt = 0;

const enc = encodeURIComponent;
export const api = {
  tokens: store,
  /** Whom this house serves by itself: their talks take another road (local.js). */
  own,
  meta: () => get('/api/meta'),
  personas: () => get('/api/personas').then(d => d.personas || []),
  design: () => soft('/api/design'),
  shattered: () => soft('/api/shattered'),               // the owner's alone: a visitor gets nothing
  temple: p => get(`/api/temple/${enc(p)}`),
  stone: id => get(`/api/stone/${enc(id)}`),
  search: (q, persona = '', status = '') => get(`/api/search?q=${enc(q)}&persona=${enc(persona)}&status=${enc(status)}`),
  sparks: p => soft(`/api/sparks?persona=${enc(p)}`),
  events: p => soft(`/api/events?persona=${enc(p || '')}`),
  world: p => soft(`/api/world/${enc(p)}`, 'chat'),
  place: (p, id) => soft(`/api/world/${enc(p)}/place/${enc(id)}`, 'chat'),
  areas: () => soft('/api/realm/areas'),
  network: () => soft('/api/realm/network?wait=1'),
  warroom: () => soft('/api/warroom?wait=1'),
  theatre: () => soft('/api/theatre'),
  chatStatus: () => soft('/api/chat/status'),
  voicePersona: p => soft(`/api/voice/persona/${enc(p)}`),
  chat: {
    /** opts.signal (optional): drop the request when it aborts (the visitor moved on). */
    create: (p, opts) => post(`/api/chat/${enc(p)}/new`, {}, 'chat', opts && opts.signal),
    history: (p, sid) => post(`/api/chat/${enc(p)}/history`, { session_id: sid }, 'chat'),
    /** events: here{text} (optional, first), place, typing, delta{text}, tool{name,state}, context{used?,limit?,compressed}, error{message}, done{content} */
    send: (p, sid, text, opts) => stream(`/api/chat/${enc(p)}/send`, { session_id: sid, text,
      ...(opts.here ? { here: opts.here } : {}),
      ...(opts.attachments?.length ? { attachments: opts.attachments } : {}) }, 'chat', opts),
    here: (p, sid, place) => post(`/api/world/${enc(p)}/here`, { session_id: sid, place }, 'chat'),
  },
  /** Raw PCM (s16le mono) for a sentence; returns { rate, buffer }. */
  async speak(p, text, signal) {
    const r = await fetch(road(`/api/voice/${enc(p)}/speak`), { method: 'POST', headers: headers('chat', true), body: JSON.stringify({ text }), signal, credentials: 'same-origin', redirect: 'manual' });
    if (!r.ok) throw await fail(r);
    return { rate: Number(r.headers.get('X-Audio-Sample-Rate')) || 24000, buffer: await r.arrayBuffer() };
  },
  x: {
    /** { version, temple, identity: {user, role}|null, can_chat, can_write, tokens_injected, classic } */
    meta: () => soft('/x/meta'),
    overlay: () => soft('/x/overlay').then(d => d || { scopes: {} }),
    presence: () => soft('/x/presence'),
    /** The character registry's list; [] when there is none or it does not answer within `ms`. */
    characters: (ms = 8000) => soft('/x/characters', undefined, ms).then(d => (d && d.characters) || []),
    productions: () => soft('/x/productions').then(d => (d && d.productions) || []),
    ops: (ops, actor = 'human') => post('/x/ops', { ops, actor }, 'x'),
    /** May this visitor see the forge, and which personas carry its plugin?
     *  { allowed: false } for everyone but the owner; for the owner
     *  { allowed: true, configured, reason, personas: [id] }. An answer is remembered for 30 s (`fresh` asks again).
     *  null when the server did not answer (a restart, a timeout): that is not "not the owner", and it is not
     *  remembered, so the next call asks again. */
    forge(fresh) {
      if (forgeIsDemo()) return Promise.resolve(forgeDemo());
      const now = Date.now();
      if (!fresh && forgeSeen && now - forgeSeenAt < 30000) return forgeSeen;
      forgeSeenAt = now;
      const p = forgeSeen = soft('/x/forge', 'x', 4000).then(d => (d === null ? null : d && d.allowed === true ? d : { allowed: false }));
      p.then(d => { if (d === null && forgeSeen === p) forgeSeen = null; });
      return p;
    },
    /** The forge's counts, never any text: { connected: true, at, models: [...] } or { connected: false, reason }.
     *  null when the visitor may not see them or the server does not answer. Ask only after forge() said allowed. */
    forgeStatus: () => (forgeIsDemo() ? Promise.resolve(forgeStatusDemo()) : soft('/x/forge/status', 'x', 6000)),
    /** Signs of recent talk, never any text: { at, personas: { <id>: { last, d1, d7 } } }; null when it does not answer. */
    pulse: () => soft('/x/pulse', undefined, 4000),
    /** The dojo's glass, desks and task board (docs/WARROOM.md): the owner's alone, null for anybody else and while it is switched off.  Ask only
     *  when /x/meta names one of the switches `watch` and `warroom`; a guest's page never asks. */
    hall: (part = '', query = '') => soft('/x/warroom' + (part ? '/' + part.split('/').map(enc).join('/') : '') + query, 'x', 5000),
    live: ids => soft('/x/live?ids=' + ids.map(enc).join(','), 'x', 7000), liveCatalog: () => soft('/x/live/catalog', 'x', 5000),
    watch: body => post('/x/watch', body, 'x'),
    // a workshop, where there is one: what is kept, one order, asking for something to be made, a mark
    workshop: () => soft('/x/workshop', 'x', 40000),
    order: id => get(`/x/workshop/orders/${enc(id)}`, 'x', 8000),
    make: body => post('/x/workshop/make', body, 'x'),
    mark: (thing, change) => post('/x/workshop/mark', { thing, ...change }, 'x'),
    /** The blackboard's kept pages (server/study.py), behind the switch `study`. These throw: 401 and 404 mean "forget them". */
    templeCard: p => get('/x/temples/' + enc(p), 'x', 8000),
    study: id => get('/x/study' + (id ? '/' + enc(id) : ''), 'x', 8000),
    studyDo: body => post('/x/study', body, 'x'),
    /** A persona's direct line and its senses (server/alive.py, docs/ALIVE.md; the owner's, off by default). send: events here{sheet, picture, dropped},
     *  then those of chat.send, wear, journal. A refusal carries `why`: 'no_line' was never sent anywhere. */
    alive: {
      send: (p, body, opts) => stream(`/x/alive/${enc(p)}/send`, body, 'x', opts),
      here: p => soft(`/x/alive/${enc(p)}/here`, 'x', 6000),
      eye: (p, body, signal) => post(`/x/alive/${enc(p)}/eye`, body, 'x', signal),
    },
    /** Who of the people of a place can be spoken with now (server/talks.py; the owner's, behind the switch `talks`): { people: { <id>: <name> } }, or null. */
    talks: () => soft('/x/talk', 'x', 6000),
    /** A talk of several (server/circle.py, docs/CIRCLE.md; the owner's, behind the switch `circle`): who can come and which talks rest, one of them whole, what he does with it, and the
     *  two that stream ('say', 'go'): next, word, tool, end, page, ask, wait_for_you, busy, close. */
    circle: {
      all: () => get('/x/circle', 'x', 8000),
      get: id => get('/x/circle/' + enc(id), 'x', 8000),
      act: (id, what, body, signal) => post('/x/circle/' + (id ? enc(id) + '/' : '') + what, body, 'x', signal),
      stream: (id, what, body, opts) => stream(`/x/circle/${enc(id)}/${what}`, body, 'x', opts),
    },
    /** What they dreamed about the talks and the stones (server/dreams.py, docs/STONE-DREAMS.md; the owner's, behind the switch `dreams`). act: 'set', 'begin', 'answer'. */
    dreams: { all: () => get('/x/dreams', 'x', 12000), act: (what, body) => post('/x/dreams/' + what, body, 'x') },
    /** The books of the Grand Library (server/library.py, docs/LIBRARY.md; the owner's, behind the switch `library`). */
    library: { all: () => get('/x/library', 'x', 30000), pulse: () => get('/x/library/pulse', 'x', 12000), book: id => get('/x/library/book/' + enc(id), 'x', 15000), find: q => post('/x/library/find', { q }, 'x'), picture: id => road('/x/library/pic/' + enc(id)) },
    // Local recordings, uploaded in bounded pieces.
    stage: {
      all: () => get('/x/stage', 'x', 12000), act: body => post('/x/stage', body, 'x'), url: (rec, track) => road(`/x/stage/${enc(rec)}/${enc(track)}`),
      async put(rec, track, blob, onPart) { const P = 3 << 20, to = road(`/x/stage/${enc(rec)}/${enc(track)}`); let got = null; for (let at = 0; at < blob.size; at += P) { const part = blob.slice(at, at + P), r = await fetch(to, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream', 'Content-Range': `bytes ${at}-${at + part.size - 1}/${blob.size}` }, body: part }); got = await r.json().catch(() => ({})); if (!r.ok) throw new Error(got.error || 'it was not kept'); onPart?.((at + part.size) / blob.size); } return got; },
    },
    /** Her clothes and her journal (server/home.py; the owner's). null when they are off or not this visitor's. A change answers the state again,
     *  with ok and why: { do: 'wear'|'free'|'star'|'unstar'|'approve'|'revoke', id, seen }. */
    clothes: p => soft(`/x/alive/${enc(p)}/wardrobe`, 'x', 8000),
    clothe: (p, change) => post(`/x/alive/${enc(p)}/wardrobe`, change, 'x'),
    journal: p => soft(`/x/alive/${enc(p)}/journal`, 'x', 8000),
    unwrite: (p, id) => post(`/x/alive/${enc(p)}/journal`, { do: 'remove', id }, 'x'),
    media: rel => '/x/' + rel.split('/').map(enc).join('/'),          // 'media/<owner>/<file>' -> URL
  },
};
