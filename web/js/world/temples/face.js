// The face a persona has while it speaks (ui/voice/stage.js hands over a canvas): a softly lit oval at the height of a face, over the free dais.  The same rules as in sanctum.js: every material is built in its final form, only textures are swapped, so nothing is compiled in the middle of a talk.
import { THREE } from '../../core/engine.js';
const W = 0.44, H = 0.58;

/** o: { K, FX, parent, at: [x, y, z] (its middle), yaw, glow (colour) } */
export function createFace({ K, FX, parent, at, yaw, glow }) {
  let tex = null, cv = null, crop = [0.5, 0.34, 0.6], dims = '', show = 0, target = 0;
  const flat = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
  const blank = flat(1, 1, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1); }); blank.colorSpace = THREE.SRGBColorSpace;
  const mask = flat(64, 84, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 84); g.translate(32, 42); g.scale(1, 84 / 64); const r = g.createRadialGradient(0, 0, 0, 0, 0, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.8, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.fill(); });
  const grp = new THREE.Group(); grp.visible = false; grp.position.set(...at); grp.rotation.y = yaw; parent.add(grp);
  const face = new THREE.MeshBasicMaterial({ map: blank, alphaMap: mask, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false, color: 0xcfc9bd });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(W, H), face); disc.raycast = () => {}; disc.renderOrder = 13; grp.add(disc);
  const ring = new THREE.TorusGeometry(1, 0.026, 6, 72); ring.scale(W / 2 + 0.012, H / 2 + 0.012, 0.5); const rim = K.mesh(ring, 'gold', { cast: false }); rim.raycast = () => {}; grp.add(rim);
  const back = FX.glow({ color: glow, size: 1.25, intensity: 0.3 }); back.position.z = -0.06; grp.add(back);
  function fit() {
    if (!tex || !cv?.width || !cv.height) return; const d = cv.width + 'x' + cv.height; if (d === dims) return; dims = d;
    const want = H / W, [cx, cy, sd] = crop, sx = Math.min(1, sd), sy = Math.min(1, sd * cv.width / cv.height * want), cl = (v, m) => Math.max(0, Math.min(m, v));
    tex.repeat.set(sx, sy); tex.offset.set(cl(cx - sx / 2, 1 - sx), cl(1 - cy - sy / 2, 1 - sy));
  }
  function drop() { face.map = blank; tex?.dispose(); tex = null; cv = null; dims = ''; }
  return {
    set(canvas, c) {
      if (!canvas) { target = 0; return null; }
      if (canvas !== cv) { drop(); cv = canvas; tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; face.map = tex; }
      if (Array.isArray(c) && c.length === 3 && c.every(n => Number.isFinite(n) && n >= 0 && n <= 1.5)) crop = c;
      dims = ''; fit(); tex.needsUpdate = true; target = 1;
      return { refresh() { if (tex && cv === canvas) { fit(); tex.needsUpdate = true; } } };
    },
    update(dt, pulse, living = false) {
      show += ((living ? 0 : target) - show) * Math.min(1, dt * 3); if (target === 0 && show < 0.01 && cv) drop();
      const on = show > 0.01; grp.visible = on; face.opacity = Math.min(1, show * 1.05); back.material.color.copy(glow).multiplyScalar(show * (0.35 + 0.5 * pulse));
    },
    dispose() { drop(); mask.dispose(); blank.dispose(); face.dispose(); disc.geometry.dispose(); ring.dispose(); },
  };
}
