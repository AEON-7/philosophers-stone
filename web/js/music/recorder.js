// Takes: what was played, as sound (a WAV file) and as notes (a small list, or a standard MIDI file).
// Made only when asked, kept only in this browser (IndexedDB), and nothing is sent anywhere from here.
//
//   createRecorder({ engine })  .start()  .stop() -> take   .on(fn)
//   toWav(l, r, rate) -> Blob          toMidiFile(take) -> Blob
//   notesFrom(events, fs, from, to)    pair the core's on and off events into notes
//   findKey(notes) -> { tonic, mode, name, sure } or null
//   handoff(take) -> plain object for another tool: tempo, key, length, notes, the sounds used (no audio inside)
//   openShelf() -> { list, get, put, rename, remove }
import { PARTS } from './synth.js';
import { rng } from './tables.js';

export const TAKE_SPEC = 'philosophers-stone/take@1';
export const MAX_SECS = 600;
const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const noteName = n => NOTE[n % 12] + (Math.floor(n / 12) - 1);

/** Float samples to 16 bits with a whisper of (seeded) noise, so that quiet tails fade instead of crumbling. */
export function toShorts(x, r = rng(1)) { const o = new Int16Array(x.length); for (let i = 0; i < x.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767 + r() - r()))); return o; }
export function toWav(l, r, rate) {
  const L = [].concat(l), R = [].concat(r), n = L.reduce((s, c) => s + c.length, 0), h = new DataView(new ArrayBuffer(44)), txt = (at, s) => { for (let i = 0; i < s.length; i++) h.setUint8(at + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); h.setUint32(4, 36 + n * 4, true); txt(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 2, true); h.setUint32(24, rate, true); h.setUint32(28, rate * 4, true); h.setUint16(32, 4, true); h.setUint16(34, 16, true); txt(36, 'data'); h.setUint32(40, n * 4, true);
  const parts = [h.buffer]; for (let k = 0; k < L.length; k++) { const a = L[k], b = R[k], o = new Int16Array(a.length * 2); for (let i = 0; i < a.length; i++) { o[i * 2] = a[i]; o[i * 2 + 1] = b[i]; } parts.push(o.buffer); }
  return new Blob(parts, { type: 'audio/wav' });
}
export function notesFrom(events, fs, from, to) {
  const open = new Map(), out = [];
  const end = (k, at) => { const o = open.get(k); if (o) { open.delete(k); o.dur = Math.max(0.01, at - o.at); out.push(o); } };
  for (const [f, part, on, n, v] of events) { const t = Math.max(0, (f - from) / fs), k = part * 128 + n; if (on) { end(k, t); const o = { at: t, dur: 0, note: n, vel: v, part: PARTS[part] }; if (PARTS[part] === 'drums') { o.dur = 0.1; out.push(o); } else open.set(k, o); } else end(k, t); }
  for (const k of [...open.keys()]) end(k, (to - from) / fs);
  const r = v => Math.round(v * 10000) / 10000; return out.map(o => ({ ...o, at: r(o.at), dur: r(o.dur) })).sort((a, b) => a.at - b.at || a.note - b.note);
}
// how much each step of the scale belongs, as listeners judge it (Krumhansl and Kessler)
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export function findKey(notes) {
  const h = new Array(12).fill(0); let n = 0; for (const o of notes) if (o.part !== 'drums') { h[o.note % 12] += Math.min(2, o.dur) * (0.4 + (o.vel ?? 0.8)); n++; } if (n < 3) return null;
  const fit = (p, t) => { const a = h.map((_, i) => h[(i + t) % 12]), ma = a.reduce((s, v) => s + v, 0) / 12, mp = p.reduce((s, v) => s + v, 0) / 12; let x = 0, y = 0, z = 0; for (let i = 0; i < 12; i++) { x += (a[i] - ma) * (p[i] - mp); y += (a[i] - ma) ** 2; z += (p[i] - mp) ** 2; } return y ? x / Math.sqrt(y * z) : 0; };
  const all = []; for (let t = 0; t < 12; t++) all.push([fit(MAJOR, t), t, 'major'], [fit(MINOR, t), t, 'minor']); all.sort((a, b) => b[0] - a[0]);
  return { tonic: NOTE[all[0][1]], mode: all[0][2], name: NOTE[all[0][1]] + ' ' + all[0][2], sure: Math.round(Math.max(0, all[0][0] - all[1][0]) * 100) / 100 };
}
export function toMidiFile(take) {
  const PPQ = 480, tick = s => Math.round(s * take.bpm / 60 * PPQ), vlq = n => { const o = [n & 127]; while (n >>= 7) o.unshift(n & 127 | 128); return o; }, chunk = (id, b) => [...id].map(c => c.charCodeAt(0)).concat([b.length >>> 24, b.length >>> 16 & 255, b.length >>> 8 & 255, b.length & 255], b);
  const us = Math.round(60000000 / take.bpm), ascii = s => [...String(s)].map(c => c.charCodeAt(0) & 127).slice(0, 100), title = ascii(take.title || 'Take'), tracks = [[0, 0xFF, 0x03, title.length, ...title, 0, 0xFF, 0x51, 3, us >> 16, us >> 8 & 255, us & 255, 0, 0xFF, 0x58, 4, 4, 2, 24, 8, 0, 0xFF, 0x2F, 0]];
  for (const part of PARTS) { const mine = take.notes.filter(n => n.part === part); if (!mine.length) continue; const ch = part === 'drums' ? 9 : PARTS.indexOf(part), ev = mine.flatMap(n => [[tick(n.at), 1, n], [Math.max(tick(n.at) + 1, tick(n.at + n.dur)), 0, n]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), nm = ascii(part), b = [0, 0xFF, 0x03, nm.length, ...nm]; let was = 0; for (const [t, on, n] of ev) { b.push(...vlq(t - was), (on ? 0x90 : 0x80) | ch, n.note, on ? Math.max(1, Math.round(n.vel * 127)) : 0); was = t; } b.push(0, 0xFF, 0x2F, 0); tracks.push(b); }
  return new Blob([Uint8Array.from([...chunk('MThd', [0, 1, 0, tracks.length, PPQ >> 8, PPQ & 255]), ...tracks.flatMap(t => chunk('MTrk', t))])], { type: 'audio/midi' });
}
export function handoff(take) { return { spec: TAKE_SPEC, title: take.title, made: take.made, seconds: take.seconds, bpm: take.bpm, beats: Math.round(take.seconds * take.bpm / 60 * 100) / 100, meter: '4/4', key: take.key?.name || null, keySure: take.key?.sure ?? null, sounds: take.sounds, rate: take.rate, channels: 2, notes: take.notes.map(n => [n.at, n.dur, n.note, n.vel, n.part]) }; }

export function createRecorder({ engine, sounds = () => ({}), title = () => 'Take', max = MAX_SECS }) {
  let on = false, l = [], r = [], frames = 0, dither = null, done = null, timer = 0; const subs = new Set(), tell = () => { for (const f of subs) f(); };
  engine.on('tape', m => { if (!on && !done) return; l.push(toShorts(m.l, dither)); r.push(toShorts(m.r, dither)); frames += m.l.length; if (on && frames >= max * engine.rate) api.stop(); });
  engine.on('notes', m => { if (!done) return; const f = done; done = null; clearTimeout(timer); const notes = notesFrom(m.events, m.fs, m.from, m.to), key = findKey(notes); f({ spec: TAKE_SPEC, id: 'tk-' + Date.now().toString(36), title: title(), made: new Date().toISOString(), rate: m.fs, seconds: Math.round(frames / m.fs * 1000) / 1000, bpm: m.bpm, key, sounds: sounds(), notes, wav: toWav(l, r, m.fs) }); l = []; r = []; });
  const api = {
    get on() { return on; }, get seconds() { return frames / engine.rate; }, watch(fn) { subs.add(fn); return () => subs.delete(fn); }, onAutoStop: null,
    start() { if (on || engine.state !== 'awake') return false; on = true; l = []; r = []; frames = 0; dither = rng(1); engine.send({ t: 'take', on: true }); tell(); return true; },
    stop() { if (!on) return Promise.resolve(null); on = false; const p = new Promise(res => { done = res; timer = setTimeout(() => { done = null; res(null); }, 4000); }); engine.send({ t: 'take', on: false }); tell(); if (frames >= max * engine.rate) p.then(t => api.onAutoStop?.(t)); return p; },
    /** The instrument went to sleep: what was being taken is lost, and says so. */
    abandon() { if (on) { on = false; l = []; r = []; tell(); return true; } return false; },
  };
  return api;
}

/** The shelf of kept takes. If the browser allows no storage (a private window), they stay until the page closes. */
export async function openShelf(name = 'stone-music') {
  const mem = new Map(), slim = t => { const { wav, ...rest } = t; return { ...rest, bytes: wav?.size || 0 }; }; let db = null;
  try { db = await new Promise((ok, no) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => q.result.createObjectStore('takes', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked')); }); } catch (e) { db = null; }
  const run = (mode, f) => new Promise((ok, no) => { const tx = db.transaction('takes', mode), q = f(tx.objectStore('takes')); tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error || new Error('not kept')); });
  return {
    lasting: !!db,
    async list() { const all = db ? await run('readonly', s => s.getAll()) : [...mem.values()]; return all.map(slim).sort((a, b) => a.made < b.made ? 1 : -1); },
    get: id => db ? run('readonly', s => s.get(id)) : Promise.resolve(mem.get(id)), put: t => db ? run('readwrite', s => s.put(t)) : Promise.resolve(mem.set(t.id, t)),
    async rename(id, title) { const t = await this.get(id); if (t) { t.title = String(title).slice(0, 80) || t.title; await this.put(t); } }, remove: id => db ? run('readwrite', s => s.delete(id)) : Promise.resolve(mem.delete(id)), close() { db?.close(); },
  };
}
