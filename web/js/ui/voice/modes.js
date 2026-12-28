// The pure rules of a spoken conversation (no DOM, no network, no audio): which face to show, how the live feed is
// retried, what the microphone is doing and how each failure is worded. Exercised by tests/js/voice.test.mjs.
//
//   resolveFaceMode({ info, video, live, kit })      'live' | 'kit' | 'still'   (best available first, as the old client)
//   wantLive(info, video)                             should the live feed be tried at all
//   liveRetryDelay(n)                                 2, 4, 8, 16, 30, 30 … s after the n-th loss
//   liveUrl(stream, 'view' | 'check', id)             the live stream / its "who is watching" check for this tab
//   cleanView(id) / newViewId(rand)                   the stable per-tab view id sent as X-Temple-View
//   micPhase(st) / micText(phase, o)                  the microphone state machine as the visitor sees it
//   micErrorInfo(err, who) / voiceErrorInfo(ev, who)  kind words for every failure
//   modeLabel(mode, o)                                the small caption under the face

/* ------------------------------------------------------------------ the face */
/** Should the live talking-head feed be tried? Only when the temple says this persona has one now (the server only
 *  answers `live` when its live server is healthy) and the visitor has not switched video off. */
export function wantLive(info, video = true) {
  return !!(video && info && info.live && typeof info.live.stream === 'string' && /^\/api\/avatar\/[a-z0-9_-]{1,40}\/live$/.test(info.live.stream));
}

/** The face to show now, best available first: the live feed once it has really drawn a frame, then the viseme face
 *  kit once it has loaded, then a still (portrait art or the persona's sigil with a voice-level glow).
 *  live: 'none' | 'connecting' | 'drawing' | 'lost' | 'taken'      kit: 'none' | 'loading' | 'ready' | 'failed' */
export function resolveFaceMode({ info = null, video = true, live = 'none', kit = 'none' } = {}) {
  if (wantLive(info, video) && live === 'drawing') return 'live';
  if (kit === 'ready') return 'kit';
  return 'still';
}

/** Back-off after the n-th time the live feed was lost (n = 0 for the first): 2, 4, 8, 16, then every 30 s. */
export function liveRetryDelay(n) { return Math.min(30000, 2000 * 2 ** Math.min(Math.max(0, n | 0), 4)); }

export function cleanView(v) { return String(v || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); }
export function newViewId(rand = Math.random) {
  const A = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = 'v'; for (let i = 0; i < 11; i++) s += A[Math.floor(rand() * A.length) % A.length];
  return s;
}
/** `/api/avatar/<p>/live?view=<id>` (the stream) or `?check=<id>` (JSON {mine, watched}). */
export function liveUrl(stream, q, view) {
  return `${stream}${String(stream).includes('?') ? '&' : '?'}${q === 'check' ? 'check' : 'view'}=${encodeURIComponent(cleanView(view))}`;
}

export function modeLabel(mode, { portrait = false, retrying = false, taken = false } = {}) {
  if (mode === 'live') return 'live video';
  const why = taken ? ' · live is open elsewhere' : retrying ? ' · live returns soon' : '';
  if (mode === 'kit') return 'talking face' + why;
  return (portrait ? 'portrait' : 'sigil') + why;
}

/* ------------------------------------------------------------------ the microphone */
/** One phase for the button, the bar and the caption.
 *  st: { listen (the persona's listen info), supported, secure, asking, state (Listener state), cooldown (s left) } */
export function micPhase({ listen = null, supported = true, secure = true, asking = false, state = 'idle', cooldown = 0 } = {}) {
  if (!listen || listen.enabled === false) return 'off';
  if (!secure) return 'insecure';
  if (!supported) return 'unsupported';
  if (asking) return 'asking';
  if (state === 'recording') return 'recording';
  if (state === 'stopping' || state === 'transcribing') return 'transcribing';
  if (cooldown > 0) return 'cooldown';
  if (state === 'armed') return 'armed';
  return 'idle';
}

