// Preparing a living figure out of sight, so that no frame of the visitor's waits for her (docs/FIGURE.md, "The swap").
// host.js runs these in order; each is paced by frames (`step`) and keeps to a small share of each frame.
//
//   drawnMeshes(fig)                  the meshes she is drawn with at this tier (a sheet's skinned original only at "still")
//   passesOf(h)                       the passes that draw her: the world (the post chain's buffer), the AO normals, the mirror
//   primeGltf(R, root)                under the veil, as soon as her file is parsed: every mesh drawn once with a tiny
//                                     program into an 8x8 target (her vertex buffers)
//   primeBuffers(ctx)                 once open: the same for each drawn mesh (the sheets' copies; face-shape and bone textures)
//   compilePrograms(ctx)              her programs, for each pass, one or two a frame (one after a long frame)
//   createUploader(ctx)               her pictures in strips of rows: first() the half-size level (she can be drawn),
//                                     rest() the full size once she is in
//   firstDraws(ctx)                   each mesh drawn once in each pass, into a tiny target of the same kind as the real one
//
// What a long frame was, found on this machine (Intel graphics, ANGLE on GL; work/figure2/loading/NOTES.md):
// - a program's link runs on the GPU process's main thread and holds that frame: 60-400 ms each on a first visit
//   (nothing in the page can make it shorter; fewer programs and one a frame is what helps), a few ms once cached;
// - a 2048 picture uploaded whole: 60-150 ms in one frame; in strips of rows from an ImageBitmap one strip a picture
//   still took 35-40 ms (the bitmap read back on the page's thread): opaque pictures are decoded to bytes in workers
//   (figure.js, decode.worker.js) and go up at the copy's own cost (0.1-5 ms a strip);
// - the first draw of a mesh with 58 face shapes: three builds its face-shape texture on the page's thread (30-70 ms
//   for her skin), and uploads it at the first draw with her real program (about 40 ms);
// - her object in the scene under the veil: the temple's warm-up compiled her programs too (2-3 s more veil on a first
//   visit): she goes into the scene only once the realm is open;
// - a program first drawn into a target of another kind (her warm-up drew into a plain 8x8 target, the world is drawn
//   into a multisampled one): the driver compiled again at her first real frame (1.6-3.1 s on a first visit).
import * as THREE from '../../vendor/three/three.module.js';
import { textureReady, pictureDone, texturesOf } from './figure.js';

export const measure = (name, start) => { try { performance.measure('fig:' + name, { start }); } catch (e) { /* no user timing */ } };
export const nextFrame = () => new Promise(r => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));
export const nextTask = () => new Promise(r => setTimeout(r, 0));

/** Wait, frame by frame, until the graphics process has really done what it was given (a fence): a heavy program is finished there at its
 *  link or first draw, long after the call came back, and several left waiting would be one long stop. -> false: no longer wanted */
export async function drained(R, step, most = 400) {
  const gl = R.getContext(); if (!gl.fenceSync) return true;
  const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  try { for (let i = 0; i < most && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED; i++) if (!(await step())) return false; } finally { gl.deleteSync(f); }
  return true;
}
/** Is o drawn when `top` is: o and every parent below top visible. */
function shown(o, top) { for (let p = o; p && p !== top; p = p.parent) if (!p.visible) return false; return true; }
export function drawnMeshes(fig) { const out = []; fig.object.traverse(o => { if (o.isMesh && shown(o, fig.object)) out.push(o); }); return out; }
const matsOf = (m) => (Array.isArray(m.material) ? m.material : [m.material]);

/** The passes that draw her, each with the target it draws into. `mirror`: false leaves the floor's reflection out, true is it alone. */
export function passesOf(h, mirror) {
  const comp = h.engine.composer;
  const ao = comp ? comp.passes.find(p => p && p.enabled !== false && p.normalMaterial && p.normalRenderTarget) : null;
  const out = [{ name: 'world', target: comp ? comp.readBuffer : null }];
  if (ao) out.push({ name: 'ao', target: ao.normalRenderTarget, ao });
  if (h.mirror && h.mirrorFigure && h.mirror.rt) out.push({ name: 'mirror', target: h.mirror.rt });
  return mirror === undefined ? out : out.filter(p => (p.name === 'mirror') === mirror);
}

