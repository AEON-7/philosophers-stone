// THE PAGE "UPDATES": which version runs, what a newer one brings, taking it, and going back (docs/UPDATES.md).  server/update.py does the work.
import { h, ask, button, during } from './ui.js';

const size = b => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} kB` : `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)} MB`), pause = ms => new Promise(r => setTimeout(r, ms));
const day = d => (/^\d{4}-\d\d-\d\d$/.test(d) ? new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : d);
const STEP = {
  fetch: d => [`Fetching it: ${size(d.done)} of ${size(d.whole)}`, d.whole ? 0.06 + 0.7 * d.done / d.whole : 0.76], try: () => ['Starting it once in an empty world, to see that it works here', 0.84],
  wait: () => ['Waiting until nobody speaks or dreams', 0.92], start: d => [`Version ${d.number} begins`, 0.98],
};

const SERVICE = {
  waiting: 'Waiting for a running Docker world.', checking: 'Checking release…', building: 'Preparing the image…',
  starting: 'Starting and checking health…', ready: 'Ready', off: 'Disabled on this host.',
  'low-memory': 'Update skipped: less than 5 GiB free. Keyword search still works.',
  stopped: 'Stopped on this host.', recovering: 'Restoring the previous service…',
  restored: 'Previous service restored. Check the host before retrying.',
  failed: 'Update failed. Check the host configuration and connection, then retry.',
  repair: 'Recovery incomplete. Check Docker on the host and retry recovery.',
};

function servicePanel(s, states) {
  const rows = Object.entries(states), busy = rows.some(([, state]) => ['checking', 'building', 'starting', 'recovering'].includes(state));
  const retry = button('Check services again', e => during(s, e.currentTarget, async () => {
    await ask('/x/updates/services', {}); s.say('Check requested. The host will report back here.');
  }), 'quiet');
  return h('div', {}, h('h3', { class: 'st-h', text: 'Docker services' }),
    rows.length ? h('ul', { class: 'st-facts', role: 'status' }, rows.map(([name, state]) =>
      h('li', { text: `${name === 'angelx' ? 'angelX' : 'WeMM search'}: ${SERVICE[state] || 'Unknown'}` }))) :
      h('p', { text: 'No update companion detected. Game updates still work. Existing Docker services are managed separately.' }),
    rows.length > 0 && !busy && retry,
    states.angelx === 'ready' && h('p', { text: 'To use angelX, choose it in Your world → Mind. Your existing connection has not changed.' }),
    h('details', {}, h('summary', { text: rows.length ? 'Host setup and optional angelX' : 'Set up automatic service updates' }),
      h('p', { text: 'On the Linux host, in the original project folder with Docker running, run this once as your regular user. Requires systemd. WeMM downloads about 2 GB of weights on eligible systems, plus the image.' }),
      h('pre', { class: 'st-hand', text: 'git pull --ff-only && python3 -I tools/stone_services.py install' }),
      h('p', { text: 'Want angelX too? Before installing, set these in the host .env file using the address Docker can reach and the exact model ID. No keys. Then add --angelx to the install command.' }),
      h('pre', { class: 'st-hand', text: 'ANGEL_LOCAL_URL=http://host.docker.internal:8080/v1\nANGEL_LOCAL_MODEL=your-model-id' }),
      h('p', { text: 'The companion checks the public release after game updates. It does not change your Mind selection, voice or earlier-talk recall. See docs/UPDATES.md for manual setup and recovery.' })));
}

/** s: the sheet it lies in.  realm(link): shows the newer version of a realm on the page "Realms". */
export function updatesPage(s, { realm }) {
  const top = h('div', {}), news = h('div', {}), rooms = h('div', { class: 'st-stones' }), more = h('div', {}), all = button('Look for something newer', e => look(e.currentTarget), 'primary');
  const services = h('div', {});
  let now = null;

  async function monitor(states) {
    let last;
    do {
      const key = JSON.stringify(states);
      if (key !== last) {
        const open = services.querySelector('details')?.open;
        services.replaceChildren(servicePanel(s, states));
        if (open) services.querySelector('details').open = true;
        last = key;
      }
      await pause(5000);
      if (!services.isConnected) return;
      try { states = await ask('/x/updates/services'); } catch { continue; }
    } while (services.isConnected);
  }

  function show(d) {
    now = d;
    top.replaceChildren(h('p', { class: 'st-lede', text: `You have version ${d.number}, of ${day(d.date)}.` }), h('p', { class: 'st-mist st-apart-words', text: 'The software and your world lie apart. An update brings new software, with the realms that belong to it, and leaves what is yours as it is: talks, stones, personas, notes, settings, keys and realms you added.' }),
      d.failed && h('p', { class: 'st-why', text: `Version ${d.failed} did not come up the last time, so this one runs again. Nothing of your world was lost.` }), d.said && h('p', { class: 'st-why', text: d.said }));
    if (d.doing) working(d.doing); else news.replaceChildren(...(d.newer ? [offer(d)] : []));
    all.hidden = !!d.doing; all.className = 'btn ' + (d.newer ? 'quiet' : 'primary');
    more.replaceChildren(...[
      d.back && h('div', { class: 'st-row' }, h('span', { class: 'grow', text: `The version before is still here: ${d.back.number}.` }), button('Go back to it', e => back(e.currentTarget), 'quiet')),
      d.copies.length > 0 && h('div', {}, h('h3', { class: 'st-h', text: 'Copies of your world' }), h('p', { class: 'st-mist', text: 'Made before another version began, without pictures, films and keys. They lie in the folder backups of your world; the newest three stay.' }), h('ul', { class: 'st-facts' }, d.copies.map(c => h('li', { text: `${c.name.replace(/\.zip$/, '')} (${size(c.bytes)})` }))))].filter(Boolean));
  }

  const hand = d => h('pre', { class: 'st-hand', text: 'git pull\n' + (d.inside ? 'docker compose up -d --build' : 'python3 run.py') });
  function offer(d) {
    const n = d.newer;
    return h('article', { class: 'st-new' }, h('h3', { text: `Version ${n.number}` }), h('p', { class: 'st-mist', text: day(n.date) }), n.changes.map(c => h('div', {}, n.changes.length > 1 && h('b', { text: c.number }), h('ul', { class: 'st-facts' }, c.words.map(w => h('li', { text: w }))))),
      d.can ? h('p', { class: 'st-mist', text: `${n.bytes ? size(n.bytes) + ' to fetch' : 'Everything is here already'}. First a copy of your world is kept. It takes a moment, and then this page loads again.` }) : h('p', { class: 'st-why', text: d.why + ' With the two lines below, in the folder with run.py, you update it by hand:' }),
      d.can && d.changed > 0 && h('p', { class: 'st-why', text: `You have changed ${d.changed === 1 ? 'one file' : d.changed + ' files'} of the software yourself. They stay where they are, but the newer version runs without them.` }),
      d.can ? h('div', { class: 'st-row' }, button(`Update to ${n.number}`, e => take(e.currentTarget), 'primary')) : hand(d));
  }

  function working(x) {
    const [words, part] = (STEP[x.step] || STEP.wait)(x), fill = h('i'); fill.style.width = `${Math.round(part * 100)}%`;
    news.replaceChildren(h('article', { class: 'st-new', role: 'status' }, h('b', { text: words }), h('div', { class: 'st-way', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(part * 100) }, fill)));
  }

  async function follow() {                                                          // until another version answers, or it says why not
    const was = now.number; let silent = 0;
    for (;;) {
      await pause(600); if (!s.el.isConnected) return;
      let d; try { d = await ask('/x/updates'); silent = 0; } catch (e) { if (++silent > 70) { s.say('Your world does not answer. Start it once more as always: it then goes on with the version before.', true); return; } continue; }
      if (d.number !== was) { news.replaceChildren(h('article', { class: 'st-new', role: 'status' }, h('b', { text: `Version ${d.number} runs now.` }), h('p', { class: 'st-mist', text: 'This page loads again …' }))); await pause(1400); location.reload(); return; }
      show(d); if (!d.doing) return;
    }
  }
  const take = b => during(s, b, async () => { show(await ask('/x/updates/take', { commit: now.newer.commit })); await follow(); });
  const back = b => during(s, b, async () => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; setTimeout(() => { b.textContent = `Really go back to ${now.back.number}?`; }, 0); return; } show(await ask('/x/updates/back', {})); await follow(); });

  const look = b => during(s, b, async () => {
    b.textContent = 'Asking github.com …'; const d = await ask('/x/updates/look', {}); show(d);
    if (!d.newer) s.say(`${d.number} is the newest version.`);
    const { realms } = await ask('/x/updates/realms', {});
    rooms.replaceChildren(...(realms.length ? [h('h3', { class: 'st-h', text: 'Realms by others' })] : []), ...realms.map(r => h('article', { class: 'st-stone' }, h('b', { text: r.title }), h('div', { class: 'st-row' }, h('span', { class: 'st-mist grow', text: r.words || (r.link ? 'Its maker has changed it since.' : 'The newest version' + (r.version ? `, ${r.version}` : '')) }), r.link && button('Look at it', () => realm(r.link), 'quiet')))));
  });

  ask('/x/updates').then(d => { show(d); if (d.doing) follow(); if (d.inside) monitor(d.services || {}); }).catch(e => s.say(e.message, true));
  return h('div', { class: 'st-form' }, top, news, h('div', { class: 'st-row' }, h('small', { class: 'grow', text: 'Asks github.com, only when you press it. Nothing about your world goes along.' }), all), services, rooms, more);
}
