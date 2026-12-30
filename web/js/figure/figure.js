// A living figure in a realm: loads a skinned figure (and its motion), prepares it out of sight, then lets it live:
// a small mind (stand at a place, now and then walk to another and back, wait for or go round the visitor, turn to
// face whoever steps up to her), motion with root travel and planted feet, attention, a face, and spring physics.
// Everything it allocates it frees in dispose(). docs/FIGURE.md is the contract; web/js/world/sanctum.js the user.
//
//   const f = await loadFigure({ figureUrl, motionUrl, signal })   -> { figure: gltf, motion: gltf | null, info }
//   const fig = createFigure({ gltf, motion, tier, places, planner, ground, collider, seed, log })
//   await fig.prepare({ yieldFn })                              pose analysis in slices (host.js warms her programs after)
//   scene.add(fig.object); fig.setFade(0..1)                    the dissolve (her own materials only)
//   each frame: fig.step(t, dt, camera, { focused, chat, speaking })
//   fig.goTo('altar'); fig.setFace({...}); fig.speak(curve, audio); fig.setWind([x,y,z]); fig.setTier('low')
//   fig.dispose()
import * as THREE from '../../vendor/three/three.module.js';
import { GLTFLoader } from '../../vendor/three/addons/loaders/GLTFLoader.js';
import { keyOf, worldPos, worldQuat, rotateWorld, setWorldQuat, solveTwoBone, wrapAngle, clamp, approach, smooth } from './rig.js';
import { createMotion } from './motion.js';
import { createSoft, follow } from './soft.js';
import { makeSpace } from './spacing.js';
import { createHand } from './hand.js';
const WARP_T = 0.1, STOP_MOST = 1.35, _drop = { x: 0, v: 0 };       // s a change of stride takes; the most a stop is stretched; the hips' spring
const BALL_Y = 0.004, SKIM = 0.016;                                 // m: the held point under the ball of a foot, over the sole; how high a foot is carried that moves on slowly (its sandal's sole is 12 mm thick)
import { createPhysics, validatePhysics } from './physics.js';
import { createSheets, inspectSheets } from './sheets.js';
import { createAttention } from './attention.js';
import { createFace } from './face.js';
import { pathLength, segCircle } from './places.js';
import { getBytes } from './fetch.js';

export const FIGURE_LIMITS = { figureBytes: 96 << 20, motionBytes: 24 << 20, bones: 400, skinnedMeshes: 32, morphTargets: 64, textureSize: 4096, triangles: 600000 };
// the main bones a figure must have (the base skeleton's names, docs/FIGURE.md)
export const REQUIRED_BONES = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head',
  'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R', 'foot.L', 'foot.R', 'upperarm01.L', 'upperarm01.R'];
const EXTRA_PREFIX = /^(hair_|skirt_|train_|sleeve_L_|sleeve_R_|soft_|eye_)/;