// Draw one mesh (or all of hers) in a pass, alone, into `rt`: a camera layer of its own picks the mesh and the room's
// lights (the lights must be the same as in the real pass, or the program would differ); for the mirror the scene's top
// level shows only what the mirror shows. three's questions to the driver about each program's logs are left out
// (on this driver each waits 25-100 ms for the compile); link status is asked once, after (linkCheck).
const LAYER = 31;
function drawAlone({ R, scene, fig, h, cam, mesh, pass, rt, override = null }) {
  const lights = []; scene.traverse(o => { if (o.isLight && !o.layers.isEnabled(LAYER)) lights.push(o); });
  const had = mesh.layers.mask, cull = mesh.frustumCulled, autoU = R.shadowMap.autoUpdate, needs = R.shadowMap.needsUpdate, checks = R.debug.checkShaderErrors;
  const top = pass === 'mirror' ? scene.children.map(c => [c, c.visible]) : null;
  const ov = scene.overrideMaterial, prev = R.getRenderTarget(), objV = fig.object.visible, shV = fig.shadow.visible;
  try {
    for (const l of lights) l.layers.enable(LAYER);
    mesh.layers.enable(LAYER); mesh.frustumCulled = false;
    fig.object.visible = true; fig.shadow.visible = true;
    if (top) for (const [c] of top) c.visible = c.visible && (c === fig.object || h.mirrorOnly.includes(c));
    R.shadowMap.autoUpdate = false; R.debug.checkShaderErrors = false;
    if (override) scene.overrideMaterial = override;
    R.setRenderTarget(rt);
    R.render(scene, cam);
  } finally {
    scene.overrideMaterial = ov; R.setRenderTarget(prev);
    R.shadowMap.autoUpdate = autoU; R.shadowMap.needsUpdate = needs; R.debug.checkShaderErrors = checks;
    if (top) for (const [c, v] of top) c.visible = v;
    mesh.layers.mask = had; mesh.frustumCulled = cull;
    for (const l of lights) l.layers.disable(LAYER);
    fig.object.visible = objV; fig.shadow.visible = shV;
  }
}
function warmCamera(cam, fig) {
  const c = cam.clone(); c.layers.set(LAYER);
  const head = fig.head(new THREE.Vector3()), s = fig.state;
  c.position.set(s.x + Math.sin(s.yaw) * 3, head.y, s.z + Math.cos(s.yaw) * 3); c.lookAt(s.x, head.y - 0.6, s.z);
  c.updateMatrixWorld(true);
  return c;
}
// one tiny material from the parse to the end of primeBuffers (a disposed material frees its programs: made again
// after the lift they cost a frame); releaseTiny() frees it (host.js, when she is primed or never taken)
let tiny = null;
const tinyMaterial = () => tiny || (tiny = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); discard; }' }));
export function releaseTiny() { if (tiny) { tiny.dispose(); tiny = null; } }
const primed = new WeakSet();          // geometries drawn once with the tiny program (their buffers are made)
/** three makes one texture of a mesh's face shapes at its first draw, sends it to the chip, and keeps the page's copy for ever (for one face of 58 shapes 31 MB).  Nothing reads the copy again: what the shapes are
 *  stays in the geometry, and from there three makes a new texture whenever it needs one (another number of shapes, a chip that was lost and came back).  draw(): the first draw.  Every texture of layers that is used in it
 *  and has gone up is let go of its copy; one that has not gone up keeps it. */
function shapesUp(R, draw) {
  const P = R.properties, get = P.get, seen = new Set();
  P.get = function (o) { if (o && o.isDataArrayTexture) seen.add(o); return get.call(P, o); };
  try { draw(); } finally { P.get = get; }
  for (const t of seen) { const up = get.call(P, t); if (up.__webglTexture && up.__version === t.version && t.image.data) { t.image.data = null; t.source.dataReady = false; } }
}
const tinyTarget = (like) => new THREE.WebGLRenderTarget(8, 8, { type: like ? like.texture.type : THREE.HalfFloatType, samples: like ? like.samples || 0 : 0 });

/**
 * Once open: one draw of each of her meshes whose geometry primeGltf did not see (the sheets' drawn copies, the contact
 * shadow) with the tiny program that draws nothing (it puts every vertex outside the view), so three makes now what it
 * would otherwise make at her first real draw, on the page's thread: vertex buffers, bone and face-shape textures.
 * Each mesh is drawn alone (rendered as its own root: no walk of the temple's scene, no lights).
 */
