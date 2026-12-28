// The HUD: everything on screen that is not the world.
// At rest the screen shows the world, one sigil, a thin compass and nothing else; the rest appears on demand.
//
// Interface (docs/ARCHITECTURE.md):
//   hud.veil(on, route?)        loading curtain while a realm is raised
//   hud.setRealm(realm, route)  a realm became current (pois, title, compass)
//   hud.title(title, sub)       inscribe the realm name for a few seconds
//   hud.toast(text)             brief message
//   hud.inspect(thing|null)     show / hide the card for a focused thing
//   hud.update(t, dt)           per frame
// Also here: signed-in mode (what /x/meta says about who you are), the login-expired banner, the first-load veil.
// Test hooks (window.__empyrean.hud): see js/ui/README.md.
import { createInspector } from './inspector.js';
import { createCompass } from './compass.js';
import { createCodex } from './codex.js';
import { createPalette } from './palette.js';
import { placeRows, roomsListed, placeById, placeOfScope } from '../world/places/index.js';
import { REALMS, WORLD } from '../stone/world.js';
export { REALMS };

// ------------------------------------------------------------------ glyphs (inline SVG, drawn here)
const G = {
  sigil: '<g class="rays"><path d="M12 .6v2.2M12 21.2v2.2M.6 12h2.2M21.2 12h2.2M3.9 3.9l1.5 1.5M18.6 18.6l1.5 1.5M3.9 20.1l1.5-1.5M18.6 5.4l1.5-1.5"/></g><circle cx="12" cy="12" r="6.6"/><circle cx="12" cy="12" r="8.4" stroke-opacity=".35"/><circle class="f" cx="12" cy="12" r="1.7"/>',
  speaker: '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.4 7.4 0 0 1 0 10.4"/>',
  mute: '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  eye: '<path d="M1.8 12C4.6 7.4 8 5.6 12 5.6s7.4 1.8 10.2 6.4C19.4 16.6 16 18.4 12 18.4S4.6 16.6 1.8 12z"/><circle cx="12" cy="12" r="3.3"/><circle class="f" cx="12" cy="12" r="1.1"/>',
  bell: '<path d="M12 2.4v2M5.4 17.2c1.3-1.4 1.7-3 1.7-5.6 0-3.7 1.9-6.2 4.9-6.2s4.9 2.5 4.9 6.2c0 2.6.4 4.2 1.7 5.6z"/><path d="M4.2 17.2h15.6M8.3 14.2h7.4"/><path d="M10.2 19.4a1.9 1.9 0 0 0 3.6 0"/>',
  star: '<path d="M12 1.5l2 8.5 8.5 2-8.5 2-2 8.5-2-8.5-8.5-2 8.5-2z"/><circle cx="12" cy="12" r="1.2" class="f"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4l6 6"/>',
  arrow: '<path d="M5 12h14M14 7l5 5-5 5"/>',
  hall: '<path d="M2.5 9.5L12 3.5l9.5 6"/><path d="M3.5 9.5h17M5.5 10v8.5M9.8 10v8.5M14.2 10v8.5M18.5 10v8.5M3 20.5h18"/>',
  theatre: '<path d="M2.5 19.5a9.5 9.5 0 0 1 19 0"/><path d="M6 19.5a6 6 0 0 1 12 0M9.5 19.5a2.5 2.5 0 0 1 5 0"/><path d="M12 3v3.5M10.5 4.6h3"/>',
  night: '<path d="M15.5 3.6a8.6 8.6 0 1 0 4.9 13.9A7 7 0 0 1 15.5 3.6z"/><path d="M17.5 7.2l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/>',
  forge: '<path d="M6 7.5h14.5v3c-3.4 0-5.6 1.2-6.5 3.5v2l3.5 3.5h-11L10 16v-2c-.6-1.8-1.8-3-3.5-3.5L2.5 9z"/><path d="M12 2.2v2.4M8.4 3.2l1.1 1.8M15.6 3.2l-1.1 1.8"/>',
  dojo: '<rect x="4" y="4" width="16" height="16" transform="rotate(45 12 12)"/><circle cx="12" cy="12" r="4.4"/><path d="M12 7.6v8.8M7.6 12h8.8"/>',
  network: '<circle cx="5" cy="17.5" r="2.2"/><circle cx="19" cy="17.5" r="2.2"/><circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="13" r="1.4"/><path d="M6.6 16L11 13.6M17.4 16L13 13.6M12 7.2v4.4M6.6 15.8L10.8 6.8M17.4 15.8L13.2 6.8"/>',
  temple: '<path d="M4 20.5h16M5.5 20.5V11M18.5 20.5V11M9 20.5V11M15 20.5V11"/><path d="M4.5 11h15M5 11a7 7 0 0 1 14 0"/><path d="M12 2.5V4"/>',
  shrine: '<path d="M6 20.5h12M8 20.5v-9.5M16 20.5v-9.5M6.5 11h11M7.5 11a4.5 4.5 0 0 1 9 0"/><circle class="f" cx="12" cy="15.5" r="1.1"/>',
  gate: '<path d="M5 21V10a7 7 0 0 1 14 0v11"/><path d="M8.5 21v-10a3.5 3.5 0 0 1 7 0v10M3 21h18"/>',
  stone: '<path d="M12 2.8l6.4 6.2-6.4 12.2L5.6 9z"/><path d="M5.6 9h12.8M9.2 9L12 21.2 14.8 9M9.2 9L12 2.8 14.8 9"/>',
  persona: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
  painting: '<rect x="3.5" y="4.5" width="17" height="15"/><rect x="6" y="7" width="12" height="10" stroke-opacity=".5"/><path d="M6.5 16.5l3.6-4.2 2.6 2.8 2-1.8 2.8 3.2"/>',
  sculpture: '<path d="M8 20.5h8M9 20.5l.8-4h4.4l.8 4M9.8 16.5c-1.8-1.5-2.6-3.6-2.2-6 .5-3.2 2.4-5 4.4-5s3.9 1.8 4.4 5c.4 2.4-.4 4.5-2.2 6"/>',
  screen: '<rect x="2.5" y="5" width="19" height="12.5"/><path d="M10 8.6v5.4l4.6-2.7z"/><path d="M8 20.5h8"/>',
  music: '<path d="M9 18V5.5l11-2v12.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  inscription: '<path d="M6 3.5h12v17H6z"/><path d="M8.8 8h6.4M8.8 11h6.4M8.8 14h4.2"/>',
  place: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  moon: '<path d="M16 3.4a9 9 0 1 0 4.7 14.4A7.4 7.4 0 0 1 16 3.4z"/><path d="M6.5 5.5l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4zM19.5 9l.3.8.8.3-.8.3-.3.8-.3-.8-.8-.3.8-.3z"/>',
  play: '<path d="M7.5 4.8v14.4L19.5 12z"/>',
  pause: '<path d="M7.5 5v14M16.5 5v14"/>',
  key: '<circle cx="8" cy="12" r="4.2"/><path d="M12.2 12h9M18 12v3.2M21 12v2.4"/>',
  back: '<path d="M10 6l-6 6 6 6M4 12h16"/>',
  node: '<circle cx="12" cy="12" r="3.4"/><circle cx="12" cy="12" r="8" stroke-dasharray="2 2.6"/>',
  dot: '<circle cx="12" cy="12" r="3.2"/>',
};
export function glyph(name, cls = '') {
  return `<svg class="glyph ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${G[name] || G.dot}</svg>`;
}

