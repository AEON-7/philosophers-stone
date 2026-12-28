// Exhibits: the things a persona dreams, made visible.  `createMedia(ctx)` -> ctx.media
//
//   painting({ url, w?, h?, title?, height = 2.2, maxW?, maxH?, lamp? })   image in a gilt frame, picture light
//   sculpture({ url, height = 1.8, plinth = true })                          GLB on a plinth, slow turn, veiled fallback
//   screen({ url, poster?, w = 4.8 })                                        video with play() / pause() / toggleMute()
//   stele({ title, text })                                                   inscribed stone with a gilt glyph band
//   musicSource({ url, title })                                              bronze lyre that glows with its music
//   skyTexture(url)                                                          equirectangular texture for a dreamed sky
//
// Every builder returns a kit Part ({ object, colliders, slots, ground }) plus
//   hit       invisible ray target carrying userData.interact = { kind, id, title, sub, data, focus, act? }
//   interact  the same object (its `focus` is computed from where the Part stands in the world)
//   floorY    set by whoever places the Part when the floor is not at the Part's own base
//   update(t, dt, camera), dispose(), ready (promise: settled once the media has loaded or failed)
// Local frame: the exhibit faces +Z, y = 0 is the floor it stands on (wall pieces: y = 0 is the picture centre).
import { THREE } from './engine.js';
import { Profile, lathe, merge, place, prep, box, cyl, TAU } from './geo.js';

const MAX_TEX = 2048;
let activeScreen = null;              // one playing video across the whole app
let gltfLoader = null;                // lazily imported GLTFLoader (shared)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fin = (v, d) => (Number.isFinite(v) ? v : d);

