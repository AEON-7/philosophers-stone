// The voice stack's HTTP glue: the chat-gate headers, the stable per-tab view id, and a fetch that the copied
// old-client modules (lib/voiceplayer.js, lib/listen.js, lib/live.js) can call as a plain function.
// Tokens come from ctx.api.tokens (sessionStorage); they are only ever headers, never part of a URL.
import { cleanView, newViewId } from './modes.js';
import { toWav } from '../../stone/wav.js';
import * as local from '../../core/local.js';

const road = local.road || (url => url);      // (a page that was opened just as a release came may have local.js in its old form: then every address stays as it is)

const VIEW_KEY = 'temple-live-view';
let memView = '';

/** This tab's live view id: kept in sessionStorage, so a reload keeps it and another tab gets its own. The temple uses
 *  it to keep a reply's sentences in one live chain and to tell "a newer view took the face" from "the stream broke". */
export function viewId() {
  if (memView) return memView;
  let v = '';
  try { v = cleanView(sessionStorage.getItem(VIEW_KEY)); } catch (e) { /* storage blocked */ }
  if (v.length < 6) { v = newViewId(); try { sessionStorage.setItem(VIEW_KEY, v); } catch (e) { /* storage blocked */ } }
  memView = v;
  return v;
}

/** Headers for /api/voice/* and /api/avatar/* (the temple's chat gate), without Content-Type. */
export function voiceHeaders(api) {
  const h = { 'X-Requested-With': 'empyrean', 'X-Temple-View': viewId() };
  const t = api && api.tokens;
  const c = t ? t.get('chat') : '', w = t ? t.get('write') : '';
  if (c) h['X-Temple-Chat-Token'] = c; else if (w) h['X-Temple-Token'] = w;
  return h;
}

/** fetch bound to this window with same-origin credentials (the old modules call `this.fetch(url, opts)`). */
export async function voiceFetch(url, opts = {}) {
  if (/\/listen$/.test(url) && opts.body instanceof Blob)                       // a recording leaves the browser as a plain WAV, whatever it was made in
    opts = { ...opts, body: await toWav(opts.body).catch(() => { throw Object.assign(new Error('this recording could not be read'), { soft: true }); }), headers: { ...opts.headers, 'Content-Type': 'audio/wav' } };
  return fetch(road(url), { credentials: 'same-origin', ...opts });
}
