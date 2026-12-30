// A TALK OF SEVERAL (docs/CIRCLE.md): he and up to eight of them.  Loaded when somebody is invited for the first time (ui/chat.js), never before; the server has it only behind the switch `circle`.
//
//   const C = createCircle(ctx); ctx.circle = C;
//   C.card({ who, sid, name }) -> element      the little list of who can come, for the talk of two         C.invited(text, who, sid) -> Promise<true|false>   were his words an invitation?  Then it is done
//   C.met(text, who, sid) -> Promise<true|false>   did he ask to meet somebody, or to work with them (alive/meet.js)?  Then they go there together, and his words are said to all of them there
//   C.begin([ids], { from }) / C.resume(id)    C.isOpen   C.holds(persona)   C.tap(persona)
//   C.close()    the page is put away: they stay with him and go where he goes (the strip says so)      C.show()   it is there again      C.walks(persona)   is he one of those?
//   C.part()     they all go home, and the talk rests      C.home(persona)   that one does      C.restore()   the page was loaded anew: they are with him as before
//   C.gather()   the page on which he calls several at once
//   C.leads(persona)   can he go ahead on foot: is he there in person?      C.leader()   who goes ahead when he names nobody ("They walk with you": alive/lead-words.js, figure/together.js, figure/walk-along.js)
//
// Who says something next is the server's to decide (server/circle_rules.py).  Here: the row of names, the lines, the voices one after the other (circle-voices.js), his hand on it (send, pause, go on, stop,
// somebody home), and what the figures do (../figure/circle.js).  A line is shown when its voice begins, so that nobody reads ahead of what is heard.
import { parseMarkdown, renderBlocks, safeColor, toolPhrase, errorInfo, mayInvite } from './chat.js';
import { createMic } from './voice/mic.js';
import { voiceFetch, voiceHeaders } from './voice/net.js';
import { sigilCanvas } from './voice/sigil.js';
import { createFilter, clean } from '../lib/talk-marks.js';
import { lessonIntent } from '../lib/board-talk.js';
import { addressOf, routeOf, openPlaces } from '../alive/sense.js';
import { createVoices } from './circle-voices.js';
import { createGathering } from '../figure/circle.js';
import { invitation, farewell, EVERYBODY, count, endingOf, howOf, lampOf, LAMPS, listed } from './circle-words.js';
import { meeting } from '../alive/meet.js';
import { mayGather, wish, promised, fold, officeRoute } from '../alive/wish.js';
import { leadWords, goalIn } from '../alive/lead-words.js';
import { consents, declines } from '../alive/consent.js';
import { resolve } from '../alive/acts.js';
import { placeOfScope, placeRoute, placeById, scopeOf } from '../world/places/index.js';
import { roomTitle } from '../world/places/rooms.js';

const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, title, fn) => { const b = h('button', cls, text); b.type = 'button'; if (title) { b.title = title; b.setAttribute('aria-label', title); } if (fn) b.addEventListener('click', fn); return b; };
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const COMPANY = 'empyrean-company', DAY = 12 * 3600e3;                         // who walks with him is kept in his own browser; after half a day away they have gone home
const VOICE_KEY = 'empyrean-chat-voice', MINI_KEY = 'empyrean-chat-mini', LONG = 12000, HIM = 'him';
const EAR = ['journal', 'board', 'form', 'chart'], EYE = ['journal'];
const NEW = new Set(['talk', 'work']);
const CELINA = '', FOOT = { near: 45, far: 130 }, OFFERED = 90e3;                // m: so far they walk in one realm when he only says where to, and when he says that he wants to walk
const when = s => { const d = Date.now() / 1000 - s; return d < 90 ? 'just now' : d < 3600 ? Math.round(d / 60) + ' minutes ago' : d < 86400 ? (d < 5400 ? 'an hour ago' : Math.round(d / 3600) + ' hours ago') : d < 172800 ? 'yesterday' : Math.round(d / 86400) + ' days ago'; };

