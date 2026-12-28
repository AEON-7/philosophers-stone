// ONE HALL'S GLASS: a list of panes becomes three meshes (glass, marks, letters) and stays alive while somebody is there.  Used by the Great Hall; the War Room
// will use the same.  The panes and where they hang come from the place (places/dojo/glass.js); what is written on them from the layouts; the readings from the feed.
import { THREE } from '../../core/engine.js';
import { createPen } from '../glass/pen.js';
import { createLetters, createInk } from '../glass/ink.js';
import { createMarks } from '../glass/marks.js';
import { createSheets, createFrames, KIND } from '../glass/sheet-glass.js';
import * as G from '../glass/layout.js';
import { board, cardAt, desk, lightAt, seats } from './layout.js';

/** Places of the public time-zone list, some two hundred of its towns, as [north, east, brightness]: small lights on the dark earth.  Written down to one degree. */
const TOWNS = '52,13 51,0 49,2 40,-4 39,-9 42,12 48,16 50,14 52,21 47,19 44,26 38,24 41,29 60,25 59,18 60,11 56,13 53,-6 47,9 51,4 52,5 50,30 54,28 56,24 57,24 59,25 56,38 53,50 57,61 55,73 55,83 56,93 52,104 62,130 52,113 43,132 60,151 53,159 65,177 45,34 42,23 43,18 46,14 42,45 40,50 40,44 33,44 36,51 25,55 25,47 24,54 21,40 32,35 33,36 34,36 35,33 30,31 33,13 37,10 37,3 34,-8 15,-17 6,3 5,0 4,-4 9,7 4,10 -4,15 -9,13 -26,28 -34,18 -1,37 -7,39 9,39 15,33 12,43 2,45 -16,28 -18,31 -19,48 -26,33 13,-2 13,-8 12,15 24,67 28,77 23,88 19,73 13,80 7,80 28,85 24,90 17,96 14,100 21,106 11,107 3,102 1,104 -6,107 15,121 25,122 22,114 31,121 40,116 44,87 38,127 37,127 36,140 35,136 43,141 48,107 43,77 41,69 38,58 39,68 34,69 -12,131 -32,116 -35,138 -27,153 -34,151 -38,145 -43,147 -37,175 -44,-176 -9,147 -18,178 41,-74 43,-79 45,-74 42,-88 45,-93 30,-90 33,-97 40,-105 33,-112 34,-118 38,-122 47,-122 49,-123 51,-114 50,-97 47,-53 44,-64 61,-150 65,-148 21,-158 26,-80 34,-84 39,-77 42,-71 42,-83 30,-95 19,-99 21,-103 26,-100 32,-115 23,-82 18,-77 18,-70 18,-66 15,-91 14,-87 12,-86 10,-84 9,-80 5,-74 10,-67 7,-58 6,-55 5,-52 0,-79 -12,-77 -16,-68 -25,-57 -33,-71 -35,-58 -35,-56 -24,-47 -23,-43 -16,-48 -13,-39 -8,-35 -4,-39 -1,-48 -3,-60 -10,-68 -31,-64 -51,-69 -55,-68 64,-22 64,-52 77,-69 70,-51 36,-6 28,-15 38,-26'.split(' ').map(s => s.split(',').map(Number));
const NEAR = 2.6;
/** From how far on a pane says less, and larger: metres from the plane of the pane, for a desk metres from the desk. */
const FAR = { watch: 4.0, strategy: 3.4, board: 4.2, desk: NEAR };
/** From here on the board shows no titles, only whose card it is. */
const ACROSS = 7.6;

