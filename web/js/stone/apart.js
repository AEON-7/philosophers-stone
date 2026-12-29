// A REALM THAT SOMEBODY ELSE MADE.  It is a program, and a program may do whatever the page around it may do.  So it does not get this page: it stands in a frame
// without an origin (server/realms.py gives that frame its rules), sees none of your talks, stones, names or settings, and can send nothing out.  This is the side
// of the world: the frame, who made what one sees, and the way back.  It hears four messages from in there and answers none (apart-inside.js).
import { THREE } from '../core/engine.js';
import { h, ask } from './ui.js';

const PATIENCE = 60000, ROUTE = /^#\/[a-z][a-z0-9/_-]{0,80}$/, WHO = /^[a-z0-9][a-z0-9_-]{0,39}$/;
export const SAFE = 'It was made by somebody else and stands in a room of its own: it cannot read your talks, your stones or your settings, and it can send nothing out.';

export async function build(ctx, { realm: id, sub }) {
  if (!globalThis.trustedTypes) throw new Error('this browser is too old to keep a realm by somebody else apart. A newer one can');
  const r = (await ask('/x/realms')).realms.find(x => x.id === id); if (!r || !r.room) throw new Error('it is not here any more');
  const q = new URLSearchParams({ realm: id, ...(sub ? { sub } : {}), ...(ctx.query?.get('quality') ? { quality: ctx.query.get('quality') } : {}) });
  const frame = h('iframe', { class: 'st-apart', sandbox: 'allow-scripts', allow: '', referrerpolicy: 'no-referrer', title: r.title, src: r.room + '?' + q });
  const more = h('p', { class: 'st-apart-more', hidden: true, text: SAFE + (r.means ? ` ${r.licence}: ${r.means}` : '') });
  const plate = h('div', { class: 'st-apart-plate' }, h('button', { type: 'button', class: 'btn', text: 'Leave', onclick: () => ctx.go('#/hall') }),
    h('button', { type: 'button', class: 'st-apart-who', 'aria-expanded': 'false', onclick: e => { more.hidden = !more.hidden; e.currentTarget.setAttribute('aria-expanded', String(!more.hidden)); } }, h('b', { text: r.title }), h('span', { text: ` by ${r.maker} · ${r.licence}` })), more);
  let hear, timer, rest; const wake = () => { clearTimeout(rest); ctx.engine.start(); };            // the big world rests behind the room; the next step out of it wakes it
  const gone = () => { wake(); removeEventListener('hashchange', wake); removeEventListener('message', hear); clearTimeout(timer); document.body.classList.remove('st-is-apart'); frame.remove(); plate.remove(); };
  const ready = new Promise((ok, no) => {
    timer = setTimeout(() => no(new Error('it did not begin')), PATIENCE);
    hear = ev => {
      const m = ev.data; if (ev.source !== frame.contentWindow || !m || m.stone !== 1) return;
      if (m.ready) ok(); else if (typeof m.failed === 'string') no(new Error(m.failed.slice(0, 200)));
      else if (typeof m.go === 'string') { if (ROUTE.test(m.go) && document.activeElement === frame) ctx.go(m.go); }
      else if (typeof m.talk === 'string' && WHO.test(m.talk) && document.activeElement === frame) ctx.once('personas', () => ctx.api.personas()).then(l => { if ((l || []).some(p => p.persona === m.talk)) ctx.chat?.open(m.talk); }).catch(() => {});
    };
    addEventListener('message', hear);
  });
  document.getElementById('labels').after(frame);
  try { await ready; } catch (e) { gone(); throw e; }
  clearTimeout(timer); addEventListener('hashchange', wake); document.body.classList.add('st-is-apart'); document.body.append(plate); frame.classList.add('on'); frame.focus();
  return { id: 'own:' + id, title: r.title, subtitle: `${r.sub ? r.sub + ' · ' : ''}by ${r.maker}`, scene: new THREE.Scene(), colliders: [], interactables: [], spawn: { pos: [0, 0], yaw: 0 }, bounds: { r: 1 }, oracle: false, dispose: gone, afterPlace() { rest = setTimeout(() => ctx.engine.stop(), 7000); } };
}
