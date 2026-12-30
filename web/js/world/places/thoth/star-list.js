// THE LIST OF THE BRIGHT STARS for the Chamber of the Whole Sky.  Pure arithmetic, no three.js and no page: it reads web/assets/thoth/stars-all.bin (made by tools/bake-stars.py, which says how the
// file is built) and knows where each star stands among the others in any century.  The turning of the vault and of the pole is not here but in sky-clock.js.
// From: The Bright Star Catalogue, 5th revised edition, D. Hoffleit and W. H. Warren Jr., 1991.  9,096 stars, about all that an eye can see.
const SECOND = Math.PI / 648000;
/** The file -> { n, all, five, place, move, mag, bv, named, at(i, T) }.  `faintest`: leave out what is weaker.  Brightest first.  place: unit vectors of the year 2000; move: what a star goes on its own in a
 *  century, a straight step beside the line of sight; bv: NaN where the list knows no colour; named: for each star of stars.json its place in this list. */
export function readStars(buffer, faintest = 9) {
  const h = new DataView(buffer); if (h.getUint32(0) !== 0x53544152) throw new Error('not a list of stars');
  const [all, five, names] = [4, 8, 12].map(o => h.getUint32(o, true)); if (buffer.byteLength !== 16 + all * 10 + names * 2) throw new Error('the list of stars is cut short');
  let o = 16; const col = (T, k) => { const a = new T(buffer, o, k); o += a.byteLength; return a; }, ra = col(Uint16Array, all), dec = col(Int16Array, all), east = col(Int16Array, all), north = col(Int16Array, all), m = col(Uint8Array, all), c = col(Uint8Array, all), named = col(Uint16Array, names);
  let n = all; if (faintest === 5) n = five; else while (n && m[n - 1] / 25 - 2 > faintest) n--;
  const place = new Float32Array(n * 3), move = new Float32Array(n * 3), mag = new Float32Array(n), bv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = ra[i] / 32768 * Math.PI, d = dec[i] / 65534 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), cd = Math.cos(d), sd = Math.sin(d), e = east[i] / 10 * SECOND, u = north[i] / 10 * SECOND;
    place.set([cd * ca, cd * sa, sd], i * 3); move.set([-sa * e - sd * ca * u, ca * e - sd * sa * u, cd * u], i * 3); mag[i] = m[i] / 25 - 2; bv[i] = c[i] === 255 ? NaN : c[i] / 50 - 1;
  }
  return { n, all, five, place, move, mag, bv, named, at: (i, T = 0) => { const k = i * 3, v = [0, 1, 2].map(j => place[k + j] + move[k + j] * T), l = Math.hypot(...v); return v.map(x => x / l); } };
}
