// Inspector card: what you see when you step up to a thing. Built from thing.kind / title / sub / data.
// Anchored bottom-centre (a bottom sheet on phones); Esc or "Step back" closes it.
const SKIP = new Set(['id', 'title', 'sub', 'kind', 'focus', 'go', 'act', 'palette', 'rooms', 'growth', 'hue', 'has_layout', 'example', 'display_name', 'arch',
  'media', 'anchor', 'seed', 'workflow', 'prompt', 'caption', 'by', 'at', 'pos', 'look', 'claim', 'value', 'greeting', 'summary', 'url', 'src', 'image', 'thumb',
  'card', 'note', 'waiting', 'concept', 'route', 'name', 'origin', 'palette', 'portrait', 'topic_tags', 'disciplines', 'source_debate', 'timestamp', 'resistance', 'persona', 'state_note']);
const STAGES = [[0, 'ore'], [0.30, 'cut'], [0.48, 'crystal'], [0.66, 'radiant'], [0.84, 'transcendent']];     // mirrors lib/design.js STAGE_FLOORS
const EXHIBITS = new Set(['painting', 'sculpture', 'screen', 'music', 'inscription']);
const BYLINES = new Set(['human', 'dreamer', 'agent']);
/** An egg is left behind by a conversation in a place (ids eg-xxxxxxxx, or `<place>-egg-<n>`; data carries `kind` but no `by`/`at`).
 *  An overlay exhibit (ids ex-xxxxxxxx, `by` human|dreamer|agent) also carries `kind`, so the kind alone proves nothing. */
export function isEgg(th, d = {}) {
  if (!EXHIBITS.has(th && th.kind)) return false;
  const ids = [th.id, d.id].map(v => String(v == null ? '' : v));
  if (ids.some(i => /^ex-/.test(i)) || BYLINES.has(d.by)) return false;
  if (ids.some(i => /^eg-/.test(i) || /-egg-\d+$/.test(i))) return true;
  return d.kind === th.kind && !d.by && !d.at;
}

/** `opts.ghost`: a copy that is never seen, only measured (hud.freeRect): it builds the card for a thing where the card would
 *  stand, says nothing to the page (no `inspecting` class, no focus, hidden from assistive technology) and is taken down at once. */
