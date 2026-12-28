// Colours that arrive as data (a persona's palette, a realm or node hue) are validated here, once, and only ever set
// through the CSSOM (el.style.setProperty), never concatenated into a style="…" string. Pure; tested in tests/js/chat.test.mjs.
const HEX = /^#[0-9a-f]{3,8}$/i;

/** `v` if it is a plain #hex colour, else `fallback` (default null). */
export function safeColor(v, fallback = null) {
  return typeof v === 'string' && HEX.test(v) ? v : fallback;
}

/** Set a CSS custom property to a validated colour; with no valid colour the property is removed (the stylesheet default applies). */
export function setColorVar(el, name, v, fallback = null) {
  const c = safeColor(v, fallback);
  if (c) el.style.setProperty(name, c); else el.style.removeProperty(name);
  return el;
}
