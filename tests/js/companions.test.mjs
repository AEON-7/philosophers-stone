// node --experimental-default-type=module --test tests/js/companions.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { whoComes } from '../../web/js/core/local.js';
import { createAlive } from '../../web/js/alive/talk.js';
import { createBody } from '../../web/js/alive/body.js';
import { wish } from '../../web/js/alive/wish.js';
import { api } from '../../web/js/core/api.js';

const five = ['celina', 'einstein', 'plato', 'tesla', 'thoth'];

async function checkErrandOwnership() {
  let resume;
  const figure = {
    state: {}, places: [{ id: 'desk' }],
    errand(id) {
      if (this.state.errand) this.dropErrand('another errand');
      return this.state.errand = { id, state: 'going' };
    },
    dropErrand(why) { Object.assign(this.state.errand, { state: 'ended', why }); this.state.errand = null; },
  };
  const body = createBody({ host: () => ({ state: 'in', figure }), wait: () => new Promise(r => { resume = r; }) });
  const walk = () => body.act({ do: 'go', target: 'desk' });
  const first = walk();
  body.stop();
  resume();
  assert.equal((await first).why, 'stopped');
  const second = walk();
  const room = figure.errand('desk');
  body.stop();
  resume();
  assert.equal((await second).why, 'she_moved_on');
  assert.equal(room.state, 'going');
}

const meta = { caller: 'here', switches: { companions: true },
  figures: Object.fromEntries(five.map(p => [p, { open: 'public' }])),
  alive: { line: five, names: { 'einstein-office': 'house:einstein/room', library: 'library' } } };
class Element {
  nodeType = 1; children = []; events = {}; style = {}; dataset = {}; className = ''; hidden = false;
  classList = { add() {}, toggle() {}, remove() {}, contains: k => this.className.split(' ').includes(k) };
  setAttribute(k, v) { this[k] = v; }
  addEventListener(k, f) { this.events[k] = f; }
  append(...kids) { this.children.push(...kids); }
  appendChild(kid) { this.append(kid); }
  set textContent(v) { this.value = v; this.children = []; }
  get textContent() { return this.value; }
}
const realm = { id: 'plaza', pois: [] };
globalThis.location = { hash: '#/hall' };
globalThis.window = { addEventListener() {}, __empyrean: { realms: { current: realm } } };
globalThis.document = { createElement: () => new Element(), getElementById: () => new Element(), head: new Element(), body: new Element() };
const { createTogetherUi } = await import('../../web/js/ui/together.js');

test('stop cancels only the exact errand started by this chat', checkErrandOwnership);

test('each rendered companion has working Follow and Lead buttons; text-only personas do not', async () => {
  const figures = await whoComes({ once: async () => meta });
  assert.deepEqual(figures, five);
  const members = new Map();
  const summon = {
    on() {}, _of: p => members.get(p), stateOf: p => members.get(p)?.state, list: () => [...members.values()], kit: { emit() {} },
    take(p, props) { const c = { ...members.get(p), persona: p, ...props }; members.set(p, c); return c; },
    follow(p, on) { members.get(p).follow = on; return { ok: true }; },
  };
  const ctx = { comes: p => figures.includes(p), nav: { carry() {} }, realm, summon,
    hud: { ui: { personas: [], ls: { get: () => '', set() {} } } }, THREE: { Vector3: class {} },
    bell: { load: async () => summon, say() {} } };
  const together = createTogetherUi(ctx);
  await together.load();
  assert.equal(together.pair(() => 'other').hidden, true);
  for (const p of five) {
    const pair = together.pair(() => p);
    assert.equal(pair.hidden, false);
    const [follow, lead] = pair.children;
    assert.equal(follow.children[1].textContent, 'Follow me');
    assert.equal(lead.children[0].textContent, 'Lead the way');
    follow.events.click(); await Promise.resolve();
    assert.equal(members.get(p).follow, true);
    lead.events.click(); await Promise.resolve();
    assert.equal(together.state.walk.persona, p);
    assert.equal(lead.children[0].textContent, 'End the walk');
    lead.events.click();
    assert.equal(together.state.walk, null);
  }
  ctx.nav.mode = 'pilgrim';
  ctx.engine = { tier: { name: 'high' } };
  const trip = together.travel('#/house/celina', 'celina');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(together.state.walk.persona, 'celina');
  assert.equal(together.state.walk.targeted, true);
  together.end();
  assert.deepEqual(await trip, { ok: false, why: 'stopped' });
  // In walking mode a named room must not wait for an untargeted walk
  // or for a guide's model to finish loading before the route changes.
  ctx.together = together;
  const routes = [];
  ctx.go = hash => routes.push(hash);
  await together.lead({ persona: 'einstein' });
  const alive = createAlive({ ctx, api });
  alive.meet('einstein', 'Albert Einstein', meta);
  const turn = alive.reply({ said: 'Take me to your office' });
  assert.ok(turn.guiding);
  alive.depart();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(routes, ['#/house/einstein/room']);
  assert.equal(together.state.walk, null);
  assert.equal(members.get('einstein').talk, true);
  alive.leave();
});

