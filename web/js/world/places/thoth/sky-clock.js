// THE SKY OF AN HOUR.  Pure arithmetic, no three.js and no page: where sun, moon, planets and the turning vault stand at a moment (UTC), over a place on earth.
// The formulas are the common short ones (mean elements of the planets, the larger terms of the moon's way, the slow wandering of the pole).  tests/js/sky.test.mjs holds them against hours that are
// known: full moons, eclipses, a transit, a great conjunction.  Near our centuries they are right to well under a degree; thousands of years away the sky is a likely picture, not a measurement.
const R = Math.PI / 180, mod = (a, n) => ((a % n) + n) % n, sin = d => Math.sin(d * R), cos = d => Math.cos(d * R);
/** The river's land.  Not his house: that is not asked, not kept, not sent. */
export const PLACE = { id: 'delta', lat: 30, lon: 31, title: 'The pyramids', say: 'the pyramids, 30° north, 31° east' };
/** Further up the same river: there the moon will stand wholly before the sun on 2 August 2027. */
export const UPRIVER = { id: 'luxor', lat: 25.7, lon: 32.6, title: 'Luxor', say: 'Luxor, further up the river, 25.7° north, 32.6° east' };
export const julian = ms => ms / 86400000 + 2440587.5, century = ms => (julian(ms) - 2451545) / 36525;

/** Days between the clock of the heavens and ours: the earth turns more slowly than it did.  Seconds, a rough curve (0 before its use in our century is not worth the name). */
const deltaT = T => { const u = (T * 100 + 180) / 100; return Math.abs(T) < 1.5 ? 64 + 60 * T * 0.8 : -20 + 32 * u * u; };
const TT = ms => century(ms) + deltaT(century(ms)) / 86400 / 36525;
/** How far the vault has turned over the meridian of `lon`, degrees. */
export const sidereal = (ms, lon = PLACE.lon) => { const d = julian(ms) - 2451545, T = d / 36525; return mod(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T + lon, 360); };
export const obliquity = T => 23.439291 - 0.0130042 * T - 1.64e-7 * T * T + 5.04e-7 * T * T * T;
/** Right ascension and declination of a point given by length and breadth on the way of the sun, degrees. */
export function toEquator(l, b, eps) { const x = cos(b) * cos(l), y = cos(eps) * cos(b) * sin(l) - sin(eps) * sin(b), z = sin(eps) * cos(b) * sin(l) + cos(eps) * sin(b); return { ra: mod(Math.atan2(y, x) / R, 360), dec: Math.asin(Math.max(-1, Math.min(1, z))) / R }; }