/** panes: [{ id, area: 'watch' | 'strategy' | 'world' | 'board' | 'desk', at, right, up, w, h, kind, map?, letters, marks }] */
export async function createGlassHall(engine, feed, panes, { time, shot = false }) {
  const q = engine.tier.detail, low = q === 0, frames = createFrames(panes), letters = await createLetters(), maxInk = low ? 6000 : 9000, maxMarks = low ? 1700 : 2900, D = feed.D; D.low = low; D.plan = 0;
  const sheets = createSheets(frames, panes.map(p => ({ w: p.w, h: p.h, kind: KIND[p.kind || 'glass'], map: p.map })), { solid: low, towns: TOWNS, time }), marks = createMarks(frames, maxMarks), ink = createInk(letters, frames, maxInk);
  const group = new THREE.Group(); group.name = 'glass'; group.userData.soft = true; group.add(sheets.mesh, marks, ink); const px = () => { const rt = engine.renderer.getRenderTarget(); return (rt ? rt.height : engine.renderHeight) * 0.5; }; for (const m of [marks, ink]) m.onBeforeRender = () => { m.material.uniforms.uPx.value = px(); m.material.uniformsNeedUpdate = true; };
  const mids = panes.map(p => new THREE.Vector3(...p.at).addScaledVector(new THREE.Vector3(...p.right), p.w / 2).addScaledVector(new THREE.Vector3(...p.up), -p.h / 2)), pens = panes.map(() => null), want = new Float32Array(panes.length), dirty = new Set(panes.keys()), far = panes.map(p => p.area in FAR), desks = panes.map((p, i) => i).filter(i => panes[i].area === 'desk');
  const ats = panes.map(p => new THREE.Vector3(...p.at)), outs = panes.map(p => new THREE.Vector3(...p.right).cross(new THREE.Vector3(...p.up)));
  let who = Array(desks.length).fill(null), turned = {}, close = -1, stamp = 0, fresh = true, told = null; const letter = p => Math.round((p.letters || 420) * (low && p.area === 'board' ? 0.5 : 1));         // a word is never cut to save: low only writes less on a card
  const all = area => panes.forEach((p, i) => { if (!area || area.includes(p.area)) dirty.add(i); });
  const stop = feed.onChange(what => { if (what === 'live') all(['watch', 'world']); if (what === 'board') all(['board', 'strategy']); if (what === 'plans') all(['strategy']); if (what === 'desks') { who = seats(D.consoles?.agents || [], who.map(a => a && a.key), desks.length); all(['desk']); told?.(); } if (what === 'run' && close >= 0) dirty.add(desks[close]); });
  const runOf = a => (a?.runs?.length ? (turned[a.key] ?? 0) % a.runs.length : 0);
  function draw(i) {
    const p = panes[i], pen = createPen(letters, i, { w: p.w, h: p.h, letters: letter(p), marks: p.marks || 90 }); let on = 0; pen.far = far[i];
    if (feed.any) try {
      if (p.area === 'watch' && feed.on.watch) { ({ w1: G.gate, w2: G.road, w3: G.open, w4: G.needs })[p.id](pen, D); on = { w1: ['front.wall', 'temple.gate'], w2: ['front.traffic', 'temple.gate'], w3: ['watch.doors'], w4: ['watch.needs'] }[p.id].some(k => Object.keys(D.L[k]?.readings || {}).length) ? 1 : 0; }
      else if (p.area === 'strategy') on = G.plan(pen, D, p.id) ? 1 : 0;
      else if (p.area === 'world' && feed.on.watch) on = G.world(pen, D, p.map) ? 1 : 0.0;
      else if (p.area === 'board' && feed.on.warroom) { board(pen, D); on = 1; }
      else if (p.area === 'desk' && feed.on.warroom) { const k = desks.indexOf(i), a = who[k], r = a?.runs?.[runOf(a)]; const more = (D.consoles?.agents?.length || 0) - desks.length; if (a) on = desk(pen, k === desks.length - 1 && more > 0 ? { ...D, beyond: more } : D, a, { full: k === close && !far[i] ? 2 : 0, run: runOf(a), lines: D.run && r && D.run.id === r.id ? D.run.lines : null }) ? 1 : 0; else if (k === 0) on = quiet(pen) ? 1 : 0; }
      if (D.made_up && on) G.ribbon(pen, D.W, p.area === 'board' ? (far[i] > 1 ? 0.14 : 0.10) : p.area === 'desk' ? (far[i] ? 0.062 : 0.034) : 0.075);
    } catch (e) { console.warn('glass: ' + p.id + ' was not written', e); }
    pens[i] = pen; want[i] = p.area === 'board' ? 1 : on;
  }
  /** The first desk when nobody works: one quiet sentence, and when the last helper ended. */
  function quiet(pen) { const { W, now } = D, c = D.consoles, T = W.desks; if (!c || who.some(Boolean)) return false; if (c.state === 'failed') { pen.wrap(0.08, 0.30, T.failed, { size: 0.055, width: pen.w - 0.16, lines: 3, color: 'quiet' }); return true; } if (pen.far) { pen.text(pen.w / 2, 0.25, T.quiet, { size: 0.120, align: 'middle', max: pen.w - 0.1 }); pen.wrap(0.08, 0.40, T.none, { size: 0.074, width: pen.w - 0.16, lines: 2, color: 'quiet' }); return true; } pen.text(pen.w / 2, 0.27, T.quiet, { size: 0.070, align: 'middle' }); pen.text(pen.w / 2, 0.37, T.none, { size: 0.050, align: 'middle', color: 'quiet' }); if (c.ended) { const d = new Date(c.ended * 1000), t = new Date(now * 1000), days = Math.round((new Date(t).setHours(12, 0, 0, 0) - new Date(d).setHours(12, 0, 0, 0)) / 864e5); pen.text(pen.w / 2, 0.47, `${T.last} ${days === 1 ? W.time.yesterday + ' ' : days > 1 ? G.span(days * 86400, W.time) + ' ' + W.time.ago + ', ' : ''}${G.clock(c.ended)}`, { size: 0.040, align: 'middle', color: 'quiet' }); } return true; }
  const flush = () => { ink.write(pens.map(p => p?.ink || [])); marks.write(pens.map(p => p?.mark || [])); };
  const tmp = new THREE.Vector3(), ray = new THREE.Vector3();
  return {
    group, panes, letters, feed, pens, D, sheets,
    /** What one steps up to when a pane is pressed again: the readable sheet of the same thing. */
    subject(id) { const i = panes.findIndex(p => p.id === id); if (i < 0) return null; if (panes[i].area !== 'desk') return { area: panes[i].area, id }; const a = who[desks.indexOf(i)]; if (a?.card && (a.kind === 'swarm' || !a.runs?.length)) return { area: 'card', id: a.card }; return { area: 'desk', id, key: a?.key || null, run: a?.runs?.[runOf(a)]?.id || null }; },
    /** Who sits at the desks, called again whenever it changes. */
    onSeats(fn) { told = () => fn(who.map(a => (a ? { who: a.who, swarm: a.kind === 'swarm' } : null))); told(); },
    /** Where the pointer meets the pane itself, in metres from its upper left corner; `point`: where it met anything on the way. */
    onPane(id, point, camera) {
      const i = panes.findIndex(p => p.id === id), p = panes[i]; if (!p || !point) return null; ray.copy(point).sub(camera.position); const d = ray.dot(outs[i]); if (Math.abs(d) < 1e-6) return null;
      tmp.copy(ats[i]).sub(camera.position); const t = tmp.dot(outs[i]) / d; tmp.copy(camera.position).addScaledVector(ray, t).sub(ats[i]); return [tmp.dot(new THREE.Vector3(...p.right)), -tmp.dot(new THREE.Vector3(...p.up))];
    },
    /** The card under a point of the board. */
    card(id, at) { const p = panes.find(x => x.id === id); return p && at ? cardAt(D, p.w, p.h, ...at) : null; },
    /** Turn a desk to the helper whose light was pressed; false when there is none at that point. */
    light(id, at) { const k = desks.findIndex(i => panes[i].id === id), a = who[k]; if (!a || !at || far[desks[k]]) return false; const n = lightAt(panes[desks[k]].w, a, ...at); if (n < 0) return false; turned[a.key] = n; dirty.add(desks[k]); return true; },
    /** Has this desk helpers to turn to? */
    lights(id) { return (who[desks.findIndex(i => panes[i].id === id)]?.runs?.length || 0) > 1; },
    /** Turn the desk one stands at to the next of its helpers. */
    turn(d = 1) { const a = close >= 0 ? who[close] : null; if (!a?.runs?.length) return; turned[a.key] = (runOf(a) + d + a.runs.length) % a.runs.length; dirty.add(desks[close]); },
    update(t, dt, camera) {
      let best = -1, d0 = NEAR; desks.forEach((i, k) => { const d = tmp.copy(mids[i]).sub(camera.position).length(); if (d < d0) { d0 = d; best = k; } }); if (best !== close) { if (close >= 0) dirty.add(desks[close]); close = best; if (close >= 0) dirty.add(desks[close]); }
      for (let i = 0; i < panes.length; i++) { const l = FAR[panes[i].area]; if (!l) continue; const d = panes[i].area === 'desk' ? tmp.copy(mids[i]).sub(camera.position).length() : Math.abs(tmp.copy(camera.position).sub(ats[i]).dot(outs[i])); const is = +far[i], to = panes[i].area === 'board' && d > ACROSS + (is > 1 ? -0.12 : 0.12) ? 2 : +(d > l + (is ? -0.12 : 0.12)) * (low && panes[i].area === 'board' ? 2 : 1); if (to !== is) { far[i] = to; dirty.add(i); } }
      const a = close >= 0 ? who[close] : null; feed.tick({ near: desks.some(i => mids[i].distanceTo(camera.position) < 8), run: a?.runs?.[runOf(a)] || null });
      if (dirty.size) { let n = 0; for (const i of [...dirty]) { draw(i); dirty.delete(i); if (++n >= (fresh ? 99 : 3)) break; } if (!dirty.size) fresh = false; flush(); stamp++; }
      const st = sheets.state, k = shot ? 1 : Math.min(1, dt * 1.6); for (let i = 0; i < st.length; i++) st[i] += (want[i] - st[i]) * k;
    },
    get stamp() { return stamp; }, dispose() { stop(); letters.dispose(); },
  };
}
