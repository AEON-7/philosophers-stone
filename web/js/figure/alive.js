// The living parts of a figure (docs/FIGURE.md, "The living parts"): soft body, breath, skin and eyes, real strands of hair, a
// light of her own, hands that keep off her body, and clothes she can change.  The parts themselves are the modules in living/
// (made elsewhere, dropped in by copying: docs/FIGURE.md, "Taking in newer parts"); this file is the only one that knows how they are joined to
// the game.  Nothing here names a persona: her manifest (figures/<persona>/figure.json) says which parts and outfits she has.
//
//   const got = await fetchParts(base, { signal })                 her manifest and what it names, or null (a figure without them)
//   const alive = await bringAlive(gltf, got, { ... })             in the rest pose, after the parse and BEFORE createFigure
//   alive.place({ ground, state, adopt })                          the realm's floor, her state, and the figure's own patching
//   await alive.prime({ R, step })                                 paced: the small programs, pictures of numbers, the cloth settled
//   alive.update({ camera, dt, talk })                             each frame after fig.step
//   await alive.wear('linen', ctx) -> { ok, why }                  another outfit: made ready out of sight, changed while she stands
//   alive.setTier(name); alive.footprint(y); alive.dispose()
import * as THREE from '../../vendor/three/three.module.js';
import { keyOf } from './rig.js';
import { createSheets } from './sheets.js';
import { parseGlb, freeGltf } from './figure.js';
import { getBytes, getJson } from './fetch.js';
import { compilePrograms, primeBuffers, firstDraws, createUploader, measure } from './prepare.js';

const NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/;
/** What a figure with living parts brings beside figure.glb and motion.glb. */
export const PARTS = { living: 'living.json', contact: 'contact.json', look: 'look.json', livingBin: 'living.bin', hairBin: 'hair.bin' };
// what an outfit's cloth may cost a frame, ms (sheets.js, "The budget"): it is most of what one sees of her, so it is given up late
const CLOTH_MS = { high: 10, med: 8, low: 5, still: 0 };
const QUALITY = { high: 0, med: 1, low: 2, still: 1 };
const TALK_S = 1;                      // s in which her own light comes up when a talk begins, and goes down after it
const SETTLE = 90;                     // steps of 1/60 s an outfit is let fall before it is seen
const STAND_S = 40;                    // s a change of clothes waits for her to stand still
// what the floor's reflection leaves out: small things of the face that nobody finds in a floor
const NOT_IN_FLOOR = /^(brows|lashes|tear_|teeth|gums|gold_rays|gold_stone)/;

/** Her manifest's word on parts and outfits, checked: { outfits: Map name -> { title, near, far, files }, wears, instead: [names], lacks: [sentences] } or null.
 *  lacks: what the manifest names without a file to it. Such an outfit is left out, and it is said (fetchParts): nothing falls back without a word. */
export function readManifest(doc, figureBytes = null) {
  if (!doc || typeof doc !== 'object' || !doc.files || !doc.living) return null;
  // the manifest speaks for the figure.glb it names: another one lying before it (work in progress, a test's stand-in) comes without parts
  const fig = doc.files['figure.glb'];
  if (figureBytes !== null && (!fig || fig.bytes !== figureBytes)) return null;
  if (Object.values(PARTS).some(n => !doc.files[n])) return null;
  const outfits = new Map(), lacks = [], named = (n) => NAME.test(n || '') && doc.files[n];
  for (const [name, o] of Object.entries(doc.outfits || {})) {
    if (!/^[a-z0-9_-]{1,40}$/.test(name) || name === 'suit' || !o) continue;
    if (!named(o.near)) { lacks.push(`her outfit "${name}" has no file ${o.near || name + '.glb'} in her manifest: it is left out`); continue; }
    if (o.far && !named(o.far)) lacks.push(`her outfit "${name}" has no file ${o.far} in her manifest: from afar she wears the one for near by`);
    const far = named(o.far) ? o.far : null; outfits.set(name, { title: String(o.title || name).slice(0, 120), near: o.near, far, files: { [o.near]: named(o.near), ...(far ? { [far]: named(far) } : {}) } });
  }
  // what she puts on when the first one does not come: the manifest's `instead`, or, where it says nothing, whatever else it names. Never her suit alone
  const instead = (Array.isArray(doc.instead) ? doc.instead : [...outfits.keys()]).filter(n => outfits.has(n) && n !== doc.wears);
  const lost = doc.wears && doc.wears !== 'suit' && !outfits.has(doc.wears);
  if (lost) lacks.push(`she should wear "${doc.wears}", which is not among her outfits: ${instead.length ? `she comes in "${instead[0]}"` : 'she has nothing else to wear'}`);
  return { outfits, wears: lost ? instead.shift() || null : doc.wears || 'suit', instead, lacks };
}

