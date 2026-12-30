// Bringing a living figure into a persona's temple (web/js/world/sanctum.js calls this, only for a visitor who may meet
// her: core/local.js, meetsFigure). The statue stands until the figure is ready; any failure leaves the statue and logs one line.
//
//   const pre = prefetchFigure(persona)   as the temple starts to build: her two files are asked for (under the veil)
//   const live = startFigure(h)           h: what the sanctum hands over (see sanctum.js, `figureHost`; h.pre the above)
//                                         a place without a statue (resident.js) hands over `room: { planner, places }`
//                                         and no `statue`; only one living figure of a persona is in the world at a time
//   live.update(t, dt, camera)            every frame once the realm is open (the first call says it is open)
//   live.dispose()                        on leaving: stops a load in flight, frees all of it
//   live.state                            'loading' | 'preparing' | 'in' | 'failed' | 'gone'; live.figure once it is in
//   live.wear('<name>') -> { ok, why }     another of her outfits, changed while she stands; live.outfits() lists them (alive.js)
//   live.timings                          ms (docs/FIGURE.md "The swap"): see `T` below
//
// The swap (docs/FIGURE.md, "The swap"). Under the veil, where a long frame is not seen, only what does not hold up the
// temple's own opening: her files are fetched as the temple starts to build; once it is built (startFigure is called
// at the end of the sanctum's build) they are parsed (pictures decoded off the page's thread), she is made, hidden, her
// poses analysed, and her buffers and face-shape textures made (prepare.js primeBuffers). Everything that needs the
// graphics process for long (linking her programs, uploading her pictures, her first draws) waits until the realm is
// open, and is then paced by frames: a few programs a frame (one while they are slow), pictures in strips of rows,
// draws a few a frame into targets of the same kind as the real ones. Then she dissolves in as the statue sinks.
import * as THREE from '../../vendor/three/three.module.js';
import { fetchFigure, parseFigure, createFigure, freeGltf } from './figure.js';
import { prebuildSheets } from './sheets.js';
import { sanctumPlaces, sanctumWaypoints, createPlanner, readPlaces, houseSpots } from './places.js';
import { onLocalHost } from '../core/local.js';
import { letsBy } from './letby.js';
import { fetchParts, bringAlive, beyond } from './alive.js';
export { beyond };
import { createLife } from '../alive/life.js';
import { measure, nextFrame, nextTask, primeGltf, primeBuffers, compilePrograms, passesOf, createUploader, firstDraws, linked, releaseTiny } from './prepare.js';

const FADE_S = 1.6, SINK = 2.9;
// ms her programs may take before the floor's reflection of her is left for after she is in (a first visit)
const SLOW_LINK = 1500;
// the largest picture side decoded for a tier (her files carry 2048; "low" and "still" are drawn at 1024 at most)
const TEXTURE_MAX = { high: 0, med: 0, low: 1024, still: 1024 };
// what her cloth may cost a frame, ms (sheets.js, "The budget"): over it she falls back by herself, level by level
const SHEET_MS = { high: 5, med: 4, low: 2.5, still: 0 };
// how much the floor holds the cloth of what she wears (sheets.js has 0.6 for any other): her train follows her steps and does not stay behind under a heel
const FLOOR_GRIP = 0.2;
const theOne = new Map();       // persona -> the one of her (or him) that is in the world
const figureBase = (persona) => '/x/figures/' + encodeURIComponent(persona) + '/';
/** As the temple starts to build: ask for her files, and parse them as soon as they are here (the network and the
 *  picture decoders work under the veil; the page's thread is mostly waiting there while the temple is built).
 *  -> { persona, files, parsed: Promise<{ figure, motion, info }>, t0, abort(), signal } */