export function sun(ms) {
  const T = TT(ms), L = 280.46646 + 36000.76983 * T + 0.0003032 * T * T, M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T, e = 0.016708634 - 0.000042037 * T, C = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M), l = L + C - 0.00569;
  return { lon: mod(l, 360), lat: 0, r: 1.000001018 * (1 - e * e) / (1 + e * cos(M + C)), ...toEquator(l, 0, obliquity(T)) };
}
// the moon: length, breadth and distance from the larger terms [D, M, M', F, amount]
const ML = [[0, 0, 1, 0, 6.288774], [2, 0, -1, 0, 1.274027], [2, 0, 0, 0, 0.658314], [0, 0, 2, 0, 0.213618], [0, 1, 0, 0, -0.185116], [0, 0, 0, 2, -0.114332], [2, 0, -2, 0, 0.058793], [2, -1, -1, 0, 0.057066], [2, 0, 1, 0, 0.053322], [2, -1, 0, 0, 0.045758], [0, 1, -1, 0, -0.040923], [1, 0, 0, 0, -0.034720], [0, 1, 1, 0, -0.030383], [2, 0, 0, -2, 0.015327], [0, 0, 1, 2, -0.012528], [0, 0, 1, -2, 0.010980], [4, 0, -1, 0, 0.010675], [0, 0, 3, 0, 0.010034], [4, 0, -2, 0, 0.008548], [2, 1, -1, 0, -0.007888], [2, 1, 0, 0, -0.006766], [1, 0, -1, 0, -0.005163], [1, 1, 0, 0, 0.004987], [2, -1, 1, 0, 0.004036]];
const MB = [[0, 0, 0, 1, 5.128122], [0, 0, 1, 1, 0.280602], [0, 0, 1, -1, 0.277693], [2, 0, 0, -1, 0.173237], [2, 0, -1, 1, 0.055413], [2, 0, -1, -1, 0.046271], [2, 0, 0, 1, 0.032573], [0, 0, 2, 1, 0.017198], [2, 0, 1, -1, 0.009266], [0, 0, 2, -1, 0.008822], [2, -1, 0, -1, 0.008216], [2, 0, -2, -1, 0.004324], [2, 0, 1, 1, 0.004200]];
const MR = [[0, 0, 1, 0, -20905.355], [2, 0, -1, 0, -3699.111], [2, 0, 0, 0, -2955.968], [0, 0, 2, 0, -569.925], [2, 0, -2, 0, 246.158], [2, -1, 0, 0, -204.586], [2, 0, 1, 0, -170.733], [2, -1, -1, 0, -152.138], [0, 1, -1, 0, -129.620], [1, 0, 0, 0, 108.743], [0, 1, 1, 0, 104.755]];
export function moon(ms) {
  const T = TT(ms), Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T, D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T, M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T, Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T, F = 93.2720950 + 483202.0175233 * T - 0.0036539 * T * T, E = 1 - 0.002516 * T;
  const add = (list, f) => list.reduce((s, [d, m, p, q, a]) => s + a * (m ? (Math.abs(m) === 1 ? E : E * E) : 1) * f(d * D + m * M + p * Mp + q * F), 0), l = Lp + add(ML, sin), b = add(MB, sin), r = 385000.56 + add(MR, cos), S = sun(ms), el = Math.acos(Math.max(-1, Math.min(1, cos(b) * cos(l - S.lon)))) / R;
  return { lon: mod(l, 360), lat: b, km: r, ...toEquator(l, b, obliquity(T)), elongation: el, waxing: mod(l - S.lon, 360) < 180, lit: (1 - Math.cos(el * R)) / 2 };
}
// the planets: mean elements at J2000 and their change in a century: a, e, I, L, long. of perihelion, node
const EL = {
  Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  Venus: [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255], [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418]],
  Earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  Mars: [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  Jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  Saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
};
export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
function where(name, T) {
  const [k0, k1] = EL[name], t = Math.max(-40, Math.min(40, T)), [a, e, I, , w, O] = k0.map((v, i) => v + k1[i] * (i === 3 ? T : t)), L = k0[3] + k1[3] * T, M = mod(L - w + 180, 360) - 180; let E = M + e / R * sin(M); for (let i = 0; i < 8; i++) E += (M - (E - e / R * sin(E))) / (1 - e * cos(E));
  const x = a * (cos(E) - e), y = a * Math.sqrt(1 - e * e) * sin(E), o = w - O; return [(cos(o) * cos(O) - sin(o) * sin(O) * cos(I)) * x + (-sin(o) * cos(O) - cos(o) * sin(O) * cos(I)) * y, (cos(o) * sin(O) + sin(o) * cos(O) * cos(I)) * x + (-sin(o) * sin(O) + cos(o) * cos(O) * cos(I)) * y, sin(o) * sin(I) * x + cos(o) * sin(I) * y];
}
/** Where a planet is seen from the earth: length and breadth (of the epoch J2000, brought to the date), distance. */
export function planet(name, ms) { const T = TT(ms), e = where('Earth', T); let p = where(name, T); const d0 = Math.hypot(...p.map((v, i) => v - e[i])); p = where(name, T - d0 * 0.0057755 / 36525); const g = p.map((v, i) => v - e[i]), l = Math.atan2(g[1], g[0]) / R + 1.396971 * T + 0.0003086 * T * T, b = Math.atan2(g[2], Math.hypot(g[0], g[1])) / R; return { lon: mod(l, 360), lat: b, au: Math.hypot(...g), ...toEquator(l, b, obliquity(T)) }; }

