// Compass: a thin ribbon at the top centre. Cardinal letters and marks for the realm's pois and gates by bearing
// relative to the walker's heading (yaw 0 faces -Z, which we call north). Hover names the nearest; click goes there.
// In the Oracle view it turns north-up.
const SPAN = Math.PI;              // the ribbon shows ±90°
const MAX_MARKS = 16;
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

export function createCompass(ctx, ui) {
  const { h } = ui;
  const track = h('div', { class: 'compass-track' });
  const marksEl = h('div', { class: 'cp-marks' });
  const el = h('div', { class: 'compass', role: 'group', 'aria-label': 'Compass' }, track, marksEl, h('div', { class: 'cp-notch', 'aria-hidden': 'true' }), h('div', { class: 'cp-mode', text: 'north above', 'aria-hidden': 'true' }));

  // ticks every 15°, cardinals as letters, intercardinals as taller ticks
  const ticks = [];
  for (let i = 0; i < 24; i++) {
    const a = -i * Math.PI / 12;                // bearing (yaw) of this tick: east is -90°
    const card = i % 6 === 0 ? 'NESW'[i / 6] : null;
    const t = card ? h('div', { class: 'cp-card' + (card === 'N' ? ' n' : ''), text: card, 'aria-hidden': 'true' }) : h('div', { class: 'cp-tick' + (i % 3 === 0 ? ' mid' : ''), 'aria-hidden': 'true' });
    track.appendChild(t); ticks.push({ a, el: t });
  }

  let pois = [], marks = [], width = 360, pick = 0, lastKey = '';
  function setRealm(realm) {
    pois = (realm && realm.pois) || [];
    for (const m of marks) m.el.remove();
    marks = pois.map(p => {
      const name = h('span', { class: 'cp-name' }, p.title || ui.cap(p.kind));
      const dist = h('em');
      name.appendChild(dist);
      const b = h('button', { class: 'cp-mark' + (p.kind === 'gate' ? ' gate' : ''), type: 'button', 'aria-label': (p.title || p.kind) + (p.kind === 'gate' ? ', a gate' : ''), tabindex: '-1' }, h('i'), name);
      b.addEventListener('click', ev => { ev.stopPropagation(); ui.goPoi(p); });
      b.style.opacity = '0';
      marksEl.appendChild(b);
      return { p, el: b, dist, shown: false, rel: 0, d: 0 };
    });
    pick = 0; lastKey = '';
  }

  function update(t, dt) {
    const nav = ctx.nav, s = nav.state;
    const oracle = s.mode === 'oracle';
    const heading = oracle ? 0 : s.yaw;
    width = el.clientWidth || 360;
    const key = `${heading.toFixed(3)}|${s.x.toFixed(1)}|${s.z.toFixed(1)}|${width}|${oracle}`;
    if (key === lastKey) return;
    lastKey = key;
    const px = width / SPAN;
    for (const tk of ticks) {
      const rel = wrap(tk.a - heading);
      const x = width / 2 - rel * px;
      tk.el.style.transform = `translateX(${x.toFixed(1)}px)`;
      tk.el.style.visibility = Math.abs(rel) > SPAN / 2 + 0.2 ? 'hidden' : '';
    }
    // which marks to show: gates always, then the nearest pois (re-ranked a few times a second)
    for (const m of marks) { const dx = m.p.pos[0] - s.x, dz = m.p.pos[1] - s.z; m.d = Math.hypot(dx, dz); m.rel = wrap(Math.atan2(-dx, -dz) - heading); }
    if ((pick -= dt) <= 0 || pick > 1) {
      pick = 0.4;
      const ranked = marks.filter(m => m.d > 2).sort((a, b) => a.d - b.d);
      const keep = new Set(ranked.filter(m => m.p.kind === 'gate'));
      for (const m of ranked) {                       // nearest first; a farther mark at the same bearing stays hidden
        if (keep.size >= MAX_MARKS) break;
        if (keep.has(m)) continue;
        let clash = false; for (const k of keep) if (Math.abs(wrap(k.rel - m.rel)) * px < 15) { clash = true; break; }
        if (!clash) keep.add(m);
      }
      // the nearest three that sit in view and apart get their names on hover of the ribbon
      const near = [];
      for (const m of ranked) { if (near.length >= 3) break; if (Math.abs(m.rel) < SPAN * 0.42 && near.every(n => Math.abs(n.rel - m.rel) * px > 120)) near.push(m); }
      const dmax = ranked.length ? ranked[Math.min(ranked.length - 1, MAX_MARKS - 1)].d : 1;
      for (const m of marks) { m.keep = keep.has(m); m.el.classList.toggle('near', near.includes(m)); m.el.classList.toggle('far', m.d > dmax * 0.66); }
    }
    for (const m of marks) {
      const inView = m.keep && Math.abs(m.rel) < SPAN / 2;
      const edge = Math.min(1, (SPAN / 2 - Math.abs(m.rel)) / 0.35);
      const op = inView ? Math.max(0.15, edge) * (m.el.classList.contains('far') ? 0.7 : 1) : 0;
      m.el.style.opacity = op.toFixed(2);
      m.el.style.pointerEvents = op > 0.3 ? 'auto' : 'none';
      m.el.tabIndex = -1;
      if (inView) m.el.style.transform = `translateX(${(width / 2 - m.rel * px).toFixed(1)}px)`;
      m.dist.textContent = m.d < 1000 ? Math.round(m.d) + ' m' : (m.d / 1000).toFixed(1) + ' km';
    }
  }
  return { el, setRealm, update };
}