export function createMedia(ctx) {
  const { M, K, F, engine } = ctx;
  const renderer = engine.renderer;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);
  const shadows = engine.tier.shadows > 0;
  const shared = M.uniforms;          // uTime lives here (M.update(t) is called every frame by main.js)
  const live = new Set();             // every Part made and not yet disposed (stats, exhibit lab)

  // ---------------------------------------------------------------- texture cache (ref counted)
  const texCache = new Map();
  function acquire(url) {
    let e = texCache.get(url);
    if (!e) {
      const tex = new THREE.Texture();
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
      tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
      tex.userData.shared = true;     // disposeTree leaves it alone; release() frees it
      e = { url, tex, refs: 0, w: 0, h: 0, failed: false };
      e.ready = new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        // decode off the main thread before the image is uploaded, so the upload does not decode synchronously
        img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => {
          let src = img; const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          const k = Math.min(1, MAX_TEX / Math.max(w, h, 1));
          if (k < 1) {
            const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c;
          }
          if (e.disposed) return resolve(e);
          tex.image = src; tex.needsUpdate = true; e.w = w; e.h = h;
          resolve(e);
        });
        img.onerror = () => { e.failed = true; reject(new Error('image could not be loaded')); };
        img.src = url;
      });
      e.ready.catch(() => {});
      texCache.set(url, e);
    }
    e.refs++;
    return e;
  }
  function release(e) {
    if (!e) return;
    if (--e.refs <= 0) { e.disposed = true; e.tex.dispose(); texCache.delete(e.url); }
  }

  // ---------------------------------------------------------------- shared procedural textures
  /** Soft wash of light thrown on a wall by a picture lamp: bright under the lamp, fading down and out. */
  const washTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d'); const img = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const u = (x + 0.5) / 128 * 2 - 1, v = 1 - (y + 0.5) / 128;            // v: 0 bottom .. 1 top
      const side = Math.exp(-u * u * 2.6);
      const vert = Math.pow(clamp(v, 0, 1), 1.6) * (1 - Math.pow(clamp((v - 0.9) / 0.1, 0, 1), 2));
      const a = clamp(side * vert, 0, 1);
      const i = (y * 128 + x) * 4; img.data[i] = 255; img.data[i + 1] = 214; img.data[i + 2] = 160; img.data[i + 3] = Math.round(a * 255);
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true;
    return t;
  })();
  /** A dark screen waiting to be played: deep indigo with a faint gilt play glyph. */
  const idleScreenTex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 288;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(256, 144, 10, 256, 144, 300); gr.addColorStop(0, '#1d1a33'); gr.addColorStop(1, '#06050c');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 288);
    g.strokeStyle = 'rgba(214,180,110,0.55)'; g.lineWidth = 3; g.beginPath(); g.arc(256, 144, 44, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(232,200,130,0.7)'; g.beginPath(); g.moveTo(244, 122); g.lineTo(276, 144); g.lineTo(244, 166); g.closePath(); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true;
    return t;
  })();
  // Stand-ins so an exhibit's final material exists (and is compiled with the realm) before its media arrives:
  // a shader variant depends on the KIND of texture (an image, or a video, which is decoded in the shader),
  // never on its contents, so swapping in the real texture later compiles nothing.
  const blankTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 1;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true;
    return t;
  })();
  const videoKind = new THREE.Texture();                 // never drawn: only lends a material the video variant
  videoKind.isVideoTexture = true; videoKind.update = () => {}; videoKind.colorSpace = THREE.SRGBColorSpace; videoKind.userData.shared = true;
  const warmGeo = new THREE.PlaneGeometry(0.001, 0.001); warmGeo.userData.shared = true;
  /** An invisible mesh wearing `mat`: never drawn, but engine.ready() compiles every material in the scene, hidden
   *  ones included, so the material a piece will switch to on arrival is compiled while the realm is still veiled. */
  function warmHolder(mat) { const m = new THREE.Mesh(warmGeo, mat); m.visible = false; m.matrixAutoUpdate = false; m.name = 'warm'; return m; }
  /** Compile an object's materials for the scene it is about to join, without blocking a frame when the browser can
   *  compile in parallel (KHR_parallel_shader_compile), for the target the world is drawn into. Resolves when ready. */
  function compileFor(obj, scene) {
    if (!scene || !renderer.compileAsync) return Promise.resolve();
    const prev = renderer.getRenderTarget(); let p = null;
    try { if (engine.composer) renderer.setRenderTarget(engine.composer.readBuffer); p = renderer.compileAsync(obj, engine.camera, scene); }
    catch (e) { p = null; }
    finally { renderer.setRenderTarget(prev); }
    return Promise.resolve(p).catch(() => {});
  }
  const sceneOf = (o) => { while (o && o.parent) o = o.parent; return o && o.isScene ? o : null; };

  // ---------------------------------------------------------------- materials
  /** Picture material: the image, lit by its own lamp (emissive copy of the image, brighter at the top). */
  function pictureMaterial(tex) {
    const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xfff1de, emissiveIntensity: 0.5, roughness: 0.64, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= mix( 0.52, 1.12, smoothstep( 0.0, 1.0, vMapUv.y ) );`);
    };
    m.customProgramCacheKey = () => 'ex-picture';
    return m;
  }
  /** The "awaiting a dream" surface: dark velvet ground, a slow gilt shimmer and a faint sigil. */
  function awaitingMaterial(aspect) {
    const m = new THREE.MeshStandardMaterial({ color: 0x15111f, roughness: 0.78, metalness: 0 });
    const u = { uAspect: { value: aspect }, uSeed: { value: (live.size * 0.37) % 1 } };
    m.userData.ex = u;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, { uTime: shared.uTime, uNoiseA: shared.uNoiseA });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vExUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvExUv = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vExUv; uniform float uTime, uAspect, uSeed; uniform sampler2D uNoiseA;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec2 q = vExUv; vec2 c = ( q - 0.5 ) * vec2( uAspect, 1.0 );
          float r = length( c );
          float n = texture( uNoiseA, q * vec2( uAspect, 1.0 ) * 0.45 + vec2( uTime * 0.003 + uSeed, uSeed ) ).g;
          float sweep = fract( uTime * 0.035 + uSeed );
          float band = exp( - pow( abs( ( q.x * 0.8 + q.y * 0.5 ) - sweep * 2.2 + 0.25 ), 2.0 ) * 26.0 );
          float ring = smoothstep( 0.010, 0.0, abs( r - 0.17 ) ) + 0.55 * smoothstep( 0.007, 0.0, abs( r - 0.235 ) );
          float pulse = 0.65 + 0.35 * sin( uTime * 0.5 + uSeed * 6.0 );
          vec3 gold = vec3( 1.0, 0.76, 0.42 );
          diffuseColor.rgb *= 0.8 + 0.4 * n;
          totalEmissiveRadiance += gold * ( band * 0.07 * ( 0.6 + n ) + ring * 0.09 * pulse ) + vec3( 0.022, 0.018, 0.045 ) * ( 1.0 - r * 1.2 );
        }`);
    };
    m.customProgramCacheKey = () => 'ex-awaiting';
    return m;
  }

  // ---------------------------------------------------------------- helpers
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  function proxy(geo, pos) { const m = new THREE.Mesh(geo, proxyMat); m.position.set(pos[0], pos[1], pos[2]); return m; }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();

  /** Base Part with interact + focus computed from where the Part stands. */
  function basePart(kind, o, { anchor, dist, fov = 55 }) {
    const object = new THREE.Group(); object.name = 'exhibit-' + kind;
    const part = { object, colliders: [], slots: [], ground: () => 0, kind, anchor, viewDist: dist, floorY: undefined, ready: Promise.resolve(), _upd: [], _disp: [] };
    const interact = {
      kind, id: o.id || (o.data && o.data.id) || kind + '-' + live.size, title: o.title || (o.data && o.data.title) || '', sub: o.sub || '',
      data: o.data || { title: o.title || '', caption: o.caption || '' },
    };
    Object.defineProperty(interact, 'focus', { enumerable: true, configurable: true, get: () => focusWorld(part, fov) });
    part.interact = interact;
    part.update = (t, dt, cam) => { for (const f of part._upd) f(t, dt, cam); };
    part.dispose = () => { if (part.disposed) return; part.disposed = true; live.delete(part); for (const f of part._disp) { try { f(); } catch (e) { /* already gone */ } } };
    live.add(part);
    return part;
  }
  function focusWorld(part, fov) {
    const o = part.object; o.updateWorldMatrix(true, false);
    const m = o.matrixWorld, A = part.anchor;
    const look = _a.set(A[0], A[1], A[2]).applyMatrix4(m);
    const y0 = Math.max(look.y, m.elements[13]) + 0.5;
    const floorAt = (x, z) => probeFloor(part, x, z, y0) ?? part.floorY ?? (m.elements[13] + (part.baseY || 0));
    // the floor first (at the Part's own viewing distance), then step back for high-hung pieces so they are not
    // seen from straight below; re-probe there in case the floor changes (a step, a podium edge)
    let pos = _b.set(A[0], A[1], A[2] + part.viewDist).applyMatrix4(m);
    let floor = floorAt(pos.x, pos.z);
    const dist = Math.max(part.viewDist, (look.y - floor - 1.65) * 1.75);
    if (dist > part.viewDist + 0.01) { pos = _b.set(A[0], A[1], A[2] + dist).applyMatrix4(m); floor = floorAt(pos.x, pos.z); }
    return { pos: [pos.x, floor + 1.65, pos.z], look: [look.x, look.y, look.z], fov };
  }
  /** The real floor in front of an exhibit, found by a downward ray through the scene it stands in
   *  (realms that pass no ground function still get viewing poses at the right height). Cached per Part and spot. */
  const ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), _o = new THREE.Vector3();
  function probeFloor(part, x, z, y0) {
    const key = Math.round(x * 50) + ',' + Math.round(z * 50);
    const cache = part._floors || (part._floors = new Map());
    if (cache.has(key)) return cache.get(key);
    let root = part.object; while (root.parent) root = root.parent;
    let found = null;
    if (root.isScene) {
      ray.set(_o.set(x, y0, z), DOWN); ray.far = y0 + 3; ray.near = 0; ray.camera = engine.camera;
      let hits = []; try { hits = ray.intersectObject(root, true); } catch (e) { hits = []; }
      for (const h of hits) {
        const o = h.object, mt = o.material;
        if (!o.isMesh || o.isSprite || mt === proxyMat || (mt && (mt.visible === false || mt.transparent || mt.colorWrite === false))) continue;
        let vis = true; for (let p = o; p; p = p.parent) if (p.visible === false) { vis = false; break; }
        if (!vis || h.point.y > y0 - 0.2) continue;
        found = h.point.y; break;
      }
      if (cache.size > 8) cache.clear();
      cache.set(key, found);                // only cached once the Part stands in a scene
    }
    return found;
  }
  function addHit(part, geo, pos) {
    const h = proxy(geo, pos); h.userData.interact = part.interact; part.object.add(h); part.hit = h;
    return h;
  }
  function staticMesh(geo, mat, cast = true) {
    const m = new THREE.Mesh(geo, typeof mat === 'string' ? M.get(mat) : mat);
    m.castShadow = cast && shadows; m.receiveShadow = shadows; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
  function freeTree(root) {
    root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) { if (m.userData && m.userData.shared) continue; for (const k in m) { const v = m[k]; if (v && v.isTexture && !(v.userData && v.userData.shared) && !(m.isSpriteMaterial && k === 'map')) v.dispose(); } m.dispose(); }   // sprite maps are F's shared halo
    });
  }

  // ---------------------------------------------------------------- painting
  /** Gilt-framed image.  Sizes in metres: `height` is the picture height wanted, `maxW`/`maxH` the box it must fit
   *  (a wall slot), `w`/`h` the image's pixel size when known (aspect before load). `lamp:false` for easels. */
  function painting(o = {}) {
    const url = o.url || null;
    let aspect = o.w && o.h ? o.w / o.h : (url ? 4 / 3 : 3 / 4);
    const maxW = fin(o.maxW, Infinity), maxH = fin(o.maxH, Infinity), wantH = fin(o.height, 2.2);
    // the picture plus its gilt frame fits the box (a wall slot or niche), not just the picture
    const frameW = (w, h) => clamp(0.05 + Math.max(w, h) * 0.04, 0.08, 0.28);
    const fit = (a) => {
      let h = Math.min(wantH, maxH), w = h * a;
      for (let k = 0; k < 3; k++) { const fw = frameW(w, h); if (w + 2 * fw > maxW) { w = Math.max(0.2, maxW - 2 * fw); h = w / a; } if (h + 2 * fw > maxH) { h = Math.max(0.2, maxH - 2 * fw); w = h * a; } }
      return [w, h];
    };
    let [w, h] = fit(aspect);
    const part = basePart('painting', { ...o, title: o.title || (url ? 'Untitled dream' : 'Awaiting a dream'),
      sub: o.sub ?? (url ? '' : 'an empty frame'),
      data: o.data || (url ? { title: o.title } : { caption: 'A frame kept for the next painting dreamed here.' }) }, { anchor: [0, 0, 0], dist: 3 });
    part.baseY = -1.6;
    const grp = part.object;
    let frameGrp = null, pic = null, wash = null, entry = null;
    const awaitMat = awaitingMaterial(aspect);
    // the final picture material exists from the start (on a blank stand-in) and is compiled with the realm;
    // when the image arrives only its texture is swapped in, so no shader is compiled while the visitor walks
    const finalMat = url ? pictureMaterial(blankTex) : null;
    let picMat = awaitMat;
    if (finalMat) grp.add(warmHolder(finalMat));
    const hitGeo = new THREE.BoxGeometry(1, 1, 0.3);
    const hit = addHit(part, hitGeo, [0, 0, 0.12]);

    function build() {
      if (frameGrp) { grp.remove(frameGrp); freeTree(frameGrp); }
      frameGrp = new THREE.Group(); frameGrp.matrixAutoUpdate = false;
      const fw = frameW(w, h);
      const fr = K.frame({ w, h, frame: fw, mat: 'gold', pictureMaterial: picMat });
      pic = fr.picture; pic.material = picMat;
      frameGrp.add(fr.object);
      // backing board (seen from behind on easels, shadow-catching edge on walls)
      frameGrp.add(staticMesh(place(box(w + fw * 2, h + fw * 2, 0.03), [0, -(h / 2 + fw), -0.032]), 'bronze'));
      // picture lamp: gilt arm + hood over the top edge, and the wash it throws on the wall
      if (o.lamp !== false) {
        const top = h / 2 + fw, hoodL = clamp(w * 0.42, 0.35, 1.6);
        const arm = merge([
          place(cyl(0.012, 0.012, 0.36, 8), [0, 0, 0], [Math.PI / 2 - 0.5, 0, 0]),
          place(box(0.06, 0.05, 0.03), [0, -0.025, 0]),
        ]);
        place(arm, [0, top + 0.02, 0.0]);
        const hood = place(new THREE.CylinderGeometry(0.045, 0.045, hoodL, 16, 1, false, 0, Math.PI * 1.25), [0, 0, 0], [0, 0, Math.PI / 2]);
        place(hood, [0, top + 0.2, 0.32]);
        const caps = [-1, 1].map(s => place(cyl(0.05, 0.05, 0.012, 16), [0, 0, 0], [0, 0, Math.PI / 2]).translate(s * hoodL / 2, top + 0.2, 0.32));
        frameGrp.add(staticMesh(merge([arm, prep(hood), ...caps]), 'gold', false));
        // a warm strip under the hood (the bulb)
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(hoodL * 0.9, 0.012, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.48).multiplyScalar(1.15), fog: false }));
        bulb.position.set(0, top + 0.17, 0.32); bulb.matrixAutoUpdate = false; bulb.updateMatrix(); frameGrp.add(bulb);
        if (o.wash !== false) {
          const wm = new THREE.MeshBasicMaterial({ map: washTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: url ? 0.13 : 0.08, fog: true, color: 0xffe2b8 });
          wash = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.45 + 0.6, h * 1.35 + 0.9), wm);
          wash.position.set(0, 0.25, -0.045); wash.renderOrder = 2; wash.matrixAutoUpdate = false; wash.updateMatrix();
          wash.userData.noAO = true; frameGrp.add(wash);
        }
      }
      frameGrp.updateMatrix();
      grp.add(frameGrp);
      hit.scale.set(w + fw * 2, h + fw * 2, 1); hit.updateMatrix();
      part.size = { w, h, frame: fw };
      part.viewDist = clamp(Math.max(h * 1.55, w * 0.95) + 0.9, 2.4, 9);
      part.slots = [];
    }
    build();
    if (url) {
      entry = acquire(url);
      part.ready = entry.ready.then(e => {
        if (part.disposed) return;
        const a = e.w && e.h ? e.w / e.h : aspect;
        finalMat.map = e.tex; finalMat.emissiveMap = e.tex;     // same kind of texture: no new shader variant
        picMat = finalMat;
        // only a new frame shape changes what casts shadows (a static shadow map redraws the whole scene: a hitch)
        if (Math.abs(a - aspect) / aspect > 0.02) { aspect = a; [w, h] = fit(aspect); build(); renderer.shadowMap.needsUpdate = true; }
        else { pic.material = picMat; }
        // awaitMat is kept until the Part goes: disposing it now could free its shader program, which the next
        // empty frame would then have to compile again
        if (wash) wash.material.opacity = 0.13;
      }).catch(() => {
        if (part.disposed) return;
        part.interact.sub = 'the image could not be found';
      });
    }
    part._disp.push(() => { freeTree(frameGrp); hitGeo.dispose(); awaitMat.dispose(); if (finalMat) finalMat.dispose(); release(entry); });
    return part;
  }

  // ---------------------------------------------------------------- sculpture
  /** A veiled form: a shrouded figure under drapery (loading, failed or missing model). */
  function veiledGeometry(H) {
    const pts = [[0.0, 0], [0.30, 0], [0.31, 0.025], [0.28, 0.12], [0.235, 0.36], [0.205, 0.58], [0.225, 0.69], [0.215, 0.76],
      [0.13, 0.815], [0.105, 0.845], [0.118, 0.9], [0.112, 0.955], [0.07, 0.99], [0.0, 1.0]].map(([r, y]) => [r * H, y * H, 0, false]);
    const g = lathe(pts, 64);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y / H;
      const fold = 1 + (0.07 * Math.sin(a * 7 + t * 5) + 0.035 * Math.sin(a * 13 - t * 9)) * (1 - t) * (t < 0.83 ? 1 : 0.2);
      p.setXYZ(i, x * fold, y, z * fold * 0.78);
    }
    g.computeVertexNormals();
    return g;
  }
  function sculpture(o = {}) {
    const url = o.url || (o.buffer ? 'buffer' : null), H = fin(o.height, 1.8);
    const plH = o.plinth === false ? 0 : fin(o.plinthHeight, 1.0);
    const part = basePart('sculpture', { ...o, title: o.title || (url ? 'Untitled form' : 'A veiled form'), sub: o.sub ?? (url ? '' : 'awaiting a dream') },
      { anchor: [0, plH + H * 0.55, 0], dist: clamp(H * 1.5 + 1.6, 2.6, 9) });
    const grp = part.object;
    if (plH > 0) {
      const pw = clamp(H * 0.42, 0.75, 1.8);
      const pl = K.plinth({ w: pw, h: plH, stone: o.stone || 'travertine' });
      grp.add(pl.object); part.colliders = pl.colliders;
    } else part.colliders = [{ type: 'circle', x: 0, z: 0, r: 0.45 }];
    const turn = new THREE.Group(); turn.position.y = plH; grp.add(turn);
    const veil = staticMesh(veiledGeometry(Math.min(H, 2.2)), M.get('alabaster', { glow: 0.18, glowColor: 0xd8c8ff }));
    turn.add(veil);
    addHit(part, new THREE.CylinderGeometry(Math.max(0.5, H * 0.3), Math.max(0.5, H * 0.3), plH + H, 10), [0, (plH + H) / 2, 0]);
    let model = null;
    const spin = o.spin ?? 0.08;
    part._upd.push((t, dt) => { if (model && spin) turn.rotation.y += dt * spin; });
    if (url || o.buffer) {
      part.ready = (gltfLoader ||= import('../../vendor/three/addons/loaders/GLTFLoader.js').then(m => new m.GLTFLoader()))
        .then(loader => (o.buffer ? loader.parseAsync(o.buffer, '') : loader.loadAsync(url)))
        .then(async gltf => {
          if (part.disposed) { freeTree(gltf.scene); return; }
          const m = gltf.scene;
          // a model's materials are only known once it arrives: compile them for this scene (in parallel where the
          // browser can) before it joins the scene, so it appears without a stall
          await compileFor(m, sceneOf(grp));
          if (part.disposed) { freeTree(m); return; }
          model = m;
          const bb = new THREE.Box3().setFromObject(model), size = bb.getSize(new THREE.Vector3());
          const k = H / Math.max(size.y, 1e-3);
          model.scale.setScalar(k);
          const c = bb.getCenter(new THREE.Vector3());
          model.position.set(-c.x * k, -bb.min.y * k, -c.z * k);
          // shadows are static: a turning model would wear its own first-pose shadow as a hard split, so it casts but never receives
          model.traverse(m => { if (m.isMesh) { m.castShadow = shadows; m.receiveShadow = shadows && !spin; for (const mt of [].concat(m.material || [])) { if ('envMapIntensity' in mt) mt.envMapIntensity = 1.0; } } });
          turn.remove(veil); veil.geometry.dispose();
          turn.add(model);
          renderer.shadowMap.needsUpdate = true;
        })
        .catch(() => { if (!part.disposed) part.interact.sub = 'the form could not be found; it stays veiled'; });
    }
    part._disp.push(() => { freeTree(grp); });
    return part;
  }

  // ---------------------------------------------------------------- screen
  function screen(o = {}) {
    const url = o.url || null;
    const W = fin(o.w, 4.8), aspect = o.pw && o.ph ? o.pw / o.ph : 16 / 9, Hh = W / aspect;
    const part = basePart('screen', { ...o, title: o.title || 'A screen', sub: o.sub ?? (url ? '' : 'awaiting a dream') },
      { anchor: [0, 0, 0], dist: clamp(W * 1.25 + 1, 3.5, 12), fov: 58 });
    part.baseY = -1.6;
    const grp = part.object;
    const fr = K.frame({ w: W, h: Hh, frame: 0.16, mat: 'bronze' });
    const mat = new THREE.MeshBasicMaterial({ map: idleScreenTex, color: 0xd8d8d8 });
    fr.picture.material.dispose(); fr.picture.material = mat;
    grp.add(fr.object);
    // the playing material decodes video in the shader (a different variant from an image): made and compiled up
    // front with a video-kind stand-in, worn from the first decoded frame; the idle one only ever swaps images
    const playMat = url ? new THREE.MeshBasicMaterial({ map: videoKind, color: 0xd8d8d8 }) : null;
    if (playMat) grp.add(warmHolder(playMat));
    grp.add(staticMesh(place(box(W + 0.4, Hh + 0.4, 0.06), [0, -(Hh / 2 + 0.2), -0.065]), 'bronze'));
    // a faint cool spill of light under the screen when it plays
    const glow = F.glow({ color: 0x9fb4ff, size: W * 1.4, intensity: 0 }); glow.position.set(0, 0, 0.6); grp.add(glow);
    let posterEntry = null;
    if (o.poster) { posterEntry = acquire(o.poster); posterEntry.ready.then(e => { if (!part.disposed) mat.map = e.tex; }).catch(() => {}); }
    let video = null, vtex = null, playing = false, wantMuted = true;
    function ensure() {
      if (video) return;
      video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.loop = true; video.preload = 'none';
      video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
      video.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;opacity:0;pointer-events:none';
      video.src = url; document.body.appendChild(video);
      vtex = new THREE.VideoTexture(video); vtex.colorSpace = THREE.SRGBColorSpace;
      playMat.map = vtex;
      video.addEventListener('playing', () => { if (part.disposed) return; fr.picture.material = playMat; });
    }
    const handle = {
      get playing() { return playing; },
      play(opts = {}) {
        if (!url || part.disposed) return Promise.resolve(false);
        ensure();
        if (activeScreen && activeScreen !== handle) activeScreen.pause();
        activeScreen = handle;
        if (opts.sound !== undefined) wantMuted = !opts.sound;
        video.muted = wantMuted || !!ctx.shot;
        playing = true;
        return video.play().then(() => true).catch(() => { video.muted = true; return video.play().then(() => true).catch(() => { playing = false; return false; }); });
      },
      pause() { if (video) video.pause(); playing = false; if (activeScreen === handle) activeScreen = null; },
      toggle(opts) { return playing ? (handle.pause(), Promise.resolve(false)) : handle.play(opts); },
      toggleMute() { wantMuted = !wantMuted; if (video) video.muted = wantMuted; return !wantMuted; },
      get muted() { return wantMuted; },
    };
    Object.assign(part, { play: handle.play, pause: handle.pause, toggle: handle.toggle, toggleMute: handle.toggleMute, handle });
    const soundOn = () => { try { return localStorage.getItem('empyrean-sound') !== 'off' && (!ctx.audio || ctx.audio.enabled !== false); } catch (e) { return true; } };
    if (url) {
      part.interact.act = (arg) => {
        if (arg && arg.toggle) handle.toggle({ sound: soundOn() });
        else if (!playing) handle.play({ sound: soundOn() });
      };
      Object.defineProperty(part.interact, 'playing', { enumerable: false, get: () => playing });
    }
    addHit(part, new THREE.BoxGeometry(W + 0.3, Hh + 0.3, 0.3), [0, 0, 0.12]);
    let gl = 0;
    part._upd.push((t, dt) => { gl += ((playing ? 0.18 : 0) - gl) * (1 - Math.exp(-dt * 2)); glow.material.color.setRGB(0.62 * gl, 0.7 * gl, 1.0 * gl); });
    if (url && o.data && o.data.small) {
      const at = new THREE.Vector3(); let met = false;
      part._upd.push((t, dt, cam) => { if (!cam) return; const d = grp.getWorldPosition(at).distanceTo(cam.position); if (d < 8 && !met) { met = true; handle.play({ sound: false }); } else if (d > 14) { met = false; if (playing) handle.pause(); } });
    }
    part._disp.push(() => {
      if (activeScreen === handle) activeScreen = null;
      if (video) { try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* gone */ } video.remove(); video = null; }
      if (vtex) vtex.dispose();
      if (playMat) playMat.dispose();
      release(posterEntry);
      freeTree(grp);
    });
    part.size = { w: W, h: Hh };
    return part;
  }

  // ---------------------------------------------------------------- stele
  /** Deterministic glyph strokes from a string: a band of abstract letters (the HUD card shows the real text). */
  function glyphStrokes(text, width, rowH, rows = 2) {
    const strokes = [];
    const chars = Array.from(String(text || 'awaiting a dream').toLowerCase().replace(/\s+/g, ' ')).slice(0, 48);
    const perRow = Math.max(4, Math.floor(width / (rowH * 0.78)));
    const lines = []; let cur = [];
    for (const ch of chars) { if (cur.length >= perRow) { lines.push(cur); cur = []; if (lines.length >= rows) break; } cur.push(ch); }
    if (cur.length && lines.length < rows) lines.push(cur);
    const SEG = [[0, 0, 1, 0], [0, 1, 1, 1], [0, 2, 1, 2], [0, 0, 0, 2], [1, 0, 1, 2], [0.5, 0, 0.5, 2], [0, 0, 1, 2], [0, 2, 1, 0], [0, 1, 0.5, 2], [0.5, 2, 1, 1], [0, 0, 0.5, 1], [0.5, 1, 1, 0]];
    lines.forEach((line, li) => {
      const gw = width / perRow, x0 = -line.length * gw / 2;
      line.forEach((ch, k) => {
        if (ch === ' ') return;
        let hsh = ch.charCodeAt(0) * 2654435761 >>> 0;
        const n = 2 + (hsh % 3);
        for (let s = 0; s < n; s++) {
          hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177) >>> 0;
          const [ax, ay, bx, by] = SEG[hsh % SEG.length];
          const cx = x0 + (k + 0.5) * gw, cy = -li * rowH * 1.25;
          const sx = gw * 0.5, sy = rowH * 0.36;
          strokes.push([cx + (ax - 0.5) * sx, cy + (ay - 1) * sy, cx + (bx - 0.5) * sx, cy + (by - 1) * sy]);
        }
      });
    });
    return strokes;
  }
  function stele(o = {}) {
    const H = fin(o.height, 2.1), small = H < 1.2;
    const W = small ? H * 0.62 : clamp(H * 0.43, 0.7, 1.4), D = W * 0.26;
    const part = basePart('inscription', { ...o, title: o.title || 'An inscription', data: o.data || { text: o.text || '' } },
      { anchor: [0, H * 0.62, 0], dist: clamp(H * 0.9 + 1.4, 2.2, 5) });
    const grp = part.object;
    const stone = [], gold = [];
    const baseH = H * 0.1;
    stone.push(box(W * 1.36, baseH * 0.6, D * 2.2, { occBottom: 0.4 }), place(box(W * 1.2, baseH * 0.4, D * 1.8), [0, baseH * 0.6, 0]));
    // tapered slab
    const slabH = H * 0.72;
    const slab = new THREE.BoxGeometry(W, slabH, D, 1, 4, 1); slab.translate(0, slabH / 2, 0);
    const sp = slab.attributes.position; for (let i = 0; i < sp.count; i++) { const t = sp.getY(i) / slabH; sp.setX(i, sp.getX(i) * (1 - 0.08 * t)); sp.setZ(i, sp.getZ(i) * (1 - 0.1 * t)); }
    slab.computeVertexNormals(); stone.push(place(prep(slab), [0, baseH, 0]));
    // cornice + pediment cap with acroteria
    const capY = baseH + slabH;
    stone.push(place(box(W * 1.04, H * 0.035, D * 1.25), [0, capY, 0]), place(box(W * 1.12, H * 0.03, D * 1.35), [0, capY + H * 0.035, 0]));
    const tri = new THREE.Shape(); const hw = W * 0.56, ph = H * 0.11;
    tri.moveTo(-hw, 0); tri.lineTo(hw, 0); tri.lineTo(0, ph); tri.lineTo(-hw, 0);
    const tg = new THREE.ExtrudeGeometry(tri, { depth: D * 1.2, bevelEnabled: false }); tg.translate(0, 0, -D * 0.6); prep(tg);
    stone.push(place(tg, [0, capY + H * 0.065, 0]));
    for (const [x, y] of [[0, capY + H * 0.065 + ph], [-hw, capY + H * 0.065], [hw, capY + H * 0.065]]) {
      const a = lathe(new Profile(0.0, 0, 3).to(W * 0.05, 0).ovolo(W * 0.05, W * 0.02).to(0, W * 0.16), 12); place(a, [x, y, 0]); gold.push(a);
    }
    // glyph band near the top of the slab: a recessed field framed by a fillet, gilt strokes inside
    const bandY = baseH + slabH * 0.8, bandW = W * 0.8, rowH = Math.min(0.11, slabH * 0.07);
    const zf = D / 2 * (1 - 0.1 * 0.8) + 0.002;
    for (const [x0, y0, x1, y1] of glyphStrokes(o.title, bandW, rowH, small ? 1 : 2)) {
      const len = Math.hypot(x1 - x0, y1 - y0) + 0.012, ang = Math.atan2(y1 - y0, x1 - x0);
      const s = new THREE.BoxGeometry(len, 0.011, 0.006); s.rotateZ(ang); s.translate((x0 + x1) / 2, bandY + (y0 + y1) / 2, zf); gold.push(prep(s));
    }
    const fy = bandY + rowH * 0.6, fy2 = bandY - rowH * (small ? 1.0 : 2.2);
    for (const y of [fy, fy2]) { const l = new THREE.BoxGeometry(bandW + 0.08, 0.008, 0.006); l.translate(0, y, zf); gold.push(prep(l)); }
    const stoneMat = typeof o.stone === 'string' ? M.get(o.stone) : (o.stone || M.get('alabaster'));
    grp.add(staticMesh(merge(stone), stoneMat));
    grp.add(staticMesh(merge(gold), 'gold', false));
    part.colliders = [{ type: 'circle', x: 0, z: 0, r: Math.max(W, D * 2.2) * 0.62 }];
    addHit(part, new THREE.BoxGeometry(W * 1.3, H, D * 2.4), [0, H / 2, 0]);
    part._disp.push(() => freeTree(grp));
    return part;
  }

  // ---------------------------------------------------------------- music source (bronze lyre)
  function lyreGeometry(S) {
    const bronze = [], gold = [];
    // sound box: a rounded shell
    const sb = lathe(new Profile(0, 0, 4).to(0.2 * S, 0).ovolo(0.06 * S, 0.04 * S).up(0.04 * S).cavetto(0.05 * S, -0.08 * S).to(0, 0.17 * S), 32);
    sb.scale(1, 1, 0.45); bronze.push(sb);
    // two curved arms (horns)
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([[0.12, 0.1], [0.27, 0.32], [0.23, 0.56], [0.3, 0.78], [0.4, 0.84]].map(([x, y]) => new THREE.Vector3(s * x * S, y * S, 0)));
      const tube = new THREE.TubeGeometry(curve, 40, 0.042 * S, 12, false); bronze.push(prep(tube));
      const tip = new THREE.SphereGeometry(0.056 * S, 14, 10); tip.translate(s * 0.4 * S, 0.84 * S, 0); gold.push(prep(tip));
    }
    // crossbar (yoke) and tailpiece
    const yoke = new THREE.CylinderGeometry(0.028 * S, 0.028 * S, 0.58 * S, 12); yoke.rotateZ(Math.PI / 2); yoke.translate(0, 0.74 * S, 0); gold.push(prep(yoke));
    gold.push(place(box(0.22 * S, 0.03 * S, 0.05 * S), [0, 0.15 * S, 0.035 * S]));
    return { bronze: merge(bronze), gold: merge(gold) };
  }
  function musicSource(o = {}) {
    const url = o.url || null;
    const plH = o.plinth === false ? 0 : fin(o.plinthHeight, 1.05);
    const S = fin(o.scale, 1.35);
    const part = basePart('music', { ...o, title: o.title || 'A lyre', sub: o.sub ?? (url ? '' : 'awaiting a dream') },
      { anchor: [0, plH + 0.5 * S, 0], dist: 2.6 });
    const grp = part.object;
    if (plH > 0) { const pl = K.plinth({ w: 0.8, h: plH, round: true, stone: o.stone || 'travertine' }); grp.add(pl.object); part.colliders = pl.colliders; }
    else part.colliders = [{ type: 'circle', x: 0, z: 0, r: 0.4 }];
    const g = lyreGeometry(S);
    const ly = new THREE.Group(); ly.position.y = plH; ly.matrixAutoUpdate = false; ly.updateMatrix(); grp.add(ly);
    ly.add(staticMesh(g.bronze, 'bronze')); ly.add(staticMesh(g.gold, 'gold', false));
    // strings: unlit gilt threads whose brightness follows the music
    const strMat = new THREE.MeshBasicMaterial({ color: 0xc9a24a });
    const sg = [];
    for (let k = 0; k < 7; k++) { const x = (k - 3) * 0.042 * S; const c = new THREE.CylinderGeometry(0.0035 * S, 0.0035 * S, 0.58 * S, 4); c.translate(x, 0.45 * S, 0.035 * S); sg.push(c); }
    const strings = new THREE.Mesh(merge(sg.map(c => prep(c))), strMat); strings.matrixAutoUpdate = false; strings.updateMatrix(); ly.add(strings);
    const glow = F.glow({ color: 0xffc27a, size: 1.6 * S, intensity: 0.05 }); glow.position.set(0, plH + 0.45 * S, 0.08); grp.add(glow);
    addHit(part, new THREE.CylinderGeometry(Math.max(0.45, 0.42 * S), Math.max(0.45, 0.42 * S), plH + 0.95 * S, 10), [0, (plH + 0.95 * S) / 2, 0]);
    let handle = null, userPaused = false, userStarted = false, lvl = 0, fallback = null;
    const audio = () => ctx.audio;
    function start() {
      if (!url || handle || part.disposed || ctx.shot) return;
      const A = audio();
      if (A && A.playAt) handle = A.playAt(url, grp, { loop: true, title: part.interact.title });
      else { fallback = new Audio(url); fallback.loop = true; fallback.play().catch(() => {}); handle = { stop() { fallback.pause(); fallback.removeAttribute('src'); fallback.load(); fallback = null; }, level: () => 0.3, get playing() { return true; } }; }
    }
    function stop() { if (handle) { try { handle.stop(); } catch (e) { /* gone */ } handle = null; } }
    if (url) {
      part.interact.act = (arg) => {
        const A = audio(); if (A && A.unlock) A.unlock();
        if (arg && arg.toggle) { if (handle) { userPaused = true; stop(); } else { userPaused = false; userStarted = true; start(); } }
        else if (!handle) { userPaused = false; userStarted = true; start(); }
      };
      Object.defineProperty(part.interact, 'playing', { enumerable: false, get: () => !!handle });
    }
    const wp = new THREE.Vector3();
    part._upd.push((t, dt, cam) => {
      // the nearest lyre wakes when a visitor comes close (if sound is on and unlocked); far ones sleep
      if (url && cam && !ctx.shot) {
        grp.getWorldPosition(wp); const d = wp.distanceTo(cam.position);
        const A = audio(), can = A && A.unlocked && A.enabled !== false;
        if (!handle && !userPaused && can && d < 11) start();
        if (handle && !userStarted && d > 38) stop();
        if (handle && userStarted && d > 70) { stop(); userStarted = false; }
      }
      const target = handle ? 0.25 + 1.4 * clamp(handle.level ? handle.level() : 0.3, 0, 1) : 0.06 + 0.03 * Math.sin(t * 0.8);
      lvl += (target - lvl) * (1 - Math.exp(-dt * 6));
      glow.material.color.setRGB(1.0 * lvl * 0.5, 0.76 * lvl * 0.5, 0.48 * lvl * 0.5);
      strMat.color.setRGB(0.79 + lvl * 0.9, 0.64 + lvl * 0.6, 0.29 + lvl * 0.25);
    });
    part._disp.push(() => { stop(); strMat.dispose(); freeTree(grp); });
    return part;
  }

  // ---------------------------------------------------------------- dreamed sky
  function skyTexture(url) {
    const tex = new THREE.Texture();
    tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.ready = new Promise((resolve, reject) => {
      const img = new Image(); img.decoding = 'async';
      img.onload = () => { tex.image = img; tex.needsUpdate = true; resolve(tex); };
      img.onerror = () => reject(new Error('sky image could not be loaded'));
      img.src = url;
    });
    tex.userData.ready.catch(() => {});
    return tex;
  }

  return {
    painting, sculpture, screen, stele, musicSource, skyTexture,
    /** Free-standing helpers other modules may reuse. */
    awaitingMaterial, glyphStrokes,
    stats() { return { parts: live.size, textures: texCache.size, refs: [...texCache.values()].reduce((s, e) => s + e.refs, 0), video: !!activeScreen }; },
    /** Stop whatever video plays (realm change, settings). */
    pauseAll() { if (activeScreen) activeScreen.pause(); },
  };
}