// ------------------------------------------------------------------ loading
// performance.measure('fig:<what>') round each piece, so a trace (or a tool) can say what a long frame was
const measure = (name, start) => { try { performance.measure('fig:' + name, { start }); } catch (e) { /* no user timing here */ } };
async function fetchGlb(url, max, signal, opened) {
  const t0 = performance.now(); let at = 0;
  const buf = await getBytes(url, { max, signal, opened, took: (t) => { at = t; } });      // off this thread, and again when it is cut off (fetch.js)
  if (buf.byteLength < 20 || new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== 'glTF') throw new Error('not a binary glTF');
  try { performance.measure('fig:fetch ' + url.replace(/.*\//, ''), { start: t0, end: Math.max(t0, at || performance.now()) }); } catch (e) { /* no user timing here */ }
  return buf;
}
// Images inside a .glb. three.js would hand them to its bitmap loader as blob: URLs, which reads them with fetch(), and
// the page's policy refuses that (connect-src 'self'): every texture of a real figure was lost. Round two read them
// through an <img> instead, but createImageBitmap(<img>, {premultiplyAlpha: 'none', colorSpaceConversion: 'none'})
// decodes the picture again on the page's own thread (59-94 ms a 2048 picture, inside a frame). Here the loader takes
// the image's bytes themselves (GLTFLoader hands a loader that says it parses bytes, as its KTX2 loader does, the
// buffer view), and createImageBitmap(Blob) decodes them on the browser's decoding threads: nothing of it is on the
// page's thread, and there is no blob: URL at all. `maxSize` (a tier's texture size): larger pictures are decoded
// straight to that size, by the same threads.
const sniff = (b) => { const u = new Uint8Array(b.buffer || b, b.byteOffset || 0, Math.min(12, b.byteLength));
  return u[0] === 0x89 && u[1] === 0x50 ? 'image/png' : u[0] === 0xff && u[1] === 0xd8 ? 'image/jpeg' : u[8] === 0x57 && u[9] === 0x45 ? 'image/webp' : ''; };
/** A PNG's or JPEG's size from its header: [w, h], or null. */
export function imageSize(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
  if (u.length > 24 && u[0] === 0x89 && u[1] === 0x50) return [(u[16] << 24 | u[17] << 16 | u[18] << 8 | u[19]) >>> 0, (u[20] << 24 | u[21] << 16 | u[22] << 8 | u[23]) >>> 0];
  if (u.length > 4 && u[0] === 0xff && u[1] === 0xd8) {
    for (let i = 2; i + 9 < u.length;) {
      if (u[i] !== 0xff) { i++; continue; }
      const m = u[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
      const len = u[i + 2] << 8 | u[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [u[i + 7] << 8 | u[i + 8], u[i + 5] << 8 | u[i + 6]];
      i += 2 + len;
    }
  }
  return null;
}
/** Is a picture opaque by its header (a JPEG; a PNG of a colour type without alpha and no tRNS chunk)? */
export function opaqueImage(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
  if (u.length > 2 && u[0] === 0xff && u[1] === 0xd8) return true;
  if (!(u.length > 33 && u[0] === 0x89 && u[1] === 0x50)) return false;
  if (u[25] === 4 || u[25] === 6) return false;
  for (let i = 8; i + 8 <= u.length;) {
    const len = (u[i] << 24 | u[i + 1] << 16 | u[i + 2] << 8 | u[i + 3]) >>> 0, t = String.fromCharCode(u[i + 4], u[i + 5], u[i + 6], u[i + 7]);
    if (t === 'tRNS') return false;
    if (t === 'IDAT' || t === 'IEND') return true;
    i += 12 + len;
  }
  return false;
}
// opaque pictures decoded to bytes in workers (decode.worker.js): a few, made when first needed, ended when idle
const pool = { workers: [], next: 0, jobs: new Map(), id: 0, idle: null };
function workerDecode(bytes, type, w, h, half) {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  try {
    if (!pool.workers.length) for (let i = 0; i < 3; i++) {
      const wk = new Worker(new URL('./decode.worker.js', import.meta.url), { type: 'module' });
      wk.onmessage = (e) => { const j = pool.jobs.get(e.data.id); if (!j) return; pool.jobs.delete(e.data.id); e.data.error ? j.reject(new Error(e.data.error)) : j.resolve(e.data); idleCheck(); };
      wk.onerror = (e) => { for (const [id, j] of pool.jobs) { pool.jobs.delete(id); j.reject(new Error('decode worker: ' + (e.message || 'failed'))); } };
      pool.workers.push(wk);
    }
  } catch (e) { return null; }
  clearTimeout(pool.idle);
  const id = ++pool.id, buf = bytes instanceof ArrayBuffer ? bytes.slice(0) : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return new Promise((resolve, reject) => {
    pool.jobs.set(id, { resolve, reject });
    pool.workers[pool.next++ % pool.workers.length].postMessage({ id, bytes: buf, type, w, h, half }, [buf]);
  });
}
function idleCheck() {
  if (pool.jobs.size) return;
  clearTimeout(pool.idle);
  pool.idle = setTimeout(() => { if (!pool.jobs.size) { for (const wk of pool.workers) wk.terminate(); pool.workers = []; } }, 3000);
}
const decodes = new WeakMap(), freed = new WeakSet();
const closeBitmap = (bm) => { try { if (bm && bm.ctHalf) bm.ctHalf.close(); if (bm && typeof bm.close === 'function') bm.close(); } catch (e) { /* closed */ } };
/** A texture of a parsed figure: its picture, once decoded (a promise; rejects if the picture could not be read). */
export function textureReady(tex) { return decodes.get(tex.source) || Promise.resolve(tex.image); }
/** Its picture is on the chip, all of it: the promise that brought it is let go, and the picture with it (up to 17 MB each). */
export function pictureDone(tex) { decodes.delete(tex.source); }
function bytesImages(maxSize) {
  return {
    isKTX2Loader: true,          // (GLTFLoader's word for "give me the bytes": see loadImageSource)
    parse(bytes, onLoad, onError) {
      const t0 = performance.now();
      const blob = new Blob([bytes], { type: sniff(bytes) });
      const opts = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
      const wh = imageSize(bytes);
      if (maxSize && wh && Math.max(wh[0], wh[1]) > maxSize) {
        const k = maxSize / Math.max(wh[0], wh[1]);
        Object.assign(opts, { resizeWidth: Math.max(1, Math.round(wh[0] * k)), resizeHeight: Math.max(1, Math.round(wh[1] * k)), resizeQuality: 'high' });
      }
      // and the next level down (half the size), so that she can be drawn before the whole picture is uploaded
      // (prepare.js createUploader); it rides on the picture as `ctHalf` until it is uploaded
      const size = opts.resizeWidth ? [opts.resizeWidth, opts.resizeHeight] : wh;
      // an opaque picture whose size is known: to bytes in a worker (the page's thread only copies them up)
      const wantHalf = !!(size && Math.min(size[0], size[1]) >= 1024 && size[0] % 2 === 0 && size[1] % 2 === 0);
      const inWorker = size && opaqueImage(bytes) ? workerDecode(bytes, blob.type, size[0], size[1], wantHalf) : null;
      if (inWorker) {
        const t = new THREE.Texture({ width: size[0], height: size[1], ctPending: true });
        if (wh) t.userData.ctSourceSize = wh;
        const src = t.source;
        decodes.set(src, inWorker.then(r => {
          if (freed.has(src)) throw new Error('freed');
          const im = { data: new Uint8Array(r.data), width: r.w, height: r.h, ctRaw: true,
            ctHalf: r.halfData ? { data: new Uint8Array(r.halfData), width: r.hw, height: r.hh, ctRaw: true } : null };
          measure('decode ' + r.w, t0);
          src.data = im;
          return im;
        }));
        decodes.get(src).catch(() => {});
        onLoad(t);
        return;
      }
      const halfOf = size && Math.min(size[0], size[1]) >= 1024 && size[0] % 2 === 0 && size[1] % 2 === 0
        ? createImageBitmap(blob, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: size[0] >> 1, resizeHeight: size[1] >> 1, resizeQuality: 'high' }).catch(() => null)
        : Promise.resolve(null);
      const decoding = Promise.all([createImageBitmap(blob, opts), halfOf]).then(([bm, half]) => {
        if (half) bm.ctHalf = half;
        measure('decode ' + bm.width, t0);
        return bm;
      });
      if (!size) {                    // (a picture whose size its header does not give: parsed when decoded)
        decoding.then(bm => { const t = new THREE.Texture(bm); t.needsUpdate = true; onLoad(t); }, (e) => { if (onError) onError(e); });
        return;
      }
      // the parse does not wait for the pictures: the texture holds the size now and the picture when it is decoded
      // (textureReady); nothing draws her before prepare.js has put the decoded pictures in
      const t = new THREE.Texture({ width: size[0], height: size[1], ctPending: true });
      if (wh) t.userData.ctSourceSize = wh;
      const src = t.source;
      decodes.set(src, decoding.then(bm => {
        if (freed.has(src)) { closeBitmap(bm); throw new Error('freed'); }
        src.data = bm;
        return bm;
      }));
      decodes.get(src).catch(() => {});
      onLoad(t);
    },
    // a picture given by address (a data: URI inside the file): through an <img>, which the page's policy allows
    load(url, onLoad, onProgress, onError) {
      const img = new Image();
      img.decoding = 'async'; img.src = url;
      img.decode().then(() => createImageBitmap(img, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
        .then(bm => { const t = new THREE.Texture(bm); t.needsUpdate = true; onLoad(t); }, (e) => { if (onError) onError(e); });
    },
  };
}
/** One .glb's bytes, its pictures decoded off the page's thread. -> gltf */
export const parseGlb = (buf, o) => parse(buf, o);
const parse = async (buf, { maxTexture = 0 } = {}) => {
  const loader = new GLTFLoader();
  if (typeof createImageBitmap === 'function') {
    const images = bytesImages(maxTexture);
    loader.register(parser => { if (parser.textureLoader && parser.textureLoader.isImageBitmapLoader) parser.textureLoader = images; return { name: 'ct_bytes_images' }; });
  }
  const gltf = await loader.parseAsync(buf, '');
  // the reader keeps the whole file and every piece it cut from it for as long as anybody holds what it read (30 MB a person).  Asked of it afterwards is only the file's own description (animationMarks)
  gltf.parser = { json: gltf.parser.json };
  return gltf;
};

/** Check a loaded figure against the limits and the skeleton contract. -> { ok, errors[], info } */
export function inspectFigure(gltf) {
  const errors = [], info = { bones: 0, skinned: 0, triangles: 0, morphTargets: 0, textures: 0, maxTexture: 0, blend: [], extraBones: 0 };
  const names = new Set(), texs = new Set();
  gltf.scene.traverse(o => {
    if (o.isBone) { info.bones++; names.add(o.name); if (EXTRA_PREFIX.test(o.name)) info.extraBones++; }
    if (o.isMesh) {
      if (o.isSkinnedMesh) info.skinned++;
      const g = o.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      info.triangles += n;
      const mt = g.morphAttributes && g.morphAttributes.position ? g.morphAttributes.position.length : 0;
      info.morphTargets = Math.max(info.morphTargets, mt);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.transparent && !info.blend.includes(m.name)) info.blend.push(m.name);
        // (a picture decoded smaller for the tier is judged by its size in the file)
        for (const k in m) { const v = m[k]; if (v && v.isTexture && !texs.has(v)) { texs.add(v); const im = v.image, src = v.userData && v.userData.ctSourceSize; if (im) info.maxTexture = Math.max(info.maxTexture, im.width || 0, im.height || 0, ...(src || [])); } }
      }
    }
  });
  info.textures = texs.size;
  const L = FIGURE_LIMITS;
  if (!info.skinned) errors.push('no skinned mesh');
  if (info.bones > L.bones) errors.push('too many bones (' + info.bones + ')');
  if (info.skinned > L.skinnedMeshes) errors.push('too many skinned meshes');
  if (info.triangles > L.triangles) errors.push('too many triangles (' + info.triangles + ')');
  if (info.morphTargets > L.morphTargets) errors.push('too many face shapes');
  if (info.maxTexture > L.textureSize) errors.push('a texture larger than ' + L.textureSize);
  const missing = REQUIRED_BONES.map(keyOf).filter(n => !names.has(n));
  if (missing.length) errors.push('main bones missing: ' + missing.slice(0, 4).join(', '));
  const phys = gltf.scene.userData && gltf.scene.userData.ct_physics;
  if (phys) {
    const v = validatePhysics(phys);
    if (!v.ok) errors.push('physics: ' + v.errors.slice(0, 2).join('; '));
    else if (phys.version === 1) {          // sheets (docs/FIGURE.md, "Cloth and hair as particles"): the meshes they name, and the vertex budget
      const s = inspectSheets(gltf.scene, phys);
      if (s.errors.length) errors.push('physics: ' + s.errors.slice(0, 2).join('; '));
      info.sheets = s.sheets.length; info.sheetVertices = s.vertices;
    }
  }
  info.physics = !!phys;
  info.physicsVersion = phys ? phys.version : null;
  return { ok: !errors.length, errors, info };
}

/** Ask for both files at once (a worker reads them while the page does other things; opened: a promise kept when the realm
 *  has opened, see fetch.js). -> { figure, motion } promises
 *  of ArrayBuffers (motion: null when it is missing or bad: she then stands still). */
export function fetchFigure({ figureUrl, motionUrl, signal, opened = null }) {
  const figure = fetchGlb(figureUrl, FIGURE_LIMITS.figureBytes, signal, opened);
  const motion = motionUrl ? fetchGlb(motionUrl, FIGURE_LIMITS.motionBytes, signal, opened).catch(e => { if (signal && signal.aborted) throw e; return null; }) : Promise.resolve(null);
  figure.catch(() => {}); motion.catch(() => {});        // (whoever awaits them sees the failure; none goes unhandled)
  return { figure, motion };
}

/** Parse the two files (pictures decoded off the page's thread, at most `maxTexture` px a side when given) and check
 *  the figure against the limits. -> { figure: gltf, motion: gltf | null, info } */
export async function parseFigure({ figure: fbuf, motion: mbuf }, { maxTexture = 0 } = {}) {
  let t0 = performance.now();
  const figure = await parse(fbuf, { maxTexture });
  measure('parse figure', t0);
  let motion = null;
  t0 = performance.now();
  try { motion = mbuf ? await parse(mbuf) : null; } catch (e) { motion = null; }
  measure('parse motion', t0);
  t0 = performance.now();
  const check = inspectFigure(figure);
  measure('inspect', t0);
  if (!check.ok) { freeGltf(figure); freeGltf(motion); throw new Error(check.errors.join('; ')); }
  return { figure, motion, info: { ...check.info, figureBytes: fbuf.byteLength, motionBytes: mbuf ? mbuf.byteLength : 0 } };
}

export async function loadFigure({ figureUrl, motionUrl, signal, maxTexture = 0 }) {
  const f = fetchFigure({ figureUrl, motionUrl, signal });
  const fbuf = await f.figure, mbuf = await f.motion;
  return parseFigure({ figure: fbuf, motion: mbuf }, { maxTexture });
}

/** Every place of a material that holds a picture: [holder, key] (its own maps, and those its added program reads: userData.uniforms). */
export function texturesOf(m) {
  const out = [], U = m.userData && m.userData.uniforms;
  for (const k in m) { const v = m[k]; if (v && v.isTexture) out.push([m, k]); }
  for (const k in U || {}) { const v = U[k] && U[k].value; if (v && v.isTexture) out.push([U[k], 'value']); }
  return out;
}
/** Free everything a parsed glTF holds on the GPU side (geometry, materials, textures, skeletons). */
export function freeGltf(gltf) {
  if (!gltf || !gltf.scene) return;
  const seen = new Set();
  gltf.scene.traverse(o => {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    if (o.isSkinnedMesh && o.skeleton && !seen.has(o.skeleton)) { seen.add(o.skeleton); o.skeleton.dispose(); }
    for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
      if (seen.has(m)) continue; seen.add(m);
      for (const [at, k] of texturesOf(m)) { const v = at[k]; if (!seen.has(v)) { seen.add(v); freed.add(v.source); closeBitmap(v.image); v.dispose(); } }
      m.dispose();
    }
  });
}

// ------------------------------------------------------------------ the figure
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3(), _g = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const D2R = Math.PI / 180, _yUp = new THREE.Vector3(0, 1, 0);

/** How she behaves among people and on steps (docs/FIGURE.md, "Behaviour"); tests read these. */
export const BEHAVIOUR = {
  restepAt: 0.05,          // m: a planted foot this far from where her standing pose wants it is stepped there
  restepSecond: 0.03,      // m: once one foot has stepped, the other follows if it is this far out
  restepSettle: 0.15,      // s standing before a re-step is considered (a clip change settles first)
  shiftS: 0.18,            // s the weight takes to move onto the other foot before a foot lifts (0.14 for the second)
  space: 1.5,              // m: personal space she keeps from the visitor (her place to the visitor's eye, on the floor)
  crowded: 0.95,           // m: a visitor closer than this while she stands (or attends): half a step back
  crowdS: 0.6,             // s crowded before she steps back
  backStep: 0.28,          // m of that half step (the turn to the visitor after it takes 8 cm of it back)
  lingerS: 3,              // s a visitor stays at her side or behind her before she turns her body to them
  lingerDeg: 60,           // degrees off her front that count as "at her side"
  edgeMin: 0.08, edgeMax: 0.45,   // m: a change of floor height in this range on her way is a step (step_up / step_down)
  edgeZ: 0.32,             // m: how far ahead of her a step clip wants the edge (the clip's mark edge_z_m wins)
  treadScale: [0.75, 1.35],       // a flight walked with the stairs clips: their travel scaled to the real tread, within this
  inScale: [0.85, 1.2],    // the share of its own travel a stairs_*_in clip may be played at to meet the first edge
  stopWithin: [0.22, 0.52],       // m: asked to stop in the middle of a stride, how much further she means to go, and how far she may to end the step she is in
  stopLeast: [0.35, 0.55], // ... and the least share of its travel a stop is played at: taken up on its way, and from its first moments on (shorter there, and her foot hurries)
  stopScale: [0.7, 1.45],  // ... and walk_stop, to stop on its place (else the strides before it change)
  stride: [0.78, 1.03],   // a walk cycle's stride change, to bring a stop or a flight to its place (at her own stride her leg is all but straight: what is longer
                           // lowers her hips at every step, 30 mm at 1.07: she bounced. Rather one more, a little shorter)
  startScale: [0.82, 1.01],       // ... and walk_start's (longer, her hind leg is at its end as the first stride begins)
  arriveTol: 0.5,          // m: further than this from a place is not an arrival there
  jump: 0.5,               // m in one frame that her own motion did not make: she was moved from outside
  goOnS: 1,                // s after an outside move within which she sets off again on her trip
  errandS: 30,             // s an errand may take at least (a long way: longer, by its length)
  glanceTurnDeg: 70,       // degrees off her front past which her body turns with a look (lookAt)
  waitS: 20,               // s she waits for the visitor to clear her way before she gives up the trip
  crossWaitS: 1.5,         // s she waits for a visitor crossing her direct way before she takes the long way round
  halfWay: 158,            // degrees: a turn against turn_180's own way, past this, is taken the long way round with it
  platformDetour: 4,       // m longer that way may be for each step it saves her (a step walked alone, with its stop, costs about 4 s)
  platformGap: 0.22,       // m between her way and the edge of a platform she goes round
  lostM: 0.9,              // metres beside her way at a heel strike: she stops and plans again
  flightDeg: 18,           // degrees off a flight's first edge at which she does not begin it (she stops and turns to it)
  curveDeg: 20,            // degrees: a bend of her way at least this sharp is walked with a curving cycle (walk_turn_*)
  leadS: 0.1,              // s her eyes lead a turn before its clip begins (the clip's own first frames, its gaze marks
                           // leading, add the head and chest before a foot lifts)
  leanMaxDeg: 4,           // the most her body leans into a start, a stop or a bend (critically damped)
  leanPerMs2: 2.6,         // degrees of lean per m/s2 of her own acceleration
  gestureFade: 0.2,        // s a gesture eases in and out
  gestureCut: 0.3,         // s one cut short by the next eases out (a raised arm let down in 0.2 s passes 60 m/s2)
  talkGestureS: [3, 6],    // s between gestures while she talks (never the same twice running)
  talkGestures: ['open', 'offer', 'heart', 'think', 'shrug', 'yes', 'wonder'],
};

/** The clips' own marks from the motion file: glTF animation extras by animation name (GLTFLoader keeps none). */
function animationMarks(g) {
  const m = new Map(), json = g && g.parser && g.parser.json;
  for (const a of (json && Array.isArray(json.animations) ? json.animations : [])) {
    if (a && typeof a.name === 'string' && a.extras && typeof a.extras === 'object' && !Array.isArray(a.extras)) m.set(a.name, a.extras);
  }
  return m;
}
const runsOk = (r) => Array.isArray(r) && r.length <= 64 && r.every(x => Array.isArray(x) && x.length === 2 && x.every(Number.isInteger) && x[0] >= 0 && x[0] <= x[1] && x[1] < 100000);
const LOCO = /^(walk|stairs_|step_|turn_)/;              // clips whose feet the planner reads (the probe, at prepare)

/**
 * opts: { gltf, motion (gltf or null), tier ('high'|'med'|'low'|'still'), places [{id,pos,yaw,home}], planner (places.js),
 *   ground(x,z) -> y, collider ({type:'circle',x,z,r}, moved in place), seed, log(msg), wander: [min,max] seconds at home,
 *   defer (build the sheets one at a time after this call, a task apart, or after what this function's promise waits
 *   for: await fig.ready before she is drawn),
 *   floorY (the floor's height, for a figure with no ground function), lead (the one mesh the face is played on, for a figure
 *   whose living parts carry it to the others), hem(floorY) -> { x, z, r } (where clothes that are not in her file touch the floor),
 *   manner (what is this one person's own: docs/FIGURE.md, "More than one person"; without it everything is as it always was) }
 */
export function createFigure(opts) {
  const { gltf, places = [], planner = null } = opts, manner = opts.manner || {}, eachEye = manner.gaze === 'each', hands = manner.hands || {}, small = manner.stands || [7, 8];
  const log = opts.log || (() => {});
  // (x, z, y): the floor there for someone whose feet are at y (hers, unless said): in a place with floors over floors the
  // caller's ground answers with the one she can step onto, and with nothing where there is none (then: the height she is at)
  const groundOf = opts.ground || (() => opts.floorY || 0);
  let herFloor = () => undefined;
  const ground = (x, z, y = herFloor()) => { const g = groundOf(x, z, y); return g === undefined ? y || 0 : g; };
  // (what her soles stand on, where the place tells it apart from the way she goes: a stair walked as a slope, its steps under her shoes; places.js, walkGround)
  const floorAt = !groundOf.sole ? ground : (x, z, y = herFloor()) => { const g = groundOf.sole(x, z, y); return g === undefined ? y || 0 : g; };
  const inner = gltf.scene;
  const object = new THREE.Group(); object.name = 'living-figure';
  object.add(inner);
  const bones = new Map(), skinned = [];
  inner.traverse(o => {
    if (o.isBone) bones.set(keyOf(o.name), o);
    if (o.isMesh) {
      o.castShadow = false; o.receiveShadow = true;       // nothing of hers in the static shadow map
      if (o.isSkinnedMesh) { skinned.push(o); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0.05), 1.6); }
    }
  });
  const B = (n) => bones.get(keyOf(n)) || null;
  // ---- sheets (physics version 1): their drawn copies join her scene before her materials are patched for the dissolve.
  // With opts.defer (host.js) they are built one a task after this call (15-90 ms in one go on her figure): each copy's
  // material is then patched when it is there, and nothing may draw her before `ready` (prepare() waits for it)
  const desc = inner.userData && inner.userData.ct_physics;
  let sheets = null;
  if (desc && desc.version === 1 && Array.isArray(desc.sheets) && desc.sheets.length) {
    inner.updateMatrixWorld(true);
    sheets = createSheets(desc, { root: inner, nodes: bones, frame: object, tier: opts.tier || 'high', ground, defer: opts.defer || false, budget: opts.sheetBudget || 0, clock: opts.clock || null, onWarn: (m) => log('figure sheets: ' + m) });
  }
  // rest poses
  const restOf = (root) => { const m = new Map(); root.traverse(o => { if (o.name) m.set(keyOf(o.name), { q: o.quaternion.clone(), p: o.position.clone() }); }); return m; };
  const figureRest = restOf(inner);
  // ---- materials: her own; the dissolve is patched in once (a uniform drives it, so no program changes later)
  const fade = { value: 0 };
  const materials = new Set();
  const dissolving = (m) => {
    if (materials.has(m)) return;
    materials.add(m);
    if (m.transparent) { m.depthWrite = false; m.side = THREE.DoubleSide; m.forceSinglePass = false; }   // sleeves: back faces, then front
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      sh.uniforms.uFigFade = fade;
      sh.fragmentShader = 'uniform float uFigFade;\n' + sh.fragmentShader.replace('void main() {',
        'void main() {\n\tif (uFigFade < 0.999) { float fn = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); if (fn >= uFigFade) discard; }');
    };
    const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
    m.customProgramCacheKey = () => key() + '|living-figure-fade-1';
  };
  const patchAll = () => inner.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) dissolving(m); });
  patchAll();
  // (a material's clone does not carry its onBeforeCompile: the copies built later are patched here)
  const ready = sheets && opts.defer ? sheets.ready.then(patchAll) : Promise.resolve();
  ready.catch(() => {});       // (whoever awaits it hears of a failure; the statue then stays)
  // ---- motion (with the clips' own marks when the motion file carries them)
  const fromMotion = !!(opts.motion && opts.motion.animations && opts.motion.animations.length);
  const clips = (fromMotion ? opts.motion.animations : gltf.animations) || [];
  const motionRest = opts.motion ? restOf(opts.motion.scene) : figureRest;
  const motion = createMotion({ root: inner, bones, clips, motionRest, figureRest, extras: animationMarks(fromMotion ? opts.motion : gltf), seats: !!manner.sits });
  if (!motion.has('idle_breathe') && !motion.has('walk')) log('figure: no idle or walk clip; she will stand still');
  // ---- physics (chains; sheets above)
  let phys = null;
  if (desc) phys = createPhysics(desc, { nodes: bones, rate: opts.tier === 'low' ? 30 : 60, onWarn: (m) => log('figure physics: ' + m) });
  // ---- attention and face
  const att = createAttention({ bones, seed: (opts.seed || 1) + 3, eyes: eachEye, limits: manner.neck || {} });
  // what this one keeps for himself in nearness and turning (without it, everybody's): how near a visitor may come, how long the head leads a turn, and how far past
  // the visitor the head stays turned in a talk, listening and speaking (manner.room, lead, aside)
  const crowded = manner.room || BEHAVIOUR.crowded, leadS = manner.lead || BEHAVIOUR.leadS, pastBy = manner.aside || null, past = { x: 0, v: 0, side: -1 };
  let warpTo = 1;
  const soft = createSoft({ bones, seed: opts.seed || 1, set: manner.soft || null });        // (made in her rest pose, as the legs above)
  const faceMeshes = []; if (opts.lead) faceMeshes.push(opts.lead); else inner.traverse(o => { if (o.isMesh && o.morphTargetDictionary && 'eyeBlinkLeft' in o.morphTargetDictionary) faceMeshes.push(o); });
  const face = createFace({ meshes: faceMeshes, eyes: { L: B('eye_L'), R: B('eye_R') }, seed: opts.seed || 7, low: opts.tier === 'low', calm: manner.face, jaw: manner.jaw || null });
  const headBone = B('head');
  // ---- legs: hip, knee, ankle, and two points of the sole in the foot's own space, from the rest pose. They are the
  // motion tool's own (ik.foot_points): the ball under the mean of the toe bones, the heel under
  // the ankle 2.5 cm behind it, so the point a clip's contacts mark as down is the point it keeps still
  inner.updateMatrixWorld(true);
  const headFwd = new THREE.Vector3(0, 0, 1);
  if (headBone) headFwd.applyQuaternion(worldQuat(headBone, new THREE.Quaternion()).invert());
  // manner.gaze 'each': each eye by itself, from where it is in the head as the head now stands, degrees (close by the two differ: they meet on the visitor's
  // face; and while the head nods in speech they stay on it).  An eye sees along a line some degrees nearer the nose than the middle of its iris: aimed by
  // the iris alone, a figure close by squints (kappa)
  const headRest = eachEye && headBone ? worldQuat(headBone, new THREE.Quaternion()).invert() : null, aim = { L: [0, 0], R: [0, 0] }, _ev = new THREE.Vector3(), _ev2 = new THREE.Vector3(), _hq = new THREE.Quaternion(), KAPPA = Number.isFinite(manner.kappa) ? manner.kappa : 3.5;
  function aimEyes(target, g, dt) {
    const out = {}, on = !!target && !!headRest && g.weight >= 0.02; if (on) _hq.copy(worldQuat(headBone, _hq)).multiply(headRest).invert();
    for (const k of ['L', 'R']) {
      const b = B('eye_' + k); if (!on || !b) { aim[k][0] = g.eyes[0]; aim[k][1] = g.eyes[1]; out[k] = g.eyes; continue; }
      _ev.copy(target).sub(worldPos(b, _ev2)).applyQuaternion(_hq);
      const y = clamp(Math.atan2(_ev.x, Math.max(_ev.z, 0.02)) / D2R + g.off[0] * 0.3 + (k === 'L' ? KAPPA : -KAPPA), -20, 20), p = clamp(-Math.atan2(_ev.y, Math.hypot(_ev.x, _ev.z)) / D2R + g.off[1] * 0.4, -15, 15);
      aim[k][0] = approach(aim[k][0], y, 0.03, dt); aim[k][1] = approach(aim[k][1], p, 0.03, dt); out[k] = [aim[k][0] * g.weight, aim[k][1] * g.weight];
    }
    return out;
  }
  /** Degrees past the visitor: on the side that spares him the wider turn, changed only when they have clearly gone round him; none from afar, another amount while he speaks, little while
   *  a hand goes up before him to point or to beckon (it would meet the beak). */
  function beside(on, dt) {
    const a = visitor.ang / D2R; if (Math.abs(a) > 14 && (st.mode === 'idle' || st.mode === 'lead')) past.side = a > 0 ? -1 : 1;
    const near = on && visitor.near ? clamp((5.5 - visitor.d) / 2, 0, 1) : 0, hand = !!st.layer && /point|beckon/.test(st.layer.name);
    return follow(past, past.side * near * (hand ? 6 : st.speaking ? pastBy[1] : pastBy[0]), hand ? 6 : 2.6, dt);
  }
  const legs = ['L', 'R'].map(s => {
    const hip = B('upperleg01.' + s), knee = B('lowerleg01.' + s), foot = B('foot.' + s);
    const H = worldPos(hip, new THREE.Vector3()), K = worldPos(knee, new THREE.Vector3()), A = worldPos(foot, new THREE.Vector3());
    const toes = foot.children.filter(c => c.isBone && !EXTRA_PREFIX.test(c.name));
    const ball = new THREE.Vector3();
    if (toes.length) { for (const t of toes) ball.add(worldPos(t, _v)); ball.multiplyScalar(1 / toes.length); } else ball.set(A.x, 0, A.z + 0.13);
    const fwd = new THREE.Vector3(ball.x - A.x, 0, ball.z - A.z); if (fwd.lengthSq() < 1e-8) fwd.set(0, 0, 1); fwd.normalize();
    const heel = new THREE.Vector3(A.x, 0, A.z).addScaledVector(fwd, -0.025);
    ball.y = BALL_Y; ball.addScaledVector(fwd, -0.008);      // (the middle of the sole under the ball: held there, a foot rolls onto its toes without creeping)
    const inv = foot.matrixWorld.clone().invert();
    return { s, hip, knee, foot, len: H.distanceTo(K) + K.distanceTo(A), ankleY: A.y, locked: false, rel: 0, off: new THREE.Vector3(),
      anim: new THREE.Vector3(), animQ: new THREE.Quaternion(), target: new THREE.Vector3(), contact: 0, slide: 0, table: new Map(),
      heelLocal: heel.applyMatrix4(inv), ballLocal: ball.applyMatrix4(inv), heelA: new THREE.Vector3(), ballA: new THREE.Vector3(), prevA: new THREE.Vector3(), mx: 0, mz: 0, stay: 0, loose: 0, aim: new THREE.Vector3(), drift: new THREE.Vector3(), put: null,
      heelW: new THREE.Vector3(), ballW: new THREE.Vector3(), solved: false,
      pivot: 'ankle', lockKind: 'ankle', clr: 0, land: 0, prevX: 0, prevZ: 0, lockP: new THREE.Vector3(), lockAt: new THREE.Vector3(), g: 0, gs: null, fresh: true,
      flat: true, footQ: new THREE.Quaternion(), yo: 0, yaw0: 0, yawHeld: 0, yawA: 0 };
  });
  const rootBone = B('root');
  // ---- contact shadow: one soft decal under the hem and the feet (her own small shader; not in the shadow map)
  const shadowU = { uFeet: { value: new THREE.Vector4() }, uLift: { value: new THREE.Vector2() }, uHem: { value: new THREE.Vector3(0, 0, 0.42) }, uFade: fade };
  const shadowM = new THREE.ShaderMaterial({
    uniforms: shadowU, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vP;\nvoid main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec4 uFeet; uniform vec2 uLift; uniform vec3 uHem; uniform float uFade; varying vec2 vP;\n' +
      'void main() {\n\tfloat hem = 1.0 - smoothstep(uHem.z * 0.35, uHem.z * 1.25, length((vP - uHem.xy) * vec2(1.0, 1.15)));\n' +
      '\tfloat fl = (1.0 - smoothstep(0.03, 0.17, length(vP - uFeet.xy))) * (1.0 - uLift.x);\n' +
      '\tfloat fr = (1.0 - smoothstep(0.03, 0.17, length(vP - uFeet.zw))) * (1.0 - uLift.y);\n' +
      '\tfloat a = max(hem * 0.5, max(fl, fr) * 0.42) * uFade;\n\tif (a < 0.004) discard;\n\tgl_FragColor = vec4(0.0, 0.0, 0.0, a);\n}',
  });
  const shadowG = new THREE.PlaneGeometry(2.6, 2.6);
  const shadow = new THREE.Mesh(shadowG, shadowM); shadow.name = 'living-figure-contact-shadow';
  shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 2; shadow.frustumCulled = false; shadow.raycast = () => {};
  const skirtTips = desc ? (desc.chains || []).filter(c => c.kind === 'cloth' && /^skirt_/.test(c.joints[0])).map(c => B(c.joints[c.joints.length - 1])).filter(Boolean) : [];

  // ---- where she is and what she does
  const home = places.find(p => p.home) || places[0] || { id: 'home', pos: [0, 0], yaw: 0, home: true };
  const y0 = ground(home.pos[0], home.pos[1], home.pos[2]);
  const st = {
    x: home.pos[0], z: home.pos[1], y: y0, yaw: home.yaw || 0, drop: 0, body: y0, bodyV: 0, rise: 0, lx: home.pos[0], lz: home.pos[1],
    mode: 'idle', place: home.id, goal: null, path: null, seg: 0, edges: [], hold: null, stopFor: 'goal', stepStart: null, stepClip: null,
    warp: 1, timer: 0, idleT: 0, lookT: 8, glanceTill: 0,
    wanderAt: 0, waitT: 0, clearT: 0, noticeT: 0, noticed: false, greeted: false, blocked: 0, turnTo: 0, speaking: false, focused: false, chat: false,
    attending: false, errand: null, called: null, glance: null, engaged: false, lastPhase: 0, lingerT: 0, crowdT: 0, turnCool: 0, backCool: 0, detourTries: 0, arriveRetry: 0,
    shift: new THREE.Vector3(), shiftGoal: new THREE.Vector3(), shuffle: null, rs: { leg: null, phase: '', t: 0, wait: 0, done: 0, from: new THREE.Vector3(), dur: 0.4, h: 0.04, err: 0 },
    clipStart: { name: null, yaw: 0 }, gaze: null,
    // round three: the walk cycle playing, a flight in progress, a turn's share of yaw still to take, the place's
    // alignment at a join, the lead of eyes and head before a turn, the lean, the upper-body layer, talk gestures
    cycle: null, flight: null, yawFeet: home.yaw || 0, ownHead: 0, clipYaw: 0, yawK: 1, turnDebt: 0, align: null, lead: null, leadLog: null, lean: { x: 0, z: 0, vx: 0, vz: 0 }, vel: { x: 0, z: 0, ax: 0, az: 0 },
    layer: null, gestureAt: 0, lastGesture: null, pendingGesture: null, pendingGo: null, resume: null, curves: 0, flights: [], flightsWalked: 0, entry: null,
    arrivals: [], log: [], stops: 0, detours: 0, waits: 0, restepCount: 0, stepsTaken: 0, jumps: 0, tier: opts.tier || 'high', frame: 0, stillPosed: false,
    cost: { mind: 0, clips: 0, feet: 0, attention: 0, chains: 0, sheets: 0, other: 0 },
  };
  herFloor = () => st.y;
  if (planner && planner.heed) planner.heed(herFloor);
  let sheetFloor = y0;
  const rnd = (() => { let a = ((opts.seed || 1) * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  // her first idle variation, from her seed (a given seed lives the same life every time)
  st.lookT = 6 + rnd() * 4;
  const wander = opts.wander || [24, 45];
  const scheduleWander = () => { st.wanderAt = st.timer + (st.place === home.id ? wander[0] + rnd() * (wander[1] - wander[0]) : 7 + rnd() * 6); };
  scheduleWander();
  const note = (m) => { st.log.push([+st.timer.toFixed(2), m]); if (st.log.length > 120) st.log.shift(); };
  const S_WALK = motion.has('walk') ? motion.speedOf('walk') * motion.durationOf('walk') : 1.2;      // metres a walk cycle
  const T_WALK = motion.has('walk') ? motion.durationOf('walk') : 1;
  const STOP = motion.has('walk_stop') ? motion.travelOf('walk_stop') : 0.35;
  const START = motion.has('walk_start') ? motion.travelOf('walk_start') : 0.25;
  const STEP_CLIP = { up: motion.has('step_up') ? 'step_up' : null, down: motion.has('step_down') ? 'step_down' : null };
  const edgeZOf = (clip) => { const z = +motion.marks(clip).edge_z_m; return Number.isFinite(z) && z > 0.05 && z < 1 ? z : BEHAVIOUR.edgeZ; };
  const CURVE = { left: motion.has('walk_turn_left_45') ? 'walk_turn_left_45' : null, right: motion.has('walk_turn_right_45') ? 'walk_turn_right_45' : null };
  const curveYaw = (c) => motion.yawOf(c) || (c === CURVE.left ? 45 : -45) * D2R;
  // the stairs clips (motion version 2), by direction: the loop and the two transitions, with their marks
  const STAIRS = {};
  for (const dir of ['up', 'down']) {
    const loop = 'stairs_' + dir, cin = loop + '_in', cout = loop + '_out';
    if (!motion.has(cin) || !motion.has(cout) || !motion.isFlight(cin) || !motion.isFlight(cout)) continue;
    const mk = motion.marks(cin), mo = motion.marks(cout), ml = motion.marks(loop);
    const ein = +mk.first_edge_z_m, tread = +mk.tread_m || 0.3, rise = Math.abs(+mk.rise_m) || 0.18;
    if (!(ein > 0.3 && ein < 3)) continue;
    // the edge the right foot steps over first in a loop cycle or in the _out clip, from the clip's start (the loop's
    // marks edges[], else the _out clip's first edge and a tread): each cycle is scaled to meet the real one
    const eR = Array.isArray(ml.edges) ? ml.edges.find(e => e && e.foot === 'R' && +e.edge_z_m > 0) : null;
    const e2 = eR ? +eR.edge_z_m : +mo.first_edge_z_m > 0 ? +mo.first_edge_z_m + tread : 0;
    STAIRS[dir] = { loop: motion.has(loop) && motion.isFlight(loop) ? loop : null, cin, cout, ein, tread, rise, outEdge: +mo.floor_edge_z_m || 0.45,
      outTravel: motion.travelOf(cout), beyond: motion.travelOf(cout) + motion.travelOf(cin) - ein - tread, loopTravel: +ml.cycle_travel_m || 2 * tread, e2: e2 > 0.1 && e2 < 1.5 ? e2 : 0 };
  }
  // the time walk_stop has carried her (98 % of its travel): she has arrived there, and turns or settles while its last
  // closing step ends (her eyes lead the turn over it)
  const doneAt = (name) => {
    const dur = motion.durationOf(name), T = motion.travelOf(name);
    if (!(dur > 0) || !(T > 0.05)) return dur;
    for (let t = 0; t < dur; t += 1 / 30) { const p = motion.trajAt(name, t); if (Math.hypot(p.x, p.z) >= 0.98 * T) return t; }
    return dur;
  }, stopDone = { walk_stop: doneAt('walk_stop'), walk_stop_r: doneAt('walk_stop_r') };
  // where walk_start begins on a trip: the first frame at which its hips move forward (its weight shift is done by the
  // cross-fade into it), at most 0.6 s in
  const startAt = (() => {
    if (!motion.has('walk_start')) return 0;
    const dur = motion.durationOf('walk_start');
    for (let t = 0; t < Math.min(0.7, dur * 0.4); t += 1 / 30) { const p = motion.trajAt('walk_start', t); if (p.z >= 0.004) return Math.min(0.6, Math.max(0, t - 2 / 30)); }
    return Math.min(0.6, dur * 0.3);
  })();
  const gestureNames = [...motion.table.keys()].filter(n => motion.isLayer(n));

  // ---- contact tables: for each clip, when each foot is planted. From the clip's own marks when the motion file has
  // them (planted_frames, and contacts: heel and ball separately), else found by analysis (the ankle low and still in
  // the clip's own frame). Tables are 30 a second of the clip's time.
  function marksTable(name) {
    const mk = motion.marks(name), pf = mk.planted_frames, ct = mk.contacts;
    if (!pf || !runsOk(pf.left) || !runsOk(pf.right)) return null;
    const clip = motion.action(name).getClip(), dur = motion.durationOf(name);
    let keys = 0; for (const t of clip.tracks) keys = Math.max(keys, t.times.length);
    if (keys < 2 || !(dur > 0)) return null;
    const fps = (keys - 1) / dur, nF = keys - 1, loop = motion.table.get(name).loop, n = Math.max(2, Math.ceil(dur * 30) + 1);
    const fill = (runs) => {
      const on = new Uint8Array(keys);
      for (const [a, b] of runs) for (let f = a; f <= b && f - a <= keys; f++) { const k = loop ? f % nF : Math.min(f, nF); on[k] = 1; if (loop && k === 0) on[nF] = 1; }
      const tab = new Uint8Array(n);
      for (let i = 0; i < n; i++) tab[i] = on[Math.min(nF, Math.round(Math.min(dur, i / 30) * fps))];
      return tab;
    };
    const out = [];
    for (const [side, key] of [['left', 'L'], ['right', 'R']]) {
      const c = ct && ct[key] && runsOk(ct[key].heel) && runsOk(ct[key].ball) ? ct[key] : null;
      out.push({ any: fill(pf[side]), heel: c ? fill(c.heel) : null, ball: c ? fill(c.ball) : null });
    }
    return out;
  }
  // the probe: for the locomotion clips, each foot's heel (x, y, z) and the root's place in the clip's own frame at its
  // start, 30 a second; the planner reads where a clip lands a foot (joins, the walk onto a flight from standing)
  const probe = new Map();
  async function analyseContacts(yieldFn) {
    const mixer = motion.mixer;
    let t0 = performance.now();
    // (asked, not awaited, unless a breath is due: an await that waits for nothing would let the temple's own long work,
    // queued in the same task, run in the middle of a slice)
    const due = () => yieldFn && performance.now() - t0 > 8;
    const breathe = async () => { await yieldFn(); t0 = performance.now(); };
    st.marked = 0;
    for (const [name] of motion.table) {
      if (motion.isLayer(name)) continue;
      const fromMarks = marksTable(name);
      if (fromMarks) { legs.forEach((L, k) => L.table.set(name, fromMarks[k])); st.marked++; }
      const want = !fromMarks || LOCO.test(name);
      if (!want) continue;
      const a = motion.action(name), dur = motion.durationOf(name), rise = motion.riseOf(name);
      mixer.stopAllAction(); a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.play();
      const n = Math.max(2, Math.ceil(dur * 30) + 1), P = legs.map(() => new Float64Array(n * 3)), H = legs.map(() => new Float32Array(n * 3)), Rt = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const t = Math.min(dur, i / 30);
        a.time = t; mixer.update(0); inner.updateMatrixWorld(true);
        const tr = motion.trajAt(name, t);
        const c = Math.cos(tr.yaw), s = Math.sin(tr.yaw);
        const put = (arr, v) => { arr[i * 3] = v.x * c + v.z * s + tr.x; arr[i * 3 + 1] = v.y + tr.y; arr[i * 3 + 2] = -v.x * s + v.z * c + tr.z; };
        legs.forEach((L, k) => { put(P[k], worldPos(L.foot, _v)); put(H[k], _v.copy(L.heelLocal).applyMatrix4(L.foot.matrixWorld)); });
        Rt[i * 3] = tr.x; Rt[i * 3 + 1] = tr.yaw; Rt[i * 3 + 2] = tr.z;
        if ((i & 7) === 7 && due()) await breathe();
      }
      if (LOCO.test(name)) probe.set(name, { n, heel: H, root: Rt });
      if (!fromMarks) legs.forEach((L, k) => {
        const tab = new Uint8Array(n), p = P[k];
        // a foot is down where it is low over the floor it stands on (a clip that rises has two: 0 and its rise) and still
        for (let i = 0; i < n; i++) {
          const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), dt = (i1 - i0) / 30 || 1;
          const sp = Math.hypot(p[i1 * 3] - p[i0 * 3], p[i1 * 3 + 2] - p[i0 * 3 + 2]) / dt;
          const y = p[i * 3 + 1] - L.ankleY, floor = rise && Math.abs(y - rise) < Math.abs(y) ? rise : 0;
          tab[i] = y - floor < 0.03 && sp < 0.3 ? 1 : 0;
        }
        L.table.set(name, { any: tab, heel: null, ball: null });
      });
      if (due()) await breathe();
    }
    mixer.stopAllAction();
    for (const [n, r] of figureRest) { const b = bones.get(n); if (b) { b.quaternion.copy(r.q); b.position.copy(r.p); } }
  }
  /** Where a clip has a foot's heel at frame f (clip frame: x, y, z), and its root (x, z, yaw); null without a probe. */
  const heelAt = (name, k, f) => { const p = probe.get(name); if (!p) return null; const i = Math.max(0, Math.min(p.n - 1, Math.round(f))); return [p.heel[k][i * 3], p.heel[k][i * 3 + 1], p.heel[k][i * 3 + 2]]; };
  const rootAt = (name, f) => { const p = probe.get(name); if (!p) return null; const i = Math.max(0, Math.min(p.n - 1, Math.round(f))); return [p.root[i * 3], p.root[i * 3 + 2], p.root[i * 3 + 1]]; };
  /** The frames (30 a second) at which a foot comes down in a clip (its planted runs' starts after a lift). */
  function landings(name, k) {
    const L = legs[k], tab = L.table.get(name); if (!tab) return [];
    const on = tab.heel || tab.any, out = [];
    for (let i = 1; i < on.length; i++) if (on[i] && !on[i - 1]) out.push(i);
    return out;
  }
  /** Per leg, from the clips playing now: planted (0..1, weighted) and which point of the sole carries her. */
  function contactOf(L) {
    let w = 0, c = 0, top = 0, piv = 'ankle', flat = false;
    for (const [name, a, ew] of motion.live()) {
      const tab = L.table.get(name); if (!tab) continue;
      const dur = motion.durationOf(name) || 1, n = tab.any.length;
      let t = a.time; if (motion.table.get(name).loop) t = ((t % dur) + dur) % dur;
      // (between two frames of its marks a foot is down only if it is down in both: half a frame early it would be held, still in flight, a centimetre and more behind its place)
      const u = t * 30, i = Math.max(0, Math.min(n - 1, Math.floor(u + 0.02))), k = Math.max(i, Math.min(n - 1, Math.ceil(u - 0.02))), on = (a) => a[i] & a[k];
      w += ew; c += ew * on(tab.any);
      if (ew > top) { top = ew; piv = tab.heel ? (on(tab.heel) ? 'heel' : on(tab.ball) ? 'ball' : 'heel') : 'ankle'; flat = tab.heel ? !!(on(tab.heel) && on(tab.ball)) : !!on(tab.any); }
    }
    L.contact = w > 0 ? c / w : 1;
    L.pivot = piv; L.flat = flat;
  }

  // ---- the visitor, and how she keeps her space
  const visitor = { x: 0, z: 0, y: 0, near: false, d: 99, ang: 0, r: 0.38 + 0.12, vx: 0, vz: 0, px: null, pz: null, speed: 0 };
  // an avoid circle that keeps BEHAVIOUR.space (her radius 0.45); on her way to somebody who called her, what her planned way leaves (spaceOn): never more than that, or the way she
  // has just planned counts as barred by him, and she sets out and stops, sets out and stops, a hand's breadth at a time
  const spaceR = () => (st.space ? st.space - 0.45 : Math.max(visitor.r, BEHAVIOUR.space - 0.45));
  /** On her way to a place with `near` (somebody called her: summon.js) she may pass the visitor as close as her planned way does,
   *  down to `near` metres, where there is no other way that is not long: she does not stop short of them on it.  (Her walk swings up to 0.3 m
   *  off its line: with less than that to spare she stopped behind him, set out and stopped again, for a minute.) */
  function spaceOn(path) {
    st.space = 0; const g = st.goal; if (!g || !g.near || !visitor.near) return; let m = BEHAVIOUR.space;
    for (let i = 1; i < path.length; i++) m = Math.min(m, segCircle(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], visitor.x, visitor.z));
    if (m < BEHAVIOUR.space) st.space = Math.max(g.near, m - 0.3);
  }
  function play(name, o = {}) {
    if (!motion.has(name)) return false;
    motion.play(name, o); note('play ' + name);
    st.clipStart.name = name; st.clipStart.yaw = st.yaw;
    return true;
  }
  const IDLES_FREE = ['idle_look', 'idle_lookaround', 'idle_shift', 'idle_hair'], IDLES_ATTENDING = ['idle_shift', 'idle_look', 'idle_hair'];
  const ARM_IDLES = ['greet', 'idle_hair'];          // (idles that lift an arm of hers)
  const ONE_SHOT_IDLE = /^(idle_look|idle_lookaround|idle_shift|idle_hair|greet)$/;
  function idleClip() { if (st.speaking) return motion.has('talk_a') ? (rnd() < 0.5 || !motion.has('talk_b') ? 'talk_a' : 'talk_b') : 'idle_breathe'; return 'idle_breathe'; }
  function toIdle(fade = 0.4) { st.soon = null; st.mode = 'idle'; st.idleT = 0; st.stepStart = null; st.flight = null; st.entry = null; st.cycle = null; st.yawK = 1; st.lead = null; play(idleClip(), { fade }); }
  /** The clip a turn by `delta` radians is made with, the angle it is played to (a half turn may go the other way round), and the scale of its own turn that takes. */
  function turnPick(delta) {
    const a = Math.abs(delta), small = delta > 0 ? 'turn_left_45' : 'turn_right_45'; let clip;
    if (a < 1.18 && motion.has(small)) clip = small;            // (an eighth of a turn has steps of its own, where the file has them)
    else if (a <= 2.36 || !motion.has('turn_180')) { clip = delta > 0 ? 'turn_left_90' : 'turn_right_90'; if (!motion.has(clip)) clip = delta > 0 ? 'turn_right_90' : 'turn_left_90'; }
    else {
      // the half turn goes one way only: a turn the other way is the quarter turn stretched, or, nearer a half turn,
      // the half turn taken round its own way (never a clip run against its own steps)
      const own = Math.sign(motion.yawOf('turn_180')) || 1, way = delta > 0 ? 'turn_left_90' : 'turn_right_90';
      clip = Math.sign(delta) === own || a > BEHAVIOUR.halfWay * D2R || !motion.has(way) ? 'turn_180' : way;
      if (clip === 'turn_180' && Math.sign(delta) !== own) delta += own * 2 * Math.PI;
    }
    return { clip, delta, k: clamp(delta / motion.yawOf(clip), 0.2, 1.8) };
  }
  /** Where a turn on the spot by `delta` takes her place, for she steps as she turns: [toward her left, ahead] of where and how she stood before it: the clip's own travel, and round the
   *  foot that carries her what its turning is scaled by (as payTurn does it). */
  function turnTakes(delta) {
    if (Math.abs(delta) < 0.45 || (!motion.has('turn_left_90') && !motion.has('turn_180'))) return [0, 0];
    const { clip, k } = turnPick(delta), w = aloneOf(clip), T = motion.durationOf(clip), n = Math.round(T * 30); if (!probe.has(clip)) return [0, 0];
    const P = { w, sum: w.reduce((a, x) => a + x[1] - x[0], 0) || 1, all: w.length ? (k - 1) * motion.yawOf(clip) : 0 }; let x = 0, z = 0, own = 0, more = 0, was = motion.trajAt(clip, 0);
    for (let i = 1; i <= n; i++) {
      const now = motion.trajAt(clip, i / 30), gx = now.x - was.x, gz = now.z - was.z, c0 = Math.cos(more), s0 = Math.sin(more); x += gx * c0 + gz * s0; z += -gx * s0 + gz * c0; own = now.yaw; was = now;
      const m = paid(P, i / 30), a = m - more; if (Math.abs(a) < 1e-6) { more = m; continue; }
      const f = legs[0].table.get(clip).any[i] ? 0 : 1, h = heelAt(clip, f, i), q = rootAt(clip, i), hx = h[0] - q[0], hz = h[2] - q[1], c = Math.cos(more), s = Math.sin(more), px = x + hx * c + hz * s, pz = z - hx * s + hz * c;
      const ca = Math.cos(a), sa = Math.sin(a), dx = x - px, dz = z - pz; x = px + dx * ca + dz * sa; z = pz - dx * sa + dz * ca; more = m;
    }
    void own; return [x, z];
  }
  /** Her way to a place, ending where she must stop so that after the turn she makes there she stands on the place itself (as near to that as there is room for on its floor, and as a flight of steps
   *  before it leaves her strides for). -> the way; st.aim: where it ends. */
  function aimed(path, p) {
    st.aim = null; if (!path || path.length < 2 || !planner.clearance) return path;
    const n = path.length, b = p.pos, near = !p.view && visitor.near && Math.hypot(visitor.x - b[0], visitor.z - b[1]) < 6, want = near ? Math.atan2(visitor.x - b[0], visitor.z - b[1]) : p.yaw; if (!Number.isFinite(want)) return path;
    const g0 = ground(b[0], b[1], b[2]); let e = [b[0], b[1]], best = null;
    for (let it = 0; it < 3; it++) { const a = path[n - 2], h = Math.atan2(e[0] - a[0], e[1] - a[1]), [x, z] = turnTakes(wrapAngle(want - h)), c = Math.cos(h), s = Math.sin(h); e = [b[0] - x * c - z * s, b[1] + x * s - z * c]; }
    if (Math.hypot(e[0] - b[0], e[1] - b[1]) < 0.02) return path;
    for (let k = 1; k > 0.1; k -= 0.15) {
      const q = [b[0] + (e[0] - b[0]) * k, b[1] + (e[1] - b[1]) * k]; let ok = planner.clearance(b.length > 2 ? [...q, b[2]] : q) >= 0;
      for (const [x, z] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) if (ok && Math.abs(ground(q[0] + x, q[1] + z, g0) - g0) > 0.02) ok = false;
      if (!ok) continue;
      const way = path.slice(0, n - 1).concat([b.length > 2 ? [...q, b[2]] : q]), a = way[n - 2]; if (Math.hypot(q[0] - a[0], q[1] - a[1]) < 0.3) continue;
      const E = edgesOf(way), last = E[E.length - 1], S = last && STAIRS[last.h > 0 ? 'up' : 'down']; if (S && last.dGoal - S.beyond < STOP * 0.8) continue;
      best = way; st.aim = q; break;
    }
    return best || path;
  }
  /** Turn by `delta` radians (+ toward her left) with the turn clips (they step, pivoting on the ball of one foot);
   *  small turns are blended. Her eyes, then her head, then her chest lead the turn before her feet (BEHAVIOUR.leadS).
   *  Returns true if a turn runs. */
  function turnBy(delta, then) {
    const a = Math.abs(delta);
    st.after = then || null;
    if (a < 0.08) { st.after = null; if (then) then(); return false; }
    if (a < 0.45 || (!motion.has('turn_left_90') && !motion.has('turn_180'))) { st.mode = 'blendturn'; st.turnTo = wrapAngle(st.yaw + delta); note('blend turn ' + (delta / D2R).toFixed(0)); return true; }
    const pick = turnPick(delta); delta = pick.delta;
    st.turnTo = wrapAngle(st.yaw + delta); st.turnClip = pick.clip; st.turnK = pick.k;
    beginLead(st.turnTo, 'turn', delta);
    st.mode = 'lead'; st.leadT = 0; st.over = null;
    return true;
  }
  /** The lead: eyes, head and chest toward the new heading before the feet (attention takes the point as its target). */
  function beginLead(yaw, why, delta = wrapAngle(yaw - st.yaw)) {
    st.lead = { yaw, why, left: delta, last: st.yaw, x: 0, z: 0 };
    st.leadLog = { why, t0: st.timer, eyes: null, head: null, chest: null, feet: null };
  }
  function startTurnClip() {
    const clip = st.turnClip;
    st.mode = 'turn'; st.yawK = st.turnK; st.turnDebt = 0; planPay(clip, st.turnK);
    play(clip, { fade: 0.25 });
  }
  /** The moments of a clip in which one foot alone carries her, longest shares first in time: [from, to] in seconds (its contact tables). */
  const alone = new Map();
  function aloneOf(name) {
    let w = alone.get(name); if (w) return w; w = []; const a = legs[0].table.get(name), b = legs[1].table.get(name); if (!a || !b) return w;
    const n = Math.min(a.any.length, b.any.length); let s = -1;
    for (let i = 0; i <= n; i++) { const one = i < n && a.any[i] + b.any[i] === 1; if (one && s < 0) s = i; if (!one && s >= 0) { if (i - s >= 5) w.push([Math.max(0, s - 1) / 30, i / 30]); s = -1; } }
    alone.set(name, w); return w;
  }
  /** What a turn or a curve played at another angle than its own is short of (or has too much), laid out beforehand over the steps of its clip: each step takes its share, grown and faded
   *  within the time its foot is in the air, so that her body never starts or stops turning from one frame to the next. */
  function planPay(name, k) { const w = aloneOf(name), sum = w.reduce((a, x) => a + x[1] - x[0], 0); st.pay = k !== 1 && sum > 0.1 ? { name, w, sum, all: (k - 1) * motion.yawOf(name), done: 0 } : null; }
  function paid(P, t) { let x = 0; for (const [a, b] of P.w) x += (b - a) / P.sum * smooth((t - a) / (b - a)); return x * P.all; }
  function headingTo(p) { return Math.atan2(p[0] - st.x, p[1] - st.z); }
  // raised platforms (a dais) round her places: a trip that neither starts nor ends on one goes round it rather than
  // over its corner, up a step and down again
  const platforms = [];
  for (const p of places) {
    const g0 = ground(p.pos[0], p.pos[1], p.pos[2]); let R0 = 0, n = 0, low = Infinity;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2; let r = 0, prev = g0, g = g0;
      for (let q = 0.05; q <= 3; q += 0.05) { g = ground(p.pos[0] + Math.sin(a) * q, p.pos[1] + Math.cos(a) * q, prev); if (g < prev - BEHAVIOUR.edgeMin) { r = q; low = Math.min(low, g); } prev = g; }
      if (r) { n++; R0 = Math.max(R0, r); }
    }
    if (n >= 12) platforms.push({ x: p.pos[0], z: p.pos[1], r: Math.max(0.05, R0 - 0.45 + BEHAVIOUR.platformGap), low });
  }
  const platformAvoid = (from, to) => platforms.filter(c => ground(from[0], from[1]) < c.low + 0.05 && ground(to[0], to[1], to[2]) < c.low + 0.05 && Math.hypot(from[0] - c.x, from[1] - c.z) > c.r + 0.45);
  /** Plan with the platforms kept off where there is a way round them. */
  function planWay(to, avoid) {
    const from = [st.x, st.z], pf = platformAvoid(from, to);
    const over = planner.plan(from, to, { avoid }), steps = over ? edgesOf(over).length : 0;
    // (the floor of a place knows every low step in it, not only those round her own spots: round the step before a bed, not up and down it at each corner)
    if (steps && planner.levels && Math.abs(ground(from[0], from[1], st.y) - ground(to[0], to[1], to[2] ?? st.y)) < 0.06) { const flat = planner.plan(from, to, { avoid, level: true }); if (flat && !edgesOf(flat).length && pathLength(flat) < pathLength(over) + BEHAVIOUR.platformDetour * steps) return flat; }
    if (!pf.length || (over && !steps)) return over;
    const round = planner.plan(from, to, { avoid: avoid.concat(pf) });
    return round && (!over || pathLength(round) < pathLength(over) + BEHAVIOUR.platformDetour * steps) ? round : over;
  }
  const visitorAvoid = (r) => (visitor.near ? [{ x: visitor.x, z: visitor.z, r }] : []);
  function planTo(pos, { avoidVisitor = true } = {}) {
    // keep her personal space when there is room for it, else at least pass the visitor
    if (!avoidVisitor) return planWay(pos, []);
    return planWay(pos, visitorAvoid(spaceR())) || (visitor.near ? planWay(pos, visitorAvoid(visitor.r)) : null);
  }
  function setPath(path) { st.soon = null; spaceOn(path); st.path = path; st.seg = 0; st.edges = edgesOf(path); st.hold = null; st.flights = flightsOf(st.edges); mouthOf(path); }
  /** Where her way bends close before a long stair she stops, turns to the stair and sets out from there: the bend leaves no room for whole strides, and a flight is walked straight. */
  function mouthOf(path) {
    const fl = st.flights[0]; if (!fl || fl.n <= LONG) return;
    const end = fl.edges[fl.n - 1], yaw = Math.atan2(end.x - fl.first.x, end.z - fl.first.z); let left = 0, i = path.length - 1;
    for (; i > 0; i--) { const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); if (left + d > fl.first.dGoal + 0.02) break; left += d; }
    if (i < 2) return;                                      // (she stands before it already)
    const a = path[i - 1], to = Math.hypot(a[0] - fl.first.x, a[1] - fl.first.z); let j = i - 2, b = path[j]; while (j > 0 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.8) b = path[--j];          // (the way she comes, not a last hand's breadth of it)
    if (to < MOUTH && Math.abs(wrapAngle(yaw - Math.atan2(a[0] - b[0], a[1] - b[1]))) / D2R > 2 * BEHAVIOUR.flightDeg) st.hold = { kind: 'flight', dGoal: fl.first.dGoal + to };
  }
  /** Standing before a long stair: in small steps to where walk_start leads onto it with her own stride, turned to it, and off. */
  function squareUp() {
    const fl = nextFlight(); st.hold = null; if (!fl) { depart(); return; }
    const e = fl.edges[fl.n - 1], yaw = Math.atan2(e.x - fl.first.x, e.z - fl.first.z), ux = Math.sin(yaw), uz = Math.cos(yaw), dx = fl.first.x - st.x, dz = fl.first.z - st.z, on = dx * ux + dz * uz - joinAt(fl), off = dx * uz - dz * ux;
    note('before a long stair, ' + (on + joinAt(fl)).toFixed(2) + ' m from its first step: turns to it');
    turnBy(wrapAngle(yaw - st.yaw), () => {
      const vx = ux * on + uz * off, vz = uz * on - ux * off, d = Math.hypot(vx, vz), k = Math.min(1, 0.55 / (d || 1)); st.seg = Math.max(st.seg, st.path ? st.path.findIndex((p) => (p[0] - fl.first.x) * ux + (p[1] - fl.first.z) * uz > 0) - 1 : 0);
      if (d < 0.08 || (planner && planner.clearance([st.x + vx * k, st.z + vz * k]) < -0.05)) { depart(); return; }
      st.shuffle = { vx: vx * k, vz: vz * k, t: 0, dur: 1.1, moved: 0, back: 'idle', side: true, then: () => (st.path ? depart() : toIdle()) }; st.mode = 'shuffle'; st.rs.done = 0; st.rs.wait = 1;
    });
  }
  function goTo(id, why = 'wander') {
    const p = places.find(q => q.id === id);
    if (!p || !planner) return false;
    st.pendingGo = null; st.called = null;
    if (st.sit) { standUp(() => { if (!goTo(id, why)) toIdle(); }); return true; }
    // a visitor crossing her direct way as she sets off: she waits a moment for them (BEHAVIOUR.crossWaitS) rather
    // than take the long way round at once
    const direct = planTo(p.pos, { avoidVisitor: false });
    const moving = visitor.near && visitor.speed > 0.3;
    let path = planTo(p.pos);
    if (direct && moving && why !== 'cross' && (!path || pathLength(path) > pathLength(direct) + 0.6) && planner.blocked(direct, 0, [st.x, st.z], 6, visitorAvoid(spaceR()))) {
      st.pendingGo = { id, why, until: st.timer + BEHAVIOUR.crossWaitS };
      note('waits for the visitor to cross (' + id + ')');
      return true;
    }
    if (!path) { note('no path to ' + id); return false; }
    // a new trip is a new decision: a wait for an earlier one is over (else her next stop would wait for that goal)
    st.goal = p; path = aimed(path, p); setPath(path); st.why = why; st.blocked = 0; st.detourTries = 0; st.waitFor = null;
    if (why !== 'resume') st.arriveRetry = 0;
    note('go ' + id + ' (' + pathLength(path).toFixed(1) + ' m, ' + (path.length - 2) + ' turns' + (st.edges.length ? ', ' + st.edges.length + ' steps' : '') + (st.flights.length ? ', ' + st.flights.length + ' flight' + (st.flights.length > 1 ? 's' : '') : '') + ')');
    if (pathLength(path) < 0.3) { arrive(); return true; }
    // (toward the way she will really take: a first corner within 0.6 m is cut by advanceSeg as she sets off, so she does
    // not turn to it first, unless cutting it would bring her into the visitor's space)
    const cut = path.length > 2 && Math.hypot(path[1][0] - st.x, path[1][1] - st.z) < 0.6 && !planner.blocked([[st.x, st.z], path[2]], 0, [st.x, st.z], 6, visitorAvoid(spaceR()));
    const d = wrapAngle(headingTo(path[cut ? 2 : 1]) - st.yaw);
    if (Math.abs(d) > 0.6) turnBy(d, depart); else depart();
    return true;
  }
  /** Leave a standing pose along the path: into a flight that begins close ahead, a step clip if an edge is right
   *  ahead, else the walk (shortened if near). */
  function depart() {
    if (st.called) { tripOver(); return; }
    if (!st.path) { toIdle(); return; }
    const fl = nextFlight();
    const e = nextEdge();
    if (!fl && e && !e.chain && stepClipFor(e) && distTo(e) - edgeZOf(stepClipFor(e)) < 0.22) { beginStep(e); return; }
    startWalk();
  }
  function startWalk() {
    if (!st.path) { toIdle(); return; }
    st.mode = 'start'; st.warp = 1; motion.warp = warpTo = 1; st.join = null;
    // straight out of a turn her weight is already moving: walk_start from its first step (its first frames shift the
    // weight from standing, which the turn has done)
    // (and from standing too: walk_start's first half second shifts the weight with the hips still; the cross-fade
    // into it does that, and she is under way at once)
    const at = motion.has('walk_start') ? startAt : 0;
    st.fromTurn = false;
    const START0 = START - (at ? Math.hypot(motion.trajAt('walk_start', at).x, motion.trajAt('walk_start', at).z) : 0);
    // a flight close ahead (she stands on a dais): walk_start into the flight's first clip at the right foot's landing,
    // walk_start's travel scaled so that foot lands where the stairs clip has it
    const fl = nextFlight();
    if (fl && motion.has('walk_start')) {
      const S = STAIRS[fl.dir], D = toFlight(fl), k = fl.k;
      if (D < START0 + S.ein * BEHAVIOUR.inScale[0]) {
        const j = joinStartToFlight(S, D, k, at);
        if (j) {
          st.join = j;
          note('start into the flight ' + D.toFixed(2) + ' m ahead: walk_start ' + j.ts.toFixed(2) + ' to frame ' + j.fS + ', ' + S.cin + ' from frame ' + j.fI);
          play('walk_start', { fade: 0.25, travelScale: j.ts, at }); st.startScale = j.ts; return;
        }
      }
    }
    // a short way (to the goal, or to where she must stand before a step): walk_start and walk_stop both shortened
    // (a little longer too, up to 1.6 times, where a whole walk cycle does not fit between them)
    const a = toStop(), full = START0 + STOP;
    let ts = a < full ? clamp(a / full, 0.45, 1) : a < full + 14 * S_WALK && a > 0 ? share(a, START0, STOP, BEHAVIOUR.stopScale[0], STOP_MOST).t : 1;
    // a flight further on: the start's travel so that walk cycles, or the flight's first clip at once, fit after it
    if (fl && st.flightPlanFromStart !== false) {
      const D = toFlight(fl), S = STAIRS[fl.dir], left = D - S.ein;
      if (left - START0 < S_WALK * BEHAVIOUR.stride[0] * 0.5) ts = clamp(left / START0, 0.75, 1.3); else ts = left < START0 + 14 * S_WALK ? share(D, START0, S.ein, ...BEHAVIOUR.inScale).t : 1;
    }
    st.startScale = ts;
    if (!play('walk_start', { fade: 0.25, travelScale: ts, at })) { st.mode = 'walk'; playCycle('walk', 0); }
  }
  /** walk_start into a flight's _in clip, joined at the right foot's landing: the frames and walk_start's travel scale. */
  /** How far before a flight's first edge she stands to walk onto it with walk_start at its own travel. */
  function joinAt(fl) {
    const S = STAIRS[fl.dir], at = startAt * 30, ws = landings('walk_start', 1), ins = landings(S.cin, 1), fS = ws[ws.length - 1], hS = ws.length && heelAt('walk_start', 1, fS), hI = ins.length && heelAt(S.cin, 1, ins[0]); if (!hS || !hI) return 1.2;
    return (S.ein - hI[2]) * fl.k + hS[2] - rootAt('walk_start', at)[1] - (fl.dir === 'down' ? PAST : 0);
  }
  function joinStartToFlight(S, D, k, at = 0) {
    const ws = landings('walk_start', 1), ins = landings(S.cin, 1);
    if (!ws.length || !ins.length) return null;
    const fS = ws[ws.length - 1], fI = ins[0];
    const hS = heelAt('walk_start', 1, fS), rS = rootAt('walk_start', fS), r0 = rootAt('walk_start', at * 30), hI = heelAt(S.cin, 1, fI);
    if (!hS || !rS || !r0 || !hI || !(rS[1] - r0[1] > 0.1)) return null;
    // the right heel must land as far before the first edge as the _in clip has it (scaled to the tread); walk_start's
    // travel from `at` to its landing is scaled, the heel's place against the root is the pose's own
    // (the _in clip's own share of it, from that landing to the edge, may be played 0.85-1.2 times its tread scale too,
    // when walk_start alone would have to stretch or shrink more than a quarter)
    const tsOf = (kk) => (D - (S.ein - hI[2]) * kk - (hS[2] - rS[1])) / (rS[1] - r0[1]);
    let kIn = k, ts = tsOf(k);
    if (ts > 1.25 || ts < 0.8) {
      const goal = ts > 1.25 ? 1.25 : 0.8, kk = (D - (hS[2] - rS[1]) - goal * (rS[1] - r0[1])) / (S.ein - hI[2]);
      kIn = clamp(kk, k * BEHAVIOUR.inScale[0], k * BEHAVIOUR.inScale[1]); ts = tsOf(kIn);
    }
    if (!(ts >= 0.6 && ts <= 1.45)) { note('no join into the flight (walk_start ' + ts.toFixed(2) + ', the edge ' + D.toFixed(2) + ' m)'); return null; }
    return { ts, fS, fI, tS: fS / 30, tI: fI / 30, S, k: kIn };
  }
  function remaining() {
    if (!st.path) return 0;
    const p = st.path; let s = 0;
    const a = p[Math.min(st.seg + 1, p.length - 1)];
    s += Math.hypot(a[0] - st.x, a[1] - st.z);
    for (let i = st.seg + 1; i < p.length - 1; i++) s += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
    return s;
  }
  function advanceSeg() {
    const p = st.path;
    while (st.seg < p.length - 2) {
      const a = p[st.seg + 1], b = p[st.seg + 2];
      // past the corner (projected onto the next segment, or within 0.6 m of it)
      const ex = b[0] - a[0], ez = b[1] - a[1], L2 = (ex * ex + ez * ez) || 1, k = ((st.x - a[0]) * ex + (st.z - a[1]) * ez) / L2;
      // (beside that segment, not merely level with it: a way that curls round has segments abreast of one another)
      const beside = Math.abs((st.x - a[0]) * ez - (st.z - a[1]) * ex) / Math.sqrt(L2) < 0.9;
      if (Math.hypot(st.x - a[0], st.z - a[1]) < 0.6 || (k > 0 && beside)) st.seg++; else break;
    }
  }
  /** Metres beside the stretch of her way she is on. */
  function besideWay() {
    const p = st.path, a = p[st.seg], b = p[Math.min(st.seg + 1, p.length - 1)], ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez;
    const k = L2 > 1e-9 ? clamp(((st.x - a[0]) * ex + (st.z - a[1]) * ez) / L2, 0, 1) : 0;
    return Math.hypot(st.x - a[0] - ex * k, st.z - a[1] - ez * k);
  }
  function lookahead(L) {
    const p = st.path; let a = [st.x, st.z], left = L;
    for (let i = st.seg + 1; i < p.length; i++) {
      const b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d >= left) return [a[0] + (b[0] - a[0]) * left / d, a[1] + (b[1] - a[1]) * left / d];
      left -= d; a = b;
    }
    return p[p.length - 1];
  }
  // ---- steps on the way: changes of floor height along a path, kept as "metres before the goal" (so they stay true
  // as she walks and when the path is shortened at its start); each edge found to 2 mm by bisection
  const LONG = 8, MOUTH = 2.7, MOST = Math.max(LONG, groundOf.steps || 0);          // (a stair with more steps than a dais has: the place says so, places.js, walkGround)
  function edgesOf(path) {
    const out = [];
    if (!path || path.length < 2) return out;
    const total = pathLength(path), dS = 0.04;
    let s = 0, prev = ground(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / dS));
      for (let k = 1; k <= n; k++) {
        const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, g = ground(x, z, prev), h = g - prev;
        if (Math.abs(h) >= BEHAVIOUR.edgeMin && Math.abs(h) <= BEHAVIOUR.edgeMax && out.length < MOST) {
          let u0 = (k - 1) / n, u1 = k / n;
          for (let it = 0; it < 12; it++) { const um = (u0 + u1) / 2, gm = ground(a[0] + (b[0] - a[0]) * um, a[1] + (b[1] - a[1]) * um, prev); if (Math.abs(gm - prev) < Math.abs(h) / 2) u0 = um; else u1 = um; }
          const u = (u0 + u1) / 2;
          out.push({ dGoal: total - (s + L * u), h, x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u });
        }
        prev = g;
      }
      s += L;
    }
    return out;
  }
  const distTo = (e) => remaining() - e.dGoal;
  // (down a flight a heel must come past the edge it leaves: her clips set it down 2 cm behind it on a tread of theirs; they are laid this much further on)
  const PAST = 0.03, toFlight = (fl) => distTo(fl.first) + (fl.dir === 'down' ? PAST : 0);
  /** Edges in a row going the same way, each tread at most 0.6 m: a flight. Walked with the stairs clips when the motion
   *  has them, the flight has an even number of steps and its tread is within BEHAVIOUR.treadScale of theirs. */
  function flightsOf(edges) {
    const out = [];
    for (let i = 0; i < edges.length;) {
      const dir = edges[i].h > 0 ? 'up' : 'down'; let j = i + 1;
      while (j < edges.length && Math.sign(edges[j].h) === Math.sign(edges[i].h) && edges[j - 1].dGoal - edges[j].dGoal < 0.6) j++;
      const es = edges.slice(i, j), n = es.length, S = STAIRS[dir];
      const tread = n > 1 ? (es[0].dGoal - es[n - 1].dGoal) / (n - 1) : S ? S.tread : 0.3;
      const rise = es.reduce((a, e) => a + Math.abs(e.h), 0) / n;
      const k = S ? tread / S.tread : 1;
      const ok = !!S && n % 2 === 0 && (n === 2 || S.loop) && k >= BEHAVIOUR.treadScale[0] && k <= BEHAVIOUR.treadScale[1] && rise > 0.6 * S.rise && rise < 1.5 * S.rise;
      if (ok) { for (const e of es) e.chain = true; out.push({ dir, n, edges: es, first: es[0], tread, rise, k, riseScale: rise / S.rise }); }
      i = j;
    }
    return out;
  }
  // (a single step keeps the step clips: half a flight straight into the walk was built and measured, and whips the
  // trailing foot over the edge at 88-143 m/s2; no way between her places has a single step)
  function nextFlight() { const r = remaining(); for (const f of st.flights || []) if (!f.done && f.first.dGoal < r - 0.02) return f; return null; }
  function nextEdge() { const r = remaining(); for (const e of st.edges) if (!e.done && e.dGoal < r - 0.02) return e; return null; }
  const stepClipFor = (e) => (e.h > 0 ? STEP_CLIP.up : STEP_CLIP.down);
  /** Metres to where she must stand next: the goal, before a step (she takes it with its clip), or short of the visitor. */
  function toStop() {
    const r = remaining();
    let stopRem = 0; st.stopFor = 'goal'; st.edgeNext = null;
    if (st.hold && st.hold.dGoal > stopRem) { stopRem = st.hold.dGoal; st.stopFor = st.hold.kind; }
    const e = nextEdge();
    if (e && !e.chain && stepClipFor(e)) { const s = e.dGoal + edgeZOf(stepClipFor(e)); if (s > stopRem) { stopRem = s; st.stopFor = 'edge'; st.edgeNext = e; } }
    return r - stopRem;
  }
  function beginStep(e) {
    const clip = stepClipFor(e), ez = edgeZOf(clip), T = motion.travelOf(clip) || 0.35, d = distTo(e);
    // the clip's feet land where it wants the edge: its travel is scaled so that they land as far past the real edge
    let ts = clamp(d / ez, 0.75, 1.35);
    // when another step follows close behind (a dais of two), end this one where the next one wants to begin
    const i = st.edges.indexOf(e), nx = i >= 0 ? st.edges[i + 1] : null;
    if (nx && Math.sign(nx.h) === Math.sign(e.h) && e.dGoal - nx.dGoal < 0.9) ts = clamp((distTo(nx) - ez) / T, 0.75, 1.35);
    e.done = true;
    st.mode = 'step'; st.stepClip = clip; st.rise = 0; st.stepStart = { x: st.x, z: st.z, yaw: st.yaw, y: st.body, edgeZ: clamp(d, 0.05, 1), rise: motion.riseOf(clip) };
    st.stepsTaken++;
    note((e.h > 0 ? 'step up ' : 'step down ') + Math.abs(e.h).toFixed(2) + ' m, the edge ' + distTo(e).toFixed(2) + ' m ahead');
    play(clip, { fade: 0.2, travelScale: ts });
  }
  /** A flight with the stairs clips: _in (from a left heel strike, or joined from walk_start), the loop once for every
   *  two steps past the first two, _out (onto the floor at its end, ending on the walk's first frame). Her body's height
   *  is the clips' own (handed over as dy) from the floor the flight starts on. */
  function beginFlight(fl, kIn, { at = 0, fade = 0.12, align = null } = {}) {
    const S = STAIRS[fl.dir];
    fl.done = true; for (const e of fl.edges) e.done = true;
    const loops = Math.max(0, fl.n / 2 - 1);
    const riseStep = (fl.dir === 'up' ? 1 : -1) * fl.rise;
    // her body: the floor the flight starts on plus the clips' height (their dy from here on); the clip's own height
    // where it is entered comes in over the cross-fade, as its pose does (the walk's hips are where its pose has them)
    st.mode = 'flight'; st.rise = 0; st.warp = 1; motion.warp = warpTo = 1;
    st.entry = { v: motion.trajAt(S.cin, at).y * fl.riseScale, t: 0, dur: Math.max(0.05, fade), from: st.body - st.y };
    st.stepStart = { x: st.x, z: st.z, yaw: st.yaw, y: st.y, rise: riseStep * fl.n, flight: true, levels: fl.n, riseStep };
    st.flight = { fl, S, part: 'in', loops, k: fl.k, kIn, wraps: 0, lastPhase: 0, outScale: fl.k };
    st.flightsWalked++;
    st.stepsTaken += fl.n;
    note('flight ' + fl.dir + ': ' + fl.n + ' steps of ' + fl.rise.toFixed(2) + ' m, tread ' + fl.tread.toFixed(2) + ' m, the first edge ' + distTo(fl.first).toFixed(2) + ' m ahead');
    play(S.cin, { fade, at, travelScale: kIn, riseScale: fl.riseScale });
    if (align) st.align = align;
  }
  /** The travel scale for the next two steps of a flight (cycle c: a loop cycle, or the _out clip after c cycles): the
   *  right foot steps over the edge of tread 2 + 2c, and the clip's own distance to it (S.e2) is scaled to the real one,
   *  so that a flight's feet do not drift off its treads step by step. */
  function cycleScale(F, c) {
    const e = F.fl.edges[1 + 2 * c], S = F.S;
    if (!e || !S.e2) return F.k;
    return clamp((distTo(e) + (F.fl.dir === 'down' ? PAST : 0)) / S.e2, F.k * BEHAVIOUR.treadScale[0], F.k * BEHAVIOUR.treadScale[1]);
  }
  function flightNext() {
    const F = st.flight, S = F.S;
    if (F.part === 'in' || (F.part === 'loop' && F.wraps >= F.loops)) {
      if (F.part === 'in' && F.loops > 0) { F.part = 'loop'; F.wraps = 0; F.lastPhase = 0; F.rise0 = st.rise; play(S.loop, { fade: 0.08, travelScale: cycleScale(F, 0), riseScale: F.fl.riseScale }); return; }
      // off the flight: the _out clip; when the goal is close after it, its travel a little longer (onto the floor)
      F.part = 'out';
      const after = remaining() - S.outTravel * F.k;
      const kEdge = cycleScale(F, F.loops);
      let k = kEdge;
      // (the goal close after the flight: the distance past both clips' own travel shared between them, the _out clip
      // and walk_stop each a little longer, rather than all of it on the stop)
      if (after < STOP * 2.2 && after > -0.2) { const r = remaining() / (S.outTravel * F.k + STOP); k = Math.max(kEdge, r > 1 ? clamp(F.k * Math.min(r, 1.25), F.k, 1.35) : F.k); }
      F.outScale = k;
      play(S.cout, { fade: 0.08, travelScale: k, riseScale: F.fl.riseScale });
      return;
    }
  }
  // ---- a long stair is not walked past somebody: asked to stop (a talk opened, the visitor on the steps before her) she brings the foot in the air down beside the one she stands on, stands there, and
  // goes on from the same step.  All of it about the foot that stands: her place and her body's height are wherever that foot, held on its step, has them in the pose of the moment.
  const REST_FADE = 0.4;
  /** (the foot in the air is not set down before the pose it goes to has all but come) */
  const inAir = (L) => { const r = L === legs[0] && st.flight && st.flight.rest; return !!r && (r.phase === 'halt' || r.phase === 'go') && r.t < REST_FADE - 0.02; };
  function haltOnStair(F, ph) {
    const S = F.S, dur = motion.durationOf(S.loop), was = F.lastPhase * dur, t = ph * dur, H = S.halt ?? (S.halt = restTime(S));
    if (!H || !(was < H && t >= H && t < H + 0.1) || !(st.attending || st.called || onStairAhead(2)) || !(legs[1].locked && legs[1].contact > 0.5)) return false;
    note('stops on the stair' + (st.attending ? ': the visitor stepped up' : st.called ? '' : ': the visitor is in the way'));
    F.rest = { phase: 'halt', t: 0, free: 0, scale: (motion.action(S.loop).userData || {}).travelScale || F.k, e: footOff(legs[1]), floor: 0, y: null }; F.lastPhase = ph;
    { const r = F.rest, R = legs[1]; r.floor = Math.max(ground(R.ballA.x, R.ballA.z), ground(R.anim.x, R.anim.z)); if (st.entry) { st.rise += st.entry.v; st.entry = null; } r.y = { x: st.body - r.floor, v: st.bodyV }; }
    play(idleClip(), { fade: REST_FADE }); return true;
  }
  /** The moment of the loop at which she can stop and be taken up again: the left foot has just left its step, the right one carries her. */
  function restTime(S) { const tab = legs[0].table.get(S.loop); if (!tab) return 0; let f = 1; while (f < tab.any.length && tab.any[f]) f++; return f < tab.any.length ? f / 30 + 0.03 : 0; }
  /** Her height over the stair's foot at a moment of the loop, by the count of the steps. */
  const riseIn = (F, t) => F.rise0 + (motion.trajAt(F.S.loop, t).y - motion.trajAt(F.S.loop, 0).y) * F.fl.riseScale;
  const footOff = (L) => ({ x: L.target.x - L.anim.x, y: L.target.y - L.anim.y, z: L.target.z - L.anim.z });
  /** Somebody on the steps before her, within `far` metres. */
  function onStairAhead(far) {
    if (!visitor.near) return false; const s = Math.sin(st.yaw), c = Math.cos(st.yaw), dx = visitor.x - st.x, dz = visitor.z - st.z, on = dx * s + dz * c;
    return on > -0.1 && on < far && Math.abs(dx * c - dz * s) < 0.75;
  }
  /** -> true: the loop goes on already */
  function restOnStair(F, dt) {
    const r = F.rest, R = legs[1], S = F.S; r.t += dt;
    if (r.phase !== 'stand') {
      // (what the held foot was off its clip's place when this began goes out softly)
      const e = footOff(R), k = 1 - smooth(Math.min(1, r.t / 0.3)); if (R.locked) { st.x += e.x - r.e.x * k; st.z += e.z - r.e.z * k; }
    }
    if (r.phase === 'halt') { follow(r.y, 0, 9, dt); st.rise = r.floor + r.y.x - st.stepStart.y; }          // (her body to the height it has standing on that step)
    if (r.phase === 'halt') { if (r.t > 0.6 && legs.every(L => L.locked && L.contact > 0.5)) { r.phase = 'stand'; r.t = 0; } return false; }
    if (r.phase === 'go') { const a = motion.action(S.loop); a.timeScale = 0.6 + 0.4 * smooth(Math.min(1, r.t / REST_FADE)); st.rise = riseIn(F, a.time); if (r.t >= REST_FADE) F.rest = null; return true; }
    idleLife(dt);
    r.free = st.attending || st.speaking || onStairAhead(2.3) ? 0 : r.free + dt;
    if (r.free < 1 || st.rs.leg || motion.layerState.name) return false;
    note('goes on over the stair'); r.phase = 'go'; r.t = 0; r.e = footOff(R); F.off = true; F.lastPhase = S.halt / motion.durationOf(S.loop); st.rise = riseIn(F, S.halt); st.entry = { from: st.body - st.stepStart.y - st.rise, v: 0, t: 0, dur: REST_FADE };
    play(S.loop, { fade: REST_FADE, at: S.halt, timeScale: 0.6, travelScale: r.scale, riseScale: F.fl.riseScale }); return false;
  }
  function endFlight() {
    const F = st.flight;
    st.body = st.stepStart.y + st.rise + (st.entry ? st.entry.v : 0); st.bodyV = 0; st.rise = 0; st.stepStart = null; st.flight = null; st.entry = null;
    note('off the flight' + (F ? ' (' + F.fl.dir + ')' : ''));
    advanceSeg();
    // the _out clip ends on the walk's first frame: a left heel strike
    st.mode = 'walk'; st.cycle = null;
    if (!heelStrike(true)) playCycle(st.cycle || 'walk', 0);
  }
  /** Asked to stop in the middle of a stride (his Stop, a talk opened, a visitor in her way). A stop begins where a heel comes down: walk_stop on the left, walk_stop_r on the right. A heel that came down
   *  a moment ago (0.45 s; a step takes 0.6) is taken up where it is; else she goes on to the next one, if there is `room` (m) for that, and stops there, short. Begun anywhere between, the legs change places as the clips
   *  hand over: a foot went 10 to 17 cm in one frame, or her hips sank as much. False: nothing of the kind can be done here (no such clip, a step ahead), she stops at once. */
  function stopSoon(room) {
    const name = motion.current, a = motion.action(name); st.soon = null;
    if (!a || !motion.has('walk_stop') || !motion.has('walk_stop_r') || !motion.has(name)) return false;
    const dur = motion.durationOf(name), loop = motion.table.get(name).loop, t = loop ? a.time % dur : a.time, near = loop ? [-dur, 0, dur] : [0]; let last = null, next = null;
    for (const [k, clip] of [[0, 'walk_stop'], [1, 'walk_stop_r']]) for (const f of heelsDown(name, k)) for (const o of near) {
      const at = f / 30 + o; if (at <= t + 1e-6) { if (!last || at > last.at) last = { at, clip }; } else if (!next || at < next.at) next = { at, clip };
    }
    const v = Math.max(0.2, Math.hypot(st.vel.x, st.vel.z)), least = STOP * 0.35, since = last ? t - last.at : Infinity, wait = next ? next.at - t : Infinity, e = nextEdge(), p0 = motion.trajAt(name, t), p1 = next && !loop ? motion.trajAt(name, next.at) : null, on = p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) * ((a.userData || {}).travelScale || 1) : wait * v, fl = nextFlight();
    const free = Math.min(room, remaining(), e ? distTo(e) - 0.3 : Infinity, fl ? distTo(fl.first) - 0.3 : Infinity);
    if (since <= 0.45 || wait <= 0.05 || on + least > free) {
      const c = since <= 0.45 || (wait > 0.05 && since < wait) ? last : next; if (!c) return false;
      const at = c === last ? since : 0;
      stopWalk(true, shortStop(c.clip, at, free, 0), c.clip, at); return true;
    }
    st.soon = { name, clip: next.clip, at: next.at, dur, t, free: free - on, on }; return true;
  }
  /** How long a stop asked for is played (the share of its own travel): from `at` seconds in, with `free` metres before her and `on` metres gone since she was asked. */
  function shortStop(clip, at, free, on) {
    const p = motion.trajAt(clip, at), left = Math.max(0.1, motion.travelOf(clip) - Math.hypot(p.x, p.z)), [late, fresh] = BEHAVIOUR.stopLeast;
    return Math.min(clamp((BEHAVIOUR.stopWithin[0] - on) / left, at < 0.1 ? fresh : late, 1), clamp(free / left, late, 1));
  }
  /** The moments (frames, 30 a second) a heel comes down in a clip, one that ends on it included. */
  function heelsDown(name, k) {
    const h = st.heels || (st.heels = {}), key = name + k; if (h[key]) return h[key];
    const out = landings(name, k), n = Math.round(motion.durationOf(name) * 30); if (motion.table.get(name).loop) { const tab = legs[k].table.get(name), on = tab && (tab.heel || tab.any); if (on && on[0] && !on[n - 1] && !out.includes(n)) out.push(0); }
    else if (k === 0 && /^walk_(b|c|turn_\w+)$/.test(name) && !out.includes(0)) out.push(0);      // (a cycle played once begins where the left heel comes down)
    return h[key] = out;
  }
  function stopWalk(short = false, ts = null, clip = 'walk_stop', from = null) {
    const rem = toStop(); st.soon = null;
    if (ts === null) ts = short ? 0.35 : clamp(rem / (STOP || 0.35), 0.4, 2);
    st.stopClip = clip; st.mode = 'stop'; st.stopReason = short ? 'short' : st.stopFor; st.stopEdge = short ? null : st.edgeNext; st.stopScale = ts; st.arrived = false;
    const cur = st.cycle && motion.action(st.cycle);
    const at = from !== null ? from : cur && motion.table.get(st.cycle).loop ? Math.min(cur.time % motion.durationOf(st.cycle), 0.1) : 0;
    st.cycle = null; st.yawK = 1; st.beside = from !== null ? { x: 0, v: 0 } : null;
    if (!play(clip, { fade: from === null ? 0.14 : 0.2, at, travelScale: ts })) toIdle(0.3);
    st.stops++;
  }
  /** Play a walk cycle clip (walk, walk_b, or a curve) from time `at` (seconds past its start, at a heel strike). */
  function playCycle(name, at = 0, o = {}) {
    if (!motion.has(name)) name = 'walk';
    const loop = motion.table.get(name).loop;
    st.cycle = name; st.lastPhase = 0;
    st.yawK = o.yawScale || 1; st.turnDebt = 0; planPay(name, loop ? 1 : st.yawK);
    if (motion.current === name && loop) return;
    play(name, { fade: 0.12, at, travelScale: loop ? 1 : (o.travelScale || 1) });
  }
  /** A flight is walked straight, whatever her way does: off its line by more than flightDeg she does not begin it but
   *  stops, turns to it and sets off again. */
  function offFlight(fl) {
    const end = fl.edges[fl.n - 1], a = Math.abs(wrapAngle((fl.n > LONG ? Math.atan2(end.x - fl.first.x, end.z - fl.first.z) : headingTo([fl.first.x, fl.first.z])) - st.yaw)) / D2R;          // (a long stair: along the whole of it)
    if (a <= BEHAVIOUR.flightDeg || !st.goal || distTo(fl.first) < 0.5) return false;
    note('not facing the flight (' + a.toFixed(0) + ' deg): stops and turns to it'); stopWalk(true); if (fl.n > LONG) st.stopReason = 'flight';
    return true;
  }
  /** How `d` metres are shared among a start (its own travel `a`, 0: she is walking), whole cycles and what ends them (its own travel `b`, scaled within lo..hi): each a little shorter, or a very
   *  little longer, than its own, whichever is least felt. -> { n cycles, w their stride, t the start's scale, e the end's scale, err metres left over }. */
  function share(d, a, b, lo, hi) {
    const [wl, wh] = BEHAVIOUR.stride; let best = null;
    for (let n = 0; n <= 14; n++) {
      const over = d - a - n * S_WALK - b, k = over > 0 ? [4, 12, 4] : [1, 1, 1], wm = n === 1 ? wl - 0.08 : wl, [tl, th] = !a ? [1, 1] : n ? BEHAVIOUR.startScale : [0.6, 1.6], eh = Math.min(hi, n ? 1.2 : hi), el = n ? Math.max(lo, 0.8) : lo;
      let t = 1, w = 1, e = 1, left = over;
      for (let i = 0; i < 4 && Math.abs(left) > 1e-4; i++) {          // (what one of them cannot take, the others do)
        const A = a && (left > 0 ? t < th : t > tl) ? a * a / k[0] : 0, W = n && (left > 0 ? w < wh : w > wm) ? n * S_WALK * S_WALK / k[1] : 0, E = (left > 0 ? e < eh : e > el) ? b * b / k[2] : 0, q = A + W + E;
        if (!q) break; const m = left / q;
        if (A) t = clamp(t + m * a / k[0], tl, th); if (W) w = clamp(w + m * S_WALK / k[1], wm, wh); if (E) e = clamp(e + m * b / k[2], el, eh);
        left = d - a * t - n * S_WALK * w - b * e;
      }
      // (no way within those: a stride stretched after all, up to a fifth, rather than a stop beside the place)
      let far = 0; if (n && Math.abs(left) > 0.01) { const q = clamp(w + left / (n * S_WALK), wm - 0.06, 1.2); far = q - w; left -= n * S_WALK * far; w = q; }
      const J = 25 * n * far * far + k[0] * (t - 1) ** 2 + n * k[1] * (w - 1) ** 2 + k[2] * (e - 1) ** 2 + (left > 0 ? 30 : 60) * Math.abs(left);         // (short of it rather than past it: what she stops for may be a step)
      if (!best || J < best.J - 1e-9) best = { J, n, w, t, e, err: left };
      if (over < -0.6 * S_WALK && n > 1 && best.n < n) break;
    }
    return best;
  }
  /** At a left heel strike (walk frame 0; walk_stop, the curves and stairs_*_in start from here): stop, begin a flight,
   *  or share what is left among whole cycles by a stride change; and pick the next cycle (a curve for a bend). Returns
   *  true if something other than a walk cycle was begun. `fromClip`: the clip that ended here was not the walk loop. */
  function heelStrike(fromClip = false) {
    crossedYet();
    // well beside her way (a bend she could not follow): never on and on beside it, looking for it; she stops and
    // plans again from where she is ("not at" in arrive), as she does when she was stopped short of a place
    if (st.path && st.goal && besideWay() > BEHAVIOUR.lostM) { note('off her way by ' + besideWay().toFixed(2) + ' m: stops and plans again'); stopWalk(true); return true; }
    const rem = toStop();
    const fl = nextFlight();
    const S = fl ? STAIRS[fl.dir] : null;
    // no clip for a step on the way: shorter strides (0.6 of the walk's) while she is on or near the steps, so that a
    // foot lands on every tread; the other cycles share what is left
    const slow = st.edges.some(e => !e.chain && !stepClipFor(e) && !e.done && distTo(e) > -0.4 && distTo(e) < S_WALK * 1.4);
    let ev, d, need, lo, hi;
    if (fl && (toFlight(fl) - S.ein * BEHAVIOUR.inScale[0]) < rem - STOP * BEHAVIOUR.stopScale[0]) { ev = 'flight'; d = toFlight(fl); need = S.ein; [lo, hi] = BEHAVIOUR.inScale; }
    else { ev = 'stop'; d = rem; need = STOP; [lo, hi] = BEHAVIOUR.stopScale; }
    note('heel strike: ' + d.toFixed(2) + ' m to ' + (ev === 'flight' ? 'the flight' : 'stop') + (slow ? ', on the steps' : ''));
    const now = d / need;
    if (ev === 'flight' && now < lo - 0.04 && fl.n > LONG && !fl.tried) { fl.tried = true; note('too close to a long stair (' + d.toFixed(2) + ' m)'); stopWalk(true); st.stopReason = 'flight'; return true; }
    if (ev === 'flight' && now < lo - 0.04) {
      // too close to meet the flight with its clips: its edges are taken one at a time with the step clips (or, without
      // them, shorter strides)
      fl.done = true; for (const e of fl.edges) e.chain = false;
      note('the flight is too close for its clips (' + d.toFixed(2) + ' m): steps one at a time');
      return heelStrike(fromClip);
    }
    if (now <= (ev === 'stop' ? 1.2 : hi)) {
      if (ev === 'flight') { if (!offFlight(fl)) beginFlight(fl, clamp(now, lo, hi)); return true; }
      stopWalk(false, clamp(now, 0.4, STOP_MOST)); return true;
    }
    // whole cycles to where the event begins, or the event now at its scale: whichever is least felt (share, above). On steps without clips: strides of 0.6-0.8, whichever ends nearest
    const left = d - need;
    let best = 0, bestW = 1;
    if (slow) {
      let bestErr = Infinity;
      for (let n = 1; n <= 12; n++) {
        const w = clamp(left / (n * S_WALK), 0.6, 0.8), err = Math.abs(left - n * S_WALK * w) + (w - 0.6) * 0.05;
        if (err < bestErr - 1e-6) { best = n; bestErr = err; bestW = w; }
        if (n * S_WALK * 0.6 > left + 0.5) break;
      }
      if (Math.max(0, d - need * hi) * 1.5 < bestErr) best = 0;
    } else { const q = share(d, 0, need, lo, ev === 'stop' ? STOP_MOST : hi); best = q.n; bestW = q.w; }
    if (!best) {
      if (ev === 'flight') { if (!offFlight(fl)) beginFlight(fl, clamp(now, lo, hi)); return true; }
      stopWalk(false, clamp(now, 0.4, STOP_MOST)); return true;
    }
    if (left > S_WALK * 14 && !slow) bestW = 1;        // (a very long way: her own stride)
    // (nobody's strides are all alike: two in a hundred longer or shorter while there is way enough to make it good)
    if (best > 2 && !slow) bestW = clamp(bestW * (1 + 0.04 * (rnd() - 0.5)), BEHAVIOUR.stride[0], 1.02);
    // (the stride changes over a tenth of a second, not in one frame; what that costs the cycle is put into its rest, so that the cycle is as long as planned)
    st.warp = bestW; { const T = motion.durationOf('walk') || 1; warpTo = clamp((bestW * T - WARP_T * motion.warp) / (T - WARP_T), 0.5, 1.4); }
    // the next cycle: a curve where her way bends (not in the last cycle before a flight: she meets it straight)
    let next = 'walk';
    const lastBefore = ev === 'flight' && best === 1;
    if (st.path && (CURVE.left || CURVE.right) && !lastBefore && !slow) {
      // the bend: the next corner of her way if it falls within this cycle (the heading after it), else the way a
      // cycle ahead
      // (the direction of the stretch of her way she will be on half a cycle on, against her heading)
      const p = st.path, P0 = lookahead(Math.min(S_WALK * bestW * 0.6, remaining()));
      let j = st.seg; for (let i = st.seg; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; const k = ((P0[0] - a[0]) * (b[0] - a[0]) + (P0[1] - a[1]) * (b[1] - a[1])) / (L * L); if (k >= -1e-6 && k <= 1 + 1e-6 && Math.abs((P0[0] - a[0]) * (b[1] - a[1]) - (P0[1] - a[1]) * (b[0] - a[0])) / L < 0.02) { j = i; break; } }
      // (a corner she comes to in this cycle: the stretch after it, the curve turning her across the cycle. A right angle walked in one
      // cycle begins 0.57 of it before the corner: further off than 1.1 the next heel strike is the nearer one. It was 1.4, and she cut corners by a metre)
      const ci = st.seg + 1;
      if (ci < p.length - 1 && Math.hypot(p[ci][0] - st.x, p[ci][1] - st.z) < S_WALK * bestW * 1.1) j = Math.max(j, ci);
      const segYaw = Math.atan2(p[j + 1][0] - p[j][0], p[j + 1][1] - p[j][1]);
      let err = wrapAngle(segYaw - st.yaw);
      if (Math.abs(err) < BEHAVIOUR.curveDeg * D2R) { const P = lookahead(Math.min(S_WALK * bestW + 0.35, remaining())); const e2 = wrapAngle(Math.atan2(P[0] - st.x, P[1] - st.z) - st.yaw); if (Math.abs(e2) > Math.abs(err)) err = e2; }
      const c = err > 0 ? CURVE.left : CURVE.right;
      if (c && Math.abs(err) >= BEHAVIOUR.curveDeg * D2R) {
        const k = clamp(err / curveYaw(c), 0.5, 1.3);
        beginLead(wrapAngle(st.yaw + err), 'curve');
        st.curves++; note('curve ' + (err / D2R).toFixed(0) + ' deg');
        playCycle(c, 0, { yawScale: k, travelScale: bestW });
        return false;
      }
    }
    if (motion.has('walk_c')) {
      // three strides of the same walk, none quite like another: any of them, never the same three times running
      const all = ['walk', 'walk_b', 'walk_c'].filter(n => motion.has(n)), h = st.cycles || (st.cycles = []), u = rnd();
      next = u < 0.4 ? all[0] : u < 0.7 ? all[1] : all[all.length - 1]; if (h[0] === next && h[1] === next) next = all[(all.indexOf(next) + 1) % all.length];
      h.unshift(next); h.length = Math.min(h.length, 2);
    } else if (motion.has('walk_b') && rnd() < 0.35) next = st.cycle === 'walk_b' ? 'walk' : 'walk_b';
    else next = 'walk';
    if (fromClip || next !== st.cycle) playCycle(next, 0);
    st.lead = st.lead && st.lead.why === 'curve' ? null : st.lead;
    return false;
  }
  const nearestPlace = (r) => { let best = null, bd = r; for (const p of places) { const d = Math.hypot(st.x - p.pos[0], st.z - p.pos[1]); if (d < bd) { bd = d; best = p; } } return best ? best.id : null; };
  function cancelTrip(why) {
    note(why);
    st.waitFor = null; st.path = null; st.goal = null; st.hold = null; st.edges = []; st.flights = [];
    st.place = nearestPlace(0.6);
    endErrand('ended', why);
    toIdle(); scheduleWander();
  }
  /** The walk was called off (standHere): nothing of it is kept, and she turns to the visitor, if they are near. */
  function tripOver() {
    const why = st.called; st.called = null; note(why); st.waitFor = st.pendingGo = st.resume = null; st.crossing = false; st.path = st.goal = st.hold = null; st.edges = []; st.flights = []; st.arriveRetry = 0; st.place = nearestPlace(0.6);
    endErrand('ended', why); scheduleWander(); if (!(visitor.near && visitor.d < 8 && turnBy(wrapAngle(Math.atan2(visitor.x - st.x, visitor.z - st.z) - st.yaw), () => toIdle()))) toIdle();
  }
  // ---- an errand: a walk she was asked for, or chose, in the middle of a talk. While it lasts neither the open panel nor the
  // visitor's nearness by itself stops her (st.attending is off); her personal space holds as ever: she goes round them, or waits.
  // It begins once she stands (not out of a flight or a turn), and is over when she is there, when the walk ends otherwise, or by time.
  function endErrand(state, why = null) {
    const e = st.errand; if (!e) return;
    st.errand = null; e.state = state; e.why = why; st.attending = st.focused || st.chat;
    note('errand ' + e.id + ': ' + state + (why ? ' (' + why + ')' : ''));
  }
  function errand(id) {
    if (st.errand) endErrand('ended', 'another errand');
    const e = { id, state: 'going', why: null, begun: false, until: st.timer + BEHAVIOUR.errandS };
    if (!planner || !places.some(p => p.id === id)) { e.state = 'ended'; e.why = 'no such place'; return e; }
    st.errand = e; st.glance = null; st.resume = null; st.pendingGo = null; mindErrand();
    return e;
  }
  function mindErrand() {
    const e = st.errand; if (!e) return;
    if (st.timer > e.until) { endErrand('ended', 'it took too long'); return; }
    const m = st.mode;
    if (!e.begun) {
      if (st.sit) { if (!st.sit.then) standUp(() => toIdle()); return; }
      if ((m !== 'idle' && m !== 'wait') || st.rs.leg) return;
      e.begun = true; st.waitFor = null; st.attending = false;
      if (!goTo(e.id, 'errand')) {
        const p = places.find(q => q.id === e.id), his = visitor.near && Math.hypot(visitor.x - p.pos[0], visitor.z - p.pos[1]) < BEHAVIOUR.space;
        endErrand('ended', his ? 'he stands there' : 'no way'); if (m === 'wait') cancelTrip('no way'); return;
      }
      if (st.errand && st.path) e.until = st.timer + Math.max(BEHAVIOUR.errandS, pathLength(st.path) * 1.4 + 20);
      return;
    }
    // (whatever else ended the walk: nothing of it is left)
    if (m === 'idle' && !st.goal && !st.pendingGo && !st.resume) endErrand('ended', 'the walk ended');
    else if (st.goal && st.goal.id !== e.id) endErrand('ended', 'another walk');
  }
  // ---- a look: her eyes, head and, if it is far round, her body go to a point for a few seconds, then back to whom she attends to
  function mindGlance() {
    const g = st.glance; if (!g) return false;
    if (st.timer > g.until) { st.glance = null; return false; }
    const d = wrapAngle(Math.atan2(g.x - st.x, g.z - st.z) - st.yaw);
    if (!g.turned && Math.abs(d) > BEHAVIOUR.glanceTurnDeg * D2R && !st.rs.leg) { g.turned = true; g.until += 1.5; turnBy(d, () => toIdle()); }
    return true;
  }
  function arrive() {
    if (st.called) { tripOver(); return; }
    const g = st.goal;
    st.path = null; st.goal = null; st.hold = null; st.edges = []; st.flights = [];
    if (g) {
      const err = Math.hypot(st.x - g.pos[0], st.z - g.pos[1]), er = st.errand && st.errand.id === g.id ? st.errand : null;
      if (err > BEHAVIOUR.arriveTol) {
        // not there (she was moved, or stopped short): no arrival is logged; she goes on, twice at most
        note('not at ' + g.id + ' (' + err.toFixed(2) + ' m off)');
        st.place = nearestPlace(0.6);
        if (st.arriveRetry++ < 2 && goTo(g.id, 'resume')) return;
        if (er) endErrand('ended', 'stopped short');
        toIdle(); scheduleWander(); return;
      }
      st.arriveRetry = 0;
      st.place = g.id;
      if (er) endErrand('there');
      const off = st.aim ? Math.hypot(st.x - st.aim[0], st.z - st.aim[1]) : err;       // (from where she meant to stop: the turn that follows brings her onto the place)
      st.arrivals.push({ id: g.id, err: off, t: st.timer });
      if (st.arrivals.length > 20) st.arrivals.shift();
      note('arrived ' + g.id + ' ' + off.toFixed(3) + ' m');
      scheduleWander();
      const toVisitor = !g.view && !(g.sit && canSit) && (st.attending || (visitor.near && visitor.d < 6));      // (a place to look at something together: at that first)
      const d = wrapAngle((toVisitor ? Math.atan2(visitor.x - st.x, visitor.z - st.z) : g.yaw) - st.yaw);
      if (g.sit && canSit) { turnBy(d, () => { toIdle(); sitAt(g); }); return; }
      if (!turnBy(d, () => toIdle())) toIdle();
    } else toIdle();
  }
  // ---- sitting (only for a figure whose manner says `sits`, and whose motion file has the three clips): a place with `sit: [x, z]` is one he sits down at. He walks to where he can stand
  // before it, turns his back to it, feels his way back to its edge (a shuffle), and lets himself down; whatever he does next, he first stands up and steps clear of it
  const canSit = !!manner.sits && ['sit_down', 'sit', 'stand_up'].every(n => motion.has(n));
  function sitAt(g) {
    const [x, z] = g.sit; note('sits down (' + g.id + ')');
    const n = g.steps || 1, back = (left, then) => { st.shuffle = { vx: (x - st.x) / left, vz: (z - st.z) / left, t: 0, dur: 1.2, moved: 0, back: 'idle', then: left > 1 ? () => back(left - 1, then) : then }; st.mode = 'shuffle'; st.rs.done = 0; st.rs.wait = 1; };      // (`steps`: both feet so many times; one long step back is a lunge)
    back(n, () => {
      const d = wrapAngle(g.yaw - st.yaw), dx = x - st.x, dz = z - st.z; st.yaw = Math.abs(d) < 0.12 ? st.yaw : g.yaw;
      st.align = { dx, dz, left: 0.8, dur: 0.8 }; st.sit = { place: g, phase: 'down', t: 0 }; st.mode = 'sit'; play('sit_down', { fade: 0.3 });
    });
  }
  /** Up from the seat and clear of it, then `then`. */
  function standUp(then = null) {
    const S = st.sit; if (!S) { if (then) then(); return; } S.then = then; if (S.phase === 'sat') { S.phase = 'up'; st.pose = null; motion.layerStop?.(0.2); play('stand_up', { fade: 0.25 }); note('stands up'); }
  }
  function sitting(dt) {
    const S = st.sit; S.t += dt;
    if (S.phase === 'down') { if (motion.finished('sit_down')) { S.phase = 'sat'; S.t = 0; st.pose = 'sit'; play('sit', { fade: 0.3 }); S.until = st.timer + 50 + rnd() * 60; if (S.then) standUp(S.then); } return; }
    if (S.phase === 'up') {
      if (!motion.finished('stand_up')) return; const g = S.place, then = S.then; st.sit = null; st.shuffle = { vx: g.pos[0] - st.x, vz: g.pos[1] - st.z, t: 0, dur: 1.1, moved: 0, back: 'idle', then }; play('idle_breathe', { fade: 0.35 }); st.mode = 'shuffle'; st.rs.done = 0; st.rs.wait = 1; return;
    }
    // sat: while nobody speaks with him he gets up again when his day says so
    if (st.attending || st.speaking || st.engaged || st.stay || !planner || st.timer < Math.max(S.until, st.wanderAt)) return;
    const id = st.lives ? st.lives({ place: st.place, d: visitor.near ? visitor.d : Infinity, t: st.timer }) : home.id; if (!id || id === st.place || !goTo(id, st.lives ? 'her day' : 'wander')) st.wanderAt = st.timer + 5;
  }
  const NOTICE_D = 7;                                   // metres: a visitor this near is noticed (turn and greet, once a visit)
  /** The visitor stands within her personal space, ahead of her: stop now.  (On her way to somebody who called her that space is what her planned way leaves, spaceOn():
   *  with the full one here she set off past him and stopped again a frame later, six times in fifteen seconds.) */
  const visitorTooClose = () => visitor.near && visitor.d < (st.space || BEHAVIOUR.space) + 0.1 && Math.abs(visitor.ang) < 1.1;
  /** Metres along her path to the point nearest the visitor, if the visitor stands on it within `ahead` m (else -1). */
  function visitorAlong(ahead, r) {
    const p = st.path; let a = [st.x, st.z], s = 0;
    for (let i = st.seg + 1; i < p.length && s < ahead; i++) {
      const b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
      const k = clamp(((visitor.x - a[0]) * (b[0] - a[0]) + (visitor.z - a[1]) * (b[1] - a[1])) / (L * L), 0, 1);
      const d = Math.hypot(a[0] + (b[0] - a[0]) * k - visitor.x, a[1] + (b[1] - a[1]) * k - visitor.z);
      if (d < r && s + L * k < ahead) return s + L * k;
      s += L; a = b;
    }
    return -1;
  }
  /** While walking: the visitor on her way. Go round if there is a way (twice a trip at most), else stop short of them
   *  (her personal space) and wait there, once, until the way is clear. A visitor who is moving (crossing) is given
   *  BEHAVIOUR.crossWaitS to clear before she goes round. Returns true if she stops. */
  /** A visitor crossing her way: seconds until they are off it (beyond r of its line, walking on as they walk), or
   *  Infinity if they are not crossing it. */
  function crossClearS(r) {
    if (visitor.speed < 0.3) return Infinity;
    const c = Math.cos(st.yaw), s = Math.sin(st.yaw);
    const off = (visitor.x - st.x) * c - (visitor.z - st.z) * s, vl = visitor.vx * c - visitor.vz * s;  // across her way (+ her left)
    if (Math.abs(vl) < 0.3) return Infinity;
    return Math.max(0, (r - off * Math.sign(vl)) / Math.abs(vl));
  }
  /** Stopping short for a visitor crossing her way: once they are off it (a metre off and walking on away, or no longer
   *  on it at all), she drops the stop and walks on. */
  function crossedYet() {
    if (!(st.crossing && st.hold && st.hold.kind === 'visitor')) return false;
    if (visitorAlong(4.5, spaceR() + 0.45 - 0.02) >= 0 && crossClearS(1) > 0) return false;
    st.hold = null; st.waitFor = null; st.crossing = false; note('the visitor has crossed: on she goes');
    return true;
  }
  function visitorOnWay(dt) {
    if (crossedYet()) return false;
    // (they walk along together, she behind him, and he goes ahead the same way: he is not in it.  When he stands she stops behind him as ever)
    if (st.goal && st.goal.along && visitor.vx * Math.sin(st.yaw) + visitor.vz * Math.cos(st.yaw) > 0.3) { if (st.hold && st.hold.kind === 'visitor') { st.hold = null; st.waitFor = null; } return false; }
    if (st.hold && st.hold.kind === 'visitor') return false;            // already stopping short of them
    const rr = spaceR() + 0.45 - 0.02;
    const along = visitorAlong(4.5, rr);
    if (along < 0) return false;
    // crossing: if they will be off her way before she reaches it, she walks on; else she stops short and waits for
    // them (up to BEHAVIOUR.crossWaitS, then the long way if there is one: see the wait)
    const crossing = crossClearS(rr) < Infinity;
    if (crossing) {
      const reach = Math.max(0, along - BEHAVIOUR.space) / Math.max(0.4, Math.hypot(st.vel.x, st.vel.z));
      if (crossClearS(rr) < reach) return false;
      note('wait: the visitor is crossing her way');
      st.waitFor = st.goal; st.crossing = true;
      const short = along - BEHAVIOUR.space;
      if (short < STOP * 0.6 + 0.05) { stopWalk(true); return true; }
      st.hold = { kind: 'visitor', dGoal: remaining() - short };
      return false;
    }
    if (st.detourTries < 2) {
      st.detourTries++;
      const p = planWay(st.goal.pos, visitorAvoid(spaceR()));
      const old = remaining();
      if (p && p.length > 1 && pathLength(p) < old * 2.2 + 3 && Math.abs(wrapAngle(Math.atan2(p[1][0] - st.x, p[1][1] - st.z) - st.yaw)) < 1.4) {
        setPath(aimed(p, st.goal)); st.detours++; note('detour round the visitor'); return false;
      }
    }
    note('wait: the visitor blocks the way');
    st.waitFor = st.goal;
    const short = along - BEHAVIOUR.space;
    if (short < STOP * 0.6 + 0.05) { stopWalk(true); return true; }
    st.hold = { kind: 'visitor', dGoal: remaining() - short };
    return false;
  }

  // ---- gestures: an upper-body one-shot over whatever the legs do (docs/FIGURE.md, "Behaviour")
  const gestureName = (n) => { const s = String(n || ''); return gestureNames.includes(s) ? s : gestureNames.includes('gesture_' + s) ? 'gesture_' + s : null; };
  const unknownLogged = new Set();
  const standingModes = /^(idle|wait|shuffle)$/;
  function gesture(name, { at = 0, why = 'asked' } = {}) {
    const g = gestureName(name);
    if (!g) { if (!unknownLogged.has(name)) { unknownLogged.add(name); log('figure: no gesture ' + JSON.stringify(String(name).slice(0, 40)) + ' (ignored)'); } return false; }
    if (at > 0) { st.pendingGesture = { g, t: st.timer + at, why }; return true; }
    const mk = motion.marks(g);
    if (!standingModes.test(st.mode) && !(mk.walking === true && /^(walk|start|stop)$/.test(st.mode))) { note('gesture ' + g + ' not now (' + st.mode + ')'); return false; }
    // one thing at a time for her arms: a gesture still playing is eased out first (stopped at once the arm would jump),
    // and her greeting, which moves the same arm, gives way (a gesture is added to what plays: on top of the greeting
    // the hand went 15 cm wide of the heart)
    const on = motion.layerState;
    if (on.name) { motion.layerStop(BEHAVIOUR.gestureCut); st.pendingGesture = { g, t: st.timer + Math.max(0.02, on.w * BEHAVIOUR.gestureCut), why }; return true; }
    // (and so does the hand she has at her hair: a gesture is asked for again until that arm is down. On top of it the hand went 9 cm into her)
    const busy = ARM_IDLES.find(c => motion.current === c || motion.weight(c) > 0.04);
    if (busy) { if (motion.current === busy) play(idleClip(), { fade: busy === 'greet' ? 0.35 : 0.5 }); st.pendingGesture = { g, t: st.timer + (busy === 'greet' ? 0.2 : 0.1), why }; return true; }
    if (!motion.layer(g, { fadeIn: BEHAVIOUR.gestureFade, fadeOut: BEHAVIOUR.gestureFade, pace: hands.pace || 1 })) return false;
    st.layer = { name: g, yaw: st.yaw, why }; st.lastGesture = g;
    note('gesture ' + g + ' (' + why + ')');
    return true;
  }
  function talkGestures() {
    // while she talks: now and then a gesture from a small list, never the same twice running
    if (!st.speaking || !/^talk_/.test(motion.current || '') || motion.layerState.name || !standingModes.test(st.mode)) return;
    if (st.timer < st.gestureAt) return;
    const [a, b] = hands.every || BEHAVIOUR.talkGestureS;
    const list = (hands.of || BEHAVIOUR.talkGestures).map(gestureName).filter(g => g && g !== st.lastGesture);
    st.gestureAt = st.timer + a + rnd() * (b - a);
    if (list.length) gesture(list[Math.floor(rnd() * list.length)], { why: 'talk' });
  }

  function idleLife(dt) {
    const cur = motion.current;
    if (st.speaking && !/^talk_/.test(cur || '') && motion.has('talk_a')) { play(idleClip(), { fade: 0.5 }); st.gestureAt = st.timer + 1.5 + rnd() * 1.5; return; }
    if (!st.speaking && /^talk_/.test(cur || '')) { play('idle_breathe', { fade: 0.6 }); return; }
    talkGestures();
    if (ONE_SHOT_IDLE.test(cur || '')) { if (motion.finished(cur)) play('idle_breathe', { fade: 0.6 }); return; }
    // now and then another idle: looking about, shifting her weight, a hand to her hair; while she attends to someone,
    // the ones that keep her toward them (no looking around)
    if (!st.speaking && st.idleT > st.lookT && !st.rs.leg && !motion.layerState.name) {
      st.idleT = 0; st.lookT = small[0] + rnd() * small[1];
      const set = (st.attending || st.engaged ? IDLES_ATTENDING : IDLES_FREE).filter(c => motion.has(c));
      const plain = set.filter(c => c !== 'idle_hair');
      if (set.length) play(set.includes('idle_hair') && (rnd() < 0.25 || !plain.length) ? 'idle_hair' : plain[Math.floor(rnd() * plain.length)], { fade: 0.5 });
    }
    void dt;
  }
  const greetOnce = () => { toIdle(); if (motion.has('greet') && !st.greeted) { st.greeted = true; play('greet', { fade: 0.35 }); } };
  function noticeVisitor(dt) {
    // notice whoever comes in: after a moment she turns to them and greets them, once a visit
    if (!st.attending && !st.speaking && visitor.near && visitor.d < NOTICE_D && !st.noticed && motion.current !== 'greet') {
      st.noticeT += dt;
      if (st.noticeT > 0.7) {
        st.noticed = true; note('noticed the visitor at ' + visitor.d.toFixed(1) + ' m');
        const d = wrapAngle(Math.atan2(visitor.x - st.x, visitor.z - st.z) - st.yaw);
        st.lingerT = 0; st.turnCool = st.timer + 2;
        if (Math.abs(d) > 0.5) { turnBy(d, greetOnce); return true; }
        greetOnce(); return true;
      }
    } else if (visitor.d > NOTICE_D + 2) { st.noticeT = 0; if (visitor.d > NOTICE_D + 5) { st.noticed = false; st.greeted = false; } }
    return false;
  }
  function faceVisitor(dt) {
    const d = wrapAngle(Math.atan2(visitor.x - st.x, visitor.z - st.z) - st.yaw);
    const cur = motion.current || '';
    // stepped up to (the focus pose) or spoken with (the chat panel open for her): she faces them
    if (st.attending && Math.abs(d) > 0.4 && !/^talk_/.test(cur) && !st.rs.leg && st.timer > st.turnCool) { st.lingerT = 0; st.turnCool = st.timer + 1; turnBy(d, greetOnce); return true; }
    // someone who stays at her side or behind her: after a while she turns her body to them (a turn clip)
    const side = visitor.near && visitor.d < 5.5 && Math.abs(d) > BEHAVIOUR.lingerDeg * D2R;
    st.lingerT = side ? st.lingerT + dt : Math.max(0, st.lingerT - 2 * dt);
    if (st.lingerT > BEHAVIOUR.lingerS && st.timer > st.turnCool && !st.rs.leg && motion.current !== 'greet') {
      st.lingerT = 0; st.turnCool = st.timer + 2.5;
      note('turns to the visitor beside her (' + (d / D2R).toFixed(0) + ' deg)');
      turnBy(d, () => toIdle()); return true;
    }
    return false;
  }
  function keepSpace(dt) {
    // crowded: the visitor closer than BEHAVIOUR.crowded while she stands (attending or not): half a step back, away
    // from them
    st.crowdT = visitor.near && visitor.d < crowded && st.timer > st.backCool ? st.crowdT + dt : 0;
    if (st.crowdT < BEHAVIOUR.crowdS || st.rs.leg) return false;
    st.crowdT = 0; st.backCool = st.timer + 4;
    const dx = st.x - visitor.x, dz = st.z - visitor.z, d = Math.hypot(dx, dz) || 1, k = BEHAVIOUR.backStep / d;
    // straight away from them; else a little to either side, where there is room on the same floor
    let to = null;
    for (const a of [0, 0.5, -0.5, 1.0, -1.0]) {
      const c = Math.cos(a), s = Math.sin(a), vx = (dx * c + dz * s) * k, vz = (-dx * s + dz * c) * k, p = [st.x + vx, st.z + vz];
      if (planner && planner.clearance(p) < 0) continue;
      if (Math.abs(ground(p[0], p[1]) - st.y) > 0.03) continue;
      to = [vx, vz]; break;
    }
    if (!to) { note('crowded, no room behind'); return false; }
    note('half a step back from the visitor (' + visitor.d.toFixed(2) + ' m)');
    st.shuffle = { vx: to[0], vz: to[1], t: 0, dur: 1.1, moved: 0, back: st.mode === 'wait' ? 'wait' : 'idle' }; st.mode = 'shuffle';
    st.rs.done = 0; st.rs.wait = 1;
    return true;
  }

  function mind(dt) {
    st.timer += dt;
    // a resumed trip (after the still tier, or an outside move): plan again from where she is
    if (st.resume && st.timer >= st.resume.at) {
      const r = st.resume; st.resume = null;
      if (r.goal && planner) { note('goes on to ' + r.goal.id + ' from here'); if (!goTo(r.goal.id, 'resume')) cancelTrip('no way on from here'); return; }
    }
    mindErrand();
    if (st.called) { if (/^(idle|wait)$/.test(st.mode)) { if (st.goal || st.waitFor || st.pendingGo || st.resume) tripOver(); else st.called = null; } else if (/^(start|walk)$/.test(st.mode)) { st.waitFor = st.hold = null; st.crossing = false; if (!st.soon) { note('stops, and goes no further'); if (!stopSoon(BEHAVIOUR.stopWithin[1])) stopWalk(true); } } else if (st.mode === 'stop') st.waitFor = null; }
    if (st.pendingGesture && st.timer >= st.pendingGesture.t) { const p = st.pendingGesture; st.pendingGesture = null; gesture(p.g, { why: p.why }); }
    const m = st.mode;
    if (m === 'idle') {
      st.idleT += dt;
      // (his hands are full, and his eyes where they work: work() below)
      if (st.work) { if (motion.current !== 'idle_breathe') play('idle_breathe', { fade: 0.5 }); return; }
      idleLife(dt);
      if (st.pendingGo) {
        // waiting a moment for a visitor crossing her way: the way clear, she goes the direct way; else the long way
        const pg = st.pendingGo, p = places.find(q => q.id === pg.id);
        const direct = p && planWay(p.pos, []);
        const clear = direct && !planner.blocked(direct, 0, [st.x, st.z], 6, visitorAvoid(spaceR()));
        if (clear || st.timer > pg.until) { st.pendingGo = null; note(clear ? 'the visitor has crossed' : 'the visitor stays: the long way'); goTo(pg.id, 'cross'); }
        return;
      }
      if (keepSpace(dt)) return;
      if (mindGlance()) return;
      if (noticeVisitor(dt)) return;
      if (faceVisitor(dt)) return;
      // now and then to another place, and back home
      if (!st.attending && !st.speaking && !st.engaged && !st.stay && st.timer > st.wanderAt && planner && !st.rs.leg) {
        if (st.lives) {                                       // someone knows what she does with her day (web/js/alive/life.js)
          const id = st.lives({ place: st.place, d: visitor.near ? visitor.d : Infinity, t: st.timer });
          if (!id || id === st.place || !goTo(id, 'her day')) st.wanderAt = st.timer + 5;
          return;
        }
        const others = places.filter(p => p.id !== st.place && !p.home);
        const pick = st.place !== home.id ? home : others[Math.floor(rnd() * Math.max(1, others.length))];
        if (!pick || !goTo(pick.id)) scheduleWander();
      }
    } else if (m === 'shuffle') {
      const s = st.shuffle;
      s.t += dt;
      const k = smooth(Math.min(1, s.t / s.dur)), dk = k - s.moved; s.moved = k;
      st.x += s.vx * dk; st.z += s.vz * dk;
      if (s.t >= s.dur && !st.rs.leg) { st.shuffle = null; st.mode = s.back || 'idle'; st.idleT = 0; if (s.then) s.then(); }
    } else if (m === 'sit') {
      sitting(dt);
    } else if (m === 'lead') {
      st.leadT += dt;
      // both feet down before a turn: her place settles back over them (a shortened stop leaves the pose a few cm off
      // its planted feet), so the turn's own steps start from where her feet are
      if (legs.every(L => L.locked && L.contact > 0.5)) {
        let ex = 0, ez = 0; for (const L of legs) { ex += (L.target.x - L.anim.x) / 2; ez += (L.target.z - L.anim.z) / 2; }
        const c = st.over || (st.over = { x: { x: 0, v: 0 }, z: { x: 0, v: 0 } }); c.x.x = -ex; c.z.x = -ez;      // (as a spring, begun and ended softly: her hips set off at 30 cm/s in one frame)
        st.x += follow(c.x, 0, 20, dt) + ex; st.z += follow(c.z, 0, 20, dt) + ez;
      }
      // (the turn's clip begins once both feet are down: a stop's closing step lands first, her eyes and head leading)
      let mx = 0, mz = 0; for (const L of legs) { mx += (L.target.x - L.anim.x) / 2; mz += (L.target.z - L.anim.z) / 2; }
      const settled = legs.every(L => L.locked && L.contact > 0.5) && Math.hypot(mx, mz) < 0.005;
      if (st.leadT >= leadS && (settled || st.leadT > leadS + 0.5)) startTurnClip();
    } else if (m === 'turn') {
      // turning to set off: walk_start from the turn's last steps on (its last few tenths settle; she does not stop)
      const ta = motion.action(st.turnClip), left = ta ? motion.durationOf(st.turnClip) - ta.time : 0;
      if (st.after === depart && left < 0.3 && Math.abs(st.turnDebt) < 0.05 && legs.every(L => L.contact > 0.5)) {
        st.turnDebt = 0;                    // (what is left of it, a degree or two, her steering takes)
        st.yawK = 1; st.lead = null; st.after = null; st.fromTurn = true; depart(); return;
      }
      if (motion.finished(st.turnClip)) {
        // what the turn's yaw still owes (a turn scaled further than its steps could take): blended, about her feet
        if (Math.abs(st.turnDebt) > 0.01) { st.mode = 'blendturn'; st.turnTo = wrapAngle(st.yaw + st.turnDebt); st.turnDebt = 0; st.yawK = 1; return; }
        st.yawK = 1; st.lead = null;
        const f = st.after; st.after = null; if (f) f(); else toIdle();
      }
    } else if (m === 'blendturn') {
      const d = wrapAngle(st.turnTo - st.yaw); _pay.x = -d; _pay.v = st.blendV || 0; follow(_pay, 0, 6, dt); st.blendV = _pay.v; st.yaw = wrapAngle(st.yaw + d + _pay.x);      // (begun and ended softly)
      if (Math.abs(d) < 0.01) { st.blendV = 0; st.lead = null; const f = st.after; st.after = null; if (f) f(); else toIdle(); }
    } else if (m === 'start' || m === 'walk') {
      if (st.soon) {
        // (on her way to the heel she stops on)
        const o = st.soon, a = motion.action(o.name); while (a.time + (o.turns || 0) * o.dur < o.t - o.dur / 2) o.turns = (o.turns || 0) + 1; o.t = a.time + (o.turns || 0) * o.dur;
        if (o.name === motion.current && o.t < o.at - dt / 2 && !motion.finished(o.name)) return;
        { const at = clamp(o.t - o.at, 0, 0.1); stopWalk(true, shortStop(o.clip, 0, o.free, o.on), o.clip, at); } return;
      }
      if (st.attending || visitorTooClose()) {
        note(st.attending ? 'stop: the visitor stepped up' : 'stop: the visitor is in the way'); st.waitFor = st.goal; st.crossing = !st.attending && crossClearS(1) < Infinity;
        const most = BEHAVIOUR.stopWithin[1]; if (!stopSoon(visitor.near && Math.abs(visitor.ang) < 1.2 ? clamp(visitor.d - 1.3, 0.2, most) : most)) stopWalk(true); return;
      }
      if (m === 'start') {
        const j = st.join, a = motion.action('walk_start');
        if (j && a && a.time >= j.tS) {
          // the right foot has landed: on into the flight's first clip, at its own right-foot landing, her place moved
          // so that the clip has that foot where it stands (spread over the cross-fade)
          st.join = null;
          const fl = nextFlight();
          if (fl) {
            const hI = heelAt(j.S.cin, 1, j.fI), rI = rootAt(j.S.cin, j.fI), R = legs[1];
            let align = null;
            if (hI && rI && R.locked) {
              // where the _in clip at fI has the right heel, from her place now: her place shifts by the difference
              const relx = hI[0] - rI[0], relz = hI[2] - rI[1], c = Math.cos(st.yaw), s = Math.sin(st.yaw);
              const wx = st.x + relx * c + relz * s, wz = st.z - relx * s + relz * c;
              _v.copy(R.heelLocal).applyMatrix4(R.foot.matrixWorld);
              align = { dx: _v.x - wx, dz: _v.z - wz, left: 0.2, dur: 0.2 };
            }
            beginFlight(fl, j.k, { at: j.tI, fade: 0.2, align });
            return;
          }
        }
        if (motion.finished('walk_start')) {
          st.mode = 'walk'; st.cycle = null;
          if (heelStrike(true)) return;                       // a short way: walk_start ends on walk frame 0, walk_stop starts there
          if (!st.cycle) playCycle('walk', 0);
        }
      }
      if (st.mode === 'walk' && st.cycle) {
        const loop = motion.table.get(st.cycle).loop;
        if (loop) {
          const ph = motion.phase(st.cycle);
          if (ph < st.lastPhase - 0.5) { st.lastPhase = ph; if (heelStrike()) return; }   // a new cycle: the left heel strikes
          else st.lastPhase = ph;
        } else if (motion.finished(st.cycle)) {
          // a curve ends on the walk's first frame (a left heel strike), turned
          st.turnDebt = 0; st.yawK = 1;
          const was = st.cycle; st.cycle = null;
          if (heelStrike(true)) return;
          if (!st.cycle) playCycle('walk', 0);
          void was;
        }
      }
      // the visitor on the path ahead: go round if there is a way, else stop short of them and wait
      st.blocked -= dt;
      if (visitor.near && st.blocked <= 0 && planner) { st.blocked = 0.25; if (visitorOnWay(0.25)) return; }
    } else if (m === 'stop') {
      const a = motion.action(st.stopClip);
      // (a stop asked for on her very first step: that foot came down nearer her middle than walk_stop has it, and the other leg would swing through it. Her weight goes over the foot she
      // stands on, as softly as a spring, and the other foot passes beside it)
      if (st.beside) {
        const n = legs.filter(L => L.locked && L.contact > 0.5);
        if (n.length && n.length < 2) { const c = Math.cos(st.yaw), s = -Math.sin(st.yaw), L = n[0], e = clamp((L.target.x - L.anim.x) * c + (L.target.z - L.anim.z) * s, -0.08, 0.08), o = st.beside; o.x = -e; const d = follow(o, 0, 9, dt) + e; st.x += d * c; st.z += d * s; }
      }
      // arrived: the stop's travel done and its closing step landed (both feet down), not the clip's last still frames
      if (!st.arrived && st.stopReason !== 'edge' && st.stopReason !== 'flight' && !st.waitFor && a && a.time >= stopDone[st.stopClip] && legs.every(L => L.locked && L.contact > 0.5)) { st.arrived = true; arrive(); return; }
      if (motion.finished(st.stopClip) || !motion.has(st.stopClip)) {
        if (st.stopReason === 'edge' && st.stopEdge && st.path && !st.attending) { beginStep(st.stopEdge); return; }
        if (st.stopReason === 'flight' && st.path && !st.waitFor && !st.attending) { squareUp(); return; }
        if (st.waitFor) { st.mode = 'wait'; st.waitT = 0; st.clearT = 0; st.waits++; st.hold = null; play('idle_breathe', { fade: 0.4 }); return; }
        arrive();
      }
    } else if (m === 'step') {
      if (motion.finished(st.stepClip) || !motion.has(st.stepClip)) {
        st.body = st.stepStart.y + st.rise; st.bodyV = 0; st.rise = 0; st.stepStart = null;
        if (!st.path) { toIdle(); return; }
        advanceSeg();
        const e = nextEdge();
        if (e && !e.chain && stepClipFor(e) && distTo(e) - edgeZOf(stepClipFor(e)) < 0.25) { beginStep(e); return; }
        if (remaining() < 0.25 || st.attending) { if (st.attending) cancelTrip('stop: the visitor stepped up'); else arrive(); return; }
        st.mode = 'idle-between'; depart();
      }
    } else if (m === 'flight') {
      const F = st.flight, cur = motion.current;
      if (F.rest && !restOnStair(F, dt)) return;
      if (F.part === 'loop') {
        const ph = motion.phase(F.S.loop);
        if (F.fl.n > LONG && !F.rest && haltOnStair(F, ph)) return;
        if (ph < F.lastPhase - 0.5) {
          F.wraps++;
          // (after a halt what her height is off the steps' goes out softly)
          if (F.off) { F.off = false; st.entry = { from: 0, v: F.rise0 + 2 * st.stepStart.riseStep - st.rise, t: 0, dur: 0.5 }; F.rise0 += 2 * st.stepStart.riseStep; } else F.rise0 = st.rise + (st.entry ? st.entry.v : 0);
          if (F.wraps >= F.loops) flightNext();
          else { const a = motion.action(F.S.loop); if (a && a.userData) a.userData.travelScale = cycleScale(F, F.wraps); }
        }
        F.lastPhase = ph;
      } else if (motion.finished(cur)) {
        if (F.part === 'out') { endFlight(); return; }
        flightNext();
      }
    } else if (m === 'wait') {
      st.waitT += dt;
      if (keepSpace(dt)) return;
      if (st.attending) { cancelTrip('waits no longer: the visitor stepped up'); return; }
      if (st.waitT > BEHAVIOUR.waitS) { cancelTrip('gave up waiting'); return; }
      const g = st.waitFor;
      if (!g) { toIdle(); return; }
      // she goes on only when the way has been clear (with room to spare) for a whole second: never start, stop, start
      const way = st.path || [[st.x, st.z], g.pos];
      // (a visitor crossing: clear once a metre off her way and walking on away from it)
      const clear = !visitor.near || (st.crossing && crossClearS(1) === 0) || !planner.blocked(way, st.path ? st.seg : 0, [st.x, st.z], 6, visitorAvoid(spaceR() + (g.along ? 0.08 : 0.3)));      // (one of several who walk along: in a doorway he and the others would wait for each other for ever)
      st.clearT = clear ? st.clearT + dt : 0;
      // (a visitor who crossed and walks on: a moment of clear way is enough)
      const moving = st.crossing && visitor.speed > 0.3;
      if (st.clearT > (moving ? 0.3 : 1)) { st.waitFor = null; st.crossing = false; note('the way is clear'); goTo(g.id, 'resume'); return; }
      // or a way round opens (first after BEHAVIOUR.crossWaitS, then once a second)
      const W = BEHAVIOUR.crossWaitS;
      if ((st.waitT > W && st.waitT - dt <= W) || (Math.floor(st.waitT) !== Math.floor(st.waitT - dt) && st.waitT > W)) {
        const p = planWay(g.pos, visitorAvoid(spaceR() + 0.15));
        if (p && p.length > 1 && pathLength(p) < remaining() * 2.2 + 4) { st.waitFor = null; st.crossing = false; st.detours++; note('a way round the visitor'); goTo(g.id, 'resume'); return; }
      }
    }
  }

  // ---- the body, each frame
  function steer(dt) {
    // (a long stair is walked straight too, but over so many steps a degree is half a metre: she keeps to her line, slowly)
    if (st.mode === 'flight' && st.path && st.flight.fl.n > LONG) { if (st.flight.rest) return; advanceSeg(); const p = lookahead(2.2); st.yaw = wrapAngle(st.yaw + clamp(wrapAngle(Math.atan2(p[0] - st.x, p[1] - st.z) - st.yaw) * 0.8, -0.09, 0.09) * dt); return; }
    if ((st.mode !== 'walk' && st.mode !== 'start') || !st.path) { st.steerV = 0; return; }
    advanceSeg();
    // (with curving cycles a corner is left to them: steering looks only a little ahead)
    const look = lookahead(CURVE.left || CURVE.right ? 0.4 : 0.9), want = Math.atan2(look[0] - st.x, look[1] - st.z);
    // a curve cycle carries its own turn: only a small correction on top of it
    const curving = st.cycle && !motion.table.get(st.cycle).loop;
    const d = wrapAngle(want - st.yaw), rate = (curving ? 0.25 : CURVE.left ? 0.9 : 1.9) * dt;
    // (her heading turns with a speed of its own that grows and dies away, never from one frame to the next)
    st.steerV = approach(st.steerV || 0, clamp(d / 0.35, -rate / Math.max(dt, 1e-4), rate / Math.max(dt, 1e-4)), 0.12, dt);
    st.yaw = wrapAngle(st.yaw + st.steerV * dt);
  }
  /** Her body's height: during a step clip or a flight the clips' own rise; else it follows the floor under her feet,
   *  smoothly (critically damped, 0.16 s), weighted toward the foot that carries her. Her place (st.y) is the floor
   *  under her. */
  function body(dt, dy) {
    if ((st.mode === 'step' || st.mode === 'flight') && st.stepStart) {
      st.rise += dy;
      let e = 0;
      if (st.entry) { const E = st.entry; E.t += dt; const k = smooth(Math.min(1, E.t / E.dur)); e = E.from + (E.v - E.from) * k; if (E.t >= E.dur) { st.rise += E.v; st.entry = null; e = 0; } }
      const was = st.body; st.body = st.stepStart.y + st.rise + e; st.bodyV = (st.body - was) / Math.max(dt, 1e-4); return;
    }
    if (Math.abs(st.body - st.y) > 0.6) { st.body = st.y; st.bodyV = 0; return; }
    let sw = 0, sg = 0;
    // (a foot's floor that is more than a high step from hers is an old one: not set yet, or from before she was set down elsewhere. Taken as it was, it
    // drew her hips down for a second in every place whose floor is not at height 0, and the skirt was caught between her knees)
    for (const L of legs) { const w = 0.25 + clamp(L.contact, 0, 1); sw += w; const g = groundOf.sole && L.locked ? ground(L.target.x, L.target.z) : L.g; sg += w * (Math.abs(g - st.y) > 0.6 ? st.y : g); }
    const goal = sw > 0 ? sg / sw : st.y;
    const T = 0.16, om = 2 / T, x = om * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const ch = st.body - goal, tmp = (st.bodyV + om * ch) * dt;
    st.bodyV = (st.bodyV - om * tmp) * e;
    st.body = goal + (ch + tmp) * e;
  }
  /** Move the root bone (hips) by a world offset. */
  function moveRoot(dx, dy, dz) {
    if (!rootBone || !rootBone.parent || (Math.abs(dx) + Math.abs(dy) + Math.abs(dz)) < 1e-7) return;
    worldPos(rootBone, _p); _p.x += dx; _p.y += dy; _p.z += dz;
    rootBone.parent.worldToLocal(_p); rootBone.position.copy(_p); rootBone.updateMatrixWorld(true);
  }
  const pivotA = (L, kind) => (kind === 'heel' ? L.heelA : kind === 'ball' ? L.ballA : L.anim);
  // the floor the clip has under a point (world): during a step clip the level it started on or the one it rises to
  // (whichever the point is nearer in height: a step clip's feet stand on two levels); in a flight the tread level
  // nearest the point; else her floor. A planted point is held on the real floor under it, shifted by the difference
  function clipFloor(P, ankle) {
    const ss = st.stepStart;
    if ((st.mode !== 'step' && st.mode !== 'flight') || !ss) return st.y;
    const h = P.y - ss.y - ankle;
    if (ss.flight) { const j = clamp(Math.round(h / ss.riseStep), 0, ss.levels); return ss.y + j * ss.riseStep; }
    return ss.y + (Math.abs(h - ss.rise) < Math.abs(h) ? ss.rise : 0);
  }
  // the floor a planted foot stands on. In a step clip or a flight the highest under its heel, ankle and ball (her clips
  // land the trailing foot with its heel over the edge it stands on); elsewhere the floor under the point that holds
  function soleFloor(L, P) {
    if (st.mode !== 'step' && st.mode !== 'flight' && !groundOf.sole) return ground(P.x, P.z);
    const ox = P.x - pivotA(L, L.pivot).x, oz = P.z - pivotA(L, L.pivot).z;
    return Math.max(floorAt(L.heelA.x + ox, L.heelA.z + oz), floorAt(L.anim.x + ox, L.anim.z + oz), floorAt(L.ballA.x + ox, L.ballA.z + oz));
  }
  /** From a foot's ankle to a point of its sole, with the foot turned as she holds it (L.yo off the clip's heading). */
  function soleOff(L, kind, out) {
    out.copy(pivotA(L, kind)).sub(L.anim);
    if (L.yo) { const c = Math.cos(L.yo), s = Math.sin(L.yo), x = out.x; out.x = x * c + out.z * s; out.z = -x * s + out.z * c; }
    return out;
  }
  function plant(L, P) {
    L.locked = true; L.lockKind = L.pivot; L.rel = 0; L.yawHeld = L.yawA + L.yo;
    // (the clip's floor for this point: a heel or ball point is at the sole, the ankle point ankleY above it)
    L.lockP.set(P.x, P.y + soleFloor(L, P) - clipFloor(P, L.pivot === 'ankle' ? L.ankleY : 0), P.z); L.slide = 0;
    // (a foot that stands because it touched, and not by the clip's mark, stands on the floor, not the few millimetres over it at which it was caught)
    if (L.touched && st.mode !== 'step' && st.mode !== 'flight') L.lockP.y = Math.min(L.lockP.y, soleFloor(L, P) + (L.pivot === 'ankle' ? L.ankleY : L.pivot === 'ball' ? BALL_Y : 0));
    L.lockAt.copy(L.lockP);
    // a foot that comes down from higher than where it plants (it was lifted over an edge it did not cross) settles
    // over a few frames, straight down
    const above = L.target.y - (L.lockP.y - (pivotA(L, L.pivot).y - L.anim.y));
    // (and, in a step clip, one that plants a little higher than it came in, its heel over the edge it stands on,
    // rises onto it as quickly; elsewhere a foot never comes up through a floor)
    L.land = (above > (L.touched || L.clr > 0.001 ? 0.0015 : 0.01) || (above < -0.01 && above > -0.25 && (st.mode === 'step' || st.mode === 'flight'))) && above < 0.4 && !L.fresh ? above : 0;
    L.fresh = false;
    L.lockFloor = soleFloor(L, P); L.g = L.lockFloor; L.gs = L.g;
  }
  /** Re-steps: standing, a planted foot far from where her pose wants it is stepped there, one foot at a time, the weight
   *  moving onto the other foot first. Also carries the half step back (a "shuffle": her place moves as the feet step). */
  function restep(dt, standing) {
    const rs = st.rs;
    if (!standing) { if (rs.leg) abortRestep(); rs.wait = 0; rs.done = 0; st.shiftGoal.set(0, 0, 0); return; }
    const sh = st.shuffle, ahead = sh && sh.side && !rs.done ? legs[(sh.vx * Math.cos(st.yaw) - sh.vz * Math.sin(st.yaw)) > 0 ? 0 : 1] : null, rem = sh ? 1 - smooth(Math.min(1, (sh.t + 0.25) / sh.dur)) : 0;
    const want = (L, out) => out.set(L.anim.x + (sh ? sh.vx * rem : 0), 0, L.anim.z + (sh ? sh.vz * rem : 0));
    // how far the held foot is from where her pose wants it: its ankle or its ball, whichever is further (a foot in its
    // place but turned out of it is out too)
    const errOf = (L) => {
      want(L, _w); const ex = L.target.x - _w.x, ez = L.target.z - _w.z;
      soleOff(L, 'ball', _o); return Math.max(Math.hypot(ex, ez), Math.hypot(ex + _o.x - (L.ballA.x - L.anim.x), ez + _o.z - (L.ballA.z - L.anim.z)));
    };
    if (!rs.leg) {
      rs.wait += dt;
      let worst = null, we = 0;
      for (const L of legs) { if (!L.locked) continue; const e = errOf(L); if (e > we) { we = e; worst = L; } } if (ahead && ahead.locked && we > 0.03) worst = ahead;      // (a step to the side is begun with the foot on that side)
      const turning = st.mode === 'blendturn';
      const need = sh ? 0.03 : turning ? 0.02 : rs.done ? BEHAVIOUR.restepSecond : BEHAVIOUR.restepAt;
      if (worst && we > need && rs.wait > (rs.done || sh || turning ? 0.05 : BEHAVIOUR.restepSettle)) {
        rs.leg = worst; rs.phase = 'shift'; rs.t = 0; rs.err = we; rs.done++;
        const other = legs[worst === legs[0] ? 1 : 0];
        _v.copy(other.target).sub(_w.copy(other.target).add(worst.target).multiplyScalar(0.5)); _v.y = 0;
        if (_v.length() > 0.045 / 0.55) _v.setLength(0.045 / 0.55);
        st.shiftGoal.copy(_v).multiplyScalar(0.55);
      } else if (rs.wait > 0.8) rs.done = 0;
      return;
    }
    const L = rs.leg;
    rs.t += dt;
    if (rs.phase === 'shift') {
      if (rs.t >= (sh || rs.done > 1 || st.mode === 'blendturn' ? 0.14 : BEHAVIOUR.shiftS)) {
        rs.phase = 'swing'; rs.t = 0; rs.from.copy(L.target); rs.yo = L.yo; L.locked = false;
        rs.dur = clamp(0.26 + 0.7 * rs.err, 0.28, 0.42); rs.h = clamp(0.02 + 0.25 * rs.err, 0.03, 0.07);
      }
      return;
    }
    // swing: an arc from where the foot stood to where her pose wants it
    const u = Math.min(1, rs.t / rs.dur), k = smooth(u);
    want(L, _w); _w.y = L.anim.y + floorAt(_w.x, _w.z) - st.y;
    L.target.copy(rs.from).lerp(_w, k); L.target.y += rs.h * Math.sin(Math.PI * u); L.yo = rs.yo * (1 - k);
    if (u >= 1) {
      // plant where the pose wants it (with the shuffle's remainder: the place moves on under her)
      _o.copy(pivotA(L, L.pivot)).sub(L.anim);
      _p.copy(_w).add(_o); _p.y = L.anim.y + _o.y;
      plant(L, _p);
      rs.leg = null; rs.phase = ''; rs.wait = 0; st.shiftGoal.set(0, 0, 0); st.restepCount++;
      note('re-step ' + L.s + ' ' + (rs.err * 100).toFixed(1) + ' cm');
    }
  }
  function abortRestep() {
    const L = st.rs.leg;
    if (L && st.rs.phase === 'swing') { L.locked = false; L.rel = 1; L.stay = 0; L.yaw0 = L.yo; L.off.copy(L.target).sub(L.anim); L.off.y = 0; }
    st.rs.leg = null; st.rs.phase = ''; st.shiftGoal.set(0, 0, 0);
  }
  function feet(dt) {
    object.updateMatrixWorld(true);
    const stepping = (st.mode === 'step' || st.mode === 'flight') && !!st.stepStart;
    // her turning since the last frame that is not the clips' own (steering, a turn scaled past its clip, a blended
    // turn): a planted foot does not turn with it, whatever point of it is held
    const extra = dt > 0 ? wrapAngle(st.yaw - st.yawFeet - st.clipYaw) : 0; st.yawFeet = st.yaw;
    const lift = stepping ? st.body - st.y : 0;          // in a step clip or a flight: how far the clip's pose stands above her floor
    for (const L of legs) {
      worldPos(L.foot, L.anim); worldQuat(L.foot, L.animQ);
      const P0 = L.lockKind === 'heel' ? L.heelA : L.lockKind === 'ball' ? L.ballA : L.prevA, wx = P0.x, wz = P0.z, hx = L.heelA.x, hz = L.heelA.z, bx = L.ballA.x, bz = L.ballA.z;
      L.heelA.copy(L.heelLocal).applyMatrix4(L.foot.matrixWorld); L.ballA.copy(L.ballLocal).applyMatrix4(L.foot.matrixWorld);
      if (lift) { L.anim.y += lift; L.heelA.y += lift; L.ballA.y += lift; }
      L.yawA = Math.atan2(L.ballA.x - L.heelA.x, L.ballA.z - L.heelA.z);
      contactOf(L);
      // (how far the clip took the point she stood on since the last frame)
      if (P0 === L.prevA) P0.copy(L.anim); L.mx = P0.x - wx; L.mz = P0.z - wz; L.moves = dt > 0 ? Math.max(Math.hypot(L.heelA.x - hx, L.heelA.z - hz), Math.hypot(L.ballA.x - bx, L.ballA.z - bz)) / dt : 0;
      if (L.locked) {
        // flat on the floor it keeps its heading; on its heel or its ball alone it turns only as the clip turns it
        // (in a turn clip a foot on its ball alone is pivoting: it turns with her, however far the turn is scaled)
        if (L.flat) L.yo = clamp(wrapAngle(L.yawHeld - L.yawA), -1.4, 1.4);
        else if (st.mode === 'turn' && L.pivot === 'ball') { L.yo = approach(L.yo, 0, 0.12, dt); L.yawHeld = L.yawA + L.yo; }
        else { L.yo = clamp(wrapAngle(L.yo - extra), -1.4, 1.4); L.yawHeld = L.yawA + L.yo; }
      }
      if (L.gs === null) { L.gs = floorAt(L.anim.x, L.anim.z); L.g = L.gs; }
    }
    // (a small turn blended on the spot counts: its feet step as it turns, never a spin on planted feet)
    const standing = (st.mode === 'idle' || st.mode === 'wait' || st.mode === 'shuffle' || st.mode === 'blendturn' || (st.flight && st.flight.rest && st.flight.rest.phase === 'stand')) && st.tier !== 'still' && legs.every(L => L.contact > 0.5 && (L.locked || st.rs.leg === L));
    restep(dt, standing);
    for (const L of legs) {
      if (st.rs.leg === L && st.rs.phase === 'swing') { L.g = floorAt(L.target.x, L.target.z); continue; }      // re-stepping: its own arc
      // she was moved (set down somewhere else, or a jump): a planted foot left behind is let go, not reached for
      if (L.locked) { const P = pivotA(L, L.lockKind); if (Math.hypot(L.lockP.x - P.x, L.lockP.z - P.z) > 0.6) { L.locked = false; L.rel = 0; L.yo = 0; L.off.set(0, 0, 0); } }
      // planted: the clips say so; or a contact has begun (a cross-fade into a clip that plants it) and its sole is
      // already on its floor: it stops where it touches rather than gliding the last centimetre
      const sole = L.pivot === 'ankle' ? L.anim.y - L.ankleY : pivotA(L, L.pivot).y;
      // (or, whatever the marks say, a sole coming down onto its floor: a clip that ends at its own heel strike)
      const soleH = sole - (stepping ? clipFloor(pivotA(L, L.pivot), L.pivot === 'ankle' ? L.ankleY : 0) : st.y);
      const falling = L.psole !== undefined && dt > 0 && (soleH - L.psole) / dt < -0.05;
      L.psole = soleH;
      // (a foot the clips carry along, 25 cm/s or more over the floor, is swinging, not touching)
      L.speed = L.pax !== undefined && dt > 0 ? Math.hypot(L.anim.x - L.pax, L.anim.z - L.paz) / dt : 0; const swinging = L.speed > 0.25;
      L.pax = L.anim.x; L.paz = L.anim.z;
      // (set down as a way begins, bends or ends, it stands where its heel meets the floor, also a little faster)
      const down = falling && (st.mode === 'start' || st.mode === 'stop' || (st.mode === 'walk' && /_turn_/.test(motion.current || ''))) && soleH < 0.004 && !(L.speed > 0.55);
      // (a foot whose marks are running out as one clip hands over to the next is on its way up, not down)
      const going = L.wasC !== undefined && L.contact < L.wasC - 1e-6 && !L.locked; L.wasC = L.contact;
      const touching = (L.contact > 0.05 && soleH < 0.012 && !swinging && !going) || (falling && !stepping && (L.pivot === 'ankle' ? soleH < 0.011 : soleH < 0.006 && !swinging)) || down
        // (and once it stands it stands, until the clip lifts it or takes it along: between two marks it is not let go for a frame or two)
        || (L.locked && L.touched && !stepping && soleH < 0.012 && !swinging);
      const planted = (L.contact > 0.5 || touching) && st.tier !== 'still' && !inAir(L);
      if (L.contact > 0.5) L.touched = false; else if (!L.locked) L.touched = touching;
      // (planted where it is drawn: a foot let go a moment ago, still eased from where it was held toward the clip's
      // place, is held there again, not where the clip has it, so that a hand-over between clips never makes it jump)
      if (!L.locked && planted && !(st.rs.leg === L)) {
        const P = _o.copy(pivotA(L, L.pivot));
        // (and one that still stands where it was let go, on that very spot: what the clip took it along in this frame is not hers)
        if (L.rel > 0) { const k = L.rel * L.rel * (3 - 2 * L.rel), y = L.stay > 0 && !L.unplanted ? L.stay : 0; P.x += (L.off.x - L.mx * y) * k; P.z += (L.off.z - L.mz * y) * k; }
        plant(L, P);
      }
      else if (L.locked && !planted) { L.locked = false; L.rel = 1; L.yaw0 = L.yo; L.unplanted = true; L.under = Math.max(0, floorAt(L.target.x, L.target.z) + L.ankleY - 0.004 - L.target.y); }
      else if (L.locked && L.pivot !== L.lockKind && L.pivot !== 'ankle' && L.lockKind !== 'ankle') {
        // heel off, ball down (or back): hold the new point where it really is now (last frame's solved foot), so the
        // roll from one point to the other moves neither
        if (L.solved) L.lockP.copy(L.pivot === 'heel' ? L.heelW : L.ballW);
        else L.lockP.copy(L.target).add(soleOff(L, L.pivot, _o));
        L.lockKind = L.pivot; L.lockAt.copy(L.lockP);
      }
      L.prevX = L.target.x; L.prevZ = L.target.z;
      if (L.locked) {
        L.clr = 0; L.low = undefined;
        // the ankle where the held point stays put with the foot turned as the clip turns it (about that point)
        L.target.copy(L.lockP).sub(soleOff(L, L.lockKind, _o));
        if (L.land !== 0) { L.land = approach(L.land, 0, L.land > 0 ? 0.045 : L.land < -0.05 ? 0.08 : 0.03, dt); if (Math.abs(L.land) < 0.002) L.land = 0; L.target.y += L.land; }
        L.g = L.lockFloor !== undefined ? L.lockFloor : floorAt(L.lockP.x, L.lockP.z); L.gs = L.g; L.gsV = 0;
      } else {
        // in the air (or a clip that does not plant it): where the clip puts it, over the floor under it
        const first = L.unplanted;
        // (by as much as it was off the clip's place the frame before: taken against this frame's it would stand still one frame more, and then catch up)
        if (L.unplanted) { if (L.was) L.off.copy(L.was); else L.off.copy(L.target).sub(L.anim); L.off.y = 0; L.unplanted = false; }
        // (let go with its sole still on the floor it stays where it stood until it is off it, then goes: a finger's breadth of rise from still to free)
        const low = Math.min(L.heelA.y, L.ballA.y) - (lift ? st.body : st.y);
        if (first) L.stay = stepping ? 0 : 1;
        if (L.stay > 0) {
          L.loose = first ? 0 : L.loose + dt; L.stay = Math.min(L.stay, 1 - smooth(clamp(Math.max((low - 0.006) / 0.012, (L.loose - 0.2) / 0.2), 0, 1)));
          L.off.x -= L.mx * L.stay; L.off.z -= L.mz * L.stay;
        }
        L.rel = Math.max(0, L.rel - dt / 0.24 * (1 - L.stay));
        const k = L.rel * L.rel * (3 - 2 * L.rel);
        L.yo = L.yaw0 * k;
        let px = L.anim.x + L.off.x * k, pz = L.anim.z + L.off.z * k;
        // while walking, a lifted foot never drags back (a slowed stride has the clip's foot behind where it stood)
        if ((st.mode === 'walk' || st.mode === 'start' || st.mode === 'stop') && k > 0) {
          const fx = Math.sin(st.yaw), fz = Math.cos(st.yaw); let back = (px - L.prevX) * fx + (pz - L.prevZ) * fz;
          // (while it still rolls where it stood, its ankle may)
          if (back < 0) { back *= 1 - L.stay; px -= fx * back; pz -= fz * back; L.off.x -= fx * back / k; L.off.z -= fz * back / k; }
        }
        let gy;
        // (in a step clip or a flight the clips carry the foot over the levels; the floor it swings over is kept as the
        // one under it, so that the walk after begins from there)
        if (stepping) { gy = 0; L.gs = floorAt(px, pz); L.gsV = 0; }
        else {
          // the floor it swings over (where it is, not where the clip has it), a little ahead of it too: a foot rises
          // before a step up (never scuffs its edge), and comes down after the edge of a step down
          const ax = Math.sin(st.yaw) * 0.2, az = Math.cos(st.yaw) * 0.2, here = floorAt(px, pz);
          const want = Math.max(here, floorAt(px + ax, pz + az));
          // (critically damped, from rest: a foot leaving a lower tread rises without a jolt)
          if (want > L.gs) { const om = 18, ac = om * om * (want - L.gs) - 2 * om * (L.gsV || 0); L.gsV = (L.gsV || 0) + ac * dt; L.gs = Math.min(want, L.gs + L.gsV * dt); }
          else { L.gsV = 0; L.gs = approach(L.gs, want, groundOf.sole ? 0.1 : 0.07, dt); }
          if (L.gs < here) L.gs = here;
          gy = L.gs - st.y;
        }
        // (and as high as it stood when it was let go, eased out with the rest: half a finger's breadth, but in one frame it jolts the knee)
        if (first) L.offY = L.was ? clamp(L.was.y - gy, stepping ? -0.2 : -0.03, stepping ? 0.2 : 0.03) : 0;
        L.target.set(px, L.anim.y + gy + (L.offY || 0) * k * k, pz);
        // never through a floor: the heel's and the ball's floor, and where the foot will be a moment later (a step
        // clip's foot over an edge further than its own); the foot is lifted over it smoothly, never let through
        const bx = L.ballA.x - L.anim.x, bz = L.ballA.z - L.anim.z, vx = (L.target.x - L.prevX) / Math.max(dt, 1e-3), vz = (L.target.z - L.prevZ) / Math.max(dt, 1e-3);
        const fl = (x, z) => Math.max(floorAt(x, z), floorAt(x + bx, z + bz));
        // (the ankle never goes through its floor; the ball, over an edge, lifts the foot over a few frames)
        const now = floorAt(L.target.x, L.target.z) + L.ankleY - 0.004, ball = fl(L.target.x, L.target.z) + L.ankleY - 0.004;
        // in a step-down clip a foot that is moving keeps up to 2.2 cm over the floor it crosses: the clip's travel is
        // scaled to the real edge but its foot's lowering is not, and an early lowering would drag it along the edge
        const down = stepping && st.stepStart.rise < 0, sp = Math.hypot(vx, vz), hover = down && sp > 0.25 ? 0.022 * Math.min(1, (sp - 0.25) / 0.3) : 0;
        // (a flight's clips carry the feet over its treads themselves, scaled to them: only where the foot is now counts)
        const soon = stepping && !st.flight ? Math.max(ball, fl(L.target.x + vx * 0.1, L.target.z + vz * 0.1) + L.ankleY - 0.004) + hover : ball;
        // (in a step clip, against where the clip will have the foot a moment on, at most 2.5 cm lower: a fast lowering is
        // met before it reaches the floor)
        const vy = down && L.pay !== undefined ? Math.min(0, (L.anim.y - L.pay) / Math.max(dt, 1e-3)) : 0;
        L.pay = L.anim.y;
        const go = Math.max(sp, L.moves), sinks = dt > 0 && L.low !== undefined ? clamp((low - L.low) / dt, -0.4, 0) * 0.05 : 0; L.low = low;
        // (a foot that goes on over the floor slowly, in a turn or as a way begins or ends, is carried a sole's thickness over it and set down where it stops: it never glides along it)
        const skim = !stepping && st.mode !== 'walk' ? SKIM * clamp((go - 0.04) / 0.08, 0, 1) * clamp((1.4 - go) / 0.6, 0, 1) - (low + sinks + L.target.y - L.anim.y - gy) : 0;
        const need = Math.max(0, skim, soon - (L.target.y + Math.max(-0.025, vy * 0.08)));
        L.clr = need > L.clr ? approach(L.clr, need, 0.05, dt) : approach(L.clr, need, 0.08, dt);
        // (a foot that left its floor with its ankle over a higher one, its heel on the tread below, rises out of it over
        // a few frames rather than in one)
        if (L.under > 0) { L.under = approach(L.under, 0, 0.07, dt); if (L.under < 0.001) L.under = 0; }
        L.target.y = Math.max(L.target.y + L.clr, now - (L.under || 0));
        L.g = stepping ? clipFloor(L.anim, L.ankleY) : L.gs;
      }
      (L.was || (L.was = new THREE.Vector3())).copy(L.target).sub(L.anim);
    }
    // the hips: her body's height over her floor, the weight shift of a re-step, then lower still if a foot is out of reach
    st.shift.x = approach(st.shift.x, st.shiftGoal.x, 0.12, dt); st.shift.z = approach(st.shift.z, st.shiftGoal.z, 0.12, dt);
    { const c = Math.cos(st.yaw), s = Math.sin(st.yaw), a = soft.sway; moveRoot(st.shift.x + a.x * c + a.z * s, st.body - st.y, st.shift.z - a.x * s + a.z * c); }
    // on a flight up the foot she leaves behind rolls up further over its ball as she rises over it, before that leg is quite straight: her stairs clips keep it low, and the knee was thrown straight and back in a tenth of a second
    for (const L of legs) {
      const w = L.roll || (L.roll = { x: 0, v: 0 }), held = L.locked && L.lockKind === 'ball', on = held && !!st.flight && st.flight.fl.dir === 'up'; let goal = 0; w.on = on ? Math.min(1, (w.on || 0) + dt / 0.18) : 0;
      if (on) {
        const P = L.lockP, a = _o.copy(L.target).sub(P), hx = Math.sin(st.yaw), hz = Math.cos(st.yaw), H = worldPos(L.hip, _v), r = H.distanceTo(L.target) / L.len, A = 0.925, W = 0.05;
        if (r > A) { const want = (A + W * (1 - Math.exp(-(r - A) / W))) * L.len, f = a.x * hx + a.z * hz, sx = a.x - hx * f, sz = a.z - hz * f;
          const at = (t) => { const c = Math.cos(t), s = Math.sin(t), g = f * c + a.y * s, y = a.y * c - f * s; return Math.hypot(P.x + sx + hx * g - H.x, P.y + y - H.y, P.z + sz + hz * g - H.z); };
          let lo = 0, hi = 0.5; if (at(hi) > want) goal = hi; else { for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (at(m) > want) lo = m; else hi = m; } goal = hi; } goal *= smooth(w.on); }
      }
      if (dt > 0) follow(w, goal, on ? 90 : 14, dt); else { w.x = goal; w.v = 0; }
      if (Math.abs(w.x) < 1e-4) continue;
      // (about the ball: where it is held, or where the swinging foot has it)
      const B = held ? _o.copy(L.lockP).sub(L.target) : _o.copy(L.ballA).sub(L.anim); _q2.setFromAxisAngle(_v.set(Math.cos(st.yaw), 0, -Math.sin(st.yaw)), w.x); _w.copy(B).applyQuaternion(_q2); L.target.add(B).sub(_w);
    }
    // (what lies over the player, her soft body, shares a thigh's twist out along the bone and so carries the foot a few millimetres: it is put that much the other way, so that the foot she shows stands where it is held)
    for (const L of legs) L.aim.copy(L.target).sub(L.drift);
    let drop = 0;
    // (a leg may be as long as the clip has it this moment, less so the further its foot is held from the clip's: her clips stand on nearly straight legs, and holding them to 0.985 bobbed her whole body at every step. `far`: no leg reaches
    // further than this. Down and up are one spring, 45 and 12 a second; only a foot really out of reach takes the hips down at once)
    let far = 0;
    for (const L of legs) {
      worldPos(L.hip, _v); const ext = _v.distanceTo(worldPos(L.foot, _p)), off = smooth(_p.distanceTo(L.aim) / 0.06), l = L.len, least = l * 0.985, own = Math.max(least, least + (Math.min(ext, l * 0.9985) - least) * (1 - off));
      const dy = _v.y - L.aim.y, d2 = (_v.x - L.aim.x) ** 2 + (_v.z - L.aim.z) ** 2, down = (len) => dy - Math.sqrt(Math.max(0, len * len - d2)); drop = Math.max(drop, down(own)); far = Math.max(far, down(l * (0.9994 - 0.0034 * off)));
    }
    drop = clamp(drop, 0, 0.3); far = clamp(far, 0, 0.3);
    if (dt > 0) { _drop.x = st.drop; _drop.v = st.dropV || 0; follow(_drop, drop, drop > st.drop ? 45 : 12, dt); st.drop = _drop.x; st.dropV = _drop.v; if (st.drop < far) { st.drop = far; st.dropV = Math.max(0, st.dropV); } if (st.drop < 0) st.drop = st.dropV = 0; } else st.drop = drop;
    if (st.drop > 1e-4) moveRoot(0, -st.drop, 0);
    for (const L of legs) {
      worldPos(L.foot, _v);
      if (L.yo) L.footQ.setFromAxisAngle(_yUp, L.yo).multiply(L.animQ); else L.footQ.copy(L.animQ);
      if (L.roll && Math.abs(L.roll.x) >= 1e-4) L.footQ.premultiply(_q2.setFromAxisAngle(_v.set(Math.cos(st.yaw), 0, -Math.sin(st.yaw)), L.roll.x));
      if (_v.distanceToSquared(L.aim) < 1e-8) { setWorldQuat(L.foot, L.footQ); }
      else {
        // the knee bends the way the clip bends it, and forward: a nearly straight leg reaching ahead of where the clip
        // has it (a slowed stride, a lock) must not flip its knee backward
        worldPos(L.hip, _v); worldPos(L.foot, _p); worldPos(L.knee, _w);
        const pole = _w.sub(_v.add(_p).multiplyScalar(0.5)); const fwd = 0.1 * smooth(_p.distanceTo(L.aim) / 0.05); pole.x += Math.sin(st.yaw) * fwd; pole.z += Math.cos(st.yaw) * fwd;
        if (L.yo) pole.applyAxisAngle(_yUp, L.yo * 0.4);           // (the shin shares a held foot's turn)
        solveTwoBone(L.hip, L.knee, L.foot, L.aim, pole, 1);
        setWorldQuat(L.foot, L.footQ);
      }
      // the sole's points where they really are now (the roll from heel to ball holds the next point from here)
      L.heelW.copy(L.heelLocal).applyMatrix4(L.foot.matrixWorld); L.ballW.copy(L.ballLocal).applyMatrix4(L.foot.matrixWorld); L.heelW.add(L.drift); L.ballW.add(L.drift); L.solved = true;
      if (L.locked) {
        const P = L.lockKind === 'heel' ? _v.copy(L.heelW) : L.lockKind === 'ball' ? _v.copy(L.ballW) : worldPos(L.foot, _v).add(L.drift);
        P.y -= L.land;                                  // (a foot settling straight down onto its lock is not sliding)
        L.slide = Math.max(L.slide, P.distanceTo(L.lockAt));
      }
    }
  }
  /** A turn's yaw past the clip's own (a turn or a curve scaled to the angle she needs): taken about the one foot that
   *  carries her (its held point), so the held point does not move and the other foot, in the air, lands turned. How much of it
   *  when was laid out as the clip began (planPay); what is left over (a clip cut short, a cross-fade) follows as a spring does. With
   *  both feet down whatever still turns her dies away between them. */
  const _pay = { x: 0, v: 0 };
  function payTurn(dt) {
    if (!(dt > 0) || st.mode === 'blendturn') return;
    const down = legs.filter(L => L.locked && L.contact > 0.5), L = down.length === 1 ? down[0] : null, P = st.pay, cur = P && motion.current === P.name ? motion.action(P.name) : null; let a = 0;
    if (P && !cur) st.pay = null;
    if (cur) { const x = paid(P, cur.time); a = x - P.done; P.done = x; st.turnDebt -= a; st.payV = a / dt; }
    else if (L && Math.abs(st.turnDebt) > 1e-5) { _pay.x = -st.turnDebt; _pay.v = st.payV || 0; follow(_pay, 0, 9, dt); a = _pay.x + st.turnDebt; st.payV = _pay.v; st.turnDebt = -_pay.x; }
    else if (st.payV) { const k = Math.exp(-16 * dt); a = st.payV * (1 - k) / 16; st.payV *= k; st.turnDebt -= a; if (Math.abs(st.payV) < 1e-3) st.payV = 0; }
    // turning over one foot: her place is brought back over the point it holds (what the scaled turn or the cross-fade left
    // between them), so that the leg is where the clip has it; as softly begun as ended
    if (st.mode === 'turn' && L && L.lockKind !== 'ankle') {
      const A = pivotA(L, L.lockKind), h = st.back || (st.back = { x: { x: 0, v: 0 }, z: { x: 0, v: 0 } });
      for (const k of ['x', 'z']) { const e = A[k] - L.lockP[k]; h[k].x = e; st[k] += follow(h[k], 0, 12, dt) - e; }
    } else if (st.back) for (const k of ['x', 'z']) { const h = st.back[k], q = Math.exp(-16 * dt); st[k] += h.v * (1 - q) / 16; h.v *= q; }
    if (Math.abs(a) < 1e-7) return;
    if (L) _g.copy(L.lockP); else if (down.length === 2) _g.copy(down[0].lockP).add(down[1].lockP).multiplyScalar(0.5); else _g.set(st.x, 0, st.z);
    const c = Math.cos(a), s = Math.sin(a), dx = st.x - _g.x, dz = st.z - _g.z;
    st.x = _g.x + dx * c + dz * s; st.z = _g.z - dx * s + dz * c; st.yaw = wrapAngle(st.yaw + a);
  }
  /** Lean: her body leans into her own acceleration (a start, a stop, a bend), at most BEHAVIOUR.leanMaxDeg, critically
   *  damped; the head is turned back so that it stays level. */
  function lean(dt) {
    const v = st.vel, ln = st.lean;
    if (!(dt > 0)) return;
    // (a long frame, a jump or a hitch: no acceleration is read from it; her velocity is taken afresh)
    if (dt > 0.1) { v.x = (st.x - st.lx) / dt; v.z = (st.z - st.lz) / dt; v.ax = v.az = 0; }
    const flat = st.mode === 'walk' || st.mode === 'start' || st.mode === 'stop' || st.mode === 'idle';
    // her own velocity (her place), smoothed over a step's pulse; its change in her frame
    const vx = (st.x - st.lx) / dt, vz = (st.z - st.lz) / dt;
    const nvx = approach(v.x, vx, 0.22, dt), nvz = approach(v.z, vz, 0.22, dt);
    const ax = (nvx - v.x) / dt, az = (nvz - v.z) / dt; v.x = nvx; v.z = nvz;
    v.ax = approach(v.ax, ax, 0.12, dt); v.az = approach(v.az, az, 0.12, dt);
    const c = Math.cos(st.yaw), s = Math.sin(st.yaw);
    const fwd = v.ax * s + v.az * c, side = v.ax * c - v.az * s;            // + ahead, + toward her left (+X)
    const M = BEHAVIOUR.leanMaxDeg, k = BEHAVIOUR.leanPerMs2;
    let gx = flat ? clamp(fwd * k, -M, M) : 0, gz = flat ? clamp(side * k, -M, M) : 0;
    const g = Math.hypot(gx, gz); if (g > M) { gx *= M / g; gz *= M / g; }
    // critically damped (natural frequency 7 rad/s), stepped exactly (stable at any frame time)
    const om = 7, ex = Math.exp(-om * dt);
    for (const [key, goal] of [['x', gx], ['z', gz]]) {
      const kv = key === 'x' ? 'vx' : 'vz';
      const e0 = ln[key] - goal, v0 = ln[kv], c1 = v0 + om * e0;
      ln[key] = clamp(goal + (e0 + c1 * dt) * ex, -M, M); ln[kv] = (v0 - om * c1 * dt) * ex;
    }
    const pitch = ln.x * D2R, roll = ln.z * D2R;           // forward lean (degrees), lean toward her left
    if (Math.abs(pitch) + Math.abs(roll) < 1e-4) return;
    const right = _v.set(c, 0, -s), fw = _w.set(s, 0, c);
    _q.setFromAxisAngle(right, pitch); _q2.setFromAxisAngle(fw, -roll); _q.multiply(_q2);
    // (above the waist only: the waist carries her skirt, which must not swing against her legs)
    const spine = [['spine03', 0.45], ['spine02', 0.35], ['spine01', 0.2]];
    for (const [n, k2] of spine) { const b = B(n); if (b) rotateWorld(b, _q2.identity().slerp(_q, k2), false); }
    const sp = B('spine03'); if (sp) sp.updateMatrixWorld(true);
    // the head level: undo the lean at the neck
    const nk = B('neck01');
    if (nk) { _q.invert(); rotateWorld(nk, _q, true); }
  }
  function placeShadow() {
    const g = st.y;
    shadow.position.set(st.x, g + 0.012, st.z); shadow.updateMatrixWorld();
    // plane space: x = world x - st.x, y = -(world z - st.z) (the plane is turned flat)
    const fl = legs[0].foot, fr = legs[1].foot;
    worldPos(fl, _v); worldPos(fr, _w);
    shadowU.uFeet.value.set(_v.x - st.x, -(_v.z - st.z), _w.x - st.x, -(_w.z - st.z));
    shadowU.uLift.value.set(clamp((_v.y - floorAt(_v.x, _v.z) - legs[0].ankleY) / 0.25, 0, 1), clamp((_w.y - floorAt(_w.x, _w.z) - legs[1].ankleY) / 0.25, 0, 1));
    let cx = 0, cz = 0, r = 0, fp = null;
    if (skirtTips.length) {
      for (const b of skirtTips) { worldPos(b, _v); cx += _v.x; cz += _v.z; }
      cx /= skirtTips.length; cz /= skirtTips.length;
      for (const b of skirtTips) { worldPos(b, _v); r += Math.hypot(_v.x - cx, _v.z - cz); }
      r = r / skirtTips.length + 0.08;
    } else if (sheets && sheets.active && (fp = sheets.footprint(st.y))) { cx = fp.x; cz = fp.z; r = fp.r + 0.08; }
    else if (opts.hem && (fp = opts.hem(st.y))) { cx = fp.x; cz = fp.z; r = fp.r + 0.08; }
    else { worldPos(rootBone, _v); cx = _v.x; cz = _v.z; r = 0.32; }
    shadowU.uHem.value.set(cx - st.x, -(cz - st.z), clamp(r, 0.2, 0.8));
  }
  // the eyes lead where a clip says (its gaze marks: idle_lookaround, the turns, a gesture), in her frame at the clip's
  // start; attention on a visitor wins as it engages
  function gazeOf(name, t, yaw0) {
    const mk = name ? motion.marks(name).gaze : null;
    if (!mk || !Array.isArray(mk.keys) || !mk.keys.length || !headBone) return null;
    const sac = clamp(+mk.saccade_s || 0.07, 0.01, 0.5);
    let i = -1; for (let k = 0; k < mk.keys.length; k++) if (+mk.keys[k].t <= t) i = k;
    if (i < 0) return null;
    const val = (k) => [+mk.keys[k].yaw_deg || 0, +mk.keys[k].pitch_deg || 0];
    const cur = val(i), prev = i ? val(i - 1) : cur, u = smooth((t - mk.keys[i].t) / sac);
    const yaw = prev[0] + (cur[0] - prev[0]) * u, pitch = prev[1] + (cur[1] - prev[1]) * u;
    _w.copy(headFwd).applyQuaternion(worldQuat(headBone, _q));
    const headYaw = wrapAngle(Math.atan2(_w.x, _w.z) - yaw0) / D2R;
    return [clamp(yaw - headYaw, -20, 20), clamp(-pitch, -15, 15)];
  }
  function gazeMark() {
    const ls = motion.layerState;
    if (ls.name && st.layer && st.layer.name === ls.name && ls.w > 0.05) { const g = gazeOf(ls.name, ls.time, st.layer.yaw); if (g) return g; }
    const name = motion.current; if (!name || st.clipStart.name !== name) return null;
    const a = motion.action(name); if (!a) return null;
    return gazeOf(name, a.time, st.clipStart.yaw);
  }
  /** Stopped across the edge of a step (the still tier in the middle of a flight): the nearest place where both her
   *  feet stand whole on one floor, or null when she already does. */
  function wholeFloor() {
    const c = Math.cos(st.yaw), s = Math.sin(st.yaw);
    const flat = (x, z) => { const g = ground(x, z); for (const a of [-0.13, 0.13]) for (const b of [-0.08, 0.08, 0.25]) if (Math.abs(ground(x + a * c + b * s, z - a * s + b * c) - g) > 0.02) return false; return true; };
    if (flat(st.x, st.z)) return null;
    for (let r = 0.04; r <= 1; r += 0.04) for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, x = st.x + Math.sin(a) * r, z = st.z + Math.cos(a) * r;
      if (flat(x, z) && (!planner || planner.clearance([x, z]) >= 0)) return [x, z];
    }
    return null;
  }
  function poseStill() {
    // (in the middle of a flight: a little past its last edge on her way, so that she neither stands across a step nor
    // has one under her toes when she goes on)
    let w = null;
    if (st.mode === 'flight' && st.flight && st.path) {
      const p = st.path; let left = Math.max(0, st.flight.fl.edges[st.flight.fl.n - 1].dGoal - 0.4);
      for (let i = p.length - 1; i > 0; i--) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (left <= d || i === 1) { const k = Math.min(1, left / (d || 1)); w = [p[i][0] + (p[i - 1][0] - p[i][0]) * k, p[i][1] + (p[i - 1][1] - p[i][1]) * k]; break; } left -= d; }
      if (w) { st.x = w[0]; st.z = w[1]; }
    }
    w = wholeFloor() || w; if (w) { st.x = w[0]; st.z = w[1]; st.lx = st.x; st.lz = st.z; st.y = ground(st.x, st.z); }
    motion.hold('idle_breathe', 0);
    // (the feet afresh: nothing left of a swing, a lift over an edge or a held heading)
    if (st.rs.leg) abortRestep();
    st.shift.set(0, 0, 0); st.drop = 0;
    for (const L of legs) { L.locked = false; L.rel = 0; L.yo = 0; L.off.set(0, 0, 0); L.clr = 0; L.under = 0; L.land = 0; L.gs = null; L.unplanted = false; }
    if (phys) { phys.restPose(); phys.enabled = false; }
    if (sheets) sheets.setTier('still');
    face.rest();
    st.body = st.y; st.bodyV = 0;
    object.position.set(st.x, st.y, st.z); object.rotation.y = st.yaw; object.updateMatrixWorld(true);
    feet(0);
    object.updateMatrixWorld(true);
    placeShadow();
    st.stillPosed = true;
  }
  /** Back from the still tier (whatever she was doing then): she stands where she is, her feet let go and planted
   *  again, and a trip she was on goes on from here a moment later. */
  function backFromStill(why = 'back from the still tier') {
    const goal = st.goal;
    st.called = null; st.path = null; st.goal = null; st.hold = null; st.edges = []; st.flights = []; st.after = null; st.join = null; st.align = null; st.turnDebt = 0;
    st.stepStart = null; st.flight = null; st.rise = 0; st.shuffle = null; st.sit = st.pose = null;
    if (st.rs.leg) abortRestep();
    for (const L of legs) { L.locked = false; L.rel = 0; L.yo = 0; L.off.set(0, 0, 0); L.fresh = true; L.gs = null; }
    st.y = ground(st.x, st.z); st.body = st.y; st.bodyV = 0; st.drop = 0;
    toIdle(0.3);
    note(why);
    if (goal) st.resume = { goal, at: st.timer + 0.4 };
  }
  /** She was moved from outside (more than BEHAVIOUR.jump in a frame): a trip goes on from where she is now (planned
   *  again, within BEHAVIOUR.goOnS), a step clip or a flight ends, and she is no longer "at" a place she is not at. */
  function movedFromOutside(d) {
    st.jumps++;
    note('moved from outside (' + d.toFixed(2) + ' m)');
    st.body = ground(st.x, st.z); st.bodyV = 0; st.drop = 0; st.align = null; st.join = null;
    if (st.rs.leg) abortRestep();
    if (st.mode === 'shuffle') { st.shuffle = null; st.mode = 'idle'; }
    if (st.sit) { st.sit = st.pose = null; toIdle(0.25); }
    const goal = st.goal;
    if (st.mode === 'step' || st.mode === 'flight') { st.stepStart = null; st.rise = 0; st.flight = null; }
    if (goal) {
      // a trip: planned again from here; she goes on at once from a walk, or from standing after a moment
      const p = planner ? planTo(goal.pos) : null;
      // (her way behind her: she stops and turns to it first, rather than walk a curve the wrong way)
      const ahead = p && p.length > 1 && Math.abs(wrapAngle(headingTo(p[1]) - st.yaw)) < 1.6;
      if (ahead && (st.mode === 'walk' || st.mode === 'start')) { setPath(aimed(p, goal)); note('goes on to ' + goal.id + ' from here'); return; }
      st.path = null; st.goal = null; st.edges = []; st.flights = []; st.hold = null; st.after = null;
      toIdle(0.25);
      st.resume = { goal, at: st.timer + 0.3 };
    } else if (st.place) {
      const p = places.find(q => q.id === st.place);
      if (p && Math.hypot(p.pos[0] - st.x, p.pos[1] - st.z) > 0.6) st.place = nearestPlace(0.6);
      if (st.mode !== 'idle' && st.mode !== 'wait') toIdle(0.25);
    }
  }

  const api = {
    object, shadow, motion, phys, sheets, face, attention: att, soft, bones, legs, state: st, places, materials,
    /** Resolves once every sheet is built and its drawn copy patched (at once unless made with opts.defer). */
    ready,
    get fade() { return fade.value; },
    /** Something put on her later (an outfit): it takes part in the dissolve and stays out of the shadow map. */
    adopt(o) { o.traverse(q => { if (q.isMesh) { q.castShadow = false; for (const m of Array.isArray(q.material) ? q.material : [q.material]) dissolving(m); } }); },
    setFade(k) { fade.value = clamp(+k || 0, 0, 1); },
    setWind(w) { if (phys) phys.setWind(w); if (sheets) sheets.setWind(w); },
    setTier(name) {
      const was = st.tier;
      st.tier = name;
      face.low = name === 'low';
      if (phys) { phys.enabled = name !== 'still'; phys.setRate(name === 'low' ? 30 : 60); }
      if (sheets) sheets.setTier(name);
      // (still and back between two frames: the still pose was never taken, so nothing was broken off: she walks on)
      if (name !== 'still') { const posed = st.stillPosed; st.stillPosed = false; if (was === 'still' && posed) backFromStill(); }
    },
    get tier() { return st.tier; },
    setFace(w) { face.setFace(w); return api; },
    speak(curve, audio) { return face.speak(curve, audio); },
    goTo(id) { return goTo(id, 'asked'); },
    /** Under way already: the goal has moved (somebody she follows walks on). The new way is taken from the stride she is in when
     *  it lies ahead of her and no step or flight is close; else false, and she goes on to where she was going. */
    retarget(id) {
      const p = places.find(q => q.id === id);
      if (!p || !planner || st.mode !== 'walk' || st.attending || st.hold || nextFlight()) return false;
      const way = planTo(p.pos);
      if (!way || way.length < 2 || pathLength(way) < 1.6 || Math.abs(wrapAngle(headingTo(way[1]) - st.yaw)) > 1.3) return false;
      st.called = null; st.goal = p; st.arriveRetry = 0; setPath(aimed(way, p)); note('goes on to ' + id + ', which has moved'); return true;      // (aimed: her turn there takes steps too, and ends on the place)
    },
    /** An errand: a walk to one of her places that an open talk does not stop. -> { id, state: 'going' | 'there' | 'ended', why },
     *  kept up to date while she is on her way: 'there' only when she really stands at the place. */
    errand,
    /** Give the errand up: with a talk open she stops at her next step and turns back to whom she speaks with. */
    dropErrand(why = 'given up') { endErrand('ended', why); },
    /** Look at a point of the world for some seconds (eyes, head; her body too if it lies far round), then back. -> looking? */
    lookAt(p, seconds = 5) {
      const [x, y, z] = Array.isArray(p) ? p : p ? [p.x, p.y, p.z] : [];
      if (![x, y, z].every(Number.isFinite) || st.tier === 'still') return false;
      if (st.errand || !(st.mode === 'idle' || st.mode === 'wait')) return false;
      st.glance = { x, y, z, until: st.timer + clamp(+seconds || 5, 0.5, 12), turned: false }; return true;
    },
    /** Another way at once, wherever she is on her old one (sent home on her way to him, called back on her way out): from the stride
     *  she is in when it lies ahead of her, else she stops within a step, turns and goes. In the middle of a step or a flight: false,
     *  nothing has changed, and she can be asked again a moment later. */
    redirect(id) {
      const p = places.find(q => q.id === id), m = st.mode; if (!p || !planner) return false;
      if (api.retarget(id)) return true;
      if (/^(idle|wait|shuffle|lead)$/.test(m)) return goTo(id, 'asked');
      if (!/^(walk|start|stop|turn|blendturn)$/.test(m) || !planTo(p.pos)) return false;
      st.waitFor = st.pendingGo = st.resume = st.called = null; st.crossing = false; st.hold = null; st.arriveRetry = 0;
      if (m === 'turn' || m === 'blendturn') { st.after = () => { if (!goTo(id, 'asked')) cancelTrip('no way there'); }; note('turns to go to ' + id); return true; }
      st.goal = p; st.join = null; note('stops, to go to ' + id);        // (arrive(): she is not there, so she goes on from where she stands)
      if (m === 'stop') { st.stopReason = 'short'; st.stopEdge = null; } else if (!stopSoon(BEHAVIOUR.stopWithin[1])) stopWalk(true);
      return true;
    },
    /** Wherever she is on her way: it is over, she stops within a step (at the end of a flight she is on), turns to the visitor and stands there. */
    standHere(why = 'stays here') { if (/^(idle|wait)$/.test(st.mode) && !st.goal && !st.waitFor && !st.pendingGo && !st.resume) return false; st.called = why; return true; },
    /** An upper-body gesture (a clip marked layer "upper": its name, or its name without "gesture_") over whatever her
     *  legs do while she stands, talks or idles; eased in and out over BEHAVIOUR.gestureFade, one at a time, her eyes
     *  following its gaze marks. opts.at: seconds from now. Unknown names are ignored with one log line. -> started? */
    gesture(name, o = {}) { return gesture(name, { at: Math.max(0, +o.at || 0), why: 'asked' }); },
    /** The gesture clips this motion file has (their names without "gesture_"). */
    gestures() { return gestureNames.map(n => n.replace(/^gesture_/, '')); },
    /** While she walks: a look back over her shoulder at the visitor, for `secs`. */
    glance(secs = 1.7) { st.glanceTill = st.timer + secs; },
    /** Set down somewhere else, unseen: the trip she was on is over (without this she would walk on to where it led). */
    settle() { if (!st.goal && !st.pendingGo && !st.resume && !st.waitFor && /^(idle|wait)$/.test(st.mode)) return; st.goal = st.pendingGo = st.resume = st.waitFor = null; backFromStill('set down here'); },
    /** Who says where she goes when nobody speaks with her: where({ place, d: metres to the visitor, t }) -> a place's id, or null to stay. */
    lives(where) { st.lives = typeof where === 'function' ? where : null; },
    /** Busy with something in the room: she (he) stands where she stands, minds nobody's nearness and does none of the small things of standing about, until work(false). An errand still takes her away. */
    work(on = true) { st.work = !!on; if (on) { st.glance = null; if (motion.layerState.name) motion.layerStop(BEHAVIOUR.gestureCut); st.pendingGesture = null; } },
    /** Keep the eyes and the head on a point ({ x, y, z }, the caller moves it), or null. */
    watch(p) { st.watch = p || null; },
    /** One small step on the spot, feet lifted one after the other: metres in the world, at most half a metre. Only while standing. -> begun? */
    sidestep(dx, dz, secs = 1.1) {
      const d = Math.hypot(dx, dz); if (st.mode !== 'idle' || st.rs.leg || d < 0.04) return false; const k = Math.min(1, 0.5 / d), x = st.x + dx * k, z = st.z + dz * k; if ((planner && planner.clearance([x, z]) < -0.05) || Math.abs(ground(x, z) - st.y) > 0.03) return false;
      st.shuffle = { vx: dx * k, vz: dz * k, t: 0, dur: secs, moved: 0, back: 'idle', side: true }; st.mode = 'shuffle'; st.rs.done = 0; st.rs.wait = 1; return true;
    },
    /** Something in the hand: holds(dt, hand) is asked every frame, after the clips, and says where the hand is (hand.js, apply), or null for this frame. side 'R'; null: nothing is held. -> the hand, or null */
    hold(fn, side = 'R') { st.holds = typeof fn === 'function' ? fn : null; if (st.holds && !(st.hand && st.hand.side === side)) st.hand = createHand({ bones, side }); if (!st.hand) st.holds = null; return st.hand || null; },
    get sits() { return canSit; },
    /** Stay where she is (no wandering) until stay(false). */
    stay(on = true) { st.stay = !!on; },
    /** Pose analysis (from the clips' marks where the motion file has them), in slices of at most ~8 ms; then the first pose. */
    async prepare({ renderer, camera, scene, targets = [null], yieldFn } = {}) {
      await ready;
      await analyseContacts(yieldFn);
      if (yieldFn) await yieldFn();
      st.y = ground(st.x, st.z); st.body = st.y; st.lx = st.x; st.lz = st.z;
      object.position.set(st.x, st.y, st.z); object.rotation.y = st.yaw;
      if (st.tier === 'still') poseStill();
      else { play('idle_breathe', { fade: 0.01 }); api.step(0, 1 / 60, null); }
      if (renderer && camera && scene) {
        const jobs = [];
        const prev = renderer.getRenderTarget();
        try {
          for (const t of targets) { renderer.setRenderTarget(t); jobs.push(renderer.compileAsync(object, camera, scene)); jobs.push(renderer.compileAsync(shadow, camera, scene)); }
        } finally { renderer.setRenderTarget(prev); }
        await Promise.all(jobs.map(p => p.catch(() => {})));
      }
    },
    /** One step of the mind and body. cam: the visitor's camera (or null). ctx: { focused, chat (the chat panel is open
     *  for her), speaking }. */
    step(t, dt, cam, ctx = {}) {
      if (st.tier === 'still') { if (!st.stillPosed) poseStill(); return; }
      const t0 = performance.now();
      dt = Math.min(Math.max(dt, 0), 0.1);
      st.frame++;
      st.focused = !!ctx.focused; st.chat = !!ctx.chat; st.attending = (st.focused || st.chat) && !(st.errand && st.errand.begun);
      if (ctx.speaking !== undefined) st.speaking = !!ctx.speaking;
      if (ctx.level !== undefined) face.level = ctx.level;
      if (cam) {
        visitor.x = cam.position.x; visitor.z = cam.position.z; visitor.y = cam.position.y;
        visitor.d = Math.hypot(visitor.x - st.x, visitor.z - st.z);
        visitor.ang = wrapAngle(Math.atan2(visitor.x - st.x, visitor.z - st.z) - st.yaw);
        visitor.near = visitor.d < 8 && visitor.y - st.y > -0.8 && visitor.y - st.y < 3;       // (someone on the floor under hers or over it is not beside her)
        // how fast the visitor moves (smoothed): a visitor crossing her way is given a moment to clear it
        if (visitor.px !== null && dt > 0) {
          const vx = (visitor.x - visitor.px) / dt, vz = (visitor.z - visitor.pz) / dt, sp = Math.hypot(vx, vz);
          visitor.speed = sp > 8 ? 0 : approach(visitor.speed, sp, 0.25, dt);
          visitor.vx = sp > 8 ? 0 : approach(visitor.vx, vx, 0.25, dt); visitor.vz = sp > 8 ? 0 : approach(visitor.vz, vz, 0.25, dt);
        }
        visitor.px = visitor.x; visitor.pz = visitor.z;
      } else { visitor.near = false; visitor.d = 99; }
      st.engaged = visitor.d < 4.5 && Math.abs(visitor.ang) < 2.0;
      const moved = Math.hypot(st.x - st.lx, st.z - st.lz);
      if (moved > BEHAVIOUR.jump) movedFromOutside(moved);
      st.lx = st.x; st.lz = st.z;
      mind(dt);
      steer(dt);
      const t1 = performance.now();
      if (st.mode === 'walk') motion.warp = approach(motion.warp, warpTo, WARP_T, dt);
      soft.stand(dt, st.mode === 'idle' || st.mode === 'wait' ? 1 : 0, st.mode === 'walk' ? 1 : 0, (st.mode === 'walk' ? 1 : st.mode === 'start' ? 0.6 : 0) * (1 - clamp((Math.abs(att.state.spine) - 2) / 6, 0, 1)), motion.warp);     // (her arms nearer only while her chest is ahead: turned to a visitor beside her, it brings one hand to her side by itself)
      // (how far what lies over the player took each foot last frame, before the clips write her bones anew)
      for (const L of legs) if (L.put) { worldPos(L.foot, _v).sub(L.put); if (_v.lengthSq() > 4e-4) _v.set(0, 0, 0); L.drift.copy(_v); }
      const d = motion.update(dt * soft.pace);
      // the clip's travel is in her frame at the frame's start: turn it by the heading it was taken at, then turn
      const c = Math.cos(st.yaw), s = Math.sin(st.yaw);
      st.x += d.dx * c + d.dz * s; st.z += -d.dx * s + d.dz * c;
      // a turn or a curve played at another angle than its own: its own yaw now, the rest about the foot that carries her
      st.yaw = wrapAngle(st.yaw + d.dyaw); st.clipYaw = d.dyaw;
      if (st.yawK !== 1 && (st.mode === 'turn' || (st.mode === 'walk' && st.cycle && !motion.table.get(st.cycle).loop))) st.turnDebt += (st.yawK - 1) * d.dyaw;
      // a join's alignment: her place moved over the cross-fade so the new clip has the held foot where it stands
      if (st.align) { const A = st.align, k = Math.min(1, dt / Math.max(1e-3, A.left)); st.x += A.dx * k; st.z += A.dz * k; A.dx *= 1 - k; A.dz *= 1 - k; A.left -= dt; if (A.left <= 0) st.align = null; }
      // her place is on the floor under her; her body's height follows her feet (or a step clip's or a flight's rise)
      makeSpace(st, ctx.neighbours, planner, dt);
      st.y = ground(st.x, st.z);
      if (sheets && Math.abs(st.y - sheetFloor) > 0.5) { sheetFloor = st.y; sheets.forgetFloor(); }     // (the cloth remembers the floor round her: another storey is another floor)
      body(dt, d.dy || 0);
      object.position.set(st.x, st.y, st.z); object.rotation.y = st.yaw;
      if (phys) phys.restPose();
      const t2 = performance.now();
      feet(dt);
      payTurn(dt);
      if (st.turnDebt !== 0 && Math.abs(st.turnDebt) < 1e-5) st.turnDebt = 0;
      const t3 = performance.now();
      lean(dt); soft.trunk(dt, object);
      // attention: the lead of a turn (the new heading, eyes first), else the visitor's eye within a few metres
      // (further while they speak with her) and not behind her; walking, the way a little ahead
      const reach = st.chat ? 8 : 5.5;
      let target = cam && visitor.d < reach ? cam.position : null;
      let engage = target ? clamp((reach - visitor.d) / 1.5, 0, 1) * (st.mode === 'walk' || st.mode === 'start' ? 0.5 : 1) : 0;
      const look = st.glance && st.timer < st.glance.until ? st.glance : st.watch || (st.bump?.until > st.timer ? st.bump : null);
      if (look) { target = _g.set(look.x, look.y, look.z); engage = 1; }
      const leading = st.lead && !(!look && st.lead.why === 'turn' && target && st.attending && Math.abs(visitor.ang) < 1.75);
      if (leading) {
        // a point along her new heading, at her eye's height
        // (a heading far round: looked toward on the side she turns by, as far as her neck goes)
        const LD = st.lead; LD.left -= wrapAngle(st.yaw - LD.last); LD.last = st.yaw;
        const ly = st.yaw + clamp(LD.left, -1.75, 1.75); LD.x = st.x + Math.sin(ly) * 3; LD.z = st.z + Math.cos(ly) * 3;
        _p.set(LD.x, st.body + 1.55, LD.z); target = _p; engage = 1;
      } else if (!target && st.path && (st.mode === 'walk' || st.mode === 'start') && !st.flight) {
        const P = lookahead(2.5); _p.set(P[0], ground(P[0], P[1]) + 0.3, P[1]); target = _p; engage = 0.55;
      }
      // a look over her shoulder at whoever walks behind her, as far round as she can (glance())
      const back = !leading && cam && st.timer < st.glanceTill && (st.mode === 'walk' || st.mode === 'start') && !st.flight;
      if (back) { const gy = st.yaw + clamp(visitor.ang, -1.7, 1.7); _p.set(st.x + Math.sin(gy) * 3, cam.position.y - 0.05, st.z + Math.cos(gy) * 3); target = _p; engage = 1; }
      // (a lead brings her attention in at once: each part then moves at its own pace, the eyes first)
      // (her clip's own turn of the head while a turn is led, eased in and out so that the hand-over never jumps)
      const turning = st.mode === 'turn' || st.mode === 'lead'; let own = 0;
      // (manner.gaze 'each': in a talk close by most of the clip's own turn is taken off too: the face is toward whom he or she speaks with)
      const near = eachEye && target && !leading && !look && st.mode === 'idle' ? clamp((3.2 - Math.hypot(target.x - st.x, target.z - st.z)) / 1.2, 0, 1) : 0;
      if ((turning || near > 0) && headBone) { _w.copy(headFwd).applyQuaternion(worldQuat(headBone, _q)); own = clamp(wrapAngle(Math.atan2(_w.x, _w.z) - st.yaw) / D2R, -90, 90); if (!turning) own *= 0.7 * near; }
      st.ownHead = approach(st.ownHead, own, 0.02, dt);
      const g = att.update(dt, target, object, { engage, contact: !leading && !look, rise: leading ? (st.lead.why === 'curve' ? 0.45 : 0.04) : look ? 0.25 : 0.45, lead: !!leading || turning, own: st.ownHead, hold: near, aside: pastBy ? beside(target && !leading && !look && !back, dt) : 0 });
      if (st.leadLog) {
        const LL = st.leadLog, tt = +(st.timer - LL.t0).toFixed(3);
        if (LL.eyes === null && Math.abs(g.eyes[0]) > 5) LL.eyes = tt;
        if (LL.head === null && Math.abs(g.head[0]) > 5) LL.head = tt;
        if (LL.chest === null && Math.abs(g.spine) > 2) LL.chest = tt;
        if (LL.feet === null && legs.some(L => !L.locked && L.contact < 0.5)) LL.feet = tt;
        if (tt > 3) st.leadLog = null;
      }
      const gm = gazeMark(); st.gaze = gm;
      const led = (e) => (gm ? [e[0] + (gm[0] - e[0]) * (1 - g.weight), e[1] + (gm[1] - e[1]) * (1 - g.weight)] : e);
      if (eachEye) { const e = aimEyes(target, g, dt); face.update(t, dt, { L: led(e.L), R: led(e.R) }, near * g.weight); } else face.update(t, dt, led(g.eyes));
      soft.arms(dt, object);
      object.updateMatrixWorld(true);
      if (st.holds) { const h = st.holds(dt, st.hand); if (h) st.hand.apply(h, _w.set(Math.sin(st.yaw), 0, Math.cos(st.yaw))); }
      const ls = motion.layerState; if (!ls.name && st.layer) st.layer = null; else if (st.layer) { st.layer.w = ls.w; st.layer.time = ls.time; }
      const t4 = performance.now();
      if (phys && phys.enabled) { phys.setFloor(st.y + 0.004); phys.update(dt); }
      const t5 = performance.now();
      if (sheets) sheets.update(dt, st.y + 0.004);
      const t6 = performance.now();
      placeShadow();
      if (opts.collider) { opts.collider.x = st.x; opts.collider.z = st.z; }
      st.lx = st.x; st.lz = st.z;
      for (const L of legs) worldPos(L.foot, L.put || (L.put = new THREE.Vector3()));
      const t7 = performance.now();
      const C = st.cost;
      C.mind = t1 - t0; C.clips = t2 - t1; C.feet = t3 - t2; C.attention = t4 - t3; C.chains = t5 - t4; C.sheets = t6 - t5; C.other = t7 - t6;
      st.sheetMs = C.sheets; st.physMs = C.chains + C.sheets;
      st.scriptMs = t7 - t0;
    },
    /** Head world position (for the focus pose, the label). */
    head(out = new THREE.Vector3()) { const h = B('head'); return h ? worldPos(h, out) : out.set(st.x, st.y + 1.6, st.z); },
    dispose() {
      try { motion.dispose(); } catch (e) { /* freed */ }
      if (sheets) { try { sheets.dispose(); } catch (e) { /* freed */ } }
      object.removeFromParent(); shadow.removeFromParent();
      freeGltf(gltf);
      if (opts.motion) freeGltf(opts.motion);
      shadowG.dispose(); shadowM.dispose();
      bones.clear();
    },
  };
  return api;
}
