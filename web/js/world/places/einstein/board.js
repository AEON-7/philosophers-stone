// EINSTEIN'S BLACKBOARD, the thing itself: slate, stick of chalk, its dust, the picture lamp and the rail of pages above.
// It knows nothing of conversations.  ui/board.js (ctx.board) attaches to it and says what is drawn; here it is only done, and done
// cheaply: the board is one canvas in memory, and squares of 128 pixels go to the graphics chip as they change.
//   const b = chalkWork({ q, brass, gold });  b.fixed -> meshes that never move     b.loose -> those that do     b.map, b.uLesson
//   surface for ctx.board: b.surface (at the foot of this file)
import { THREE } from '../../../core/engine.js';
import { V, box, cyl, merge, place, mulberry32, lerp, clamp } from './parts.js';
import { slate, afternoon, dryChalk, rested, COL } from './board-pictures.js';
import { lengthOf, along } from '../../../lib/board-pen.js';
import { handText, textWidth } from '../../../lib/chalk-hand.js';

export const BOARD = { x: 5.425, y: 1.98, z: -0.45, w: 6, h: 2, left: -3.45, top: 2.98, unit: 0.02 };
const N = 128, RAIL = { y: 3.27, w: 0.40, h: 0.14, pitch: 0.47, z0: -3.03, x: 5.30, n: 12 }, LAMP = [-2.4, 1.5];
/** A point of the page (300 x 100, y down) in the room. */
export const toRoom = (x, y, out = 0) => V(BOARD.x - out, BOARD.top - y * BOARD.unit, BOARD.left + x * BOARD.unit);

