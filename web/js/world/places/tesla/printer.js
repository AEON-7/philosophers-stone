// THE PRINTER as the page knows it (docs/PRINTING.md): what the Temple says of it, asked again and again while one stands in the Workshop, and the
// print bench following the real percentage.  The ticket of the last look is held here, in the page's memory and nowhere else: a page that is loaded
// anew has none, and only a tap of a person (printer-panel.js) spends it.
const WORDS = { idle: 'ready, nothing on it', printing: 'printing', paused: 'paused', finished: 'finished; the piece lies on its plate', busy: 'busy', error: 'it reports an error', offline: 'offline' };
export const stateWords = s => WORDS[s] || 'unknown';
export const clock = ts => new Date(ts * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const span = secs => secs < 90 ? 'about a minute' : secs < 5400 ? `about ${Math.round(secs / 60)} minutes` : `about ${(secs / 3600).toFixed(1)} hours`;

export function createPrinter({ things, shelves }) {
  let data = null, away = false, wait = 1.5, asking = null, look = null, shown = '', gone = false, brought = '', picked = null; const hear = new Set(), tell = () => { for (const f of hear) f(); };
  const call = async (url, body) => {
    const r = await fetch(url, body === undefined ? { credentials: 'same-origin', signal: AbortSignal.timeout(8000) } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const doc = await r.json().catch(() => null); if (!r.ok || !doc) throw new Error(doc?.error || 'the Temple did not answer'); return doc;
  };
  /** The job that the printer is busy with, or has just ended. */
  const running = () => ['started', 'printing', 'paused'].includes(data?.job?.state);
  const isThis = j => !!j && things.piece?.source === 'shelf' && things.piece.id === j.thing && things.piece.version === j.version;
  /** The layer the bench should show because of the print, or 0 when what lies there is not being printed. */
  const layer = () => { const j = data?.job; if (!isThis(j) || !(running() || j.state === 'done') || !things.count || things.plate !== j.plate) return 0; const p = j.state === 'done' ? 100 : j.percent; return p === undefined ? 0 : Math.max(1, Math.round(p / 100 * things.count)); };
  // looked at every frame: the layers arrive after the piece, and the piece may be taken to the bench again
  const lay = () => { const k = layer(); if (k && things.layer !== k) { things.layerTo(k); tell(); } };
  /** The layers of the piece on the bench, and the slate by the printer, after what the printer says. */
  async function follow() {
    const j = data?.job, live = running() || j?.state === 'sending';
    // somebody who comes in while a print runs finds that piece on the bench, not the house's pattern
    if (live && j.id !== brought && things.piece?.source === 'pattern') { const d = shelves.list.find(x => x.id === j.thing); if (d && 'hand' in d) { brought = j.id; await things.take({ title: d.title, base: `/x/workshop/${j.thing}/v${j.version}/`, source: 'shelf', id: j.thing, version: j.version, hand: d.hand, says: d.says }).catch(() => {}); } }
    if (isThis(j) && (running() || j.state === 'done') && things.plate !== j.plate && things.plates >= j.plate) await things.plateTo(j.plate);
    lay();
    const p = data?.printer, st = data?.state;
    things.progress(!p || !j || !(live || j.state === 'done' || j.state === 'stored') ? null : { name: p.name + (p.stand_in ? ' (a stand-in)' : ''), title: j.title, percent: j.state === 'done' ? 100 : j.percent, left: st?.left_s,
      state: j.state === 'stored' ? 'On the card: start it at the printer' : !data.answering ? `No answer since ${data.heard ? clock(data.heard) : 'it was added'}` : j.state === 'sending' ? 'The file is on its way' : j.state === 'done' ? 'Finished' : stateWords(j.state === 'started' ? st?.state : j.state) });
  }
  async function ask() {
    if (asking) return asking;
    return (asking = (async () => {
      try { const d = await call('/x/print'); if (gone) return; data = d; away = false; } catch (e) { away = true; }
      // a last look that was read for another way of the printer is no look any more
      if (look?.seen && data?.way && data.way.can !== look.seen.way) { look = null; shown = ''; }
      if (gone) return; await follow(); const now = JSON.stringify([away, data && { ...data, now: 0 }]); if (now !== shown) { shown = now; tell(); }
    })().finally(() => { asking = null; }));
  }
  const piece = () => { const p = things.piece; return p?.source === 'shelf' ? `${p.id}/${p.version}/${things.plate}` : ''; };
  return {
    ask, piece, running, isThis, following: () => !!layer(),
    get data() { return data; }, get away() { return away; },
    /** The last look as it stands, or null: { piece, id, seen?, error? }.  Gone when another piece or plate lies there. */
    get look() { if (look && look.piece !== piece()) look = null; return look; },
    forget() { if (look) { look = null; tell(); } },
    on(f) { hear.add(f); return () => hear.delete(f); },
    /** The first tap: slice, and show everything before anything goes to the machine. */
    async lookAt(bed) {
      if (data?.way?.can === 'watch') return;           // prints are started at the printer: the panel says so
      picked = null; const p = things.piece, mine = look = { piece: piece(), bed: bed && bed !== 'Textured PEI Plate' }; tell();
      try {
        const got = await call('/x/print/look', { thing: p.id, version: p.version, plate: things.plate, ...(bed ? { bed } : {}) }); mine.id = got.look; mine.ticket = got.ticket;
        for (let i = 0; i < 1500 && look === mine; i++) { const seen = await call('/x/print/look/' + got.look); if (seen.state !== 'slicing') { if (seen.state !== 'ready') throw new Error(seen.says || 'it could not be sliced'); mine.seen = seen; mine.at = performance.now(); break; } await new Promise(r => setTimeout(r, i < 20 ? 250 : 1000)); }
      } catch (e) { mine.error = e.message; }
      if (look === mine) tell();
    },
    /** The second tap.  The ticket is spent here, once. */
    async start(only = false) {
      const mine = look; if (!mine?.seen || !mine.ticket) return; const ticket = mine.ticket; mine.ticket = null; mine.going = true; tell();
      const tray = picked ?? mine.seen.tray;
      try { await call('/x/print/start', { ticket, ...(only ? { only: true } : tray === undefined ? {} : { tray }) }); look = null; } catch (e) { mine.error = e.message; mine.going = false; delete mine.seen; }
      await asking; await ask(); tell();
    },
    /** The tray of the AMS he chose in the last look (null: the first that fits). */
    get tray() { return picked ?? look?.seen?.tray; }, choose(n) { picked = n; tell(); },
    async act(what, body = {}) { let why = ''; try { await call('/x/print/' + what, body); } catch (e) { why = e.message; } await asking; await ask(); return why; },
    /** From the place's own clock: often while something runs, seldom otherwise. */
    update(dt, watched) { lay(); wait -= dt; if (wait > 0) return; wait = running() || data?.job?.state === 'sending' || watched ? 2.5 : 15; if (typeof document === 'undefined' || !document.hidden) ask().catch(() => {}); },
    dispose() { gone = true; look = null; hear.clear(); },
  };
}
