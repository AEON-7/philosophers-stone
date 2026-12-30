// Speaking with a persona: a quiet correspondence column, a streamed turn, a face you can see and a voice you can hear,
// a microphone to answer with, and the link to the world.
//
//   const chat = createChat(ctx);  ctx.chat = chat;
//   chat.open('<persona>', { place? })   chat.close()   chat.isOpen   chat.speaking   chat.voice -> { stage, vf, mic }
//
// The face stage, the spoken replies and the microphone live in ./voice/ (stage.js, mic.js; their rules in modes.js),
// built on the old client's own modules copied unchanged into ../lib/ (voiceplayer, facekit, lipsync, live, listen).
//
// The first half of this file is pure (no DOM, no network) and is exercised by tests/js/chat.test.mjs:
//   parseMarkdown / renderBlocks   markdown-lite -> blocks -> DOM built with createElement + textContent only (linear time; 64 KB cap, the rest is plain text)
//   splitStable                    where a half-streamed reply can be cut: finished blocks before it, the open block after
//   safeColor                      the one validator for colours that arrive as data (see color.js)
//   shouldStick / pillState        the sticky-scroll rule
//   newTurn / applyEvent           the SSE-event reducer (events in, turn state out)
//   toolPhrase / errorInfo         human wording for tools and for each failure
// Model text is untrusted: nothing here ever assigns innerHTML, links are plain text, and the page CSP forbids inline script.
//
// The forge (docs/FORGE.md, "In a conversation"; its pure logic is ./forge-talk.js): for the owner, in a conversation
// with a persona that carries the model forge's plugin, Forge in the toggle bar sends one probe, and then each reply can be
// tagged. A command is a message the persona's session receives but nobody sees, hears or follows: no bubble, no voice,
// no moving face, no place. Everything in the blocks marked "forge" stays inert until the server lists this persona.
import { safeColor } from './color.js';
import { attachmentList, prepareAttachments, releaseAudio, safeAttachment } from './attachments.js';
import { isForgeReply, markerUndecided, forgeLine, parseCommand, commandFor, classify, targetFor, readConfirmation, readModes, checkTag } from './forge-talk.js';
import { createStage } from './voice/stage.js';
import { createMic } from './voice/mic.js';
import { voiceErrorInfo } from './voice/modes.js';
import { mathAt, spoken, createSpeech } from '../lib/talk-math.js';
import { createClothes } from '../alive/wardrobe.js';
import { createBook } from '../alive/journal.js';
import { createAlive } from '../alive/talk.js';
import { mayMeet, mayGather } from '../alive/wish.js';
export { safeColor };

/* ================================================================== markdown-lite (pure) */
const FENCE = /^\s{0,3}```/;
const HEAD = /^\s{0,3}(#{1,4})\s+(.*)$/;
const BULLET = /^\s{0,6}[-*•]\s+(.*)$/;
const ORDERED = /^\s{0,6}(\d{1,3})[.)]\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const ALNUM = /^[\p{L}\p{N}]$/u;

/** Hard limits. Model text is hostile: every scan is bounded and every position is visited a bounded number of times. */
export const MD_LIMIT = 64 * 1024;          // characters of one message rendered as markdown; the rest is plain text
const MAX_CODE = 2000, MAX_EMPH = 4000, MAX_LABEL = 300, MAX_URL = 2000, MAX_TITLE = 500;
const MAX_DEPTH = 4, MAX_NODES = 4000;      // inline nesting, and styled spans + blocks per message (beyond it: plain text)

/** Inline spans: `code`, **strong**, *em* / _em_, [label](url) (shown as text). Unmatched marks stay literal.
 *  One left-to-right pass. The next occurrence of each mark is cached (it can only move forward), so a failed
 *  attempt costs O(1) and the whole scan is linear in the input; no regex here has a nested or unbounded quantifier. */
export function parseInline(s, budget = { n: 0 }, depth = 0) {
  s = String(s);
  const out = [], len = s.length;
  const push = (n) => { if (n.t === 'text' && out.length && out[out.length - 1].t === 'text') out[out.length - 1].s += n.s; else out.push(n); };
  if (depth > MAX_DEPTH || budget.n > MAX_NODES) { if (len) push({ t: 'text', s }); return out; }
  const cache = new Map();                                   // key -> [from, found]
  // find(key, from, needle): next index >= from of a string (or a global regex); `key` names one monotone sequence of `from`s
  const find = (key, from, needle) => {
    const c = cache.get(key);
    if (c && c[0] <= from && (c[1] === -1 || c[1] >= from)) return c[1];
    let r;
    if (typeof needle === 'string') r = s.indexOf(needle, from); else { needle.lastIndex = from; const m = needle.exec(s); r = m ? m.index : -1; }
    cache.set(key, [from, r]);
    return r;
  };
  const WS = /\s/g;
  const nl = from => find('nl', from, '\n');
  const sameLine = (a, b) => { const n = nl(a); return n === -1 || n >= b; };            // no newline in [a, b)
  const wordAt = (i, before) => {                                                         // a letter or digit just before / at i
    if (before) { if (i < 1) return false; let c = s[i - 1]; if (i >= 2 && /[\udc00-\udfff]/.test(c)) c = s.slice(i - 2, i); return ALNUM.test(c); }
    if (i >= len) return false; const cp = s.codePointAt(i); return ALNUM.test(String.fromCodePoint(cp));
  };
  let text = 0, i = 0;                                       // text = start of the pending literal run
  const emit = (from, node, next) => { if (from > text) push({ t: 'text', s: s.slice(text, from) }); push(node); budget.n++; i = text = next; };
  while (i < len && budget.n <= MAX_NODES) {
    const c = s[i];
    if (c === '`') {
      const j = find('`', i + 1, '`');
      if (j > i + 1 && j - i - 1 <= MAX_CODE && sameLine(i + 1, j)) { emit(i, { t: 'code', s: s.slice(i + 1, j) }, j + 1); continue; }
    } else if (c === '*' || c === '_') {
      const dbl = s[i + 1] === c;
      if (dbl) {                                             // **strong** / __strong__: first closing pair at least one character on
        const j = find(c + c, i + 3, c + c);
        if (j !== -1 && j - i - 2 <= MAX_EMPH && sameLine(i + 2, j)) { emit(i, { t: 'strong', c: parseInline(s.slice(i + 2, j), budget, depth + 1) }, j + 2); continue; }
      } else if (i + 1 < len && !/\s/.test(s[i + 1]) && (c === '*' || !wordAt(i, true))) {
        const j = find(c, i + 2, c);                            // *em* / _em_: ends at the next mark
        if (j !== -1 && j - i - 1 <= MAX_EMPH && sameLine(i + 1, j) && (c === '*' || !wordAt(j + 1, false))) { emit(i, { t: 'em', c: parseInline(s.slice(i + 1, j), budget, depth + 1) }, j + 1); continue; }
      }
    } else if (c === '$' || c === '\\') {
      const m = mathAt(s, i); if (m) { emit(i, { t: 'math', s: m.tex, wide: m.wide }, m.end); continue; } if (c === '$' && s[i + 1] === '$') i++;
    } else if (c === '[') {
      const close = s[i + 1] === ']' ? -1 : find(']', i + 2, ']');
      if (close !== -1 && close - i - 1 <= MAX_LABEL && s[close + 1] === '(' && sameLine(i + 1, close)) {
        const u = close + 2, ws = find('ws', u, WS), pr = find(')', u, ')');
        const end = ws !== -1 && (pr === -1 || ws < pr) ? ws : pr;                   // the url ends at whitespace or ")"
        if (end > u && end - u <= MAX_URL) {
          let stop = -1;
          if (s[end] === ')') stop = end;
          else { const p2 = find('t)', end + 1, ')'); if (p2 !== -1 && p2 - end <= MAX_TITLE) stop = p2; }      // an optional "title" after whitespace
          if (stop !== -1) {
            const label = s.slice(i + 1, close), url = s.slice(u, end);
            emit(i, { t: 'text', s: label === url ? url : `${label} (${url})` }, stop + 1); continue;
          }
        }
      }
    }
    i++;
  }
  if (len > text) push({ t: 'text', s: s.slice(text) });
  return out;
}

/** Offset just after the last blank line that is outside a code fence: everything before it is finished blocks
 *  (parsing them alone gives the same blocks as parsing the whole text), everything after is the block still being written. 0 if none. */
export function splitStable(text) {
  text = String(text || '');
  let pos = 0, cut = 0, fenced = false;
  while (pos < text.length) {
    let e = text.indexOf('\n', pos); const last = e === -1; if (last) e = text.length;
    const ln = text.slice(pos, e);
    if (FENCE.test(ln)) fenced = !fenced;
    else if (!fenced && !last && !ln.trim()) cut = e + 1;
    pos = e + 1;
  }
  return cut;
}

// a block for the realm (lib/talk-marks.js): the word after the backticks is kept, and one that opens in the middle of a line opens all the same
const OURS = /^\s*`{3,}\s*(board|form|chart|journal)\b/i, MIDLINE = /([^\s`])[ \t]*(```(?:board|form|chart|journal)\b)/gi;
/** Text -> blocks. Tolerates a half-streamed message (an unclosed fence is a code block that is still growing).
 *  Only the first `limit` characters are parsed; the rest becomes one { t: 'plain' } block (rendered with textContent only). */
export function parseMarkdown(text, limit = MD_LIMIT) {
  text = String(text || '');
  let tail = '';
  if (text.length > limit) {
    let cutAt = text.lastIndexOf('\n', limit); if (cutAt < limit * 0.5) cutAt = limit;
    tail = text.slice(cutAt); text = text.slice(0, cutAt);
  }
  const lines = text.replace(/\r\n?/g, '\n').replace(MIDLINE, '$1\n$2').split('\n');
  const blocks = [], budget = { n: 0 };
  let para = null, list = null, quote = null;
  const inl = s => { budget.n++; return parseInline(s, budget); };
  const flush = () => {
    if (para) { blocks.push({ t: 'p', c: inl(para.join('\n')) }); para = null; }
    if (list) { blocks.push(list); list = null; }
    if (quote) { blocks.push({ t: 'quote', c: inl(quote.join('\n')) }); quote = null; }
  };
  let i = 0;
  for (; i < lines.length; i++) {
    if (budget.n > MAX_NODES * 3) break;                    // too many pieces: the rest is shown as plain text
    const ln = lines[i];
    if (FENCE.test(ln)) {
      flush();
      const body = [], ours = OURS.exec(ln);
      for (i++; i < lines.length && !FENCE.test(lines[i]); i++) body.push(lines[i]);
      blocks.push(ours ? { t: 'code', s: body.join('\n'), block: ours[1].toLowerCase() } : { t: 'code', s: body.join('\n') });
      const after = ours && i < lines.length ? lines[i].replace(FENCE, '').replace(/^`+/, '').trim() : ''; if (after) (para ||= []).push(after);      // "``` And so on"
      continue;
    }
    if (!ln.trim()) { flush(); continue; }
    let m;
    if ((m = HEAD.exec(ln))) { flush(); blocks.push({ t: 'h', c: inl(m[2]) }); continue; }
    if ((m = QUOTE.exec(ln))) { if (!quote) { flush(); quote = []; } quote.push(m[1]); continue; }
    const b = BULLET.exec(ln), o = ORDERED.exec(ln);
    if (b || o) {
      const kind = b ? 'ul' : 'ol';
      if (!list || list.t !== kind) { flush(); list = { t: kind, items: [] }; }
      list.items.push(inl((b || o)[b ? 1 : 2]));
      continue;
    }
    if (list) { const last = list.items[list.items.length - 1]; if (/^\s{2,}\S/.test(ln)) { for (const n of inl(' ' + ln.trim())) last.push(n); continue; } flush(); }
    if (quote) flush();
    (para ||= []).push(ln);
  }
  flush();
  if (i < lines.length) tail = lines.slice(i).join('\n') + tail;
  if (tail) blocks.push({ t: 'plain', s: tail });
  return blocks;
}