test('a direct activity starts a targeted walk, except speech, later plans and chalk work', t => {
  const visits = [];
  const place = { id: 'einstein', half: 'room', halves: ['square', 'room'],
    stops: ['violin', 'board'].map(id => ({ id, title: 'The ' + id, at: [0, 1, 0] })) };
  window.__empyrean.realms.current = { id: 'place:einstein', place, pois: [] };
  t.after(() => { window.__empyrean.realms.current = realm; });
  const ctx = { nav: { mode: 'pilgrim', state: { x: 0, z: 0, yaw: 0 } }, comes: () => true,
    board: { writes: () => true }, together: { lead: async o => { visits.push(o); return { ok: true }; } } };
  const alive = createAlive({ ctx, api });
  alive.meet('einstein', 'Albert Einstein', meta);
  for (const said of ['Tell me about the violin', 'Play the violin tomorrow', 'Use the board', 'Einstein, please play the violin']) {
    alive.reply({ said }); alive.depart();
  }
  assert.deepEqual(visits, [{ persona: 'einstein', to: 'violin', quiet: true }]);
  alive.leave();
});

test('spoken room names resolve, not stories, denials or plans', () => {
  const w = { persona: 'einstein', place: 'hall', who: 'Albert Einstein' };
  for (const name of ['your office', 'the professor’s room', 'Einstein’s Country Professor’s Office', 'Einstien’s Country Professors Office']) {
    assert.deepEqual(wish('Take me to ' + name, w).to, { is: 'place', id: 'house:einstein', half: 'room' });
  }
  assert.deepEqual(wish('Take me to your office', { ...w, place: 'house:einstein' }).to, { is: 'half', id: 'room' });
  for (const text of ['Albert take me to your office', 'Einstien take us to the office', 'Take me to his office', 'Teleport me to Albert’s study']) {
    assert.deepEqual(wish(text, w)?.to, { is: 'place', id: 'house:einstein', half: 'room' }, text);
  }
  assert.equal(wish('Albert do not take me to your office', w), null);
  for (const text of ['Tell me about your patent office', 'Do not take me to your office', 'Take me to your office tomorrow']) {
    assert.equal(wish(text, w), null);
  }
  for (const [persona, name, id] of [['thoth', 'your river', 'house:thoth'], ['plato', 'your cave', 'cave'],
    ['celina', 'your palace', 'house:celina'], ['tesla', 'your lab', 'house:tesla'], ['einstein', 'the Music Hall', 'musichall']]) {
    assert.equal(wish('Take me to ' + name, { persona }).to.id, id);
  }
  assert.equal(wish('Take me to the sacred union chamber', { persona: 'thoth' }).to.half, 'union');
  const celina = { persona: 'celina', who: 'Celina', place: 'temple:celina' };
  for (const text of ['Celina take me to your palace', 'Lead the way to your palace', 'Take me to her palace']) {
    assert.equal(wish(text, celina).to.id, 'house:celina');
  }
  assert.equal(wish('Celina do not take me to your palace', celina), null);
});

test('an older public server can still honour explicit travel before the model replies', () => {
  const visits = [];
  const ctx = { comes: p => p === 'celina', together: { travel: (...args) => visits.push(args) } };
  const alive = createAlive({ ctx, api });
  alive.meet('celina', 'Celina', { ...meta, switches: {} });
  assert.equal(alive.direct('sid'), false);
  alive.reply({ said: 'Can you take me to your palace?' });
  alive.depart();
  assert.deepEqual(visits, [['#/house/celina', 'celina']]);
  alive.leave();
});

test('explicit travel precedes the request; a model offer waits for consent; action marks are silent', async t => {
  const visits = [], requests = [];
  const ctx = { nav: { state: { x: 0, z: 0, yaw: 0 } }, together: { travel: (...args) => visits.push(args) } };
  const alive = createAlive({ ctx, api });
  alive.meet('einstein', 'Albert Einstein', null);
  const files = [{ name: 'example.txt', type: 'text/plain', data: 'YWJj' }];
  const answers = ['This way.', 'Shall we go? [[go einstein-office]]', 'Come along.'];
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/chat/einstein/send');
    requests.push(JSON.parse(options.body));
    if (requests.length === 1) assert.deepEqual(visits, [['#/house/einstein/room', 'einstein']]);
    return new Response(`event: here\ndata: {"text":"WHERE YOU ARE: the hall"}\n\nevent: delta\ndata: ${JSON.stringify({ text: answers.shift() })}\n\n`);
  });
  async function send(said) {
    const r = alive.reply({ said });
    if (!requests.length) alive.meet('einstein', 'Albert Einstein', meta); // slow metadata on first message
    assert.equal(alive.direct('sid'), true);
    let spoken = '';
    await alive.send('sid', said, { attachments: files, onEvent(name, data) {
      if (!r.event(name, data) && name === 'delta') spoken += r.feed(data.text);
    } });
    spoken += r.end();
    assert.equal(r.acting, true);
    assert.doesNotMatch(spoken + r.shown, /\[\[go/);
  }
  await send('Take me to your office');
  assert.deepEqual(requests[0].attachments, files);
  assert.equal(requests[0].here.destination, 'house:einstein/room');
  assert.equal(requests[0].here.place, 'hall');
  await send('What do you suggest?');
  assert.equal(requests[1].here.destination, undefined);
  assert.equal(visits.length, 1);
  assert.equal(alive.expects(), true);
  await send('Yes');
  assert.equal(visits.length, 2);
  assert.equal(requests[2].here.destination, 'house:einstein/room');
  alive.leave();
});
