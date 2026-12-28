// THE PRINTER'S PART OF THE PRINT BENCH'S PANEL: which printer, how it is, the last look, "Print now", pause and cancel (docs/PRINTING.md).  It is one
// element that the Workshop's panel sets into its face and that keeps itself up to date.  Every button that moves the machine takes a person's own
// tap (isTrusted): no script of the page can press it.
import { h } from '../../../ui/hud.js';
import { stateWords, clock, span } from './printer.js';

export function createPrinterPanel(shop, { bench }) {
  const { printer, things, shelves } = shop, state = h('div', { class: 'ws-print-state' }), acts = h('div', { class: 'ws-print-acts' }), el = h('section', { class: 'ws-print', 'data-printer': '', 'aria-label': 'The printer' }, state, acts);
  let was = ['', ''], sure = false, said = '';
  const btn = (t, fn, o = {}) => h('button', { class: 'btn ' + (o.primary ? 'primary' : ''), type: 'button', disabled: o.off, 'data-act': o.act, onclick: ev => { if (ev.isTrusted) fn(); } }, t);
  const note = (t, cls = 'ws-note') => h('p', { class: cls, text: t }), fact = (k, v) => [h('dt', { text: k }), h('dd', { text: v })];
  const act = async (what, body) => { sure = false; said = await printer.act(what, body); paint(); };
  const mm = v => v.map(x => +x.toFixed(1)).join(' × ');
  const swatch = t => h('i', { class: 'ws-swatch', style: t.colour ? `background:${t.colour}` : '', 'aria-hidden': 'true' });
  const spool = (t, name) => h('span', { class: 'ws-spool' }, swatch(t), `${name}: ${t.type}${t.remain !== undefined ? `, ${t.remain} % left` : ''}${t.active ? ', in the nozzle' : ''}`);
  const trayName = n => `tray ${n % 4 + 1}${n > 3 ? ` of AMS ${Math.floor(n / 4) + 1}` : ''}`;

  function status() {
    const d = printer.data, p = d?.printer, s = d?.state, j = d?.job;
    if (!d) return [note(printer.away ? 'The Temple does not answer just now.' : 'One moment: the printer is being asked.')];
    if (!p) return [note(d.says || 'No printer is connected.')];
    const temps = [s?.nozzle !== undefined && `nozzle ${s.nozzle} °C${s.nozzle_target ? ` of ${s.nozzle_target}` : ''}`, s?.bed !== undefined && `plate ${s.bed} °C${s.bed_target ? ` of ${s.bed_target}` : ''}`].filter(Boolean).join(', ');
    const live = ['started', 'printing', 'paused'].includes(j?.state), percent = s?.percent;
    return [
      p.stand_in && note('A STAND-IN PRINTER, for trying: nothing is printed.', 'ws-warn ws-stand-in'),
      d.way?.says && note(d.way.says, d.way.can === 'watch' ? 'ws-way' : 'ws-note'),
      h('dl', { class: 'ws-facts' }, fact('Printer', `${p.name}${p.name === p.label ? '' : ` · ${p.label}`}`), fact('State', !d.answering ? d.heard ? 'it does not answer' : 'it has not answered yet' : stateWords(s?.state)), temps && d.answering ? fact('Heat', temps) : null, d.heard && !d.answering ? fact('Last answer', clock(d.heard)) : null,
        d.answering && s?.left_s !== undefined ? fact('Time left', span(s.left_s) + ', says the printer') : null),
      d.says && note(d.says.replace(/^./, c => c.toUpperCase()).replace(/([^.!?])$/, '$1.') + (d.answering ? '' : ` ${d.heard ? `What stands here is from ${clock(d.heard)}.` : ''}`), 'ws-warn'),
      s?.trays && d.answering && h('div', { class: 'ws-spools', 'aria-label': 'In the AMS' }, ...s.trays.map(t => spool(t, trayName(t.n)))),
      s?.spool && !s.ams && d.answering && h('div', { class: 'ws-spools' }, spool(s.spool, 'on the outside spool')),
      p.plate_mm && String(p.plate_mm) !== '220,220,250' && note(`The bench draws a common plate of 220 mm, and its own reckoning speaks of it. This printer’s is ${mm(p.plate_mm)} mm${p.cut_mm ? `, with a corner of ${mm(p.cut_mm)} mm cut away at the front left` : ''}; the last look goes by that.`),
      d.answering && ['printing', 'paused'].includes(s?.state) && !d.ours && note(`Something that was not sent from here is printing${s.file ? `: “${s.file}”` : ''}.`, 'ws-warn ws-not-ours'),
      percent !== undefined && h('div', { class: 'ws-bar', role: 'progressbar', 'aria-label': 'Printed', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(percent)) }, h('i', { style: `width:${percent}%` }), h('span', { text: `${Math.round(percent)} %` })),
      j && (j.state === 'stored' ? note(`“${j.title}” (${j.file}). ${j.says}`, 'ws-way') : j.state === 'sending' ? note(`“${j.title}” is on its way to the printer.`) : live ? note(`Printing “${j.title}” (${j.file}).${printer.isThis(j) ? ' The layers on the bench follow the printer’s percentage.' : ''}`) : note(`Last sent: “${j.title}”, ${({ done: 'finished', failed: 'not printed', cancelled: 'cancelled', stopped: 'stopped', unsure: 'not sure', gone: 'no longer on the printer' })[j.state]}. ${j.says || ''}`, ['failed', 'unsure'].includes(j.state) ? 'ws-warn' : 'ws-note')),
    ];
  }

  function actions() {
    const d = printer.data, s = d?.state, j = d?.job, look = printer.look, p = things.piece; if (!d?.printer) return [];
    const live = d.answering && ['printing', 'paused'].includes(s?.state), out = [];
    const all = d.way?.can !== 'watch';
    if (live && all) out.push(sure && !d.ours && note('This print was not sent from here: somebody started it at the printer or from another program. Stop it all the same?', 'ws-warn'),
      h('div', { class: 'ws-acts' }, s.state === 'printing' ? btn('Pause', () => act('pause'), { act: 'pause' }) : btn('Resume', () => act('resume'), { act: 'resume', primary: true }),
        sure ? [btn(d.ours ? 'Yes, stop this print' : 'Yes, stop a print that is not from here', () => act('cancel', d.ours ? {} : { not_ours: true }), { act: 'cancel-yes' }), btn('No, let it run', () => { sure = false; paint(); })] : btn('Cancel', () => { sure = true; paint(); }, { act: 'cancel' })));
    if (j && !printer.isThis(j) && ['sending', 'started', 'printing', 'paused'].includes(j.state)) out.push(h('div', { class: 'ws-acts' }, btn('Show it on the bench', () => bench(j.thing, j.version))));
    for (const a of d.asks || []) out.push(h('div', { class: 'ws-ask', 'data-ask': a.id }, note(`${a.says ? `An agent’s key that calls itself ${things.nameOf(a.says)}` : 'An agent’s key'} asks you to print “${a.title}”: ${a.why}`), h('div', { class: 'ws-acts' }, btn('Look at it', () => bench(a.thing, a.version, a.plate)), btn('Not this', () => act('dismiss', { ask: a.id })))));
    if (said) out.push(note(said, 'ws-warn'));
    if (look) {
      const v = look.seen;
      if (!all) return out;
      if (look.error) out.push(note(look.error.replace(/^./, c => c.toUpperCase()).replace(/([^.!?])$/, '$1.'), 'ws-warn'), h('div', { class: 'ws-acts' }, look.bed && btn('With the textured PEI plate', () => printer.lookAt()), btn('Close', () => printer.forget())));
      else if (!v) out.push(note(look.going ? 'It is on its way.' : 'The slicer is at work; nothing has gone to the printer.'), look.going ? null : h('div', { class: 'ws-acts' }, btn('Not now', () => printer.forget())));
      else {
        const shut = v.shut, ready = () => Math.max(0, 900 - (performance.now() - look.at));
        const now = btn('Print now', () => printer.start(), { primary: true, act: 'print-now', off: true }); if (!shut) setTimeout(() => { now.disabled = false; }, ready());
        const lay = btn('Only put it on the printer', () => printer.start(true), { act: 'store', off: true }); setTimeout(() => { lay.disabled = false; }, ready());
        // the slicer must be told which plate lies there: it sets the plate's heat by it
        const beds = v.beds && h('fieldset', { class: 'ws-trays ws-beds' }, h('legend', { text: 'Which plate lies in the printer? Look, and choose.' }),
          ...Object.entries(v.beds).map(([k, words]) => h('label', { class: 'ws-tray' }, h('input', { type: 'radio', name: 'ws-bed', value: k, checked: v.bed_type === k, onchange: () => { if (v.bed_type !== k) printer.lookAt(k); } }), h('span', { text: words.replace(/^./, c => c.toUpperCase()) }))));
        const trays = v.trays && h('fieldset', { class: 'ws-trays' }, h('legend', { text: 'Filament, from the AMS' }),
          ...v.trays.map(t => h('label', { class: 'ws-tray' + (t.fits ? '' : ' no') }, h('input', { type: 'radio', name: 'ws-tray', value: String(t.n), checked: printer.tray === t.n, disabled: !t.fits, onchange: () => printer.choose(t.n) }), spool(t, trayName(t.n)))));
        out.push(h('div', { class: 'ws-last', role: 'group', 'aria-label': 'The last look before printing' }, h('div', { class: 'ws-h', text: 'The last look' }),
          h('dl', { class: 'ws-facts' }, fact('What', `${v.title}, version ${v.version}${v.plates > 1 ? `, plate ${v.plate} of ${v.plates}` : ''}`), fact('Size', mm(v.size_mm) + ' mm'), fact('Plate', v.printer.plate_mm ? `the printer’s, ${mm(v.printer.plate_mm)} mm${v.printer.cut_mm ? `, less ${mm(v.printer.cut_mm)} at the front left` : ''}` : 'its size is not known'), v.bed_type ? fact('Sliced for', `the ${v.beds[v.bed_type]}`) : null, fact('Material', `${v.material}, by ${v.profile}`), fact('About how long', v.minutes ? `${span(v.minutes * 60)}, the slicer reckons` : 'the slicer did not say'), v.grams ? fact('Filament', `about ${v.grams} g`) : null, fact('File', v.file), fact('On', v.printer.name + (v.printer.stand_in ? ' (a stand-in)' : ''))),
          beds, trays, !v.trays && v.spool ? h('div', { class: 'ws-spools' }, spool(v.spool, 'on the outside spool')) : null, shut ? note(v.shut, 'ws-warn') : null,
          note('See that the plate is clear and the right filament is in: the Temple cannot see the plate. Once it starts, the machine heats and moves.'),
          h('div', { class: 'ws-acts ws-second' }, btn('Not now', () => printer.forget()), lay, now)));
      }
    } else {
      const kept = p?.source === 'shelf', busy = ['sending', 'started', 'printing', 'paused'].includes(j?.state), free = d.answering && ['idle', 'finished'].includes(s?.state);
      const why = !shelves.yours ? '' : !kept ? 'Keep it first; then it can be sent.' : !d.slicer.ready ? d.slicer.says : busy || !free ? d.answering ? 'It can be sent when the printer is free.' : 'It can be sent when the printer answers.' : '';
      if (all && !live && !busy) out.push(h('div', { class: 'ws-acts' }, btn('Send to the printer', () => { said = ''; printer.lookAt(); }, { primary: true, act: 'send', off: !!why })), why ? note(why) : null);
    }
    return out;
  }

  function paint() {
    const d = printer.data, look = printer.look;
    // while the print leads the layers, the panel's own slider only shows where they are
    const i = document.getElementById('ws-layers');
    if (i) { i.disabled = printer.following(); if (i.disabled) { i.value = things.layer; const o = i.parentNode.querySelector('output'); if (o) o.textContent = `${things.layer} of ${things.count}  ·  ${(things.layer * things.height).toFixed(2)} mm`; } }
    const a = JSON.stringify([printer.away, d && [d.printer, d.state, d.answering, d.heard && !d.answering && d.heard, d.says, d.job, d.way, d.ours]]);
    const b = JSON.stringify([d && [!!d.printer, d.state?.state, d.answering, d.job && [d.job.id, d.job.state], d.asks, d.slicer, d.way, d.ours], printer.tray, look && [look.piece, !!look.seen, look.error, look.going], printer.piece(), things.piece?.id, shelves.yours, sure, said]);
    if (a !== was[0]) { was[0] = a; state.replaceChildren(h('div', { class: 'ws-h', text: 'The printer' }), ...status().filter(Boolean)); }
    if (b !== was[1]) { was[1] = b; const held = acts.contains(document.activeElement) ? document.activeElement.dataset.act : ''; acts.replaceChildren(...actions().flat().filter(Boolean)); if (held) acts.querySelector(`[data-act="${held}"]`)?.focus({ preventScroll: true }); }
  }
  const off = printer.on(paint);
  return { el, paint, dispose() { off(); printer.forget(); el.remove(); } };
}

