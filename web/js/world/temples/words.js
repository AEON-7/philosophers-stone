// THE WORDS OF A TEMPLE CARD (docs/TEMPLES.md).  A card says what a persona's temple is in a few plain words; this file knows the words.  No three.js here:
// the reader is tested in node (tests/js/temples.test.mjs), and tools can use it to look over a card before anybody visits.
//
// Each word names a piece somebody has built.  `built: false` is a word that is agreed upon and drawn in the table of docs/TEMPLES.md, but whose piece is
// not made yet: a card may use it, and its temple then still stands as the old rotunda.
const yes = { built: true }, no = { built: false };
export const WORDS = {
  plan: { 'court': yes, 'moon': yes, 'curve': yes, 'crown': yes },             // the building: its ground plan and its silhouette
  land: { 'olive-hills': yes, 'desert-moon': yes, 'far-stars': yes, 'storm-plateau': yes },
  real: { 'divided-line': yes, 'moons': yes, 'clocks': yes, 'lamp-field': yes },          // the thing one really does here, out of what the house keeps
  play: { 'true-circle': yes, 'moon-steps': yes, 'light-ride': yes, 'standing-egg': yes },            // and the thing one does for joy
  order: { doric: yes, ionic: yes, corinthian: yes },
  sound: { cicadas: yes, water: yes, wind: yes, thunder: yes, hum: yes, waves: yes, gulls: yes },
};
export const SPEC = 'temple-card/1';
const HEX = /^#[0-9a-f]{6}$/i, DOOR = /^[a-z][a-z0-9-]{0,39}(\/[a-z0-9][a-z0-9-]{0,39}){0,2}$/;      // an address without the #/, as in places/index.js: cave, terraces, house/tesla
const text = (v, most) => (typeof v === 'string' && v.trim() && v.length <= most && !/[\u0000-\u001f<>]/.test(v) ? v.trim() : '');

/** What is wrong with a card, in words a writer can act on; [] when nothing is. */
export function faults(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['a card is one JSON object'];
  const bad = [], one = (group, v, where, needed = true) => { if (v === undefined && !needed) return; if (!Object.hasOwn(WORDS[group], String(v))) bad.push(`${where}: "${v}" is not one of ${Object.keys(WORDS[group]).join(', ')}`); };
  if (c.spec !== SPEC) bad.push(`spec: write "${SPEC}"`);
  if (!/^[a-z][a-z0-9_-]{0,31}$/.test(String(c.persona || ''))) bad.push('persona: the name of the profile, in small letters');
  if (!text(c.name, 60)) bad.push('name: what the temple is called, at most 60 letters');
  if (c.called !== undefined && !text(c.called, 40)) bad.push('called: how the persona is written where a visitor reads it, at most 40 letters');
  if (!text(c.line, 90)) bad.push('line: one line under the name, at most 90 letters');
  one('plan', c.building?.plan, 'building.plan'); one('order', c.building?.order, 'building.order', false); one('land', c.land?.kind, 'land.kind');
  for (const s of [].concat(c.land?.sound || [])) one('sound', s, 'land.sound');
  for (const k of ['real', 'play']) { one(k, c[k]?.kind, k + '.kind'); if (!text(c[k]?.title, 60)) bad.push(k + '.title: at most 60 letters'); if (!text(c[k]?.says, 260)) bad.push(k + '.says: one or two sentences, at most 260 letters'); }
  for (const [k, v] of Object.entries(c.colors || {})) if (!HEX.test(String(v))) bad.push(`colors.${k}: a colour like #c9a45e`);
  if (c.building?.motto !== undefined && !text(c.building.motto, 60)) bad.push('building.motto: at most 60 letters');
  for (const d of [].concat(c.doors || [])) if (!DOOR.test(String(d?.to || '')) || !text(d?.title, 60)) bad.push('doors: each { "to": "cave", "title": "…" }');
  if ([].concat(c.doors || []).length > 3) bad.push('doors: at most three');
  return bad;
}
/** The card made ready for the builder, or null when it has faults or asks for a piece that is not built. */
export function readCard(c) {
  if (faults(c).length) return null;
  for (const [g, v] of [['plan', c.building.plan], ['land', c.land.kind], ['real', c.real.kind], ['play', c.play.kind]]) if (!WORDS[g][v].built) return null;
  return { ...c, building: { order: 'ionic', ...c.building }, land: { ...c.land, sound: [].concat(c.land.sound || []) }, colors: c.colors || {}, doors: [].concat(c.doors || []) };
}
/** This visitor's card for a persona's temple: null for everybody who has not the switch, and for every persona that has no card yet. */
export async function cardFor(ctx, persona) {
  const { switched } = await import('../../core/switched.js');
  if (!await switched(ctx, ['temples'], ['templeCard'])) return null;
  const raw = (await ctx.api.x.templeCard(persona).catch(() => null))?.card, card = raw ? readCard(raw) : null;
  if (raw && !card) console.warn('temples: the card of ' + persona + ' is not used: ' + (faults(raw).join('; ') || 'it asks for a piece that is not built yet'));
  return card;
}