// A figure that brings hair or living skin without all that belongs to it would stand there bald or unlit: her statue stays instead.
const BEYOND = { 'hair.bin': 'hair of real strands', 'living.bin': 'living skin and light' };
export function beyond(doc, figureBytes = null) {
  const files = (doc && typeof doc.files === 'object' && doc.files) || {}, more = Object.keys(BEYOND).filter(n => files[n]);
  if (!more.length || readManifest(doc) || (figureBytes !== null && files['figure.glb'] && files['figure.glb'].bytes !== figureBytes)) return;
  throw new Error('she brings what cannot be drawn without its other parts: ' + more.map(n => BEYOND[n]).join(', '));
}

/** Ask for her manifest and, when it names living parts, for them and for what she wears at first. All are bytes only: nothing is
 *  parsed here. `figure`: the promise of figure.glb's bytes (the manifest must be the one of this very file). */
export async function fetchParts(base, { signal, opened = null, figure }) {
  // (fetch.js: read off the page's thread, taken up where it was cut off, asked for again)
  const get = (n) => (/\.json$/.test(n) ? getJson : getBytes)(base + n, { signal, opened });
  let doc = null;
  // no manifest beside her (a folder of work in progress): a plain figure.  One that does not come says nothing about her: the statue stays
  try { doc = await get('figure.json'); } catch (e) { if (e && e.lasting && e.message === 'no such file') return null; throw e; }
  let say = readManifest(doc);
  if (!say) { beyond(doc, figure ? (await figure).byteLength : null); return null; }
  for (const l of say.lacks) console.info('figure: ' + l);
  const wants = say.wears && say.wears !== 'suit' ? say.outfits.get(say.wears) : null;
  const part = Promise.all(Object.entries(PARTS).map(async ([k, n]) => [k, await get(n)]));
  const dress = wants ? fetchOutfit(get, wants, true).catch(e => { if (signal && signal.aborted) throw e; return e; }) : null;
  part.catch(() => {}); if (dress) dress.catch(() => {});
  if (figure && !(say = readManifest(doc, (await figure).byteLength))) return null;
  return { ...say, get, parts: Object.fromEntries(await part), first: dress ? await dress : null };
}
/** An outfit's files. What does not come, or is not the file her manifest describes, is told by its name: its words go into the talk's panel and the console.
 *  first: what she comes in. Work in progress lies there under its old name now and then; it is tried even so, and it is said. */
