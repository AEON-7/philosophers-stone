// Planar reflection for polished floors.  Renders the scene from a camera mirrored about the
// plane y = h into a half-float target with mipmaps; floor materials made with `mirror:true`
// sample it projectively (roughness picks the mip, the micro-normal distorts) and use it as
// their specular radiance in place of the environment, so Fresnel and roughness stay physical.
//
// The mirror pass draws its own shader variants (a half-float target without tone mapping, and only the
// `only` objects, so lights outside that list do not light the reflection). A light more or less is another shader for
// every stone, a second of the graphics driver's time for each on the first visit. `lights: 'lit'` keeps the scene's
// own lights in the pass: the reflection shows the stone as it is lit, with the shaders the room has anyway.
// `lights: 'dark'` keeps them too, but at strength 0, and the shaders are shared all the same: nearly the picture one has
// without them. Nearly, because a stone without any light can leave a sum without a value (NaN), which some graphics
// chips paint black and spread through the mipmaps; compare both pictures (court.js keeps its gold unlit on purpose).
// Left out, they are hidden, as ever. Call `mirror.warm(camera, scene)`
// once from the realm's afterPlace, while the realm is still veiled: it compiles those variants and draws the
// pass once, so the first look at the floor does not stall on a shader compile.
import { THREE } from './engine.js';

/** What every other surface that shows this picture finds while the picture itself is being drawn: the browser refuses a draw that reads what it writes. */
const nothing = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); nothing.userData.shared = true; nothing.needsUpdate = true;

export function createMirror(engine, M, { y = 0, scale = 0.5, hide = [], only = null, lights = '' } = {}) {
  const renderer = engine.renderer;
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
  const cam = new THREE.PerspectiveCamera();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
  const clip = new THREE.Vector4(), q = new THREE.Vector4();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const u = M.uniforms;
  u.uMirrorTex.value = rt.texture;
  const size = new THREE.Vector2();
  let enabled = true;

  /** Size the target and aim the mirrored camera. False when the eye is below the plane. */
  function setup(camera) {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.floor(size.x * scale)), h = Math.max(2, Math.floor(size.y * scale));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    camera.updateMatrixWorld();
    if (camera.position.y < y + 0.01) return false;
    // mirrored viewpoint (a proper camera, no reflection in its transform, so winding stays correct)
    const cp = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
    cam.position.set(cp.x, 2 * y - cp.y, cp.z);
    cam.up.set(up.x, -up.y, up.z);
    cam.lookAt(cp.x + fwd.x, 2 * y - (cp.y + fwd.y), cp.z + fwd.z);
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.near = camera.near; cam.far = camera.far;
    u.uMirrorMat.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // oblique near plane = the mirror plane (Lengyel)
    const pl = plane.clone().applyMatrix4(cam.matrixWorldInverse);
    clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const P = cam.projectionMatrix.elements;
    q.x = (Math.sign(clip.x) + P[8]) / P[0]; q.y = (Math.sign(clip.y) + P[9]) / P[5]; q.z = -1; q.w = (1 + P[10]) / P[14];
    clip.multiplyScalar(2 / clip.dot(q));
    P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    return true;
  }

  /** Run `draw` with the scene set up as the mirror pass sees it (floor hidden, only the `only` objects), into the mirror target. */
  function inPass(scene, draw) {
    // the floor itself must not be in its own reflection
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    const top = only ? scene.children.map(c => [c, c.visible]) : null;
    const dark = [];
    if (top) for (const [c] of top) {
      const own = only.includes(c); if (!own && lights === 'dark' && c.isLight && c.visible) { dark.push([c, c.intensity]); c.intensity = 0; }
      c.visible = c.visible && (own || (!!lights && !!c.isLight));
    }
    // (what a reflected object leaves out of its reflection: small parts of a living figure)
    const left = []; if (only) for (const o of only) for (const m of o.userData.mirrorHide || []) if (m.visible) { m.visible = false; left.push(m); }
    u.uMirrorOn.value = 0; const shown = u.uMirrorTex.value; u.uMirrorTex.value = nothing;
    const prevRT = renderer.getRenderTarget(), prevAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    try { renderer.setRenderTarget(rt); draw(); }
    finally {
      u.uMirrorTex.value = shown;
      renderer.setRenderTarget(prevRT);
      renderer.shadowMap.autoUpdate = prevAuto;
      if (top) for (const [c, v] of top) c.visible = v;
      hide.forEach((o, i) => { o.visible = vis[i]; });             // last: what is hidden and stands in the scene itself was noted above as hidden
      for (const m of left) m.visible = true;
      for (const [c, k] of dark) c.intensity = k;
    }
  }

  function render(camera, scene) {
    if (!enabled) { u.uMirrorOn.value = 0; return; }
    if (!setup(camera)) { u.uMirrorOn.value = 0; return; }
    inPass(scene, () => { renderer.clear(); renderer.render(scene, cam); });
    u.uMirrorOn.value = 1;
  }

  /** Compile every shader variant the mirror pass uses (whatever is in view or not) and draw it once.
   *  Call from afterPlace, before the visitor moves. Leaves the mirror off until the realm's update renders it. */
  function warm(camera, scene) {
    const on = u.uMirrorOn.value;
    if (!setup(camera)) { cam.position.set(0, y + 1.65, 0); cam.lookAt(0, y, -1); cam.updateMatrixWorld(); }
    // compile only what the pass draws (the `only` objects), lit as the pass lights it; an `only` object holding a
    // light would be counted twice by compile(object, cam, scene), so then compile the whole scene instead
    const roots = only && !only.some(o => { let l = false; o.traverse(c => { l = l || !!c.isLight; }); return l; }) ? only : [scene];
    inPass(scene, () => {
      try { for (const r of roots) renderer.compile(r, cam, scene); } catch (e) { /* drawn below: compiles what is in view */ }
      renderer.clear(); renderer.render(scene, cam);
    });
    u.uMirrorOn.value = on;
  }

  return {
    render, warm, rt,
    set enabled(v) { enabled = v; if (!v) u.uMirrorOn.value = 0; }, get enabled() { return enabled; },
    dispose() { rt.dispose(); },
  };
}