/** The words for a phase. o: { hold (push-to-talk held down), speaking (the persona is speaking), who, left (s) } */
export function micText(phase, { hold = false, speaking = false, who = 'The persona', left = 0 } = {}) {
  switch (phase) {
    case 'asking': return 'Asking for the microphone… choose Allow.';
    case 'recording': return hold ? 'Listening… release to send' : 'Listening… pause or tap the mic when done';
    case 'transcribing': return 'Hearing your words…';
    case 'armed': return speaking ? `Hands-free · ${who} is speaking; talk over to interrupt` : 'Hands-free · speak whenever you like';
    case 'cooldown': return `The listener is busy · try again in ${Math.max(1, Math.ceil(left))} s`;
    case 'insecure': return 'The microphone needs a secure (https) page. You can type instead.';
    case 'unsupported': return 'This browser cannot record here. You can type instead.';
    default: return '';
  }
}
/** Title / aria-label of the microphone button in a phase. */
export function micButtonLabel(phase, hold = false) {
  switch (phase) {
    case 'recording': return hold ? 'Listening, release to send' : 'Listening, tap to send';
    case 'transcribing': return 'Hearing your words';
    case 'asking': return 'Asking for the microphone';
    case 'armed': return 'Hands-free is listening; tap to speak now';
    case 'cooldown': return 'The listener is busy';
    case 'insecure': case 'unsupported': return 'The microphone is not available here';
    case 'off': return 'Listening is off for this persona';
    default: return 'Hold to talk, or tap and speak';
  }
}

/** A microphone or transcription failure -> { kind, text, shut (close the mic), retryAfter, needToken } */
export function micErrorInfo(e, who = 'The persona') {
  const n = (e && e.name) || '', status = e && e.status;
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError')
    return { kind: 'denied', shut: true, text: 'The microphone is blocked for this page. Allow it in the browser’s site settings (the icon beside the address), then try again. You can always type.' };
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError')
    return { kind: 'nomic', shut: true, text: 'No microphone was found. You can type instead.' };
  if (n === 'NotReadableError' || n === 'AbortError' && !status)
    return { kind: 'inuse', shut: true, text: 'The microphone is in use by another app. You can type instead.' };
  if (e && e.soft) return { kind: 'soft', text: cap1(String(e.message || 'nothing was heard')) + '.' };
  if (status === 401 || status === 403) return { kind: 'token', needToken: true, text: 'A key is needed to speak here.' };
  if (status === 429 || status === 503) {
    const r = Math.max(1, Math.round(Number(e.retry || e.retryAfter) || 5));
    return { kind: 'busy', retryAfter: r, text: `The listener is busy. Try again in ${r} s, or type.` };
  }
  if (status === 413) return { kind: 'long', text: 'That recording was too long. Try a shorter one.' };
  if (status === 404) return { kind: 'off', shut: true, text: `${who} cannot listen here.` };
  if (status) return { kind: 'other', text: `Listening failed (${status}). You can type instead.` };
  if (/microphone was turned off/i.test(String((e && e.message) || ''))) return { kind: 'ended', text: 'The microphone was switched off. Tap it to speak again, or type.' };
  return { kind: 'net', text: 'Your words could not reach the temple. Check the connection, or type.' };
}
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1).replace(/[.\s]+$/, '') : s;

/** A spoken-reply failure from the player ({status, soft, repeat}) -> { hard (stay silent for the rest of this reply), text | null }.
 *  Nothing here switches the visitor's Voice choice off: the next reply tries again. */
export function voiceErrorInfo(ev, who = 'The persona') {
  const st = (ev && ev.status) || 0;
  if (st === 401 || st === 403) return { hard: true, text: 'Voice needs the chat key; the words are still here.' };
  if (st === 0) return { hard: true, text: 'The voice could not be reached just now; the words are still here.' };
  if (ev && ev.repeat) return { hard: false, text: null };
  if (st === 429 || st === 503) return { hard: false, text: `${who}’s voice is busy; a sentence was skipped. The words are all here.` };
  return { hard: false, text: 'A sentence could not be spoken; the words are all here.' };
}