/** While he stands in the Workshop with the panel shut, a small card offers what is waiting for the printer: what a persona asks him to print, or what
 *  one has just made (in the talk, say).  Its button is a tap of his that opens the last look; nothing goes to the printer by it. */
export function createPrinterOffer(shop, { open }) {
  const { printer, things, shelves } = shop, el = h('aside', { class: 'ws-offer panel ui-live', role: 'status', 'data-offer': '', hidden: '' });
  let seen = null, shown = '';
  const gone = new Set();
  if (!document.querySelector('link[href="js/ui/workshop.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: 'js/ui/workshop.css' }));
  document.getElementById('hud').append(el);
  function offer() {
    if (!printer.data?.printer || !shelves.yours || printer.data.way?.can === 'watch') return null;
    const a = (printer.data.asks || []).find(x => !gone.has(x.id));
    if (a) return { key: a.id, thing: a.thing, version: a.version, plate: a.plate, words: `${a.says ? things.nameOf(a.says) : 'An agent'} asks you to print “${a.title}”.` };
    // what a persona has made since he came in: what stood there then is not offered
    if (shelves.state !== 'read') return null;
    if (!seen) seen = new Set(shelves.list.map(d => d.id + '/' + d.version));
    const d = shelves.list.find(x => x.hand === 'agent' && !x.rest && !seen.has(x.id + '/' + x.version) && !gone.has(x.id + '/' + x.version));
    return d ? { key: d.id + '/' + d.version, thing: d.id, version: d.version, plate: 1, words: `New on the shelves: “${d.title}”.` } : null;
  }
  return {
    update(away) {
      const o = offer(), now = away && o ? o.key : '';
      if (now === shown) return; shown = now; el.hidden = !now; if (!now) return el.replaceChildren();
      const tap = (t, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: ev => { if (ev.isTrusted) fn(); } }, t);
      el.replaceChildren(h('p', { text: o.words }), h('div', { class: 'ws-acts' }, tap('To the printer', () => { gone.add(o.key); open(o); }, 'primary'), tap('Not now', () => { gone.add(o.key); this.update(away); })));
    },
    dispose() { el.remove(); },
  };
}
