// The world's own recordings, loaded by stone/start.js when the Music Hall is enabled. While a piece sounds, the place's own bed of sound is
// silent (audio.floor, rank 5: steps and voices stay); while somebody plays the console, the piece waits.  A talk makes it softer, as it does the bed.
//   const S = createSongs(ctx);   S.play({ kind: 'song' | 'album', id, loop })   S.stop()   S.now -> { kind, id, loop, record, by } | null   S.on(fn) -> off   S.place, S.placeName: where one is
//   S.set(place, { kind, id, loop } | null)      gives a place its music, or as it was          S.open(view)   the panel (golden.js)
import { discsOf } from './discs.js';
import { parseRoute } from '../world/realms.js';
export const placeOf = hash => parseRoute(hash).key.replace(/^place:/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
const LEVEL = 0.95;

export function createSongs(ctx) {
  const D = discsOf(ctx), { audio } = ctx, ears = new Set(); let now = null, panel = null, place = placeOf(location.hash), here = false; const tell = () => { for (const f of [...ears]) try { f(S); } catch (e) { console.error('songs:', e); } };
  function end(x) { if (!x || x.over) return; x.over = true; const g = x.g; try { const t = audio.context.currentTime; g?.gain.cancelScheduledValues(t); g?.gain.setTargetAtTime(0, t, 0.25); } catch (e) { /* no sound yet */ } setTimeout(() => { x.el.pause(); x.el.removeAttribute('src'); x.el.load(); try { x.src?.disconnect(); g?.disconnect(); } catch (e) { /* gone */ } }, 1100); x.floor?.free({ over: 3 }); }
  function start(x) {                                       // the next piece of what plays
    const songs = D.songs(x.kind, x.id); if (!songs.length) { S.stop(); return; } if (x.i >= songs.length) { if (!x.loop) { S.stop(); return; } x.i = 0; } x.record = songs[x.i]; x.el.loop = x.loop && songs.length === 1; x.el.src = D.url(x.record.id, 'sound.wav'); sound(x); tell();
  }
  function sound(x) {
    if (x.over || !audio.context || !audio.unlocked) return; if (!x.src) { x.src = audio.context.createMediaElementSource(x.el); x.g = audio.context.createGain(); x.g.gain.value = LEVEL; x.src.connect(x.g); audio.through(x.g); }
    if (audio.enabled && !audio.floor.silent) x.el.play().catch(() => {}); else x.el.pause();
  }
  const S = {
    discs: D, get now() { return now; }, get place() { return place; }, get level() { return now?.el && !now.el.paused ? LEVEL : 0; }, on(f) { ears.add(f); return () => ears.delete(f); },
    placeName(p = place) { return S.places().find(x => x.id === p)?.name || p.replace(/-/g, ' '); },
    /** Every place he can give a piece to, by the names the lists of the page have. */
    places() { const ui = ctx.hud.ui, l = [...ui.REALMS.filter(r => !r.owner || ui.forgeOpen), ...ui.places()].map(r => ({ id: placeOf(r.route), name: r.title })), t = ui.personas.map(p => ({ id: placeOf('#/temple/' + p.persona), name: 'Temple of ' + (p.display_name || p.persona) })); return [...l, ...t].filter((x, i, a) => a.findIndex(y => y.id === x.id) === i); },
    play({ kind = 'song', id, loop = false, by = 'hand', at = 0 }) {
      const old = now; const el = new Audio(); el.preload = 'auto'; now = { kind, id, loop, by, i: at, el, record: null, floor: audio.floor.take('song', 5) }; const x = now; if (old) end(old); el.addEventListener('ended', () => { if (x === now && !el.loop) { x.i++; start(x); } }); el.addEventListener('error', () => { if (x === now && el.getAttribute('src')) { console.warn('songs: a piece could not be played'); S.stop(); } }); start(x);
    },
    stop() { const x = now; if (!x) return; now = null; end(x); tell(); },
    async set(p, what) { await D.act({ do: 'theme', place: p, ...(what || { kind: null }) }); if (p === place) { if (what) S.play({ ...what, by: 'place' }); else if (now?.by === 'place') S.stop(); } tell(); },
    async open(view = {}) { panel ||= (await import('./golden.js')).createGolden(ctx, S); panel.show(view); }, get panel() { return panel; }, console: null,
    /** What the palette offers (ui/palette.js). */
    entry: () => ({ name: 'The music of this place', sub: D.themes[place] ? 'your own piece, or as it was' : 'one of your golden discs', keys: ['music of this place', 'golden discs', 'song', 'album'], run: () => S.open({ place: true }) }),
  };
  /** One came into a place: does it have a piece of his?  Going on within the same place (another room, another stop) changes nothing. */
  function enter() { const p = placeOf(location.hash); if (p === place && here) return; place = p; here = true; const t = D.themes[p]; if (t && D.songs(t.kind, t.id).length) S.play({ ...t, by: 'place' }); else if (now) S.stop(); }
  audio.onEnter = enter; D.load().then(() => { if (here || audio.realm) { here = false; enter(); } }).catch(e => console.warn('no golden discs:', e && e.message));
  // the console silences the world; a sound switched off is off; a browser that waits for a first touch waits: looked at twice a second, only while something plays
  setInterval(() => { const x = now; if (!x) return; const may = audio.unlocked && audio.enabled && !audio.floor.silent; if (may && !x.src) sound(x); else if (x.src && may === x.el.paused && !x.el.ended) sound(x); }, 500);
  D.on(() => { const x = now; if (x && !D.songs(x.kind, x.id).length) S.stop(); });
  return S;
}
