// The panel's materials, drawn once by code (seeded, tileable, no picture files): white marble with grey and gold veins,
// and lapis lazuli with its gold.  Returns a CSS url() for a background.
import { rng } from './tables.js';
const smooth = t => t * t * (3 - 2 * t);
function field(cells, seed) {                                          // value noise that repeats after `cells`
  const r = rng(seed), g = Float32Array.from({ length: cells * cells }, r);
  return (x, y) => { x = (x % 1 + 1) % 1 * cells; y = (y % 1 + 1) % 1 * cells; const i = x | 0, j = y | 0, u = smooth(x - i), v = smooth(y - j), a = i % cells, b = (i + 1) % cells, c = (j % cells) * cells, d = ((j + 1) % cells) * cells; return (g[c + a] * (1 - u) + g[c + b] * u) * (1 - v) + (g[d + a] * (1 - u) + g[d + b] * u) * v; };
}
const cloud = (cells, n, seed) => { const f = Array.from({ length: n }, (_, k) => field(cells << k, seed + k * 101)); return (x, y) => { let s = 0, a = 0.5, t = 0; for (const g of f) { s += g(x, y) * a; t += a; a *= 0.5; } return s / t; }; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
export function stone(kind, size = 384, seed = 5) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size), d = im.data, base = cloud(3, 5, seed), warp = cloud(2, 4, seed + 7), warp2 = cloud(2, 4, seed + 31), fine = cloud(24, 3, seed + 57);
  for (let j = 0, o = 0; j < size; j++) for (let i = 0; i < size; i++, o += 4) {
    const x = i / size, y = j / size, a = base(x, y), wx = x + (warp(x, y) - 0.5) * 0.55, wy = y + (warp2(x, y) - 0.5) * 0.55, v = 1 - Math.abs(base(wx, wy) * 2 - 1), w = 1 - Math.abs(warp(wy, wx + 0.37) * 2 - 1), f = fine(x, y); let p;
    if (kind === 'lapis') {
      p = mix([15, 30, 92], [34, 66, 168], clamp((a - 0.3) * 2.1)); p = mix(p, [9, 16, 54], clamp((w - 0.93) * 9) * 0.6); p = mix(p, [92, 124, 200], clamp((fine(y, x) - 0.66) * 4) * 0.22);
      p = mix(p, [226, 184, 96], Math.max(clamp((v - 0.988) * 85) * clamp((a - 0.5) * 9) * 0.8, clamp((f - 0.76) * 14) * 0.8));
    } else {
      p = mix([232, 228, 224], [250, 248, 244], clamp((a - 0.25) * 2)); p = mix(p, [168, 172, 184], clamp((v - 0.93) * 12) * 0.42); p = mix(p, [196, 198, 206], clamp((w - 0.9) * 8) * 0.35); p = mix(p, [205, 170, 100], clamp((v - 0.988) * 90) * clamp((a - 0.5) * 7) * 0.7); p = mix(p, [238, 226, 240], clamp((f - 0.6) * 2) * 0.3);
    }
    d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); return `url(${c.toDataURL('image/jpeg', 0.9)})`;
}