export async function primeBuffers({ R, scene, fig, h, cam, step, meshes = null }) {
  const t0 = performance.now();
  const mat = tinyMaterial(), todo = (meshes || [...drawnMeshes(fig), fig.shadow]).filter(m => !primed.has(m.geometry));
  // (the tiny program is asked for first and used when it is there: the first use of one still being linked holds the page)
  if (R.compileAsync && todo.length) {
    const like = tinyTarget(null), at = R.getRenderTarget();
    try { R.setRenderTarget(like); for (const m of todo) { const own = m.material; m.material = mat; try { R.compileAsync(m, cam).catch(() => {}); } finally { m.material = own; } } } finally { R.setRenderTarget(at); like.dispose(); }
    for (let k = 0; k < 600 && [...((R.properties.get(mat) || {}).programs || new Map()).values()].some(p => p.isReady && !p.isReady()); k++) if (!(await step(0))) return null;
  }
  const rt = tinyTarget(null), wc = warmCamera(cam, fig), prev = R.getRenderTarget(), checks = R.debug.checkShaderErrors, autoU = R.shadowMap.autoUpdate, needs = R.shadowMap.needsUpdate;
  let n = 0, tb = performance.now();
  try {
    for (const m of todo) {
      if (primed.has(m.geometry)) continue;
      const tm = performance.now(), own = m.material, cull = m.frustumCulled, vis = m.visible, had = m.layers.mask, before = m.onBeforeRender;
      try {
        m.layers.enable(LAYER);           // (the camera sees this layer alone: without it nothing was drawn here, and nothing made)
        m.onBeforeRender = () => {};      // (a part's own step before it is drawn asks for its own material)
        m.material = mat; m.frustumCulled = false; m.visible = true;
        R.debug.checkShaderErrors = false; R.shadowMap.autoUpdate = false;
        R.setRenderTarget(rt);
        shapesUp(R, () => R.render(m, wc));
      } finally { m.material = own; m.frustumCulled = cull; m.visible = vis; m.layers.mask = had; m.onBeforeRender = before; R.setRenderTarget(prev); R.debug.checkShaderErrors = checks; R.shadowMap.autoUpdate = autoU; R.shadowMap.needsUpdate = needs; }
      primed.add(m.geometry);
      measure('prime ' + m.name, tm); n++;
      if (performance.now() - tb > 6) { if (!(await step(performance.now() - tb))) return null; tb = performance.now(); }
    }
  } finally { rt.dispose(); releaseTiny(); }
  measure('prime', t0);
  return { meshes: n, ms: performance.now() - t0 };
}

/**
 * The same for a parsed figure before she is made (prefetch, while the temple is being built and the page's thread
 * mostly waits): every mesh of the file drawn once with the tiny program, a mesh at a time. `breathe` is awaited when
 * more than 8 ms are spent (a task under the veil, a frame once the realm is open): drawn in one go after the opening it
 * was one frame of up to 3 s on a busy machine. The first draw waits for the graphics process to have linked the tiny
 * program, and that has the temple's own first frames before it: so it is asked for first, and waited for a breath at a time.
 */