// ------------------------------------------------------------------ small DOM helpers shared by the HUD modules
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;                 // only ever our own glyph markup
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}


const KIND_GLYPH = { shrine: 'shrine', gate: 'gate', stone: 'stone', persona: 'persona', painting: 'painting', sculpture: 'sculpture', screen: 'screen',
  music: 'music', inscription: 'inscription', place: 'place', node: 'node', character: 'persona', artist: 'persona', guest: 'persona', target: 'dojo', operative: 'persona', table: 'dojo', board: 'inscription',
  playbill: 'inscription', lot: 'place', altar: 'stone', chapel: 'shrine', object: 'star', realm: 'hall', temple: 'temple',
  anvil: 'forge', crucible: 'forge', mould: 'forge', rack: 'forge', hearth: 'forge', map: 'forge' };
export const kindGlyph = k => KIND_GLYPH[k] || 'dot';
export const cap = s => (s ? String(s)[0].toUpperCase() + String(s).slice(1) : '');
export function num(v, d = 2) { if (typeof v !== 'number' || !Number.isFinite(v)) return v == null ? '' : String(v); return Number.isInteger(v) ? String(v) : v.toFixed(d); }
export function when(at) {
  if (!at) return '';
  const ms = typeof at === 'number' ? (at < 1e11 ? at * 1000 : at) : Date.parse(at);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}
export function ago(at) {
  const ms = typeof at === 'number' ? (at < 1e11 ? at * 1000 : at) : Date.parse(at);
  if (!Number.isFinite(ms)) return '';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' minutes ago';
  if (s < 86400 * 1.5) return Math.round(s / 3600) + ' hours ago';
  return when(at);
}
/** 'temple:<persona>' / 'place:<persona>:pl-1' … → a route. */
export function scopeRoute(scope) {
  if (!scope) return null;
  const pl = placeOfScope(String(scope));
  if (pl) return pl.route;
  const [a, b, c] = String(scope).split(':');
  if (a === 'temple' && b) return '#/temple/' + b;
  if (a === 'place' && b && c) return `#/temple/${b}/place/${c}`;
  return { plaza: '#/hall', forge: '#/forge' }[a] || null;
}
export function scopeName(scope, personaName) {
  if (!scope) return 'the realm';
  const pl = placeOfScope(String(scope));
  if (pl) return pl.title.replace(/^The /, 'the ');
  const [a, b] = String(scope).split(':');
  if (a === 'temple' || a === 'place') return 'the Temple of ' + personaName(b);
  return ({ plaza: 'the Hall', forge: 'the Forge' })[a] || 'the realm';
}

