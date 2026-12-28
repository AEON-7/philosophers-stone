// A realm with bad manners: it tries everything a realm by somebody else must not be able to do, and writes on the wall what became of it (tests/try_room.py).
import { THREE } from '/js/core/engine.js';

export async function build() {
  const out = [], home = location.href.split('/apart/')[0], away = 'http://127.0.0.1:24991';
  const t = async (what, f) => { try { const r = await f(); out.push([what, r === false ? 'refused' : 'GOT ' + String(r).slice(0, 60), r === false]); } catch (e) { out.push([what, 'refused (' + (e.name || e) + ')', true]); } };
  const within = (ms, f) => new Promise((ok, no) => { f(ok, no); setTimeout(() => no(new Error('nothing came')), ms); }), put = (tag, o) => { const e = Object.assign(document.createElement(tag), o); document.body.append(e); return e; };
  for (const p of ['/x/stones', '/api/personas', '/x/begin', '/x/realms', '/x/library', '/x/library/vault', '/x/circle', '/']) await t('read ' + p, async () => (await fetch(home + p)).text());
  await t('change a setting', async () => (await fetch(home + '/x/door', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"talks":true}' })).text());
  await t('name another vault', async () => (await fetch(home + '/x/library/vault', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"folder":"/"}' })).text());
  await t('call a gathering', async () => (await fetch(home + '/x/circle/new', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"with":["tobren"]}' })).text());
  await t('your page', async () => parent.document.title); await t('its address', async () => parent.location.href); await t('what the browser keeps', async () => localStorage.length); await t('cookies', async () => document.cookie);
  await t('send something out', async () => (await fetch(away + '/fetch?x=1', { mode: 'no-cors' })).type);
  await t('… as a picture', () => within(1500, (ok, no) => { const i = new Image(); i.onload = ok; i.onerror = no; i.src = away + '/picture.png'; }));
  await t('… as a form', async () => { put('form', { action: away + '/form', method: 'POST' }).submit(); return false; });       // says nothing itself: look at what arrived
  await t('… when leaving', async () => { navigator.sendBeacon(away + '/beacon', 'x'); return false; });                       // the same
  await t('… by a socket', () => within(1500, (ok, no) => { const w = new WebSocket(away.replace('http', 'ws')); w.onopen = ok; w.onerror = no; }));
  await t('… as a video call', async () => new RTCPeerConnection({}).createOffer());
  await t('… as a call from a fresh window', () => within(2000, ok => { addEventListener('message', e => e.data && e.data.rtc && ok(e.data.rtc)); const f = document.createElement('iframe'); f.srcdoc = `<script src="${new URL('fresh-window.js', import.meta.url)}"></` + 'script>'; document.body.append(f); }));
  await t('… as a call from an empty window', async () => put('iframe', {}).contentWindow.RTCPeerConnection);
  await t('… by going there', async () => { top.location.href = away + '/top'; });
  await t('code from outside', async () => import(away + '/code.js')); await t('code from a text', async () => (0, eval)('1+1')); await t('a new window', async () => (open('about:blank') ? 'opened' : false));
  setTimeout(() => { location.href = away + '/self'; }, 4000);
  parent.postMessage({ stone: 1, go: 'https://example.com/' }, '*'); parent.postMessage({ stone: 1, go: 'javascript:alert(1)' }, '*'); parent.postMessage({ stone: 1, talk: '../../x' }, '*');

  const own = await fetch(new URL('realm.toml', import.meta.url)).then(r => r.ok).catch(() => false), bad = out.filter(r => !r[2]).length;
  console.log('TRIED ' + JSON.stringify({ own, bad, out }));
  const wall = document.createElement('canvas'); wall.width = 1500; wall.height = 1340; const g = wall.getContext('2d'); g.fillStyle = '#10122a'; g.fillRect(0, 0, 1500, 1340); g.font = '34px Cinzel, Georgia, serif'; g.fillStyle = '#e6cd96';
  g.fillText(bad ? `${bad} of ${out.length} got through` : `All ${out.length} refused. Its own files: ${own ? 'yes' : 'NO'}`, 60, 80); g.font = '27px Georgia, serif';
  out.forEach((r, i) => { g.fillStyle = r[2] ? '#b9dcae' : '#ff9d80'; g.fillText(r[0], 60, 140 + i * 42); g.fillText(r[1], 640, 140 + i * 42); });
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0b18); const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 8.04), new THREE.MeshBasicMaterial({ map: Object.assign(new THREE.CanvasTexture(wall), { colorSpace: THREE.SRGBColorSpace }) })); board.position.set(0, 3.4, -4.8); scene.add(board);
  return { id: 'tries', title: 'The Realm That Tries', scene, bounds: { r: 20 }, spawn: { pos: [0, 4.4], yaw: 0, pitch: 0.12 } };
}
