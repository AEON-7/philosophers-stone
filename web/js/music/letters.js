// WHAT IS PRINTED ON HIS KEYS.  The piano goes by the place of a key (keyboard.js); the picture of it shows the letters of the board that lies before him: the browser's own map where it has one (Chrome, Edge),
// else a guess from its language, and each key he presses puts its true letter on its cap.
const DE = { KeyZ: 'Y', KeyY: 'Z', Semicolon: 'Ö', Slash: '-', BracketLeft: 'Ü', BracketRight: '+', Equal: '´' }, FR = { KeyQ: 'A', KeyW: 'Z', KeyZ: 'W', Semicolon: 'M', KeyM: ',', Comma: ';', Period: ':', Slash: '!', BracketLeft: '^', BracketRight: '$' };
const US = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', BracketLeft: '[', BracketRight: ']', Equal: '=' };
export function createLetters({ nav = globalThis.navigator, onChange = () => {} } = {}) {
  const l = String(nav?.language || 'en').slice(0, 2), guess = l === 'de' ? DE : l === 'fr' ? FR : {}, seen = new Map(); let map = null;
  nav?.keyboard?.getLayoutMap?.().then(m => { map = m; onChange(); }, () => {});
  return {
    of: code => (seen.get(code) || map?.get(code) || guess[code] || US[code] || code.replace(/^(Key|Digit)/, '')).toUpperCase().slice(0, 2),
    /** A key was pressed: now its letter is known. */
    learn(ev) { const k = ev && ev.key; if (!k || k.length !== 1 || /^Digit/.test(ev.code) || seen.get(ev.code) === k) return; seen.set(ev.code, k); onChange(); },
  };
}
