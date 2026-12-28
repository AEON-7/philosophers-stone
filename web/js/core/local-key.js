// A browser on the Temple's own machine, where nobody signs in, may hold a chat key: it is pasted once and
// stays in that tab. The door answers whoever has not shown it with the 404 of a route that does not exist, and a
// conversation that was pruned is a 404 too, so the page asks who the server takes it for before it says which it was.
//
//   ctx.api = withLocalKey(api)     the same calls; a 404 in a conversation becomes a 401 ("a key is needed", and the
//                                   conversation panel shows the box to paste it) when the server sees a visitor and nobody
//                                   is signed in. Behind the sign-in nothing changes.
import { ApiError } from './api.js';

/** Does the server take this tab for a visitor who could show a key? Asked with the key it holds; false when it does not answer. */
export async function keyIsMissing(api, ask = fetch) {
  try {
    const key = api.tokens.get('chat');
    const r = await ask('/x/meta', { headers: key ? { 'X-Temple-Chat-Token': key } : {}, credentials: 'same-origin', redirect: 'manual' });
    const m = r.ok ? await r.json() : null;
    return !!m && m.caller === 'visitor' && !m.identity;
  } catch (e) { return false; }
}

export function withLocalKey(api, ask = fetch) {
  const chat = {};
  for (const [name, fn] of Object.entries(api.chat)) {
    chat[name] = async (...a) => {
      try { return await fn(...a); } catch (e) {
        if (e && e.status === 404 && await keyIsMissing(api, ask)) throw new ApiError(401, 'a chat token is needed');
        throw e;
      }
    };
  }
  return { ...api, chat };
}