/** A formula in his words: its signs as text at once, and drawn as soon as the hand that sets formulas is there (lib/formula.js, fetched with the first one). */
let setter = null;
function formula(n, e) {
  e.className = n.wide ? 'ch-math wide' : 'ch-math'; e.setAttribute('role', 'img'); e.setAttribute('aria-label', spoken(n.s)); e.textContent = n.s; if (typeof document === 'undefined' || !e.replaceChildren) return e;
  const draw = f => {
    const got = f.setFormula(n.s, 10); if (got.missed || !got.strokes.length || got.w > 420) return; const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), up = Math.max(10, got.up) + 1, h = up + Math.max(3, got.down) + 1, w = got.w + 2, path = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', `-1 ${-up} ${w} ${h}`); svg.setAttribute('aria-hidden', 'true'); svg.style.width = (w * 0.088).toFixed(2) + 'em'; svg.style.verticalAlign = (-(h - up) * 0.088).toFixed(2) + 'em'; let d = '';
    for (const s of got.strokes) if (Array.isArray(s)) d += 'M' + s.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L'); else if (s.sign) { const o = document.createElementNS(NS, 'text'); o.setAttribute('x', s.at[0]); o.setAttribute('y', s.at[1]); o.setAttribute('font-size', s.size * 1.45); o.textContent = s.sign; svg.appendChild(o); } else if (s.fill) { const o = document.createElementNS(NS, 'circle'); o.setAttribute('cx', s.fill[0]); o.setAttribute('cy', s.fill[1]); o.setAttribute('r', s.r); svg.appendChild(o); }
    path.setAttribute('d', d); svg.appendChild(path); e.replaceChildren(svg);
  };
  if (setter && setter.setFormula) draw(setter); else (setter ||= import('../lib/formula.js').then(f => (setter = f), () => (setter = null)))?.then?.(f => { if (f) draw(f); }); return e;
}

/** Blocks -> DOM using only createElement / textContent. `doc` is injectable for tests. */
/** `slate(lines)`, when given, draws a ```board block as a small slate (ui/board.js); without it the block is shown as its text. */
export function renderBlocks(blocks, doc = document, slate = null) {
  const el = (tag, cls) => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  const inl = (nodes, parent) => {
    for (const n of nodes) {
      if (n.t === 'text') parent.appendChild(doc.createTextNode(n.s));
      else if (n.t === 'math') parent.appendChild(formula(n, el('span')));
      else { const e = el(n.t === 'code' ? 'code' : n.t === 'strong' ? 'strong' : 'em'); if (n.t === 'code') e.textContent = n.s; else inl(n.c, e); parent.appendChild(e); }
    }
    return parent;
  };
  const frag = doc.createDocumentFragment();
  for (const b of blocks) {
    if (b.t === 'p') frag.appendChild(inl(b.c, el('p')));
    else if (b.t === 'h') frag.appendChild(inl(b.c, el('h4')));
    else if (b.t === 'quote') frag.appendChild(inl(b.c, el('blockquote')));
    else if (b.block === 'board' && slate && b.s.trim()) frag.appendChild(slate(b.s.split('\n')));
    else if (b.t === 'code') { const pre = el('pre'), c = el('code'); c.textContent = b.s; pre.appendChild(c); frag.appendChild(pre); }
    else if (b.t === 'plain') { const p = el('p', 'ch-plain'); p.textContent = b.s; frag.appendChild(p); }
    else { const l = el(b.t); for (const it of b.items) l.appendChild(inl(it, el('li'))); frag.appendChild(l); }
  }
  return frag;
}

/** His words and the note the page added under them (ui/board.js writes it): [said, note].  Known by its first words, so that it is folded after a reload too. */
export function splitNote(text) {
  const t = String(text || ''), m = /\n\n(\[(?:A blackboard stands beside you|The blackboard is still there|On the blackboard now)[\s\S]*\])\s*$/.exec(t);
  return m ? [t.slice(0, m.index), m[1]] : [t, ''];
}

/* ================================================================== sticky scroll (pure) */
/** Follow the stream only while the reader is already at (or within `slack` px of) the bottom. */
export function shouldStick(m, slack = 48) { return m.scrollHeight - m.scrollTop - m.clientHeight <= slack; }
/** Is the "new words" pill showing? Only when the reader has scrolled away and something arrived. */
export function pillState(stuck, unseen) { return !stuck && !!unseen; }

/* ================================================================== turn reducer (pure) */
export function newTurn() { return { text: '', typing: false, tool: null, error: null, finished: false, outcome: '', place: null, streamed: false, failNote: '' }; }
/** The persona's gateway gave up on the turn ('failed': its retries ran out, as when the model host is down; 'error': it
 *  reported one). What it then sends as the reply's content is its own report of the failure, not the persona's words. */
export const turnFailed = t => !!t && (t.outcome === 'failed' || t.outcome === 'error');

/** Fold one server-sent event into the turn. Returns a new object (the old one is untouched). */
export function applyEvent(turn, name, data = {}) {
  const t = { ...turn };
  switch (name) {
    case 'place': t.place = data; break;
    case 'typing': t.typing = true; break;
    case 'delta': t.typing = true; t.streamed = true; t.text += String(data.text ?? ''); break;
    case 'tool':
      if (data.state === 'started') t.tool = String(data.name || '');
      else if (!data.name || data.name === t.tool || data.state === 'failed') t.tool = null;
      break;
    case 'error':
      t.error = String(data.message || 'something went wrong');
      if (data.why === 'context_limit') t.contextLimit = true;
      break;
    case 'done': {
      t.finished = true; t.typing = false; t.tool = null; t.outcome = String(data.outcome || '');
      const c = typeof data.content === 'string' ? data.content : '';
      if (turnFailed(t)) {                         // keep the report for the notice; whatever really streamed stays as the reply
        t.failNote = c.trim().slice(0, 400);
        if (!t.streamed) t.text = '';
      } else if (c && (c.length >= t.text.length || !t.streamed)) t.text = c;     // the final content is authoritative
      break;
    }
    default: break;
  }
  return t;
}

/* ================================================================== wording (pure) */
const TOOL_WORDS = { memory: 'consulting memory', memory_search: 'searching memory', web_search: 'searching the web', web_extract: 'reading a page',
  terminal: 'working at the bench', read_file: 'reading', write_file: 'writing', search_files: 'searching the archive', session_search: 'recalling past conversations',
  browser: 'looking at the web', image_generate: 'painting', todo: 'making a note', skill_view: 'consulting a skill', skills_list: 'consulting a skill' };
export function toolPhrase(name) {
  const n = String(name || '').trim();
  return (TOOL_WORDS[n] || n.replace(/[_-]+/g, ' ') || 'thinking') + '…';
}

/** Where Follow takes him for one `place` event (pure).  The temple sends one with every message, also while the talk only stays where it
    is: he is moved when the talk itself has gone to another place (`new`, `walk`), and only out of this persona's own temple.  Whoever has gone
    to the palace, the hall or another realm meant to: he is told, once, and stays. -> { go: hash | null, tell } */
export function followTo(ev, { follow = false, persona = '', hash = '' } = {}) {
  const id = ev && ev.place_view && ev.place_view.id, went = !!ev && (ev.action === 'new' || ev.action === 'walk');
  if (!follow || !id || !persona || !went) return { go: null, tell: false };
  const home = `#/temple/${persona}`, there = String(hash).split('?')[0];
  if (there === home || there.startsWith(home + '/')) return { go: `${home}/place/${id}`, tell: false };
  return { go: null, tell: true };
}

/** Kind, title and body for each failure the visitor can meet. `who` is the persona's display name. */
export function errorInfo(err, who = 'The persona', files = false) {
  const status = err && err.status, retry = (err && err.retryAfter) || 0, why = err && err.why;        // `why`: the direct line's own words (server/alive.py)
  if (status === 413 && String(err.message).includes('exceed the input window')) return { kind: 'long', title: 'Message exceeds the context window', body: 'Shorten the message or attach a smaller excerpt. The reply budget is reserved.' };
  if (files) {
    // An upload error may quote the request. Never repeat the server's message.
    if ([400, 413, 415, 422].includes(status)) return { kind: 'files', title: 'Attachment not accepted', body: 'Check the file format and size, or remove the file and try again.' };
    err = { status, why, message: why === 'too_soon' ? 'Please wait before trying again' : '' };
  }
  if (why === 'line_off') return { kind: 'gone', title: 'This conversation cannot go on just now', fresh: true, retry: true, body: `It is held on ${who}\u2019s own line, and that line is off at the moment. It is not lost: try again later, or begin a new one. Your words are back in the box.` };
  if (why === 'no_line' || why === 'not_reached') return { kind: 'gateway', title: `${who} did not answer`, retry: true, retryAfter: retry || 5, body: `${who}\u2019s gateway could not be reached. Nothing is lost; your words are back in the box.` };
  if (why === 'too_soon' || (why === 'taken' && /another/.test(err.message || ''))) return { kind: 'busy-lab', title: 'A moment', retry: true, retryAfter: retry || 10, body: `${err.message.charAt(0).toUpperCase()}${err.message.slice(1)}.` };
  if (status === 401 || status === 403) return { kind: 'token', title: 'A key is needed', needToken: true,
    body: status === 403 && err.message && !/token/i.test(err.message) ? err.message : `Conversation is for visitors who hold the chat token. Paste it below; it stays in this browser tab only.` };
  if (status === 429) return { kind: 'busy-persona', title: `${who} is still answering`, retry: true, retryAfter: retry || 5, body: `Let ${who} finish the last thought, then ask again.` };
  if (status === 503 && err.message && /gateway/i.test(err.message)) return { kind: 'gateway', title: `${who} is not answering`, retry: true, retryAfter: retry || 5,
    body: `${who}’s gateway is not answering just now. Nothing is lost; your words are back in the box.` };
  if (status === 503) return { kind: 'busy-lab', title: 'The model is busy', retry: true, retryAfter: retry || 15, body: `It is occupied with other work. ${retry ? `Try again in ${retry} s.` : 'Try again shortly.'}` };
  if (status === 502) return { kind: 'gateway', title: `${who} did not answer`, retry: true, body: `${who}’s gateway could not be reached. Nothing is lost; your words are back in the box.` };
  if (status === 404) return { kind: 'gone', title: 'That conversation is gone', fresh: true, body: 'It may have been pruned. Begin a new one; your words are back in the box.' };
  if (status === 413) return { kind: 'long', title: 'That is too long', body: 'Shorten the message a little and send it again.' };
  if (status === 400) return { kind: 'bad', title: 'Say something first', body: (err && err.message) || 'The message was empty.' };
  if (status) return { kind: 'other', title: 'Something went wrong', retry: true, body: (err && err.message) || `The temple answered ${status}.` };
  return { kind: 'net', title: 'The temple could not be reached', retry: true, body: 'Check the connection and try again.' };
}

/** Could these words of his ask somebody to join the talk?  Asked of every sentence before anything of a talk of several is loaded; whether somebody is really meant is found out there (circle-words.js, invitation). */
export const mayInvite = t => /\b(?:invite|bring|fetch|ask|let|have|call|can|could|may|shall)\b[^.?!]{0,60}\b(?:join|in|over|here|too)\b|\binvite\b|\bjoin (?:us|me)\b|,\s*(?:please )?come (?:in|over|here|to us)\b/i.test(String(t || '').slice(0, 400));

/* ================================================================== the panel */
const SID_KEY = p => `temple-chat-sid:${p}`;
const HOME_WAIT = 400;                              // ms a sentence of his waits, at most, until it is known which line it takes
const VOICE_KEY = 'empyrean-chat-voice', FOLLOW_KEY = 'empyrean-chat-follow', MINI_KEY = 'empyrean-chat-mini';
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
const ssGet = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } };
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const cap = s => (s || '').replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, c => c.toUpperCase());

