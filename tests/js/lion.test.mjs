// The Sphinx the page draws is the one the formula says (tools/lion-form.mjs): the smallest of the meshes is baked again and compared; all five are whole, closed in their box and small.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { bake } from '../../tools/bake-lion.mjs';
const file = n => fs.readFileSync(new URL(`../../web/assets/thoth/lion-${n}.bin`, import.meta.url));
test('the far lion is what the formula gives today', () => { assert.ok(bake('far').equals(file('far')), 'run tools/bake-lion.mjs again'); });
test('each file: whole parts, every index a corner, the head higher than the back, small', () => {
  const most = { body: 5e5, head: 6e5, face: 8e5, low: 7.5e5, far: 2.1e5 };
  for (const n of Object.keys(most)) {
    const b = file(n); assert.equal(b.toString('latin1', 0, 4), 'LION'); assert.ok(b.length < most[n]); const parts = b.readUInt32LE(4); let at = 8 + parts * 32, top = -9, front = -9;
    for (let k = 0; k < parts; k++) { const h = 8 + k * 32, c = b.readUInt32LE(h), i = b.readUInt32LE(h + 4); top = Math.max(top, b.readFloatLE(h + 24)); front = Math.max(front, b.readFloatLE(h + 28)); at += (c * 3 + (c * 3) % 2) * 2 + c * 8; for (let j = 0; j < i; j++) assert.ok(b.readUInt16LE(at + j * 2) < c); at += (i + i % 2) * 2; }
    assert.equal(at, b.length); assert.ok(top > 0 && top < 3.9 && front > 0 && front < 5);
    if (n === 'low' || n === 'far') assert.ok(top > 3 && front > 4);
  }
});
