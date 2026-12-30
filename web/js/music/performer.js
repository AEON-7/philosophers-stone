// Who holds which note.  Every way of playing (keys, touch, each MIDI device) is a SOURCE; a note sounds as long as any
// source, a pedal or the hold switch keeps it, and a source that vanishes takes everything it held with it.
// Pure logic: `send` is the engine's.  No note can stick, because nothing here is ever counted, only listed.
export function createPerformer({ send, onChange = () => {} }) {
  const down = new Map();                                             // note -> Set of 'source key'
  const pedals = new Set(), kept = new Set(), latched = new Set(), bends = new Map(), wheels = new Map(), presses = new Map();
  let hold = false, octave = 0, velocity = 0.8;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const off = n => { kept.delete(n); latched.delete(n); send({ t: 'off', part: 'keys', n }); };
  const latest = (map, fallback) => map.size ? [...map.values()].pop() : fallback;
  const api = {
    get octave() { return octave; }, get velocity() { return velocity; }, get hold() { return hold; },
    /** Notes that should sound now. */
    get notes() { return [...new Set([...down.keys(), ...kept, ...latched])].sort((a, b) => a - b); },
    setOctave(o) { octave = clamp(Math.round(o), -4, 4); onChange(); }, setVelocity(v) { velocity = clamp(v, 0.05, 1); onChange(); },
    /** key: whatever names the finger ('KeyZ', a pointer, a note). The same key always releases the note it began. */
    press(source, key, n, v = velocity) {
      if (!Number.isInteger(n) || n < 0 || n > 127) return false; const id = source + ' ' + key; api.release(source, key);
      if (hold && !down.size && latched.size) for (const k of [...latched]) off(k);                         // a new chord takes the held one's place
      if (!down.has(n)) down.set(n, new Set()); down.get(n).add(id); send({ t: 'on', part: 'keys', n, v: clamp(v, 0.01, 1) }); onChange(); return true;
    },
    release(source, key) {
      const id = source + ' ' + key; let found = false;
      for (const [n, set] of down) if (set.delete(id)) { found = true; if (!set.size) { down.delete(n); if (hold) latched.add(n); else if (pedals.size) kept.add(n); else off(n); } }
      if (found) onChange(); return found;
    },
    pedal(source, on) { if (on) pedals.add(source); else pedals.delete(source); if (!pedals.size) for (const n of [...kept]) if (!down.has(n)) off(n); else kept.delete(n); onChange(); },
    get pedalDown() { return pedals.size > 0; },
    setHold(on) { hold = !!on; if (!hold) for (const n of [...latched]) if (down.has(n)) latched.delete(n); else if (pedals.size) { latched.delete(n); kept.add(n); } else off(n); onChange(); },
    bend(source, v) { v = clamp(v, -1, 1); bends.delete(source); if (v) bends.set(source, v); send({ t: 'bend', part: 'keys', v: latest(bends, 0) }); },
    wheel(source, v) { wheels.delete(source); wheels.set(source, clamp(v, 0, 1)); send({ t: 'wheel', part: 'keys', v: latest(wheels, 0) }); },
    pressure(source, v) { v = clamp(v, 0, 1); presses.delete(source); if (v) presses.set(source, v); send({ t: 'pressure', part: 'keys', v: latest(presses, 0) }); },
    /** A source is gone (unplugged, focus lost): all it held is let go, its pedal and wheels too. */
    drop(source) {
      for (const [n, set] of [...down]) { let mine = false; for (const id of [...set]) if (id.startsWith(source + ' ')) { set.delete(id); mine = true; } if (mine && !set.size) { down.delete(n); if (hold) latched.add(n); else if (pedals.size && !(pedals.size === 1 && pedals.has(source))) kept.add(n); else off(n); } }
      if (pedals.has(source)) api.pedal(source, false); if (bends.has(source)) api.bend(source, 0); if (presses.has(source)) api.pressure(source, 0); if (wheels.has(source)) { wheels.delete(source); send({ t: 'wheel', part: 'keys', v: latest(wheels, 0) }); } onChange();
    },
    /** Everything, from everyone. hard: echoes too, and the clock stops. */
    allOff(hard = false) { down.clear(); pedals.clear(); kept.clear(); latched.clear(); bends.clear(); presses.clear(); wheels.clear(); send({ t: hard ? 'panic' : 'release' }); onChange(); },
  };
  return api;
}
