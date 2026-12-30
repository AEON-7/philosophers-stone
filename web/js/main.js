// The entry point: one engine, one walker, one realm at a time.
//   ?quality=high|med|low|still   ?shot=1 (no HUD, no arrival move; window.__templeReady flags a settled frame)
//   ?pose=x,y,z,lx,ly,lz[,fov]    park the camera for a screenshot      ?focus=<poi id>   step up to a point of interest
import { createEngine, THREE } from './core/engine.js';
import { createSky } from './core/sky.js';
import { createMaterials } from './core/materials.js';
import { createKit } from './core/kit.js';
import { createFx } from './core/fx.js';
import { createNav } from './core/nav.js';
import { createPlayer } from './core/player.js';
import { createLabels } from './core/labels.js';
import { api as calls } from './core/api.js';
import { withLocalKey } from './core/local-key.js';
import { whoComes } from './core/local.js';
import { switched } from './core/switched.js';
import { createRealms } from './world/realms.js';
import { createHud } from './ui/hud.js';
import { watchPicture } from './core/lost.js';

const q = new URLSearchParams(location.search);
const shot = q.has('shot');
document.body.classList.toggle('shot', shot);
const canvas = document.getElementById('view');
const api = withLocalKey(calls);

let engine;
try {
  engine = createEngine(canvas, { quality: q.get('quality') || undefined, fixedResolution: shot });
} catch (e) {
  document.querySelector('.veil-sub').textContent = 'This browser could not start WebGL2, which the realm needs.';
  throw e;
}
const M = createMaterials(engine);
const F = createFx(engine, M);
const K = createKit(engine, M, F);
const nav = createNav(engine, canvas);
const labels = createLabels(engine, document.getElementById('labels'));

const ctx = { THREE, engine, nav, labels, M, K, F, createSky: (preset = 'bluehour') => createSky(engine, preset, M), api, shot, query: q, tier: engine.tier, go: null, hud: null, audio: null, media: null,
  cache: new Map(),
  /** Fetch once per page (personas, design tokens, overlay…). `fresh` forces a reload. */
  async once(key, fn, fresh) { if (fresh || !ctx.cache.has(key)) ctx.cache.set(key, fn()); return ctx.cache.get(key); } };
if (!shot && !q.has('pose')) engine.player = createPlayer(ctx);
ctx.hud = await createHud(ctx);
engine.player?.init(ctx.hud.ui);
watchPicture(canvas, { talking: () => !!(ctx.chat && (ctx.chat.isOpen || ctx.chat.speaking)) });
try { const { createAudio } = await import('./core/audio.js'); ctx.audio = createAudio(ctx); } catch (e) { /* sound is optional */ }
try { const { createMedia } = await import('./core/media.js'); ctx.media = createMedia(ctx); } catch (e) { /* exhibits are optional */ }

// the blackboard comes when the temple stands: nobody waits for it before that but whoever goes to it at once.  Without it the board hangs there as it always did
let lesson = null; ctx.boardReady = () => (lesson ||= import('./ui/board.js').then(m => (ctx.board = m.createBoard(ctx)), e => { console.error(e); lesson = null; return null; }));

// every face the labels and HUD use is in memory before the world is shown: a font that arrives later
// re-flows text that is already on screen
try { await Promise.race([Promise.all(['400 15px Cinzel', '600 15px Cinzel', '400 15px "Cormorant Garamond"', 'italic 400 15px "Cormorant Garamond"',
  '600 15px "Cormorant Garamond"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* fonts are a nicety */ }
const realms = createRealms(ctx);
let pose = null;                      // ?pose=…: park the camera (screenshots); applied before the realm updates
engine.onFrame((t, dt) => {
  nav.update(t, dt);
  if (pose) { engine.camera.position.set(pose[0], pose[1], pose[2]); engine.camera.lookAt(pose[3], pose[4], pose[5]);
    if (pose[6] && engine.camera.fov !== pose[6]) { engine.camera.fov = pose[6]; engine.camera.updateProjectionMatrix(); } }
  realms.update(t, dt);
  if (ctx.together) ctx.together.update(t, dt);       // where the two of them go together (ui/together.js)
  if (ctx.summon) ctx.summon.update(t, dt);           // whoever was called to him (figure/summon.js); nobody, until the bell is first rung
  M.update?.(t);
  F.update(t, dt, engine.camera);
  labels.attend('focus', nav.focused);                // what the visitor stepped up to or opened keeps its labels,
  labels.attend('card', ctx.hud.inspected);           // wall or no wall
  labels.update(t, dt);
  ctx.audio?.update?.(t, dt, engine.camera);
  ctx.hud.update(t, dt);
});
window.__empyrean = { engine, nav, realms, ctx };
// The bell and walking together: only for a visitor who meets somebody with a living figure (core/local.js, whoComes).  Not waited for longer than a moment.
const bells = whoComes(ctx).then(async who => {
  if (who && !who.length) return; ctx.comes = p => !who || who.includes(p);
  try { const { createBell } = await import('./ui/bell.js'); ctx.bell = createBell(ctx); } catch (e) { console.warn('no bell:', e && e.message); return; }
  try { const { createTogetherUi } = await import('./ui/together.js'); ctx.together = createTogetherUi(ctx); } catch (e) { console.warn('not together:', e && e.message); }
});
// what they dreamed about the stones: his alone, behind the switch `dreams` (docs/STONE-DREAMS.md); nobody waits for it
switched(ctx, ['dreams']).then(async on => { if (on) { const { createDreams } = await import('./ui/dreams.js'); ctx.dreams = createDreams(ctx); } }).catch(e => console.warn('no dreams:', e && e.message));
await Promise.race([bells, new Promise(r => setTimeout(r, 1500))]);
engine.start();
await realms.start();
(function soon() { if (window.__templeReady) ctx.boardReady(); else setTimeout(soon, 120); })();      // after the first picture, not beside it

// screenshot helpers
if (q.get('pose')) {
  const p = q.get('pose').split(',').map(Number);
  if (p.length >= 6 && p.every(Number.isFinite)) {
    nav.enable(false);
    pose = p;
  }
} else if (q.get('focus')) {
  const poi = (realms.current?.pois || []).find(x => x.id === q.get('focus'));
  if (poi && poi.focus) nav.focus(poi.focus, poi, 0.01);
}
