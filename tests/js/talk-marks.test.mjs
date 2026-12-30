import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFilter, clean } from '../../web/js/lib/talk-marks.js';

function stream(chunks, marks = true) {
  const reader = createFilter({ marks });
  const out = [...chunks.map(c => reader.push(c)), reader.end()];
  return {
    show: out.map(r => r.show).join(''), say: out.map(r => r.say).join(''),
    parts: out.flatMap(r => r.parts).map(p => p.say).join(''),
    acts: out.flatMap(r => r.acts),
  };
}

test('standalone narration never reaches text, speech or voice parts across stream boundaries', () => {
  for (const cue of ['I smile and shake my head slowly.', '*I smile and shake my head slowly.*', '(I nod.)', '_I shake my head_']) {
    const text = `${cue} [[do shake]]Try this. [[feel warm]]Yes.`;
    const words = 'Try this. Yes.';
    const acts = [{ do: 'gesture', name: 'shake', at: 0 }, { do: 'feel', feel: { warm: 0.6 }, at: 10 }];
    const expected = { say: words, show: words, parts: words, acts };
    assert.deepEqual(clean(text), { text: words, acts });
    assert.deepEqual(stream([...text]), expected);
    for (let i = 0; i <= text.length; i++) assert.deepEqual(stream([text.slice(0, i), text.slice(i)]), expected);
  }
  assert.equal(stream(['Yes. I smile. Here is why.']).show, 'Yes. Here is why.');
});

test('keep statements, quotations, code and non-companion text', () => {
  for (const text of ['I smile when I hear that.', 'I shake my head at the idea.', '“I smile and shake my head slowly.”', '`I smile.`', 'I smile? Is that what you said?']) {
    assert.equal(stream([...text]).show, text);
    assert.equal(clean(text).text, text);
  }
  const code = '```js\nI smile.\n```';
  assert.equal(stream([...code]).show, code);
  assert.equal(stream(['I smile.'], false).say, 'I smile.');
});
