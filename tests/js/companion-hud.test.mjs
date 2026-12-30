// Full HUD with an isolated Stone server and a stand-in model. No WebGL or personal sessions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setImmediate as tick } from 'node:timers/promises';
import { THREE, TIERS } from '../../web/js/core/engine.js';
import { api } from '../../web/js/core/api.js';
import { withLocalKey } from '../../web/js/core/local-key.js';
import { whoComes } from '../../web/js/core/local.js';

let JSDOM;
try { ({ JSDOM } = createRequire(import.meta.url)('jsdom')); } catch { /* optional */ }
const origin = process.env.STONE_TEST_ORIGIN;
test('game HUD, bell, one-to-one chat and actual route selection', { skip: !JSDOM || !origin }, async t => {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const { window } = new JSDOM('<link data-ui><main id="hud"></main><canvas id="view"></canvas><div id="veil"></div>',
    { url: origin + '/#/hall', pretendToBeVisual: true });
  t.after(() => window.close());
  const { document, location, localStorage, sessionStorage, Node, CustomEvent } = window;
  Object.assign(globalThis, { window, document, location, localStorage, sessionStorage, Node, CustomEvent,
    innerWidth: 1366, innerHeight: 768, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    matchMedia: () => ({ matches: false }), ResizeObserver: class { observe() {} disconnect() {} } });
  const request = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, opts) => request(new URL(url, origin), opts));
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {} });
  const ctx = { THREE, api: withLocalKey(api), query: new URLSearchParams(), cache: new Map(),
    async once(key, fn, fresh) { if (fresh || !this.cache.has(key)) this.cache.set(key, fn()); return this.cache.get(key); },
    engine: { camera: new THREE.PerspectiveCamera(), renderer: { domElement: document.querySelector('canvas') }, tier: TIERS.low, poke() {} },
    nav: { state: { x: 0, z: 0, yaw: 0, y: 1.65 }, on() {}, attachStick() {} },
    realm: { id: 'plaza', pois: [], place: { crossing: true } }, go(hash) { location.hash = hash; } };
  const { createHud } = await import('../../web/js/ui/hud.js');
  ctx.hud = await createHud(ctx);
  window.__empyrean = { ctx, realms: { current: ctx.realm } };
  const people = await whoComes(ctx);
  assert.ok(people.includes('celina'));
  ctx.comes = p => people.includes(p);
  ctx.bell = (await import('../../web/js/ui/bell.js')).createBell(ctx);
  ctx.together = (await import('../../web/js/ui/together.js')).createTogetherUi(ctx);
  await ctx.together.load();
  for (const [id, text, target] of [['celina', 'Celina can you take me to your palace?', '#/house/celina'], ['einstein', 'Take me to your office', '#/house/einstein/room']]) {
    if (id === 'einstein') {
      location.hash = '#/hall';
      ctx.nav.mode = 'pilgrim';
      ctx.realm.place.crossing = false;
    }
    await ctx.chat.open(id);
    await tick();
    const pair = document.querySelector('.ch-pair .tg-pair');
    assert.ok(pair && !pair.hidden && !pair.closest('[hidden]'));
    assert.match(pair.textContent, /Follow me.*Lead the way/);
    await ctx.chat.say(text);
    await tick();
    assert.equal(location.hash, target);
    ctx.chat.close();
  }
});