/** Keep Tab inside a panel. Returns a handler for keydown. */
function trapTab(ev, panel) {
  if (ev.key !== 'Tab') return;
  const f = [...panel.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')]
    .filter(e => !e.disabled && e.offsetParent !== null && !e.closest('[hidden]'));
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
  else if (!ev.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { ev.preventDefault(); first.focus(); }
}

// The login-expired signal can arrive before the HUD exists (core/api.js fires it on the first redirected request),
// so the listener is installed when this module loads and the HUD picks up the flag when it is built.
let loginExpired = false, onLoginExpired = null;
window.addEventListener('empyrean:login-expired', () => { loginExpired = true; if (onLoginExpired) onLoginExpired(); });

/** What /x/meta says about this visitor, as plain flags. Every missing field means "unknown, local use": nothing is withheld.
 *  `tokens_injected` is accepted as key kinds ('chat','write','x') or as the header names the server injects. */
const KEY_KIND = { chat: 'chat', write: 'write', x: 'x', 'x-temple-chat-token': 'chat', 'x-temple-token': 'write', 'x-empyrean-token': 'x' };
export function readCaps(m) {
  m = m && typeof m === 'object' ? m : {};
  const id = m.identity && typeof m.identity === 'object' && m.identity.user ? { user: String(m.identity.user), role: m.identity.role === 'admin' ? 'admin' : 'reader' } : null;
  const flag = (v, byRole) => (typeof v === 'boolean' ? v : id ? byRole : null);
  const raw = Array.isArray(m.tokens_injected) ? m.tokens_injected : [];
  return { identity: id, role: id ? id.role : null,
    canChat: flag(m.can_chat, id && id.role === 'admin'), canWrite: flag(m.can_write, id && id.role === 'admin'),
    injected: [...new Set(raw.map(k => KEY_KIND[String(k).toLowerCase()]).filter(Boolean))], injectedAny: raw.length > 0 };
}
export const REASON_CHAT = 'Speaking is for the owner; you can look around.';
export const REASON_WRITE = 'Changes to the world are for the owner; you can look around.';

const isTouch = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private */ } } };
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function createHud(ctx) {
  const root = document.getElementById('hud'), veilEl = document.getElementById('veil');
  if (!document.querySelector('link[data-ui]')) {
    const link = h('link', { rel: 'stylesheet', href: new URL('../../ui.css', import.meta.url).href, 'data-ui': '1' });
    const loaded = new Promise(r => { link.onload = r; link.onerror = r; setTimeout(r, 1500); });
    document.head.appendChild(link);
    await loaded;
  }
  root.textContent = '';
  const touch = isTouch();
  document.body.classList.toggle('touch', touch);
  const vs = veilEl && veilEl.querySelector('.veil-sigil');
  if (vs) vs.innerHTML = glyph('sigil');

  let realm = null, route = null, personas = [], personaIndex = new Map();
  let codex = null, inspector = null, palette = null;
  const personaName = p => (personaIndex.get(p) || {}).display_name || cap(p);
  const live = el => { el.classList.add('ui-live'); root.appendChild(el); return el; };

  // ---------------------------------------------------------------- layers and Esc order
  let titleT = 0, toastT = 0, firstRealm = true;
  const layers = [];          // top-most last: { name, close(), el }
  const pushLayer = l => { popLayer(l.name, true); layers.push(l); syncBody(); };
  const popLayer = (name, silent) => { const i = layers.findIndex(l => l.name === name); if (i >= 0) layers.splice(i, 1); if (!silent) syncBody(); };
  const syncBody = () => { const on = layers.some(l => l.modal); document.body.classList.toggle('panel-open', on); if (on) quietTitle(); };
  const quietTitle = () => { if (titleT > 0) { titleT = 0; inscription.classList.remove('on'); document.body.classList.remove('titling'); } };

  const ui = { h, glyph, kindGlyph, cap, num, when, ago, scopeRoute, scopeName: s => scopeName(s, personaName), REALMS, trapTab, ls, touch,
    /** The new places this visitor's lists may name (world/places/index.js): while under review, only the signed-in owner's. */
    places: () => placeRows({ owner: !!ui.forgeOpen }),
    rooms: () => roomsListed({ owner: !!ui.forgeOpen }),
    personaName, get realm() { return realm; }, get route() { return route; }, get personas() { return personas; },
    pushLayer, popLayer, toast: t => hud.toast(t), loadPersonas, thingForPoi, goPoi, presence: null };

  // ---------------------------------------------------------------- who you are (/x/meta)
  let caps = readCaps(null), metaPinned = false;
  const metaListeners = new Set();
  function setMeta(m, pin) {
    caps = readCaps(m); metaPinned = !!pin;
    document.body.classList.toggle('reader', caps.role === 'reader');
    for (const fn of [...metaListeners]) { try { fn(caps); } catch (e) { console.error(e); } }
    try { window.dispatchEvent(new CustomEvent('empyrean:meta', { detail: caps })); } catch (e) { /* optional */ }
  }
  Object.defineProperty(ui, 'caps', { get: () => caps, enumerable: true });
  Object.assign(ui, { canChat: () => caps.canChat !== false, canWrite: () => caps.canWrite !== false,
    onMeta: fn => { metaListeners.add(fn); return () => metaListeners.delete(fn); }, REASON_CHAT, REASON_WRITE });
  Promise.resolve(ctx.once('meta', () => ctx.api.x.meta())).then(m => { if (!metaPinned && m) setMeta(m); }).catch(() => { /* unknown means local use */ });

  async function loadPersonas() {
    if (personas.length) return personas;
    try {
      const list = await ctx.once('personas', () => ctx.api.personas());
      personas = (list || []).filter(Boolean);
      personaIndex = new Map(personas.map(p => [p.persona, p]));
    } catch (e) { personas = []; }
    return personas;
  }
  loadPersonas();

  /** The interactable a poi stands for (so the card shows real data), else the poi itself. */
  function thingForPoi(poi) {
    const list = (realm && realm.interactables) || [];
    const who = poi.kind === 'persona' && poi.data && poi.data.persona;         // the list calls it "speak"; the one who stands there has a name
    for (const o of list) { const it = o.userData && o.userData.interact; if (it && (it.id === poi.id || (who && it.id === who)) && (!poi.kind || it.kind === poi.kind)) return it; }
    return poi;
  }
  function goPoi(poi) {
    const thing = thingForPoi(poi);
    const pose = poi.focus || thing.focus;
    if (pose) {
      if (ctx.nav.mode === 'glide') return; ctx.nav.focus(pose, thing);
      const pl = realm && realm.place; if (pl && pl.address && (pl.stops || []).some(s => s.id === poi.id)) history.replaceState(null, '', pl.address(pl.half, poi.id));       // the address names the stop he chose, not the one he came by: a reload brings him back to it
    }
    else if (poi.go || thing.go) ctx.go(poi.go || thing.go);
    else if (poi.pos) { if (ctx.nav.mode === 'oracle') ctx.nav.descend(poi.pos); else ctx.nav.walkTo(poi.pos); }
  }

  // ---------------------------------------------------------------- corner: sigil, sound, oracle
  const sigilBtn = h('button', { class: 'orb sigil', type: 'button', 'aria-label': 'Open the Codex', 'aria-expanded': 'false', title: 'Codex  (Tab)', html: glyph('sigil') });
  let soundOn = ls.get('empyrean-sound', 'on') !== 'off';
  const soundBtn = h('button', { class: 'orb minor', type: 'button', 'aria-label': 'Sound', 'aria-pressed': String(soundOn), title: 'Sound' });
  const oracleBtn = h('button', { class: 'orb minor', type: 'button', 'aria-label': 'Oracle view', 'aria-pressed': 'false', title: 'Oracle view  (Space)', html: glyph('eye') });
  const corner = live(h('nav', { class: 'corner', 'aria-label': 'Temple' }, sigilBtn, oracleBtn, soundBtn));
  function setSound(on, quiet) {
    soundOn = !!on; ls.set('empyrean-sound', soundOn ? 'on' : 'off');
    soundBtn.innerHTML = glyph(soundOn ? 'speaker' : 'mute');
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    soundBtn.setAttribute('aria-label', soundOn ? 'Sound is on; turn it off' : 'Sound is off; turn it on');
    try { ctx.audio?.setEnabled?.(soundOn); } catch (e) { /* optional */ }
    if (!quiet) hud.toast(soundOn ? 'Sound on' : 'Silence');
    codex?.syncSettings?.();
  }
  function setVolume(v) { ls.set('empyrean-volume', String(v)); try { ctx.audio?.setVolume?.(v); } catch (e) { /* optional */ } }
  ui.setSound = setSound; ui.setVolume = setVolume; ui.sound = () => soundOn; ui.volume = () => Number(ls.get('empyrean-volume', '0.7'));
  setSound(soundOn, true);
  soundBtn.addEventListener('click', () => setSound(!soundOn));
  oracleBtn.addEventListener('click', () => ctx.nav.setMode(ctx.nav.mode === 'oracle' ? 'pilgrim' : 'oracle'));
  sigilBtn.addEventListener('click', () => (codex.isOpen ? codex.close() : codex.open()));

  // ---------------------------------------------------------------- compass, inscription, toast, hint, presence, stick
  const compass = createCompass(ctx, ui);
  live(compass.el);

  const insTitle = h('div', { class: 'ins-title' }), insSub = h('div', { class: 'ins-sub' });
  const inscription = h('div', { class: 'inscription', 'aria-hidden': 'true' }, insTitle, h('div', { class: 'ins-rule' }, h('i')), insSub);
  root.appendChild(inscription);
  const announcer = live(h('div', { class: 'sr', role: 'status', 'aria-live': 'polite' }));

  const toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
  root.appendChild(toastEl);

  const hint = h('div', { class: 'hint', 'aria-hidden': 'true' });
  root.appendChild(hint);
  let pointer = { x: -100, y: -100 }, hintOn = false;
  window.addEventListener('pointermove', ev => { pointer.x = ev.clientX; pointer.y = ev.clientY; if (hintOn) placeHint(); }, { passive: true });
  function placeHint() {
    const w = hint.offsetWidth, H = window.innerHeight, W = window.innerWidth;
    let x = pointer.x + 18, y = pointer.y + 20;
    if (x + w > W - 12) x = pointer.x - w - 14;
    if (y + 40 > H - 8) y = pointer.y - 46;
    hint.style.transform = `translate(${x | 0}px, ${y | 0}px)`;
  }
  function verb(th) {
    if (th.verb) return th.verb;
    if (th.act && th.kind === 'persona') return ui.canChat() ? 'click to speak' : 'click to approach';
    if (th.go && !th.focus) return 'click to enter';
    if (th.kind === 'gate') return 'click to approach the gate';
    return 'click to approach';
  }
  function showHint(th) {
    if (!th || touch || layers.some(l => l.modal) || ctx.nav.mode === 'glide') { hint.classList.remove('on'); hintOn = false; return; }
    hint.textContent = '';
    hint.append(h('b', { text: th.title || cap(th.kind) || 'Something' }), h('em', { text: verb(th) }));
    hintOn = true; placeHint(); hint.classList.add('on');
  }

  const presenceEl = live(h('button', { class: 'presence', type: 'button', tabindex: '-1', 'aria-hidden': 'true' }));
  let presenceGo = null, presenceT = 0, seenDream = Number(ls.get('empyrean-seen-dream', '0')) || 0, presenceTimer = 0, lastPresence = null;
  presenceEl.addEventListener('click', () => { if (presenceGo) ctx.go(presenceGo); });
  function applyPresence(p) {
    lastPresence = p || null;
    codex?.setPresence?.(lastPresence);
    let text = null, go = null, who = null;
    const d = p && p.dream;
    if (d && d.active && d.persona) {
      who = personaName(d.persona);
      text = d.title ? `is dreaming “${d.title}”…` : 'is dreaming…';
      go = '#/temple/' + d.persona;
      presenceT = 1e9;
    } else {
      const recent = ((p && p.recent) || []).filter(r => r && r.at);
      const newest = recent.reduce((a, r) => ((+r.at || Date.parse(r.at) / 1000) > (+a?.at || 0) ? r : a), null);
      const at = newest ? (+newest.at || Date.parse(newest.at) / 1000) : 0;
      if (newest && at > seenDream && Date.now() / 1000 - at < 3600 * 6) {
        seenDream = at; ls.set('empyrean-seen-dream', String(at));
        const where = ui.scopeName(newest.scope || (newest.persona ? 'temple:' + newest.persona : ''));
        text = `A new dream in ${where.replace(/^the /, 'the ')}`;
        go = scopeRoute(newest.scope) || (newest.persona ? '#/temple/' + newest.persona : null);
        presenceT = 75;
      } else if (presenceT > 0 && presenceT < 1e9) { return; }            // a recent-dream line is still showing
      else presenceT = 0;
    }
    presenceGo = go;
    presenceEl.textContent = '';
    if (!text) { presenceEl.classList.remove('on'); presenceEl.tabIndex = -1; presenceEl.setAttribute('aria-hidden', 'true'); return; }
    const span = h('span');
    if (who) span.append(h('b', { text: who }), ' ', text); else span.append(text);
    presenceEl.append(h('i', { class: 'pulse' }), span, go ? h('span', { class: 'go', html: glyph('arrow') }) : '');
    presenceEl.setAttribute('aria-label', (who ? who + ' ' : '') + text + (go ? '. Go there.' : ''));
    presenceEl.removeAttribute('aria-hidden'); presenceEl.tabIndex = 0;
    presenceEl.classList.add('on');
  }
  async function pollPresence() {
    clearTimeout(presenceTimer);
    if (!document.hidden) { const p = await ctx.api.x.presence(); if (!injected) applyPresence(p); }
    presenceTimer = setTimeout(pollPresence, 20000);
  }
  let injected = false;
  if (!ctx.shot) setTimeout(pollPresence, 1200);

  if (touch) {
    const stick = live(h('div', { class: 'stick', 'aria-hidden': 'true' }, h('div', { class: 'stick-knob' })));
    ctx.nav.attachStick(stick);
  }

  // ---------------------------------------------------------------- help card
  const helpBtnX = h('button', { class: 'x', type: 'button', 'aria-label': 'Close help', html: glyph('close') });
  const helpOk = h('button', { class: 'btn primary', type: 'button', text: 'Begin' });
  const rows = touch
    ? [['Drag', 'look around'], ['Tap', 'walk there'], ['Tap a thing', 'step up to it'], ['Stick', 'walk'], ['Pinch', 'stroll'], ['Eye', 'the Oracle view']]
    : [['Drag', 'look around'], ['Click', 'walk, or approach'], ['W A S D', 'walk · Shift runs'], ['Wheel', 'stroll'], ['Space', 'the Oracle view'], ['Esc', 'step back']];
  const control = ([k, v]) => h('li', {}, h('span', { class: 'k', text: k }), h('span', { text: v }));
  ui.controls = rows;
  /** Keys that only some visitors have (the bell, walking together): they stand before the last line, or at the end where there are no keys. */
  ui.addControls = list => { const at = touch ? rows.length : rows.length - 1, grid = help.querySelector('.help-grid'), next = grid.children[at] || null; rows.splice(at, 0, ...list); for (const r of list) grid.insertBefore(control(r), next); };
  const help = h('section', { class: 'help panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'help-h' },
    helpBtnX, h('div', { class: 'eyebrow', text: WORLD }), h('h2', { id: 'help-h', text: 'How to walk' }),
    h('ul', { class: 'help-grid' }, rows.map(control)),
    h('div', { class: 'help-foot' }, h('p', {}, touch ? 'The sigil opens the Codex.' : [h('span', {}, h('kbd', { text: 'Tab' }), 'Codex'), h('span', {}, h('kbd', { text: '/' }), 'search'), h('span', {}, h('kbd', { text: '?' }), 'this card')]), helpOk));
  live(help);
  let helpOpen = false, helpReturn = null;
  function setHelp(on) {
    if (!on) ls.set('empyrean-help-seen', '1');
    if (on === helpOpen) return;
    helpOpen = on;
    help.classList.toggle('on', on);
    document.body.classList.toggle('help-open', on);
    if (on) { helpReturn = document.activeElement; pushLayer({ name: 'help', modal: true, close: () => setHelp(false) }); setTimeout(() => helpOk.focus({ preventScroll: true }), 60); }
    else { popLayer('help'); ls.set('empyrean-help-seen', '1'); if (helpReturn && help.contains(document.activeElement)) helpReturn.focus?.({ preventScroll: true }); }
  }
  helpBtnX.addEventListener('click', () => setHelp(false));
  helpOk.addEventListener('click', () => setHelp(false));
  help.addEventListener('keydown', ev => { trapTab(ev, help); if (ev.key !== 'Escape') ev.stopPropagation(); });
  ui.setHelp = setHelp;

  // ---------------------------------------------------------------- inspector, codex, palette
  inspector = createInspector(ctx, ui);
  live(inspector.el);
  const ghost = createInspector(ctx, ui, { ghost: true });            // measured, never seen: hud.freeRect()
  root.appendChild(ghost.el);
  codex = createCodex(ctx, ui);
  live(codex.scrim); live(codex.el);
  codex.onToggle = open => sigilBtn.setAttribute('aria-expanded', String(open));
  palette = createPalette(ctx, ui);
  live(palette.scrim); live(palette.el);
  ui.forgeOpened = () => { if (palette.isOpen) palette.setRealm(); };     // /x/forge said "owner" late: the open list names the Forge now

  // ---------------------------------------------------------------- walker events
  ctx.nav.on('interact', hit => {
    const th = hit.thing;
    if (th.act && th.kind === 'persona' && !ui.canChat()) inspector.show(th);        // a reader sees the card, with the reason, not a chat that will fail
    else if (th.act) th.act(hit);
    else if (th.go && !th.focus) ctx.go(th.go);
    else if (!th.focus || th.noFocus) inspector.show(th);
    showHint(null);
  });
  ctx.nav.on('focus', th => { if (th && th.open) { quietTitle(); inspector.hide(); th.open(th); } else if (th && (th.kind || th.title) && !th.look && !(th.kind === 'persona' && ctx.chat && ctx.chat.isOpen)) { quietTitle(); inspector.show(th); } else inspector.hide(); });
  ctx.nav.on('hover', hit => showHint(hit && hit.thing));
  ctx.nav.on('mode', m => {
    document.body.classList.toggle('oracle', m === 'oracle');
    oracleBtn.setAttribute('aria-pressed', String(m === 'oracle'));
    oracleBtn.setAttribute('aria-label', m === 'oracle' ? 'Leave the Oracle view' : 'Rise to the Oracle view');
    if (m !== 'pilgrim') showHint(null);
    if (m === 'oracle') inspector.hide();
  });
  ctx.nav.on('grounded', () => hud.toast('This place is seen on foot.'));
  ctx.nav.on('escape', () => { if (inspector.isOpen) inspector.hide(); });

  // Keys: Esc closes the top-most thing; Tab = Codex, / or Ctrl/⌘+K = palette, ? = help.
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
  window.addEventListener('keydown', ev => {
    if (ctx.shot) return;
    const k = ev.key;
    if (k === 'Escape') {
      if (ctx.chat && ctx.chat.isOpen && document.activeElement && document.activeElement.closest && document.activeElement.closest('.ch')) return;   // chat has focus: it closes (or stops a turn) first
      const top = layers[layers.length - 1];
      if (top) { ev.preventDefault(); ev.stopImmediatePropagation(); top.close(); return; }
      if (inspector.isOpen && !(ctx.nav.state.focused)) { ev.stopImmediatePropagation(); inspector.hide(); }
      return;                                                     // otherwise the walker steps back
    }
    if ((ev.ctrlKey || ev.metaKey) && (k === 'k' || k === 'K')) { ev.preventDefault(); ev.stopImmediatePropagation(); palette.isOpen ? palette.close() : palette.open(); return; }
    if (typing() || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const inHud = root.contains(document.activeElement);
    if (k === 'Tab' && !layers.some(l => l.modal) && !inHud) { ev.preventDefault(); codex.open(); return; }
    if (k === '/' && !palette.isOpen) { ev.preventDefault(); ev.stopImmediatePropagation(); palette.open(); return; }
    if (k === '?') { ev.preventDefault(); setHelp(!helpOpen); return; }
    // a focused HUD button takes Space / Enter for itself, not the walker
    if (inHud && (k === ' ' || k === 'Enter') && document.activeElement !== document.body) ev.stopImmediatePropagation();
  }, true);

  // ---------------------------------------------------------------- the veil, for the long first load
  // A first entry compiles shaders (5-13 s on weak GPUs). The veil already names the destination; it also shows a slim
  // indeterminate line (no percentages: nothing here knows how far along the compile is) and, after 4 s, one quiet line of
  // orientation at a time: the six controls, in turn.
  const VEIL_TIPS = { delay: 4000, every: 3800 };
  let veilBar = null, veilTip = null, veilDelayT = 0, veilEveryT = 0, veilFadeT = 0, veilWaiting = false;
  if (veilEl) {
    veilBar = h('div', { class: 'veil-bar', 'aria-hidden': 'true' }, h('i'));
    veilTip = h('p', { class: 'veil-tip', 'aria-hidden': 'true' });
    veilEl.append(veilBar, veilTip);
  }
  function veilWait() {
    if (!veilEl || veilWaiting) return;
    veilWaiting = true;
    veilEl.classList.add('waiting');
    veilDelayT = setTimeout(() => {
      let i = 0;
      const say = () => {
        if (!veilWaiting || !ui.controls.length) return;
        veilTip.classList.remove('on');
        veilFadeT = setTimeout(() => { const [k, v] = ui.controls[i++ % ui.controls.length]; veilTip.textContent = ''; veilTip.append(h('b', { text: k }), v); veilTip.classList.add('on'); }, i ? 450 : 0);
      };
      say(); veilEveryT = setInterval(say, VEIL_TIPS.every);
    }, VEIL_TIPS.delay);
  }
  function veilRest() {
    veilWaiting = false;
    clearTimeout(veilDelayT); clearInterval(veilEveryT); clearTimeout(veilFadeT);
    if (veilEl) veilEl.classList.remove('waiting');
    if (veilTip) veilTip.classList.remove('on');
  }
  if (veilEl && veilEl.classList.contains('on')) { veilWait(); document.body.classList.add('veiled'); }            // the page's own first veil is already up

  // ---------------------------------------------------------------- the login-expired banner
  // core/api.js fires 'empyrean:login-expired' when a request is answered by a redirect to the login page.
  // One calm bar above everything (it lives on <body>, over the veil too); the world stays visible and live.
  let bannerEl = null;
  function showExpired() {
    if (bannerEl) return;
    const btn = h('button', { class: 'btn primary', type: 'button', text: 'Reload', onclick: () => location.reload() });
    bannerEl = h('div', { class: 'expired', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'ex-text', text: 'Your sign-in has expired. Reload to sign in again.' }), btn);
    document.body.appendChild(bannerEl);
    const sync = () => document.documentElement.style.setProperty('--banner-h', bannerEl.offsetHeight + 'px');
    document.body.classList.add('has-banner');
    sync();
    if (window.ResizeObserver) new ResizeObserver(sync).observe(bannerEl);
    requestAnimationFrame(() => bannerEl.classList.add('on'));
  }
  onLoginExpired = showExpired;
  if (loginExpired) showExpired();

  // ---------------------------------------------------------------- the interface
  const ROUTE_NAMES = Object.fromEntries(REALMS.map(r => [r.id, r.title]));
  const hud = {
    veil(on, r) {
      if (!veilEl) return;
      if (on && r) {
        const t = veilEl.querySelector('.veil-title'), s = veilEl.querySelector('.veil-sub');
        if (t) t.textContent = r.persona ? 'Temple of ' + personaName(r.persona) : r.place ? placeById(r.place).title : (ROUTE_NAMES[r.name] || WORLD);
        if (s) s.textContent = 'raising the realm…';
        inspector.hide(); showHint(null);
      }
      veilEl.classList.toggle('on', !!on);
      document.body.classList.toggle('veiled', !!on);
      if (on) veilWait(); else veilRest();
    },
    setRealm(rm, r) {
      realm = rm; route = r || route;
      document.title = (rm.title || 'Temple') + ' · ' + WORLD;
      inspector.hide();
      compass.setRealm(rm);
      codex.setRealm(rm, route);
      palette.setRealm?.(rm);
      announcer.textContent = 'Arrived: ' + (rm.title || 'the realm');
      if (window.__empyrean && !window.__empyrean.hud) window.__empyrean.hud = hud;
      if (firstRealm) {
        firstRealm = false;
        if (!ctx.shot && ls.get('empyrean-help-seen', '') !== '1') setTimeout(function offerHelp() {
          if (ls.get('empyrean-help-seen', '') === '1') return;
          if (ctx.chat && ctx.chat.isOpen) { setTimeout(offerHelp, 4000); return; }      // never steal focus from a conversation
          if (!layers.length) setHelp(true);
        }, 5200);
      }
    },
    title(t, sub) {
      insTitle.textContent = t || ''; insSub.textContent = sub || '';
      inscription.querySelector('.ins-rule').hidden = !sub;
      inscription.classList.remove('on'); void inscription.offsetWidth;
      inscription.classList.add('on'); titleT = 4.4; document.body.classList.add('titling');
    },
    toast(text) { toastEl.textContent = text; toastEl.classList.add('on'); toastT = Math.min(7, 2.6 + String(text).length / 22); },
    inspect(thing) { if (thing) inspector.show(thing); else inspector.hide(); },
    /** The thing whose card is open, or null. */
    get inspected() { return inspector.current; },
    /** The part of the frame the card for `thing` leaves free, in CSS pixels: { x0, y0, x1, y1, card } (`card`: the card's own
     *  box, or null). The card is built for that thing out of sight and measured, so its real height counts. Docked at the lower
     *  left (from 900 px up) it leaves the frame right of it; otherwise it leaves the band above it, below the compass ribbon.
     *  Under ?shot=1, or with no thing, the whole frame. */
    freeRect(thing) {
      const W = window.innerWidth, H = window.innerHeight;
      let c = null;
      if (thing && !ctx.shot) {
        try { ghost.show(thing); const r = ghost.el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) c = { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; } catch (e) { c = null; }
        ghost.hide();
      }
      if (!c) return { x0: 0, y0: 0, x1: W, y1: H, card: null };
      if (c.x1 <= W * 0.5) return { x0: c.x1, y0: 0, x1: W, y1: H, card: c };
      if (c.y0 < H * 0.3 && c.y1 < H * 0.6) return { x0: 0, y0: c.y1, x1: W, y1: H, card: c };      // folded at the upper edge (inspector.js): what lies below it is free
      const cb = compass.el.getBoundingClientRect(), top = cb.height > 0 ? Math.min(cb.bottom, c.y0) : 0;
      return { x0: 0, y0: top, x1: W, y1: c.y0, card: c };
    },
    update(t, dt) {
      if (toastT > 0 && (toastT -= dt) <= 0) toastEl.classList.remove('on');
      if (titleT > 0 && (titleT -= dt) <= 0) { inscription.classList.remove('on'); document.body.classList.remove('titling'); }
      if (presenceT > 0 && presenceT < 1e9 && (presenceT -= dt) <= 0) { presenceEl.classList.remove('on'); presenceEl.tabIndex = -1; }
      if (!ctx.shot) compass.update(t, dt);
      // the conversation column is the persona's card: while it is open the card for the same figure would only repeat it
      if (inspector.isOpen && ctx.chat && ctx.chat.isOpen && inspector.current && inspector.current.kind === 'persona') inspector.hide();
    },

    // -------------------------------------------------------------- test hooks and helpers
    openCodex(tab) { codex.open(tab); return wait(900); },
    closeCodex() { codex.close(); return wait(800); },
    openPalette(q) { palette.open(q); return wait(q ? 1100 : 600); },
    closePalette() { palette.close(); return wait(500); },
    help(on = true) { setHelp(!!on); return wait(900); },
    /** Inject a fake /x/presence payload (polling stops overwriting it). null resumes live polling. */
    presence(payload) { if (payload === null) { injected = false; pollPresence(); return wait(100); } injected = true; presenceT = 0; applyPresence(payload); return wait(1300); },
    /** Fake what /x/meta says (it stays; live meta no longer overwrites it). null goes back to the live answer. */
    setMeta(m) { if (m === null) { metaPinned = false; setMeta(null); return Promise.resolve(ctx.api.x.meta()).then(r => { if (!metaPinned && r) setMeta(r); return wait(200); }); } setMeta(m, true); return wait(300); },
    /** Fire (or, with false, clear) the login-expired banner as core/api.js does. */
    expired(on = true) { if (on) window.dispatchEvent(new CustomEvent('empyrean:login-expired')); else if (bannerEl) { bannerEl.remove(); bannerEl = null; loginExpired = false; document.body.classList.remove('has-banner'); document.documentElement.style.removeProperty('--banner-h'); } return wait(700); },
    /** Hold the veil up with its destination (the way a first load shows it); veil(false) lets it go. */
    veilDemo(route = 'hall') { const r = String(route).split('/'); hud.veil(true, r[0] === 'temple' ? { name: 'temple', persona: r[1] } : { name: r[0] }); return wait(400); },
    /** Card for a thing: hud.inspectThing({kind,title,…}). */
    inspectThing(th) { quietTitle(); inspector.show(th); return wait(800); },
    /** Glide to an interactable of the current realm (by id or kind) and wait for its card. */
    async focus(sel) {
      const list = (realm && realm.interactables) || [];
      const o = list.find(o => { const it = o.userData.interact; return it && (it.id === sel || it.kind === sel); });
      if (!o) return 'not found: ' + sel;
      const it = o.userData.interact;
      if (it.focus) { const done = new Promise(r => { const off = ctx.nav.on('focus', () => { off(); r(); }); setTimeout(r, 4000); }); ctx.nav.focus(it.focus, it, 0.4); await done; }
      else { quietTitle(); inspector.show(it); }
      await wait(900);
      return it.title;
    },
    /** Show the hover hint for an interactable at a screen point. */
    hoverHint(sel, x = 820, y = 470) {
      const list = (realm && realm.interactables) || [];
      const o = list.find(o => { const it = o.userData.interact; return it && (it.id === sel || it.kind === sel); });
      pointer = { x, y }; showHint(o ? o.userData.interact : null); return wait(500);
    },
    titleNow(t, s) { hud.title(t || realm?.title, s ?? realm?.subtitle); return wait(3000); },
    clear() { for (const l of [...layers].reverse()) l.close(); inspector.hide(); showHint(null); toastEl.classList.remove('on'); inscription.classList.remove('on'); titleT = 0; document.body.classList.remove('titling'); return wait(900); },
    get state() { return { layers: layers.map(l => l.name), inspector: inspector.isOpen, codex: codex.isOpen, palette: palette.isOpen, help: helpOpen, presence: lastPresence, chat: !!ctx.chat, caps, expired: !!bannerEl, veilWaiting }; },
    codex, palette, inspector, compass,
    /** For the parts of the HUD that live in files of their own (ui/bell.js). */
    ui, corner,
  };

  // Chat installs itself when its module lands (web/js/ui/chat.js, another builder's file).
  try {
    const m = await import('./chat.js'); ctx.chat = m.createChat(ctx);
    // Backstop: whoever calls chat.open (a figure in the world, a card, a deep link), a reader is told why instead of meeting a failed send.
    if (ctx.chat && typeof ctx.chat.open === 'function') {
      const open = ctx.chat.open.bind(ctx.chat);
      ctx.chat.open = (...a) => { if (ui.canChat()) return open(...a); hud.toast(REASON_CHAT); };
    }
  } catch (e) { /* chat not installed yet */ }
  return hud;
}
