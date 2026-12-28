// Face kits (v0.4.4): a persona's photo mouth-morph set (visemes, 25
// MORPH_KEYS) cross-faded on ONE canvas by the ported lipsync engine (lipsync.js). The face panel
// shows the canvas and the avatar maps a face crop of it as its portrait texture. Morphs blend only
// inside the kit's feathered mouth ellipse (kit.mouth); the rest stays the sil frame. The canvas is
// redrawn only when the (quantized) blend changes, so an idle face costs nothing.
// Data-driven: kit.json from GET /api/voice/persona/<p> (docs/DESIGN-SYSTEM.md "Face kits").
import { validKit } from './speak.js';
import { createMouth, compositePlan } from './lipsync.js';

// One image, retried: behind a sign-in proxy a burst can bounce a request (502); retry with backoff.
function loadImage(url, tries = 3) {
  return new Promise((res, rej) => {
    const go = (n) => {
      const im = new Image(); im.decoding = 'async';
      im.onload = () => res(im);
      im.onerror = () => n + 1 < tries ? setTimeout(() => go(n + 1), 350 * (n + 1)) : rej(new Error(`face frame ${url} failed`));
      im.src = n ? `${url}?r=${n}` : url;
    };
    go(0);
  });
}

export async function loadFaceKit(kit, canvas, { concurrency = 4 } = {}) {
  if (!validKit(kit)) throw new Error('invalid face kit');
  const files = [...new Set(Object.values(kit.frames))];
  const imgs = {};
  // a few at a time (gentle on the proxy and on a phone over Tailscale); sil first
  const queue = [kit.frames.sil, ...files.filter(f => f !== kit.frames.sil)];
  const worker = async () => { while (queue.length) { const f = queue.shift(); try { imgs[f] = await loadImage(`${kit.base}${f}`); } catch { /* dropped below */ } } };
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));
  if (!imgs[kit.frames.sil]) throw new Error('face kit: sil frame failed to load');
  // a morph that still failed is dropped (the engine skips missing keys); the rest of the kit works
  kit = { ...kit, frames: Object.fromEntries(Object.entries(kit.frames).filter(([, f]) => imgs[f])) };
  const sil = imgs[kit.frames.sil];
  const [W, H] = Array.isArray(kit.size) ? kit.size : [sil.naturalWidth, sil.naturalHeight];
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = !kit.pixel; try { g.imageSmoothingQuality = 'high'; } catch { /* old Safari */ }
  // feathered mouth ellipse, rendered once into a mask the size of its bounding box
  const [mx, my, rx, ry] = kit.mouth || [0.5, 0.45, 0.15, 0.09];
  const RX = rx * W, RY = ry * W, feather = 1.35;
  const bx = Math.max(0, Math.floor(mx * W - RX * feather)), by = Math.max(0, Math.floor(my * H - RY * feather));
  const bw = Math.min(W - bx, Math.ceil(RX * feather * 2)), bh = Math.min(H - by, Math.ceil(RY * feather * 2));
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mask = mk(bw, bh), mg = mask.getContext('2d');
  mg.translate(mx * W - bx, my * H - by); mg.scale(1, RY / RX);
  const grad = mg.createRadialGradient(0, 0, 0, 0, 0, RX * feather);
  grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(0.62, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  mg.fillStyle = grad; mg.fillRect(-RX * feather, -RX * feather, RX * feather * 2, RX * feather * 2);
  const work = mk(bw, bh), wg = work.getContext('2d');
  const mouth = createMouth();
  const has = (k) => !!kit.frames[k] && kit.frames[k] !== kit.frames.sil;
  let sig = null, base = 'sil';
  function draw(plan, baseKey) {
    const s = baseKey + '|' + plan.map(l => `${l.key}:${Math.round(l.alpha * 50)}`).join(',');
    if (s === sig) return false;
    sig = s;
    g.globalAlpha = 1; g.drawImage(imgs[kit.frames[baseKey]] || sil, 0, 0, W, H);
    for (const l of plan) {
      wg.globalCompositeOperation = 'copy'; wg.drawImage(imgs[kit.frames[l.key]], bx, by, bw, bh, 0, 0, bw, bh);
      wg.globalCompositeOperation = 'destination-in'; wg.drawImage(mask, 0, 0);
      g.globalAlpha = Math.round(l.alpha * 50) / 50; g.drawImage(work, bx, by);
    }
    g.globalAlpha = 1;
    return true;
  }
  draw([], base);
  return {
    kit, canvas, mouth,
    get signature() { return sig; },
    // one face-tick from the live analyser sample; true when the canvas changed (refresh textures then)
    tick(dt, L) { mouth.update(dt, L.rms || 0, L); return draw(compositePlan(mouth.weights, has), base); },
    rest() { mouth.reset(); base = kit.after && kit.frames[kit.after] ? kit.after : 'sil'; return draw([], base); },
    idle() { mouth.reset(); base = 'sil'; return draw([], base); },
  };
}