export async function primeGltf(R, root, breathe = null, over = () => false) {
  const t0 = performance.now(), mat = tinyMaterial(), rt = tinyTarget(null), cam = new THREE.PerspectiveCamera(), tmp = new THREE.Scene(), list = []; let spent = 0;
  cam.layers.set(LAYER); tmp.overrideMaterial = mat;           // (as the scene's own, never in the mesh's place: an eye's own step before it is drawn asks its own material)
  root.traverse(o => { if (o.isMesh && o.visible) list.push(o); });
  const quiet = (fn) => { const prev = R.getRenderTarget(), checks = R.debug.checkShaderErrors, autoU = R.shadowMap.autoUpdate, needs = R.shadowMap.needsUpdate; try { R.debug.checkShaderErrors = false; R.shadowMap.autoUpdate = false; R.setRenderTarget(rt); fn(); } finally { R.setRenderTarget(prev); R.debug.checkShaderErrors = checks; R.shadowMap.autoUpdate = autoU; R.shadowMap.needsUpdate = needs; } };
  const parent = root.parent; let tb = performance.now();
  const rest = async () => { spent += performance.now() - tb; await breathe(); tb = performance.now(); };
  try {
    if (breathe && R.compileAsync) {
      quiet(() => { for (const m of list) { const own = m.material; m.material = mat; try { R.compileAsync(m, cam).catch(() => {}); } finally { m.material = own; } } });
      const mine = () => { const pr = R.properties.get(mat); return pr && pr.programs ? [...pr.programs.values()] : []; };
      for (let k = 0; k < 400 && !over() && (k === 0 || mine().some(p => p.isReady && !p.isReady())); k++) await rest();
      // (linked is not yet used: the first use asks the driver, and that waits for all the temple has put into its line meanwhile. It held the page for up to 3 s; so the line is waited for first, a breath at a time)
      if (!over()) await drained(R, async () => { await rest(); return !over(); }, 4000);
    }
    tmp.add(root);
    for (const m of list) {
      if (over()) break;
      const tm = performance.now(), had = m.layers.mask, cull = m.frustumCulled;
      try { m.layers.set(LAYER); m.frustumCulled = false; quiet(() => shapesUp(R, () => R.render(tmp, cam))); } finally { m.layers.mask = had; m.frustumCulled = cull; }
      primed.add(m.geometry); measure('prime file ' + m.name, tm);
      if (breathe && performance.now() - tb > 8) await rest();
    }
    spent += performance.now() - tb;
  } finally { tmp.remove(root); if (parent) parent.add(root); rt.dispose(); }
  measure('prime file', t0);
  return spent;
}

/**
 * Her programs for every pass that draws her. Paced: `perFrame` calls a frame, starting at one; while the frames after
 * them stay short (the programs came from the cache) two; after a longer one (a link on a first visit) one again.
 * Then waits until every program says it is ready.
 * `draw` (heavy programs, her pictures already there): each mesh is also drawn for the first time as soon as its program
 * is ready, and the next program is asked for at once: when that one is ready, the line has passed the draw before it too.
 * So the graphics process never stands idle, and never is there more than one of each in its line. (Two at a time were no
 * quicker on a first visit, and held single frames 1.5 to 1.9 s instead of 1. A first draw is dear as well: the driver
 * finishes the program then.) Only while the last two came within two of the page's own frames (from the cache, where each
 * costs no more than the temple's picture before it in the line) two are asked for, then four. `wanted()`: is she still?
 */