export function chalkWork({ q, brass, gold }) {
  const W = q ? 3072 : 2048, H = q ? 1024 : 683, U = H / 100, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
  { const r = mulberry32(7); slate(x, W, H, r); afternoon(dryChalk(x, U, r)); rested(x, W, H, r); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.flipY = false;                    // flipY: squares are laid in as they lie in the canvas
  // the clean slate of a new page, soft enough for half the size.  It lies in the same memory as the board: laid over from the graphics chip it would have to be fetched back from there first, once a page (a tenth of a second and more)
  const bare = document.createElement('canvas'); bare.width = W / 2; bare.height = Math.ceil(H / 2); { const b = bare.getContext('2d', { willReadFrequently: true }), r = mulberry32(23); slate(b, bare.width, bare.height, r); rested(b, bare.width, bare.height, r); }
  const plane = new THREE.PlaneGeometry(BOARD.w, BOARD.h); { const uv = plane.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); } plane.rotateY(-Math.PI / 2); plane.translate(BOARD.x, BOARD.y, BOARD.z);
  const board = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0 })); board.material.name = 'chalk'; board.name = 'blackboard'; board.receiveShadow = true;

  /* ------------------------------------------------------------ the lamp over it: a brass tube on three arms, dim until there is a lesson */
  const metal = []; { const t = cyl(0.0175, 0.0175, 5.0, 14); place(t, [5.05, 3.52, BOARD.z - 2.5], [Math.PI / 2, 0, 0]); metal.push(t); for (const z of [-2.35, BOARD.z, 1.45]) { const a = cyl(0.008, 0.008, 0.44, 8); place(a, [5.05, 3.52, z], [0, 0, -Math.PI / 2 + 0.12]); metal.push(a); const f = cyl(0.035, 0.035, 0.012, 16); place(f, [5.485, 3.572, z], [0, 0, Math.PI / 2]); metal.push(f); }
    const rod = cyl(0.007, 0.007, 5.75, 8); place(rod, [RAIL.x + 0.045, RAIL.y + 0.085, BOARD.z - 2.875], [Math.PI / 2, 0, 0]); metal.push(rod); for (const z of [-3.2, -0.45, 2.3]) { const a = cyl(0.006, 0.006, 0.16, 8); place(a, [RAIL.x + 0.045, RAIL.y + 0.085, z], [0, 0, -Math.PI / 2]); metal.push(a); } }
  const rod = new THREE.Mesh(merge(metal), brass); rod.receiveShadow = true;
  const uLesson = { value: 0.35 }, glow = new THREE.Mesh((() => { const b = box(0.012, 0.006, 4.8); place(b, [5.05, 3.4965, BOARD.z]); return b; })(), new THREE.MeshBasicMaterial({ color: 0xffdcb0 })); glow.name = 'picture-lamp';

  /* ------------------------------------------------------------ the stick, held as a hand would hold it */
  const stickG = cyl(0.0065, 0.0065, 0.07, 12), stick = new THREE.Mesh(stickG, new THREE.MeshStandardMaterial({ color: 0xece8dc, roughness: 0.95, metalness: 0 })); stick.name = 'chalk-stick'; stick.receiveShadow = true;
  const LEAN = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(-Math.cos(0.44), Math.sin(0.44) * 0.82, Math.sin(0.44) * 0.57).normalize()), FLAT = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), REST = V(5.33, 0.897, 0.52);
  stick.position.copy(REST); stick.quaternion.copy(FLAT);
  /* ------------------------------------------------------------ what falls from it */
  const M = q ? 20 : 0, dp = new Float32Array(Math.max(1, M) * 3), da = new Float32Array(Math.max(1, M)), motes = Array.from({ length: M }, () => ({ t: 9, v: 0 })); let next = 0, specks = null;
  if (M) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dp, 3)); g.setAttribute('aK', new THREE.BufferAttribute(da, 1));
    specks = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uPx: { value: 500 } },
      vertexShader: 'attribute float aK; uniform float uPx; varying float vK; void main(){ vec4 v = modelViewMatrix * vec4( position, 1.0 ); float s = 0.006 * uPx * projectionMatrix[1][1] / max( 0.05, - v.z ); vK = clamp( aK, 0.0, 1.0 ) * clamp( s, 0.0, 1.0 ); gl_PointSize = clamp( s, 1.0, 14.0 ); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying float vK; void main(){ float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vec3( 0.46, 0.43, 0.37 ), clamp( vK * ( 1.0 - smoothstep( 0.3, 1.0, r ) ), 0.0, 1.0 ) ); }' }));
    specks.frustumCulled = false; specks.renderOrder = 11; specks.name = 'chalk-dust'; const sz = new THREE.Vector2(); specks.onBeforeRender = r => { specks.material.uniforms.uPx.value = (r.getRenderTarget() ? r.getRenderTarget().height : r.getDrawingBufferSize(sz).y) * 0.5; };
  }

  /* ------------------------------------------------------------ the rail: twelve small slates, one picture for all of them */
  const rc = document.createElement('canvas'); rc.width = 1024; rc.height = 264; const rx = rc.getContext('2d'), CW = 256, CH = 88; rx.fillStyle = '#101917'; rx.fillRect(0, 0, 1024, 264);
  const rmap = new THREE.CanvasTexture(rc); rmap.colorSpace = THREE.SRGBColorSpace; rmap.anisotropy = 4;
  const slates = (() => { const p = [], n = [], uv = [], ix = []; for (let i = 0; i < RAIL.n; i++) { const z = RAIL.z0 + i * RAIL.pitch, a = z - RAIL.w / 2, b = z + RAIL.w / 2, t = RAIL.y + RAIL.h / 2, l = RAIL.y - RAIL.h / 2, X = RAIL.x, D = 0.014, u0 = (i % 4) / 4, u1 = u0 + 0.25, v1 = 1 - Math.floor(i / 4) / 3, v0 = v1 - 1 / 3;
      const quad = (pts, nn, uvs) => { const k = p.length / 3; for (const [j, q4] of pts.entries()) { p.push(...q4); n.push(...nn); uv.push(...uvs[j]); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }, dark = Array(4).fill([u0 + 0.004, v0 + 0.01]);
      quad([[X, l, a], [X, l, b], [X, t, b], [X, t, a]], [-1, 0, 0], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); quad([[X, l, b], [X, l, a], [X + D, l, a], [X + D, l, b]], [0, -1, 0], dark); quad([[X, l, a], [X, t, a], [X + D, t, a], [X + D, l, a]], [0, 0, -1], dark); quad([[X, l, b], [X + D, l, b], [X + D, t, b], [X, t, b]], [0, 0, 1], dark); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; })();
  /** A name on a small slate: one line, or two; what does not fit ends in dots. */
  const twoLines = (t, size, room) => { const fits = s => textWidth(s, size) <= room, cut = s => { while (s.length > 3 && !fits(s)) s = s.slice(0, -2).trimEnd() + '…'; return s; }; if (fits(t)) return [t]; const w = t.split(' '); let a = ''; while (w.length > 1 && fits((a + ' ' + w[0]).trim())) a = (a + ' ' + w.shift()).trim(); return a ? [a, cut(w.join(' '))] : [cut(t)]; };
  const EACH = 24, rail = new THREE.Mesh(slates, new THREE.MeshStandardMaterial({ map: rmap, roughness: 0.7, metalness: 0 })); rail.name = 'page-rail'; rail.visible = false; slates.setDrawRange(0, 0); rail.receiveShadow = true;                    // without it the evening sun shines through the wall on it
  const edge = new THREE.Mesh((() => { const g = [], w = RAIL.w + 0.02, h = RAIL.h + 0.02; for (const s of [-1, 1]) { const a = box(0.012, 0.01, w); place(a, [0, s * h / 2 - 0.005, 0]); const b = box(0.012, h, 0.01); place(b, [0, -h / 2, s * w / 2]); g.push(a, b); } return merge(g); })(), gold); edge.name = 'open-page'; edge.visible = false; edge.receiveShadow = true; edge.position.set(RAIL.x, RAIL.y, 0);

  /* ------------------------------------------------------------ from the canvas to the chip, square by square */
  const cols = Math.ceil(W / N), rows = Math.ceil(H / N), dirty = new Uint8Array(cols * rows), px = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.UnsignedByteType), P = new THREE.Vector2(); px.colorSpace = THREE.SRGBColorSpace;
  const mark = (x0, y0, x1, y1) => { const a = clamp(Math.floor(x0 / N), 0, cols - 1), b = clamp(Math.floor(x1 / N), 0, cols - 1), d = clamp(Math.floor(y0 / N), 0, rows - 1), e = clamp(Math.floor(y1 / N), 0, rows - 1); for (let j = d; j <= e; j++) for (let i = a; i <= b; i++) dirty[j * cols + i] = 1; };
  let renderer = null, moved = 0;
  function send(list) {
    if (!renderer || !list.length) return 0; map.generateMipmaps = false;
    list.forEach((k, i) => { const X = Math.min((k % cols) * N, W - N), Y = Math.min(Math.floor(k / cols) * N, H - N); px.image.data.set(x.getImageData(X, Y, N, N).data); map.generateMipmaps = i === list.length - 1; renderer.copyTextureToTexture(px, map, null, P.set(X, Y)); dirty[k] = 0; }); map.generateMipmaps = true; moved += list.length; return list.length;
  }

  /* ------------------------------------------------------------ one stroke, from where it had got to on to `to`: dabs in even steps, so that it looks the same however often the hand was asked */
  const dash0 = 1.4;
  function draw(ctx2, s, o, seed, state, to) {
    const C = COL[s.col || o.col] || COL.w, k = s.k ?? 0.95, wd = s.wd || o.wd || 0.3;
    if (s.sign) { if (state.done) return; state.done = true; ctx2.save(); ctx2.font = `500 ${s.size * 1.45 * U}px "Cormorant Garamond", serif`; ctx2.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},0.86)`; ctx2.textBaseline = 'alphabetic'; ctx2.fillText(s.sign, s.at[0] * U, s.at[1] * U); ctx2.restore(); return; }
    const L = lengthOf(s), end = Math.min(to, L); state.r ||= mulberry32(seed); const r = state.r;
    if (!Array.isArray(s)) { const n = Math.floor(s.r * s.r * 34 * Math.min(1, end / L)); ctx2.fillStyle = ''; while ((state.n ||= 0) < n) { const a = r() * 6.2832, d = Math.sqrt(r()) * s.r, w = U * 0.16 * (0.4 + r()); ctx2.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${k * r()})`; ctx2.fillRect((s.fill[0] + Math.cos(a) * d) * U, (s.fill[1] + Math.sin(a) * d) * U, w, w); state.n++; } return; }
    const wide = wd * U * 1.75, step = wide * 0.33 / U; state.d ??= 0; state.i ??= 1; state.a ??= 0;                                     // d: how far; i: in which piece; a: where that piece began
    while (state.d <= end) {
      let l = Math.hypot(s[state.i][0] - s[state.i - 1][0], s[state.i][1] - s[state.i - 1][1]); while (state.d > state.a + l && state.i < s.length - 1) { state.a += l; state.i++; l = Math.hypot(s[state.i][0] - s[state.i - 1][0], s[state.i][1] - s[state.i - 1][1]); }
      const t = l > 0 ? Math.min(1, (state.d - state.a) / l) : 0, X = lerp(s[state.i - 1][0], s[state.i][0], t) * U, Y = lerp(s[state.i - 1][1], s[state.i][1], t) * U, press = 0.72 + 0.28 * Math.sin(state.d * U * 0.013 + state.i * 0.1); state.d += step;
      if (s.dash && Math.floor(state.d / (s.dash === true ? dash0 : s.dash)) % 2) continue;
      for (let j = 0; j < 5; j++) { const a = r() * 6.2832, d = Math.sqrt(r()) * wide * 0.62, w = wide * (0.10 + 0.24 * r()); ctx2.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${Math.min(1, k * press * (0.48 + 0.6 * r()))})`; ctx2.fillRect(X + Math.cos(a) * d, Y + Math.sin(a) * d, w, w); }
    }
  }
  const states = new WeakMap(), seedOf = (act, i) => (((act.line || 0) * 7919 + i * 104729 + act.strokes.length * 31) >>> 0) + 1;
  const stateOf = (act, i) => { let m = states.get(act); if (!m) states.set(act, m = []); return (m[i] ||= {}); };
  function reach(s, from, to) { if (!Array.isArray(s)) { const p = s.fill || s.at, r = (s.fill ? s.r : s.size * 1.2) + 1; return [p[0] - r, p[1] - r, p[0] + r + (s.w || 0), p[1] + r]; } let b = [1e9, 1e9, -1e9, -1e9]; const l = to - from, n = Math.max(1, Math.ceil(l / 2)); for (let i = 0; i <= n; i++) { const [X, Y] = along(s, from + l * i / n); b = [Math.min(b[0], X), Math.min(b[1], Y), Math.max(b[2], X), Math.max(b[3], Y)]; } return [b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1]; }
  /** His own chalk, or the cloth ('x'): a line from one point to the next. */
  function free(ctx2, col, a, b, i) {
    if (col === 'x') { ctx2.save(); ctx2.strokeStyle = 'rgba(17,26,24,0.80)'; ctx2.lineWidth = 3 * U; ctx2.lineCap = 'round'; ctx2.beginPath(); ctx2.moveTo(a[0] * U, a[1] * U); ctx2.lineTo(b[0] * U + 0.01, b[1] * U); ctx2.stroke(); ctx2.restore(); return; }
    draw(ctx2, [a, b], { col, wd: 0.36 }, (i * 7919 + Math.round(a[0] * 131)) >>> 0, {}, 1e9);
  }

  /* ------------------------------------------------------------ a whole page: painted out of sight a few milliseconds a frame, then shown in sweeps */
  let job = null;
  function* paint(what) {
    const { acts, hand, ghost, noon } = what; let old = null; if (ghost) { old = document.createElement('canvas'); old.width = W / 4; old.height = Math.ceil(H / 4); old.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0, old.width, old.height); yield; }
    if (noon) { const r = mulberry32(7), ink = dryChalk(x, U, r), list = []; slate(x, W, H, r); yield; afternoon({ stroke: (...a) => list.push(['stroke', a]), fill: (...a) => list.push(['fill', a]) }); for (const [k, a] of list) { ink[k](...a); yield; } rested(x, W, H, r); return; }
    x.drawImage(bare, 0, 0, W, H); if (old) { x.save(); x.globalAlpha = 0.06; x.globalCompositeOperation = 'lighter'; x.drawImage(old, 0, 0, W, H); x.restore(); } yield;
    for (const act of acts || []) { states.delete(act); for (let i = 0; i < (act.stopped ?? act.strokes.length); i++) { draw(x, act.strokes[i], act, seedOf(act, i), stateOf(act, i), 1e9); yield; } }
    for (const h of hand || []) for (let i = 2; i < h.pts.length; i += 2) { free(x, h.col, [h.pts[i - 2], h.pts[i - 1]], [h.pts[i], h.pts[i + 1]], i); yield; }
  }
  const order = wipe => { const o = []; if (wipe) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) o.push(j * cols + (j % 2 ? cols - 1 - i : i)); else for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) o.push(j * cols + i); return o; };

  const nib = V(), hold = new THREE.Quaternion(), sound = { speed: 0, taps: 0, sweep: 0 }, INK = Object.fromEntries(Object.entries(COL).map(([k, v]) => [k, new THREE.Color().setRGB(v[0] / 255, v[1] / 255, v[2] / 255, THREE.SRGBColorSpace)]));
  let sent = 0, lift = 1, lesson = false, dust = null, dust0 = null, dusty = 1, now = 0, tipDown = false, tip = null, shed = 0, inFrame = false;
  const surface = {
    board: BOARD, mesh: board, rail, railOf: RAIL, stick, sound, tick: null,
    /** `act.strokes[i]` is drawn on to `to` of its length. */
    stroke(act, i, to) { const st = stateOf(act, i), from = st.shown || 0; draw(x, act.strokes[i], act, seedOf(act, i), st, to); st.shown = to; const b = reach(act.strokes[i], Math.max(0, from - 1), Math.min(to, lengthOf(act.strokes[i]))); mark(b[0] * U, b[1] * U, b[2] * U, b[3] * U); },
    free(col, a, b, i) { free(x, col, a, b, i); const r = col === 'x' ? 2 : 1; mark((Math.min(a[0], b[0]) - r) * U, (Math.min(a[1], b[1]) - r) * U, (Math.max(a[0], b[0]) + r) * U, (Math.max(a[1], b[1]) + r) * U); },
    /** Another page: { acts, hand } or { noon: true }; how: 'turn' (1.2 s, from left to right), 'wipe' (0.9 s, with the cloth), 'now'. */
    show(what, how = 'turn') { job = { work: paint({ ...what, ghost: how === 'wipe' }), order: order(how === 'wipe'), t: 0, secs: how === 'now' ? 0 : how === 'wipe' ? 0.9 : 1.2, wipe: how === 'wipe', at: 0, painted: false }; dirty.fill(0); },
    // (hold: whoever writes with his own hand has the chalk wait until he stands at the board, writing.js; asked only while the lesson's own frame runs)
    hold: null, get busy() { return !!job || (inFrame && !!surface.hold && surface.hold()); }, get wiping() { return !!job && job.wipe; },
    /** The stick: at [x, y] of the page, touching or lifted; null: back in the tray. */
    nib(at, down, col = 'w') { tip = at; tipDown = !!at && down; if (at) stick.material.color.copy(INK[col] || INK.w).multiplyScalar(0.92); },
    lesson(on) { lesson = !!on; }, get lit() { return uLesson.value; },
    /** names: [{ title, fresh }] at most twelve; open: which one has the gold edge. */
    pages(names, open) {
      names.forEach((p, i) => { const X = (i % 4) * CW, Y = Math.floor(i / 4) * CH; rx.fillStyle = '#14201d'; rx.fillRect(X, Y, CW, CH); rx.strokeStyle = '#6a4a26'; rx.lineWidth = 7; rx.strokeRect(X + 4, Y + 4, CW - 8, CH - 8); rx.save(); const room = CW - 40 - (p.fresh ? 20 : 0), names2 = twoLines(p.title || 'a page', 24, room), size = names2.length > 1 ? 21 : 26; rx.translate(X + 20, Y + (names2.length > 1 ? 38 : 54)); rx.strokeStyle = 'rgba(236,232,220,0.92)'; rx.lineWidth = 2.7; rx.lineCap = rx.lineJoin = 'round';
        names2.forEach((t, k2) => { if (k2) rx.translate(0, 29); for (const s of handText(t, size).strokes) { if (!Array.isArray(s)) { rx.font = `500 ${size * 1.4}px "Cormorant Garamond", serif`; rx.fillStyle = '#ece8dc'; rx.fillText(s.sign, s.at[0], s.at[1]); continue; } rx.beginPath(); s.forEach(([a, b], k) => (k ? rx.lineTo(a, b) : rx.moveTo(a, b))); rx.stroke(); } }); if (p.fresh) { rx.fillStyle = '#f0b860'; rx.beginPath(); rx.arc(CW - 40, names2.length > 1 ? -22 : -10, 7, 0, 6.3); rx.fill(); } rx.restore(); });
      if (names.length) rmap.needsUpdate = true; rail.visible = names.length > 0; slates.setDrawRange(0, EACH * names.length); edge.visible = open >= 0 && open < names.length; edge.position.z = RAIL.z0 + open * RAIL.pitch;
    },
    /** What is under this ray? { page: [x, y] } | { slate: i } | null */
    under(ray) { const a = rail.visible ? ray.intersectObject(rail, false)[0] : null; if (a) { const i = Math.round((a.point.z - RAIL.z0) / RAIL.pitch); if (i >= 0 && i < RAIL.n) return { slate: i }; } const b = ray.intersectObject(board, false)[0]; return b ? { page: [(b.point.z - BOARD.left) / BOARD.unit, (BOARD.top - b.point.y) / BOARD.unit] } : null; },
    get counts() { return { squares: moved, W, H }; },
    pixels: (X, Y, w, h) => x.getImageData(X * U, Y * U, w * U, h * U).data,
  };

  function update(t, dt, camera) {
    now = t; inFrame = true; try { surface.tick?.(t, dt, camera); } finally { inFrame = false; } sound.sweep = 0;
    if (job) {
      if (!job.painted) { const t0 = performance.now(); let d = false; do d = job.work.next().done; while (!d && (job.secs === 0 || performance.now() - t0 < 6)); job.painted = d; }
      if (job.painted) { job.t += dt; const e = job.secs ? clamp(job.t / job.secs, 0, 1) : 1, to = Math.floor(job.order.length * (job.wipe ? e : e * e * (3 - 2 * e))); if (job.secs === 0 || to - job.at > cols * rows * 0.6) { map.generateMipmaps = true; map.needsUpdate = true; job.at = job.order.length; } else { send(job.order.slice(job.at, to)); job.at = to; } sound.sweep = job.wipe ? 1 : 0.35;
        if (job.at >= job.order.length) job = null; }
    } else if (t - sent >= (q ? 0.032 : 0.06) || t < sent) { sent = t; const l = []; for (let i = 0; i < dirty.length && l.length < 24; i++) if (dirty[i]) l.push(i); send(l); }
    // the stick follows the hand, lifts between two strokes, and goes home when there is nothing to write
    if (tip) { lift += ((tipDown ? 0 : 1) - lift) * Math.min(1, dt / 0.03); nib.copy(toRoom(tip[0], tip[1], 0.002 + 0.02 * lift)); hold.copy(LEAN); } else { nib.copy(REST); hold.copy(FLAT); }
    const k = tip && stick.position.distanceToSquared(nib) < 0.3 ? 1 : 1 - Math.exp(-dt * (tip ? 14 : 5)); stick.quaternion.slerp(hold, tip ? 1 - Math.exp(-dt * 14) : k); stick.position.lerp(nib, k);
    if (specks) {
      if (tipDown && (shed += dt) > 0.05) { shed = 0; const m = motes[next]; m.t = 0; m.v = 0.02; dp[next * 3] = nib.x - 0.004; dp[next * 3 + 1] = nib.y - 0.004; dp[next * 3 + 2] = nib.z + ((next * 0.618) % 1 - 0.5) * 0.02; next = (next + 1) % M; }
      let any = false; motes.forEach((m, i) => { if (m.t > 0.7) { da[i] = 0; return; } any = true; m.t += dt; m.v += dt * 0.5; dp[i * 3 + 1] -= m.v * dt; dp[i * 3] -= 0.02 * dt; da[i] = 0.8 * Math.max(0, 1 - m.t / 0.7); }); specks.visible = any; if (any) { specks.geometry.attributes.position.needsUpdate = true; specks.geometry.attributes.aK.needsUpdate = true; }
    }
    // light: up in two seconds for a lesson, and the dust in the sun steps back so that one can read
    uLesson.value += ((lesson ? 1.6 : 0.35) - uLesson.value) * (1 - Math.exp(-dt * 2)); glow.material.color.setRGB(1.0, 0.78, 0.52).multiplyScalar(0.18 + 0.36 * uLesson.value);
    if (dust) { dusty += ((lesson ? 0.3 : 1) - dusty) * (1 - Math.exp(-dt * (lesson ? 2 : 1.4))); dust.value.copy(dust0).multiplyScalar(dusty); }
  }
  /** Its two pictures lie in the chip's memory before the veil lifts.  Its shaders are the engine's to compile, with the rest of the scene and into the
   *  buffer it really draws to: renderer.compile() here made every shader of the room a second time, for the screen itself, and the room opened later by half. */
  function warm(engine) { renderer = engine.renderer; renderer.initTexture(map); renderer.initTexture(rmap); renderer.copyTextureToTexture((px.image.data.set(x.getImageData(0, 0, N, N).data), px), map, null, P.set(0, 0)); }

  return { map, uLesson, fixed: [board, rod], loose: [stick, glow, rail, edge, ...(specks ? [specks] : [])], surface, update, warm, follow(u) { dust = u; dust0 = u.value.clone(); },
    // The sun's three windows lie across the slate: lovely on an old drawing, and in the way of a lesson.  While one stands there the slate keeps a
    // breath of them, and the wall and the frame keep them whole.  (Here only the sun has been counted; the lamps come after.)
    // The lamp is a tube: of its light every point takes what comes from the nearest place on it.  One lamp in every shader of the room, not three.
    glsl: `float onSlate = P.x > ${(BOARD.x - 0.004).toFixed(4)} && P.x < ${(BOARD.x + 0.004).toFixed(4)} && abs( P.z - ( ${BOARD.z.toFixed(3)} ) ) < ${(BOARD.w / 2 + 0.01).toFixed(3)} && abs( P.y - ${BOARD.y.toFixed(3)} ) < ${(BOARD.h / 2 + 0.01).toFixed(3)} ? mix( 1.0, 0.16, smoothstep( 0.45, 1.45, uLesson ) ) : 1.0;
      reflectedLight.directDiffuse *= onSlate; reflectedLight.directSpecular *= onSlate;
      if ( P.x > 1.5 && ( P.y < 3.34 || P.x > 5.46 ) ) lamp( vec3( 4.45, 3.15, clamp( P.z, ${LAMP[0].toFixed(2)}, ${LAMP[1].toFixed(2)} ) ), vec3( 1.48, 1.32, 1.07 ) * uLesson * ( 1.35 - 0.75 * smoothstep( 3.0, 3.3, P.y ) ), 3.6 );`,
    dispose() { rmap.dispose(); map.dispose(); px.dispose(); surface.tick = null; } };
}