export async function fetchOutfit(get, o, first = false) {
  const [near, far] = await Promise.all([o.near, o.far].map(async (n) => {
    if (!n) return null; let b; try { b = await get(n); } catch (e) { if (e && e.name === 'AbortError') throw e; throw new Error(n + ': ' + (e && e.message || e)); }
    const said = o.files && o.files[n]; if (said && !(await sameFile(b, said))) { const why = n + ' is not the file her manifest describes'; if (!first) throw new Error(why); console.info('figure: ' + why + ': it is tried even so'); } return b;
  }));
  return { near, far };
}
async function sameFile(bytes, { bytes: size, sha256 }) {
  if (typeof size === 'number' && bytes.byteLength !== size) return false;
  const sums = globalThis.crypto && crypto.subtle; if (!sha256 || !sums) return true;      // (a page over plain http from another machine has none: the size must do)
  return [...new Uint8Array(await sums.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('') === sha256;
}

// ---- a last word on every program of hers.  The shading language leaves the power, the root and the direction of some numbers open;
// this machine works them out, stricter chips answer "not a number" (0.3.4).  Her modules are mended where it was seen; whatever a newer
// one brings is held here, once, for all of them.
const FN = [['pow', 'hPow'], ['sqrt', 'hSqrt'], ['normalize', 'hUnit']];
const SAFE = 'float hPow( float a, float b ) { return pow( max( a, 0.0 ), b ); }\nvec2 hPow( vec2 a, vec2 b ) { return pow( max( a, vec2( 0.0 ) ), b ); }\nvec3 hPow( vec3 a, vec3 b ) { return pow( max( a, vec3( 0.0 ) ), b ); }\n'
  + 'float hSqrt( float a ) { return sqrt( max( a, 0.0 ) ); }\nvec2 hSqrt( vec2 a ) { return sqrt( max( a, vec2( 0.0 ) ) ); }\nvec3 hSqrt( vec3 a ) { return sqrt( max( a, vec3( 0.0 ) ) ); }\n'
  + 'vec2 hUnit( vec2 v ) { return v * inversesqrt( max( dot( v, v ), 1e-20 ) ); }\nvec3 hUnit( vec3 v ) { return v * inversesqrt( max( dot( v, v ), 1e-20 ) ); }\nvec4 hUnit( vec4 v ) { return v * inversesqrt( max( dot( v, v ), 1e-20 ) ); }\n';
export function safeGlsl(t) {
  if (t.includes('float hPow(')) return t;
  for (const [a, b] of FN) t = t.replace(new RegExp('(?<![\\w.])' + a + '\\s*\\(', 'g'), b + '(');
  return SAFE + t;
}
/** three.js writes the light of a surface out once for every lamp of the realm. Hers is long, and a temple has eleven: the graphics chip's driver
 *  worked for seconds on her skin alone, and the picture stood still for it. The same sum as one loop (only where no lamp of that kind casts a
 *  shadow: those need their maps by number, and keep the written-out form). */
export function oneLoop(f) {
  f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);
  return f.replace(/#pragma unroll_loop_start\s+(for \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{[\s\S]*?)#pragma unroll_loop_end/g, (all, loop) => {
    const plain = loop.replace(/#if defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS \)[\s\S]*?#endif/, '');
    return plain.includes('UNROLLED_LOOP_INDEX') || plain.includes('Map[') ? all : '#if NUM_POINT_LIGHT_SHADOWS == 0\n' + plain + '\n#else\n' + all + '\n#endif\n';
  });
}
const held = new WeakSet();
function hold(m) {
  if (held.has(m)) return; held.add(m);
  if (m.isShaderMaterial) { m.vertexShader = safeGlsl(m.vertexShader); m.fragmentShader = safeGlsl(m.fragmentShader); m.needsUpdate = true; return; }
  const was = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.onBeforeCompile = function (s, r) { if (was) was.call(this, s, r); s.vertexShader = safeGlsl(s.vertexShader); s.fragmentShader = safeGlsl(oneLoop(s.fragmentShader)); };
  m.customProgramCacheKey = () => key() + '|held2'; m.needsUpdate = true;
}
const holdAll = (root) => root.traverse(o => { if (o.isMesh) for (const m of [o.material, o.customDepthMaterial]) if (m) hold(m); });

/** Her places a frame are kept in small pictures of 32-bit floats. Where a chip cannot draw into those (some phones), 16 bits: her
 *  body's points then lie on a grid of about a millimetre, which is coarse close by and does not show across a room; the normals are
 *  exact enough. A chip that can do neither cannot show her: the statue stays. */
export function floatTargets(gl) {
  if (gl.getExtension('EXT_color_buffer_float')) return THREE.FloatType;
  if (gl.getExtension('EXT_color_buffer_half_float')) return THREE.HalfFloatType;
  throw new Error('this graphics chip cannot draw into numbers');
}
const typeOf = (rt, type) => { for (const t of rt.textures || [rt.texture]) t.type = type; };

export async function bringAlive(gltf, got, { tier = 'high', renderer, maxTexture = 0, breathe = async () => {}, shot = false, grip = null, log = () => {} }) {
  const root = gltf.scene, type = floatTargets(renderer.getContext()), gl = renderer.getContext();
  if (gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 16 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) throw new Error('this graphics chip is too small for her');
  const [{ Lively }, { Gown, FORMAT }, { glsl }, { dress }, { whole }] = await Promise.all([import('./living/lively.js'), import('./living/gown.js'), import('./living/living.js'), import('./living/skin.js'), import('./living/whole.js')]);
  await breathe();
  let t0 = performance.now();
  const body = new Lively(root, got.parts, { quality: QUALITY[tier] || 0 });
  measure('alive body', t0);
  typeOf(body.surf.rt, type); if (body.hair) { typeOf(body.hair.rt, type); body.hair.geo.instanceCount = 1; hold(body.hair.mat); }
  hold(body.surf.mat);
  // the turn of her root bone at rest: what "forward" is for whatever is put on her later, when she stands elsewhere
  const restFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(body.bone('root').getWorldQuaternion(new THREE.Quaternion()).invert());
  const here = { ground: null, state: null, adopt: null }, outfits = new Map(), floorLess = [], textures = [];
  let curTier = tier, k = 0, jumps = 0, next = null, changing = null, gone = false, pace = 20, slow = 0, lastT = 0, thin = 0, storey = NaN;
  const groundAt = (x, z) => { const y = here.state ? here.state.y : 0, g = here.ground ? here.ground(x, z, y) : 0; return g === undefined || g === null ? y : g; };
  /** an outfit's file on her: hidden until it is worn */
  async function put(name, files, wait) {
    const scenes = {};
    for (const at of ['near', 'far']) if (files[at]) { const g = await parseGlb(files[at], { maxTexture }); if (!g.scene.userData.ct_outfit) { freeGltf(g); throw new Error((got.outfits.get(name) || {})[at] + ' is no outfit'); } scenes[at] = g.scene; await wait(); }
    const t = performance.now(), second = scenes.near.userData.ct_outfit.format === FORMAT;      // (living/gown.js: the newer outfits show skin of hers, and her hands lie on them)
    const gown = new Gown({ near: scenes.near, far: scenes.far || null }, { ...(second ? { contact: body.contact, skin: (g) => dress(g, THREE, (got.parts.look || {}).look || {}) } : {}), bones: body.bones, root, keyOf, tier: curTier, renderer, live: body.live, glsl, ground: groundAt,
      createSheets: (d, o) => { const ms = shot ? 0 : CLOTH_MS[curTier] || 0, S = createSheets(d, { ...o, budget: second ? 0 : ms, grip, follow: grip !== null, between: grip !== null }); return second ? whole(S, { ms }) : S; }, calm: () => !body.bent(), seated: grip !== null ? { above: .07 } : {},
      rest: { suit_cloth: body.mesh.suit_cloth.geometry, skin_body: body.mesh.skin_body.geometry }, patch: (m) => { if (second && m.material) m.material.userData.fill = true; if (m.material) m.material.userData.worn = true; body.light.patch(m); if (body.hair) body.hair.shade(m); } });
    gown.help.rootFwd.copy(restFwd);
    for (const S of gown.sets) { if (S.fitted) { typeOf(S.fitted.rt, type); hold(S.fitted.mat); } holdAll(S.g); S.g.traverse(m => { if (m.isMesh) m.castShadow = false; }); }
    body.addClothes(name, gown.clothes); outfits.set(name, gown);
    measure('alive ' + name, t);
    return gown;
  }
  const settle = (gown, n) => { gown.shown = true; const w = gown.sets.map(S => S.g.visible); for (let i = 0; i < n; i++) gown.update(1 / 60); gown.sets.forEach((S, i) => { S.g.visible = w[i]; }); };
  await breathe();
  let first = null;
  if (got.wears !== 'suit') {
    // the first whole dress that comes: what she should wear, else another of hers. She is never seen in her suit alone: with no dress at all she does not come in
    const lost = [];
    for (const name of [got.wears, ...(got.instead || [])]) {
      if (!name) continue;
      try {
        const files = name === got.wears ? got.first : await fetchOutfit(got.get, got.outfits.get(name), true);
        if (!files || files instanceof Error) throw files || new Error('no file');
        first = await put(name, files, breathe); body.setClothes(name); break;
      } catch (e) { if (e && e.name === 'AbortError') { body.dispose(); throw e; } lost.push(`"${name}" did not come (${e && e.message || e})`); }
    }
    got.first = null;
    if (lost.length) console.warn('figure: her outfit ' + lost.join('; ') + ': ' + (first ? 'she comes in "' + body.wear + '"' : 'she has nothing to wear'));
    if (!first) { body.dispose(); throw new Error('she has nothing to wear: ' + (lost.join('; ') || 'no outfit in her manifest')); }
  }
  holdAll(root);
  root.traverse(o => { if (o.isMesh && NOT_IN_FLOOR.test(o.name)) floorLess.push(o); });
  const small = () => { const out = [[body.surf.scene, body.surf.cam, body.surf.rt]]; if (body.hair) out.push([body.hair.scene, body.hair.cam, body.hair.rt]); for (const g of outfits.values()) for (const S of g.sets) if (S.fitted) out.push([S.fitted.scene, S.fitted.cam, S.fitted.rt]); return out; };
  /** the programs that work out her places, off the page's thread */
  async function smallPrograms(R, step) {
    // (all asked for at once, then waited for: one after the other, each stood in line behind all that was asked for meanwhile)
    const jobs = [], t = performance.now(), prev = R.getRenderTarget();
    for (const [scene, cam, rt] of small()) { try { R.setRenderTarget(rt); jobs.push(R.compileAsync(scene, cam).catch(() => {})); } finally { R.setRenderTarget(prev); } if (!(await step())) return false; }
    await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 20000))]); measure('alive programs', t);
    return step();
  }
  const alive = {
    body, lead: body.lead, floorLess, light: body.light,
    get wears() { return body.wear; }, gownOf: (name) => outfits.get(name) || null,
    get closeness() { return k; },
    /** [{ name, title, worn }]: everything she can put on; her suit is always there */
    manner: (got.parts.look || {}).manner || {},
    outfits: () => [{ name: 'suit', title: ((got.parts.look || {}).manner || {}).he ? 'his plain suit' : 'her plain suit', worn: body.wear === 'suit' }, ...[...got.outfits].map(([name, o]) => ({ name, title: o.title, worn: body.wear === name }))],
    place(o) { Object.assign(here, o); jumps = here.state ? here.state.jumps : 0; },
    /** Out of sight, once the realm is open: compile, upload and settle, a piece a frame. step(): a frame later, still wanted? begun(): every small program has been used once (the first use asks the driver, and that waits for whatever stands in its line: so nothing heavy is asked for before) */
    async prime({ R, step, begun = () => {} }) {
      const t = performance.now();
      if (!(await smallPrograms(R, step))) return false;
      const L = body.live, H = body.hair;
      for (const x of [L.bones, L.rec, L.maps, ...(H ? [H.tRest, H.tVis, H.tLead, H.tRatio, H.tBind, H.tVol] : [])]) { const ts = performance.now(); R.initTexture(x); measure('alive picture', ts); if (!(await step())) return false; }
      alive.update({ camera: null, dt: 1 / 60, talk: 0 });
      if (!(await step())) return false;
      const tc = performance.now(); if (first) for (let i = 0, tb = tc; i < SETTLE; i += 3) { settle(first, 3); if (i === 0) begun(); if (performance.now() - tb > 6 || i + 3 >= SETTLE) { if (!(await step())) return false; tb = performance.now(); } }
      begun(); measure('alive settle', tc);
      measure('alive prime', t);
      return true;
    },
    setTier(name) { if (name === curTier) return; curTier = name; body.setQuality(QUALITY[name] || 0); thin = 0; pace = 20; slow = 0; for (const g of outfits.values()) g.setTier(name); },
    /** where the hem lies (the soft shadow under her), or null */
    footprint(y) { const g = outfits.get(body.wear); if (!g) return null; const S = g.far && g.sets[1] ? g.sets[1] : g.sets[0]; return S.sheets.footprint(y); },
    reset() { body.reset(); },
    update({ camera, dt, talk = 0, rest = 0 }) {
      // set down elsewhere: hair and cloth are laid on her anew, not dragged there
      if (here.state && here.state.jumps !== jumps) { jumps = here.state.jumps; body.reset(); }
      // (another storey is another floor: an outfit's cloth remembers the heights round her by their place in plan alone)
      if (here.state && !(Math.abs(here.state.y - storey) <= 0.5)) { storey = here.state.y; for (const g of outfits.values()) for (const S of g.sets) S.sheets.forgetFloor(); }
      const goal = Math.max(rest, Math.min(1, talk)); k += Math.max(-dt / TALK_S, Math.min(dt / TALK_S, goal - k));
      if (next && next.gown) { next.gown.shown = true; for (const S of next.gown.sets) S.g.visible = false; if (dt > 0) next.gown.update(dt); }
      if (next && next.ready && here.state && (here.state.mode === 'idle' || here.state.tier === 'still') && !body.bent()) { const n = next; next = null; body.setClothes(n.name); n.done({ ok: true }); }
      const cam = camera || alive.camera || (alive.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)); if (!camera) { cam.position.copy(body.bone('head').getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 0, 2.6)); cam.updateMatrixWorld(true); }
      const s = k * k * (3 - 2 * k);
      body.update({ renderer, camera: cam, dt, talk: s });
      if (camera && !shot && dt > 0) watch();
    },
    /**
     * Another outfit. It is fetched, made and prepared out of sight while she goes on; the change itself is one frame, taken only while
     * she stands on her feet, and she is dressed before and after it. Asked again meanwhile, the last wish counts.
     * ctx: { R, scene, fig, h, cam, step, frameMs }  -> { ok, why }
     */
    async wear(name, ctx) {
      if (name !== 'suit' && !got.outfits.has(name)) return { ok: false, why: 'she has no "' + name + '"' };
      while (changing) await changing.catch(() => {});
      if (gone) return { ok: false, why: 'she has left' };
      if (body.wear === name) return { ok: true, why: 'she wears it' };
      const work = (async () => {
        let gown = null;
        if (name !== 'suit') {
          gown = outfits.get(name);
          if (!gown) {
            const files = await fetchOutfit(got.get, got.outfits.get(name)); if (gone) return { ok: false, why: 'she has left' };
            gown = await put(name, files, ctx.step); here.adopt && gown.sets.forEach(S => here.adopt(S.g));
            try { if (!(await ready(gown, ctx))) return { ok: false, why: 'she has left' }; }
            catch (e) { outfits.delete(name); delete body.clothes[name]; gown.dispose(); throw e; }
          }
        }
        if (gown) { gown.reset(); for (let i = 0; i < SETTLE / 3; i += 3) { settle(gown, 3); if (!(await ctx.step())) return { ok: false, why: 'she has left' }; } }
        return new Promise(done => { const n = next = { name, gown, ready: true, done }; setTimeout(() => { if (next === n) { next = null; if (gown) gown.shown = false; done({ ok: false, why: 'she did not stand still' }); } }, STAND_S * 1000); ctx.poke && ctx.poke(); });
      })();
      changing = work.catch(() => {}).then(() => { changing = null; });
      try { return await work; } catch (e) { console.info('figure: "' + name + '" did not come (' + (e && e.message || e) + '): she keeps on what she wears'); return { ok: false, why: String(e && e.message || e).slice(0, 160) }; }
    },
    dispose() {
      if (gone) return; gone = true; if (next) { const n = next; next = null; n.done({ ok: false, why: 'she has left' }); }
      for (const g of outfits.values()) { for (const S of g.sets) freeGltf({ scene: S.g }); g.dispose(); } outfits.clear();
      body.dispose(); if (body.light.veil) { body.light.veil.geometry.dispose(); body.light.veil.material.dispose(); }
      for (const t of textures) t.dispose();
    },
  };
  /** an outfit put on later: its programs, pictures and first draws, out of everybody's sight (on no camera's layer) */
  async function ready(gown, ctx) {
    if (!(await smallPrograms(ctx.R, ctx.step))) return false;
    const S = gown.sets[0], all = []; S.g.traverse(m => { if (m.isMesh && m.visible) all.push(m); });
    const masks = all.map(m => m.layers.mask); for (const m of all) m.layers.mask = 0; S.g.visible = true;
    try {
      settle(gown, 1); S.g.visible = true;
      const c = { ...ctx, meshes: all }; let up = null;
      if (!(await primeBuffers(c)) || !(await compilePrograms(c))) return false;
      up = createUploader({ ...c, roots: gown.sets.map(x => x.g) }); if (!(await up.first()) || !(await firstDraws(c)) || !(await up.rest())) { up.close(); return false; }
      return true;
    } finally { all.forEach((m, i) => { m.layers.mask = masks[i]; }); S.g.visible = false; gown.shown = false; }
  }
  // pictures come slower than thirty a second while one stands near her: fewer and wider strands of hair, in two steps, never back by
  // itself (no program is made again for it; everything else is the tier's)
  function watch() {
    const t = performance.now(), e = t - (lastT || t); lastT = t; if (!(e > 0) || e > 500 || body.distance > 4 || !body.hair) return;
    pace += (e - pace) * 0.03; slow = pace > 33 ? slow + e : 0;
    if (slow > 3000 && thin < 2) { thin++; slow = 0; pace = 20; const q = Math.min(2, body.quality + thin); body.hair.share = [1, 0.6, 0.36][q]; body.hair.coarse = [1, 1.6, 2.6][q]; }
  }
  return alive;
}