export async function compilePrograms({ R, scene, fig, h, cam, step, frameMs = () => 50, mirror, meshes: only = null, draw = false, wanted = () => true }) {
  const t0 = performance.now(), passes = passesOf(h, mirror), meshes = only || drawnMeshes(fig), left = new Set(fig.object.userData.mirrorHide || []);
  const jobs = [], prev = R.getRenderTarget();
  const list = [];
  for (const p of passes) {
    if (p.name === 'world') { for (const m of meshes) list.push([m, p]); if (!only) list.push([fig.shadow, p]); }
    else if (p.name === 'ao') { for (const m of meshes) if (!transparentish(m) && !m.userData.noAO) list.push([m, p]); }
    else for (const m of meshes) if (!left.has(m)) list.push([m, p]);
  }
  const compileOne = (m, p) => {
    const top = p.name === 'mirror' ? scene.children.map(c => [c, c.visible]) : null, own = m.material, objV = fig.object.visible, shV = fig.shadow.visible;
    fig.object.visible = true; fig.shadow.visible = true;
    try {
      if (p.name === 'ao') m.material = p.ao.normalMaterial;
      if (top) for (const [c] of top) c.visible = c.visible && (c === fig.object || h.mirrorOnly.includes(c));
      R.setRenderTarget(p.target || null);
      jobs.push(R.compileAsync(m, cam, scene).catch(() => {}));
    } finally {
      m.material = own; if (top) for (const [c, v] of top) c.visible = v;
      R.setRenderTarget(prev); fig.object.visible = objV; fig.shadow.visible = shV;
    }
  };
  let perFrame = 1, i = 0, frames = 0, longest = 0, draws = 0;
  const wc = draw ? warmCamera(cam, fig) : null, targets = new Map(draw ? passes.map(p => [p, tinyTarget(p.target)]) : []);
  try {
  const before = R.info.programs ? R.info.programs.length : 0;
  const quick = 2 * frameMs();         // (read once, before hers: a running median, and her own slow frames would raise it)
  for (let n = 1, was = 0; draw && i < list.length;) {
    const some = list.slice(i, i + n), t = performance.now(); let tm = t; i += some.length;
    for (const [m, p] of some) { compileOne(m, p); measure('compile ' + p.name + ' ' + m.name, tm); tm = performance.now(); }
    await Promise.all(jobs);           // (asked every 10 ms, not every frame: on a busy machine the frames between two programs were as long as the programs)
    if (!wanted()) return null;
    const took = performance.now() - t; frames++; longest = Math.max(longest, took);
    for (const [m, p] of some) {
      tm = performance.now();
      drawAlone({ R, scene, fig, h, cam: wc, mesh: m, pass: p.name, rt: targets.get(p), override: p.name === 'ao' ? p.ao.normalMaterial : null });
      measure('draw ' + p.name + ' ' + m.name, tm); draws++;
    }
    n = Math.max(took, was) < quick ? Math.min(4, n * 2) : 1; was = took;
  }
  while (i < list.length) {
    const tb = performance.now();
    for (let k = 0; k < perFrame && i < list.length; k++, i++) {
      const [m, p] = list[i], tm = performance.now();
      compileOne(m, p);
      measure('compile ' + p.name + ' ' + m.name, tm);
      if (performance.now() - tb > 6) { i++; break; }
    }
    const f0 = performance.now();
    if (!(await step(performance.now() - tb))) return null;
    // the frame that carried them: as long as the page's own (the cache had them) -> more next time
    const took = performance.now() - f0; frames++; longest = Math.max(longest, took);
    // (two while the frames stay near the page's own, else one: 4 to 8 programs from the cache in one frame held it
    // 67-133 ms on this machine)
    perFrame = took < frameMs() + 8 ? 2 : 1;
  }
  await Promise.all(jobs);
  // (compileAsync follows one program a material; hers have a few: wait for every one, or the first use of a program
  // still compiling makes that frame wait for the driver)
  for (let k = 0; k < 600 && R.info.programs && R.info.programs.some(p => p.isReady && !p.isReady()); k++) if (!(await step(0))) return null;
  if (draw && !(await drained(R, step))) return null;
  measure('compile', t0);
  return { draws, calls: list.length, frames, longestFrame: Math.round(longest), programs: (R.info.programs ? R.info.programs.length : 0) - before, ms: performance.now() - t0 };
  } finally { for (const t of targets.values()) t.dispose(); }
}
const transparentish = (m) => matsOf(m).some(x => x.transparent || x.depthWrite === false);

/**
 * Her pictures, in strips of rows (copyTextureToTexture from the decoded picture, which three has never uploaded: it
 * reads it with texSubImage2D and the unpack skip rows), into a texture made with its whole mip chain and no data. The
 * strips are sized so that each frame spends about `mainMs` of the page's thread on them (a whole 2048 picture held a
 * frame 50-150 ms: the page's thread copies it to the graphics process at 3-7 ms a megabyte here).
 * Two stages. `first()`: the next level down (a picture decoded at half size, `image.ctHalf`) into mip level 1, the
 * texture's base level set to 1 and the levels under it made from it: she can be drawn (about a quarter of the bytes).
 * `rest()`: the full picture into level 0, then the base level back to 0 (a sharper picture close up; the materials
 * already hold the texture, nothing else changes). Pictures without a half (small ones, a stand-in's) go whole in first().
 */
