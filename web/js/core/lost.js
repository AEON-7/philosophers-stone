// When the graphics chip drops the picture (a driver reset, too much at once, a laptop waking up), a page keeps a dead
// canvas for ever.  This brings the temple back: by itself when he is only looking, and by a button when he is talking or
// writing, for a conversation is worth more than a picture and goes on without one.
export const AGAIN_MS = 5 * 60 * 1000;      // a second loss within this time is not answered by itself: it would go round in circles
const KEY = 'empyrean-picture-lost';

/** 'reload': bring it back by itself.  'ask': leave it to him. */
export function answer({ busy, last, now }) {
  const ago = now - Number(last);
  return busy || (Number(last) > 0 && ago >= 0 && ago < AGAIN_MS) ? 'ask' : 'reload';
}

const writing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };

/** `talking()` says whether a conversation is open. Gives back a function that ends the watch. */
export function watchPicture(canvas, { talking = () => false, reload = () => location.reload(), wait = 2600 } = {}) {
  let box = null, timer = 0;
  const kept = () => { try { return sessionStorage.getItem(KEY); } catch (e) { return String(Date.now()); } };      // no memory: then never by itself
  const back = () => { try { sessionStorage.setItem(KEY, String(Date.now())); } catch (e) { /* as above */ } reload(); };
  const show = (text, button) => {
    box?.remove(); box = document.createElement('div'); box.className = 'picture-lost'; box.setAttribute('role', 'status');
    const p = document.createElement('p'); p.textContent = text; box.append(p);
    if (button) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn primary'; b.textContent = button; b.addEventListener('click', back); box.append(b); }
    document.body.append(box);
  };
  const busy = () => { let t = false; try { t = !!talking(); } catch (e) { /* no talk here */ } return t || writing(); };
  const ask = () => show('The picture was lost. Your conversation goes on; bring the temple back when you like.', 'Bring it back');
  function lost(e) {
    e.preventDefault();
    if (box) return;
    const now = Date.now();
    if (answer({ busy: busy(), last: kept(), now }) === 'ask') { ask(); return; }
    show('The picture was lost for a moment. The temple is coming back.');
    timer = setTimeout(() => (busy() ? ask() : back()), wait);           // he may have begun to write meanwhile
  }
  canvas.addEventListener('webglcontextlost', lost);
  return () => { canvas.removeEventListener('webglcontextlost', lost); clearTimeout(timer); box?.remove(); box = null; };
}