export function prefetchFigure(persona, tier = 'high', renderer = null, shot = false) {
  const abort = new AbortController(), base = figureBase(persona), t0 = performance.now();
  let open = null; const opened = new Promise(r => { open = r; });        // the realm has opened: a file that would not come is tried anew (fetch.js)
  let files = fetchFigure({ figureUrl: base + 'figure.glb', motionUrl: base + 'motion.glb', signal: abort.signal, opened });
  // her living parts, if her manifest names any (alive.js): asked for at the same time
  const parts = fetchParts(base, { signal: abort.signal, opened, figure: files.figure });
  parts.catch(() => {});
  const pre = { persona, tier, files, t0, abort: () => abort.abort(), signal: abort.signal, isOpen: false, opened: () => { pre.isOpen = true; open(); }, whenOpened: opened, fetched: 0, parsedIn: 0 };
  pre.parsed = (async () => {
    let fbuf = await files.figure, mbuf = await files.motion;
    pre.files = files = null;                              // (each is read once, below: a promise that is kept keeps the file as well, 25 MB for as long as she is there)
    pre.fetched = performance.now() - t0;
    if (abort.signal.aborted) throw new Error('left');
    const tp = performance.now();
    const got = await parseFigure({ figure: fbuf, motion: mbuf }, { maxTexture: TEXTURE_MAX[tier] || 0 });
    pre.parsedIn = performance.now() - tp; fbuf = mbuf = null;
    if (abort.signal.aborted) { freeGltf(got.figure); freeGltf(got.motion); throw new Error('left'); }
    // the living parts are joined to her in the rest pose, before anything else touches her (alive.js), a piece a task
    try {
      const more = await parts; pre.fetchedAll = performance.now() - t0;
      if (more && renderer) { const ta = performance.now(); got.alive = await bringAlive(got.figure, more, { tier, renderer, maxTexture: TEXTURE_MAX[tier] || 0, breathe: nextTask, shot, grip: FLOOR_GRIP }); pre.aliveIn = performance.now() - ta; }
      if (abort.signal.aborted) throw new Error('left');
    } catch (e) { if (got.alive) got.alive.dispose(); freeGltf(got.figure); freeGltf(got.motion); throw e; }
    // her vertex buffers and face-shape textures, now, while the page's thread waits on the temple's build
    // (a mesh at a time: a task under the veil, a frame once the realm is open; whoever leaves meanwhile is seen after it)
    if (renderer) { try { pre.primedIn = await primeGltf(renderer, got.figure.scene, () => (pre.isOpen ? nextFrame() : nextTask()), () => pre.isOpen); } catch (e) { pre.primedIn = -1; console.info('figure: the buffers were not made ahead (' + (e && e.message || e) + ')'); } }
    if (abort.signal.aborted) { if (got.alive) got.alive.dispose(); freeGltf(got.figure); freeGltf(got.motion); throw new Error('left'); }
    pre.got = got;
    // and the long part of her sheets, one a task (startFigure takes what is made by then; the rest is made after)
    const ts = performance.now();
    prebuildSheets(got.figure.scene, { stop: () => pre.taken || abort.signal.aborted }).then(n => { pre.sheetsMade = n; pre.sheetsIn = performance.now() - ts; }, () => {});
    return got;
  })();
  pre.parsed.catch(() => {});
  // (left before anyone took it: whatever was parsed is freed)
  pre.release = () => { clearTimeout(pre.late); abort.abort(); pre.parsed.then(got => { if (!pre.taken) { if (got.alive) got.alive.dispose(); freeGltf(got.figure); freeGltf(got.motion); releaseTiny(); } }, () => {}); };
  // a temple whose build failed after this began never takes it nor releases it: freed after a minute untaken
  // (the wait ends when it is taken: a timer that waits on holds the figure and the whole realm about it, 200 MB, for a minute after they were left)
  pre.parsed.then(() => { if (!pre.taken && !abort.signal.aborted) pre.late = setTimeout(() => { if (!pre.taken) pre.release(); }, 60000); }, () => {});
  return pre;
}

