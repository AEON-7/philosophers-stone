// Empyrean engine: one WebGL2 renderer, one post chain, one loop.
// Realms hand it a scene and a "look" (exposure, bloom, fog, grade); it never builds world content.
import * as THREE from '../../vendor/three/three.module.js';
import { EffectComposer } from '../../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from '../../vendor/three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from '../../vendor/three/addons/postprocessing/GTAOPass.js';

export { THREE };

// Quality tiers. `scale` is the starting share of the device pixel ratio; dynamic resolution
// moves it between `minScale` and `scale` to hold `fps`.
export const TIERS = {
  high:  { name: 'high',  scale: 1.0,  minScale: 0.6,  maxPixelRatio: 2,   fps: 60, shadows: 2048, msaa: 4, ao: false, bloom: true,  fx: 1.0, detail: 2 },
  med:   { name: 'med',   scale: 0.85, minScale: 0.5,  maxPixelRatio: 1.5, fps: 60, shadows: 1024, msaa: 0, ao: false, bloom: true,  fx: 0.6, detail: 1 },
  low:   { name: 'low',   scale: 0.7,  minScale: 0.45, maxPixelRatio: 1,   fps: 30, shadows: 0,    msaa: 0, ao: false, bloom: false, fx: 0.3, detail: 0 },
  still: { name: 'still', scale: 0.8,  minScale: 0.8,  maxPixelRatio: 1,   fps: 0,  shadows: 0,    msaa: 0, ao: false, bloom: false, fx: 0.0, detail: 0 },
};

export const DEFAULT_LOOK = {
  toneMapping: 'agx',            // agx | aces | neutral
  exposure: 1.0,
  bloom: { strength: 0.35, radius: 0.6, threshold: 0.9 },
  ao: { radius: 1.6, intensity: 1.0, thickness: 1.0, scale: 1.0 },
  grade: { contrast: 1.06, saturation: 1.04, vignette: 0.32, grain: 0.035,
           shadows: [0.0, 0.0, 0.02], highlights: [0.02, 0.01, 0.0], fade: 0.0, fadeColor: [0, 0, 0] },
};

const TONE = { agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping };

// Display-referred finishing: contrast, saturation, split-tone, vignette, grain, and the
// full-screen fade used by realm transitions. Runs after tone mapping, in sRGB.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uContrast: { value: 1 }, uSaturation: { value: 1 },
    uVignette: { value: 0.3 }, uGrain: { value: 0.03 }, uShadows: { value: new THREE.Vector3() },
    uHighlights: { value: new THREE.Vector3() }, uFade: { value: 0 }, uFadeColor: { value: new THREE.Vector3() },
    uTexel: { value: new THREE.Vector2(1, 1) }, uFxaa: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uContrast, uSaturation, uVignette, uGrain, uFade, uFxaa;
    uniform vec3 uShadows, uHighlights, uFadeColor; uniform vec2 uTexel; varying vec2 vUv;
    float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 fxaa(vec2 uv){
      vec3 m = texture2D(tDiffuse, uv).rgb;
      float lm = luma(m);
      float ln = luma(texture2D(tDiffuse, uv + vec2(0.0, -uTexel.y)).rgb), ls = luma(texture2D(tDiffuse, uv + vec2(0.0, uTexel.y)).rgb);
      float le = luma(texture2D(tDiffuse, uv + vec2(uTexel.x, 0.0)).rgb), lw = luma(texture2D(tDiffuse, uv + vec2(-uTexel.x, 0.0)).rgb);
      float lo = min(lm, min(min(ln, ls), min(le, lw))), hi = max(lm, max(max(ln, ls), max(le, lw)));
      float range = hi - lo;
      if (range < max(0.0312, hi * 0.125)) return m;
      vec2 dir = vec2(-((ln + ls) - 2.0 * lm), (le + lw) - 2.0 * lm);
      dir = abs(dir.x) > abs(dir.y) ? vec2(0.0, sign(ls - ln)) : vec2(sign(le - lw), 0.0);
      vec2 off = dir * uTexel * 0.5;
      vec3 a = texture2D(tDiffuse, uv + off).rgb, b = texture2D(tDiffuse, uv - off).rgb;
      return mix(m, 0.5 * (a + b), clamp(range / hi * 1.6, 0.0, 0.75));
    }
    void main(){
      vec3 c = uFxaa > 0.5 ? fxaa(vUv) : texture2D(tDiffuse, vUv).rgb;
      float l = luma(c);
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.5) * uContrast + 0.5;
      c += uShadows * (1.0 - smoothstep(0.0, 0.45, l)) + uHighlights * smoothstep(0.55, 1.0, l);
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.95, dot(q, q) * 2.2);
      c += (hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 91.7) - 0.5) * uGrain;
      c = mix(c, uFadeColor, uFade);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

