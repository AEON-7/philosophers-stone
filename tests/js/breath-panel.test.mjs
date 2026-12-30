import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const web = name => readFileSync(new URL('../../web/' + name, import.meta.url), 'utf8');
const css = 'js/breath/breath.css';
test('the breathing controls have styles before the cave is built', () => {
  assert.ok(web('index.html').includes(`<link rel="stylesheet" href="${css}">`));
  assert.match(web(css), /\.br-card:not\(\.on\)/);
});

let JSDOM;
try { ({ JSDOM } = createRequire(import.meta.url)('jsdom')); } catch { /* optional */ }
test('walking, sitting and breathing show different controls', { skip: !JSDOM }, async t => {
  const { window } = new JSDOM(web('index.html'));
  const { document } = window;
  Object.assign(globalThis, { window, document });
  t.after(() => { window.close(); delete globalThis.window; delete globalThis.document; });
  const { createPanel } = await import('../../web/js/breath/panel.js');
  const style = document.createElement('style');
  style.textContent = web(css);
  document.head.append(style);
  const wish = { rhythm: 'even', minutes: 3, kinds: ['sea'], guide: '' };
  const panel = createPanel({}, {
    wish, change: (k, v) => { wish[k] = v; }, guides: { choices: async () => [] },
    sit() { panel.near(false); panel.open(); }, leave() { panel.close(); },
    begin() { document.body.classList.add('breathing'); panel.round(true); },
    end() { document.body.classList.remove('breathing'); panel.round(false); },
  });
  const el = s => document.querySelector(s);
  const computed = s => window.getComputedStyle(el(s));
  const visible = () => ['.br-card', '.br-pill', '.br-bar'].filter(s => computed(s).display !== 'none');
  assert.deepEqual(visible(), []);
  panel.near(true);
  assert.deepEqual(visible(), ['.br-pill']);
  el('.br-pill').click();
  await Promise.resolve();
  assert.deepEqual(visible(), ['.br-card']);
  assert.equal(computed('.br-card').position, 'absolute');
  assert.equal(computed('.br-card').transform, 'translate(-50%, -50%)');
  assert.equal(computed('.br-card').overflow, 'auto');
  el('[value="box"]').click();
  el('[name="br-minutes"][value="5"]').click();
  assert.equal(wish.rhythm, 'box');
  assert.equal(wish.minutes, 5);
  el('.br-go').click();
  assert.deepEqual(visible(), ['.br-bar']);
  el('.br-bar button').click();
  assert.deepEqual(visible(), []);
  panel.open();
  el('.br-card select').dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
  assert.deepEqual(visible(), []);
  panel.dispose();
  assert.equal(el('.br-card'), null);
});
