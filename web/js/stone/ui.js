// The few things our own sheets are made of.  A sheet is a <dialog>: the browser itself keeps the keys, the focus and the way back.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
}
export const button = (text, onclick, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, text, onclick });
export const label = (text, field, note) => h('label', { class: 'st-l' }, h('span', { text }), field, note && h('small', { text: note }));

export async function ask(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let d = null; try { d = await r.json(); } catch (e) { /* told below */ }
  if (!r.ok) throw new Error((d && d.error) || 'The server did not answer.');
  return d;
}

/** A sheet over the world.  -> { el, body, close, say(text, bad) } */
export function sheet(title, { wide = false, stay = false, onclose } = {}) {
  const body = h('div', { class: 'st-body' }), line = h('p', { class: 'st-say', role: 'status' });
  const el = h('dialog', { class: 'st panel' + (wide ? ' wide' : ''), 'aria-label': title }, h('header', {}, h('h2', { text: title }), !stay && h('button', { type: 'button', class: 'st-x', 'aria-label': 'Close', text: '×', onclick: () => el.close() })), body, line);
  for (const k of ['keydown', 'keyup', 'keypress']) el.addEventListener(k, e => e.stopPropagation());      // the world behind does not walk while somebody writes
  if (stay) el.addEventListener('cancel', e => e.preventDefault());
  el.addEventListener('close', () => { el.remove(); onclose?.(); });
  document.body.append(el); el.showModal();
  return { el, body, close: () => el.close(), say(text, bad) { line.textContent = text || ''; line.classList.toggle('bad', !!bad); } };
}
/** Runs a step of a sheet: the button rests meanwhile, and what goes wrong is said in the sheet. */
export async function during(s, btn, fn) {
  const was = btn.textContent; btn.disabled = true; s.say('');
  try { return await fn(); } catch (e) { s.say(e.message, true); } finally { btn.disabled = false; btn.textContent = was; }
}
