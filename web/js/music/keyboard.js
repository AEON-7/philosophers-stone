// The computer keyboard as a piano, by the PLACE of the keys (KeyboardEvent.code), so it is the same shape on every layout.
//
//   2 3   5 6 7   9 0   =            S D   G H J   L ;
//  Q W E R T Y U I O P [ ]          Z X C V B N M , . /
//
// PLAYING AND WALKING.  The piano listens only while one element, `el`, has the focus, and `el` is an <input> (read-only,
// so no phone keyboard opens).  Every key handler of the world (core/nav.js, ui/hud.js, ui/chat.js) already leaves the
// keys alone while an input has the focus.  So while someone plays nothing walks, and the moment the focus goes anywhere
// else the piano lets every note go and the world has its keys back.  There is no second switch that could disagree.
export const KEYS = Object.freeze(Object.fromEntries([
  ...'KeyZ KeyS KeyX KeyD KeyC KeyV KeyG KeyB KeyH KeyN KeyJ KeyM Comma KeyL Period Semicolon Slash'.split(' ').map((c, i) => [c, i]),
  ...'KeyQ Digit2 KeyW Digit3 KeyE KeyR Digit5 KeyT Digit6 KeyY Digit7 KeyU KeyI Digit9 KeyO Digit0 KeyP BracketLeft Equal BracketRight'.split(' ').map((c, i) => [c, i + 12]),
]));
/** Keys that lie where a piano has none: they sound nothing and do nothing else either (a browser may open its search at one of them). */
const DUMB = new Set(['Digit1', 'Digit4', 'Digit8', 'Minus', 'KeyA', 'KeyF', 'KeyK', 'Quote', 'Backslash', 'IntlBackslash']);
const NAMES = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', BracketLeft: '[', BracketRight: ']', Equal: '=' };
/** What is printed on a key on a US keyboard; `layout` (navigator.keyboard's map, where there is one) says what is really there. */
export const capOf = (code, layout) => layout?.get?.(code)?.toUpperCase() || NAMES[code] || code.replace(/^(Key|Digit)/, '');
/** Which row of the board a key lies in: the lower one is played on the lower manual. */
export const rowOf = code => KEYS[code] === undefined ? null : /^(Key[ZSXDCVGBHNJML]|Comma|Period|Semicolon|Slash)$/.test(code) ? 'lower' : 'upper';
export const HELP = [['Z … /  and  Q … ]', 'play'], ['← →', 'octave'], ['↑ ↓', 'harder, softer'], ['Space', 'sustain pedal, while held'], ['Enter', 'hold the chord'], ['Backspace', 'silence'], ['Esc', 'stop playing']];

export function createKeyboard({ performer, base = 48, low = 0, high = 127, onAction = () => {}, onFocus = () => {}, doc = document }) {
  const el = doc.createElement('input');
  el.type = 'text'; el.readOnly = true; el.inputMode = 'none'; el.autocomplete = 'off'; el.className = 'music-keybed'; el.setAttribute('aria-label', 'Play with the computer keyboard. Escape stops.');
  let on = false;
  const down = ev => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) { performer.drop('typed'); return; }                          // a shortcut: some systems never tell when its key goes up
    const c = ev.code;
    if (Object.hasOwn(KEYS, c)) { eat(ev); if (!ev.repeat) { const n = base + 12 * performer.octave + KEYS[c]; if (n < low || n > high) return; onAction('note', ev); performer.press('typed', c, n); } return; }
    if (DUMB.has(c)) { eat(ev); return; }
    if (c === 'PageUp' || c === 'PageDown') { eat(ev); if (!ev.repeat) onAction(c === 'PageUp' ? 'before' : 'next'); return; } if (c === 'Backquote') { eat(ev); if (!ev.repeat) onAction('record'); return; }
    if (c === 'Space') { eat(ev); if (!ev.repeat) performer.pedal('typed', true); } else if (c === 'Enter') { eat(ev); if (!ev.repeat) performer.setHold(!performer.hold); }
    else if (c === 'ArrowLeft' || c === 'ArrowRight') { eat(ev); performer.setOctave(performer.octave + (c === 'ArrowRight' ? 1 : -1)); } else if (c === 'ArrowUp' || c === 'ArrowDown') { eat(ev); performer.setVelocity(performer.velocity + (c === 'ArrowUp' ? 0.1 : -0.1)); }
    else if (c === 'Backspace') { eat(ev); onAction('panic'); } else if (c === 'Escape') { eat(ev); el.blur(); onAction('leave'); }
    else if (c !== 'Tab' && !/^F\d/.test(c)) ev.stopPropagation();
  };
  const eat = ev => { ev.preventDefault(); ev.stopPropagation(); };
  const up = ev => { if (ev.code === 'Space') performer.pedal('typed', false); if (/^(Meta|OS)/.test(ev.code)) performer.drop('typed'); performer.release('typed', ev.code); ev.stopPropagation(); };
  const focus = () => { on = true; onFocus(true); }, blur = () => { on = false; performer.drop('typed'); onFocus(false); };
  el.addEventListener('keydown', down); el.addEventListener('keyup', up); el.addEventListener('focus', focus); el.addEventListener('blur', blur);
  return { el, base, get playing() { return on; }, focus() { el.focus({ preventScroll: true }); }, blur() { el.blur(); }, dispose() { blur(); el.remove(); } };
}
