// A figure's files, brought here whatever the page and the line do.  Her files are some 15 to 25 MB each and are asked for while the
// temple is built, when the page's thread may be busy for half a minute: a download read on that thread stands still meanwhile, the
// server gives a reader that takes nothing up, and she was not seen for the whole visit.  So
//   - the bytes are read in a worker (fetch.worker.js), which goes on while the page is busy;
//   - a download that is cut off goes on where it stopped (the server's ETag says that it is still the same file), or begins again;
//   - a try that fails is followed by others, with longer and longer pauses, and by a fresh round of them once the realm is open.
// What cannot get better by trying again (no such file, not allowed, too large) fails at once.
//
//   const buf = await getBytes(url, { max, signal, opened })      opened: a promise, kept when the realm has opened (or none)
//   const j   = await getJson(url, { signal, opened })
//   pull(url, { max, signal, opened, fetchFn, wait, say })         the same on whatever thread it is called (the worker, a test)
export const PAUSES = [0.5, 1.5, 4, 10, 20, 30, 30];              // s before each further try; anything that arrived starts them anew
const STALL_S = 60;                                               // s without a byte: that try is given up
const lasting = (m) => Object.assign(new Error(m), { lasting: true });
const left = () => Object.assign(new Error('left'), { name: 'AbortError' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function pull(url, { max = Infinity, signal = null, opened = null, fetchFn = fetch, wait = sleep, stall = STALL_S * 1000, say = () => {} } = {}) {
  let got = 0, parts = [], whole = null, size = null, tag = null, fails = 0, fresh = false, open = !opened;
  if (opened) opened.then(() => { open = fresh = true; });
  let gone = null; const leaving = new Promise((_, no) => { gone = () => no(left()); });
  leaving.catch(() => {});
  if (signal) { if (signal.aborted) throw left(); signal.addEventListener('abort', gone, { once: true }); }
  const keep = (b) => { if (whole) whole.set(b, got); else parts.push(b); got += b.byteLength; };
  try {
    for (;;) {
      const before = got, one = new AbortController(), off = () => one.abort();
      if (signal) signal.addEventListener('abort', off, { once: true });
      let timer = null; const alive = () => { clearTimeout(timer); timer = setTimeout(off, stall); };
      try {
        alive();
        const on = got > 0 && tag, r = await fetchFn(url, { cache: on ? 'no-store' : 'no-cache', credentials: 'same-origin', signal: one.signal, ...(on ? { headers: { Range: `bytes=${got}-`, 'If-Range': tag } } : {}) });
        const range = r.status === 206 ? /^bytes (\d+)-\d+\/(\d+)$/.exec(r.headers.get('Content-Range') || '') : null;
        if (r.status === 206 && !(range && +range[1] === got)) { got = 0; parts = []; whole = null; tag = null; throw new Error('the wrong piece'); }
        if (r.status === 416) { got = 0; parts = []; whole = null; tag = null; throw new Error('past the end'); }
        if (!r.ok) { const m = r.status === 404 ? 'no such file' : 'the server answered ' + r.status; throw r.status >= 500 || r.status === 408 || r.status === 429 ? new Error(m) : lasting(m); }
        if (r.status !== 206) {
          got = 0; parts = []; whole = null; tag = r.headers.get('ETag');
          const len = Number(r.headers.get('Content-Length')); size = len > 0 && !r.headers.get('Content-Encoding') ? len : null;
          if (size > max) throw lasting('file too large');
          if (size) whole = new Uint8Array(size);
        }
        const rd = r.body.getReader();
        for (;;) {
          alive();
          const { done, value } = await rd.read();
          if (done) break;
          if (got + value.byteLength > (size ?? max)) { one.abort(); throw lasting('file too large'); }
          keep(value);
        }
        if (size !== null && got < size) throw new Error('cut off');
        if (whole) return whole.buffer;
        const all = new Uint8Array(got); let at = 0; for (const p of parts) { all.set(p, at); at += p.byteLength; }
        return all.buffer;
      } catch (e) {
        if (signal && signal.aborted) throw left();
        if (e && e.lasting) throw e;
        if (fresh || got > before) { fails = 0; fresh = false; }          // the realm is open now, or the line does carry: patience begins anew
        if (fails >= PAUSES.length) throw e;
        const s = PAUSES[fails++]; say({ url, got, size, again: s, why: String(e && e.message || e) });
        // (a pause ends at once when the realm opens)
        await Promise.race([wait(s * 1000), leaving, ...(open ? [] : [opened])]);
      } finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', off); }
    }
  } finally { if (signal) signal.removeEventListener('abort', gone); }
}

// ---- in a worker: one for all of her files, ended when nothing is asked of it for a while
let worker = null, jobs = new Map(), last = 0, idle = null;
const done = () => { clearTimeout(idle); idle = setTimeout(() => { if (worker && !jobs.size) { worker.terminate(); worker = null; } }, 5000); };
function theWorker() {
  if (worker || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('./fetch.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: d }) => { const j = jobs.get(d.id); if (!j) return; if (d.say) { console.info(`figure: ${d.say.url.replace(/.*\//, '')} was cut off at ${(d.say.got / 1e6).toFixed(1)} MB (${d.say.why}); again in ${d.say.again} s`); return; } jobs.delete(d.id); done();
      if (d.error) j.no(Object.assign(new Error(d.error), { lasting: !!d.lasting, name: d.name || 'Error' })); else { j.took(d.at); j.yes(d.buf); } };
    // (a worker that cannot run: its jobs are done here after all)
    worker.onerror = () => { const all = [...jobs.values()]; jobs = new Map(); worker = null; broken = true; for (const j of all) j.here(); };
  } catch (e) { worker = null; broken = true; }
  return worker;
}
let broken = false;

/** The bytes of a file of hers.  `took(ms)` hears when the last byte was here (the page's own clock), however long the page was busy. */
export function getBytes(url, { max = Infinity, signal = null, opened = null, took = () => {} } = {}) {
  if (signal && signal.aborted) return Promise.reject(left());
  const here = () => pull(url, { max, signal, opened, say: (s) => console.info('figure: ' + url.replace(/.*\//, '') + ' was cut off (' + s.why + '); again in ' + s.again + ' s') }).then(b => { took(performance.now()); return b; });
  const w = broken ? null : theWorker();
  if (!w) return here();
  clearTimeout(idle);
  return new Promise((yes, no) => {
    const id = ++last, full = new URL(url, globalThis.location ? globalThis.location.href : undefined).href;
    jobs.set(id, { yes, no, took: (at) => took(at - performance.timeOrigin), here: () => here().then(yes, no) });
    w.postMessage({ id, url: full, max });
    if (opened) opened.then(() => { if (jobs.has(id)) w.postMessage({ id, opened: true }); }, () => {});
    if (signal) signal.addEventListener('abort', () => { if (!jobs.has(id)) return; jobs.delete(id); w.postMessage({ id, abort: true }); done(); no(left()); }, { once: true });
  });
}
/** A small file of hers that is JSON. */
export const getJson = async (url, o = {}) => JSON.parse(new TextDecoder().decode(await getBytes(url, { max: 4 << 20, ...o })));
