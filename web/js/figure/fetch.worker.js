// Her files are read here, off the page's thread (fetch.js says why).
// in:  { id, url, max } | { id, opened: true } | { id, abort: true }
// out: { id, buf, at (when the last byte came, ms since 1970) } | { id, error, lasting, name } | { id, say: { url, got, size, again, why } }
import { pull } from './fetch.js';
const jobs = new Map();
self.onmessage = ({ data: d }) => {
  const had = jobs.get(d.id);
  if (d.abort) { if (had) had.stop.abort(); return; }
  if (d.opened) { if (had) had.open(); return; }
  const j = { stop: new AbortController() }; jobs.set(d.id, j);
  const opened = new Promise(r => { j.open = r; });
  pull(d.url, { max: d.max, signal: j.stop.signal, opened, say: (say) => self.postMessage({ id: d.id, say }) })
    .then(buf => self.postMessage({ id: d.id, buf, at: performance.timeOrigin + performance.now() }, [buf]),
      e => self.postMessage({ id: d.id, error: String(e && e.message || e), lasting: !!(e && e.lasting), name: e && e.name }))
    .then(() => jobs.delete(d.id));
};
