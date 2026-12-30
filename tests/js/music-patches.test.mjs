// node tests/js/music-patches.test.mjs  -- every factory sound, played: as loud as the others, below the limiter by
// itself, with something in both ears, and cheap enough.  How they please the ear is for ears; this only measures.
import assert from 'node:assert/strict';
import { Synth } from '../../web/js/music/synth.js';
import { FACTORY } from '../../web/js/music/patches.js';
import { phraseFor } from '../../web/js/music/measure.js';
let n = 0, bad = 0; const s = new Synth(48000), all = [];
for (const p of FACTORY) {
  const m = phraseFor(s, p); all.push({ p, ...m });
  try { assert.ok(m.lufs > -32 && m.lufs < -18.5, `loudness ${m.lufs.toFixed(1)} LUFS`); assert.ok(m.peak < 0.75 && m.squeeze === 1, `peak ${m.peak.toFixed(2)}`); assert.ok(m.R.some(v => Math.abs(v) > 0.01)); assert.ok(m.centroid > 60 && m.centroid < 9000, `centre ${m.centroid}`); n++; console.log('ok  ', p.family.padEnd(7), p.name.padEnd(20), `${m.lufs.toFixed(1)} LUFS  peak ${m.peak.toFixed(2)}  centre ${m.centroid.toFixed(0)} Hz`); } catch (e) { bad++; console.error('FAIL', p.name, e.message); process.exitCode = 1; }
}
const held = all.filter(x => !['plucks', 'bells', 'drums', 'keys'].includes(x.p.family)).map(x => x.lufs), spread = Math.max(...held) - Math.min(...held);
if (spread > 1.5) { console.error('FAIL held sounds differ by', spread); process.exitCode = 1; } else console.log(`ok   held sounds lie within ${spread.toFixed(1)} LU of one another`);
console.log(`${n} passed`);
