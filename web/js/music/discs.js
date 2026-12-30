// WHAT HE KEPT: the golden discs, the albums, and which music he gave to which place (server/stage.py; docs/MUSIC-HALL.md).  One list for the card of a recording, the hall of fame and the music of the
// places.  Asked for only behind the switch `keys`.
//   const D = discsOf(ctx);   await D.load()   D.records  D.albums  D.themes   D.on(fn) -> off    await D.keep({ take, film, cover, who, look }, onPart) -> id    D.act({ do: … })    D.takeOf(id) -> the take, to be played or filmed again
const made = new WeakMap();
export function discsOf(ctx) {
  const root = ctx.hud || ctx; if (made.has(root)) return made.get(root); const api = ctx.api.x.stage, ears = new Set(); let now = { records: [], albums: [], themes: {}, room: null }, asked = null; const tell = () => { for (const f of [...ears]) try { f(D); } catch (e) { console.error('discs:', e); } };
  const D = {
    get records() { return now.records; }, get albums() { return now.albums; }, get themes() { return now.themes; }, get room() { return now.room; }, get known() { return !!now.room; },
    on(f) { ears.add(f); return () => ears.delete(f); }, record: id => now.records.find(r => r.id === id), album: id => now.albums.find(a => a.id === id), url: (id, track) => api.url(id, track),
    /** The songs of a disc or of an album, in their order. */
    songs(kind, id) { const l = kind === 'album' ? (D.album(id)?.songs || []) : [id]; return l.map(D.record).filter(Boolean); },
    load(fresh = false) { if (!asked || fresh) asked = api.all().then(a => { now = a; tell(); return D; }).catch(e => { asked = null; throw e; }); return asked; },
    async act(body) { const a = await api.act(body); await D.load(true); return a; },
    async keep({ take, film = null, cover, who = null, look = null }, onPart = () => {}) {
      const { wav, bytes, ...rest } = take, { id } = await api.act({ do: 'lay', title: take.title, seconds: take.seconds, bpm: take.bpm, key: take.key?.name || '', sounds: take.sounds, who, look });
      const parts = [['cover.jpg', cover], ['notes.json', new Blob([JSON.stringify(rest)])], ['sound.wav', wav], ...(film ? [['film.' + film.kind, film.blob]] : [])], all = parts.reduce((n, p) => n + p[1].size, 0); let done = 0;
      try { for (const [track, blob] of parts) { await api.put(id, track, blob, s => onPart((done + s * blob.size) / all)); done += blob.size; } await api.act({ do: 'done', id }); } catch (e) { api.act({ do: 'drop', id }).catch(() => {}); throw e; }
      await D.load(true); return id;
    },
    async takeOf(id) { const get = async t => { const r = await fetch(api.url(id, t), { credentials: 'same-origin' }); if (!r.ok) throw new Error('it could not be fetched'); return r; }, [n, w] = await Promise.all([get('notes.json').then(r => r.json()), get('sound.wav').then(r => r.blob())]), r = D.record(id); return { ...n, title: r?.title || n.title, wav: w, kept: id }; },
    /** Another film for a disc that hangs already. */
    async film(id, film, onPart) { await api.put(id, 'film.' + film.kind, film.blob, onPart); await D.load(true); },
  };
  made.set(root, D); return D;
}
