// THE DIRECTOR: from the notes, a look and a seed to the cut.  Pure: the same three give the same film.  It cuts on a bar line where the time is known (drums or the click ran), else on the strongest note
// near the moment, 40 ms before it; never the same camera twice running, never two that look nearly the same way; the hands (or the keys that move by themselves) only while there is something to see, but once in every film, the crane for the loudest part.
//   direct({ notes, seconds, bars }, { look, seed, person }) -> [{ cam, at, len, share }]     times are those of the film: LEAD s before the first beat, FADE s after the last sound, and it grows dark over its last DARK s
import { CAMERAS, place, share } from './cameras.js';
import { rng } from '../music/tables.js';
export const LEAD = 0.8, FADE = 0.6, DARK = 1.7, EARLY = 0.04, SHORTEST = 2.2;
export const LOOKS = {
  calm: { name: 'Calm', about: 'long, slow pictures', len: [7, 10], love: { 'shoulder': 2, 'orbit-back': 2, 'orbit-front': 2, 'listeners': 1.5, 'window': 1.5, 'up': 1.2, 'face': 1.6, 'hands-r': 0.8, 'hands-l': 0.8, 'desk': 1, 'low': 1, 'ring': 0.7 } },
  festive: { name: 'Festive', about: 'quick cuts on the beat', len: [3, 5], love: { 'ring': 2, 'low': 2, 'orbit-front': 1.6, 'orbit-back': 1.4, 'desk': 1.6, 'hands-r': 1.6, 'hands-l': 1.3, 'up': 1.5, 'crane': 1, 'listeners': 0.8, 'shoulder': 1, 'face': 1 } },
  close: { name: 'Close', about: 'near the keys and the hands', len: [5, 8], love: { 'desk': 2.4, 'hands-r': 2.4, 'hands-l': 2.2, 'shoulder': 2, 'face': 2.4, 'ring': 1.4, 'low': 1, 'orbit-back': 0.5, 'orbit-front': 0.5 } },
};
const dir = n => { const p = place(n, 0.5), d = p.look.map((v, i) => v - p.pos[i]), l = Math.hypot(...d); return d.map(v => v / l); };
export function apart(a, b) { if (CAMERAS[a].ring || CAMERAS[b].ring) return 90; const p = dir(a), q = dir(b); return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180 / Math.PI; }

export function direct({ notes = [], seconds = 10, bars = null }, { look = 'calm', seed = 1, person = false } = {}) {
  const L = LOOKS[look] || LOOKS.calm, r = rng(seed), ns = notes.filter(n => n.part !== 'drums'), end = LEAD + seconds + FADE, bar = bars?.sure && bars.bpm > 0 ? 60 / bars.bpm * (bars.beats || 4) : 0;
  const within = (a, b) => ns.filter(n => n.at + LEAD >= a && n.at + LEAD < b), force = (a, b) => within(a, b).reduce((s, n) => s + n.vel, 0);
  let peak = 0, peakAt = -1; for (let t = LEAD; t < LEAD + seconds - 4; t += 0.5) { const f = force(t, t + 4); if (f > peak) { peak = f; peakAt = t; } }
  /** The moment to cut near t, between lo and hi. */
  const moment = (t, lo, hi) => { if (bar) { const k = Math.round((t - LEAD - (bars.first || 0)) / bar), at = [k, k - 1, k + 1].map(k => LEAD + (bars.first || 0) + k * bar - EARLY).find(x => x >= lo && x <= hi); if (at !== undefined) return at; } const c = within(Math.max(lo, t - 1.2) + EARLY, Math.min(hi, t + 1.2) + EARLY).sort((a, b) => b.vel - a.vel || Math.abs(a.at + LEAD - t) - Math.abs(b.at + LEAD - t))[0]; return c ? c.at + LEAD - EARLY : Math.min(hi, Math.max(lo, t)); };
  const shots = [], used = new Map(); let at = 0, sinceHands = 9, sinceWide = 0, loudDone = false;
  const put = (cam, len) => { shots.push({ cam, at: Math.round(at * 1000) / 1000, len: Math.round(len * 1000) / 1000, share: Math.round(share(cam, len) * 1000) / 1000 }); used.set(cam, (used.get(cam) || 0) + 1); sinceHands = CAMERAS[cam].kind === 'hands' ? 0 : sinceHands + 1; sinceWide = cam === 'wide' ? 0 : sinceWide + 1; at += len; };
  const last = Math.min(8, Math.max(4.5, L.len[1] * 0.9)); if (end - last < 2 * SHORTEST) { put('wide', end); return shots; }
  { const t = L.len[0] + r() * 1.5, m = moment(Math.min(t, end - last - SHORTEST), SHORTEST, end - last - SHORTEST); put('wide', m); }
  while (at < end - last - 0.01) {
    const left = end - last - at, busy = force(at, at + L.len[0]) / L.len[0], want = Math.max(SHORTEST, L.len[0] + r() * (L.len[1] - L.len[0]) - Math.min(1.2, busy * 0.12)); let len = left < want + SHORTEST ? left : moment(at + want, at + SHORTEST, at + left - SHORTEST) - at; if (left < want * 1.35) len = left;
    const now = within(at, at + len), many = now.length / len, high = now.length ? now.reduce((s, n) => s + n.note, 0) / now.length : 60, before = shots[shots.length - 1].cam, isPeak = !loudDone && peakAt >= 0 && at + len > peakAt && at < peakAt + 4 && shots.length > 1;
    const pool = Object.entries(L.love).concat([['crane', L.love.crane || 0.4]]).filter(([n], i, a) => a.findIndex(x => x[0] === n) === i).filter(([n]) => n !== before && apart(n, before) >= 30 && (!CAMERAS[n].person || person) && !(CAMERAS[n].kind === 'hands' && (sinceHands < 2 || many < (look === 'festive' ? 2 : 1))) && !(CAMERAS[n].loud && !isPeak) && !(CAMERAS[n].ring && many < 0.8));
    let best = null; for (const [n, love] of pool) { let s = love * (0.7 + 0.6 * r()) / (1 + 1.3 * (used.get(n) || 0)); if (CAMERAS[n].loud) s += 6; else if (CAMERAS[n].kind === 'hands' && !shots.some(x => CAMERAS[x.cam].kind === 'hands')) s += shots.length > 1 ? 4 : 1; if (n === 'up' && high > 72) s *= 1.6; if (n === 'hands-l' && high > 60 || n === 'hands-r' && high < 58) s *= 0.5; if (!best || s > best[1]) best = [n, s]; }
    const cam = best ? best[0] : before === 'orbit-back' ? 'shoulder' : 'orbit-back'; if (CAMERAS[cam].loud) loudDone = true; put(cam, len);
  }
  put('wide', end - at); return shots;
}
