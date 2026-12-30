// MIDI controllers through the browser's own Web MIDI.  Several at once, plugged in and out while playing.
//
//   parse(bytes)  -> { type: 'on'|'off'|'bend'|'cc'|'pressure'|'panic', ch, … } or null     (pure)
//   createMidi({ performer, send, onControl, request, store })
//     .enable()   asks the browser (it asks the person); call it from a click.   .devices  .state  .why
//     .learn(path)  the next knob that moves drives that setting;  .forget(path);  .maps
// Sustain (64), modulation (1), expression is a learnable control like any other. Channel 10 plays the drums.
export function parse(d) {
  if (!d || d.length < 1) return null; const s = d[0]; if (s < 0x80 || s >= 0xF0) return null;                                          // clock, sensing and system messages are not for us
  const type = s & 0xF0, ch = (s & 15) + 1, a = d[1], b = d[2]; const ok = v => Number.isInteger(v) && v >= 0 && v < 128;
  if (!ok(a) || (type !== 0xD0 && type !== 0xC0 && !ok(b))) return null;
  switch (type) {
    case 0x90: return b ? { type: 'on', ch, n: a, v: b / 127 } : { type: 'off', ch, n: a };
    case 0x80: return { type: 'off', ch, n: a };
    case 0xE0: { const v = (b << 7 | a) - 8192; return { type: 'bend', ch, v: v < 0 ? v / 8192 : v / 8191 }; }
    case 0xD0: return { type: 'pressure', ch, v: a / 127 };
    case 0xA0: return { type: 'pressure', ch, v: b / 127, n: a };
    case 0xB0: return a === 120 ? { type: 'panic', ch } : a >= 123 ? { type: 'release', ch } : a === 121 ? { type: 'center', ch } : { type: 'cc', ch, cc: a, v: b / 127 };
    default: return null;
  }
}
export function createMidi({ performer, send, onControl = () => {}, onChange = () => {}, request = globalThis.navigator?.requestMIDIAccess ? o => navigator.requestMIDIAccess(o) : null, store = globalThis.localStorage }) {
  let access = null, state = request ? 'off' : 'missing', why = request ? '' : (globalThis.isSecureContext === false ? 'MIDI needs the https address' : 'this browser has no MIDI; Chrome, Edge and Firefox do'), learning = null, moved = 0;
  const open = new Map(); let maps = {};
  try { const m = JSON.parse(store?.getItem('stone-midi-map') || '{}'); if (m && typeof m === 'object') for (const [k, v] of Object.entries(m).slice(0, 200)) if (/^\d{1,3}$/.test(k) && typeof v === 'string') maps[k] = v.slice(0, 40); } catch (e) { /* none */ }
  const save = () => { try { store?.setItem('stone-midi-map', JSON.stringify(maps)); } catch (e) { /* private window */ } };
  function hear(id, data) {
    const m = parse(data); if (!m) return; const src = 'midi:' + id; moved = performance.now();
    if (m.ch === 10 && (m.type === 'on' || m.type === 'off')) { send({ t: m.type, part: 'drums', n: m.n, v: m.v }); return; }
    const key = m.ch + '.' + m.n;
    if (m.type === 'on') performer.press(src, key, m.n, m.v); else if (m.type === 'off') performer.release(src, key);
    else if (m.type === 'bend') performer.bend(src, m.v); else if (m.type === 'pressure') performer.pressure(src, m.v);
    else if (m.type === 'release') performer.drop(src); else if (m.type === 'panic') performer.allOff(true);
    else if (m.type === 'center') { performer.bend(src, 0); performer.pressure(src, 0); performer.wheel(src, 0); performer.pedal(src, false); }
    else if (m.type === 'cc') {
      if (learning && m.cc !== 64) { for (const k of Object.keys(maps)) if (maps[k] === learning) delete maps[k]; maps[m.cc] = learning; learning = null; save(); onChange(); }
      if (maps[m.cc]) onControl(maps[m.cc], m.v); else if (m.cc === 1) performer.wheel(src, m.v); else if (m.cc === 64) performer.pedal(src, m.v >= 0.5);
    }
  }
  function look() {
    if (!access) return; const here = new Set();
    for (const p of access.inputs.values()) if (p.state !== 'disconnected') { here.add(p.id); if (!open.has(p.id)) { open.set(p.id, { port: p, name: String(p.name || 'MIDI device').slice(0, 60) }); p.onmidimessage = ev => hear(p.id, ev.data); p.open?.()?.catch?.(() => {}); } }
    for (const [id, d] of [...open]) if (!here.has(id)) { d.port.onmidimessage = null; open.delete(id); performer.drop('midi:' + id); }        // unplugged with keys down: let them go
    onChange();
  }
  return {
    get state() { return state; }, get why() { return why; }, get devices() { return [...open].map(([id, d]) => ({ id, name: d.name })); }, get learning() { return learning; }, get maps() { return { ...maps }; }, get lastMessage() { return moved; },
    async enable() {
      if (!request) return false; if (access) { look(); return true; } state = 'asking'; onChange();
      try { access = await request({ sysex: false }); access.onstatechange = look; state = 'on'; why = ''; look(); return true; } catch (e) { access = null; state = 'refused'; why = e?.name === 'SecurityError' || e?.name === 'NotAllowedError' ? 'the browser was told not to share MIDI; allow it in the address bar' : 'MIDI did not open: ' + String(e?.message || e).slice(0, 80); onChange(); return false; }
    },
    learn(path) { learning = learning === path ? null : path; onChange(); }, forget(path) { for (const k of Object.keys(maps)) if (maps[k] === path) delete maps[k]; save(); onChange(); },
    ccFor(path) { const k = Object.keys(maps).find(k => maps[k] === path); return k === undefined ? null : Number(k); },
    dispose() { if (access) access.onstatechange = null; for (const [id, d] of open) { d.port.onmidimessage = null; performer.drop('midi:' + id); d.port.close?.()?.catch?.(() => {}); } open.clear(); access = null; },
  };
}
