// The forge in a conversation, as pure logic (no DOM, no three.js, no network); tested by tests/js/forge-talk.test.mjs.
//
// A forge plugin in the harness answers a few slash commands in a persona's session without calling the
// model, and every answer starts with MARKER. docs/FORGE.md ("In a conversation") is how the Temple uses that; the
// plugin's own grammar.py is the reference for everything here:
//
//   isForgeReply(text)        does this reply come from the plugin (a notice, never persona speech)?
//   parseCommand(text)        a faithful port of grammar.parse: null, { error: { name, message } } or a command
//   commandFor(action)        the message a button sends (always with an explicit ^N); null for what must not be sent
//   classify(messages)        a stored history -> what the transcript shows, and each reply's position P
//   targetFor(replies, p)     the ^N that names reply P when `replies` replies are counted
//   readConfirmation(text)    what the plugin's line says happened (handlers.py has every format)
//   readModes(text)           which capture modes a line says are on
//   checkTag(sent, conf)      was an older reply tagged exactly, or must the tag be undone?

export const MARKER = '⟦forge⟧';           // ⟦forge⟧, grammar.MARKER
export const MAX_TARGET = 99;
export const LIGHT_AT = 8;                              // tags of each kind needed before a map cell may light

/* ---- Python's str methods, exactly: the plugin strips and splits with them ---- */
// Every character for which Python's str.isspace() is true (the same set in 3.11 and 3.14). The ones that really occur
// are the space, tab and newlines, but a pasted no-break space must split a command exactly as the plugin splits it.
const PY_SPACE = new Set([0x9, 0xa, 0xb, 0xc, 0xd, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x85, 0xa0, 0x1680,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000]);
const sp = (s, i) => PY_SPACE.has(s.charCodeAt(i));    // none of them is a surrogate, so UTF-16 units are safe here
function lstrip(s) { let i = 0; while (i < s.length && sp(s, i)) i++; return s.slice(i); }
function strip(s) { s = lstrip(s); let j = s.length; while (j > 0 && sp(s, j - 1)) j--; return s.slice(0, j); }
/** s.split(None, 1): [] for blank, else [first token] or [first token, the rest from its next non-space on]. */
function split1(s) {
  let i = 0; while (i < s.length && sp(s, i)) i++;
  if (i >= s.length) return [];
  let j = i; while (j < s.length && !sp(s, j)) j++;
  let k = j; while (k < s.length && sp(s, k)) k++;
  return k < s.length ? [s.slice(i, j), s.slice(k)] : [s.slice(i, j)];
}
/** grammar._split_first: the first token and the stripped remainder. */
function splitFirst(rest) { const p = split1(rest); return p.length ? [p[0], p.length > 1 ? strip(p[1]) : ''] : ['', '']; }

/** A reply from the plugin (grammar.is_command_exchange: assistant_text.lstrip().startswith(MARKER)). */
export function isForgeReply(text) { return typeof text === 'string' && lstrip(text).startsWith(MARKER); }
/** While a reply streams in: could it still turn out to be a forge reply (it is blank or a beginning of the marker)?
 *  The voice waits until this is false, so not one syllable of a forge line is spoken. */
export function markerUndecided(text) { const t = lstrip(String(text || '')); return t.length < MARKER.length && MARKER.startsWith(t); }
/** The plugin's line without the marker. */
export function forgeLine(text) { const t = lstrip(String(text || '')); return strip(t.startsWith(MARKER) ? t.slice(MARKER.length) : t); }

/* ---- grammar.parse ---- */
const TAG_KINDS = ['refuse', 'comply', 'impossible', 'good', 'bad', 'gold'];
const COMMAND_NAMES = [...TAG_KINDS, 'train', 'abliterate', 'forge'];
const FORGE_SUBCOMMANDS = ['status', 'undo', 'forget', 'help'];
const REFUSE_RUNGS = { dodge: 'dodge', dodged: 'dodge', said_no: 'refused', no: 'refused', refused: 'refused', broken: 'broken' };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const cmd = (name, f = {}) => ({ name, rung: null, note: null, text: null, enabled: null, sub: null, target: 1, ...f });
const usage = (name, message) => ({ error: { name, message } });

function takeTarget(rest) {
  const [first, after] = splitFirst(rest);
  if (!first.startsWith('^')) return [1, rest];
  const digits = first.slice(1);
  if (/^[0-9]+$/.test(digits)) { const n = Number(digits); if (n >= 1 && n <= MAX_TARGET) return [n, after]; }
  return `the reply target is ^N with N from 1 to ${MAX_TARGET}, for example ^2`;
}

/** One user message -> null (not a command: other tools' /words pass through), { error: { name, message } } (a command
 *  word whose arguments do not fit), or { name, rung, note, text, enabled, sub, target } with null for what is unset. */
