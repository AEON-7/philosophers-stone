// The clothes of a persona, in the talk (docs/ALIVE-HOME.md): the owner chooses, stars, looks and says yes; she chooses by her own words in a reply.
//
//   const clothes = createClothes({ api, live: () => her host (figure/host.js) or null, say, onChange })
//   clothes.el                               the panel, for the talk; clothes.button, its button in the toggle bar
//   await clothes.meet(persona, name)        ask the server; the button shows only when there is something to show (never for a guest)
//   await clothes.heard({ id, name, ok, why })   the reply's `event: wear`: the server has checked and noted it; now she changes
//
// The server's state is what was chosen; what stands before him is the figure's. The panel says so when the two are not the same.
// A file that is missing, or is not the one described, is named: in its row, over the list when it is what she should be wearing, and once in the console.
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, title, go) => { const b = h('button', cls, text); b.type = 'button'; if (title) b.title = title; b.addEventListener('click', go); return b; };

const DEGREE = ['', 'wholly covered', 'covered, light', 'evening', 'evening, bare shoulders', 'the boldest'];
const WAITS = { files: 'Its files are not the ones described: it waits.', card: 'Its description has not come yet.', check: 'Not yet looked at in every pose.', yes: 'Waits for your yes.' };
const LACK = { missing: f => `${f} is missing`, other: f => `${f} is not the file described`, card: f => `Its description belongs to another ${f}`, broken: f => `${f}, the list of more outfits, cannot be read`, unread: f => `${f}, its description, cannot be read` };
/** What is wrong with a file, in words ('gala.glb is missing'), from the server's {file, why}; '' when it says nothing. Pure. */
export const lacking = l => (l && l.file && LACK[l.why] ? LACK[l.why](l.file) : '');
const waits = o => (o.ready && lacking(o.lack) ? lacking(o.lack) + '.' : (o.wait === 'files' || o.wait === 'card') && lacking(o.lack) ? lacking(o.lack) + ': it waits.' : WAITS[o.wait] || 'It is not ready yet.');
export const WHYS = {
  not_approved: 'It waits for your yes.', not_made: 'It is not ready yet.', too_soon: 'One moment: the last change is only just done.', changed: 'Its files have changed since you looked. Look again.',
  came_with: 'This one belongs to the figure: it always stays.', unknown: 'There is nothing of that name.', he_chose: 'You chose, and your choice holds.',
  too_many: 'That was often enough for this hour.', not_connected: 'It could not be written down.',
};
const time = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

/** A title in a sentence: one that brings its own article ('The night sky') gets no second. Pure. */
const the = (title, first) => { const t = /^the /i.test(title) ? title.slice(4) : title; return (first ? 'The ' : 'the ') + t; };

/** The line over the list: who chose, and how long it holds. Pure. */
export function whoChose(s, name) {
  const o = s && s.outfits.find(x => x.id === s.wears), lost = s && s.instead_of && s.instead_of !== s.wears ? s.outfits.find(x => x.id === s.instead_of) || { title: s.instead_title || s.instead_of } : null;
  if (lost) return `${the(lost.title, true)} cannot be worn now${lacking(lost.lack) ? ' (' + lacking(lost.lack) + ')' : ''}: ${o ? `${name} wears ${the(o.title)}` : `${name} has nothing else to wear`}.`;
  if (!o) return `Nothing of the wardrobe is ready yet: ${name} wears a plain suit.`;
  if (s.by === 'him') return s.holds_until ? `${the(o.title, true)} is your choice. It holds until ${time(s.holds_until)}.` : `${the(o.title, true)} was your choice. ${name} may change now.`;
  return s.by === 'her' ? `${name} chose ${the(o.title)}.` : `${name} wears ${the(o.title)}.`;
}

/** Is there anything to see here: more than the one outfit somebody comes in, or something that is wrong with a file? Pure. */
export const choice = s => s.outfits.length > 1 || s.outfits.some(o => o.id !== s.wears || lacking(o.lack)) || !!(s.lacks || []).length;

