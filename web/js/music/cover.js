// THE COVER OF A GOLDEN DISC: the hall itself, square, at the moment the piece is loudest, seen by one of five cameras (which one is drawn from the piece; the one before the console only when somebody sits there), and under it the name in a band of lapis with a
// line of gold.  Drawn in his browser.
//   coverOf(stage, take, { person }) -> { canvas, blob }
const SIZE = 1024, VIEWS = [['orbit-front', 0.35], ['wide', 0.6], ['shoulder', 0.5], ['orbit-back', 0.4], ['desk', 0.8]];
const seedOf = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export async function coverOf(stage, take, { person = false, view = null } = {}) {
  const from = person ? VIEWS : VIEWS.slice(1), [cam, u] = from[(view ?? seedOf(take.id + take.title)) % from.length], pic = await stage.still(take, { cam, u, w: SIZE, h: SIZE }), c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d'); g.drawImage(pic, 0, 0, SIZE, SIZE);
  try { await Promise.all(['500 60px Cinzel', 'italic 30px "Cormorant Garamond"'].map(f => document.fonts.load(f))); } catch (e) { /* the browser's own letters then */ }
  const band = 196, y = SIZE - band, shade = g.createLinearGradient(0, y - 120, 0, y); shade.addColorStop(0, 'rgba(8,13,44,0)'); shade.addColorStop(1, 'rgba(8,13,44,.85)'); g.fillStyle = shade; g.fillRect(0, y - 120, SIZE, 120); const lapis = g.createLinearGradient(0, y, SIZE, SIZE); lapis.addColorStop(0, '#1a2c78'); lapis.addColorStop(1, '#0a1038'); g.fillStyle = lapis; g.fillRect(0, y, SIZE, band);
  const gold = g.createLinearGradient(0, 0, SIZE, SIZE); gold.addColorStop(0, '#f6dea0'); gold.addColorStop(0.5, '#c99a45'); gold.addColorStop(1, '#f0d08a'); g.strokeStyle = gold; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y); g.lineTo(SIZE, y); g.stroke(); g.lineWidth = 5; g.strokeRect(20, 20, SIZE - 40, SIZE - 40); g.lineWidth = 1.5; g.strokeRect(32, 32, SIZE - 64, SIZE - 64);
  g.textAlign = 'center'; g.fillStyle = '#f7ecd2'; let px = 62; const name = take.title || 'A take'; do { g.font = `500 ${px}px Cinzel, "Times New Roman", serif`; px -= 2; } while (g.measureText(name).width > SIZE - 150 && px > 26); g.fillText(name, SIZE / 2, y + 92, SIZE - 120);
  g.font = 'italic 33px "Cormorant Garamond", Georgia, serif'; g.fillStyle = '#d9c08a'; g.fillText([take.sounds?.[0], take.key?.name].filter(Boolean).join('  ·  '), SIZE / 2, y + 140, SIZE - 150);
  const blob = await new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('the cover could not be drawn'))), 'image/jpeg', 0.88)); return { canvas: c, blob, cam };
}