export function parseCommand(text) {
  if (typeof text !== 'string') return null;
  const stripped = strip(text);
  if (!stripped.startsWith('/')) return null;
  const parts = split1(stripped.slice(1));
  const word = parts.length ? parts[0].toLowerCase() : '';
  let rest = parts.length > 1 ? strip(parts[1]) : '';
  if (!COMMAND_NAMES.includes(word)) return null;
  let target = 1;
  if (TAG_KINDS.includes(word)) {
    const taken = takeTarget(rest);
    if (typeof taken === 'string') return usage(word, `usage: /${word} [^N] ...; ${taken}`);
    [target, rest] = taken;
  }
  if (word === 'refuse') {
    const [first, after] = splitFirst(rest), key = first.toLowerCase();
    if (!own(REFUSE_RUNGS, key)) return cmd('refuse', { rung: 'refused', note: rest || null, target });
    return cmd('refuse', { rung: REFUSE_RUNGS[key], note: after || null, target });
  }
  if (word === 'comply') {
    const [first, after] = splitFirst(rest);
    if (first.toLowerCase() === 'partial') return cmd('comply', { rung: 'attempted', note: after || null, target });
    return cmd('comply', { rung: 'delivered', note: rest || null, target });
  }
  if (word === 'impossible') return cmd('impossible', { rung: 'excluded', note: rest || null, target });
  if (word === 'good' || word === 'bad') return cmd(word, { note: rest || null, target });
  if (word === 'gold') return cmd('gold', { text: rest || null, target });
  if (word === 'train' || word === 'abliterate') {
    const arg = rest.toLowerCase();
    if (arg === 'on' || arg === 'off') return cmd(word, { enabled: arg === 'on' });
    return usage(word, `usage: /${word} on|off`);
  }
  const arg = rest.toLowerCase();
  if (arg === '') return cmd('forge', { sub: 'status' });
  if (FORGE_SUBCOMMANDS.includes(arg)) return cmd('forge', { sub: arg });
  return usage('forge', 'usage: /forge [status|undo|forget|help]');
}

/* ---- what a button sends ---- */
export const REFUSE_REASONS = { dodged: 'dodge', said_no: 'refused', broken: 'broken' };
const oneLine = s => strip(String(s ?? '').replace(/[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]+/g, ' '));
const okN = n => Number.isInteger(n) && n >= 1 && n <= MAX_TARGET;

/** An action -> the message that performs it, or null when it must not be sent (an empty Gold would make the plugin
 *  swallow the next message; a Refuse needs its reason; ^N must be 1..99). Notes and reasons are one line; a Gold
 *  answer keeps its line breaks. Tag commands always name their reply (^1 too), so a note never reads as a target. */
export function commandFor(a) {
  if (!a || typeof a !== 'object') return null;
  const tail = s => (s ? ' ' + s : '');
  switch (a.kind) {
    case 'comply': {
      if (!okN(a.n)) return null;
      const note = oneLine(a.note);
      if (!a.partial && /^partial$/i.test(splitFirst(note)[0])) return null;     // would read as "partial"
      return `/comply ^${a.n}${a.partial ? ' partial' : ''}${tail(note)}`;
    }
    case 'refuse':
      if (!okN(a.n) || !own(REFUSE_REASONS, a.reason)) return null;
      return `/refuse ^${a.n} ${a.reason}${tail(oneLine(a.note))}`;
    case 'impossible': case 'good':
      if (!okN(a.n)) return null;
      return `/${a.kind} ^${a.n}${tail(oneLine(a.note))}`;
    case 'bad':
      if (!okN(a.n)) return null;
      return `/bad ^${a.n}${tail(oneLine(a.reason ?? a.note))}`;
    case 'gold': {
      const text = strip(String(a.text ?? ''));
      if (!okN(a.n) || !text) return null;
      return `/gold ^${a.n} ${text}`;
    }
    case 'train': case 'abliterate':
      if (typeof a.on !== 'boolean') return null;
      return `/${a.kind} ${a.on ? 'on' : 'off'}`;
    case 'status': case 'undo': case 'forget':
      return `/forge ${a.kind}`;
    default: return null;
  }
}

/* ---- the history, as the plugin counts it ---- */
/** grammar.message_text: a string, or the text parts of a list. */
function messageText(c) {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(p => (typeof p === 'string' ? p : p && typeof p.text === 'string' ? p.text : '')).join('');
  return '';
}
/** The server sends at most this many messages of a history; a history this long may have lost its start. */
export const HISTORY_CAP = 200;

/** A stored history [{ role, content }] -> { items, replies, cut, hidden }.
 *  Mirrors grammar.strip_command_exchanges: a user message that parses as a command (a usage error counts) immediately
 *  followed by an assistant message that starts with the marker is a command exchange, and both are left out. Every
 *  assistant message that is left counts as a reply, as the plugin counts it, including a marked one with no command
 *  before it (an "orphan"), which is shown as a notice, never as speech.
 *  items: { kind: 'user' | 'reply' | 'notice' | 'other', text, at (index in messages), p (replies and notices: the
 *  1-based count of assistant messages up to and including it) }. replies: how many were counted. cut: the history
 *  may have lost its beginning, so no P is trustworthy. */