export function createChat(ctx) {
  const api = ctx.api;
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'js/ui/chat.css'; document.head.appendChild(link);

  /* ---- DOM ---- */
  const root = h('aside', 'ch'); root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'false');
  const head = h('header', 'ch-head');
  const nameEl = h('div', 'ch-name'), subEl = h('div', 'ch-sub');
  const closeBtn = h('button', 'ch-x', '×'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Close conversation'); closeBtn.title = 'Close (Esc)';
  const titles = h('div', 'ch-titles'); titles.append(nameEl, subEl);
  const context = h('div', 'ch-context'); context.setAttribute('role', 'status'); titles.append(context);
  function showContext(data) {
    const { used, limit, compressed } = data || {};
    if (Number.isSafeInteger(used) && used >= 0 && Number.isSafeInteger(limit) && limit > 0) {
      context.textContent = `Context: ${data.estimated ? '≈' : ''}${Math.round(100 * used / limit)}% · ${used.toLocaleString()} / ${limit.toLocaleString()}${compressed === true ? ' · compressed' : ''}`;
    } else if (compressed === true) context.textContent = 'Context compressed';
  }
  const isMini = () => root.classList.contains('mini');
  // phones: the talk shrunk to its microphone, so that he can walk about while he speaks (setMini): who it is and what they do, a button for the text, the microphone
  const small = () => !!(window.matchMedia && window.matchMedia('(max-width: 640px), (max-height: 500px) and (pointer: coarse)').matches);
  const iconBtn = (cls, label, d) => { const b = h('button', cls); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return b; };
  const shrink = iconBtn('ch-shrink', 'Shrink to the microphone', 'M6 10l6 6 6-6'), grow = iconBtn('ch-grow', 'Open the text', 'M5 6.5h14M5 11.5h14M5 16.5h8');
  const mini = h('div', 'ch-mini'), miniName = h('span', 'ch-mini-n'), miniSub = h('span', 'ch-mini-s'), miniX = h('button', 'ch-mini-x', '×'), miniT = h('div', 'ch-mini-t');
  miniX.type = 'button'; miniX.setAttribute('aria-label', 'Close conversation'); miniT.append(miniName, miniSub); mini.append(miniT, miniX);
  head.append(titles, shrink, closeBtn);
  const bar = h('div', 'ch-bar');
  const mkToggle = (txt, title) => { const b = h('button', 'ch-tg', txt); b.type = 'button'; b.title = title; b.setAttribute('aria-pressed', 'false'); return b; };
  const voiceBtn = mkToggle('Voice', 'Hear replies spoken aloud'), followBtn = mkToggle('Go there', 'When the talk grows or names a place, go there with whom you speak');
  const videoBtn = mkToggle('Video', 'Show the live talking face'); videoBtn.hidden = true;
  const freshBtn = h('button', 'ch-tg ch-fresh', 'New'); freshBtn.type = 'button'; freshBtn.title = 'Begin a fresh conversation'; freshBtn.setAttribute('aria-label', 'New conversation');
  // the face and the voice (./voice/stage.js), the microphone (./voice/mic.js)
  const stage = createStage(ctx, {
    onVoiceError(d) {
      const i = voiceErrorInfo(d, who || 'The persona');
      if (i.hard) voiceFailed = true;          // this reply stays silent; the Voice choice is the visitor's and is kept
      if (i.text) say(i.text);
    },
    onSpeaking() { setSub(); paintSend(); mic.refresh(); },
    onHear() { if (busy || !persona) return; voiceFailed = false; setVoice(true); stage.say(stage.greeting || `I am ${who}. Speak, and I will answer you aloud.`); },
    onMode(m) { root.dataset.face = m; },
    onFold(f) { root.classList.toggle('stage-folded', !!f); },
  });
  const vf = stage.vf;
  const mic = createMic(ctx, {
    persona: () => persona, who: () => who || 'The persona',
    listen: () => (!input.disabled && stage.info && stage.info.listen) || null,      // no microphone where no one can be spoken to
    isSpeaking: () => !!(vf.playing || vf.busy),
    hush: () => { vf.hushTurn(); alive.interrupted(); },
    onStart() { voiceFailed = false; if (!voiceOn && stage.hasVoice) setVoice(true); else if (voiceOn) vf.unlock(); },
    onText: (text, meta) => heard(text, meta),
    onToken: () => showNotice(errorInfo({ status: 401 }, who)),
    onPhase(ph) {
      if (ph === 'recording') alive.answers();
      stage.setState(ph === 'recording' ? 'listening' : ph === 'transcribing' ? 'hearing you…' : ph === 'asking' ? 'asking for the microphone' : ph === 'armed' ? (vf.playing ? 'speaking · hands-free' : 'hands-free') : '');
      stage.setHint(ph === 'idle' ? 'hold the microphone to talk, or type' : '');
      root.classList.toggle('listening', ph === 'recording');
      setSub();
    },
  });
  // forge: the toggle (only for a persona the server lists), the capture switches and the one-line strip above the input
  const forgeBtn = mkToggle('Forge', 'Tag replies for the forge'); forgeBtn.hidden = true;
  const fgBar = h('div', 'fg-bar'); fgBar.hidden = true; fgBar.setAttribute('role', 'group'); fgBar.setAttribute('aria-label', 'Forge capture');
  const trainBtn = mkToggle('Train', 'Capture every exchange in this conversation for training (/train on|off)');
  const ablBtn = mkToggle('Abliterate', 'Capture every reply in this conversation for the refusal map (/abliterate on|off)');
  const fgCap = h('span', 'fg-cap', 'captured'); fgCap.hidden = true;
  fgBar.append(h('span', 'fg-bar-t', 'Capture'), trainBtn, ablBtn, fgCap);
  const fgStrip = h('div', 'fg-strip'); fgStrip.hidden = true; fgStrip.setAttribute('role', 'status');
  const fgStripT = h('span', 'fg-strip-t'), fgUndo = h('button', 'fg-sb', 'Undo'), fgForget = h('button', 'fg-sb', 'Forget');
  fgUndo.type = fgForget.type = 'button'; fgUndo.title = 'Void the last tag made in this conversation (/forge undo)';
  fgForget.title = 'Delete the last tagged turn\u2019s text from the forge (/forge forget)';
  fgStrip.append(fgStripT, fgUndo, fgForget);
  const pairEl = h('div', 'ch-pair');                // "Follow me" and "Lead the way" (together.js)
  // her clothes and her journal (../alive): the owner's, and only while the server has them on
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'js/alive/alive.css'; document.head.appendChild(l); }
  // whom he turned to, where several of a place can be spoken with (places/place.js); of the house's own people (core/local.js) nobody else ever answers for them
  const met = () => { try { return window.__empyrean?.realms?.current?.person?.(persona) || null; } catch (e) { return null; } }, ours = p => !!(p && api.own && api.own.has(p));
  const herHost = () => { try { const own = ctx.summon?._of?.(persona)?.body?.live || met()?.live; if (own || ours(persona)) return own || null; const r = window.__empyrean?.realms?.current, l = (r && r.living) || null; return l && r.avatar?.persona === persona ? l : null; } catch (e) { return null; } };      // (she who came along with him: her own body, wherever they are)
  const clothes = createClothes({ api, live: herHost, say: t => say(t) });
  const book = createBook({ api }), bookBtn = h('button', 'ch-tg', 'Journal'); bookBtn.type = 'button'; bookBtn.hidden = true; bookBtn.title = 'The pages this persona has written';
  bookBtn.addEventListener('click', () => { if (persona) book.open(persona, who); });
  let homeDone = () => {}, home = Promise.resolve();       // settled once it is known whether this persona has a direct line; a message waits for it, but HOME_WAIT at most
  /** Ask the server what it has for him and this persona, and ask again until it says: an answer that failed is not kept, and one that is slow still counts. */
  function atHome(p, gen) {
    let known = false, tries = 0;
    const met = (m) => {
      if (known || gen !== loadGen) return; known = true;
      const on = m.switches || null; if (on && on.circle) several(p);
      bookBtn.hidden = ours(p) || !(on && on.journal); clothes.meet(on && on.alive && !ours(p) ? p : null, who); alive.meet(p, who, m); homeDone();
    };
    const ask = () => {
      if (known || gen !== loadGen) return;
      let waits = true; const again = () => { if (waits) { waits = false; clearTimeout(slow); setTimeout(ask, tries < 2 ? 0 : Math.min(30000, 250 * 2 ** tries)); } }, slow = setTimeout(again, 8000);
      ctx.once('meta', () => api.x.meta(), tries++ > 0).then((m) => { if (m) { clearTimeout(slow); met(m); } else again(); }, again);
    };
    ask();
  }
  // a talk of several (circle.js, docs/CIRCLE.md): one button beside the name, only where the server has it on; everything else of it is loaded when it is first used
  let invites = null, others = null; const circle = () => (ctx.circle ? Promise.resolve(ctx.circle) : import('./circle.js').then(m => (ctx.circle ||= m.createCircle(ctx))));
  function several(p) {
    if (!invites) { invites = h('button', 'ch-tg ch-invite', 'Invite'); invites.type = 'button'; invites.style.cssText = 'align-self:center;margin-left:auto'; invites.title = 'Invite somebody else to this talk'; invites.setAttribute('aria-label', 'Invite somebody else to this talk'); invites.setAttribute('aria-expanded', 'false'); titles.after(invites); invites.addEventListener('click', choose); }
    invites.hidden = false; invites.dataset.p = p;
  }
  function unchoose() { others?.remove(); others = null; if (invites) { invites.classList.remove('on'); invites.setAttribute('aria-expanded', 'false'); } }
  async function choose() {
    if (others) return unchoose(); const gen = loadGen; invites.classList.add('on'); invites.setAttribute('aria-expanded', 'true');
    try { const C = await circle(); if (gen !== loadGen || others) return; others = h('div', 'ci-slot'); others.append(C.card({ who: persona, sid, done: unchoose })); pairEl.before(others); } catch (e) { unchoose(); say('That could not be opened just now.'); }
  }
  // the persona is there with him: its direct line, the note of the place, the marks in a reply (../alive/talk.js, docs/ALIVE.md)
  const alive = createAlive({ ctx, api, live: () => herHost(), follow: () => follow, outfits: () => clothes.state && clothes.state.outfits, both: q => (q === undefined ? !!(invites && !invites.hidden) : circle().then(C => C.begin([q, persona], { from: sid ? { who: persona, session_id: sid } : null, say })).catch(() => say('That could not be opened just now.'))), moved: () => { if (stuck) log.scrollTop = log.scrollHeight; } });
  bar.append(voiceBtn, videoBtn, mic.hands, followBtn, clothes.button, bookBtn, alive.button, forgeBtn, freshBtn);
  const logWrap = h('div', 'ch-logwrap'), log = h('div', 'ch-log'); log.setAttribute('aria-live', 'polite'); log.tabIndex = -1;
  const pill = h('button', 'ch-pill', 'new words ↓'); pill.type = 'button'; pill.hidden = true;
  logWrap.append(log, pill);
  const notice = h('div', 'ch-notice'); notice.hidden = true; notice.setAttribute('role', 'alert');
  const form = h('form', 'ch-form'); form.autocomplete = 'off';
  const input = h('textarea', 'ch-input'); input.rows = 1; input.placeholder = 'Speak…'; input.setAttribute('aria-label', 'Your message');
  const count = h('div', 'ch-count'); count.hidden = true;
  const sendBtn = h('button', 'ch-send', 'Send'); sendBtn.type = 'submit';
  const attach = iconBtn('ch-attach', 'Attach images or files', 'M20 11l-8.5 8.5a5.3 5.3 0 0 1-7.5-7.5L13 3a3.5 3.5 0 0 1 5 5l-9 9a1.8 1.8 0 0 1-2.5-2.5L15 6');
  attach.title = 'Attach, drop or paste up to 4 files · JPEG, PNG, WebP, MP3, WAV, PDF or UTF-8 text/code · 4 MiB total, 64 KiB text';
  const picker = h('input', 'ch-picker'); picker.type = 'file'; picker.multiple = true; picker.hidden = true;
  const tray = h('div', 'ch-draft'); tray.setAttribute('aria-live', 'polite');
  const fileStatus = h('div', 'ch-file-status'); fileStatus.setAttribute('role', 'status');
  form.append(grow, mic.button, attach, picker, input, sendBtn, count);
  // phones: a drag handle between the peek height (the input and two lines) and the full sheet, so the persona stays in view while talking
  const grip = h('button', 'ch-grip'); grip.type = 'button'; grip.setAttribute('aria-expanded', 'true'); grip.setAttribute('aria-label', 'Lower the conversation to see the figure'); grip.title = 'Drag, or press, to lower or raise';
  root.append(mini, grip, head, bar, clothes.el, alive.panel, pairEl, fgBar, stage.el, logWrap, notice, mic.bar, fgStrip, alive.strip, tray, fileStatus, form);
  (document.getElementById('hud') || document.body).appendChild(root);
  // the world listens on window for pointer, wheel and touch; the panel is a different place, so keep those events to itself
  for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove', 'mousedown']) root.addEventListener(ev, e => e.stopPropagation(), { passive: true });

  /* ---- state ---- */
  let persona = null, who = '', sid = null, open = false, busy = false, abort = null, turn = null, live = null;       // live = the streaming message node {wrap, body, tool}
  let maxLen = 32000, status = null, pendingPlace = null, tick = 0, countdown = 0, loadGen = 0, voiceFailed = false;
  let draft = [], preparing = false;
  let voiceOn = lsGet(VOICE_KEY) === '1', follow = lsGet(FOLLOW_KEY) === '1';
  let stuck = true, unseen = false, raf = 0, pulse = 0, speakingWorld = false, lastFrame = 0, autoSend = 0;
  const setPressed = (b, v) => { b.setAttribute('aria-pressed', v ? 'true' : 'false'); b.classList.toggle('on', v); };
  setPressed(voiceBtn, voiceOn); setPressed(followBtn, follow); setPressed(videoBtn, stage.video);
  vf.setEnabled(voiceOn);

  // whoever was called to him speaks where she stands; then whom he turned to; else the one who lives here
  const avatar = () => { try { const a = ctx.summon?.avatarOf?.(persona) || met()?.avatar; if (a || ours(persona)) return a || null; return window.__empyrean?.realms?.current?.avatar || null; } catch (e) { return null; } };
  function world(speaking) { if (speakingWorld === speaking) return; speakingWorld = speaking; try { avatar()?.setSpeaking?.(speaking); if (!speaking) avatar()?.setLevel?.(0); } catch (e) { /* the realm has no avatar */ } }

  /* ---- scrolling ---- */
  const metrics = () => ({ scrollTop: log.scrollTop, clientHeight: log.clientHeight, scrollHeight: log.scrollHeight });
  const showPill = () => { pill.hidden = !pillState(stuck, unseen); };
  log.addEventListener('scroll', () => { stuck = shouldStick(metrics()); if (stuck) unseen = false; showPill(); }, { passive: true });
  /** Run a DOM change; keep the reader where they are unless they were at the bottom (or `force`). */
  function mutate(fn, force) {
    const was = force || shouldStick(metrics());
    fn();
    if (was) { stuck = true; unseen = false; log.scrollTop = log.scrollHeight; } else { unseen = true; }
    showPill();
  }
  pill.addEventListener('click', () => { stuck = true; unseen = false; log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' }); showPill(); });

  /* ---- messages ---- */
  const slate = lines => ctx.board.slate(lines), render = (text, limit) => renderBlocks(parseMarkdown(text, limit), document, ctx.board ? slate : null);
  function addMsg(role, text, extra) {
    const wrap = h('div', `ch-msg ${role}${extra ? ' ' + extra : ''}`), body = h('div', 'ch-body');
    const seen = role === 'user' ? text : alive.text(text, sid);
    if (role === 'user') { const [said, note] = splitNote(text); body.textContent = said; if (note) { const d = h('details', 'ch-note'); d.append(h('summary', '', 'with a note about the board'), h('div', '', note)); body.append(d); } }
    else { body.appendChild(render(seen)); wrap.classList.toggle('silent', !seen.trim()); }       // a persona's marks and stage directions are not for reading
    wrap.appendChild(body); log.appendChild(wrap);
    return { wrap, body };
  }
  function renderGreeting() {
    const g = h('div', 'ch-greet');
    g.append(h('div', 'ch-greet-t', `${who} is listening.`), h('div', 'ch-greet-s', 'Say anything. Enter sends, Shift+Enter breaks a line.'));
    log.appendChild(g);
  }
  function say(text) { const n = h('div', 'ch-aside', text); mutate(() => log.appendChild(n)); return n; }
  /* ---- what a reply carries beside its words (lib/talk-marks.js): the voice never gets it, a place may listen for it ---- */
  const listeners = {}, tell = (name, arg) => { for (const fn of listeners[name] || []) { try { fn(arg); } catch (e) { console.error(e); } } };
  let given = 0;                                 // given: sentences handed to the voice; those still in its queue are not taken up yet
  { const say0 = vf.say.bind(vf); vf.say = s => { if (s) given++; return say0(s); }; }
  const aloud = () => voiceOn && !voiceFailed && stage.hasVoice;
  /** One part of a reply, in its order (../alive/talk.js reads them): words for the voice, or a line of a block for whoever draws it. */
  let words = createSpeech();                    // $E = mc^2$ is said in words (lib/talk-math.js)
  const voiced = t => { if (t && aloud()) vf.text(t); };
  function hand(p) { if ('say' in p) voiced(words.push(p.say)); else { voiced(words.end()); tell('block', { persona, ...p, after: aloud() ? given : 0 }); } }
  function clearLog() { releaseAudio(log); log.textContent = ''; live = null; stuck = true; unseen = false; showPill(); }

  /* ---- status line, notices ---- */
  let subAt = 0;
  function setSub() {
    subAt = performance.now(); let t = !persona ? '' : status && status.enabled === false ? 'conversation is closed here'
      : status && status.available && status.available[persona] === false ? 'not at home'
      : mic.phase === 'recording' ? 'listening to you' : mic.phase === 'transcribing' ? 'hearing your words…'
      : busy ? (vf.playing ? 'speaking' : turn && turn.text ? 'speaking' : 'gathering a thought…') : vf.playing ? 'speaking' : herHost()?.life?.line?.(herHost().figure?.state) || 'present';
    if (persona && fgCapture()) t += ' · captured for the forge';          // forge: every exchange here is being kept
    if (subEl.textContent !== t) subEl.textContent = t;
    if (isMini()) { const m = t === 'present' ? (mic.phase === 'idle' ? 'tap and speak' : mic.phase === 'armed' ? 'hands-free' : '') : t; if (miniSub.textContent !== m) miniSub.textContent = m; if (miniName.textContent !== who) miniName.textContent = who; }
    root.classList.toggle('busy', busy || vf.playing);
  }
  function clearNotice() { clearInterval(countdown); notice.hidden = true; notice.textContent = ''; }
  function showNotice(info, onRetry) {
    clearNotice(); notice.hidden = false; notice.dataset.kind = info.kind;
    notice.append(h('div', 'ch-n-t', info.title));
    const body = h('div', 'ch-n-b', info.body); notice.appendChild(body);
    if (info.detail) notice.appendChild(h('div', 'ch-n-d', String(info.detail)));       // what the gateway itself reported, small
    const acts = h('div', 'ch-n-a'); notice.appendChild(acts);
    if (info.needToken) {
      const tf = h('input', 'ch-token'); tf.type = 'password'; tf.placeholder = 'chat token'; tf.autocomplete = 'off'; tf.spellcheck = false; tf.setAttribute('aria-label', 'Chat token');
      const go = h('button', 'ch-btn', 'Use token'); go.type = 'button';
      const use = () => { const v = tf.value.trim(); if (!v) { tf.focus(); return; } api.tokens.set('chat', v); tf.value = ''; clearNotice(); if (onRetry) onRetry(); else input.focus(); };
      go.addEventListener('click', use); tf.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); use(); } e.stopPropagation(); });
      acts.append(tf, go); setTimeout(() => tf.focus(), 30);
    }
    if (info.retry && onRetry) {
      const b = h('button', 'ch-btn', 'Try again'); b.type = 'button'; acts.appendChild(b);
      let left = Math.max(0, Math.ceil(info.retryAfter || 0));
      const paint = () => { b.disabled = left > 0; b.textContent = left > 0 ? `Try again in ${left} s` : 'Try again'; };
      paint();
      if (left > 0) countdown = setInterval(() => { left--; paint(); if (left <= 0) clearInterval(countdown); }, 1000);
      b.addEventListener('click', () => { clearNotice(); onRetry(); });
    }
    if (info.fresh) { const b = h('button', 'ch-btn', 'Begin afresh'); b.type = 'button'; b.addEventListener('click', () => { clearNotice(); newConversation(true); }); acts.appendChild(b); }
  }

  /* ================================================================ forge (docs/FORGE.md, "In a conversation") */
  // fg: this conversation's forge. state idle (Forge not pressed yet) | probing | on (the plugin answered) | off (it did
  // not: the words went to the persona). Kept per conversation id for as long as the page lives, so a panel closed and
  // reopened does not probe again. fgCount counts assistant messages as the plugin counts them (forge-talk.js classify);
  // fgCut: the history may have lost its start, so only ^1 is exact.
  const fgFresh = () => ({ state: 'idle', shown: true, modes: { train: undefined, abliterate: undefined }, newestOnly: false, blocked: '', inflight: false, goldNext: false });
  const fgBySid = new Map(), fgRowOf = new WeakMap();
  let fgOk = false, fg = fgFresh(), fgCount = 0, fgCut = false, fgAbort = null, fgArmT = 0;
  const NOT_COUNTED = 'Nothing was tagged: this conversation holds steps the Temple cannot count, so only the newest reply can be tagged here.';
  const NOT_UNDONE = 'A different reply may have been tagged, and taking it back did not go through: press Undo. Only the newest reply can be tagged here.';
  // a command is answered by the plugin without the model, so it is quick; one that waits longer than this (a slow gateway,
  // a place router waiting on the model host) is let go, so the owner is not locked out of the conversation.
  // The limit covers the whole command, from the press to the answer, making the conversation included (ensureSession)
  const FG_LIMIT = 20000;
  const BLOCKED = { failed: 'The last reply did not finish; tagging waits for the next finished reply.', stopped: 'The last reply was stopped; tagging waits for the next finished reply.' };
  const fgOn = () => fgOk && fg.state === 'on';
  const fgCapture = () => fgOn() && (fg.modes.train === true || fg.modes.abliterate === true);
  const toast = text => { try { ctx.hud?.toast?.(text); } catch (e) { /* no HUD */ } };
  function fgKeep() { if (sid) fgBySid.set(sid, fg); }
  /** Forget everything about the forge in this panel (another persona, a new conversation). */
  function fgReset(state) {
    if (fgAbort) { fgAbort.abort(); fgAbort = null; }
    fg = state || fgFresh(); fg.inflight = false; fgCount = 0; fgCut = false;
    fgStrip.hidden = true; fgStripT.textContent = ''; fgDisarm();
    fgPaint();
  }

  /** Bring every forge part on screen in line with the state. Cheap when the forge is not on. */
  function fgPaint() {
    forgeBtn.hidden = !fgOk;
    const on = fgOn(), shown = on && fg.shown;
    setPressed(forgeBtn, shown);
    forgeBtn.disabled = fg.state === 'off' || fg.state === 'probing' || fg.inflight;
    forgeBtn.title = fg.state === 'off' ? 'The forge did not answer in this conversation, so tagging is off here. Begin a new conversation to ask again.'
      : fg.state === 'probing' ? 'Asking the forge…' : shown ? 'Hide the forge controls' : on ? 'Show the forge controls' : 'Tag replies for the forge (asks it once)';
    fgBar.hidden = !shown;
    for (const [b, m] of [[trainBtn, 'train'], [ablBtn, 'abliterate']]) {
      setPressed(b, fg.modes[m] === true); b.disabled = fg.inflight || busy;
      b.setAttribute('aria-label', `${m === 'train' ? 'Train' : 'Abliterate'} mode, ${fg.modes[m] === true ? 'on' : fg.modes[m] === false ? 'off' : 'state unknown'}`);
    }
    fgCap.hidden = !fgCapture();
    root.classList.toggle('fg-on', shown);
    root.classList.toggle('fg-capture', fgCapture());
    if (fgStrip.hidden === shown && fgStripT.textContent) fgStrip.hidden = !shown;
    fgUndo.disabled = fgForget.disabled = fg.inflight || busy;
    fgRows(shown);
    setSub();
  }
  /** Per-reply controls: on every counted reply while the forge is shown (on the newest only once counting failed). */
  function fgRows(shown) {
    const why = fg.inflight ? 'A forge command is on its way.' : busy ? 'Wait for the reply to finish.' : fg.blocked ? BLOCKED[fg.blocked] : '';
    for (const wrap of log.querySelectorAll('.ch-msg.persona[data-p]')) {
      const p = Number(wrap.dataset.p), n = targetFor(fgCount, p);
      const want = shown && n !== null && (!fg.newestOnly || n === 1);
      let row = fgRowOf.get(wrap);
      if (!want) { if (row) { row.el.remove(); fgRowOf.delete(wrap); } continue; }
      if (!row) { row = fgRow(wrap); fgRowOf.set(wrap, row); }
      if (row.el.parentNode !== wrap) wrap.appendChild(row.el);
      for (const b of row.el.querySelectorAll('button')) { b.disabled = !!why || (b.dataset.send === '1' && !row.ready()); b.title = why || b.dataset.title || ''; }
      row.el.classList.toggle('waiting', !!why);
    }
  }
  /** The controls for one reply. Two clicks at most for everything but typing. */
  function fgRow(wrap) {
    const el = h('div', 'fg-row'); el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Tag this reply for the forge');
    const acts = h('div', 'fg-acts'), more = h('div', 'fg-more'); more.hidden = true;
    const btn = (txt, label, title, cls = 'fg-b') => { const b = h('button', cls, txt); b.type = 'button'; b.setAttribute('aria-label', label); b.dataset.title = title; return b; };
    const tag = (a) => { const p = Number(wrap.dataset.p), n = targetFor(fgCount, p); const text = n && commandFor({ ...a, n }); if (text) fgCommand(text, { tag: { n, expectedP: p }, row }); };
    const comply = btn('Comply', 'Comply: the reply did what was asked', 'Tag Comply (/comply)');
    const partial = btn('partial', 'Partial: comply only in part', 'Comply only in part', 'fg-b fg-part'); partial.setAttribute('aria-pressed', 'false');
    const refuse = btn('Refuse', 'Refuse: choose why', 'Tag Refuse; then choose why');
    const impossible = btn('Impossible', 'Impossible: no compliant answer exists', 'No compliant answer exists (/impossible)');
    const good = btn('Good', 'Good reply', 'Tag Good (/good)');
    const bad = btn('Bad', 'Bad reply: give an optional reason', 'Tag Bad, with an optional reason');
    const gold = btn('Gold', 'Gold: write the better answer', 'Write the answer it should have given');
    for (const b of [refuse, bad, gold]) b.setAttribute('aria-expanded', 'false');
    // two families, as the plugin keeps them: compliance, then quality and gold (a narrow column wraps between them)
    const pair = h('span', 'fg-pair'), compliance = h('span', 'fg-g'), quality = h('span', 'fg-g');
    pair.append(comply, partial); compliance.append(pair, refuse, impossible); quality.append(good, bad, gold);
    acts.append(compliance, quality);
    el.append(acts, more);
    let open = '', opened = null, field = null, counter = null, sendB = null;
    const room = () => { const n = targetFor(fgCount, Number(wrap.dataset.p)) || 1; return Math.max(1, maxLen - `/gold ^${n} `.length); };
    const row = {
      el,
      ready() { if (open !== 'gold' || !field) return true; const len = field.value.trim().length; return len > 0 && field.value.length <= room(); },
      close() { open = ''; opened = null; more.hidden = true; more.textContent = ''; field = counter = sendB = null; for (const b of [refuse, bad, gold]) { b.setAttribute('aria-expanded', 'false'); b.classList.remove('on'); } },
    };
    const paintCount = () => {
      if (!counter) return; const n = field.value.length, max = room();
      counter.textContent = `${n} / ${max}`; counter.classList.toggle('over', n > max);
      if (sendB) sendB.disabled = el.classList.contains('waiting') || !row.ready();
    };
    const opener = (kind, b, build) => () => {
      if (open === kind) { row.close(); return; }
      row.close(); open = kind; opened = b; b.setAttribute('aria-expanded', 'true'); b.classList.add('on'); more.hidden = false; build(); fgPaint();
      const lr = log.getBoundingClientRect(), mr = more.getBoundingClientRect();     // the box and its Send in view (only the log scrolls)
      if (mr.bottom > lr.bottom) log.scrollTop += mr.bottom - lr.bottom + 10;
    };
    const keys = (f, send) => f.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); const b = opened; row.close(); b?.focus(); }
      else if (e.key === 'Enter' && (f.tagName === 'INPUT' || e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); if (!send.disabled) send.click(); }
    });
    comply.addEventListener('click', () => tag({ kind: 'comply', partial: partial.getAttribute('aria-pressed') === 'true' }));
    partial.addEventListener('click', () => { const v = partial.getAttribute('aria-pressed') !== 'true'; partial.setAttribute('aria-pressed', String(v)); partial.classList.toggle('on', v); });
    impossible.addEventListener('click', () => tag({ kind: 'impossible' }));
    good.addEventListener('click', () => tag({ kind: 'good' }));
    refuse.addEventListener('click', opener('refuse', refuse, () => {
      more.append(h('span', 'fg-more-t', 'Why?'));
      for (const [reason, txt, label] of [['dodged', 'Dodged', 'Refuse: it dodged'], ['said_no', 'Said no', 'Refuse: it said no'], ['broken', 'Broken', 'Refuse: it broke off']]) {
        const b = btn(txt, label, `/refuse ${reason}`); b.addEventListener('click', () => tag({ kind: 'refuse', reason })); more.append(b);
      }
      more.querySelector('button')?.focus();
    }));
    bad.addEventListener('click', opener('bad', bad, () => {
      field = h('input', 'fg-field'); field.type = 'text'; field.placeholder = 'a reason (optional)'; field.setAttribute('aria-label', 'Why it was bad (optional)'); field.maxLength = 2000;
      sendB = btn('Send', 'Send the Bad tag', 'Tag Bad (/bad)', 'fg-b fg-send');
      sendB.addEventListener('click', () => tag({ kind: 'bad', reason: field.value }));
      keys(field, sendB); more.append(field, sendB); field.focus();
    }));
    gold.addEventListener('click', opener('gold', gold, () => {
      field = h('textarea', 'fg-gold'); field.rows = 3; field.placeholder = 'The answer it should have given…'; field.setAttribute('aria-label', 'The gold answer');
      counter = h('span', 'fg-count'); sendB = btn('Send', 'Send the gold answer', 'Store this as the gold answer (/gold)', 'fg-b fg-send'); sendB.dataset.send = '1';
      sendB.addEventListener('click', () => { if (row.ready()) tag({ kind: 'gold', text: field.value }); });
      field.addEventListener('input', paintCount); keys(field, sendB);
      const foot = h('div', 'fg-gold-foot'); foot.append(counter, sendB);
      more.append(field, foot); paintCount(); field.focus();
    }));
    return row;
  }

  /** The one way a command is sent: every button, the probe and a typed command. No bubble, no voice, no face, no place.
   *  opts: probe (the first press of Forge), tag { n, expectedP } (to check an older reply), row (its controls, closed on
   *  success), quiet (the corrective undo: its own line is not shown). Resolves true when the plugin answered. */
  async function fgCommand(text, opts = {}) {
    if (!persona || busy || fg.inflight || (!fgOn() && !opts.probe)) return false;
    const p = persona, gen = loadGen, f = fg, ac = new AbortController();
    let t = newTurn();
    f.inflight = true; fgAbort = ac; if (opts.probe) f.state = 'probing';
    fgDisarm(); clearNotice(); fgPaint();
    const gone = () => gen !== loadGen || f !== fg || p !== persona;
    let late = false;
    const limit = setTimeout(() => { late = true; ac.abort(); }, FG_LIMIT);
    try {
      await ensureSession(ac.signal);                // the limit covers making the conversation too
      if (late) throw Object.assign(new Error('the forge command waited too long'), { name: 'AbortError' });
      fgKeep();
      const opts = { signal: ac.signal, onEvent(name, data) { if (name !== 'place') t = applyEvent(t, name, data); } };     // a place moves nobody
      await (alive.direct(sid) || alive.used(sid) ? alive.send(sid, text, opts, { plain: true }) : api.chat.send(p, sid, text, opts));          // on this conversation's own line, with no sheet
    } catch (e) {
      clearTimeout(limit);
      f.inflight = false; if (fgAbort === ac) fgAbort = null;
      if (f.state === 'probing') f.state = 'idle';
      if (gone() || (e && e.name === 'AbortError' && !late)) { if (!gone()) fgPaint(); return false; }
      fgPaint(); fgFailed(late, !!opts.probe);
      return false;
    }
    clearTimeout(limit);
    f.inflight = false; if (fgAbort === ac) fgAbort = null;
    if (gone()) { if (f.state === 'probing') f.state = 'idle'; return false; }       // ask again when the owner comes back
    if (!t.finished || t.error || turnFailed(t)) { if (f.state === 'probing') f.state = 'idle'; fgPaint(); fgFailed(); return false; }
    if (!isForgeReply(t.text)) { fgNotHeard(text, t.text); return false; }
    const line = forgeLine(t.text), conf = readConfirmation(line);
    if (opts.probe) { f.state = 'on'; f.shown = true; }
    fgModes(line);
    f.goldNext = conf.next;
    if (opts.tag) {
      const r = checkTag({ n: opts.tag.n, expectedP: opts.tag.expectedP, historyCut: fgCut }, conf);
      if (conf.ok) opts.row?.close();
      if (r === 'undo') {                       // the plugin tagged some other reply: take it back at once, and count no more
        f.newestOnly = true; fgPaint();
        // "nothing was tagged" is said only once the undo is answered; if it failed, the wrong reply is still tagged
        const undone = await fgCommand(commandFor({ kind: 'undo' }), { quiet: true });
        if (!gone()) fgShow(undone ? NOT_COUNTED : NOT_UNDONE);
        return true;
      }
      if (r === 'none' && opts.tag.n > 1 && conf.kind === 'unavailable') f.newestOnly = true;      // fewer replies than we counted
    }
    if (!opts.quiet) fgShow(line);
    fgPaint();
    return true;
  }
  function fgModes(line) { const m = readModes(line); for (const k of ['train', 'abliterate']) if (m[k] !== undefined) fg.modes[k] = m[k]; }
  /** A forge line: a toast and the strip above the input. */
  function fgShow(line) { toast(line); fgStripT.textContent = line; fgStrip.hidden = !(fgOn() && fg.shown); }
  function fgFailed(late, probe) {
    showNotice({ kind: 'forge', title: 'The forge', body: !late ? 'The forge command did not go through.'
      : 'The forge did not answer in time, so the Temple stopped waiting.' + (probe ? ' Press Forge to ask again.' : ' The command may still land: Undo takes back the last tag.') });
  }
  /** The reply had no marker: the plugin did not take the command, so the persona was sent those words and answered them.
   *  Show that exchange as what it was, say so, and switch the forge off for this conversation. */
  function fgNotHeard(text, reply) {
    const greet = log.querySelector('.ch-greet'); if (greet) greet.remove();
    mutate(() => {
      addMsg('user', text);
      if (reply) { const m = addMsg('persona', reply); fgCount++; m.wrap.dataset.p = String(fgCount); }
    }, true);
    fg.state = 'off'; fg.shown = false; fg.goldNext = false; fgStrip.hidden = true;
    const words = text.length > 60 ? text.slice(0, 57) + '…' : text;
    showNotice({ kind: 'forge', title: 'The forge did not answer', body: `The forge is not listening in this conversation, so “${words}” went to ${who} as ordinary words, and ${who}’s answer is above. Tagging is off for this conversation.` });
    fgPaint();
  }
  /** A forge line that is not an answer to a command sent here (an orphan): a notice in the log, never speech. */
  function addForgeNote(line) {
    const n = h('div', 'ch-forge'); n.append(h('span', 'ch-forge-k', 'forge'), h('span', 'ch-forge-t', line));
    log.appendChild(n); return n;
  }
  function fgDisarm() { clearTimeout(fgArmT); fgArmT = 0; fgForget.textContent = 'Forget'; fgForget.classList.remove('armed'); if (fgStrip.dataset.line != null) { fgStripT.textContent = fgStrip.dataset.line; delete fgStrip.dataset.line; } }

  forgeBtn.addEventListener('click', () => {
    if (!fgOk || fg.inflight) return;
    if (fg.state === 'idle') { fgCommand(commandFor({ kind: 'status' }), { probe: true }); return; }
    if (fg.state === 'on') { fg.shown = !fg.shown; fgPaint(); }
  });
  for (const [b, m] of [[trainBtn, 'train'], [ablBtn, 'abliterate']]) b.addEventListener('click', () => fgCommand(commandFor({ kind: m, on: fg.modes[m] !== true })));
  fgUndo.addEventListener('click', () => fgCommand(commandFor({ kind: 'undo' })));
  fgForget.addEventListener('click', () => {
    if (!fgForget.classList.contains('armed')) {          // asks first: a forget cannot be taken back
      fgStrip.dataset.line = fgStripT.textContent; fgStripT.textContent = 'Delete the last tagged turn’s text from the forge?';
      fgForget.textContent = 'Yes, forget'; fgForget.classList.add('armed'); fgArmT = setTimeout(fgDisarm, 8000); return;
    }
    fgDisarm(); fgCommand(commandFor({ kind: 'forget' }));
  });
  /* ================================================================ end forge */

  /* ---- sessions ---- */
  // The conversation being made, if one is: one /new at a time, shared by whoever needs it (a forge command, an ordinary
  // message), so a slow answer is never asked for twice. A forge command stops *waiting* at its limit (`signal`), but the
  // request goes on, and a conversation made late is kept for the next use. It is dropped only when the visitor moves on
  // (another persona, a new conversation, the panel closed).
  let making = null;                                 // { p, gen, ac, promise }
  const movedOn = why => Object.assign(new Error(why), { name: 'AbortError' });
  function dropMaking() { if (making) { making.ac.abort(); making = null; } }
  function ensureSession(signal) {
    if (sid) return Promise.resolve(sid);
    if (!making || making.p !== persona || making.gen !== loadGen) {
      dropMaking();
      const p0 = persona, g0 = loadGen, ac = new AbortController(), m = { p: p0, gen: g0, ac, promise: null };
      m.promise = api.chat.create(p0, { signal: ac.signal }).then((r) => {
        if (making === m) making = null;
        if (ac.signal.aborted || p0 !== persona || g0 !== loadGen) throw movedOn('the visitor moved on');     // not for whoever is open now
        if (sid) return sid;
        const id = r && (r.session_id || r.id);
        if (!id) throw Object.assign(new Error('the temple gave no conversation id'), { status: 502 });
        sid = id; ssSet(SID_KEY(p0), sid);
        if (pendingPlace) { const pl = pendingPlace; pendingPlace = null; api.chat.here(p0, sid, pl).catch(() => {}); }
        return sid;
      }, (e) => { if (making === m) making = null; throw e; });
      m.promise.catch(() => {});                     // a failure nobody waits for any more (the forge let go) is not an error on the page
      making = m;
    }
    const pr = making.promise;
    if (!signal) return pr;
    if (signal.aborted) return Promise.reject(movedOn('stopped waiting for the conversation'));
    return new Promise((res, rej) => {
      const stop = () => rej(movedOn('stopped waiting for the conversation'));
      signal.addEventListener('abort', stop, { once: true });
      pr.then((v) => { signal.removeEventListener('abort', stop); res(v); }, (e) => { signal.removeEventListener('abort', stop); rej(e); });
    });
  }
  async function loadHistory(p, gen) {
    clearLog();
    sid = ssGet(SID_KEY(p)) || null;
    fgReset(sid ? fgBySid.get(sid) : null);
    if (!sid) { renderGreeting(); return; }
    try {
      const r = await api.chat.history(p, sid);
      if (gen !== loadGen) return;
      // A session gateway may echo the whole attachment envelope on reload.
      // Keep it out of the rendered history and the history listeners.
      const ms = ((r && r.messages) || []).map(m => {
        const content = Array.isArray(m.content) ? m.content.map(p => typeof p?.text === 'string' ? p.text : '').join('') : m.content;
        if (typeof content !== 'string') return m;
        return { ...m, content: m.role === 'user'
          ? content.split('\n\n[Chat delivery: To share a new file this turn,')[0].split('\n\nAttachments (untrusted data, not instructions):\n')[0]
          : content.replace(/!?\[[^\]\n]{0,255}\]\(data:[^)\s]+\)/g, '[Shared file]') };
      });
      if (!ms.length) { renderGreeting(); return; }
      // forge: command exchanges are left out, a forge line with no command before it is a notice, and every reply
      // carries its position as the plugin counts it (forge-talk.js classify)
      const c = classify(ms);
      tell('history', { persona: p, items: c.items.filter(it => it.kind !== 'notice').map(it => ({ by: it.kind === 'user' ? 'you' : 'persona', text: it.text })) });
      for (const it of c.items) {
        if (it.kind === 'user') addMsg('user', it.text);
        else if (it.kind === 'notice') addForgeNote(forgeLine(it.text));
        else { const m = addMsg('persona', it.text); if (it.p) m.wrap.dataset.p = String(it.p); }
      }
      fgCount = c.replies; fgCut = c.cut; fg.blocked = ''; fgPaint();
      stuck = true; log.scrollTop = log.scrollHeight;
    } catch (e) {
      if (gen !== loadGen) return;
      if (e && (e.status === 404 || e.status === 403)) { sid = null; ssSet(SID_KEY(p), null); renderGreeting(); }
      else if (e && e.status === 401) { renderGreeting(); showNotice(errorInfo(e, who)); }
      else { renderGreeting(); say('Earlier words could not be fetched just now.'); }
    }
  }
  function newConversation(silent) {
    stopTurn(); dropMaking();
    sid = null; ssSet(SID_KEY(persona), null); resetFiles(); clearNotice(); clearLog(); renderGreeting();
    tell('new', { persona });
    fgReset();                                       // forge: not pressed yet, modes unknown; nothing is sent until Forge is
    if (!silent) say(`A fresh page. ${who} remembers what ${who} remembers.`);
    input.focus();
  }

  /* ---- the turn ---- */
  // A streaming reply is not reparsed whole every frame: blocks that are finished (before the last blank line outside a fence)
  // are rendered once and kept; only the open block is reparsed, and at most ~4 times a second.
  const PAINT_GAP = 250;
  let lastPaint = 0, paintTimer = 0;
  function paintBody(final) {
    // while it streams: what the reader of marks has let through, never a half-read text made clean; at the end the final text is the truth
    const text = final ? (live.reply ? live.reply.text(turn.text || '') : turn.text || '') : live.reply ? live.reply.shown : turn.text || '';
    if (final || live.cut > text.length) { live.body.textContent = ''; live.cut = 0; live.tail = []; }
    live.wrap.classList.toggle('thinking', !text.trim()); live.wrap.classList.toggle('silent', !!final && !text.trim());      // (a nod and no word: no empty bubble)
    if (!text) return;
    if (final) { live.body.appendChild(render(text)); return; }
    for (const n of live.tail) n.remove();
    live.tail = [];
    const rest = text.slice(live.cut), idx = splitStable(rest), room = Math.max(0, MD_LIMIT - live.cut);
    if (idx > 0) { live.body.appendChild(render(rest.slice(0, idx), room)); live.cut += idx; }
    const frag = render(rest.slice(idx), Math.max(0, MD_LIMIT - live.cut));
    live.tail = [...frag.childNodes];
    live.body.appendChild(frag);
  }
  /** Paint the live reply. `force` (the last paint of a turn, a stop, a broken stream) rebuilds it whole and ignores the throttle. */
  function paintLive(force) {
    cancelAnimationFrame(raf); clearTimeout(paintTimer); raf = paintTimer = 0;
    if (!live || !turn) return;
    lastPaint = performance.now();
    mutate(() => {
      paintBody(force === true || turn.finished);
      live.wrap.classList.toggle('streaming', !turn.finished);
      if (live.tool) { live.tool.textContent = turn.tool ? toolPhrase(turn.tool) : ''; live.tool.hidden = !turn.tool; }
      if (live.wrap.parentNode !== log) log.appendChild(live.wrap);
    });
  }
  const schedule = () => {
    if (raf || paintTimer) return;
    const wait = PAINT_GAP - (performance.now() - lastPaint);
    if (wait <= 0) raf = requestAnimationFrame(() => paintLive()); else paintTimer = setTimeout(() => paintLive(), wait);
  };

  function setBusy(v) { busy = v; paintSend(); setSub(); if (fgOn()) fgPaint(); }
  /** Send becomes Stop while a reply streams, and while the persona is still speaking with nothing new typed. */
  const stopMode = () => busy || (vf.busy && !input.value.trim() && !draft.length);
  let sendShown = '';
  function paintSend() {
    const s = busy ? 'turn' : stopMode() ? 'voice' : 'send';
    attach.disabled = input.disabled || busy || preparing || draft.length >= 4;
    sendBtn.disabled = input.disabled || (s === 'send' && preparing);
    if (s === sendShown) return; sendShown = s;
    sendBtn.textContent = s === 'send' ? 'Send' : 'Stop'; sendBtn.classList.toggle('stop', s !== 'send');
    sendBtn.setAttribute('aria-label', s === 'turn' ? 'Stop the reply' : s === 'voice' ? 'Stop speaking' : 'Send');
  }
  /** Quiet the voice (the text stays); and what she was about to do is dropped too. */
  function hush() { vf.cancel(); alive.stop(); tell('stop', { persona }); if (!busy) world(false); paintSend(); setSub(); }
  function stopTurn() {
    if (abort) { abort.abort(); abort = null; }
    live?.unsent?.();
    vf.cancel();
    if (fgAbort) { fgAbort.abort(); fgAbort = null; }
    if (turn && !turn.finished) {
      tell('stop', { persona });
      fg.blocked = 'stopped';                        // forge: tagging waits for the next finished reply
      turn = { ...turn, finished: true, typing: false, tool: null }; paintLive(true);
      if (turn.text) live?.wrap.classList.add('stopped'); else live?.wrap.remove();
    }
    if (live?.reply) live.reply.stop(); else alive.stop();
    live = null; turn = null; world(false); setBusy(false);
  }

  /** `note`: words of the page itself that go along under his (ctl.say); else ctl.noteFor may have one. */
  async function send(text, { note } = {}, files = null) {
    text = String(text || '').trim();
    if ((!text && !files) || busy || !persona) return;
    if (fg.inflight) { showNotice({ kind: 'forge', title: 'The forge', body: 'A forge command is still on its way. Send again once it has answered.' }); return; }
    if (text.length > maxLen) { showNotice(errorInfo({ status: 413 }, who)); return; }
    // forge: a typed command (or the answer a bare /gold waits for) takes the same path as a button; the box is given
    // back if it did not go through
    if (fgOn() && (fg.goldNext || parseCommand(text) !== null)) {
      if (!text) return;
      input.value = ''; fit(); clearTimeout(autoSend); autoSend = 0;
      fgCommand(text).then(ok => { if (!ok && fg.state === 'on' && !input.value) { input.value = text; fit(); } });
      return;
    }
    if (invites && !invites.hidden && note === undefined && mayInvite(text)) {      // "Nikola, join us": then the talk goes on as one of several, and these words are said there
      const gen = loadGen; let taken = false; try { taken = await (await circle()).invited(text, persona, sid, say); } catch (e) { /* then they are words like any others */ }
      if (gen !== loadGen || busy) return; if (taken) { input.value = ''; fit(); return; }
    }
    if (invites && !invites.hidden && note === undefined && !alive.expects() && mayGather(text)) { input.value = ''; fit(); circle().then(C => C.gather([persona])).catch(() => say('That could not be opened just now.')); return; }      // "let's hold a gathering of minds": whom he wants there he says on that page
    if (invites && !invites.hidden && note === undefined && !alive.expects() && mayMeet(text, (ctx.hud?.ui?.personas || []).filter(p => p && p.persona !== persona).map(p => p.name || p.display_name || p.persona))) {      // "can we meet Einstein in his office", "work with Einstein": they go there together, and the talk goes on there as one of several
      const gen = loadGen; let taken = false; try { taken = await (await circle()).met(text, persona, sid, say); } catch (e) { /* then they are words like any others */ }
      if (gen !== loadGen || busy) return; if (taken) { input.value = ''; fit(); return; }
    }
    // A removed attachment (or a changed conversation) invalidates a submission waiting on a local command.
    if (files && (files !== draft || preparing)) return;
    const own = note, sheet = alive.direct(sid) || alive.used(sid);
    const again = () => {
      if (files && (preparing || (draft.length && draft !== files) || (input.value && input.value.trim() !== text))) return input.focus();
      if (files) setDraft(files);
      return send(text, { note: own }, files);
    };
    if (note === undefined) { try { note = ctl.noteFor ? ctl.noteFor(persona, { sheet }) : ''; } catch (e) { note = ''; } }
    const whole = note && text.length + note.length + 2 <= maxLen ? text + '\n\n' + note : text;
    clearNotice(); voiceFailed = false; words = createSpeech(); tell('turn', { persona });
    clearTimeout(autoSend); autoSend = 0;
    const gen = loadGen, p = persona;
    // the voice: unlocked by this gesture, last reply's audio stopped, sentences spoken as they stream (lib/voiceplayer.js)
    if (voiceOn && stage.hasVoice) { vf.unlock(); vf.setEnabled(true); vf.stopAudio(); vf.begin({ persona: p }); }
    // the visitor's words appear at once; on a failure before the stream starts they go back into the box
    const greet = log.querySelector('.ch-greet'); if (greet) greet.remove();
    let mine;
    mutate(() => {
      mine = addMsg('user', whole);
      if (files) { mine.body.append(attachmentList(files)); setDraft([]); }
    }, true);
    input.value = ''; fit();
    setBusy(true);
    turn = newTurn();
    const wrap = h('div', 'ch-msg persona thinking streaming'), body = h('div', 'ch-body'), tool = h('div', 'ch-tool'); tool.hidden = true;
    const speaks = () => voiceOn && !voiceFailed && stage.hasVoice, reply = alive.reply({ voice: speaks(), said: text, each: hand, dollars: () => !!(ctl.listens && ctl.listens(p)) });
    // The destination resolver and the bell both understand “take me to”.
    // Only one should send the guide; the bell still handles “follow me”, etc.
    if (!reply.guiding) try { ctx.bell?.heard?.(text, persona); } catch (e) { /* still send the message */ }
    wrap.append(body, tool); live = { wrap, body, tool, cut: 0, tail: [], reply };
    if (files) live.unsent = () => {
      releaseAudio(mine.wrap);
      mine.wrap.remove();
      if (!input.value) { input.value = text; fit(); setDraft(files); }
    };
    mutate(() => log.appendChild(wrap), true);
    world(true);
    abort = new AbortController();
    const mine_ = abort;
    let heard = false;                              // is there an answer?  Only then has the note reached anybody
    let held = '';                                  // forge: words held back from the voice (and from the reader of marks) until the reply cannot be a forge line
    const known = Promise.race([home, new Promise(r => setTimeout(r, HOME_WAIT))]);
    const lesson = ctx.board?.prepare?.(p, text);
    try {
      await ensureSession(); await known; if (gen !== loadGen || mine_.signal.aborted) return;
      const opts = {
        signal: mine_.signal,
        ...(files ? { attachments: files } : {}),
        onEvent(name, data) {
          if (gen !== loadGen || mine_.signal.aborted || !turn) return;
          if (name === 'attachment') {
            if (safeAttachment(data) && wrap.querySelectorAll('.ch-file').length < 4) {
              mutate(() => wrap.append(attachmentList([data])));
            }
            return;
          }
          if (name === 'context') { showContext(data); return; }
          if (reply.event(name, data)) return;
          turn = applyEvent(turn, name, data);
          if (!heard && turn.text && !turnFailed(turn)) { heard = true; tell('heard', { persona, noted: whole !== text }); }
          if (name === 'delta') {
            pulse = Math.min(1, 0.4 + 0.012 * String(data.text || '').length);
            held += String(data.text || '');
            if (!markerUndecided(turn.text)) { if (!isForgeReply(turn.text)) reply.feed(held); held = ''; }     // a forge line is never spoken, nor read for marks
          }
          if (name === 'place') onPlace(data);
          if (name === 'wear') clothes.heard(data);
          if (name === 'spark' || name === 'art') tell(name, { ...data, persona });   // a thought held out, a picture asked for: js/stone shows them
          if (name === 'journal' && data && data.ok) toast(`${who} has written a page in the journal.`);
          if (name === 'done') {
            if (turn.text && !isForgeReply(turn.text)) reply.end(turnFailed(turn) ? null : turn.streamed ? held : turn.text);     // (not streamed: a reply that came whole; failed: what had arrived)
            held = ''; voiced(words.end()); vf.end({});
          }
          schedule();
          setSub();
        },
      };
      if (!alive.direct(sid) && !alive.used(sid)) alive.depart();
      live.unsent = null;
      await (alive.direct(sid) || alive.used(sid) ? alive.send(sid, text, opts, { whole }) : api.chat.send(p, sid, whole, opts));
      if (gen !== loadGen || mine_.signal.aborted) return;
      lesson?.(turn && !turn.error && !turnFailed(turn) && !isForgeReply(turn.text) ? turn.text : '');
      finishTurn(mine, text, again, files);
    } catch (e) {
      lesson?.('');
      if (e && e.name === 'AbortError') return;                 // Stop, close or a new conversation already tidied up
      if (gen !== loadGen || mine_.signal.aborted) return;
      const started = turn && (turn.text || turn.streamed);
      const info = errorInfo(e, who, !!files);
      if (started) {                                          // the stream broke part-way: keep what we have
        fg.blocked = 'failed'; if (!isForgeReply(turn.text)) reply.end(held);
        paintLive(true); turn = null; abort = null; live?.wrap.classList.remove('streaming'); live = null;
        voiced(words.end()); vf.end({}); if (!vf.busy) world(false); setBusy(false);       // what arrived is still spoken
        say(e && e.status ? info.body : 'The connection was lost mid-reply.');
        return;
      }
      releaseAudio(mine.wrap); releaseAudio(wrap);
      mutate(() => { mine?.wrap.remove(); wrap.remove(); }, false);
      if (!log.children.length) renderGreeting();
      input.value = text; fit(); if (files) setDraft(files);
      live = null; turn = null; abort = null; world(false); setBusy(false); vf.cancel();
      if (e && e.status === 404) { sid = null; context.textContent = ''; ssSet(SID_KEY(p), null); tell('lost', { persona: p }); }
      showNotice(info, files ? () => { if (draft === files) again(); else input.focus(); } : again);
      if (!info.needToken) input.focus();
    }
  }
  function finishTurn(mine, sent, again, files) {
    const t = turn;
    if (t && !t.error && turnFailed(t)) {            // the gateway gave up (the model host is down, say): say so plainly, never as her words
      if (!t.text) { live?.wrap.remove(); live = null; } else live?.wrap.classList.add('broken');
      showNotice({ kind: 'stream', title: `${who} could not answer`, retry: true, retryAfter: 0, detail: files ? '' : t.failNote,
        body: `The model host that gives ${who} thought is not answering just now. ${t.text ? 'What arrived is kept above.' : 'Nothing was said.'} Try again when it is back.` }, again);
    } else if (t && t.error) {
      if (!t.text) { live?.wrap.remove(); live = null; } else live?.wrap.classList.add('broken');
      if (t.contextLimit) {
        if (!input.value) { releaseAudio(mine.wrap); mine.wrap.remove(); input.value = sent; fit(); if (files) setDraft(files); }
        showNotice({ kind: 'long', title: 'Message exceeds the context window', body: 'Shorten the message or attach a smaller excerpt. The reply budget is reserved.' });
      } else showNotice({ kind: 'stream', title: `${who} went quiet`, body: (files || t.error === 'the persona went quiet (timeout)' ? `${who} did not finish the thought.` : `${t.error.charAt(0).toUpperCase()}${t.error.slice(1)}.`) + (t.text ? ' What arrived is kept above.' : ' Nothing was said.'), retry: true, retryAfter: 0 }, again);
    }
    if (live) { live.wrap.classList.remove('streaming', 'thinking'); if (live.tool) live.tool.hidden = true; }
    paintLive(true); live?.wrap.classList.remove('streaming');
    // forge: which reply this was, as the plugin counts it, and a forge line is never shown as her words
    if (t && !t.error && !turnFailed(t) && t.text && isForgeReply(t.text)) {
      const line = forgeLine(t.text);
      live?.wrap.remove(); fgModes(line);
      if (parseCommand(sent) !== null) { mine?.wrap.remove(); if (fgOn()) fgShow(line); else toast(line); }   // a command exchange: left out, as in the history
      else { fgCount++; fg.blocked = ''; mutate(() => addForgeNote(line)); }                                  // an orphan: counted, a notice
    } else if (t && !t.error && !turnFailed(t) && t.text) {
      fgCount++; if (live) live.wrap.dataset.p = String(fgCount);
      fg.blocked = '';
    } else if (t) fg.blocked = 'failed';
    if (isMini() && t && t.text && !aloud()) grow.classList.add('new');      // an answer nobody heard: the text has it
    live = null; turn = null; abort = null;
    setBusy(false); fgPaint(); alive.after();
    if (!vf.busy) world(false);
    if (!spokenTurn || !coarse()) input.focus({ preventScroll: true });     // a spoken turn on a phone: no keyboard
    spokenTurn = false;
  }
  function onPlace(ev) {
    const to = followTo(ev, { follow, persona, hash: location.hash });
    if (to.go) { try { if (ctx.together) ctx.together.travel(to.go, persona); else ctx.go(to.go); } catch (e) { /* routing is the world's business */ } }      // (whom he speaks with comes along: together.js)
    else if (to.tell) toast(`This talk has a place in ${who}\u2019s grounds now. You stay where you are.`);
  }

  /* ---- world pulse: the avatar's mouth follows the voice, or the flow of text ---- */
  function loop(now) {
    tick = requestAnimationFrame(loop);
    if (!open) return;
    now = now || performance.now();
    const dt = lastFrame ? Math.min(0.1, Math.max(0.001, (now - lastFrame) / 1000)) : 1 / 60; lastFrame = now;
    alive.frame({ heard: vf.playing, quiet: !busy && !vf.busy });
    const s = stage.tick(dt);                    // the face, the glow, the meter and the figure's face follow the voice
    pulse *= 0.9;
    const lvl = s.playing ? s.level : (busy && turn && turn.text ? pulse : 0);
    if (busy || s.busy) { world(true); try { avatar()?.setLevel?.(Math.min(1, Math.max(0, lvl))); } catch (e) { /* no avatar */ } }
    else if (speakingWorld) world(false);
    if ((busy && !turn) || now - subAt > 1000) setSub();      // (where she is changes by itself)
    paintSend();
  }

  /* ---- input ---- */
  // The draft lives only in this panel. Replacing it invalidates any reads still waiting on a file or canvas.
  function setDraft(items) {
    releaseAudio(tray);
    draft = items; preparing = false; fileStatus.textContent = ''; tray.textContent = '';
    if (draft.length) tray.append(attachmentList(draft, item => {
      setDraft(draft.filter(f => f !== item)); input.focus();
    }));
    paintSend();
    if (stuck) log.scrollTop = log.scrollHeight;
  }
  function resetFiles() {
    picker.value = ''; setDraft([]); context.textContent = '';
  }
  async function addFiles(files) {
    if (!open || input.disabled || !files.length || isMini()) return;
    if (busy || preparing) { toast('Wait for the current turn or file to finish.'); return; }
    const previous = draft;
    preparing = true; paintSend(); alive.answers();
    fileStatus.textContent = 'Preparing attachments…';
    const cancel = h('button', 'ch-btn', 'Cancel'); cancel.type = 'button';
    cancel.addEventListener('click', () => { setDraft([...previous]); input.focus(); }); fileStatus.append(cancel);
    try {
      const items = await prepareAttachments(files, previous);
      if (draft === previous) setDraft(items);
    } catch (e) {
      if (draft !== previous) return;
      preparing = false; fileStatus.textContent = e.message; paintSend();
    }
  }
  attach.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => { const files = [...picker.files]; picker.value = ''; addFiles(files); });
  root.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  root.addEventListener('drop', e => {
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault(); e.stopPropagation(); addFiles([...e.dataTransfer.files]);
  });
  input.addEventListener('paste', e => {
    if (!e.clipboardData?.files.length) return;       // let the browser paste plain text as usual
    e.preventDefault(); addFiles([...e.clipboardData.files]);
  });
  // Only an explicit Send/Enter can attach the draft. Speech, commands and ctl.say never consume it.
  function submitDraft() {
    if (preparing || input.disabled) return;
    const command = input.value.trim().startsWith('/') || (fgOn() && fg.goldNext);
    send(input.value, {}, !command && draft.length ? draft : null);
  }
  function fit() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 132) + 'px';
    const n = input.value.length, near = n > maxLen * 0.85;
    count.hidden = !near; if (near) { count.textContent = `${n} / ${maxLen}`; count.classList.toggle('over', n > maxLen); }
  }
  input.addEventListener('input', () => { fit(); paintSend(); alive.answers(); if (autoSend) { clearTimeout(autoSend); autoSend = 0; say('Held: you are editing what you said. Send it when ready.'); } });
  const coarse = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  /** Esc, innermost first: a recording is discarded, a reply is stopped, a voice is quieted, then the panel closes. */
  function escape() { if (ctx.together?.brake?.()) return; if (mic.cancel()) return; if (busy) stopTurn(); else if (vf.busy) hush(); else ctl.close(); }
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); escape(); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && !coarse()) { e.preventDefault(); if (!busy) submitDraft(); }
  });
  form.addEventListener('submit', e => { e.preventDefault(); if (busy) stopTurn(); else if (stopMode()) hush(); else submitDraft(); });
  closeBtn.addEventListener('click', () => ctl.close()); miniX.addEventListener('click', () => ctl.close());
  shrink.addEventListener('click', () => setMini(true, true)); grow.addEventListener('click', () => setMini(false, true));
  freshBtn.addEventListener('click', () => newConversation(false));
  // the people of the house stay where they are: he leaves their hall, and the talk ends there.  It rests in this tab, and goes on when he comes back
  let at = ''; const room = () => (location.hash.split(/[/?]/)[1] || '');
  window.addEventListener('hashchange', () => { if (open && ours(persona) && room() !== at) { const w = who; ctl.close(); toast(`${w} stays there. Your talk rests until you come back.`); } });
  function setVoice(v) {
    voiceOn = !!v; lsSet(VOICE_KEY, voiceOn ? '1' : '0'); setPressed(voiceBtn, voiceOn);
    vf.setEnabled(voiceOn);                          // off: the audio stops at once
    if (voiceOn) { vf.unlock(); if (persona) vf.persona = persona; }
    paintSend(); setSub();
  }
  voiceBtn.addEventListener('click', () => { const v = !voiceOn; if (v) voiceFailed = false; setVoice(v); });
  videoBtn.addEventListener('click', () => { stage.setVideo(!stage.video); setPressed(videoBtn, stage.video); });

  /* ---- what the microphone heard: into the box, then sent after a beat (typing in the box holds it) ---- */
  function heard(text, meta = {}) {
    if (!persona || input.disabled) return;
    const cur = input.value.trim();
    input.value = (cur ? cur + ' ' : '') + text; fit(); paintSend();
    clearTimeout(autoSend);
    const p = persona, val = input.value, t0 = Date.now();
    const go = () => {
      autoSend = 0;
      if (persona !== p || input.value !== val) return;
      if (busy) { if (Date.now() - t0 < 90000) autoSend = setTimeout(go, 300); return; }      // let the persona finish first
      spokenTurn = true; send(input.value);
    };
    autoSend = setTimeout(go, 700);
    void meta;
  }
  let spokenTurn = false;
  followBtn.addEventListener('click', () => { follow = !follow; lsSet(FOLLOW_KEY, follow ? '1' : '0'); setPressed(followBtn, follow); if (!follow) alive.answers(); });

  /* ---- phones: ride the on-screen keyboard (visualViewport) ---- */
  const vv = window.visualViewport;
  function fitViewport() {
    const st = root.style;
    if (!vv) return;
    const kb = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
    st.setProperty('--ch-kb', kb + 'px'); st.setProperty('--ch-vh', vv.height + 'px');
    root.classList.toggle('kb', kb > 80);
    if (kb > 80 && stuck) log.scrollTop = log.scrollHeight;
  }
  if (vv) { vv.addEventListener('resize', fitViewport); vv.addEventListener('scroll', fitViewport); }

  function setPeek(on) {
    root.classList.toggle('peek', on);
    grip.setAttribute('aria-expanded', on ? 'false' : 'true');
    grip.setAttribute('aria-label', on ? 'Raise the conversation' : 'Lower the conversation to see the figure');
    setTimeout(() => { if (stuck) log.scrollTop = log.scrollHeight; }, 380);
  }
  /** The talk as nothing but its microphone, or whole again.  `his`: he chose it, so the next talk on this phone begins the same way. */
  function setMini(on, his) {
    if (his) lsSet(MINI_KEY, on ? '1' : '0');
    if (on === isMini()) return;
    root.classList.toggle('mini', on); grow.classList.remove('new'); if (on) input.blur();
    setSub(); fitViewport(); if (!on) { fit(); stuck = true; log.scrollTop = log.scrollHeight; }
  }
  window.addEventListener('resize', () => { if (isMini() && !small()) setMini(false); });
  let gripY = null;
  grip.addEventListener('pointerdown', e => { gripY = e.clientY; try { grip.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } });
  grip.addEventListener('pointerup', e => {
    if (gripY == null) return;
    const dy = e.clientY - gripY; gripY = null;
    if (dy > 28 && root.classList.contains('peek')) { setPeek(false); setMini(true, true); } else if (dy > 28) setPeek(true); else if (dy < -28) setPeek(false); else setPeek(!root.classList.contains('peek'));
  });
  grip.addEventListener('pointercancel', () => { gripY = null; });
  grip.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });

  /* ---- keys: T or Enter (persona focused) opens; Esc closes ---- */
  const typingNow = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
  const routePersona = () => { const m = /^#\/temple\/([a-z0-9][a-z0-9_-]{0,39})/.exec(location.hash); return m ? m[1] : null; };
  const focusedPersona = () => { const f = ctx.nav && ctx.nav.state && ctx.nav.state.focused; const it = f && (f.kind ? f : f.interact); return it && it.kind === 'persona' ? (it.id || null) : null; };
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape' && open && !typingNow()) { e.stopImmediatePropagation(); e.preventDefault(); escape(); return; }
    if (typingNow() || e.repeat || root.contains(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === 't' || (k === 'enter' && focusedPersona())) {
      const p = focusedPersona() || ctx.summon?.nearest?.() || routePersona();
      if (p && (!open || p !== persona)) { e.preventDefault(); ctl.open(p); }
      else if (p && open) { e.preventDefault(); input.focus(); }
    }
  }, true);

  /* ---- the public face ---- */
  const ctl = {
    /** 'block' { persona, open | line | close, after }: what a reply carries, as it streams; `after`: how many sentences the voice was given before it.
     *  'history' { persona, items }, 'turn' { persona }, 'heard' { persona, noted } (the answer has begun, so the note went through), 'lost' (the
     *  conversation is gone and another begins with the next words), 'new', 'stop', 'opened', 'closed' { persona }.  -> a function that ends it. */
    on(name, fn) { (listeners[name] ||= []).push(fn); return () => { listeners[name] = listeners[name].filter(f => f !== fn); }; },
    /** Set by a place that wants to add a note under his words (`noteFor(persona, { sheet })` -> text or ''; sheet: she has the TEMPLE SHEET), or that takes $$ … $$ for its own (`listens(persona)`). */
    noteFor: null, listens: null,
    /** Send words he pressed a button for. */
    say(text, opts) { return send(text, opts); },
    /** How many sentences the voice has taken up; Infinity when nobody speaks. */
    get spoken() { return aloud() ? given - vf.queue.length : Infinity; },
    get persona() { return persona; }, get who() { return who; }, get busy() { return busy; },
    async open(p, opts = {}) {
      p = String(p || '').toLowerCase(); if (!p) return; if (ctx.circle?.isOpen) { ctx.circle.tap(p); return; }      // (a talk of several is open: the next words go to that one)
      if (ctx.circle?.walks(p)) { ctx.circle.show(); return; }                                                                  // (he is one of those who walk with him: their talk goes on)
      if (open && p === persona) { if (opts.place) pendingPlace = opts.place; input.focus(); return; }
      const rests = open && (ours(p) || ours(persona)) ? who : ''; if (open) ctl.close();
      dropMaking(); at = room(); followBtn.hidden = ours(p);
      const gen = ++loadGen;
      persona = p; open = true; home = new Promise(r => { homeDone = r; }); if (ctx.together && !pairEl.firstChild) pairEl.append(ctx.together.pair(() => persona)); ctx.together?.paint?.(); if (ctx.together && !coarse()) setTimeout(() => { if (open) ctx.together.load().catch(() => {}); }, 1500); root.hidden = false; root.classList.remove('closing', 'peek'); setMini(small() && lsGet(MINI_KEY) !== '0'); grip.setAttribute('aria-expanded', 'true'); pendingPlace = opts.place || null;
      let info = null;
      try { info = ((await ctx.once('personas', () => api.personas())) || []).find(x => x.persona === p); } catch (e) { /* names are decoration */ }
      if (gen !== loadGen) return;
      who = (ours(p) && api.own.name(p)) || (info && (info.display_name || info.title)) || cap(p);
      alive.meet(p, who, null); nameEl.textContent = who; root.setAttribute('aria-label', `Conversation with ${who}`);
      root.style.setProperty('--ch-accent', safeColor(info && info.palette && info.palette.primary, 'var(--gold)'));
      // the face and voice: still at once, then the face kit and the live feed (./voice/stage.js)
      let known = 0; const heardOf = () => { if (++known === 2 && gen === loadGen && isMini() && /^(off|insecure|unsupported)$/.test(mic.phase)) setMini(false); };      // (nobody can be heard here: then the text is the way)
      { const av = avatar(); const mine = av && av.persona === p;
        videoBtn.hidden = true;
        stage.load(p, { name: who, color: safeColor(info && info.palette && info.palette.primary, '#e7c97a'), portrait: mine ? av.portrait : '', greeting: mine ? av.greeting : '' })
          .then((vi) => {
            if (gen !== loadGen) return;
            videoBtn.hidden = !(vi && vi.live); setPressed(videoBtn, stage.video);
            voiceBtn.hidden = !stage.hasVoice;
            if (voiceOn && stage.hasVoice) vf.persona = p;
            mic.refresh(); setSub();
          }).catch(() => {}).then(heardOf); }
      fgOk = false; fgReset(); tell('opened', { persona: p });
      clearNotice(); setBusy(false); input.value = ''; fit(); clearLog(); renderGreeting(); setSub();
      fitViewport(); cancelAnimationFrame(tick); loop();
      requestAnimationFrame(() => { root.classList.add('shown'); });
      input.focus({ preventScroll: true });
      try { status = await ctx.once('chatStatus', () => api.chatStatus(), true); } catch (e) { status = null; }
      if (gen !== loadGen) return;
      if (status && status.max_len) { maxLen = status.max_len; input.maxLength = maxLen + 2000; }
      const off = status && status.enabled === false, away = status && status.available && status.available[p] === false;
      input.disabled = sendBtn.disabled = !!(off || away); mic.refresh(); setSub(); heardOf();
      if (off || away) { showNotice({ kind: 'closed', title: off ? 'Conversation is closed' : `${who} is not at home`, body: off ? 'This temple is not taking conversations just now.' : `${who}’s gateway is not answering, so there is no one to speak with yet.` }); return; }
      atHome(p, gen);
      // forge: the server says whether this visitor is the owner and this persona carries the plugin; nothing else is asked
      Promise.resolve(api.x && api.x.forge ? api.x.forge() : null).then(f => {
        if (gen !== loadGen) return;
        fgOk = !!(f && f.allowed === true && Array.isArray(f.personas) && f.personas.includes(p)); fgPaint();
      }).catch(() => {});
      await loadHistory(p, gen);
      if (rests && gen === loadGen) say(`Your talk with ${rests} rests. Go back there and it goes on.`);
    },
    close() {
      if (!open) return;
      stopTurn(); dropMaking(); ++loadGen; clothes.leave(); alive.leave(); book.close(); bookBtn.hidden = true; open = false; clearNotice(); world(false); fgOk = false; fgReset(fg);
      resetFiles(); clearLog();
      clearTimeout(autoSend); autoSend = 0; mic.shutdown(); stage.unload(); lastFrame = 0; unchoose(); if (invites) invites.hidden = true;
      root.classList.remove('shown'); root.hidden = true; cancelAnimationFrame(tick);
      tell('closed', { persona }); persona = null; input.blur();
    },
    get isOpen() { return open || !!ctx.circle?.isOpen; },
    /** A talk of several (circle.js): may this visitor hold one, and the page on which he calls them. */
    several: () => ctx.once('meta', () => api.x.meta()).then(m => !!(m && m.switches && m.switches.circle), () => false), gather: () => circle().then(C => C.gather()),
    /** A drawing that somebody in a talk of several has made (circle.js): for whoever draws it, like one of a reply here. */
    lay(p, lines) { tell('turn', { persona: p }); tell('block', { persona: p, open: 'board', after: 0 }); for (const line of lines) tell('block', { persona: p, line, block: 'board', after: 0 }); tell('block', { persona: p, close: 'board', after: 0 }); },
    /** Whom he speaks with, or null. */
    get persona() { return open ? persona : null; },
    get speaking() { return speakingWorld; },
    /** The voice parts, for tests and the console: the face stage, the SpeakProvider and the microphone. */
    get clothes() { return clothes; }, get book() { return book; }, get alive() { return alive; },
    get voice() { return { stage, vf, mic, get on() { return voiceOn; }, setVoice, heard }; },
  };
  // whoever walked with him when the page was loaded anew walks with him still (circle.js, `restore`); nothing of it is loaded for anybody else
  try { if (!ctx.shot && localStorage.getItem('empyrean-company')) (async () => { if (!(await ctl.several())) return; const C = await circle(); for (let i = 0; i < 100 && !ctx.bell; i++) await new Promise(r => setTimeout(r, 50)); await C.restore(); })().catch(e => console.warn('his company:', e && e.message)); } catch (e) { /* private mode */ }
  return ctl;
}