export function createInspector(ctx, ui, opts = {}) {
  const ghost = !!opts.ghost;
  const { h, glyph, cap, num, when } = ui;
  const x = h('button', { class: 'x', type: 'button', 'aria-label': 'Close', html: glyph('close') });
  const eyebrow = h('div', { class: 'eyebrow' });
  const title = h('h2', { class: 'card-title', id: 'card-title' });
  const sub = h('div', { class: 'card-sub' });
  const body = h('div', { class: 'card-body' });
  const actions = h('div', { class: 'card-actions' });
  const reason = h('p', { class: 'card-reason', id: 'card-reason', hidden: true });         // why an action is withheld: one line
  const el = h('section', ghost ? { class: 'card panel ghost', 'aria-hidden': 'true', inert: '' } : { class: 'card panel', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'card-title', 'aria-hidden': 'true' },
    x, h('header', { class: 'card-head' }, eyebrow, title, sub), body, actions, reason);
  if (ghost) { title.removeAttribute('id'); reason.removeAttribute('id'); }
  let current = null, token = 0, open = false;

  x.addEventListener('click', () => stepBack());
  // on a phone, while the talk is only its microphone (chat.js, setMini), a card is its title at the upper edge, so that the world stays free; a tap on it opens it whole, another folds it (chat.css)
  el.querySelector('.card-head').addEventListener('click', () => { if (document.querySelector('#hud > .ch.mini')) { el.classList.toggle('whole'); requestAnimationFrame(syncScroll); } });
  el.addEventListener('keydown', ev => { if (ev.key === ' ' || ev.key === 'Enter') ev.stopPropagation(); });

  function stepBack() { if (ctx.nav.state.focused) ctx.nav.release(); else hide(); }

  // ---------------------------------------------------------------- pieces
  const btn = (label, fn, cls = '', icon) => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, icon ? h('span', { html: glyph(icon), style: 'display:contents' }) : '', label);
  const facts = pairs => h('dl', { class: 'facts' }, pairs.filter(p => p && p[1] !== '' && p[1] != null).map(([k, v, isNum]) => h('div', {}, h('dt', { text: k }), h('dd', { class: isNum ? 'num' : '', text: String(v) }))));
  const chat = (persona, opts) => () => {
    if (!ui.canChat()) { ui.toast(ui.REASON_CHAT); return; }
    if (ctx.chat && ctx.chat.open) { hide(); ctx.chat.open(persona, opts); }
    else ui.toast('The conversation is not open yet; the voices are still being tuned.');
  };
  /** A "Speak" action. For a reader it stays visible but is disabled (aria-disabled, so it can still be focused and read), and the card says why. */
  const speakBtn = (label, persona, opts, cls = '') => {
    const b = btn(label, chat(persona, opts), cls);
    if (!ui.canChat()) { b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-describedby', 'card-reason'); b.classList.remove('primary'); b.dataset.withheld = 'chat'; }
    return b;
  };
  function prettyKey(k) { return cap(String(k).replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()); }
  function prettyVal(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'boolean') return v ? 'yes' : 'no';
    if (typeof v === 'number') return num(v, Math.abs(v) < 10 ? 2 : 0);
    if (typeof v === 'string') return v.length > 160 ? v.slice(0, 157) + '…' : v;
    if (Array.isArray(v)) { const prim = v.filter(a => a != null && typeof a !== 'object'); return prim.length ? prim.slice(0, 6).map(prettyVal).join(', ') + (prim.length > 6 ? '…' : '') : (v.length ? v.length + ' items' : null); }
    if (typeof v === 'object') { const e = Object.entries(v).filter(([, a]) => a != null && typeof a !== 'object'); return e.length ? e.slice(0, 4).map(([a, b]) => `${a} ${prettyVal(b)}`).join(' · ') : null; }
    return String(v);
  }
  const norm = v => String(v == null ? '' : v).toLowerCase().replace(/[\s·.…:;,\-–—]+/g, ' ').trim();
  let dupOf = [];                                                  // title / sub of the card being built: a row repeating them is noise
  function kv(data, extraSkip = []) {
    if (!data || typeof data !== 'object') return null;
    let ents = Object.entries(data).filter(([k]) => !SKIP.has(k) && !extraSkip.includes(k));
    const zeros = ents.filter(([, v]) => v === 0).length;
    if (zeros >= 3) ents = ents.filter(([, v]) => v !== 0);          // a wall of zeros says nothing ("no engagement source")
    const rows = ents.map(([k, v]) => [prettyKey(k), prettyVal(v)]).filter(([, v]) => v != null && !dupOf.includes(norm(v))).slice(0, 8);
    if (!rows.length) return null;
    return h('dl', { class: 'kv' }, rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]));
  }
  const clamp = (t, n) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, t.lastIndexOf(' ', n - 1) > n * 0.6 ? t.lastIndexOf(' ', n - 1) : n - 1) + '…' : t; };
  /** The one-sentence note a thing carries (data.note / waiting / caption), shown as a lede rather than a table row. */
  const noteOf = d => [d.waiting, d.note, d.caption, d.summary].find(v => typeof v === 'string' && v.trim() && v !== 'placeholder') || '';
  const rule = () => h('hr', { class: 'card-rule' });

  // ---------------------------------------------------------------- kinds
  function stoneBody(th, d, my) {
    const v = d.value || {};
    const val = typeof v.value === 'number' ? v.value : (typeof d.value === 'number' ? d.value : null);
    const out = [];
    if (d.claim) out.push(h('blockquote', { class: 'claim', text: d.claim }));
    const id = d.id ?? th.id, doubt = ctx.dreams?.about(id);      // what somebody dreamed against it (./dreams.js, his alone)
    if (doubt) out.push(doubt);
    if (val != null || v.stage) {
      const pct = Math.max(0, Math.min(1, Number.isFinite(val) ? val : 0)) * 100;
      out.push(h('div', { class: 'valuebar' },
        h('div', { class: 'vb-row' }, h('span', { class: 'vb-stage', text: v.stage || d.stage || 'stone' }), val != null ? h('span', { class: 'vb-num', text: val.toFixed(2), 'aria-label': 'value ' + val.toFixed(2) }) : ''),
        h('div', { class: 'vb-track', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '1', 'aria-valuenow': String(val || 0), 'aria-label': 'Value' }, h('div', { class: 'vb-fill', style: `width:${pct.toFixed(1)}%` }),
          STAGES.slice(1).map(([lo]) => h('i', { class: 'vb-tick', style: `left:${lo * 100}%` }))),
        h('div', { class: 'vb-scale', 'aria-hidden': 'true' }, STAGES.map(([lo, name], i) => h('span', { class: (i === 0 ? 'first ' : '') + (i === STAGES.length - 1 ? 'last ' : '') + (name === (v.stage || d.stage) ? 'cur' : ''), style: `left:${i === STAGES.length - 1 ? 100 : lo * 100}%`, text: name })))));
    }
    out.push(facts([['Weight', num(v.weight ?? d.weight), true], ['Tier', v.tier || d.tier || (v.tier_score != null ? 'unranked' : '')], ['Confidence', num(v.confidence ?? d.confidence), true]]));
    const chips = [];
    const held = v.held ?? d.held;
    if (held) chips.push(h('span', { class: 'chip', text: held === true ? 'held' : `held ×${held}` }));
    if (v.unresolved || d.unresolved) chips.push(h('span', { class: 'chip warn', text: 'unresolved' }));
    if (v.downshifted) chips.push(h('span', { class: 'chip quiet', text: 'downshifted' }));
    if (d.shattered) chips.push(h('span', { class: 'chip warn', text: 'shattered' }));
    if (chips.length) out.push(h('div', { class: 'chips' }, chips));
    const more = h('div', { class: 'stone-more' });
    out.push(more);
    const fill = full => {
      if (!full || my !== token) return;
      more.textContent = '';
      const where = full.appears_in || d.appears_in;
      if (Array.isArray(where) && where.length) {
        more.append(h('div', { class: 'where', text: 'Displayed ' + where.slice(0, 3).map(w => `at the ${w.where || 'temple'} of ${ui.personaName(w.persona)}`).join('; ') + '.' }));
      } else if (full.persona) more.append(h('div', { class: 'where', text: `Kept in the Temple of ${ui.personaName(full.persona)}.` }));
      const lin = full.lineage || d.lineage;
      if (Array.isArray(lin) && lin.length) {
        more.append(h('div', { class: 'section-h', text: 'Lineage' }),
          h('ol', { class: 'lineage' }, lin.slice(0, 6).map(l => h('li', {}, typeof l === 'object' ? [h('em', { text: cap(l.event || l.kind || 'event') }), String(l.detail || l.note || l.from || '').replace(/^seed:/, 'seeded from ')] : String(l)))));
      }
      if (Array.isArray(full.links) && full.links.length) {
        more.append(h('div', { class: 'section-h', text: 'Bonds' }),
          h('ol', { class: 'lineage' }, full.links.slice(0, 2).map(l => h('li', {}, h('em', { text: (l.from === id ? '' : 'is ') + (l.kind || 'linked') + (l.from === id ? '' : ' by') }), l.note || ''))));
      }
      if (Array.isArray(full.for_owner)) more.append(h('p', { class: 'where', text: 'How it came to be, what it is bound to and who tried it are for the owner only.' }));
    };
    if (id != null && /^\d+$/.test(String(id))) {
      more.append(h('div', { class: 'where', text: 'Reading its lineage…' }));
      ctx.api.stone(id).then(fill).catch(() => { if (my === token) { more.textContent = ''; fill(d.lineage || d.appears_in ? d : null); } });
    } else fill(d);
    return out;
  }

  function personaBody(th, d) {
    const p = d.persona || th.id;
    const rec = ui.personas.find(x => x.persona === p);
    const out = [];
    if (d.greeting) out.push(h('p', { class: 'greeting', text: d.greeting }));
    else { const l = d.epithet || (rec && rec.title); if (l && !dupOf.includes(norm(l))) out.push(h('p', { class: 'lede', text: l })); }
    if (rec && (rec.stones || rec.glory)) out.push(rule(), statRow(rec));
    return out;
  }
  function statRow(p) {
    const g = p.glory || 0;
    return h('div', { class: 'stats' },
      h('div', { class: 'stat' + (g ? '' : ' dim') }, h('b', { text: g ? g.toFixed(2) : '—' }), h('span', { text: 'Glory' })),
      h('div', { class: 'stat' + (p.stones ? '' : ' dim') }, h('b', { text: String(p.stones || 0) }), h('span', { text: 'Stones' })),
      h('div', { class: 'stat' + (p.best ? '' : ' dim') }, h('b', { text: p.best ? p.best.toFixed(2) : '—' }), h('span', { text: 'Best', title: p.best_stage || '' })));
  }
  function shrineBody(th, d) {
    const out = [];
    if (d.title && d.title !== th.title && d.title !== sub.textContent) out.push(h('p', { class: 'lede', text: d.title }));
    if (d.stones || d.glory) out.push(statRow(d));
    // sparks of the last day and week, set on the card by the plaza's pulse (only when something stirred this week)
    if (d.sparks_this_week) out.push(facts([['Sparks today', d.sparks_today ?? 0, true], ['Sparks this week', d.sparks_this_week, true]]));
    else if (d.sparks_sealed) out.push(h('p', { class: 'where', text: 'What stirred here this week is for the owner only.' }));
    if (d.stages && typeof d.stages === 'object') {
      const st = Object.entries(d.stages).filter(([, n]) => n);
      if (st.length) out.push(h('div', { class: 'chips' }, st.map(([k, n]) => h('span', { class: 'chip quiet', text: `${n} ${k}` }))));
    }
    if (!d.stones && !d.glory) out.push(h('p', { class: 'where', text: 'No stones are set here yet; the temple waits for its first claim.' }));
    return out;
  }
  function exhibitBody(th, d, egg) {
    const out = [];
    if (d.sealed) out.push(h('p', { class: 'lede', text: 'It came out of a talk. What it is called, and what was said, is for the owner only.' }));
    if (d.caption && d.caption !== 'placeholder') out.push(h('p', { class: 'lede', text: d.caption }));
    const by = d.by || (egg ? '' : d.persona);
    if (!egg && (by || d.at)) out.push(h('div', { class: 'byline' }, 'dreamed by ', h('b', { text: ui.personaName(by || 'dreamer') }), d.at ? ` on ${when(d.at)}` : ''));
    if (th.kind === 'inscription' && d.text) out.push(h('p', { class: 'greeting', text: d.text }));
    if (th.kind === 'music' && (d.mode || d.tempo)) out.push(facts([['Mode', d.mode || ''], ['Tempo', d.tempo ? d.tempo + ' bpm' : '']]));
    if (d.prompt) out.push(h('details', { class: 'prompt' }, h('summary', { text: 'The prompt' }), h('p', { text: d.prompt })));
    return out;
  }
  function placeBody(th, d) {
    if (d.sealed) return [h('p', { class: 'lede', text: 'Something was talked over here, and the ground grew round it. What it was, and how often, is for the owner only.' })];
    const out = [], note = noteOf(d), known = facts([['Form', d.form || ''], ['Visits', d.visits ?? '', true], ['Talks', d.conversations ?? d.sessions ?? '', true], ['Eggs', d.eggs ?? '', true]]);
    if (note && !dupOf.includes(norm(note))) out.push(h('p', { class: 'lede', text: note }));                // a stop of a place carries its sentence as `note` (docs/PLACES.md), ground that grew as `summary`
    if (known.childNodes.length) out.push(known);
    return out;
  }
  function gateBody(th, d) {
    const out = [];
    out.push(h('p', { class: 'lede', text: th.go ? `A gate. Beyond it lies ${th.title.replace(/^(Return to )?(the )?/i, 'the ')}.` : 'A gate.' }));
    const rest = kv(d);
    if (rest) out.push(rest);
    return out;
  }
  /** Characters and artists: concept as the lede, themes as chips, the rest tidy. */
  function beingBody(th, d) {
    const out = [];
    if (d.concept) out.push(h('p', { class: 'lede', text: th.kind === 'character' ? String(d.concept) : clamp(d.concept, 230) }));
    const themes = Array.isArray(d.themes) ? d.themes : String(d.themes || '').split(/,\s*/).filter(Boolean);
    if (themes.length) out.push(h('div', { class: 'chips' }, themes.slice(0, 3).map(t => h('span', { class: 'chip quiet', text: t }))));
    const aka = Array.isArray(d.aka) ? d.aka.join(', ') : String(d.aka || '');
    const rest = kv(d, ['themes', 'aka', 'sheets']);
    if (rest) out.push(rest);
    const sheets = Array.isArray(d.sheets) ? d.sheets.length + ' reference sheets' : d.sheets;
    const note = [aka && !dupOf.some(x => x && norm(aka).includes(x)) ? 'Also called ' + aka : '', sheets && !dupOf.some(x => x.includes('sheets')) ? sheets : ''].filter(Boolean).join(' · ');
    if (note) out.push(h('p', { class: 'where', text: note }));
    return out;
  }
  function playbillBody(th, d) {
    const prods = Array.isArray(d.productions) ? d.productions : [];
    if (!prods.length) return [h('p', { class: 'lede', text: noteOf(d) || 'Nothing is playing yet.' })];
    return [h('div', { class: 'section-h', text: 'Now showing' }),
      h('ol', { class: 'lineage' }, prods.slice(0, 5).map(p => h('li', {}, h('em', { text: p.title || p.id }), (p.logline || p.state) ? '· ' + (p.logline || p.state) : '')))];
  }
  const GO_LABEL = go => (/^#\/hall/.test(go) ? 'Return to the Hall' : /^#\/temple\//.test(go) ? 'Enter the temple' : 'Enter');
  const EYEBROWS = { shrine: 'Temple', gate: 'Gate', stone: 'Stone', persona: 'Presence', place: 'Place', node: 'Node', character: 'Being', artist: 'Artist', guest: 'Guest', target: 'Target',
    board: 'Board', table: 'Strategy table', playbill: 'Playbill', lot: 'Foundation', altar: 'Altar', chapel: 'Chapel', object: 'Keepsake' };

  // ---------------------------------------------------------------- show / hide
  function show(th) {
    if (!th) return hide();
    if (th !== current) el.classList.remove('whole');
    current = th; const my = ++token;
    const d = th.data || {};
    const k = th.kind || 'thing';
    const empty = k === 'painting' && (/^awaiting/.test(String(th.id)) || /empty frame/i.test(th.sub || ''));
    const egg = isEgg(th, d);                                              // left behind by a conversation, not dreamed in the dream studio
    eyebrow.innerHTML = glyph(ui.kindGlyph(k), 'eb-glyph');
    eyebrow.append(empty ? 'An empty frame' : egg ? 'Keepsake · ' + k : EYEBROWS[k] || (EXHIBITS.has(k) ? 'A dream · ' + k : cap(k)));
    let titleText = th.title || cap(k);
    let subText = th.sub || '';
    if (k === 'shrine' && /^glory /.test(subText)) subText = d.title || '';
    if (k === 'gate' && subText === 'gate') subText = '';
    if (EXHIBITS.has(k) && subText === k) subText = '';
    if (k === 'stone') subText = d.persona ? 'from the Temple of ' + ui.personaName(d.persona) : '';
    if (k === 'persona' && subText === 'speak') subText = d.epithet || (ui.personas.find(x => x.persona === (d.persona || th.id)) || {}).title || '';
    subText = subText.replace(/\s*·\s*Enter (the )?(temple|hall|realm).*$/i, '').replace(/^click to .*$/i, '').replace(/^(speak|enter)$/i, '');
    // a stone's title is its claim cut short: the claim is shown whole below, so the title would only say it twice
    const stoneClaim = k === 'stone' && d.claim && norm(d.claim).startsWith(norm(titleText).replace(/ ?$/, '')) ? d.claim : '';
    title.textContent = stoneClaim ? 'A claim' : titleText;
    el.classList.toggle('plain-title', !!stoneClaim);
    sub.textContent = subText; sub.hidden = !subText;
    dupOf = [norm(titleText), norm(subText)].filter(Boolean);
    body.textContent = ''; actions.textContent = '';

    let parts = [];
    const acts = [];
    if (k === 'stone') {
      parts = stoneBody(th, d, my);
      const sid = d.id ?? th.id;
      if (d.persona && sid != null && ui.route?.persona !== d.persona) acts.push(btn('See it in its temple', () => go(`#/temple/${d.persona}/stone/${sid}`), 'primary'));
    }
    else if (k === 'persona') {
      parts = personaBody(th, d);
      acts.push(speakBtn('Speak', d.persona || th.id, undefined, 'primary'));
    } else if (k === 'shrine') {
      parts = shrineBody(th, d);
      if (th.go) acts.push(btn('Enter the temple', () => go(th.go), 'primary'));
      if (d.persona) acts.push(speakBtn('Speak', d.persona));
    } else if (k === 'place') {
      parts = placeBody(th, d);
      const persona = d.persona || ui.route?.persona;
      if (persona) acts.push(speakBtn('Speak here', persona, { place: d.id || th.id }, 'primary'));
    } else if (EXHIBITS.has(k)) {
      parts = exhibitBody(th, d, egg);
      if ((k === 'screen' || k === 'music') && th.act) {
        let playing = !!(d.playing ?? th.playing);
        const b = btn(playing ? 'Pause' : 'Play', () => { try { th.act({ toggle: true }); } catch (e) { /* exhibit */ } playing = !playing; b.lastChild.textContent = playing ? 'Pause' : 'Play'; b.firstChild.innerHTML = glyph(playing ? 'pause' : 'play'); }, 'primary', playing ? 'pause' : 'play');
        acts.push(b);
      }
    } else if (k === 'gate') parts = gateBody(th, d);
    else if (k === 'character' || k === 'artist') parts = beingBody(th, d);
    else if (k === 'playbill') parts = playbillBody(th, d);
    else {
      const note = noteOf(d), r = kv(d);
      parts = [note && !dupOf.includes(norm(note)) ? h('p', { class: 'lede', text: note }) : null, r];
    }

    if (typeof d.card === 'function') d.card({ h, btn, speakBtn, parts, acts, ghost, canChat: ui.canChat() });      // a thing that makes its own card (ui/board.js)
    if (th.go && k !== 'shrine') acts.unshift(btn(th.goLabel || GO_LABEL(th.go), () => go(th.go), 'primary'));
    if (k === 'persona' && th.go) acts.push(btn('Enter the temple', () => go(th.go)));
    // a reader's disabled actions: one quiet line saying why, once
    const withheld = acts.some(a => a.dataset && a.dataset.withheld === 'chat');
    reason.hidden = !withheld; reason.textContent = withheld ? ui.REASON_CHAT : '';
    // first primary wins; the rest are quiet hairlines
    let seen = false; for (const a of acts) { if (a.classList.contains('primary')) { if (seen) a.classList.remove('primary'); seen = true; } }
    if (acts.length) acts.push(h('span', { class: 'spacer' }));
    acts.push(btn('Step back', stepBack, 'quiet', 'back'));
    body.append(...parts.filter(Boolean));
    actions.append(...acts);
    body.scrollTop = 0; el.scrollTop = 0;
    el.classList.add('on');
    if (ghost) { open = true; return; }
    el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('inspecting');
    open = true;
    requestAnimationFrame(syncScroll);
  }
  /** A soft fade at the foot of the body when more lies below (so a clipped row never looks like a bug). */
  function syncScroll() { body.classList.toggle('more', body.scrollHeight - body.clientHeight - body.scrollTop > 6); }
  body.addEventListener('scroll', syncScroll, { passive: true });
  new ResizeObserver(syncScroll).observe(body);
  function go(route) { hide(); ctx.nav.release(); ctx.go(route); }
  function hide() {
    if (!open) return;
    open = false; current = null; token++;
    el.classList.remove('on'); el.setAttribute('aria-hidden', 'true');
    if (ghost) return;
    document.body.classList.remove('inspecting');
    if (el.contains(document.activeElement)) document.getElementById('view')?.focus({ preventScroll: true });
  }
  if (!ghost) ui.onMeta(() => { if (open && current) show(current); });           // sign-in state changed under an open card: redraw its actions
  return { el, show, hide, get isOpen() { return open; }, get current() { return current; } };
}
