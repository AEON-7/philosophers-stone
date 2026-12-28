// THE INK: every letter of a hall in one instanced mesh.  The letters come from one picture, drawn once from the page's own faces (Cinzel, Cormorant
// Garamond) and the visitor's own type of equal widths, each kept as the distance to its edge (far.js): sharp from any distance.  Seen from so far that
// a letter is a few points high, a line of words turns into a soft grey bar instead of a shimmer.  Never a picture of a text: what is written is numbers.
import { THREE } from '../../core/engine.js';
import { signedDistance } from './far.js';
import { INK } from './pen.js';

const SIZE = 1024, CELL = 46, EM = 30, PAD = 6, COLS = Math.floor(SIZE / CELL), BASE = 32;
const FACES = { head: '600 EMpx Cinzel, serif', text: '600 EMpx "Cormorant Garamond", serif', mono: '500 EMpx ui-monospace, "DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace' };
const SIGNS = '!"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~·–—‘’“”…°×→▒', LETTERS = 'äöüßéèêàáâíîóôúûçñåøæœÄÖÜÉ';

/** The picture of the letters and their measures.  A sign that is not in it gets a free place when it is first written; when none is free, a small box. */
export async function createLetters() {
  try { await Promise.all([document.fonts.load('600 30px Cinzel', 'Aa'), document.fonts.load('600 30px "Cormorant Garamond"', 'Aa')]); } catch (e) { /* the browser's own faces then */ }
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = CELL; const g = canvas.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(SIZE * SIZE), at = new Map(), a = new Float32Array(CELL * CELL); let free = 0;
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RedFormat); texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = true; texture.colorSpace = THREE.NoColorSpace; texture.unpackAlignment = 1;
  const draw = (face, ch, box) => {
    const slot = free++, cx = slot % COLS, cy = Math.floor(slot / COLS); g.clearRect(0, 0, CELL, CELL); g.font = FACES[face].replace('EM', EM); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; const w = g.measureText(ch).width || EM * 0.5;
    if (box) { g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeRect(PAD + 2, BASE - EM * 0.6, EM * 0.4, EM * 0.6); } else g.fillText(ch, PAD, BASE);
    const im = g.getImageData(0, 0, CELL, CELL).data; for (let i = 0; i < a.length; i++) a[i] = im[i * 4 + 3] / 255; const d = signedDistance(a, CELL, CELL);
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) data[(cy * CELL + y) * SIZE + cx * CELL + x] = Math.max(0, Math.min(255, 128 + d[y * CELL + x] * 21)); texture.needsUpdate = true;
    const W = Math.min(CELL, w + 2 * PAD); return { adv: box ? 0.5 : w / EM, cell: { u: cx * CELL / SIZE, v: cy * CELL / SIZE, du: W / SIZE, dv: CELL / SIZE, x: -PAD / EM, y: BASE / EM, w: W / EM, h: CELL / EM } };
  };
  for (const face of ['text', 'head', 'mono']) for (const ch of SIGNS + (face === 'text' ? LETTERS : '')) at.set(face + ch, draw(face, ch));
  const none = draw('mono', 'x', true), max = COLS * COLS, get = (face, ch) => { const k = face + ch; let e = at.get(k); if (!e) { e = free < max && /\p{L}|\p{N}|\p{P}|\p{S}/u.test(ch) ? draw(face, ch) : none; at.set(k, e); } return e; };
  get('mono', '0');
  return { texture, has: (f, c) => at.has(f + c), advance: (f, c) => (c === ' ' || c === '\u00a0' ? (f === 'mono' ? get('mono', '0').adv : f === 'head' ? 0.30 : 0.22) : get(f, c).adv), cell: (f, c) => get(f, c).cell, get free() { return max - free; }, dispose: () => texture.dispose() };
}

/** The shared lines of the three glass shaders: where a point of pane k lies in the world. */
export const PANES = n => /* glsl */`uniform vec3 uO[${n}]; uniform vec3 uR[${n}]; uniform vec3 uU[${n}];
  vec3 onPane( float k, vec2 p, float lift ){ int i = int( k + 0.5 ); return uO[i] + uR[i] * p.x - uU[i] * p.y + cross( uR[i], uU[i] ) * lift; }
  bool behind( float k ){ int i = int( k + 0.5 ); return dot( cameraPosition - uO[i], cross( uR[i], uU[i] ) ) <= 0.0; }`;                // nobody reads through the back of a pane, the polished floor neither
/** Instanced squares with `fields` of four or fewer numbers each, in one interleaved buffer; the caller writes panes into it. */
export function instanced(max, stride, fields, material, order, name) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  const data = new Float32Array(max * stride), buf = new THREE.InstancedInterleavedBuffer(data, stride, 1).setUsage(THREE.DynamicDrawUsage); let o = 0; for (const [k, n] of fields) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, n, o)); o += n; }
  g.instanceCount = 0; const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.name = name; mesh.matrixAutoUpdate = false; mesh.userData.soft = true;
  /** lists: arrays of numbers, one for each pane, one after the other. */
  mesh.write = lists => { let n = 0; for (const l of lists) { const m = Math.min(l.length, data.length - n); for (let i = 0; i < m; i++) data[n + i] = l[i]; n += m; } buf.clearUpdateRanges(); buf.addUpdateRange(0, n); buf.needsUpdate = true; g.instanceCount = n / stride; return n / stride; };
  return mesh;
}

export function createInk(letters, frames, max) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { ...frames.uniforms, uInk: { value: letters.texture }, uPx: { value: 500 } },
    vertexShader: `${PANES(frames.n)} uniform float uPx; attribute vec4 aA, aB, aC; attribute vec3 aP; varying vec2 vT, vQ; varying vec4 vC; varying float vBar;
      void main(){ vec4 p = projectionMatrix * viewMatrix * vec4( onPane( aP.x, aA.xy + vec2( position.x * aA.z, position.y * aA.w ), 0.010 ), 1.0 ); float px = aP.y * uPx * projectionMatrix[1][1] / max( p.w, 0.05 );
        vBar = 1.0 - smoothstep( 7.4, 7.8, px ); vC = aC; vC.a *= smoothstep( 0.7, 1.6, px ); vT = aB.xy + position.xy * aB.zw; vQ = position.xy; gl_Position = vC.a < 0.004 || behind( aP.x ) ? vec4( 2.0, 2.0, 2.0, 1.0 ) : p; }`,
    fragmentShader: `uniform sampler2D uInk; varying vec2 vT, vQ; varying vec4 vC; varying float vBar;
      void main(){ float d = texture2D( uInk, vT ).r, w = clamp( fwidth( d ) * 0.75, 0.004, 0.25 ), a = smoothstep( 0.49 - w, 0.49 + w, d );
        float bar = smoothstep( 0.20, 0.34, vQ.y ) * ( 1.0 - smoothstep( 0.62, 0.76, vQ.y ) ) * smoothstep( 0.0, 0.2, vQ.x ) * ( 1.0 - smoothstep( 0.8, 1.0, vQ.x ) ) * 0.27; a = mix( a, bar, vBar ) * vC.a; if ( a < 0.01 ) discard;
        gl_FragColor = vec4( vC.rgb, a );
        #include <tonemapping_fragment>
      }` });
  return instanced(max, INK, [['aA', 4], ['aB', 4], ['aC', 4], ['aP', 3]], m, 8, 'glass-ink');
}
