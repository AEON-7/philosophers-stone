// The Forge panel: a tab of the codex.  The same counts as the hall (world/forge-core.js), as a list.  Read again every 20 s while it is open.
//   const fp = createForgePanel(ctx, ui, go);   fp.show(paneEl)   fp.hide()
import { look, words, waiting } from '../world/forge-core.js';

export function createForgePanel(ctx, ui, go) {
  const { h, glyph } = ui;
  let pane = null, timer = 0, gen = 0;
  async function read() {
    const g = ++gen; let f = null, s = null;
    try { f = await ctx.api.x.forge(); if (f && f.allowed) s = await ctx.api.x.forgeStatus(); } catch (e) { /* drawn as cold */ }
    if (g === gen && pane) paint(f ? look(f, s) : waiting());
  }
  function paint(L) {
    const W = words(L); pane.textContent = '';
    pane.append(h('p', { class: 'cx-intro', text: 'The model your personas speak through, and what your talks have left behind. Counts only, never a word of a conversation.' }));
    if (L.state !== 'lit') pane.append(h('div', { class: 'empty fx-empty' }, h('div', { html: glyph('node') }), h('h3', { text: W.anvil.text }), h('p', { text: W.anvil.data.note })));
    else {
      const stat = (n, name) => h('div', { class: 'stat' }, h('b', { text: String(n) }), h('span', { text: name }));
      const meter = (name, v) => { const fill = h('i', { class: 'fx-fill' }); fill.style.setProperty('width', (100 * v.have / v.of).toFixed(1) + '%');
        return h('div', { class: 'fx-meter' + (v.have === v.of ? ' full' : ''), role: 'img', 'aria-label': `${name}: ${v.have} of ${v.of}` }, h('div', { class: 'fx-m-top' }, h('span', { class: 'fx-m-name', text: name }), h('b', { text: `${v.have}/${v.of}` })), h('div', { class: 'fx-track' }, fill)); };
      pane.append(h('section', { class: 'fx-model' }, h('h3', { class: 'fx-name', text: W.anvil.text }), h('p', { class: 'fx-ck', text: L.host }),
        h('div', { class: 'stats' }, stat(L.turns, 'turns'), stat(L.talks, 'talks'), stat(L.stones, 'stones')), h('div', { class: 'fx-meters' }, meter('Talks', L.refuse), meter('Stones', L.comply)),
        h('div', { class: 'section-h', text: 'On the racks' }), h('div', { class: 'fx-chips' }, ['gold', 'good', 'bad', 'pairs'].map(k => h('span', { class: 'chip quiet', text: W.racks[k].text })))));
    }
    pane.append(h('ul', { class: 'rows fx-walk' }, h('li', {}, h('button', { class: 'row', type: 'button', onclick: () => go('#/forge') }, h('span', { class: 'row-glyph', html: glyph('gate'), 'aria-hidden': 'true' }), h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: 'Walk to the Forge' }))))));
  }
  const seen = () => { if (pane && !document.hidden) read(); };
  return {
    show(p) { pane = p; pane.textContent = ''; pane.append(h('p', { class: 'cx-intro', text: 'Reading the forge…' })); read(); clearInterval(timer); timer = setInterval(seen, 20000); document.addEventListener('visibilitychange', seen); },
    hide() { clearInterval(timer); timer = 0; gen++; pane = null; document.removeEventListener('visibilitychange', seen); },
  };
}