export function startFigure(h) {
  // T: t0 (ms, page clock) the files were first asked for; fetch, parse, create, analyse, prime (ms each); openAt (ms
  // after t0 the realm opened: the veil began to lift); compile, textures, draws (ms each, after the opening); total
  // (t0 to her being in); fade; toHer (the opening to her wholly in: the bar is 3 s with a cache, 8 s without);
  // underVeil (what was done before the opening, ms); programs, strips, draws, textures (counts)
  const live = { state: 'loading', figure: null, error: null, timings: {}, scene: h.scene, statueVisible: () => !!(h.statue && h.statue.visible) };
  const neighbours = [];
  // one of her in the world: whoever starts another, the last one goes first (a realm that was not left in order)
  // (of each: she may stand beside him in his own room)
  if (theOne.has(h.persona)) { try { theOne.get(h.persona).dispose(); } catch (e) { /* freed */ } }
  theOne.set(h.persona, live);
  const T = live.timings;
  const pre = h.pre && h.pre.persona === h.persona && h.pre.tier === h.engine.tier.name ? h.pre : prefetchFigure(h.persona, h.engine.tier.name, h.engine.renderer, h.shot);
  let uploader = null, alive = null;
  let disposed = false, fadeT = 0, fadeStart = 0, statueY0 = h.statue ? h.statue.position.y : 0, shadowsRedone = false;
  let opened = false, openedAt = 0, onOpen = null, onFaded = null;
  const faded = new Promise(r => { onFaded = r; });
  const markOpen = () => { if (!opened) { opened = true; openedAt = performance.now(); onOpen(); pre.opened(); } };
  // the opening is seen by update(); at "still" no frame may be drawn after the veil lifts, so it is also watched here
  const watchOpen = () => { if (disposed || opened) return; if (!h.opened || h.opened()) { markOpen(); h.engine.poke(); } else setTimeout(watchOpen, 50); };
  setTimeout(watchOpen, 50);
  const open = new Promise(r => { onOpen = r; });
  const base = figureBase(h.persona);
  T.t0 = Math.round(pre.t0);
  T.builtAt = Math.round(performance.now() - pre.t0);      // the temple is built (startFigure is called at the end of its build)
  try { performance.mark('fig:built'); } catch (e) { /* no user timing */ }
  const fail = (e) => {
    if (disposed) return;
    if (alive && !live.figure) { alive.dispose(); alive = null; }
    live.state = 'failed'; live.error = String(e && e.message ? e.message : e).slice(0, 160);
    console.info('figure: ' + (h.statue ? 'the statue stays (' : 'she is not here (') + live.error + ')');
  };
  // a piece of work, then a breath: under the veil a task (the temple's own work comes first, frames are not seen);
  // once the realm is open, a frame
  const breathe = () => (opened ? nextFrame() : nextTask());
  const step = async () => { await nextFrame(); return !disposed; };
  const gone = (got) => { if (!disposed) return false; if (got) { if (got.alive) got.alive.dispose(); freeGltf(got.figure); freeGltf(got.motion); } return true; };
  (async () => {
    const t0 = pre.t0;
    let tp = performance.now();
    // parsed already as a rule (the temple's build takes longer than her files): the planner and her making (about
    // 75 and 65 ms of the page's thread, one task each) are done here, in the task that ends the temple's build. They
    // are the only part of her on the temple's own path to opening (measured: the veil lifts 100-150 ms later). Put
    // after the opening each was a frame of 80-130 ms; put in a task of its own, the temple's warm-up (one long task
    // on this machine) ran first and she was made just after the veil had lifted.
    const got = pre.got || await pre.parsed;
    pre.taken = true; clearTimeout(pre.late);
    if (gone(got)) return;
    T.fetch = Math.round(pre.fetched); T.parse = Math.round(pre.parsedIn); T.primeFile = Math.round(pre.primedIn || 0); T.sheetsAhead = pre.sheetsMade || 0; T.parsedAt = Math.round(performance.now() - t0);
    live.info = got.info;
    live.state = 'preparing';
    let tq = performance.now();
    // places: the temple's own, or her folder's places.json when it gives good ones
    const L = h.layout;
    const planner = h.room ? h.room.planner : createPlanner({ colliders: h.colliders, self: h.statueCollider, nogo: [{ x: 0, z: 0, r: L.altarR }], radius: 0.45,
      bounds: [0, 0, L.Ri - 0.8], extra: [...sanctumPlaces(L).map(p => p.pos), ...sanctumWaypoints(L)] });
    let places = h.room ? h.room.places : sanctumPlaces(L, !!(got.alive && got.alive.manner.he));
    const own = got.alive && got.alive.manner;                     // (in a house built for him: what he has there for himself, a bench to sit on)
    if (own && own.house && h.room && !h.spots) places = houseSpots(places, own.house, { planner, colliders: h.colliders, sits: !!own.sits });
    live.planner = planner; live.body = h.statueCollider;      // (for whoever calls her to him: summon.js)
    measure('planner', tq);
    // a places file only when the figure names one (scene.extras.ct_figure.places), so no request goes unanswered
    const named = ((got.figure.scene.userData || {}).ct_figure || {}).places;
    if (!h.room && typeof named === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}\.json$/.test(named) && !named.includes('..')) try {
      const r = await fetch(base + named, { cache: 'no-cache', signal: pre.signal });
      if (r.ok) {
        const doc = await r.json(), read = readPlaces(doc, planner.clearance);
        if (read.dropped.length) console.info('figure: places dropped: ' + read.dropped.join('; ').slice(0, 200));
        if (read.places.some(p => p.home)) places = read.places;
      }
    } catch (e) { if (pre.signal.aborted) throw e; }
    if (gone(got)) return;
    tp = performance.now();
    const fig = createFigure({ gltf: got.figure, motion: got.motion, tier: h.engine.tier.name, places, planner, ground: h.ground,
      collider: h.statueCollider, seed: 11, defer: breathe, sheetBudget: h.shot ? 0 : SHEET_MS[h.engine.tier.name] || 0, log: (m) => console.info(m),
      lead: got.alive ? got.alive.lead : null, manner: got.alive ? got.alive.manner : {}, hem: got.alive ? (y) => got.alive.footprint(y) : null });
    if (got.alive) { alive = live.alive = got.alive; fig.object.userData.mirrorHide = alive.floorLess; alive.place({ ground: h.ground, state: fig.state, adopt: fig.adopt }); T.alive = Math.round(pre.aliveIn || 0); T.fetchAll = Math.round(pre.fetchedAll || 0); }
    measure('create', tp);
    live.figure = fig;
    // her day while nobody speaks with her: a quiet rule over the places she can stand at (web/js/alive/life.js)
    live.life = createLife({ persona: h.persona, spots: h.spots || places.map(p => (p.sit ? { id: p.id, title: p.title, pose: 'sit' } : { id: p.id, title: p.title })), ...(fig.sits ? { body: { can: () => ({ things: { sit: true } }), act() {} } } : {}) });
    // (one who sits is at home there as one who stands is: his day is asked the same way)
    if (fig.sits) for (const k of ['now', 'line']) { const ask = live.life[k].bind(live.life); live.life[k] = (s) => ask(s && s.sit && s.pose ? { ...s, mode: 'idle' } : s); }
    fig.lives(live.life.where);
    T.create = Math.round(performance.now() - tp);
    // prepare out of sight: pose analysis in slices (under the veil between the temple's own steps; once the realm is
    // open, a slice a frame, beside her programs' compiles: one is the page's thread, the other the graphics process)
    fig.object.visible = false; fig.shadow.visible = false;
    fig.setFade(0);
    const R = h.engine.renderer, cam = h.engine.camera, scene = h.scene;
    tp = performance.now();
    let ts = performance.now();
    const slice = async () => { measure('analyse slice', ts); await breathe(); ts = performance.now(); };
    // (from a task of its own: begun in the task that ends the temple's build, its first pause would let the temple's
    // warm-up, seconds long on a first visit and queued right behind, run inside what is timed as hers)
    const analysing = fig.ready.then(breathe).then(() => { ts = performance.now(); return fig.prepare({ yieldFn: slice }); }).then(() => { measure('analyse', tp); T.analyse = Math.round(performance.now() - tp); });
    analysing.catch(() => {});      // (awaited below; a failure before that must not go unheard)
    // the graphics process's long work waits for the realm to be open (under the veil it would hold up the temple's own)
    await open;
    if (disposed) return;
    await fig.ready;             // (her sheets are built one a task: every drawn copy is there before anything is primed)
    if (disposed) return;
    T.underVeil = Math.round(openedAt - t0) - T.builtAt;
    T.openAt = Math.round(openedAt - t0);
    // the temple's own first frames after the lift are its slowest: hers start a few frames later
    for (let i = 0; i < 4; i++) { await nextFrame(); if (disposed) return; }
    const frameMs = () => steadyMs;
    // into the scene only now: the temple's own warm-up under the veil compiles every material in the scene, seen or
    // not (renderer.compile walks scene.traverse), and her 30-odd programs held a first visit's veil up 2-3 s longer
    h.scene.add(fig.object, fig.shadow);
    // the living parts (small programs, pictures of numbers, the cloth let fall) begin; when each of their programs has been used once,
    // her own heavy ones are asked for, and the cloth falls on beside them (that is mostly frames, they are mostly the graphics process)
    let living = null, begun = null;
    if (alive) { await analysing; if (disposed) return; const ta = performance.now(); let go; begun = new Promise(r => { go = r; }); living = alive.prime({ R, step, begun: go }).then(ok => { T.alivePrime = Math.round(performance.now() - ta); return ok; }); living.catch(() => {}); }
    // the buffers that were not made under the veil: the sheets' drawn copies (made by createFigure), and what the opening cut short
    tp = performance.now();
    const priming = primeBuffers({ R, scene, fig, h, cam, step }).then(pr => { T.prime = Math.round(performance.now() - tp); return pr; }); priming.catch(() => {});
    // (a living figure's are heavy: her pictures go up first, and each part is drawn for the first time as soon as its program is there)
    const pictures = async () => { const t = performance.now(); uploader = createUploader({ R, fig, step, frameMs }); const up = await uploader.first(); if (up) { T.textures = Math.round(performance.now() - t); T.textureCount = up.textures; T.strips = up.strips; T.msPerMB = up.msPerMB; } return up && !disposed; };
    if (alive && (!(await pictures()) || !(await priming) || !(await Promise.race([begun.then(() => true), living])) || disposed)) return;
    let cp = await compilePrograms({ R, scene, fig, h, cam, step, frameMs, mirror: false, draw: !!alive, wanted: () => !disposed });
    if (!cp || disposed) return;
    if (!(await priming) || (living && !(await living)) || disposed) return;
    // her reflection in the floor needs as many programs again. From the cache they are here in a moment, before she comes
    // in; on a first visit, where each is a long link, she comes in without it and it follows once she stands there
    const passes = passesOf(h), mirrored = passes.some(p => p.name === 'mirror'), later = mirrored && performance.now() - tp > SLOW_LINK;
    if (mirrored && !later) {
      const mp = await compilePrograms({ R, scene, fig, h, cam, step, frameMs, mirror: true });
      if (!mp || disposed) return;
      cp = { ...cp, programs: cp.programs + mp.programs, frames: cp.frames + mp.frames };
    }
    T.compile = Math.round(performance.now() - tp); T.programs = cp.programs; T.compileFrames = cp.frames;
    await analysing;
    if (disposed) return;
    tp = performance.now();
    if (!alive && !(await pictures())) return;
    tp = performance.now();
    let dr = { draws: cp.draws, programs: 0 };
    if (!alive || (mirrored && !later)) { dr = await firstDraws({ R, scene, fig, h, cam, step, mirror: alive ? true : later ? false : undefined }); if (!dr || disposed) return; dr.draws += cp.draws; }
    if (alive) dr.programs = linked({ R, fig, h });
    if (mirrored && !later) h.mirrorOnly.push(fig.object);
    T.draws = Math.round(performance.now() - tp); T.drawCount = dr.draws; T.programsHers = dr.programs;
    T.total = Math.round(performance.now() - t0);
    // she is drawn from now on; the ambient-occlusion pass leaves her out until she is wholly in (no ghost of her)
    fig.object.userData.noAO = true;
    fig.object.visible = true; fig.shadow.visible = true;
    h.statueCollider.r = 0.42; letBy = letsBy(h.nav, h.statueCollider);
    live.state = 'in';
    if (!h.shot && !h.mute && typeof document !== 'undefined' && h.demo) addDemoButton();
    h.onIn && h.onIn(fig);
    h.engine.poke();
    // the rest of her pictures (each at its full size), a strip at a time, once she is wholly in (during the dissolve
    // the half-size pictures are enough, and a strip that waited on the graphics process held a frame 35-45 ms)
    await faded;
    if (disposed) return;
    if (later) {
      tp = performance.now();
      const mp = await compilePrograms({ R, scene, fig, h, cam, step, frameMs, mirror: true });
      if (!mp || disposed || !await firstDraws({ R, scene, fig, h, cam, step, mirror: true }) || disposed) return;
      h.mirrorOnly.push(fig.object);
      T.reflection = Math.round(performance.now() - tp); T.programs += mp.programs;
    }
    tp = performance.now();
    const rest = await uploader.rest();
    if (rest && !disposed) { T.texturesFull = Math.round(performance.now() - tp); T.stripsAll = rest.strips; T.msPerMB = rest.msPerMB || T.msPerMB; }
  })().catch(fail);

  // the page's own frame time (for pacing the programs): a running median of the last frames before she is in
  const recent = []; let steadyMs = 50, lastFrameAt = 0;
  const noteFrame = () => {
    const now = performance.now(), d = lastFrameAt ? now - lastFrameAt : 0; lastFrameAt = now;
    if (!(d > 0)) return;
    recent.push(d); if (recent.length > 15) recent.shift();
    const s = [...recent].sort((a, b) => a - b); steadyMs = s[s.length >> 1];
  };

  let letBy = null, demoButton = null;                  // (his own button: where several live together each takes his own away with him)
  async function addDemoButton() {
    try {
      if (disposed) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'figure-demo-speak'; b.textContent = `Let ${live.alive && live.alive.manner.he ? 'him' : 'her'} speak (local demo)`;
      b.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:50;padding:8px 14px;font:14px "Cormorant Garamond",serif;color:#f3e6cc;background:rgba(20,16,28,.72);border:1px solid rgba(243,230,204,.45);border-radius:6px;cursor:pointer';
      b.addEventListener('click', () => { live.speakDemo().then(r => { if (!r.ok) b.textContent = 'No demo line here (' + r.why + ')'; })
        .catch(e => console.info('figure: the demo line did not play (' + (e && e.message || e) + ')')); });
      document.body.appendChild(b); demoButton = b;
    } catch (e) { /* no demo here */ }
  }
  live.update = (t, dt, camera) => {
    if (!opened && (!h.opened || h.opened())) markOpen();      // the realm is open: the veil begins to lift
    const fig = live.figure;
    if (!fig || live.state !== 'in') { noteFrame(); return; }
    // the dissolve: she comes in as the statue sinks into its dais
    if (fadeT < FADE_S) {
      if (fadeT === 0) fadeStart = performance.now();
      fadeT = Math.min(FADE_S, fadeT + Math.min(dt, 0.05));
      const k = fadeT / FADE_S, e = k * k * (3 - 2 * k);
      fig.setFade(e);
      if (h.statue) { h.statue.position.y = statueY0 - SINK * e; h.statue.updateMatrix(); h.statue.updateMatrixWorld(true); }
      if (k >= 1) {
        if (h.statue) h.statue.visible = false;
        fig.object.userData.noAO = false;
        T.fade = Math.round(performance.now() - fadeStart);
        T.toHer = Math.round(performance.now() - openedAt);
        onFaded();
        if (!shadowsRedone && h.engine.renderer.shadowMap.enabled && h.bakedShadows) { h.engine.renderer.shadowMap.needsUpdate = true; shadowsRedone = true; }
      }
      if (h.engine.tier.name === 'still') setTimeout(() => { if (!disposed) h.engine.poke(); }, 0);    // after this frame: at "still" a frame is drawn only when asked
    }
    letBy?.(dt);                                                     // (where she fills a narrow path he gets by her)
    const tier = h.engine.tier.name;
    if (tier !== fig.tier) fig.setTier(tier);
    // (on her way to somebody who called her, an open talk does not stop her: summon.js sets live.coming; live.heed: she stops for him, as if he had stepped up)
    const focused = !!live.heed || !live.coming && !!(h.nav && h.nav.focused && h.nav.focused.kind === 'persona' && h.nav.focused.id === h.persona);
    if (demo.audio) demo.tick(dt);
    // the chat panel open in her temple is taken as open for her (the panel names no persona to the realm)
    const chat = !live.coming && !!(h.chatOpen && h.chatOpen());
    // the temple's air: a slow breeze from the door (+Z) into the hall, 0.3 to 0.8 m/s, turning a little over several
    // seconds (the sheets take their `wind` share of it, the chains their drag; h.wind === false turns it off)
    if (h.wind !== false) {
      const f = 0.55 + 0.2 * Math.sin(t * 0.23) + 0.08 * Math.sin(t * 0.71 + 1.3);
      wind[0] = 0.12 * Math.sin(t * 0.31 + 0.4); wind[1] = 0; wind[2] = -f;
      fig.setWind(wind);
    }
    const speaking = !!(h.avatar && h.avatar.speaking) || fig.face.speaking;
    neighbours.length = 0;
    if (fig.object.visible && fig.fade > 0.1) for (const other of theOne.values()) {
      const f = other.figure;
      if (other === live || other.scene !== h.scene || other.state !== 'in' || !f?.object.visible || f.fade <= 0.1) continue;
      if (Math.abs(f.state.x - fig.state.x) < 2 && Math.abs(f.state.z - fig.state.z) < 2) neighbours.push(f);
    }
    fig.step(t, dt, camera, { focused, chat, speaking, neighbours,
      level: h.avatar && h.avatar.speaking ? h.avatar.level : 0 });
    if (alive) { if (tier !== alive.tier) { alive.tier = tier; alive.setTier(tier); } alive.update({ camera, dt: tier === 'still' ? 0 : dt, talk: focused || chat ? 1 : 0, rest: h.light || 0 }); }
    h.follow && h.follow(fig, camera);
  };
  /** Her clothes: what she has, and another one on her (only while she stands; what cannot be loaded changes nothing). */
  live.outfits = () => (alive ? alive.outfits() : []);
  live.wear = async (name) => {
    if (!alive || live.state !== 'in') return { ok: false, why: 'not in' };
    return alive.wear(String(name), { R: h.engine.renderer, scene: h.scene, fig: live.figure, h, cam: h.engine.camera, step, frameMs: () => steadyMs, poke: () => h.engine.poke() });
  };
  // A local voice demonstration (this machine only: the button is never made on a public address): she speaks one recorded
  // line from her folder, <data>/figures/<persona>/voice.json = { "audio": "<name>.wav", "curve": "<name>.json" } (a
  // 52-name speech curve). No voice service is asked. The button appears only once she is in (and not in ?shot pages);
  // nothing is asked for until it is pressed.
  // clock: 'audio' plays the sound and drives the face from it; 'fixed' (recordings on a fixed time step) advances a
  // stand-in clock by each frame's dt, and the sound is laid under the frames afterwards.
  const demo = { audio: null, startedAt: null, tick() {} };
  const wind = [0, 0, 0];
  live.speakDemo = async ({ clock = 'audio' } = {}) => {
    const fig = live.figure;
    if (!fig || live.state !== 'in') return { ok: false, why: 'not in' };
    const r = await fetch(base + 'voice.json', { cache: 'no-cache', signal: pre.signal });
    if (!r.ok) return { ok: false, why: 'no voice.json' };
    const v = await r.json(), ok = (n) => typeof n === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}\.(wav|json)$/.test(n) && !n.includes('..');
    if (!ok(v.audio) || !ok(v.curve)) return { ok: false, why: 'bad voice.json' };
    const curve = await (await fetch(base + v.curve, { cache: 'no-cache', signal: pre.signal })).json();
    if (disposed) return { ok: false, why: 'gone' };
    let a;
    if (clock === 'fixed') {
      a = { currentTime: 0, paused: false, ended: false, duration: (curve.frames || []).length / (curve.fps || 60) };
      demo.tick = (dt) => { a.currentTime += dt; if (a.currentTime >= a.duration + 0.15) { a.ended = true; demo.audio = null; } };
    } else {
      a = new Audio(base + v.audio);
      demo.tick = () => { if (a.ended) demo.audio = null; };
      await a.play();
    }
    demo.audio = a; demo.startedAt = performance.now();
    fig.speak(curve, a);
    return { ok: true, seconds: curve.frames.length / curve.fps };
  };
  live.dispose = () => {
    if (disposed) return;
    disposed = true; live.state = 'gone'; if (theOne.get(h.persona) === live) theOne.delete(h.persona);
    pre.release();
    releaseTiny();
    onFaded();
    if (uploader) uploader.close();
    onOpen();
    if (demo.audio && demo.audio.pause) { try { demo.audio.pause(); } catch (e) { /* stopped */ } }
    demo.audio = null;
    if (demoButton) { demoButton.remove(); demoButton = null; }
    if (alive) { alive.dispose(); alive = live.alive = null; }
    if (live.figure) {
      const i = h.mirrorOnly.indexOf(live.figure.object); if (i >= 0) h.mirrorOnly.splice(i, 1);
      live.figure.dispose(); live.figure = null;
    }
  };
  void THREE;
  return live;
}