export function createClothes({ api, live, say = () => {}, onChange = () => {} }) {
  let persona = null, name = '', s = null, open = false, busy = false, seen = null, note = '', run = 0; const said = new Set();
  const el = h('section', 'wd'); el.hidden = true; el.setAttribute('aria-label', 'Clothes');
  const line = h('p', 'wd-line'), free = btn('wd-b', 'Let go', 'Your choice no longer holds: the persona may change again', () => change({ do: 'free' })), told = h('p', 'wd-note'), list = h('ul', 'wd-list');
  const top = h('div', 'wd-top'); top.append(line, free); told.setAttribute('role', 'status'); el.append(top, told, list);
  const button = btn('ch-tg', 'Clothes', 'What is worn now, and the other clothes', () => { open = !open; if (open) refresh(); else back(); paint(); });
  button.hidden = true; button.setAttribute('aria-expanded', 'false');

  const figure = () => { const l = live(); return l && l.state === 'in' && l.outfits().length ? l : null; };
  const worn = () => { const f = figure(), o = f && f.outfits().find(x => x.worn); return o ? o.name : null; };
  const tell = t => { note = t || ''; told.textContent = note; told.hidden = !note; };

  /** Put on her what the server says she wears (or `want`, to look at). -> did it come? */
  async function dress(want) {
    const f = figure(); if (!f || !want) return false;
    if (worn() === want) return true;
    const r = await f.wear(want);
    if (!r.ok) tell(/stand still/.test(r.why) ? `${name} has not stood still long enough to change. Ask again in a moment.` : /^[\w.-]+\.(glb|json)\b/.test(r.why) ? `It did not come: ${r.why}. Nothing was changed.` : 'It did not come just now. Nothing was changed.');
    return r.ok;
  }
  const back = () => { if (seen) { seen = null; if (s) dress(s.name); } };

  async function change(body) {
    if (busy || !persona) return; busy = true; const mine = run; tell(''); paint();
    try {
      const r = await api.x.clothe(persona, body); if (mine !== run) return;
      s = r; if (!r.ok) tell(WHYS[r.why] || 'That did not go.');
      if (r.ok && body.do === 'approve') {        // his yes, and she keeps on what he has just looked at
        const w = await api.x.clothe(persona, { do: 'wear', id: body.id }); if (mine !== run) return; s = w; if (!w.ok) tell(WHYS[w.why] || 'That did not go.');
      }
      if (r.ok && body.do !== 'star' && body.do !== 'unstar') { seen = null; paint(); await dress(s.name); }
    } catch (e) { if (mine === run) tell(e && e.status === 429 ? 'A little slower: too many changes at once.' : 'The temple did not answer. Nothing was changed.'); }
    if (mine === run) { busy = false; paint(); onChange(); }
  }
  async function look(o) {                      // on her, for him to see; nothing is noted until he says yes
    if (busy) return; busy = true; const mine = run; tell('A moment: changing, for you to look.'); paint();
    const ok = await dress(o.name); if (mine !== run) return;
    busy = false; if (ok) { tell(''); seen = { id: o.id, print: o.print }; } paint();
  }

  function row(o) {
    const li = h('li', 'wd-o'), on = s.wears === o.id && !seen, f = figure(), trying = seen && seen.id === o.id;
    li.classList.toggle('on', on); li.classList.toggle('waits', !o.ready);
    const t = h('div', 'wd-t'); t.append(h('span', 'wd-n', o.title), h('span', 'wd-d', [o.degree ? DEGREE[o.degree] : '', ...o.occasion.slice(0, 3)].filter(Boolean).join(' · ')));
    const act = h('div', 'wd-a'), star = s.stars.him.includes(o.id);
    const st = btn('wd-star', star ? '★' : '☆', star ? 'One of your favourites' : 'Make it a favourite', () => change({ do: star ? 'unstar' : 'star', id: o.id }));
    st.setAttribute('aria-label', o.title + ': favourite'); st.setAttribute('aria-pressed', String(star)); st.disabled = busy; act.append(st);
    const add = (text, title, go, off) => { const b = btn('wd-b', text, title, go); b.disabled = busy || !!off; act.append(b); };
    if (on) act.append(h('span', 'wd-on', f && worn() !== o.name ? 'chosen' : 'worn now'));
    else if (o.ready) add('Choose', 'It is put on, and stays until you let go', () => change({ do: 'wear', id: o.id }));
    if (o.wait === 'yes') {
      if (trying) { add('Yes, this one', 'It may be worn from now on', () => change({ do: 'approve', id: o.id, seen: o.print })); add('No', 'Back to what was worn', () => { back(); paint(); }); }
      else add('Look at it', f ? `${name} puts it on for you to see` : `${name} must be here, to show it to you`, () => look(o), !f);
    }
    li.append(t, act); if (o.says) li.append(h('span', 'wd-s', o.says)); if (!o.ready || lacking(o.lack)) li.append(h('span', 'wd-w', waits(o))); if (o.wait === 'yes' && o.known) li.append(h('span', 'wd-w', 'Still to be mended: ' + o.known));
    return li;
  }
  function paint() {
    el.hidden = !open || !s; button.setAttribute('aria-expanded', String(!el.hidden)); button.classList.toggle('on', !el.hidden);
    if (el.hidden) return;
    const f = figure(), on = s.outfits.find(o => o.id === s.wears), w = worn();
    line.textContent = seen ? 'For you to look at. Shall it stay?' : f && on && w && w !== on.name ? `${the(on.title, true)} is not on yet: ${name} wears ${the((s.outfits.find(o => o.name === w) || { title: w }).title)}.` : whoChose(s, name) + (!f ? ` You see it when ${name} is here.` : '');
    free.hidden = !(s.by === 'him' && s.holds_until); free.disabled = busy; told.hidden = !note;
    const at = list.scrollTop, active = document.activeElement, keep = active && list.contains(active) ? [...list.querySelectorAll('button')].indexOf(active) : -1;
    list.replaceChildren(...[...s.outfits].sort((a, b) => (a.degree || 9) - (b.degree || 9)).map(row)); list.scrollTop = at;
    if (keep >= 0) { const b = list.querySelectorAll('button')[keep]; if (b) b.focus({ preventScroll: true }); }
  }
  async function refresh() {
    const mine = run, p = persona, got = await api.x.clothes(p); if (mine !== run || !got || !Array.isArray(got.outfits)) return;
    s = got; button.hidden = !choice(s);
    const lacks = [...(s.lacks || []).map(lacking), ...s.outfits.filter(o => o.wait === 'files' || o.lack).map(o => `${o.id}: ${waits(o)}`)].filter(Boolean);
    for (const l of lacks) if (!said.has(l)) { said.add(l); console.warn('clothes: ' + l); }
    if (!note && (s.lacks || []).length) tell(lacking(s.lacks[0]) + '.');
    paint();
    if (!seen && figure() && s.name && worn() !== s.name) { await dress(s.name); if (mine === run) paint(); }      // changed on another device, or she did not come to it before
  }
  return {
    el, button, refresh, get state() { return s; }, get trying() { return seen; },
    async meet(p, called) { ++run; persona = p; name = called || p; s = null; open = false; seen = null; busy = false; button.hidden = true; tell(''); paint(); if (p) await refresh(); },
    leave() { back(); ++run; persona = null; s = null; open = false; button.hidden = true; paint(); },
    async heard(d) {
      const mine = run; if (!persona || !d) return;
      if (!d.ok) { if (d.why === 'not_connected') say(`What ${name} wanted to wear could not be written down.`); return; }
      seen = null; const got = await api.x.clothes(persona); if (mine !== run) return; if (got) s = got; paint();
      if (typeof d.name === 'string') await dress(d.name); if (mine === run) paint();
    },
  };
}