export function createUploader({ R, fig, step, frameMs = () => 50, mainMs = 6, roots = null }) {
  const gl = R.getContext();
  const uses = new Map();          // source texture -> [[material (or a uniform of it), key]]
  for (const top of roots || [fig.object]) top.traverse(o => { if (o.isMesh) for (const mat of matsOf(o)) for (const [at, k] of texturesOf(mat)) { const v = at[k]; if (!v.isRenderTargetTexture && v.image && v.image.width && !v.isDataTexture) { if (!uses.has(v)) uses.set(v, []); uses.get(v).push([at, k]); } } });
  const jobs = [];                 // { src, dst, full, half }
  const stats = { textures: uses.size, strips: 0, bytes: 0, firstMs: 0, restMs: 0, msPerMB: 0 };
  let bytesPerMs = 150e3, frameBytes = 0, frameMain = 0, closed = false;
  // three asks the driver for the unpack state the first time (a wait for the graphics process): tell it first
  for (const p of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES]) R.state.pixelStorei(p, 0);
  const paced = async () => {
    const f0 = performance.now();
    if (!(await step(frameMain))) return false;
    const took = performance.now() - f0;
    if (took > frameMs() + 25) bytesPerMs *= 0.6;          // a long frame: the graphics process is behind, smaller strips
    frameBytes = 0; frameMain = 0;
    return true;
  };
  const baseLevel = (dst, level) => { const tp = R.properties.get(dst); R.state.bindTexture(gl.TEXTURE_2D, tp.__webglTexture); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, level); return tp; };
  async function strips(srcTex, dst, level, w, hgt) {
    const rowBytes = w * 4, box = new THREE.Box2(), at = new THREE.Vector2();
    for (let y = 0, h1 = 0; y < hgt; y += h1) {
      if (closed) return false;
      const want = Math.max(8 * rowBytes, bytesPerMs * mainMs - frameBytes);
      h1 = Math.min(hgt - y, Math.max(8, Math.floor(want / rowBytes)));
      const ts = performance.now();
      box.min.set(0, y); box.max.set(w, y + h1); at.set(0, y);
      R.copyTextureToTexture(srcTex, dst, box, at, 0, level);
      const ms = performance.now() - ts, b = h1 * rowBytes;
      // (a strip that waited on the graphics process, whose transfer memory was still full: smaller ones after it)
      if (ms > 0.3) bytesPerMs = ms > mainMs * 3 ? bytesPerMs * 0.5 : bytesPerMs * 0.7 + (b / ms) * 0.3;
      stats.strips++; stats.bytes += b; frameBytes += b; frameMain += ms;
      measure('strip ' + level + ' ' + w + ' ' + srcTex.name + ' ' + y, ts);
      if (frameMain >= mainMs * 0.8 || ms > mainMs * 3) { if (!(await paced())) return false; }
    }
    return true;
  }
  return {
    stats,
    async first() {
      const t0 = performance.now();
      for (const [src, where] of uses) {
        const tm = performance.now();
        await textureReady(src);                       // (decoded long since, as a rule: they began with the fetch)
        if (closed) return null;
        const im = src.image;
        const raw = !!(im && im.ctRaw), bitmap = typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap;
        if (!raw && !bitmap) {        // (a stand-in's picture: as it is)
          R.initTexture(src); frameMain += performance.now() - tm;
          if (frameMain >= mainMs * 0.8 && !(await paced())) return null;
          continue;
        }
        const w = im.width, hgt = im.height, half = im.ctHalf && im.ctHalf.width === w >> 1 ? im.ctHalf : null;
        const dst = new THREE.DataTexture(null, w, hgt, THREE.RGBAFormat, THREE.UnsignedByteType);
        for (const k of ['name', 'mapping', 'channel', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'colorSpace', 'generateMipmaps', 'premultiplyAlpha', 'flipY', 'matrixAutoUpdate']) dst[k] = src[k];
        dst.unpackAlignment = 4; dst.offset.copy(src.offset); dst.repeat.copy(src.repeat); dst.center.copy(src.center); dst.rotation = src.rotation; dst.matrix.copy(src.matrix);
        dst.userData = { ...src.userData };
        dst.source.dataReady = false; dst.needsUpdate = true;
        dst.mipmapsAutoUpdate = false;                  // (the storage, the whole chain, no data and no mipmaps made yet)
        R.initTexture(dst);
        // the picture to copy from: the bitmap as it is, or its bytes (decoded in a worker) as a data texture
        const from = (p) => { if (!p.ctRaw) { const x = new THREE.Texture(p); x.flipY = false; x.name = src.name; return x; }
          const x = new THREE.DataTexture(p.data, p.width, p.height, THREE.RGBAFormat, THREE.UnsignedByteType); x.flipY = false; x.unpackAlignment = 4; x.name = src.name; return x; };
        const job = { src, dst, full: im, fullTex: raw ? from(im) : src, half, where, done: false };
        jobs.push(job);
        if (half) {
          const hs = from(half);
          if (!(await strips(hs, dst, 1, half.width, half.height))) return null;
          baseLevel(dst, 1); gl.generateMipmap(gl.TEXTURE_2D); R.state.unbindTexture();
          try { if (half.close) half.close(); } catch (e) { /* closed */ }
          im.ctHalf = null; job.half = null;
        } else {
          if (!(await strips(job.fullTex, dst, 0, w, hgt))) return null;
          const tp = R.properties.get(dst); R.state.bindTexture(gl.TEXTURE_2D, tp.__webglTexture);
          if (dst.generateMipmaps) gl.generateMipmap(gl.TEXTURE_2D);
          R.state.unbindTexture();
          job.done = true;
        }
        for (const [mat, k] of where) mat[k] = dst;
        measure('texture first ' + w + ' ' + src.name, tm);
      }
      stats.firstMs = performance.now() - t0;
      stats.msPerMB = +(1e3 / bytesPerMs).toFixed(2);
      measure('textures first', t0);
      return stats;
    },
    async rest() {
      const t0 = performance.now();
      for (const job of jobs) {
        if (closed) return null;
        if (!job.done) {
          const tm = performance.now();
          if (!(await strips(job.fullTex, job.dst, 0, job.full.width, job.full.height))) return null;
          baseLevel(job.dst, 0); R.state.unbindTexture();
          job.done = true;
          measure('texture rest ' + job.full.width + ' ' + job.src.name, tm);
        }
        job.freed = true;
        try { if (job.full.close) job.full.close(); } catch (e) { /* closed */ }
        pictureDone(job.src); job.src.dispose(); job.src.image = null; job.full = null; job.fullTex = null;
      }
      stats.restMs = performance.now() - t0;
      measure('textures rest', t0);
      return stats;
    },
    /** Stop; the textures made so far are the materials' (freed with them), or freed here if never handed over. */
    close() {
      closed = true;
      for (const job of jobs) {
        if (!job.where.some(([mat, k]) => mat[k] === job.dst)) job.dst.dispose();
        if (!job.freed) { job.freed = true; try { if (job.half && job.half.close) job.half.close(); if (job.full.close) job.full.close(); } catch (e) { /* closed */ } job.src.dispose(); job.full = job.fullTex = job.half = null; }
      }
    },
  };
}