export function pickTier(renderer, asked) {
  if (asked && TIERS[asked]) return asked;
  let saved = null;
  try { saved = localStorage.getItem('empyrean-quality'); } catch (e) { /* private mode */ }
  if (saved && TIERS[saved]) return saved;
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '').toLowerCase();
  const mobile = /android|iphone|ipod|mobile/i.test(navigator.userAgent);
  if (/swiftshader|llvmpipe|software/.test(name)) return 'low';
  if (mobile) return 'med';
  if (/nvidia|geforce|rtx|radeon|apple m|apple gpu/.test(name) && !/intel/.test(name)) return 'high';
  return 'med';
}

export function createEngine(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x05060c, 1);
  const tierName = pickTier(renderer, opts.quality);
  const tier = TIERS[tierName];
  renderer.shadowMap.enabled = tier.shadows > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 3000);   // near 0.2: twice the depth precision at distance (less shimmer); the walker keeps 0.38 m from walls
  camera.position.set(0, 1.65, 10);
  const pmrem = new THREE.PMREMGenerator(renderer);

  // Drawn between realms (see release()): nothing in it, so it uploads and compiles nothing.
  const blank = new THREE.Scene();
  let scene = blank;
  let look = structuredClone(DEFAULT_LOOK);
  let scale = tier.scale;
  let composer = null, renderPass = null, aoPass = null, bloomPass = null, outputPass = null, gradePass = null;
  const frameFns = new Set();
  let running = false, raf = 0, last = 0, acc = 0, frames = 0, fpsAt = 0, fps = 0, msAvg = 16;
  // Dynamic resolution. The CANVAS keeps its full size for the whole session; only the internal render
  // targets change, and only at the start of a frame. Resizing a canvas clears it, and doing that after a
  // frame was drawn (or at all, on WebKit) shows a blank frame: a flicker.
  let sizeDirty = false, scaleWanted = null, overMs = 0, underMs = 0, holdUntil = 0, ceiling = Infinity, ceilingUntil = 0;
  let needsRender = true, readyFrames = -1, glimpsing = false, filming = null;
  // GPU frame time (EXT_disjoint_timer_query_webgl2 when exposed): measures everything the frame
  // submits, including passes realms render from onFrame (mirrors, probes).  Reported by info().gpuMs.
  const gl = renderer.getContext();
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let gpuQuery = null, gpuPending = null, gpuMs = 0;
  const fade = { value: 0, target: 0, speed: 3, color: [0, 0, 0], resolve: null };

  function size() {
    if (filming) return { w: filming.w, h: filming.h, pr: 1, ipr: 1 };
    const w = Math.max(2, canvas.clientWidth || window.innerWidth), h = Math.max(2, canvas.clientHeight || window.innerHeight);
    const pr = Math.min(window.devicePixelRatio || 1, tier.maxPixelRatio);
    return { w, h, pr, ipr: pr * scale };          // pr: the canvas; ipr: what the world is rendered at
  }

  function buildComposer() {
    const { w, h, pr, ipr } = size();
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    if (composer) { composer.dispose(); composer.renderTarget1?.dispose(); composer.renderTarget2?.dispose(); }
    const rt = new THREE.WebGLRenderTarget(Math.floor(w * ipr), Math.floor(h * ipr), { type: THREE.HalfFloatType, samples: tier.msaa });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(ipr);
    composer.setSize(w, h);
    renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    aoPass = null;
    if (tier.ao) {
      aoPass = new GTAOPass(scene, camera, Math.floor(w * ipr * 0.5), Math.floor(h * ipr * 0.5));
      // Keep sprites, additive/transparent effects, depth-less objects (sky) and anything tagged
      // userData.noAO out of the AO normal/depth pass; otherwise glows and light shafts cast AO squares.
      aoPass._overrideVisibility = function () {
        const cache = this._visibilityCache;
        this.scene.traverse(o => {
          if (!o.visible) return;
          const m = o.material;
          if (o.isPoints || o.isLine || o.isLine2 || o.isSprite || o.userData.noAO || (m && !Array.isArray(m) && (m.transparent || m.depthWrite === false || m.colorWrite === false))) { o.visible = false; cache.push(o); }
        });
      };
      composer.addPass(aoPass);
    }
    bloomPass = null;
    if (tier.bloom) {
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w * ipr * 0.5, h * ipr * 0.5), 0.3, 0.6, 0.9);
      // One pixel that is "not a number" or endless would be spread over the whole picture by the glow and turn it black (some
      // graphics chips give that where others don't: pow of a negative number). It stays one dark pixel instead.
      const pick = bloomPass.materialHighPassFilter, from = 'vec4 texel = texture2D( tDiffuse, vUv );';
      if (!pick.fragmentShader.includes(from)) console.warn('engine: the glow has no shield against broken pixels');
      pick.fragmentShader = pick.fragmentShader.replace(from, from + ' texel = vec4( texel.r > -1e4 && texel.r < 65000.0 ? texel.r : 0.0, texel.g > -1e4 && texel.g < 65000.0 ? texel.g : 0.0, texel.b > -1e4 && texel.b < 65000.0 ? texel.b : 0.0, texel.a );');
      // look.bloom.rim (share of the picture's width, 0: off): towards the edge of the picture a light gives less and less glow.  Else the glow of a bright edge that leaves the picture as one
      // walks past, which lies over the whole of it, goes out from one frame to the next.
      const end = 'gl_FragColor = mix( outputColor, texel, alpha );'; if (!pick.fragmentShader.includes(end)) console.warn('engine: the glow knows no rim');
      pick.uniforms.uRim = { value: 0 }; pick.uniforms.uWide = { value: 16 / 9 };
      pick.fragmentShader = ('uniform float uRim, uWide;\n' + pick.fragmentShader).replace(end, end + ' if ( uRim > 0.0 ) { vec2 rim = clamp( min( vUv, 1.0 - vUv ) / vec2( uRim, uRim * uWide ), 0.0, 1.0 ); rim *= rim * ( 3.0 - 2.0 * rim ); gl_FragColor.rgb *= rim.x * rim.y; }');
      pick.needsUpdate = true;
      composer.addPass(bloomPass);
    }
    outputPass = new OutputPass();
    composer.addPass(outputPass);
    gradePass = new ShaderPass(GradeShader);
    composer.addPass(gradePass);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyLook();
    needsRender = true;
  }

  function applyLook() {
    renderer.toneMapping = TONE[look.toneMapping] || THREE.AgXToneMapping;
    renderer.toneMappingExposure = look.exposure;
    if (bloomPass) { bloomPass.strength = look.bloom.strength; bloomPass.radius = look.bloom.radius; bloomPass.threshold = look.bloom.threshold; const f = bloomPass.materialHighPassFilter.uniforms; f.uRim.value = look.bloom.rim || 0; f.uWide.value = camera.aspect; }
    if (aoPass) {
      aoPass.blendIntensity = look.ao.intensity;
      aoPass.updateGtaoMaterial({ radius: look.ao.radius, thickness: look.ao.thickness, scale: look.ao.scale });
    }
    if (gradePass) {
      const u = gradePass.uniforms, g = look.grade, { w, h, ipr } = size();
      u.uContrast.value = g.contrast; u.uSaturation.value = g.saturation; u.uVignette.value = g.vignette; u.uGrain.value = g.grain;
      u.uShadows.value.fromArray(g.shadows); u.uHighlights.value.fromArray(g.highlights);
      u.uTexel.value.set(1 / (w * ipr), 1 / (h * ipr)); u.uFxaa.value = tier.msaa ? 0 : 1;
    }
    needsRender = true;
  }

  function merge(base, over) {
    const out = structuredClone(base);
    for (const k in (over || {})) {
      if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k])) out[k] = { ...out[k], ...over[k] };
      else if (over[k] !== undefined) out[k] = over[k];
    }
    return out;
  }

  // Only the headset schedules frames while presenting. Keep the desktop
  // camera for navigation and use a separate stereo camera for the eyes.
  const xr = renderer.xr;
  xr.setAnimationLoop((now, xrFrame) => { if (running && xrFrame) frame(now, xrFrame); });
  xr.addEventListener('sessionstart', () => { if (raf) cancelAnimationFrame(raf); raf = 0; last = performance.now(); });
  xr.addEventListener('sessionend', () => {
    buildSizes(); last = performance.now();
    if (running && !raf) raf = requestAnimationFrame(frame);
  });
  function frame(now, xrFrame) {
    if (!xrFrame && xr.isPresenting) return;
    raf = running && !xrFrame ? requestAnimationFrame(frame) : 0;
    if (document.hidden && !xrFrame) { last = now; return; }
    const elapsed = now - last;
    if (!xrFrame) {
      if (tier.fps > 0) {
        const budget = 1000 / tier.fps;
        if (elapsed < budget - 1.5) return;
      } else if (!needsRender && fade.value === fade.target) { last = now; return; }
    }
    const dt = Math.min(0.1, Math.max(0.0005, elapsed / 1000));
    last = now;
    const t = now / 1000;
    if (!xrFrame && (sizeDirty || scaleWanted !== null)) applySizes();
    if (timer && !gpuPending) { gpuQuery = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, gpuQuery); }
    for (const fn of frameFns) fn(t, dt);
    if (fade.value !== fade.target) {
      const d = Math.sign(fade.target - fade.value) * fade.speed * dt;
      fade.value = Math.abs(fade.target - fade.value) <= Math.abs(d) ? fade.target : fade.value + d;
      if (fade.value === fade.target && fade.resolve) { const r = fade.resolve; fade.resolve = null; r(); }
    }
    gradePass.uniforms.uTime.value = t;
    gradePass.uniforms.uFade.value = fade.value;
    gradePass.uniforms.uFadeColor.value.fromArray(fade.color);
    renderer.info.reset();
    const t0 = performance.now(), ride = engine.around;
    ride?.begin();
    const view = engine.player;
    try {
      // First-person geometry is never part of room disposal, probe captures
      // or navigation picking. The flat post-processing chain isn't stereo.
      view?.beforeDraw(scene, t, dt, xrFrame);
      if (xrFrame) {
        xr.enabled = true;
        renderer.render(scene, view.xrCamera);
      } else composer.render(dt);
    } finally {
      if (xrFrame) xr.enabled = false;
      view?.afterDraw();
      ride?.end();
    }
    needsRender = false;
    if (gpuQuery) { gl.endQuery(timer.TIME_ELAPSED_EXT); gpuPending = gpuQuery; gpuQuery = null; }
    else if (gpuPending && gl.getQueryParameter(gpuPending, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { const v = gl.getQueryParameter(gpuPending, gl.QUERY_RESULT) / 1e6; gpuMs = gpuMs ? gpuMs + (v - gpuMs) * 0.15 : v; }
      gl.deleteQuery(gpuPending); gpuPending = null;
    }
    // statistics + dynamic resolution
    const ms = Math.max(elapsed, performance.now() - t0);
    frames++; acc += elapsed;
    if (now - fpsAt > 500) { fps = Math.round(frames * 1000 / Math.max(1, acc)); frames = 0; acc = 0; fpsAt = now; }
    if (!xrFrame && tier.fps > 0) {
      const budget = 1000 / tier.fps;
      msAvg += (Math.min(ms, budget * 3) - msAvg) * 0.08;     // one stall (a shader compile) is not sustained load
      if (!opts.fixedResolution && now > holdUntil) {
        // Step down only after more than a second over budget; step up only after six seconds at the frame
        // cap, and never straight back to a size that just proved too heavy. No hunting, no visible steps.
        if (msAvg > budget * 1.22) { overMs += elapsed; underMs = 0; }
        else if (msAvg < budget * 1.06) { underMs += elapsed; overMs = 0; }
        else { overMs = 0; underMs = 0; }
        if (overMs > 1200 && scale > tier.minScale + 0.005) {
          ceiling = scale; ceilingUntil = now + 45000;
          scaleWanted = Math.max(tier.minScale, scale * 0.86);
          holdUntil = now + 2500; overMs = 0; underMs = 0;
        } else if (underMs > 6000 && scale < tier.scale - 0.005) {
          const next = Math.min(tier.scale, scale * 1.08);
          if (now > ceilingUntil || next < ceiling - 0.01) { scaleWanted = next; holdUntil = now + 4000; }
          overMs = 0; underMs = 0;
        }
      }
    } else msAvg += (ms - msAvg) * 0.08;
    if (readyFrames > 0 && --readyFrames === 0) window.__templeReady = true;
  }

  /** Runs at the start of a frame, never after one was drawn. A window resize changes the canvas (once);
   *  a resolution step changes only the internal targets, so the canvas is never cleared mid-session. */
  function applySizes() {
    if (scaleWanted !== null) { scale = scaleWanted; scaleWanted = null; }
    const { w, h, pr, ipr } = size();
    if (sizeDirty) {
      sizeDirty = false;
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    composer.setPixelRatio(ipr);
    composer.setSize(w, h);
    if (aoPass) aoPass.setSize(Math.floor(w * ipr * 0.5), Math.floor(h * ipr * 0.5));
    applyLook();
  }
  function buildSizes() { sizeDirty = true; needsRender = true; }

  const engine = {
    THREE, renderer, camera, pmrem, tier, quality: tierName,
    get scene() { return scene; },
    get look() { return look; },
    /** The post chain (read-only use: profiling, toggling a pass's `enabled`). */
    get composer() { return composer; },
    /** Pixel size the world is rendered at (the canvas may be larger): use this for point-sprite scaling. */
    get renderHeight() { const { h, ipr } = size(); return Math.max(1, Math.floor(h * ipr)); },
    get renderWidth() { const { w, ipr } = size(); return Math.max(1, Math.floor(w * ipr)); },
    /** Show a scene with a look (partial looks are merged over DEFAULT_LOOK). */
    setScene(next, nextLook) {
      scene = next;
      renderPass.scene = scene;
      if (aoPass) aoPass.scene = scene;
      look = merge(DEFAULT_LOOK, nextLook);
      applyLook();
      holdUntil = performance.now() + 3500; overMs = 0; underMs = 0;   // a new realm settles before resolution adapts
    },
    /** Stop drawing the current scene (keeping the look) so it can be disposed. Call it under a full fade: the
     *  frame is then the fade colour whatever is drawn. A scene drawn after its dispose is uploaded again, every
     *  geometry and shadow map of it, and nothing frees it a second time. setScene() ends it. */
    release() {
      scene = blank;
      renderPass.scene = blank;
      if (aoPass) aoPass.scene = blank;
      needsRender = true;
    },
    setLook(partial) { look = merge(look, partial); applyLook(); },
    around: null, // Apply a moving deck to the rendered view only.
    onFrame(fn) { frameFns.add(fn); return () => frameFns.delete(fn); },
    /** A film is made (web/js/film/stage.js): the usual loop stands still, every picture is w x h whatever the window is, and is drawn when it is asked for.  draw(t, dt, fade): t seconds of the film's own
     *  clock, fade 0..1 to black.  Whoever films moves the world and the camera before each draw.  end() gives the window back as it was. */
    film({ w, h }) {
      if (filming) throw new Error('a film is being made already'); const on = running, was = scale; engine.stop(); filming = { w, h }; scaleWanted = null; sizeDirty = true; applySizes(); canvas.style.objectFit = 'contain'; canvas.style.background = '#000';
      return {
        draw(t, dt, dark = 0) { if (!filming) return; const u = gradePass.uniforms; u.uTime.value = t; u.uFade.value = dark; u.uFadeColor.value.set(0, 0, 0); renderer.info.reset(); composer.render(dt); },
        end() { if (!filming) return; filming = null; scale = was; sizeDirty = true; needsRender = true; canvas.style.objectFit = ''; canvas.style.background = ''; applySizes(); holdUntil = performance.now() + 3500; if (on) engine.start(); },
      };
    },
    get filming() { return !!filming; },
    poke() { needsRender = true; },
    start() { if (!running) { running = true; last = performance.now(); if (!xr.isPresenting) raf = requestAnimationFrame(frame); } },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); },
    resize: buildSizes,
    /** Fade the whole frame to a colour (0..1). Resolves when it gets there. */
    fadeTo(target, { color = [0, 0, 0], seconds = 0.6 } = {}) {
      fade.target = target; fade.color = color; fade.speed = 1 / Math.max(0.05, seconds);
      if (fade.resolve) fade.resolve();
      return new Promise(res => { if (fade.value === target) res(); else fade.resolve = res; });
    },
    /** Image-based lighting from a sky-only scene (cheap, done once per realm). */
    envFromScene(skyScene, blur = 0.02) {
      return owned(pmrem.fromScene(skyScene, blur, 0.5, 4000));
    },
    /** Capture the built scene from a point (interiors: gold then reflects the hall itself). */
    captureEnv(at = new THREE.Vector3(0, 3, 0), res = 256) {
      const cubeRT = new THREE.WebGLCubeRenderTarget(res, { type: THREE.HalfFloatType });
      const cube = new THREE.CubeCamera(0.2, 1500, cubeRT);
      cube.position.copy(at);
      const tm = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      cube.update(renderer, scene);
      renderer.toneMapping = tm;
      const tex = owned(pmrem.fromCubemap(cubeRT.texture));
      cubeRT.dispose();
      return tex;
    },
    /** One small picture of the realm from another eye (docs/ALIVE.md, "The picture"): a JPEG blob, or null when there is none to be had now (a fade, a
     *  load, late frames, the still tier).  eye, look: [x, y, z] in the world; hide: objects left out of this one draw.  Drawn through a pass and a tone
     *  mapping of its own: straight into a target three.js applies no tone mapping, and the picture would be another world's.  Nothing on view changes. */
    async glimpse(eye, look, { hide = [], fov = 62, w = 512, h = 288, quality = 0.8 } = {}) {
      if (!running || tier.fps === 0 || fade.value > 0 || fade.target > 0 || scene === blank || document.hidden || msAvg > 120 || !window.__templeReady || glimpsing) return null;
      if (![...eye, ...look].every(Number.isFinite)) return null;
      glimpsing = true;
      const cam = new THREE.PerspectiveCamera(fov, w / h, camera.near, camera.far), was = [], sm = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate, at = renderer.getRenderTarget();
      const opt = { depthBuffer: false }, far = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), near = new THREE.WebGLRenderTarget(w, h, opt), world = new RenderPass(scene, cam), out = new OutputPass();
      const px = new Uint8Array(w * h * 4);
      try {
        cam.position.fromArray(eye); cam.lookAt(look[0], look[1], look[2]); const ride = engine.around; ride?.carry?.(cam); cam.updateMatrixWorld(true);
        for (const o of hide) if (o && o.visible) { o.visible = false; was.push(o); }
        renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
        out.renderToScreen = false; world.renderToScreen = false;
        try { ride?.begin(); world.render(renderer, near, far, 0); out.render(renderer, near, far, 0); }
        finally { ride?.end(); for (const o of was) o.visible = true; renderer.shadowMap.autoUpdate = sm; renderer.shadowMap.needsUpdate = need; }
        const reading = renderer.readRenderTargetPixelsAsync(near, 0, 0, w, h, px); renderer.setRenderTarget(at); needsRender = true; await reading;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'), img = g.createImageData(w, h), row = w * 4;
        for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
        for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
        g.putImageData(img, 0, 0);
        return await new Promise(res => c.toBlob(res, 'image/jpeg', quality));
      } catch (e) { console.info('engine: no picture (' + (e && e.message) + ')'); return null; }
      finally { glimpsing = false; renderer.setRenderTarget(at); far.dispose(); near.dispose(); out.dispose(); world.dispose?.(); }
    },
    /** Wait until frames come quickly again: `frames` in a row under `under` ms (or, on a machine whose every frame takes
     *  longer, four alike), `most` ms at the longest.  After a scene's first draws the graphics process can still owe
     *  seconds of work while the page already gets a frame in: a veil lifted then would lift on a still picture. */
    async quiet({ under = 250, frames = 2, most = 15000 } = {}) {
      const t0 = performance.now(), seen = []; let last = t0, quick = 0;
      while (quick < frames && last - t0 < most) {
        const now = await new Promise(r => requestAnimationFrame(() => r(performance.now())));
        const d = now - last; last = now; quick = d < under ? quick + 1 : 0;
        seen.push(d); if (seen.length > 4) seen.shift();
        if (seen.length === 4 && Math.max(...seen) < 1.5 * Math.min(...seen) + 5) break;
      }
      try { performance.measure('veil:quiet', { start: t0, end: last }); } catch (e) { /* no user timing */ }
      return last - t0;
    },
    /** Have the shaders of a scene made that is not on view yet, for the target the world is drawn into: the driver does it beside the page, which goes on meanwhile.
     *  Whatever draws the scene afterwards (its own environment, a mirror, the first frame) finds them ready instead of waiting for them one by one. */
    async prepare(other, most = 60000) {
      const at = renderer.getRenderTarget(); let made = null;
      try { renderer.setRenderTarget(composer.readBuffer); made = renderer.compileAsync(other, camera); } catch (e) { return; } finally { renderer.setRenderTarget(at); }
      await Promise.race([made.catch(() => {}), new Promise(r => setTimeout(r, most))]);
    },
    /** Compile shaders, then flag the page ready a few frames later (screenshot + smoke-test contract). */
    async ready(framesToWait = 8) {
      // Compile for the target the world is really drawn into (the post chain's float target), not the canvas:
      // a shader variant depends on its output, and compiling the wrong one means compiling again, with a
      // stall, the first time each material comes into view.
      const prev = renderer.getRenderTarget();
      let compiling = null;
      try { renderer.setRenderTarget(composer.readBuffer); compiling = renderer.compileAsync(scene, camera); }
      catch (e) { /* fall through: compile on first draw */ }
      finally { renderer.setRenderTarget(prev); }
      try { await compiling; } catch (e) { /* as above */ }
      holdUntil = performance.now() + 3500;
      needsRender = true;
      readyFrames = framesToWait;
      if (tier.fps === 0) { for (let i = 0; i < framesToWait; i++) { needsRender = true; await new Promise(r => requestAnimationFrame(r)); } window.__templeReady = true; }
    },
    info() {
      const i = renderer.info;
      return { tier: tierName, fps, ms: +msAvg.toFixed(1), gpuMs: +gpuMs.toFixed(1), scale: +scale.toFixed(2), calls: i.render.calls, triangles: i.render.triangles,
               geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : 0 };
    },
    dispose() { engine.stop(); composer.dispose(); pmrem.dispose(); renderer.dispose(); },
  };

  buildComposer();
  window.addEventListener('resize', buildSizes);
  document.addEventListener('visibilitychange', () => { last = performance.now(); needsRender = true; });
  return engine;
}