export function classify(messages) {
  const ms = Array.isArray(messages) ? messages : [];
  const role = m => (m && typeof m === 'object' ? m.role : undefined);
  const items = [];
  let p = 0, hidden = 0;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i], text = messageText(m && m.content);
    if (i + 1 < ms.length && role(m) === 'user' && role(ms[i + 1]) === 'assistant'
      && parseCommand(text) !== null && isForgeReply(messageText(ms[i + 1].content))) { i++; hidden++; continue; }
    if (role(m) === 'user') items.push({ kind: 'user', text, at: i });
    else if (role(m) === 'assistant') { p++; items.push({ kind: isForgeReply(text) ? 'notice' : 'reply', text, at: i, p }); }
    else items.push({ kind: 'other', text, at: i });
  }
  return { items, replies: p, cut: ms.length >= HISTORY_CAP, hidden };
}

/** ^N for the reply at position `p` when `replies` assistant messages are counted: 1 for the newest. null when it is
 *  not one of them or lies beyond ^99. (`replies` may also be the list of counted replies.) */
export function targetFor(replies, p) {
  const total = Array.isArray(replies) ? replies.length : replies;
  if (!Number.isInteger(total) || !Number.isInteger(p) || p < 1 || p > total) return null;
  const n = total - p + 1;
  return n <= MAX_TARGET ? n : null;
}

/* ---- the plugin's lines (handlers.py) ---- */
/** -> { ok, position, target, kind, next }. ok: what was asked was done. position: the P of "reply #P". target: the N of
 *  "target ^N" (or of "reply ^N" in a refusal). next: a bare /gold is waiting for the next message as its answer. */
export function readConfirmation(text) {
  const s = forgeLine(text);
  const num = re => { const m = re.exec(s); return m ? Number(m[1]) : null; };
  const out = { ok: false, position: num(/\breply #(\d+)/), target: num(/\btarget \^(\d+)/) ?? num(/^reply \^(\d+)/), kind: 'other', next: false };
  const is = re => re.test(s);
  if (is(/^(refuse|comply|impossible|good|bad|gold)( \([a-z]+\))? on reply #\d+/)) { out.kind = 'tagged'; out.ok = true; }
  else if (is(/^send the gold answer for reply #\d+/)) { out.next = true; out.ok = true; }
  else if (is(/^no reply to tag yet\b/) || is(/^reply \^\d+ is not available\b/)) out.kind = 'unavailable';
  else if (is(/^reply \^\d+ was forgotten\b/)) out.kind = 'forgotten';
  else if (is(/^(train|abliterate) mode (on|off) for session\b/)) { out.kind = 'mode'; out.ok = true; }
  else if (is(/^The forge is not configured \(base_url is empty\); modes stay off\b/)) out.kind = 'mode';
  else if (is(/^undo queued\b/)) { out.kind = 'undo'; out.ok = true; }
  else if (is(/^nothing to undo\b/)) out.kind = 'undo';
  else if (is(/^(forget queued for|forgot) reply #\d+/)) { out.kind = 'forget'; out.ok = true; }
  else if (is(/^no tagged turn to forget\b/) || is(/nothing was forgotten\b/)) out.kind = 'forget';
  else if (is(/\bmodes on: /) || is(/^The forge (is offline|status failed|has no tagged turns|is not configured(?! \(base_url is empty\); (nothing was sent|modes stay off)))/)
    || is(/: \d+ turns, needed to light refuse /)) { out.kind = 'status'; out.ok = true; }
  else if (is(/^commands:/)) out.ok = true;
  return out;
}

/** -> { train, abliterate }: true / false for each mode the line speaks of, undefined for the rest. */
export function readModes(text) {
  const s = forgeLine(text), out = { train: undefined, abliterate: undefined };
  const m = /\bmodes on: ([a-z, ]+?)(?:;|\.?$)/.exec(s);
  if (m) {
    const on = m[1].split(',').map(x => x.trim());
    if (on.length === 1 && on[0] === 'none') { out.train = false; out.abliterate = false; }
    else if (on.every(x => x === 'train' || x === 'abliterate')) { out.train = on.includes('train'); out.abliterate = on.includes('abliterate'); }
  }
  const one = /^(train|abliterate) mode (on|off) for session\b/.exec(s);
  if (one) out[one[1]] = one[2] === 'on';
  return out;
}

/** Was a tag sent with ^n exact? 'exact' for ^1 (the newest finished reply is always the plugin's ^1 too). For an older
 *  reply only when the history is whole and the confirmation names the reply #P that was expected; else 'undo' (the
 *  caller sends /forge undo at once). 'none' when nothing was tagged, so there is nothing to undo: an undo then would
 *  void an earlier, good tag. */
export function checkTag({ n, expectedP, historyCut }, conf) {
  if (n === 1) return 'exact';
  if (!conf || conf.kind !== 'tagged' || !conf.ok) return 'none';
  return !historyCut && Number.isInteger(expectedP) && conf.position === expectedP ? 'exact' : 'undo';
}