// ---- matrices, by rows: [xx, xy, xz, yx, ...]
const mul = (A, B) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return o; };
export const vec = (ra, dec) => [cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec)], turn = (M, v) => [0, 1, 2].map(i => M[i * 3] * v[0] + M[i * 3 + 1] * v[1] + M[i * 3 + 2] * v[2]);
/** The slow wandering of the pole: from the stars' places of the year 2000 to those of the date. */
export function precession(ms) { const T = Math.max(-60, Math.min(60, century(ms))), z = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) / 3600, Z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) / 3600, h = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) / 3600; const rz = a => [cos(a), sin(a), 0, -sin(a), cos(a), 0, 0, 0, 1], ry = a => [cos(a), 0, -sin(a), 0, 1, 0, sin(a), 0, cos(a)]; return mul(rz(-Z), mul(ry(h), rz(-z))); }
/** From the equator of the date into the room: +x east, +y up, +z south. */
export function vault(ms, { lat = PLACE.lat, lon = PLACE.lon } = {}) { const s = sidereal(ms, lon), a = cos(s), b = sin(s), p = sin(lat), q = cos(lat); return [-b, a, 0, q * a, q * b, p, p * a, p * b, -q]; }
export const stars = (ms, o) => mul(vault(ms, o), precession(ms));
/** Height over the horizon and direction (0 north, 90 east) of a direction in the room, degrees. */
export const height = ([x, y, z]) => ({ alt: Math.asin(Math.max(-1, Math.min(1, y / Math.hypot(x, y, z)))) / R, az: mod(Math.atan2(x, -z) / R, 360) });
export const apart = (a, b) => { const p = vec(a.ra, a.dec), q = vec(b.ra, b.dec); return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) / R; };
export const compass = az => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(mod(az, 360) / 45) % 8];

/** '2027-08-02T10:00Z' (also with a blank, without the Z, without the hour) -> ms, or null.  Years -2999 to 5000; the year 0 is the one before the year 1. */
export function readHour(s) { const m = /^\s*(-?\d{1,4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2})(?::(\d{2}))?(?::\d{2})?)?\s*(?:Z|UTC)?\s*$/i.exec(String(s || '')); if (!m) return null; const [y, mo, d, h, mi] = [1, 2, 3, 4, 5].map(i => +(m[i] ?? (i === 4 ? 21 : 0))); if (y < -2999 || y > 5000 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null; const t = new Date(0); t.setUTCFullYear(y, mo - 1, d); t.setUTCHours(h, mi, 0, 0); return t.getUTCDate() === d ? t.getTime() : null; }
export const LIMIT = [readHour('-2999-01-01 00:00'), readHour('5000-12-31 23:00')];
/** The same as an address, and as words. */
export const writeHour = ms => { const t = new Date(ms), p = (n, k = 2) => String(Math.abs(n)).padStart(k, '0'), y = t.getUTCFullYear(); return `${y < 0 ? '-' : ''}${p(y, 4)}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}T${p(t.getUTCHours())}:${p(t.getUTCMinutes())}Z`; };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const sayHour = ms => { const t = new Date(ms), y = t.getUTCFullYear(), p = n => String(n).padStart(2, '0'); return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${y > 0 ? y : 1 - y + ' BC'}, ${p(t.getUTCHours())}:${p(t.getUTCMinutes())} UTC`; };
export const phaseSay = m => (m.lit < 0.02 ? 'new moon' : m.lit > 0.985 ? 'full moon' : m.lit < 0.47 ? (m.waxing ? 'a waxing crescent' : 'a waning crescent') : m.lit < 0.53 ? 'a half moon' : m.lit > 0.9 ? (m.waxing ? 'nearly full' : 'just past full') : m.waxing ? 'waxing, more than half' : 'waning, more than half') ;
/** The next full moon (or new moon) after a moment, to about ten minutes. */
export function nextMoon(ms, full = true) { const H = 3600000, f = t => { const e = moon(t).elongation; return full ? 180 - e : e; }; let t = ms + 6 * H, a = f(t); for (let i = 0; i < 260; i++) { const u = t + 3 * H, b = f(u); if (b > a && a < 9 && i) { let lo = t - 3 * H, hi = u; for (let k = 0; k < 24; k++) { const p = lo + (hi - lo) * 0.382, q = lo + (hi - lo) * 0.618; if (f(p) < f(q)) hi = q; else lo = p; } return Math.round((lo + hi) / 2 / 60000) * 60000; } t = u; a = b; } return null; }
/** What was recorded in the house, by the nights of the last thirty days: [{ night (0..29, 29 is today), n }] and the single things, newest first.  Pure. */
export function readNights(events, now, words = {}) { const l = (Array.isArray(events?.events) ? events.events : []).map(e => ({ at: Number(e?.timestamp) * 1000 || 0, who: String(e?.persona || ''), what: words[e?.kind] || String(e?.kind || 'something'), detail: String(e?.detail || '').slice(0, 160) })).filter(e => e.at > now - 30 * 86400000 && e.at <= now + 60000).sort((a, b) => b.at - a.at), by = new Map(); for (const e of l) { const k = 29 - Math.floor((now - e.at) / 86400000); by.set(k, (by.get(k) || 0) + 1); } return { known: !!events, list: l.slice(0, 60), nights: [...by].map(([night, n]) => ({ night, n })).sort((a, b) => a.night - b.night) }; }
