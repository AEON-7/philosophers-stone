// Our own part of the page, beside the world's client (js/main.js): the first start, the button that keeps a stone, what is held out, the panel of the work,
// and the quiet place for support.  It waits until the world stands and uses only what the client offers: ctx, ctx.chat, ctx.hud.
import { SUPPORT, STARTED, withRealm } from './world.js';
import { h, ask } from './ui.js';

const quiet = new URLSearchParams(location.search).has('shot');
const until = (f, ms = 60000) => new Promise((ok, no) => { const t0 = Date.now(), look = () => { const v = f(); if (v) ok(v); else if (Date.now() - t0 > ms) no(new Error('the world did not come')); else setTimeout(look, 100); }; look(); });
const world = (again, at) => import('./begin.js').then(m => m.begin({ again, at })).catch(e => console.error(e));

(async () => {
  const { ctx } = await until(() => window.__empyrean);
  if (ctx.audio && withRealm('musichall') && !quiet) {
    import('../music/songs.js').then(({ createSongs }) => { ctx.songs ??= createSongs(ctx); })
      .catch(e => console.warn('Music shelf unavailable:', e.message));
  }
  if (!STARTED && !quiet) world(false);
  const chat = await until(() => ctx.chat), work = o => import('./keep.js').then(m => m.stones(ctx, { ...o, world: at => world(true, typeof at === 'string' ? at : '') }));

  // A deep link can open chat before the lazy companion controls finish loading.
  // Attach them to that same conversation without requiring a close and reopen.
  const bindWalking = async () => {
    const slot = document.querySelector('.ch-pair');
    if (!slot || slot.firstChild) return;
    const together = ctx.together || await until(() => ctx.together, 10000).catch(() => null);
    if (together && chat.isOpen && !slot.firstChild) slot.append(together.pair(() => chat.persona));
  };
  chat.on('opened', bindWalking);
  if (chat.isOpen) bindWalking();

  // ---- "Speak here", at a place that grew from a talk, takes up that talk; so does chat.open(persona, { session })
  const SID = p => 'temple-chat-sid:' + p, open = chat.open;
  chat.open = async (p, o = {}) => {
    p = String(p || '').toLowerCase(); let { place, session, ...rest } = o;
    if (place && !session) session = ((await ask('/x/talks/' + encodeURIComponent(p)).catch(() => ({}))).talks || []).map(t => t.id).find(id => 'pl-' + id.slice(-8) === place);
    if (!session) return open(p, o);
    if (chat.persona === p && chat.isOpen && sessionStorage.getItem(SID(p)) !== session) chat.close();
    sessionStorage.setItem(SID(p), session); return open(p, rest);
  };

  // ---- the gate that waits for a realm leads to the page where one is added
  const realms = () => { if (location.hash !== '#/realms') return; history.replaceState(null, '', '#/hall'); world(true, 'Realms'); }; addEventListener('hashchange', realms);

  // ---- in the conversation: keep a stone
  const keep = h('button', { type: 'button', class: 'ch-tg st-keep', text: 'Keep a stone', title: 'Keep one thought of this talk. Mark the words first, if you like' });
  keep.addEventListener('pointerdown', e => e.preventDefault());               // what is marked stays marked
  keep.addEventListener('click', () => import('./keep.js').then(m => m.keep(ctx, { persona: chat.persona, session: sessionStorage.getItem(SID(chat.persona)) || '' })));
  const bar = await until(() => document.querySelector('.ch-bar')); bar.insertBefore(keep, bar.querySelector('.ch-fresh'));

  // ---- a persona holds a thought out: a card under the answer
  let cards = null; const held = async () => (cards ||= (await import('./sparks.js')).inTalk(ctx, document.querySelector('.ch-log')));
  chat.on('spark', async x => { (await held()).add(x); dispatchEvent(new CustomEvent('stone-sparks')); });
  let art = null; const pieces = async () => (art ||= (await import('./art.js')).artInTalk(ctx, document.querySelector('.ch-log')));                       // and a picture they were asked for
  chat.on('art', async x => { (await pieces()).add(x); });
  chat.on('history', async ({ persona }) => { const id = sessionStorage.getItem(SID(persona)), c = await held(), a = await pieces(); if (chat.persona === persona) { await a.again(id); await c.again(persona, id); } });

  // ---- in the corner: the work
  const corner = await until(() => document.querySelector('#hud .corner'));
  const btn = h('button', { type: 'button', class: 'orb minor st-work', title: 'The work: your stones, talks and tasks', 'aria-label': 'The work: your stones, talks and tasks', onclick: () => work(btn.dataset.n > 0 ? { tab: btn.dataset.page || 'sparks' } : {}) });
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l6.5 6L12 21 5.5 9z M5.5 9h13 M12 3L9.4 9 12 21l2.6-12z"/></svg>'; corner.append(btn);

  // ---- how many thoughts wait: a light on that button.  What came in a dream or from an agent is said once
  let known = null, told = ''; const count = async () => {
    const [all, more] = await Promise.all([ask('/x/sparks').then(r => r.sparks).catch(() => null), ask('/x/waiting').catch(() => ({ lessons: 0, backup: '' }))]); if (!all) return;
    const n = all.length + more.lessons; btn.dataset.n = n; btn.dataset.page = all.length ? 'sparks' : 'lessons'; const text = n ? `The work: ${n} ${n === 1 ? 'thought waits' : 'thoughts wait'} for you` : 'The work: your stones, talks and tasks';
    if (more.backup && more.backup !== told) { told = more.backup; ctx.hud?.toast?.(`No backup could be made for some time. ${more.backup}`); } btn.title = text; btn.setAttribute('aria-label', text);
    const fresh = known && all.filter(x => !known.has(x.id) && x.from !== 'talk'); known = new Set(all.map(x => x.id));
    if (fresh && fresh.length) ctx.hud?.toast?.(fresh[0].from === 'agent' ? `${fresh[0].by} holds a thought out to you.` : fresh[0].from === 'dream' ? 'Somebody has dreamed. A thought waits for you.' : 'A thought waits for you.');
  };
  addEventListener('stone-sparks', count); count(); setInterval(() => { if (!document.hidden) count(); }, 45000);

  // ---- one quiet line for whoever would like to support this, at the end of the codex' settings; nothing is there without a link in settings.toml
  if (SUPPORT.link) new MutationObserver(() => { const at = document.getElementById('cx-credits'); if (at && !at.querySelector('.st-support')) at.append(h('p', { class: 'set-note st-support' }, h('a', { href: SUPPORT.link, target: '_blank', rel: 'noopener noreferrer', text: SUPPORT.label || SUPPORT.link }))); }).observe(document.getElementById('hud'), { childList: true, subtree: true });
})().catch(e => console.error(e));