/** A render target's texture that frees the target when it is disposed. Realms keep and dispose the texture
 *  (scene.environment, an envMap), but the GPU memory belongs to the target: three.js frees nothing for
 *  texture.dispose() on a target's texture, so without this every environment map stayed on the GPU. */
function owned(rt) {
  rt.texture.addEventListener('dispose', () => rt.dispose());
  return rt.texture;
}

/** Free every geometry, material and texture under a root (call when leaving a realm), the shadow maps of its
 *  lights, the scene's environment and background, and whatever an object's userData.onDispose() frees (an
 *  object that owns a texture no material of the tree holds, such as the sky's environment map). Materials and
 *  textures flagged userData.shared live for the session and are left alone. */
export function disposeTree(root) {
  const seen = new Set();
  for (const v of [root.environment, root.background]) if (v && v.isTexture && !v.userData?.shared) { seen.add(v); v.dispose(); }
  root.traverse(o => {
    if (o.isLight && o.shadow) o.shadow.dispose();                 // the shadow map's target and its depth texture
    if (o.isInstancedMesh) o.dispose();                             // its instance buffers (redrawn, it uploads them again)
    if (typeof o.userData.onDispose === 'function') { try { o.userData.onDispose(); } catch (e) { /* already freed */ } }
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (seen.has(m) || m.userData?.shared) continue;
      seen.add(m);
      for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.userData?.shared && !seen.has(v)) { seen.add(v); v.dispose(); } }
      m.dispose();
    }
  });
}
