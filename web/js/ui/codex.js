// The Codex: a slide-over from the left (Tab or the sigil). Tabs: Realms, Personas, Here, Dreams, Settings, and Forge
// for the owner only (added once /x/forge says so; ./forge-panel.js).
import { setColorVar } from './color.js';
import { createForgePanel } from './forge-panel.js';
const TABS = [['realms', 'Realms'], ['personas', 'Personas'], ['here', 'Here'], ['settings', 'Settings']];

export function createCodex(ctx, ui) {
  const { h, glyph, cap, num } = ui;
  const scrim = h('div', { class: 'scrim', 'aria-hidden': 'true' });
  const x = h('button', { class: 'x', type: 'button', 'aria-label': 'Close the Codex', html: glyph('close') });
  const tablist = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Codex sections' });
  const bodyEl = h('div', { class: 'cx-body' });
  const panes = {}, tabs = {}, order = [];
  function addTab(id, label, before) {
    tabs[id] = h('button', { class: 'tab', type: 'button', role: 'tab', id: 'cx-tab-' + id, 'aria-controls': 'cx-pane-' + id, 'aria-selected': 'false', tabindex: '-1', text: label });
    tabs[id].addEventListener('click', () => select(id, true));
    panes[id] = h('div', { class: 'cx-pane', role: 'tabpanel', id: 'cx-pane-' + id, 'aria-labelledby': 'cx-tab-' + id, hidden: true });
    const at = before ? order.indexOf(before) : -1;
    if (at >= 0) { tablist.insertBefore(tabs[id], tabs[before]); bodyEl.insertBefore(panes[id], panes[before]); order.splice(at, 0, id); }
    else { tablist.appendChild(tabs[id]); bodyEl.appendChild(panes[id]); order.push(id); }
  }
  for (const [id, label] of TABS) addTab(id, label);
  tablist.addEventListener('keydown', ev => {
    const ids = order, i = ids.indexOf(active);
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); select(ids[(i + (ev.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length], true); }
  });
  const el = h('aside', { class: 'codex panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Codex', 'aria-hidden': 'true' },
    h('header', { class: 'cx-head' }, h('div', { class: 'cx-title' }, 'Codex', h('small', { text: 'of this world' })), x),
    tablist, bodyEl,
    h('footer', { class: 'cx-foot' }, h('span', {}, h('kbd', { text: 'Tab' }), 'close'), h('span', {}, h('kbd', { text: '/' }), 'search everything'), h('span', {}, h('kbd', { text: '?' }), 'controls')));

  let open = false, active = ui.ls.get('empyrean-codex-tab', 'realms'), realm = null, route = null, presence = null, ret = null;
  const wanted = active;                                      // a Forge tab chosen last time comes back once the server allows it
  if (!TABS.some(t => t[0] === active)) active = 'realms';

  x.addEventListener('click', () => close());
  scrim.addEventListener('click', () => close());
  el.addEventListener('keydown', ev => {
    ui.trapTab(ev, el);
    if (ev.key !== 'Escape') ev.stopPropagation();            // the walker does not hear keys typed in the Codex
  });

  const row = ({ glyphName, mono, hue, name, sub, subQuiet, side, onclick, current, label }) => h('li', {},
    h('button', { class: 'row' + (current ? ' current' : ''), type: 'button', onclick, 'aria-label': label || undefined, 'aria-current': current ? 'location' : undefined },
      mono ? setColorVar(h('span', { class: 'mono', text: mono, 'aria-hidden': 'true' }), '--hue', hue) : h('span', { class: 'row-glyph', html: glyph(glyphName), 'aria-hidden': 'true' }),
      h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: name }), sub ? h('span', { class: 'row-sub' + (subQuiet ? ' quiet' : ''), text: sub }) : ''),
      side || ''));
  const empty = (g, title, text) => h('div', { class: 'empty' }, h('div', { html: glyph(g) }), h('h3', { text: title }), h('p', { text }));
  const goto = r => () => { close(); ctx.go(r); };

  // ---------------------------------------------------------------- panes
  function renderRealms() {
    const p = panes.realms; p.textContent = '';
    const here = route && route.name;
    p.append(h('p', { class: 'cx-intro', text: 'The realms of this world. Walk through their gates, or step across from here.' }),
      h('ul', { class: 'rows' }, ui.REALMS.filter(r => !r.owner || ui.forgeOpen).map(r => row({ glyphName: r.glyph, name: r.title, sub: r.sub, current: here === r.id, onclick: goto(r.route) }))));
    const fresh = ui.places();
    if (fresh.length) {
      p.append(h('div', { class: 'section-h', text: fresh.some(r => r.fresh) ? 'New places' : 'Places' }),
        h('ul', { class: 'rows', id: 'cx-places' }, fresh.map(r => row({ glyphName: r.glyph, name: r.title, sub: r.sub, current: !!route && route.key === r.id, onclick: goto(r.route) }))));
    }
    const rooms = route ? ui.rooms().filter(r => r.house === route.key) : [], half = realm && realm.place && realm.place.half;
    if (rooms.length) p.append(h('div', { class: 'section-h', text: 'The rooms of this house' }),
      h('ul', { class: 'rows', id: 'cx-rooms' }, rooms.map(r => row({ glyphName: r.glyph, name: r.title, current: r.half === half, onclick: goto(r.route) }))));
    if (route && route.persona) {
      p.append(h('div', { class: 'section-h', text: 'You stand in' }),
        h('ul', { class: 'rows' }, row({ glyphName: 'temple', name: 'Temple of ' + ui.personaName(route.persona), sub: 'a persona temple', current: true, onclick: () => close() })));
    }

  }

  let filterQ = '';
  const filter = h('input', { class: 'field', type: 'search', placeholder: 'Find a persona…', 'aria-label': 'Filter personas', autocomplete: 'off', spellcheck: 'false' });
  const personaList = h('ul', { class: 'rows' });
  const personaCount = h('div', { class: 'count', 'aria-live': 'polite' });
  filter.addEventListener('input', () => { filterQ = filter.value.trim().toLowerCase(); fillPersonas(); });
  filter.addEventListener('keydown', ev => { if (ev.key === 'Enter') { const b = personaList.querySelector('button'); if (b) b.click(); } });
  async function renderPersonas() {
    const p = panes.personas;
    if (!p.firstChild) p.append(h('div', { class: 'filter' }, h('span', { html: glyph('search') }), filter), personaCount, personaList);
    if (!ui.personas.length) { personaList.textContent = ''; personaList.append(h('li', {}, h('p', { class: 'cx-intro', text: 'Calling the roll of personas…' }))); await ui.loadPersonas(); }
    fillPersonas();
  }
  function fillPersonas() {
    const list = ui.personas.slice().sort((a, b) => (b.glory || 0) - (a.glory || 0) || (b.stones || 0) - (a.stones || 0) || String(a.display_name).localeCompare(b.display_name));
    const shown = filterQ ? list.filter(p => (p.display_name + ' ' + p.persona + ' ' + (p.title || '')).toLowerCase().includes(filterQ)) : list;
    personaList.textContent = '';
    if (!list.length) { personaList.append(h('li', {}, empty('persona', 'The roll is silent', 'The personas could not be reached just now. The realms are still open to walk.'))); personaCount.textContent = ''; return; }
    personaCount.textContent = filterQ ? `${shown.length} of ${list.length}` : `${list.length} personas · brightest first`;
    if (!shown.length) { personaList.append(h('li', {}, empty('search', 'No one by that name', 'Try another spelling, or a word from their title.'))); return; }
    const here = route && route.persona;
    for (const p of shown) {
      const name = p.display_name || cap(p.persona);
      const g = p.glory || 0;
      const side = g ? h('span', { class: 'row-side' }, h('b', { text: g.toFixed(2) }), 'glory') : '';
      personaList.append(row({ mono: (name.replace(/^the\s+/i, '')[0] || '?').toUpperCase(), hue: p.palette && p.palette.primary, name,
        sub: p.stones ? `${p.stones} stone${p.stones === 1 ? '' : 's'}${p.best_stage ? ' · finest ' + p.best_stage : ''}` : 'awaiting its first stone', subQuiet: !p.stones,
        side, current: here === p.persona, label: `${name}, ${g ? 'glory ' + g.toFixed(2) + ', ' : ''}${p.stones || 0} stones`, onclick: goto('#/temple/' + p.persona) }));
    }
  }

  function renderHere() {
    const p = panes.here; p.textContent = '';
    const pois = (realm && realm.pois) || [];
    p.append(h('p', { class: 'cx-intro', text: realm ? `Points of interest in ${realm.title || 'this realm'}.` : 'Nothing is raised yet.' }));
    if (!pois.length) { p.append(empty('star', 'An open ground', 'This realm keeps no marked places. Walk, and look about you.')); return; }
    const s = ctx.nav.state;
    const items = pois.map(q => ({ q, d: Math.hypot(q.pos[0] - s.x, q.pos[1] - s.z) })).sort((a, b) => a.d - b.d);
    p.append(h('ul', { class: 'rows' }, items.map(({ q, d }) => row({ glyphName: ui.kindGlyph(q.kind), name: q.title || cap(q.kind), sub: q.sub && q.sub !== q.kind ? q.sub : cap(q.kind === 'shrine' ? 'temple' : q.kind || 'place'),
      side: h('span', { class: 'row-side', text: d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km' }), onclick: () => { close(); ui.goPoi(q); } }))));
  }

  const art = h('div');                                       // below what they dreamed about the stones (./dreams.js), which draws itself and may hold words he is typing
  function renderDreams() {
    const p = art; p.textContent = ''; if (!art.isConnected) panes.dreams.append(art); if (ctx.dreams && !ctx.dreams.el.isConnected) panes.dreams.prepend(ctx.dreams.el);
    const d = presence && presence.dream;
    if (d && d.active && d.persona) {
      p.append(h('div', { class: 'dream-now' }, h('i', { class: 'pulse' }), h('div', {},
        h('p', {}, h('b', { class: 'row-name', style: 'display:inline', text: ui.personaName(d.persona) }), ' is dreaming'),
        h('small', { text: [d.title ? `“${d.title}”` : '', d.phase ? 'now: ' + d.phase : ''].filter(Boolean).join(' · ') || 'the dream is taking shape' }))));
      p.lastChild.addEventListener('click', goto('#/temple/' + d.persona)); p.lastChild.style.cursor = 'pointer';
    }
    const recent = ((presence && presence.recent) || []).filter(Boolean);
    if (!recent.length) {
      if (!(d && d.active) && !ctx.dreams) p.append(empty('moon', 'No one is dreaming', presence ? 'The realm is still. When a persona dreams, its painting, song or shape will appear here and in its temple.' : 'Listening for dreams…'));
    } else {
      p.append(h('div', { class: 'section-h', text: 'Recent dreams' }),
        h('ul', { class: 'rows' }, recent.slice(0, 24).map(r => {
          const r2 = ui.scopeRoute(r.scope) || (r.persona ? '#/temple/' + r.persona : null);
          return row({ glyphName: ui.kindGlyph(r.kind || 'painting'), name: r.title || cap(r.kind || 'a dream'),
            sub: [(r.persona || r.by) && !(r.scope || '').endsWith(':' + (r.persona || r.by)) && r.scope ? 'by ' + ui.personaName(r.persona || r.by) : '', 'in ' + ui.scopeName(r.scope || (r.persona ? 'temple:' + r.persona : ''))].filter(Boolean).join(' · '),
            side: h('span', { class: 'row-side', text: r.at ? ui.ago(r.at) : '' }), onclick: r2 ? goto(r2) : () => {} });
        })));
    }
    const g = presence && presence.engine;
    if (g && g.known) p.append(h('p', { class: 'engine-line', text: g.busy ? `The dreaming engine is at work${g.running ? ': ' + g.running : ''}.` : 'The dreaming engine rests, ready.' }));
  }

  // settings
  const QUAL = [['high', 'High'], ['med', 'Medium'], ['low', 'Low'], ['still', 'Still']];
  let soundSwitch, volume, unMeta = null;
  function walkerSettings(player) {
    const option = (value, text) => h('option', { value, text });
    const pick = h('select', { class: 'btn', id: 'cx-walker', style: 'max-width:65%;color-scheme:dark' },
      option('visitor', 'Visitor'), option('off', 'Hide body'));
    pick.value = player.id;
    ui.loadPersonas().then(people => {
      for (const p of people) if (p.persona) pick.append(option(p.persona, ui.personaName(p.persona)));
      pick.value = player.id;
    });
    const status = h('p', { class: 'set-note', role: 'status' });
    function report() {
      const id = player.id;
      status.textContent = player.loading ? 'Loading the character and outfit…' : '';
      player.ready?.then(() => {
        if (id !== player.id) return;
        status.textContent = id === 'visitor' || id === 'off' ? '' : player.avatar
          ? `${ui.personaName(id)} is ready.` : 'Figure unavailable. Using the visitor outfit.';
      });
    }
    report();
    pick.addEventListener('change', () => { player.wear(pick.value); report(); });
    const group = h('div', { class: 'set-group' }, h('h3', { class: 'set-h', text: 'First person' }),
      h('div', { class: 'set-line' }, h('label', { for: 'cx-walker', text: 'Walk as' }), pick),
      status, h('p', { class: 'set-note', text: 'Look down to see your character. The same figure plays the piano and appears in films. Click a person or object to reach out. Your conversations stay separate.' }));
    if (navigator.xr) {
      const vr = h('button', { class: 'btn', type: 'button', text: 'Enter VR', onclick: async () => {
        vr.disabled = true;
        try { await player.enterVR(); close(); }
        catch { ui.toast('Could not start VR. Check headset connection and browser permissions.'); }
        finally { vr.disabled = false; }
      } });
      navigator.xr.isSessionSupported('immersive-vr').then(ok => {
        if (ok) group.append(vr, h('p', { class: 'set-note', text: 'Use a pinch or controller select to interact. Aim at the ground to walk. Hand tracking requires a compatible headset.' }));
      }).catch(() => {});
    } else group.append(h('p', { class: 'set-note', text: 'VR needs a WebXR browser on HTTPS or localhost.' }));
    return group;
  }
  function renderSettings() {
    const p = panes.settings; p.textContent = '';
    if (ctx.engine.player) p.append(walkerSettings(ctx.engine.player));
    const cur = ui.ls.get('empyrean-quality', '') || ctx.engine.quality || (ctx.tier && ctx.tier.name) || 'high';
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Render quality' }, QUAL.map(([v, label]) => h('button', { type: 'button', 'aria-pressed': String(cur === v), text: label,
      onclick: () => { ui.ls.set('empyrean-quality', v); const u = new URL(location.href); u.searchParams.delete('quality'); ui.toast('Re-raising the realm at ' + label.toLowerCase() + ' quality…'); setTimeout(() => { location.href = u.href; }, 500); } })));
    p.append(h('div', { class: 'set-group' }, h('h3', { class: 'set-h', text: 'Quality' }), seg,
      h('p', { class: 'set-note', text: 'Still draws one frame and rests; kind to old machines and batteries. Changing it reloads the page.' })));

    soundSwitch = h('button', { class: 'switch', type: 'button', role: 'switch', id: 'cx-sound', 'aria-checked': String(ui.sound()), 'aria-label': 'Sound', onclick: () => ui.setSound(!ui.sound()) });
    volume = h('input', { class: 'vol', type: 'range', min: '0', max: '1', step: '0.05', value: String(ui.volume()), 'aria-label': 'Volume' });
    volume.addEventListener('input', () => ui.setVolume(Number(volume.value)));
    p.append(h('div', { class: 'set-group' }, h('h3', { class: 'set-h', text: 'Sound' }),
      h('div', { class: 'set-line' }, h('label', { for: 'cx-sound', text: 'Ambient sound and voices' }), soundSwitch),
      h('div', { class: 'set-line' }, h('label', { text: 'Volume', style: 'flex:none;width:80px' }), volume),
      ctx.audio ? '' : h('p', { class: 'set-note', text: 'The realm’s sound is still being composed; your choice is remembered for when it arrives.' })));

    // Who you are. Three cases, in this order: signed in (the server knows you), keys supplied by the server, else the key fields.
    // Anything the server does not say counts as local use, and local use is never limited.
    const who = h('div', { class: 'set-group' }, h('h3', { class: 'set-h', text: 'Keys' }));
    p.append(who);
    const fillWho = () => {
      who.querySelectorAll(':scope > :not(.set-h)').forEach(n => n.remove());
      const c = ui.caps;
      const line = (g, strong, small, cls = '') => h('div', { class: 'ok-line ' + cls }, h('span', { html: glyph(g) }), h('span', {}, h('span', { class: 'ok-main' }, strong), small ? h('small', { class: 'ok-small', text: small }) : ''));
      if (c.identity) {
        who.querySelector('.set-h').textContent = 'You';
        const admin = c.identity.role === 'admin';
        who.append(line(admin ? 'key' : 'eye', ['Signed in as ', h('b', { text: c.identity.user })], admin ? 'You can speak and add to the world.' : 'You can look around; speaking and changes are for the owner.', admin ? 'admin' : 'reader'));
      } else who.querySelector('.set-h').textContent = 'Keys';
      if (c.injectedAny) who.append(line('key', 'This server supplies the keys.', c.identity ? '' : 'You need not enter any.'));
      if (!c.identity && !c.injectedAny) who.append(line('key', 'This world asks you for no key.', 'It answers this computer only. What your AI needs is set under the crystal, “Your world…”.'));
    };
    fillWho();
    unMeta = unMeta || ui.onMeta(() => { if (open && active === 'settings') renderSettings(); });

    p.append(h('div', { class: 'set-group' }, h('h3', { class: 'set-h', text: 'Guidance' }),
      h('button', { class: 'btn', type: 'button', text: 'Show the controls', onclick: () => { close(); setTimeout(() => ui.setHelp(true), 300); } })));
    const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', text });
    p.append(h('div', { class: 'set-group', id: 'cx-credits' }, h('h3', { class: 'set-h', text: 'Credits' }),
      h('p', { class: 'set-note', id: 'cx-made' }, 'Built with ', out('https://github.com/AEON-7/philosophers-stone', 'Philosopher’s Stone'), ', by ', out('https://github.com/AEON-7', 'AEON-7'), '. Apache License 2.0; Celina has a licence of her own.'),
      h('p', { class: 'set-note' }, 'It stands on ', out('https://threejs.org/', 'three.js'), ' (MIT). Set in Cinzel and Cormorant Garamond (SIL Open Font License). Everything this world is made of, and by whom: ', out('/credits', 'credits'), '.')));
  }
  function syncSettings() {
    if (soundSwitch) soundSwitch.setAttribute('aria-checked', String(ui.sound()));
  }

  // the forge: the tab exists only for the owner (the server decides); its counts are read only while it is open
  const forgePanel = createForgePanel(ctx, ui, r => goto(r)());
  // No answer (a restart, a dropped request) is not "not the owner": ask again after 3, 6, 12, 24 and 48 s, then every
  // 60 s, and whenever the Codex is opened, until an answer comes; then never again.
  const forgeAsk = { answered: false, asking: false, timer: 0, tries: 0 };
  function askForge() {
    if (forgeAsk.answered || forgeAsk.asking || !ctx.api.x.forge) return;
    clearTimeout(forgeAsk.timer); forgeAsk.timer = 0;
    forgeAsk.asking = true;
    Promise.resolve(ctx.api.x.forge()).catch(() => null).then(f => {
      forgeAsk.asking = false;
      if (!f) { forgeAsk.timer = setTimeout(askForge, Math.min(60, 3 * 2 ** forgeAsk.tries++) * 1000); return; }
      forgeAsk.answered = true;
      if (f.allowed !== true || tabs.forge) return;
      ui.forgeOpen = true;                       // the realm lists (here and in the palette) name the Forge only to its owner
      addTab('forge', 'Forge', 'settings');
      if (open && active === 'realms') renderRealms();
      ui.forgeOpened?.();                        // the palette, when it is open, draws its list again
      if (wanted === 'forge' && !open) active = 'forge';
    });
  }
  askForge();

  const RENDER = { realms: renderRealms, personas: renderPersonas, here: renderHere, dreams: renderDreams, settings: renderSettings, forge: () => forgePanel.show(panes.forge) };
  function select(id, focusTab) {
    if (active === 'forge' && id !== 'forge') forgePanel.hide();
    active = id; ui.ls.set('empyrean-codex-tab', id);
    for (const t of order) { const on = t === id; tabs[t].setAttribute('aria-selected', String(on)); tabs[t].tabIndex = on ? 0 : -1; panes[t].hidden = !on; }
    RENDER[id]();
    bodyEl.scrollTop = 0;
    if (focusTab) tabs[id].focus({ preventScroll: true });
    if (id === 'dreams') ctx.dreams?.load();
    if (id === 'dreams' && !presence) ctx.api.x.presence().then(pr => { if (!presence) { presence = pr || {}; if (active === 'dreams') renderDreams(); } });
  }

  function openCodex(tab) {
    askForge();                                  // still no word from /x/forge: opening the Codex asks again
    if (tab && RENDER[tab] && tabs[tab]) active = tab;
    if (!open) {
      open = true; ret = document.activeElement;
      el.classList.add('on'); scrim.classList.add('on'); el.setAttribute('aria-hidden', 'false');
      ui.pushLayer({ name: 'codex', modal: true, close: () => close() });
      api.onToggle?.(true);
    }
    select(active, false);
    setTimeout(() => { if (!open) return; (active === 'personas' && !ui.touch ? filter : tabs[active]).focus({ preventScroll: true }); }, 80);
  }
  function close() {
    if (!open) return;
    open = false;
    if (active === 'forge') forgePanel.hide();
    el.classList.remove('on'); scrim.classList.remove('on'); el.setAttribute('aria-hidden', 'true');
    ui.popLayer('codex');
    api.onToggle?.(false);
    if (el.contains(document.activeElement)) (ret && ret !== document.body && document.contains(ret) ? ret : document.getElementById('view'))?.focus?.({ preventScroll: true });
  }
  const api = {
    el, scrim, open: openCodex, close, syncSettings, onToggle: null,
    get isOpen() { return open; },
    setRealm(r, rt) { realm = r; route = rt; if (open && (active === 'here' || active === 'realms' || active === 'personas')) select(active); },
    setPresence(pr) { presence = pr; if (open && active === 'dreams') renderDreams(); },
  };
  return api;
}
