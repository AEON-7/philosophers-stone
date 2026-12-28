// How far is every point from the edge of a drawn shape?  The picture of the letters and the picture of the coasts are both kept as such distances, so
// that an edge stays sharp from any place in the hall.  (The exact squared distance of Felzenszwalb and Huttenlocher, one row after the other.)
const INF = 1e20;
function line(f, at, step, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 0; q < n; q++) d[q] = f[at + q * step];
  for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (d[q] - d[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
  for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; const r = v[j], e = q - r; f[at + q * step] = d[r] + e * e; }
}
/** `a`: coverage 0…1, w x h.  Returns signed distances in pixels, positive inside. */
export function signedDistance(a, w, h) {
  const n = w * h, out = new Float64Array(n), inn = new Float64Array(n), m = Math.max(w, h), d = new Float64Array(m), v = new Uint16Array(m), z = new Float64Array(m + 1), r = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = a[i], e = 0.5 - c; if (c >= 1) { out[i] = 0; inn[i] = INF; } else if (c <= 0) { out[i] = INF; inn[i] = 0; } else { out[i] = e > 0 ? e * e : 0; inn[i] = e < 0 ? e * e : 0; } }
  for (const f of [out, inn]) { for (let x = 0; x < w; x++) line(f, x, w, h, d, v, z); for (let y = 0; y < h; y++) line(f, y * w, 1, w, d, v, z); }
  for (let i = 0; i < n; i++) r[i] = Math.sqrt(inn[i]) - Math.sqrt(out[i]); return r;
}