export function createCircle(ctx) {
  const api = ctx.api.x.circle;
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'js/ui/circle.css'; document.head.appendChild(l); }

  /* ------------------------------------------------------------------ state */
  let doc = null, open = false, gen = 0, run = null, last = null, to = null, voiceOn = ls.get(VOICE_KEY) === '1', tick = 0, before = 0, stuck = true, list = null, listAt = -1e9;
  let way = null, settled = null;                                             // way: they are on their way somewhere, { hash, title, words: [what he has said meanwhile] }; settled: the realm in which everybody has been asked already
  const folk = new Map(), rows = new Map(), fresh = new Set();                // folk: { id, name, short, color, voice, listen }; rows: the lines on the page by their number; fresh: who came and has said nothing yet
  const here = () => (doc ? doc.here : []), nameOf = p => folk.get(p)?.short || doc?.people[p]?.short || p, names = l => listed(l.map(nameOf));

  /* ------------------------------------------------------------------ the panel: the talk's own look, a row of names, a row of buttons */
  const root = h('aside', 'ch ci'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'false'); root.setAttribute('aria-label', 'A talk of several');
  const nameEl = h('div', 'ch-name'), subEl = h('div', 'ch-sub'), titles = h('div', 'ch-titles'); titles.append(nameEl, subEl);
  const svg = (cls, label, d, fn) => { const b = btn(cls, '', label, fn); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return b; };
  const shrink = svg('ch-shrink', 'Shrink to the microphone', 'M6 10l6 6 6-6', () => setMini(true, true)), grow = svg('ch-grow', 'Open the text', 'M5 6.5h14M5 11.5h14M5 16.5h8', () => setMini(false, true));
  const head = h('header', 'ch-head'); head.append(titles, shrink, btn('ch-x', '×', 'Close this page; they stay with you', () => C.close()));
  const mini = h('div', 'ch-mini'), miniT = h('div', 'ch-mini-t'), miniS = h('span', 'ch-mini-s'); miniT.append(miniS); mini.append(miniT, btn('ch-mini-x', '×', 'Close this page; they stay with you', () => C.close()));
  const bar = h('div', 'ch-bar'), voiceBtn = btn('ch-tg', 'Voice', 'Hear them, each in their own voice', () => setVoice(!voiceOn)), whoBtn = btn('ch-tg', 'Who is here', 'Invite somebody else, or send somebody home', () => toggleCard());
  const row = h('div', 'ci-row'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Who is here: press a name and your next words go to that one');
  const sig = h('div', 'ci-sig'); sig.hidden = true;
  const slot = h('div', 'ci-slot'); slot.hidden = true;
  const logWrap = h('div', 'ch-logwrap'), log = h('div', 'ch-log'); log.setAttribute('aria-live', 'polite'); log.tabIndex = -1; logWrap.append(log);
  const notice = h('div', 'ch-notice'); notice.hidden = true; notice.setAttribute('role', 'alert');
  const work = h('form', 'ci-work'); work.hidden = true;
  const task = h('input', 'ci-task'); task.type = 'text'; task.maxLength = 600; task.placeholder = 'What shall they work on?'; task.setAttribute('aria-label', 'What shall they work on'); const taskGo = h('button', 'ch-btn', 'Begin'); taskGo.type = 'submit'; work.append(task, taskGo, btn('ci-b', 'Not now', '', () => { work.hidden = true; }));
  const asks = h('div', 'ci-ask'); asks.hidden = true; asks.setAttribute('role', 'group'); asks.setAttribute('aria-label', 'One of them would like to take you somewhere');
  const walkB = btn('ci-b', 'Lead the way', 'One of them goes ahead, and the others walk along with you  (L)', () => (walk() ? endWalk() : goAhead({ who: leader() })));
  const hand = h('div', 'ci-hand'), says = h('p', 'ci-says'); says.setAttribute('role', 'status'); const pause = btn('ci-b', 'Pause', 'They stop after this sentence and listen to you', () => halt(false)), talkB = btn('ci-b', 'Let them talk', 'They go on among themselves for a while, and you can break in at any time', () => go('talk')), workB = btn('ci-b', 'Work on something', 'They work on what you give them for a while, and at the end one of them writes down what came out of it', () => { work.hidden = !work.hidden; if (!work.hidden) task.focus(); }), onB = btn('ci-b gold', 'Go on', '', () => go(onB.dataset.mode || 'talk')), pageB = btn('ci-b', 'Write it down', 'One of them writes down what you have found, what is open, and what comes next', () => go('page'));
  hand.append(says, pause, onB, talkB, workB, pageB, walkB);
  const form = h('form', 'ch-form'); form.autocomplete = 'off'; const input = h('textarea', 'ch-input'); input.rows = 1; input.maxLength = LONG; input.setAttribute('aria-label', 'Your message'); const sendB = h('button', 'ch-send', 'Send'); sendB.type = 'submit';
  const mic = createMic(ctx, {
    persona: () => ears(), who: () => names(here()) || 'They', listen: () => folk.get(ears())?.listen || null, isSpeaking: () => voices.sounding, hush: () => breakIn(true),
    onStart(how) { if (!voiceOn && here().some(p => folk.get(p)?.voice)) setVoice(true); voices.unlock(); if (how !== 'hands') halt(true); }, onText: text => said(text), onToken: () => tell(errorInfo({ status: 401 }, 'They')),
    onPhase(ph) { root.classList.toggle('listening', ph === 'recording'); paint(); },
  });
  bar.append(voiceBtn, mic.hands, whoBtn); form.append(grow, mic.button, input, sendB);
  root.append(mini, head, bar, row, slot, sig, logWrap, notice, mic.bar, asks, work, hand, form);
  for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove', 'mousedown']) root.addEventListener(ev, e => e.stopPropagation(), { passive: true });      // (the world listens on window)
  log.addEventListener('scroll', () => { stuck = log.scrollHeight - log.scrollTop - log.clientHeight < 60; }, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(() => { if (stuck) log.scrollTop = log.scrollHeight; }).observe(log);          // (the row of buttons below it comes and goes)
  const add = e => { const was = stuck; if (e.classList.contains('ch-msg')) log.querySelector('.ch-greet')?.remove(); log.appendChild(e); if (was) { stuck = true; log.scrollTop = log.scrollHeight; } return e; };
  const aside = t => add(h('div', 'ch-aside', t));
  /** Whose ear his microphone uses: any of them who has one will do, it is his words that count. */
  const ears = () => here().find(p => folk.get(p)?.listen) || here()[0] || null;

  /* ------------------------------------------------------------------ the voices, and the figures */
  const voices = createVoices({ fetch: voiceFetch, headers: () => voiceHeaders(ctx.api), on: {
    begin(l) { const L = rows.get(l.n); if (L) { L.shown = true; L.dirty = true; show(L); last = l.n; if (L.what.length) L.to = L.what.length; } },
    over(l, cut) { const L = rows.get(l.n); if (L) { L.over = true; acted(L, Infinity); show(L); } if (!cut && run && run.live && L && L.r === run) api.act(doc.id, 'heard', { n: l.n }).catch(() => { /* it waits a while, and then stops */ }); },
    error(d) { const now = performance.now(); if (now - (voices.told || -1e9) > 60000) { voices.told = now; const s = d && d.status; aside(s === 401 || s === 403 ? 'The voices ask for a key: you can read what they say.' : 'A voice cannot be had just now: you can read what is said.'); } },
  } });
  const G = createGathering(ctx, { ids: here, name: nameOf, moved: p => { if (doc && !way && ctx.realm !== settled && here().includes(p)) joined(p, true); } });
  const aloud = p => voiceOn && !!folk.get(p)?.voice;
  function setVoice(on) { voiceOn = !!on; ls.set(VOICE_KEY, on ? '1' : '0'); if (on) voices.unlock(); else voices.mute(); paint(); }

  /** What is known of each: a name, a colour, a voice.  (The people of the house are not in the list of personas: their voice takes their own road, core/local.js.) */
  async function meet(p) {
    if (folk.has(p)) return folk.get(p); const about = doc?.people[p] || {}, o = { id: p, name: about.name || p, short: about.short || about.name || p, color: 'var(--gold)', hex: '#e7c97a', voice: false, listen: null }; folk.set(p, o);
    try {
      const all = (await ctx.once('personas', () => ctx.api.personas())) || [], rec = all.find(x => x.persona === p); if (rec) { o.color = safeColor(rec.palette && rec.palette.primary, 'var(--gold)'); o.hex = safeColor(rec.palette && rec.palette.primary, '#e7c97a'); }
      else if (!ctx.api.own.has(p)) { const t = await ctx.api.x.talks(); if (t && t.people && t.people[p]) ctx.api.own.set(Object.entries(t.people)); }
      const v = await ctx.once('voice:' + p, () => ctx.api.voicePersona(p)); o.voice = !!(v && v.enabled !== false && v.voice); o.listen = (v && v.listen) || null;
    } catch (e) { /* then it is read */ }
    names_(); mic.refresh(); paint(); return o;
  }

  /* ------------------------------------------------------------------ the row of names */
  const chips = new Map();
  function names_() {
    for (const [p, c] of chips) if (!here().includes(p)) { c.b.remove(); chips.delete(p); }
    for (const p of here()) {
      let c = chips.get(p); if (!c) { const b = btn('ci-who', '', '', () => C.tap(p)), t = h('span', 'ci-n'), s = h('span', 'ci-s'); b.append(h('i', 'ci-lamp'), t, s); b.dataset.p = p; chips.set(p, c = { b, t, s }); }
      row.appendChild(c.b); c.t.textContent = nameOf(p); c.b.style.setProperty('--ci', folk.get(p)?.color || 'var(--gold)');
    }
    nameEl.textContent = here().length < 3 ? names(here()) : here().length < 4 ? here().map(nameOf).join(', ') : `A gathering of ${count(here().length)}`; root.setAttribute('aria-label', 'You, ' + names(here()));
  }
  /** `now`: whose voice is heard, who thinks, who has an answer that waits its turn. */
  const now = () => { const c = voices.current, r = run && run.live ? run : null; return { speaking: c ? c.who : null, thinking: r && r.who && !(c && c.who === r.who && c.n === r.n) ? r.who : null, ready: voices.waiting.map(n => rows.get(n)).filter(l => l && l.whole).map(l => l.who), passed: run ? run.passed : [], waits: run && run.done ? run.waits : null, away: run ? run.away : [] }; };
  let sub = '';
  function paint() {
    const s = now(), busy = !!(run && !run.done), among = busy && NEW.has(run.mode), ph = mic.phase, tail = !busy && !!(run && run.stopping) && voices.busy;      // tail: he broke in, and the sentence is still spoken to its end
    for (const [p, c] of chips) { const l = lampOf(p, s); if (c.b.dataset.lamp !== l) { c.b.dataset.lamp = l; c.s.textContent = LAMPS[l]; } const on = to === p; if (c.on !== on) { c.on = on; c.b.setAttribute('aria-pressed', String(on)); c.b.title = on ? `Your next words go to ${nameOf(p)} (press again for all)` : `Your next words go to ${nameOf(p)}`; } }
    const w0 = walk(), t = ph === 'recording' ? 'listening to you' : ph === 'transcribing' ? 'hearing your words…' : s.speaking ? `${nameOf(s.speaking)} is speaking` : s.thinking ? (run.tool || run.wait || `${nameOf(s.thinking)} is thinking…`) : busy ? 'a moment…' : way ? `on the way to ${way.title}…` : w0 ? `${nameOf(w0.persona)} leads the way${w0.title ? ' to ' + w0.title.replace(/^(The|Her|His|A|An) /, m => m.toLowerCase()) : ''}` : G.onWay() || 'listening';
    if (t !== sub) { sub = t; subEl.textContent = t; miniS.textContent = t === 'listening' ? 'tap and speak' : t; } root.classList.toggle('busy', busy);
    const stop = busy && (!input.value.trim() || among); if (sendB.dataset.is !== String(stop)) { sendB.dataset.is = String(stop); sendB.textContent = stop ? 'Stop' : 'Send'; sendB.classList.toggle('stop', stop); }
    voiceBtn.classList.toggle('on', voiceOn); voiceBtn.setAttribute('aria-pressed', String(voiceOn)); voiceBtn.hidden = !here().some(p => folk.get(p)?.voice);
    const alone = !!(doc && doc.alone), said_ = !!(doc && doc.lines && doc.lines.some(l => l.who !== HIM && l.text));       // alone: he has said something grave, and one of them stays with him; nothing is offered then
    pause.hidden = !(among || (busy && run.lines.length > 1)) || run.stopping; workB.hidden = busy || tail || alone || here().length < 2; onB.hidden = busy || tail || !(run && run.go) || alone; talkB.hidden = workB.hidden || (!onB.hidden && onB.dataset.mode === 'talk'); pageB.hidden = busy || tail || alone || !said_ || !!(run && run.page); if (!work.hidden && (busy || alone)) work.hidden = true;
    const w = among && !run.stopping ? (run.left > 0 ? `${run.mode === 'work' ? 'They are working.' : 'They are talking.'} ${run.left} ${run.left === 1 ? 'turn' : 'turns'} to go.` : 'The last turn.') : tail && NEW.has(run.mode) ? 'They finish this sentence, and then they listen to you.' : (!alone && run && run.done && run.text) || ''; if (says.textContent !== w) says.textContent = w; says.hidden = !w;
    walkB.hidden = !w0 && (!!way || alone || ctx.nav.mode !== 'pilgrim' || !leader()); if (walkB.dataset.on !== String(!!w0)) { walkB.dataset.on = String(!!w0); walkB.textContent = w0 ? 'End the walk' : 'Lead the way'; walkB.title = w0 ? 'You stay where you are, and they with you' : 'One of them goes ahead, and the others walk along with you  (L)'; walkB.setAttribute('aria-label', walkB.title); }
    if (offer && (way || alone || performance.now() - offer.at > OFFERED)) unask();
    hand.hidden = ![says, pause, onB, talkB, workB, pageB, walkB].some(e => !e.hidden);
    input.placeholder = to ? `To ${nameOf(to)}…` : here().length > 1 ? 'Speak to them…' : 'Speak…';
  }

  /* ------------------------------------------------------------------ the lines */
  const slate = lines => ctx.board.slate(lines), draw = t => renderBlocks(parseMarkdown(t), document, ctx.board ? slate : null);
  function lineOf(n, who, r) {
    const L = { n, who, r, text: '', shown: false, whole: false, over: false, dirty: true, at: 0, how: null, acts: [], draws: [], what: [], el: null, body: null, foot: null, tools: [] };
    L.ear = createFilter({ blocks: EAR, marks: true, knows: G.knows(who), dollars: () => ctx.board?.writes?.(who) }); L.eye = createFilter({ blocks: EYE, marks: true, knows: G.knows(who) }); rows.set(n, L); return L;
  }
  function show(L) {
    if (!L.shown || L.gone) return; const p = L.who;
    if (!L.el) { L.el = h('div', 'ch-msg persona ci-line'); L.el.style.setProperty('--ch-accent', folk.get(p)?.color || 'var(--gold)'); const b = h('div', 'ci-by', nameOf(p)); L.body = h('div', 'ch-body'); L.foot = h('div', 'ci-foot'); L.el.append(b, L.body, L.foot); add(L.el); }
    const was = stuck; L.dirty = false; L.at = performance.now(); L.body.textContent = ''; const t = L.text.trim(); if (t) L.body.appendChild(draw(L.text)); L.el.classList.toggle('streaming', !L.whole && !!t); L.el.classList.toggle('thinking', !L.whole && !t);
    const f = [L.to_ && L.whole ? `to ${nameOf(L.to_)}` : '', L.noted ? 'made a note in their own memory' : '', L.how && L.how !== 'spoke' ? howOf(L.how) : ''].filter(Boolean).join(' · '); L.foot.textContent = f; L.foot.hidden = !f;
    if (was) log.scrollTop = log.scrollHeight;
  }
  function mine(text, tapped) { const e = h('div', 'ch-msg user'); if (tapped) e.appendChild(h('div', 'ci-by', 'to ' + nameOf(tapped))); e.appendChild(h('div', 'ch-body', text)); stuck = true; add(e); }
  /** What they do while they speak: a gesture, a look, a drawing for the wall.  `letters`: how far their voice has come. */
  function acted(L, letters) { while (L.acts.length && L.acts[0].at <= letters) { const a = L.acts.shift(); if (a.do === 'go') wants(L.who, a.target); else G.act(L.who, a); } while (L.draws.length && L.draws[0].at <= letters) { const d = L.draws.shift(); try { ctx.chat?.lay?.(L.who, d.lines); } catch (e) { console.warn('the board:', e && e.message); } } }
  function hear(L, x) {
    let had = L.heard || 0; for (const a of x.acts) L.acts.push(a);
    for (const p of x.parts) {
      if ('say' in p) { voices.word(L.n, p.say); had += p.say.length; }
      else if (p.open) L.now = { is: p.open, lines: [], at: had };
      else if ('line' in p) L.now?.lines.push(p.line);
      else if (p.close && L.now) {
        if (L.now.is === 'board' && L.now.lines.length) {
          L.hasBoard = true;
          if (L.lesson) ctx.chat?.lay?.(L.who, L.now.lines);
          else L.draws.push(L.now);
        }
        L.now = null;
      }
    }
    L.heard = had;
  }

  /* ------------------------------------------------------------------ one run: from his words, or his press, to the quiet after it */
  /** His record as the page knows it: up to where he has heard.  The rest of what they said while he broke in was heard by nobody. */
  function breakIn(atOnce) {
    const r = run; if (!r || r.done) return null;
    const p = atOnce ? voices.cut() : voices.after(), at = p || { n: r.lines.some(L => L.n === last) ? last : 0 };
    for (const L of r.lines) { if (L.n > at.n || (L.n === at.n && at.letters === 0)) { L.gone = true; L.el?.remove(); } else if (L.n === at.n && at.letters !== undefined) { L.text = upTo(L.text, at.letters); L.whole = true; L.how = null; L.dirty = true; L.acts.length = L.draws.length = 0; show(L); } }
    for (const L of r.lines) L.lesson?.('');
    r.stopping = r.done = r.old = true; r.heard = at; r.passed = []; G.quiet(); return at;
  }
  const upTo = (t, n) => { if (n >= t.length - 2) return t; const m = /[.!?…]["”’)]*(?=\s|$)/g; m.lastIndex = Math.max(0, n - 3); const e = m.exec(t); return e ? t.slice(0, e.index + e[0].length) : t; };
  /** He breaks in, without a word yet: they are quiet after this sentence (or at once), and wait for him. */
  async function halt(atOnce) {
    const r = run; if (!r || r.done || r.asked) return; r.asked = true; const g = gen, heard = breakIn(atOnce), among = NEW.has(r.mode); paint();
    try { const d = await api.act(doc.id, 'stop', { heard }); if (g !== gen) return; learn(d); } catch (e) { /* the talk is as it was told last */ }
    if (run === r) { Object.assign(r, endingOf({ why: 'stopped', left: doc.left }, { mode: r.mode, turns: doc.turns })); if (among) onB.dataset.mode = r.mode; onB.textContent = r.go || 'Go on'; paint(); }
  }
  function learn(d) { if (d && d.id && doc && d.id === doc.id) doc = d; }
  async function stream(what, body, mode) {
    const g = gen, heard = breakIn(false) || (run && run.heard) || undefined;
    const r = run = { mode, live: true, done: false, lines: [], passed: [], away: [], who: null, n: 0, left: 0, waits: null, close: null, ask: null, odd: null, text: '', go: '', tool: '', wait: '' }; notice.hidden = true; G.meant(null); paint();
    r.question = body.text || body.task || '';
    let failed = null;
    try { await api.stream(doc.id, what, { ...body, ...(heard ? { heard } : {}), notes: G.notes(body.text || body.task || '') }, { onEvent: (name, d) => { if (g === gen) event(r, name, d); } }); } catch (e) { failed = e; }
    if (g !== gen) return; r.live = false; r.who = null; r.tool = r.wait = '';
    if (failed && !r.lines.length && !r.close) { r.done = true; if (run === r) { if (body.text && !input.value) { input.value = body.text; fit(); const m = [...log.querySelectorAll('.ch-msg.user')].pop(); m?.remove(); } tell(errorOf(failed)); } paint(); return; }
    if (!r.close) r.close = { why: 'lost', left: r.left };
    try { const d = await api.get(doc.id); if (g === gen && run === r) { learn(d); r.close.left = d.left; } } catch (e) { /* what the page has will do */ } paint();
  }
  function event(r, name, d) {
    if (name === 'next') {
      const L = lineOf(d.n, d.who, r); r.lines.push(L); r.who = d.who; r.n = d.n; r.why = d.why; r.tool = r.wait = ''; if (typeof d.left === 'number') r.left = d.left; if (r.old) { L.gone = true; return; } r.passed = r.passed.filter(p => p !== d.who); fresh.delete(d.who);
      if (ctx.board?.writes?.(d.who)) {
        L.lesson = ctx.board.prepare?.(d.who, r.question);
        if (L.lesson && lessonIntent(r.question) !== 'off') r.question = '';
      }
      voices.line(d.n, d.who, { aloud: aloud(d.who) }); G.meant(voices.current ? undefined : d.who);
    } else if (name === 'word') { const L = rows.get(d.n); if (!L || L.gone) return; const a = L.ear.push(d.text), b = L.eye.push(d.text); if (r.old) return; r.tool = ''; L.text += b.show; hear(L, a); L.dirty = true; }
    else if (name === 'tool') { const L = rows.get(d.n); if (d.note && L) L.noted = true; r.tool = d.note ? `${nameOf(r.who)} makes a note…` : `${nameOf(r.who)}: ${toolPhrase(d.name)}`; }
    else if (name === 'end') {
      const L = rows.get(d.n); r.who = null; r.tool = ''; if (!L || L.gone || r.old) { if (L && r.old) voices.end(d.n); return; }
      hear(L, L.ear.end()); L.whole = true; L.how = d.how; L.to_ = d.to && d.to !== HIM && here().includes(d.to) ? d.to : null; if (d.noted) L.noted = true; if (d.odd === HIM) r.odd = d.who; const t = d.text ? clean(d.text, { blocks: EYE }).text : ''; if (t.trim()) L.text = t; L.dirty = true;
      L.lesson?.(d.how === 'spoke' ? L.text : '', L.hasBoard);
      if (!L.text.trim() && !L.acts.length) { voices.forget(d.n); rows.delete(d.n); L.gone = true; L.el?.remove(); if (d.how === 'passed') r.passed.push(d.who); else if (d.how === 'not_reached') { r.away.push(d.who); r.gone = d.who; } else if (d.how === 'failed' || d.how === 'silent') aside(`${nameOf(d.who)} ${howOf(d.how)}.${d.say ? ' ' + d.say : ''}`); }
      else voices.end(d.n, { nothing: !L.text.trim() });
    } else if (name === 'busy') r.wait = 'the model is busy: a moment…';
    else if (name === 'wait_for_you') r.waiting = d.who; else if (name === 'ask') r.ask = d; else if (name === 'page') r.page = d; else if (name === 'close') r.close = d;
    paint();
  }
  /** All of it was heard: why it is quiet now, and what he can do. */
  function settle(r) {
    r.done = true; const c = r.close, who = r.ask ? r.ask.who : r.odd || (c.why === 'wait' ? r.waiting : c.why === 'not_reached' ? r.gone : null);
    Object.assign(r, endingOf({ ...c, who: who ? nameOf(who) : '', tool: r.ask && r.ask.tool }, { mode: r.mode, turns: doc.turns })); r.waits = c.why === 'wait' ? r.waiting : null;
    if (r.gone && c.why !== 'not_reached' && !r.text) r.text = `${nameOf(r.gone)} could not be reached just now.`;
    onB.dataset.mode = r.mode === 'work' ? 'work' : 'talk'; onB.textContent = r.go || 'Go on'; if (r.page) { keep(r.page); if (c.why === 'spent') r.text = `${r.page.who} has written it down.`; } G.meant(null); paint();
  }
  /** What one of them has written down can be taken along: into the clipboard, or as a file.  (It stays with the talk in any case.) */
  function keep(p) {
    const L = rows.get(p.n), box = h('div', 'ci-page'); if (L?.el) L.el.classList.add('ci-written');
    box.append(h('span', 'ci-page-t', `Written down by ${p.who}. It stays with this talk.`),
      btn('ch-btn', 'Copy', '', async e => { try { await navigator.clipboard.writeText(p.text); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = 'It could not be copied'; } }),
      btn('ch-btn', 'Save as a file', '', () => { const a = h('a'); a.href = URL.createObjectURL(new Blob([p.text + '\n'], { type: 'text/plain;charset=utf-8' })); a.download = `talk-${new Date(p.at * 1000).toISOString().slice(0, 10)}-${p.n}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }));
    if (L?.el) { L.el.after(box); if (stuck) log.scrollTop = log.scrollHeight; } else add(box);
  }
  const errorOf = e => { const w = e && e.why, m = e && e.message ? e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.' : ''; return ['nobody', 'too_soon', 'ending', 'alone', 'nothing', 'full', 'last', 'too_long', 'empty'].includes(w) ? { title: 'A moment', body: m } : errorInfo(e, names(here()) || 'They'); };
  function tell(i) { notice.textContent = ''; notice.append(h('div', 'ch-n-t', i.title), h('div', 'ch-n-b', i.body.replace(/\s*(?:Nothing is lost; )?[Yy]our words are back in the box\./, ''))); const a = h('div', 'ch-n-a'); a.append(btn('ch-btn', 'Well', 'Close this note', () => { notice.hidden = true; })); notice.append(a); notice.hidden = false; }

  /* ------------------------------------------------------------------ his hand */
  /** His words: to all of them, to the one he tapped, or an invitation, or a farewell. */
  async function send(text) {
    text = String(text || '').trim(); if (!text || !doc) return; if (text.length > LONG) return tell({ title: 'That is too long', body: `At most ${LONG} letters at a time.` });
    voices.unlock(); input.value = ''; fit(); const g = gen, tapped = to;
    const inv = mayInvite(text) && (await people()) && invitation(text, list.people.filter(p => !here().includes(p.id))); if (g !== gen) return;
    if (inv) { for (const p of inv.who) if (!(await invite(p))) { if (g === gen) { input.value = text; fit(); } return; } if (g !== gen || inv.only) return; }
    if (way) {
      mine(text, tapped);
      if (walk() && leadWords(text, { walking: true })?.do === 'stop') { endWalk(); return; }
      way.words.push(text); return;
    }
    if (!inv && mayGather(text)) return gather();
    const bye = !inv && farewell(text, here().map(p => ({ id: p, ...doc.people[p] }))); if (bye) return bye === EVERYBODY ? C.part() : home(bye);
    if (!inv && (await walkWith(text, tapped, g))) return; if (g !== gen) return;
    const there = !tapped && !inv && whereTo(text); if (there) { to = null; mine(text); return travel(there, text); }
    to = null; mine(text, tapped); stream('say', { text, ...(tapped && here().includes(tapped) ? { to: [tapped] } : {}) }, 'say');
  }

  /* ------------------------------------------------------------------ they walk with him (docs/CIRCLE.md, "They walk with you") */
  let offer = null, before_ = null;                                          // offer: one of them would like to take him somewhere, { who, goal, at }; before_: where they came from last, for "take us back"
  const walk = () => (doc && ctx.together && ctx.together.state.walk) || null;
  /** Who goes ahead: the one he has named or tapped; else whoever has the word, or had it last.  null: nobody is there with a body of his own. */
  function leader(named = null) { const can = here().filter(G.leads); return [named, to, CELINA, run && run.who, rows.get(last)?.who].find(p => p && can.includes(p)) || can[0] || null; }
  const endWalk = () => { ctx.together?.stayHere(); paint(); };
  const kin = s => fold(String(s || '').toLowerCase()).replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:(?:the|a|an|your|our) )+/, '');
  /** How far it is on foot, from him to there: metres, or null when there is no way. */
  function onFoot(at) { const S = G._.S, r = ctx.realm, s = ctx.nav.state, w = S && r && S.kit.walkOf(r), y = s.foot ?? s.y - 1.65; if (!w || !at) return null; const l = w.plan([s.x, s.z, y], [at[0], at[1], at[2] ?? y], 9000); if (!l) return null; let d = 0, x = s.x, z = s.z; for (const q of l) { d += Math.hypot(q[0] - x, q[1] - z); x = q[0]; z = q[1]; } return d; }
  /** Something in this realm: on foot, where it is near enough; else its own address, and they glide there. */
  function stopGoal(s, foot) { const m = onFoot(s.at), at = hereNow(), base = at.place && routeOf(at.place), own = base && ctx.realm.place && at.half ? { hash: `${base}/${at.half}/${s.id}`, title: s.title.replace(/^(The|Her) /, m => m.toLowerCase()), id: at.place, half: at.half } : null, here = { id: s.id, title: s.title }; return m !== null && m <= (foot || !own ? FOOT.far : FOOT.near) ? here : own ? { way: own } : m !== null ? here : null; }
  /** What one of them means by the name in his mark: the names of the sheet (alive/acts.js). */
  function markGoal(p, target) {
    const r = ctx.realm, at = hereNow(), core = ctx.together && ctx.together.core, stops = core && r ? core._stops() : []; let t = null;
    try { t = resolve(target, { spots: stops.map(s => ({ id: s.id, title: s.title })), halves: (r && r.place && r.place.halves) || [], half: at.half, names: (list && list.names) || {}, persona: p, may: openPlaces(p, { owner: true }), place: at.place }); } catch (e) { /* no name of ours */ }
    if (t && t.is === 'spot') return stopGoal(stops.find(s => s.id === t.id), true); const w = t && (t.is === 'place' || t.is === 'half') ? wayTo(t) : null; return w ? { way: w } : null;
  }
  /** What he called the goal: { id, title, far } something in this realm, `way` its own address or null; or { way } another place of the realm; or null: nothing is called that. */
  function goalOf(words, foot, who) {
    const core = ctx.together && ctx.together.core, r = ctx.realm, stops = core && r ? core._stops() : [], doors = core && r ? core._doors() : [], at = hereNow();
    const w = (() => { try { return wish('Take us to ' + words, { place: at.place, half: at.half, persona: who || '', who: who ? nameOf(who) : '', people: (list?.people || []).map(p => ({ id: p.id, name: p.short })) }); } catch (e) { return null; } })(), far = w && w.to ? wayTo({ ...w.to, stop: w.stop }) : null;
    const s = goalIn(words, stops) || (w && w.stop && !far && stops.find(x => x.id === w.stop)), d = !s && goalIn(words, doors), sure = s && kin(words).startsWith(kin(s.title));
    if (s && (sure || foot || !far)) { const g = stopGoal(s, foot); if (g) return g; }
    // a door to it that is near: on foot through the door, if he wants to walk
    const door = far && foot ? doors.find(x => x.go === far.hash) : !far && d; if (door) { const m = onFoot(door.at); if (m !== null && m <= FOOT.far) return { id: door.go, title: door.title }; const q = placeRoute(door.go), p = q && placeById(q.place); if (!far && p) return { way: { hash: door.go, title: p.title.replace(/^The /, 'the '), id: scopeOf(p), half: '' } }; }
    return far ? { way: far } : null;
  }
  /** One of them goes ahead, on foot; the others walk along (figure/walk-along.js).  -> true when it has begun */
  async function goAhead({ who, goal = null }) { if (!who || !ctx.together) return false; unask(); const r = await ctx.together.lead({ persona: who, quiet: true, ...(goal ? { to: goal.id } : {}) }); if (!r.ok && r.say) aside(r.say + '.'); paint(); return r.ok; }
  /** He asks them to lead him, to walk with him, to take him somewhere, or to stop (alive/lead-words.js).  -> true: it is done, and his words are said; false: they are words like others. */
  async function walkWith(text, tapped, g) {
    if (!ctx.together) return false; const f = leadWords(text, { people: here().map(p => ({ id: p, ...doc.people[p] })), walking: !!walk() }), o = offer;
    // Resolve the addressee before choosing a walking guide. The default
    // guide may be a different companion from the one being addressed.
    const addressed = f?.who || tapped;
    if (here().includes('einstein') && (!addressed || addressed === 'einstein')) {
      const request = wish(text, { persona: 'einstein', who: nameOf('einstein'), place: hereNow().place });
      const dest = request?.to && wayTo({ ...request.to, stop: request.stop });
      if (dest && officeRoute(dest.hash)) {
        to = null; mine(text, tapped);
        await travel(dest, text, 'einstein');
        return true;
      }
    }
    if (o && !f) { if (consents(text, { place: [o.goal ? o.goal.title || o.goal.way.title : ''], who: nameOf(o.who) })) { unask(); return take(o.who, o.goal, text, tapped); } unask(); if (declines(text)) return false; }
    if (!f) return false; const said = p => { mine(text, tapped); to = null; stream('say', { text, ...(p && here().includes(p) ? { to: [p] } : {}) }, 'say'); return true; };
    if (f.do === 'stop') { if (!walk()) return false; endWalk(); if (!f.only) return false; mine(text, tapped); to = null; aside('You stay here, and they with you.'); return true; }
    if (f.do === 'on') { ctx.together.walkOn(); if (!f.only) return false; mine(text, tapped); to = null; return true; }
    if (f.to || f.there) await Promise.race([Promise.all([ctx.together.load().catch(() => {}), people()]), rest(3000)]); if (g !== gen) return true;
    let goal = null; const who = leader(f.who || tapped);
    if (f.there) { if (o && o.goal) goal = o.goal; else for (const L of [...rows.values()].filter(L => L.who !== HIM && L.text).slice(-4).reverse()) { let p = null; try { p = promised(L.text, { place: hereNow().place, persona: L.who, who: nameOf(L.who), people: (list?.people || []).map(p => ({ id: p.id, name: p.short })) }, true); } catch (e) { /* no place in it */ } const w = p && p.to && wayTo({ ...p.to, stop: p.stop }); if (w) { goal = { way: w }; break; } } if (!goal) return false; }
    else if (f.back) { if (!before_ || before_.hash === location.hash) return false; goal = { way: before_ }; }
    else if (f.to) {
      if (f.activity) {
        const stop = goalIn(f.to, ctx.together.core?._stops() || []);
        if (stop?.id === 'board' && ctx.board?.writes?.(who)) return false;
        if (stop) goal = stopGoal(stop, true);
      } else goal = goalOf(f.to, !!who || f.foot, f.who || who);
      if (!goal && !f.sure) return false;
    }
    if (g !== gen) return true; const absent = f.who && f.who !== who ? f.who : null;
    if (!who && !(goal && goal.way)) { mine(text, tapped); to = null; aside('None of them is here in person, so nobody can walk ahead of you. The talk goes on.'); stream('say', { text, ...(tapped ? { to: [tapped] } : {}) }, 'say'); return true; }
    if (goal && goal.way) { const all = !who && f.foot; to = null; mine(text, tapped); if (all) aside('None of them is here in person to walk ahead: you go there without a walk, and they come along by voice.'); travel(goal.way, text, who); return true; }
    if (absent) { const as = nameOf(absent); setTimeout(() => { if (g === gen) aside(`${as} is here only by voice: ${nameOf(who)} leads the way.`); }, 0); }
    if (!(await goAhead({ who, goal }))) return g !== gen || said(tapped); return g === gen ? said(tapped || who) : true;
  }
  /** What one of them has offered, and he said yes to. */
  async function take(p, goal, text = '', tapped = null) { const g = gen; if (text) mine(text, tapped); to = null; if (goal && goal.way) travel(goal.way, text, leader(p)); else { const who = G.leads(p) ? p : leader(); if (!who) aside('None of them is here in person, so nobody can walk ahead of you.'); else await goAhead({ who, goal }); if (text && g === gen) stream('say', { text, to: [p] }, 'say'); } return true; }
  function unask() { offer = null; asks.hidden = true; asks.textContent = ''; }
  /** One of them would like to take him somewhere (`[[go walk]]`, `[[go NAME]]`).  Whoever leads him already goes there; else he is asked: nobody is ever carried off. */
  async function wants(p, target) {
    if (!doc || doc.alone || way || !ctx.together || !here().includes(p) || ctx.nav.mode === 'oracle') return; const g = gen; await Promise.race([Promise.all([ctx.together.load().catch(() => {}), people()]), rest(3000)]); if (g !== gen || way || !here().includes(p)) return;
    const w = walk(), any = /^(?:a )?walk$/.test(kin(target)), goal = any ? null : markGoal(p, target); if (!any && !goal) return;
    if (w && w.persona === p) { if (goal && !goal.way) goAhead({ who: p, goal }); if (any || !goal.way) return; } if (!goal && (w || !leader(p))) return; if (goal && !goal.way && !leader(p)) return;
    unask(); offer = { who: p, goal, at: performance.now() }; const title = goal ? (goal.title || goal.way.title).replace(/^(The|Her) /, m => m.toLowerCase()) : '';
    asks.append(h('p', 'ci-ask-t', title ? `${nameOf(p)} would like to take you to ${title}.` : `${nameOf(p)} would like to go for a walk with you.`), btn('ci-b gold', 'Come along', '', () => { const o = offer; unask(); if (o) take(o.who, o.goal); }), btn('ci-b', 'Not now', '', () => { unask(); paint(); })); asks.hidden = false; if (stuck) log.scrollTop = log.scrollHeight;
  }

  /* ------------------------------------------------------------------ all of them go somewhere */
  const hereNow = () => { const r = ctx.realm; return { place: addressOf(r), half: (r && r.place && r.place.half) || '' }; };
  /** A place that is open to him: { hash, title, id, half }, or null where there is none, or they are there. */
  function wayTo(t) {
    const at = hereNow(); if (!t || (t.is !== 'half' && !openPlaces('').includes(t.id) && !/^temple:[a-z0-9]/.test(t.id))) return null; const id = t.is === 'half' ? at.place : t.id, half = t.is === 'half' ? t.id : t.half || '';
    if (id === at.place && (!half || half === at.half)) return null; const base = routeOf(id); if (!base) return null; const p = placeOfScope(id), own = id.startsWith('temple:') && list?.people.find(x => 'temple:' + x.id === id);
    const title = (p && half && roomTitle(p.id, half)) || (p && half && ctx.realm?.place?.titles?.[half]) || (p ? p.title : own ? `${own.short}\u2019s temple` : 'the temple');
    return { hash: base + (half ? '/' + half + (t.stop ? '/' + t.stop : '') : ''), title: title.replace(/^(The|Her) /, m => m.toLowerCase()), id, half };
  }
  /** In a talk of several he names a place, as he would to one of them (alive/wish.js). */
  const whereTo = text => { let w = null; try { w = wish(text, { place: hereNow().place, people: (list?.people || []).map(p => ({ id: p.id, name: p.short })) }); } catch (e) { /* then they are words */ } return w && w.to ? wayTo({ ...w.to }) : null; };
  const there = w => { const r = ctx.realm, at = hereNow(); return location.hash === w.hash && window.__templeReady !== false && !!r && at.place === w.id && (!w.half || at.half === w.half); };
  const rest = ms => new Promise(r => setTimeout(r, ms));
  /** They go there, all of them; what he said is said where they arrive.  He turns off somewhere else: then it is said there. */
  async function travel(w, text, guide = null) {
    const g = gen, from = location.hash; unask(); if (walk()) ctx.together.end(); way = { ...w, words: text ? [text] : [] }; paint(); if (run && !run.done) await halt(false); if (g !== gen) return;
    // whoever is there in person belongs to his company from this moment, and so goes through the door with him (figure/summon.js); nobody waits long for the code of it
    await Promise.race([Promise.all(here().filter(p => G.inPerson(p)).map(G.come)), rest(1500)]); if (g !== gen) return;
    const trip = guide && !officeRoute(w.hash) && ctx.nav?.mode === 'pilgrim' && await ctx.together.lead({ persona: guide, to: w.hash, quiet: true });
    if (g !== gen) return;
    if (!trip?.ok) ctx.go(w.hash);
    else {
      const result = await trip.there;
      if (g !== gen) return;
      if (!result.ok) {
        const words = way.words.join('\n'); way = null; paint();
        if (words) stream('say', { text: words }, 'say');
        return;
      }
    }
    for (const t = performance.now(); g === gen && performance.now() - t < 90000 && !there(w); await rest(100)) if (location.hash !== w.hash && location.hash !== from) break;
    // whoever lives there is given a moment to be there: he belongs to the talk from its first word
    for (const t = performance.now(); g === gen && performance.now() - t < 8000 && here().some(p => livesAt(p, w) && !G.inPerson(p)); await rest(100)) if (ctx.realm?.living?.state === 'failed') break;
    if (g !== gen) return; settled = ctx.realm; const words = way.words.join('\n'); way = null; paint(); for (const p of here()) joined(p, true);
    if (words) stream('say', { text: words, ...(guide && here().includes(guide) ? { to: [guide] } : {}) }, 'say');
  }
  const livesAt = (p, w) => w.id === 'temple:' + p || w.id === 'house:' + p;

  let holdT = 0;
  /** What his microphone heard: into the box, and sent after a beat (typing in it holds it). */
  function said(text) { input.value = (input.value.trim() ? input.value.trim() + ' ' : '') + text; fit(); clearTimeout(holdT); const v = input.value; holdT = setTimeout(() => { holdT = 0; if (input.value === v) send(v); }, 700); }
  function go(mode, words = '') { if (!doc || (run && !run.done)) return; voices.unlock(); work.hidden = true; if (words) mine(words); stream('go', { mode, ...(words ? { task: words } : {}) }, mode); }
  work.addEventListener('submit', e => { e.preventDefault(); const t = task.value.trim(); if (!t) return; task.value = ''; go('work', t); });
  task.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { work.hidden = true; input.focus(); } });
  function fit() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 132) + 'px'; paint(); }
  const coarse = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  input.addEventListener('input', () => { fit(); if (holdT) { clearTimeout(holdT); holdT = 0; aside('Held: you are editing what you said. Send it when ready.'); } if (run && !run.done && (NEW.has(run.mode) || run.lines.length > 1) && input.value.trim()) halt(false); });      // (they are talking among themselves, or handing the word on, and he begins to write: they finish the sentence and listen)
  input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); escape(); } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && !coarse()) { e.preventDefault(); send(input.value); } });
  form.addEventListener('submit', e => { e.preventDefault(); if (sendB.dataset.is === 'true') halt(true); else send(input.value); });
  function escape() { if (!slot.hidden) return toggleCard(false); if (mic.cancel()) return; if (run && !run.done) halt(true); else C.close(); }
  window.addEventListener('keydown', e => { if (!open || e.key !== 'Escape' || e.metaKey || e.ctrlKey || e.altKey) return; const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; e.stopImmediatePropagation(); e.preventDefault(); escape(); }, true);

  /* ------------------------------------------------------------------ who can come, who goes, which talks rest */
  async function people(again) { if (!list || again || performance.now() - listAt > 20000) { try { list = await api.all(); listAt = performance.now(); } catch (e) { if (!list) return null; } } return list; }
  async function invite(p, from = null) {
    const g = gen; try { const d = await api.act(doc.id, 'invite', { who: p, ...(from && from.who === p ? { from } : {}) }); if (g !== gen) return false; learn(d); } catch (e) { if (g === gen) tell(errorOf(e)); return false; }
    fresh.add(p); await meet(p); names_(); if (!way) joined(p); strip(); return true;
  }
  /** In person, where there is a living figure and room for it; else by voice.  Never as anything else. */
  const came = new Map();                                                    // how each of them was there when he was told of it last: 'person' or 'voice'
  async function joined(p, again = false) { const g = gen, id = doc.id, how = await G.come(p), as = how === 'voice' ? 'voice' : 'person'; if (!doc || doc.id !== id || !here().includes(p)) return; if (g !== gen || !open) { came.set(p, as); strip(); return; } strip(); if ((again && came.get(p) === as) || how === 'with') { came.set(p, as); return; } came.set(p, as); aside(how === 'here' ? `${nameOf(p)} is with you.` : how === 'comes' ? `${nameOf(p)} is on the way to you.` : `${nameOf(p)} joins you by voice.`); paint(); }
  async function home(p) {
    if (here().length < 2) return C.part(); if (run && !run.done) await halt(false); const g = gen; try { const d = await api.act(doc.id, 'leave', { who: p }); if (g !== gen) return; learn(d); } catch (e) { if (g === gen) tell(errorOf(e)); return; }
    aside(`${nameOf(p)} has gone home.`); G.go(p); came.delete(p); if (to === p) to = null; names_(); paint(); strip();
  }
  function toggleCard(on = slot.hidden) { slot.textContent = ''; slot.hidden = !on; whoBtn.classList.toggle('on', on); if (on) slot.append(card({})); }
  /** Who is here, who can come and where they are, and the talks that rest. */
  function card({ who = null, sid = null, done = () => toggleCard(false) } = {}) {
    const box = h('div', 'ci-card'), l = h('ul', 'ci-list'); box.append(l); l.append(h('li', 'ci-none', 'Asking who is there…'));
    const item = (p, name, sub_, act, label, fn, dim) => { const i = h('li', 'ci-o' + (dim ? ' dim' : '')), t = h('div', 'ci-o-t'); t.append(h('span', 'ci-o-n', name), h('span', 'ci-o-d', sub_)); i.append(t); if (act) i.append(btn('ci-b', act, label, fn)); l.append(i); return i; };
    const paintCard = async (again) => {
      const d = await people(again); l.textContent = ''; if (!d) { l.append(h('li', 'ci-none', 'That could not be found out just now.')); return; }
      const now_ = doc && open ? here() : who ? [who] : [];
      if (doc && open) for (const p of now_) item(p, doc.people[p].name, G.inPerson(p) ? 'here with you' : 'here by voice', 'Send home', `Send ${nameOf(p)} home`, async () => { await home(p); if (open) paintCard(); });
      if (doc && open && now_.length > 1) { const i = h('li', 'ci-all'); i.append(btn('ci-b', 'Send everybody home', 'They all go home, and the talk rests', () => C.part())); l.append(i); }
      const rest = d.resting.filter(r => !(doc && open && r.id === doc.id)), again_ = (some, title) => { if (some.length) l.append(h('li', 'ci-t', title)); for (const r of some) { const i = item(r.id, r.who.length < 3 ? listed(r.who) : r.who.join(', '), `${r.title ? '“' + r.title + '” · ' : ''}${when(r.at)}`, 'Go on', 'Go on with this talk', async () => { if (await C.resume(r.id)) done(); }); const x = btn('ci-x', '×', 'Forget this talk', async () => { if (!x.classList.contains('sure')) { x.classList.add('sure'); x.textContent = 'Forget it?'; return; } try { await api.act(r.id, 'close', { forget: true }); } catch (e) { /* it was gone */ } paintCard(true); }); i.append(x); } };
      again_(doc && open ? [] : rest.slice(0, 1), 'Your last talk with several'); if (rest.length && !(doc && open)) l.append(h('li', 'ci-t', 'Who can come'));
      const rank = p => (G.inPerson(p.id) ? 0 : G.how(p.id) === 'comes in person' ? 1 : 2) + (p.near ? 0 : 4), could = d.people.filter(p => !now_.includes(p.id)).sort((x, y) => rank(x) - rank(y));      // (who can be there in person first)
      if (!could.length) l.append(h('li', 'ci-none', 'Nobody else can come.'));
      for (const p of could) item(p.id, p.name, `${G.whereIs(p.id)} · ${p.near ? G.how(p.id) : 'cannot be reached now'}`, p.near ? 'Invite' : '', `Invite ${p.name}`, async e => { e.target.disabled = true; if (doc && open) { if (await invite(p.id)) paintCard(); else done(); } else if (await C.begin([...(who ? [who] : []), p.id], { from: who && sid ? { who, session_id: sid } : null, say: t => { box.prepend(h('p', 'ci-none', t)); } })) done(); else e.target.disabled = false; }, !p.near);
      again_(rest.slice(doc && open ? 0 : 1, 12), 'Talks that rest');
    };
    paintCard(true); return box;
  }

  /* ------------------------------------------------------------------ a gathering: he calls several at once, without a talk of two before it */
  let hall = null;
  async function gather(with_ = []) {
    if (hall) { hall.close(); return; }
    const box = h('section', 'ci-hall panel'), l = h('ul', 'ci-list'), says_ = h('p', 'ci-none'), about = h('input', 'ci-task'), go_ = btn('btn primary', 'Call them together', '', () => call()), pick = new Set(doc ? here() : with_), was = document.activeElement; about.type = 'text'; about.maxLength = 600; about.placeholder = 'What shall it be about? (optional)'; about.setAttribute('aria-label', 'What it shall be about');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'A gathering of minds'); const top = h('header', 'ci-hall-h'); top.append(h('h2', 'ci-hall-t', 'A gathering of minds'), btn('ch-x', '×', 'Close', () => hall.close())); const foot = h('div', 'ci-hall-f'); foot.append(about, go_); box.append(top, says_, l, foot);
    for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove', 'mousedown']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); hall.close(); } }); about.addEventListener('keydown', e => { if (e.key === 'Enter' && !go_.disabled) { e.preventDefault(); call(); } });
    hall = { close() { if (!hall) return; hall = null; box.classList.remove('on'); setTimeout(() => box.remove(), 220); (was && document.contains(was) && was !== document.body ? was : document.getElementById('view'))?.focus?.({ preventScroll: true }); } };
    (document.getElementById('hud') || document.body).append(box); box.classList.add('ui-live'); requestAnimationFrame(() => box.classList.add('on')); says_.textContent = 'Asking who is there…'; go_.disabled = true;
    const d = await people(true); if (!hall) return; if (!d) { says_.textContent = 'That could not be found out just now.'; return; } const most = d.most || 8;
    const count_ = () => { go_.disabled = !pick.size; go_.textContent = pick.size > 1 ? `Call these ${count(pick.size)}` : 'Call them together'; says_.textContent = pick.size >= most ? `${count(most).replace(/^./, c => c.toUpperCase())} at most at one time.` : `Choose up to ${count(most)}. They come to you, know who is here, and pass the word among themselves; you can speak whenever you like.`; for (const b of l.querySelectorAll('.ci-pick')) b.disabled = b.dataset.off === '1' || (!pick.has(b.dataset.p) && pick.size >= most); };
    const rank = p => (G.how(p.id) === 'comes in person' || G.inPerson(p.id) ? 0 : 1) + (p.near ? 0 : 4); l.textContent = '';
    for (const p of [...d.people].sort((a, b) => rank(a) - rank(b))) { const i = h('li'), b = btn('ci-pick', '', '', () => { if (pick.has(p.id)) pick.delete(p.id); else pick.add(p.id); b.setAttribute('aria-checked', String(pick.has(p.id))); count_(); }); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', String(pick.has(p.id))); b.dataset.p = p.id; b.dataset.off = p.near ? '' : '1'; b.append(h('span', 'ci-o-n', p.name), h('span', 'ci-o-d', !p.near ? 'cannot be reached now' : G.inPerson(p.id) ? 'here with you' : G.how(p.id))); i.append(b); l.append(i); }
    count_(); l.querySelector('.ci-pick:not(:disabled)')?.focus({ preventScroll: true });
    async function call() {
      const ids = [...pick], text = about.value.trim(); if (!ids.length) return; go_.disabled = true; says_.textContent = 'They are being asked…';
      if (doc) { const off = here().filter(p => !pick.has(p)); C.show(); for (const p of ids) if (!here().includes(p) && !(await invite(p))) break; for (const p of off) if (here().length > 1) await home(p); } else if (!(await C.begin(ids, { say: t => { says_.textContent = t; } }))) { go_.disabled = false; return; }
      hall?.close(); if (text) send(text); else if (!coarse()) input.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------ each frame */
  /** Where they stood before this place, however they came here: "take us back". */
  let stood = null; function noteWhere() { const r = ctx.realm; if (!r || (stood && stood.r === r)) return; if (stood && stood.at.id) before_ = stood.at; const at = hereNow(), p = placeOfScope(at.place); stood = { r, at: { hash: location.hash, title: (p ? p.title : 'where you were').replace(/^The /, 'the '), id: at.place, half: at.half } }; }
  function loop(t) {
    if (!doc) return; noteWhere(); tick = requestAnimationFrame(loop); const s = t || performance.now(), dt = before ? Math.min(0.1, (s - before) / 1000) : 0.016; before = s; if (s - (loop.kept || -1e9) > 60000) { loop.kept = s; keepCompany(); }
    if (!open) { G.frame({ dt, away: true }); if (s - (loop.at || 0) > 700) { loop.at = s; strip(); } return; }
    const v = voices.tick(), l = v.line, L = l && rows.get(l.n), read = v.read;
    if (L) { if (L.dirty && (L.whole || s - L.at > 220)) show(L); acted(L, l.aloud && l.p && !read ? (v.sound ? voices.heard?.letters ?? 0 : -1) : (s - (L.t0 ||= s)) / 1000 * 19); }
    G.frame({ dt, speaking: l ? l.who : null, sound: v.sound || !!read, level: v.sound ? v.level : read ? 0.16 + 0.1 * Math.sin(s / 71) * Math.sin(s / 233) : 0, to: L && (L.to_ || (run && NEW.has(run.mode) ? 'another' : HIM)), hisTurn: mic.phase === 'recording' || !!input.value });
    const w = l && !G.inPerson(l.who) ? l.who : null; if (sig.dataset.p !== (w || '')) { sig.dataset.p = w || ''; sig.textContent = ''; sig.hidden = !w; if (w) { const c = sigilCanvas(w, folk.get(w)?.hex, 192); c.setAttribute('aria-hidden', 'true'); sig.append(c, h('span', 'ci-sig-n', nameOf(w))); sig.style.setProperty('--face', folk.get(w)?.hex || '#e7c97a'); } } if (w) sig.style.setProperty('--lvl', Math.min(1, (v.sound ? v.level : 0.1) * 5).toFixed(2));
    if (run && !run.done && !run.live && run.close && !voices.busy) settle(run);
    if (s - (loop.at || 0) > 150) { loop.at = s; paint(); }
  }

  /* ------------------------------------------------------------------ open, mini, close */
  const small = () => !!(window.matchMedia && window.matchMedia('(max-width: 640px), (max-height: 500px) and (pointer: coarse)').matches);
  function setMini(on, his) { if (his) ls.set(MINI_KEY, on ? '1' : '0'); root.classList.toggle('mini', on); if (on) input.blur(); else { fit(); stuck = true; log.scrollTop = log.scrollHeight; } fitView(); }
  const vv = window.visualViewport; function fitView() { if (!vv) return; const kb = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)); root.style.setProperty('--ch-kb', kb + 'px'); root.style.setProperty('--ch-vh', vv.height + 'px'); root.classList.toggle('kb', kb > 80); }
  if (vv) { vv.addEventListener('resize', fitView); vv.addEventListener('scroll', fitView); } window.addEventListener('resize', () => { if (open && root.classList.contains('mini') && !small()) setMini(false); });
  /** away: they are with him, and the page stays put away. */
  function stage(d, going = false, away = false) {
    if (doc && doc.id !== d.id) G.end(); gen++; doc = d; open = !away; came.clear(); way = going ? { title: 'them', words: [] } : null; settled = null; run = null; last = null; to = null; rows.clear(); folk.clear(); fresh.clear(); log.textContent = ''; notice.hidden = true; toggleCard(false); work.hidden = true; input.value = ''; stuck = true; before = 0; sub = '';
    if (!away) lay();
    for (const l of d.lines) { if (l.who === HIM) { if (l.text) mine(l.text, l.to && l.to.length === 1 && here().length > 1 ? l.to[0] : null); } else if (l.text) { const L = lineOf(l.n, l.who, null); Object.assign(L, { shown: true, whole: true, over: true, how: l.how, noted: l.noted, to_: l.to && l.to !== HIM ? l.to : null, text: clean(l.text, { blocks: EYE }).text }); show(L); const p = d.pages.find(x => x.n === l.n); if (p) keep(p); } }
    if (!d.lines.length) { const g = h('div', 'ch-greet'); g.append(h('div', 'ch-greet-t', `${names(d.here)} ${d.here.length > 1 ? 'are' : 'is'} listening.`), h('div', 'ch-greet-s', 'Speak to all of them, or to one by name. Or let them talk with each other.')); log.append(g); }
    else if (d.left > 0 && !d.alone) { run = { mode: d.mode, done: true, live: false, lines: [], passed: [], away: [], ...endingOf({ why: 'stopped', left: d.left }, { mode: d.mode }) }; onB.dataset.mode = d.mode; onB.textContent = 'Go on'; }
    setMini(small() && ls.get(MINI_KEY) !== '0' && !(ls.get(MINI_KEY) === null)); names_(); paint(); cancelAnimationFrame(tick); loop(); if (!away) appear(); keepCompany(); strip();
    Promise.all(d.here.map(meet)).then(() => { if (!doc || doc.id !== d.id) return; for (const L of rows.values()) show(L);      // (also when he has put the page away by now: they come all the same)
      strip(); if (!going) for (const p of d.here) { if (away) G.back(p).then(how => { came.set(p, how === 'voice' ? 'voice' : 'person'); strip(); }); else if (G.inPerson(p)) { came.set(p, 'person'); G.come(p); } else joined(p); } });      // (going: they are asked where they arrive)
  }
  function lay() {
    const old = document.querySelector('.ch:not(.ci)'); (document.getElementById('hud') || document.body).insertBefore(root, old && old.parentNode?.id === 'hud' ? old : null);        // before the talk of two: whoever asks the page where a talk lies finds this one
    try { ctx.chat?.close?.(); } catch (e) { /* none was open */ }
  }
  function appear() { fitView(); requestAnimationFrame(() => { if (open) root.classList.add('shown'); }); if (!coarse()) input.focus({ preventScroll: true }); }

  /* ------------------------------------------------------------------ his company: the page is put away, and they stay with him */
  const keepCompany = () => ls.set(COMPANY, doc ? JSON.stringify({ id: doc.id, at: Date.now() }) : '');
  const st = h('section', 'ci-with panel'), stT = h('p', 'ci-with-t'), stGo = btn('btn quiet', 'Send them home', 'They all go home, and the talk rests', () => C.part()); st.setAttribute('role', 'region'); st.setAttribute('aria-label', 'Who is with you'); st.hidden = true;
  { const b = h('div', 'ci-with-b'); b.append(btn('btn primary', 'Speak', 'Open the talk with them', () => C.show()), stGo); st.append(stT, b); st.classList.add('ui-live'); for (const ev of ['pointerdown', 'pointerup', 'wheel', 'touchstart', 'touchmove']) st.addEventListener(ev, e => e.stopPropagation(), { passive: true }); }
  let stSays = '';
  /** Who is with him, in one line: those who are there, and those who listen from afar. */
  function strip() {
    const on = !!doc && !open; if (st.hidden === on) st.hidden = !on; if (!on) return; if (!st.isConnected) (document.getElementById('hud') || document.body).append(st);
    const near = here().filter(p => came.get(p) !== 'voice'), far = here().filter(p => !near.includes(p)), t = [near.length ? `${near.length > 4 ? count(near.length).replace(/^./, c => c.toUpperCase()) + ' of them' : names(near)} ${near.length > 1 ? 'are' : 'is'} with you` : '', far.length ? `${far.length > 3 ? count(far.length) + ' more' : names(far)} by voice` : ''].filter(Boolean).join(', ');
    if (t !== stSays) { stSays = t; stT.textContent = t; stGo.textContent = here().length > 1 ? 'Send them home' : 'Send home'; }
  }
  const C = {
    get isOpen() { return open; }, get speaking() { return !!voices.current; }, get id() { return doc && doc.id; }, holds: p => open && here().includes(p),
    card, people, gather,
    async begin(ids, { from = null, say = null, going = false } = {}) {
      voices.unlock();
      if (doc && !open) {                                                       // some walk with him already: whoever is asked now joins them
        const more = ids.filter(p => !here().includes(p)); C.show(); const g = gen; if (going) { way = { title: 'them', words: [] }; paint(); }
        for (const p of more) if (!(await invite(p, from))) { if (g === gen) { way = null; paint(); } return false; } return g === gen;
      }
      const g = gen;
      try { const d = await api.act('', 'new', { with: ids, place: addressOf(ctx.realm) || '', ...(from && from.session_id ? { from } : {}) }); if (g !== gen) return false; stage(d, going); return true; } catch (e) { const i = errorOf(e); if (open) tell(i); else say?.(i.body.replace(/ Nothing is lost; your words are back in the box\./, '')); return false; }
    },
    async resume(id) { voices.unlock(); if (doc && doc.id === id) { C.show(); return true; } try { const d = await api.get(id); if (doc) C.part(true); stage(d); return true; } catch (e) { return false; } },
    /** From the talk of two: did he ask somebody to join them?  Then it is done, and his other words are said to all. */
    async invited(text, who, sid, say) {
      if (open || !(await people()) || !list.people.some(p => p.id === who)) return false; const m = invitation(text, list.people.filter(p => p.id !== who)); if (!m) return false;
      if (!(await C.begin([who, ...m.who], { from: sid ? { who, session_id: sid } : null, say }))) return true; if (!m.only) { mine(text); stream('say', { text }, 'say'); } return true;
    },
    /** From the talk of two: did he ask to meet somebody, or to work with them?  Then the talk goes on as one of several, where that one is at home or where he said; this one comes along, and his words are said there to all.
     *  Whoever cannot be reached is not promised: then it stays a talk of two (and she takes him where he asked to go). */
    async met(text, who, sid, say) {
      if (open || !(await people()) || !list.people.some(p => p.id === who)) return false; const at = hereNow(), m = meeting(text, { people: list.people, persona: who, who: list.people.find(p => p.id === who).short, ...at, homes: (await ctx.once('meta', () => ctx.api.x.meta()).catch(() => null))?.homes || {} });
      if (!m) return false; const ids = m.who.slice(0, (list.most || 8) - 1), w = m.to && wayTo(m.to); if ((m.to && !w) || ids.some(p => !list.people.find(x => x.id === p).near)) return false;
      if (!(await C.begin([...ids, who], { from: sid ? { who, session_id: sid } : null, say, going: !!w }))) return true; mine(text); if (w) travel(w, text); else stream('say', { text }, 'say'); return true;
    },
    tap(p) { if (!open) return; if (!here().includes(p)) { toggleCard(true); return; } to = to === p ? null : p; paint(); if (!coarse() && !root.classList.contains('mini')) input.focus({ preventScroll: true }); },
    say: send, go, halt,
    /** The page is put away.  Whoever is speaking is quiet; they all stay with him. */
    close() {
      if (!open) return; const id = doc.id, heard = breakIn(true); open = false; way = null; gen++; clearTimeout(holdT); holdT = 0; mic.shutdown(); toggleCard(false); G.quiet(); root.classList.remove('shown'); root.remove(); input.blur();
      if (heard) api.act(id, 'stop', { heard }).then(d => { if (doc && doc.id === id && !(run && !run.done)) { learn(d); if (run) { Object.assign(run, endingOf({ why: 'stopped', left: d.left }, { mode: run.mode, turns: d.turns })); if (NEW.has(run.mode)) onB.dataset.mode = run.mode; onB.textContent = run.go || 'Go on'; } } }).catch(() => {}); keepCompany(); strip();
    },
    show() { if (!doc || open) return; voices.unlock(); open = true; stuck = true; lay(); strip(); names_(); paint(); setMini(root.classList.contains('mini') && small()); appear(); log.scrollTop = log.scrollHeight; },
    walks: p => !!doc && !open && here().includes(p),
    leads: p => !!doc && here().includes(p) && G.leads(p), leader: () => (doc ? leader() : null),
    home: p => (doc && here().includes(p) ? home(p) : Promise.resolve()),
    part(quiet) {
      if (!doc) return; const id = doc.id, who = names(here()), walks = [...G._.invited].some(p => G.inPerson(p)), heard = open ? breakIn(true) : null; if (open) mic.shutdown(); open = false; way = null; gen++; clearTimeout(holdT); holdT = 0; cancelAnimationFrame(tick); G.end(); toggleCard(false); root.classList.remove('shown'); root.remove(); doc = null; run = null; came.clear(); keepCompany(); strip();
      api.act(id, 'close', heard ? { heard } : {}).catch(() => {}); listAt = -1e9; if (!quiet) setTimeout(() => { try { if (!doc) ctx.hud?.toast?.(`Your talk with ${who} rests. You find it again under Invite.`); } catch (e) { /* no line for it */ } }, walks ? 4200 : 0);
    },
    /** The page was loaded anew, and they had been with him: they are again.  Nothing is said, and the page stays put away. */
    async restore() {
      let k = null; try { k = JSON.parse(ls.get(COMPANY) || 'null'); } catch (e) { /* none */ } if (!k || !k.id || doc) return false; if (!(Date.now() - k.at < DAY)) { ls.set(COMPANY, ''); return false; }
      try { const d = await api.get(k.id); if (doc || !d.here.length) return false; stage(d, false, true); return true; } catch (e) { if (e && (e.status === 404 || e.status === 403)) ls.set(COMPANY, ''); return false; }
    },
    /** For the tests and the console. */
    _: { voices, G, mic, folk, rows, get doc() { return doc; }, get run() { return run; }, get last() { return last; } },
  };
  return C;
}
