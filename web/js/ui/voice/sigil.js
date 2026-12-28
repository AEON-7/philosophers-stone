// The persona's sigil as a canvas: the same seeded drawing as the old client's avatar.js sigilCanvas (FNV hash of the
// persona id -> mulberry32), so a persona keeps its mark across both clients. White strokes; tint with the
// 'source-in' composite. Used by the face stage when a persona has neither a live feed nor a face kit.
function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed || 1; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Draw the sigil of `persona` into `g` (a 2D context) as a size x size square at the origin. */
export function drawSigil(g, persona, size = 256) {
  const r = rng(hash(String(persona || '')));
  const m = size / 2;
  g.save(); g.translate(m, m); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
  const R = m * 0.92; g.lineWidth = size / 90;
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
  g.lineWidth = size / 160; g.beginPath(); g.arc(0, 0, R * 0.8, 0, Math.PI * 2); g.stroke();
  const runes = 9 + Math.floor(r() * 8);
  for (let i = 0; i < runes; i++) {
    g.save(); g.rotate((i / runes) * Math.PI * 2); g.translate(0, -R * 0.9); const u = R * 0.05;
    g.beginPath(); const k = 2 + Math.floor(r() * 3);
    for (let j = 0; j < k; j++) { const a = Math.floor(r() * 9), b = Math.floor(r() * 9); g.moveTo(((a % 3) - 1) * u, (Math.floor(a / 3) - 1) * u); g.lineTo(((b % 3) - 1) * u, (Math.floor(b / 3) - 1) * u); }
    g.stroke(); g.restore();
  }
  const n = 3 + Math.floor(r() * 7), step = n >= 5 && r() < 0.65 ? 2 + Math.floor(r() * Math.max(1, Math.floor((n - 1) / 2) - 1)) : 1;
  const P = R * 0.74, rot = r() * Math.PI; g.lineWidth = size / 110; g.beginPath();
  for (let i = 0; i <= n; i++) { const a = rot + ((i * step) % n) / n * Math.PI * 2; const x = Math.cos(a) * P, y = Math.sin(a) * P; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.closePath(); g.stroke();
  if (r() < 0.6) { g.lineWidth = size / 200; for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * P, Math.sin(a) * P); g.stroke(); } }
  g.lineWidth = size / 140; g.beginPath(); g.arc(0, 0, R * (0.18 + r() * 0.16), 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * P, Math.sin(a) * P, size / 70, 0, Math.PI * 2); g.fill(); }
  g.restore();
}

/** A canvas with the sigil tinted in `color` (a validated #hex). */
export function sigilCanvas(persona, color = '#e7c97a', size = 256, doc = document) {
  const c = doc.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  drawSigil(g, persona, size);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, size, size); g.globalCompositeOperation = 'source-over';
  return c;
}
