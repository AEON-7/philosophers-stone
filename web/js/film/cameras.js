// THE CAMERAS OF THE MUSIC HALL: where each one goes, in metres of the hall.  Eased at both ends; looked at along the whole way against walls, columns, seats, the console and the strings
// (tests/js/film.test.mjs walks them).  `head` and `hands` are asked of whoever plays; when nobody does, they are the place where the keys sound.
//   place(name, u, who) -> { pos, look, fov, up }    u: 0..1 of the way      who: { head, handL, handR, hands, both, key }   both: halfway between the head and the hands   alone: nobody sits there (a camera may then go nearer over the keys)   key: angle of the sounding key of the great ring
const orbit = (a, b, r, y) => { const p = Math.atan2(a[1], a[0]); let q = Math.atan2(b[1], b[0]); if (q - p > Math.PI) q -= 2 * Math.PI; if (p - q > Math.PI) q += 2 * Math.PI; return u => { const t = p + (q - p) * u; return [Math.cos(t) * r, y, Math.sin(t) * r]; }; };
const line = (a, b) => u => a.map((v, i) => v + (b[i] - v) * u);
const C = (kind, path, look, fov, more = {}) => ({ kind, path, look, fov, ...more });
export const CAMERAS = {
  'wide': C('far', line([1.00, 4.72, 13.90], [0.40, 4.75, 12.90]), [-0.25, 5.4, 0], 70),
  'shoulder': C('player', line([0.34, 2.45, 0.93], [0.33, 2.25, 0.68]), [0.52, 1.27, -0.76], 46),
  'hands-l': C('hands', line([-0.84, 1.85, -0.63], [-0.67, 1.70, -0.79]), 'handL', 40),
  'hands-r': C('hands', line([0.90, 1.85, 0.54], [0.99, 1.70, 0.33]), 'handR', 40),
  'desk': C('hands', line([1.42, 2.54, -1.50], [0.72, 2.48, -1.79]), 'both', 42, { alone: line([1.27, 2.80, -1.26], [0.60, 2.70, -1.52]) }),
  'face': C('player', line([0.90, 1.95, -2.23], [1.01, 1.95, -1.85]), 'head', 28, { person: true }),
  'low': C('middle', line([0.79, 1.78, -2.78], [1.95, 1.84, -2.00]), 'head', 36, { person: true }),
  'orbit-back': C('middle', orbit([-0.60, 6.57], [-4.70, 4.64], 6.6, 1.75), [0.33, 1.40, -0.50], 44),
  'orbit-front': C('middle', orbit([-0.06, -6.60], [5.14, -4.15], 6.6, 2.90), 'head', 40),
  'crane': C('far', line([-2.52, 1.80, 6.32], [-1.55, 8.60, 10.28]), [0, 1.6, 0], 54, { loud: true }),
  'up': C('strings', line([1.50, 1.00, 2.20], [1.30, 1.00, 2.35]), [-0.10, 14, -0.40], 80),
  'ring': C('strings', null, null, 50, { ring: true }),
  'listeners': C('far', line([-10.06, 3.05, 5.78], [-9.29, 3.05, 6.94]), [0.33, 1.40, -0.50], 40),
  'window': C('far', line([-20.75, 4.90, -6.01], [-19.61, 4.80, -5.25]), [0, 1.6, 0], 34),
};
export const NAMES = Object.keys(CAMERAS);
/** Where the hands and the head would be, when nobody sits there. */
export const NOBODY = { head: [0.40, 1.42, -0.60], handL: [0.24, 1.27, -0.83], handR: [0.66, 1.27, -0.60], hands: [0.48, 1.27, -0.71], both: [0.48, 1.27, -0.71], key: 0, alone: true };
export const ease = u => u * u * (3 - 2 * u);
/** How long the way of a camera is, in metres, and the fastest it may go: slow beside the player, quicker farther off. */
export function wayOf(name) { const c = CAMERAS[name]; if (!c.path) return 0; let s = 0, a = c.path(0); for (let i = 1; i <= 24; i++) { const b = c.path(i / 24); s += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); a = b; } return s; }
export const speedOf = name => (['player', 'hands'].includes(CAMERAS[name].kind) ? 0.6 : 1.4);
/** The share of its way a camera covers in so many seconds, so that it never goes faster than it may (with the ease its fastest is 1.5 times its mean). */
export const share = (name, secs) => { const w = wayOf(name); return w ? Math.min(1, speedOf(name) * secs / 1.5 / w) : 1; };
export function place(name, u, who = NOBODY, out = {}) {
  const c = CAMERAS[name]; out.fov = c.fov; out.up = c.up ? c.up(u) : null;
  if (c.ring) { const a = who.key || 0; out.pos = [Math.cos(a - 0.34) * 2.72, 0.98, Math.sin(a - 0.34) * 2.72]; out.look = [Math.cos(a) * 4.4, 0.55, Math.sin(a) * 4.4]; return out; }
  out.pos = (who.alone && c.alone || c.path)(u); out.look = typeof c.look === 'string' ? who[c.look] || NOBODY[c.look] : c.look; return out;
}