/**
 * Each of her meshes drawn once in each pass into a tiny target of the same kind as the pass's own (its sample count
 * and type: a program first drawn into a target of another kind was compiled again by the driver at her first real
 * frame), a few a frame while they are quick. Her dissolve at 0 discards every pixel. Then her programs' link status.
 */
export async function firstDraws({ R, scene, fig, h, cam, step, mirror, meshes: only = null }) {
  const t0 = performance.now(), passes = passesOf(h, mirror), meshes = only || drawnMeshes(fig), left = new Set(fig.object.userData.mirrorHide || []), wc = warmCamera(cam, fig);
  const targets = passes.map(p => tinyTarget(p.target));
  let n = 0;
  try {
    for (const [pi, p] of passes.entries()) {
      const list = p.name === 'world' ? (only ? meshes : [...meshes, fig.shadow]) : p.name === 'ao' ? meshes.filter(m => !transparentish(m) && !m.userData.noAO) : meshes.filter(m => !left.has(m));
      let tb = performance.now();
      for (const m of list) {
        const tm = performance.now();
        drawAlone({ R, scene, fig, h, cam: wc, mesh: m, pass: p.name, rt: targets[pi], override: p.name === 'ao' ? p.ao.normalMaterial : null });
        measure('draw ' + p.name + ' ' + m.name, tm); n++;
        if (performance.now() - tb > 6) { if (!(await step(performance.now() - tb))) return null; tb = performance.now(); }
      }
      if (!(await step(performance.now() - tb))) return null;
    }
    // (what the driver still has to do of them it does before she is seen, not in her first frame)
    if (!(await drained(R, step))) return null;
  } finally { for (const t of targets) t.dispose(); }
  measure('draws', t0);
  return { draws: n, programs: linked({ R, fig, passes, meshes }), ms: performance.now() - t0 };
}
/** Her programs linked? (asked once each, when they are built: answered at once) Their number; a program that did not link is an error. */
export function linked({ R, fig, h = null, passes = passesOf(h), meshes = drawnMeshes(fig) }) {
  const gl = R.getContext(), mine = new Set();
  const add = (mat) => { const pr = R.properties.get(mat); if (pr && pr.programs) for (const p of pr.programs.values()) mine.add(p); };
  for (const m of [...meshes, fig.shadow]) for (const mat of matsOf(m)) add(mat);
  for (const p of passes) if (p.ao) add(p.ao.normalMaterial);
  for (const p of mine) if (p && p.program && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) throw new Error('a program of hers did not link: ' + (gl.getProgramInfoLog(p.program) || '').slice(0, 120));
  return mine.size;
}
