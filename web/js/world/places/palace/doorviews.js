// WHAT LIES BEHIND A DOOR, AS IT REALLY IS: a picture of the half beyond, taken from a step before its own door (web/assets/palace/<beyond>-from-<here>.webp), for the sheet
// that closes the arch (glimpse(), silhouette.js).  The sheet lays the picture on the floor, the walls and the ceiling of a plain box as large as that half, so it moves as a hall does
// when one walks past its door, and the crossing leads into what one has seen.  Until the picture is there, and wherever there is none, the plain likeness of the sheet stays.
// The atelier can display local paintings: use procedural doorways when looking into it.
import { THREE } from '../common.js';

/** How a picture is taken: `back` metres before the sill, `eye` above it, 90 degrees, square; light up to `top` kept as its cube root. */
export const SHOT = { back: 1.5, eye: 1.65, top: 4 };
/** The box of a half as one sees it from a door: [half its width, height, length], metres; a door into a half that is wide open gets a far one. */
const BOX = { heart: [13, 11, 29], hall: [13, 20, 70], moon: [9, 12, 44], banquet: [7.5, 9, 32], gallery: [9, 13, 118], guests: [14, 12, 30], atelier: [11, 8, 26], gowns: [8.5, 8, 19], room: [7, 7.4, 16], loggia: [4, 6, 26], garden: [14, 18, 90], court: [13, 14, 40], roof: [22, 24, 70], approach: [15, 16, 26],
  'heart-from-court': [1.9, 4.4, 17], 'hall-from-moon': [26, 20, 26], 'gallery-from-guests': [40, 13, 18], 'room-from-gowns': [4, 5, 11], 'room-from-court': [1.5, 4.6, 6], 'court-from-heart': [5.6, 13, 15.2], 'court-from-room': [5.6, 13, 15.2], 'court-from-roof': [6, 9, 40] };
/** Where the camera stands when a door is a bad place for it (a mirror, a wall before the sill): { at, out } as in plan.js; near: what lies nearer than that, metres, is left out
 *  (the gilt edge of the arch itself). */
export const FROM = { 'garden-from-loggia': { near: 1.95 }, 'gowns-from-atelier': { at: [0, 0, -3.3], out: [0, 1] }, 'court-from-roof': { at: [12.6, 7.2, -13.2], out: [0, 1] } };
/** The pictures there are. */
export const TAKEN = new Set((`approach-from-court banquet-from-moon city-from-guests court-from-approach court-from-heart court-from-roof court-from-room desert-from-guests
  gallery-from-guests gallery-from-heart garden-from-loggia gowns-from-atelier gowns-from-room guests-from-city guests-from-desert guests-from-gallery guests-from-heart guests-from-rainforest
  guests-from-stars hall-from-heart hall-from-moon heart-from-atelier heart-from-court heart-from-gallery heart-from-guests heart-from-hall heart-from-moon heart-from-roof loggia-from-garden
  loggia-from-room moon-from-banquet moon-from-hall moon-from-heart rainforest-from-guests roof-from-court roof-from-heart room-from-court room-from-gowns room-from-loggia stars-from-guests`).split(/\s+/));

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.userData.shared = true; blank.needsUpdate = true;
/** The uniforms of the picture seen from `here` through the door to `beyond`, for glimpse(); `views` (scene.userData.views) learns how to fetch it and how to let it go. deep: metres between the sill and the sheet. */
export function doorView(here, beyond, views, { deep = 0.29, low = false } = {}) {
  const name = beyond + '-from-' + here, u = { uPic: { value: blank }, uOn: { value: 0 }, uBox: { value: new THREE.Vector4(...(BOX[name] || BOX[beyond] || [12, 12, 30]), deep) } }; if (!TAKEN.has(name)) return { uniforms: u, taken: false };
  let tex = null, wanted = false, busy = null;
  const fetchIt = async () => {
    if (typeof createImageBitmap !== 'function') return;                                             // a test without a page
    try {
      const r = await fetch(new URL('../../../../assets/palace/' + name + '.webp', import.meta.url)); if (!r.ok) throw new Error('HTTP ' + r.status);
      const image = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(low ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' } : {}) }); if (!wanted) { image.close?.(); return; }
      tex = Object.assign(new THREE.Texture(image), { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, anisotropy: 4, needsUpdate: true }); u.uPic.value = tex; u.uOn.value = 1;
    } catch (e) { console.warn('the view into ' + name + ' could not be fetched: ' + (e?.message || e)); }
  };
  const view = { name, load() { wanted = true; return tex ? Promise.resolve() : busy ||= fetchIt().finally(() => { busy = null; }); }, free() { wanted = false; if (!tex) return; u.uPic.value = blank; u.uOn.value = 0; tex.dispose(); tex.image.close?.(); tex = null; } };
  views.push(view); return { uniforms: u, taken: true, view };
}
/** One of these pictures as a painting on a wall, w x h metres, for a frame that waits: `mid`: [x, y] the middle of the cut (0..1 from the left and the top), `cut` its height. */
export function houseView(name, views, w, h, { mid = [0.5, 0.45], cut = 0.8, k = 1 } = {}) {
  const [beyond, here] = name.split('-from-'), { uniforms: u } = doorView(here, beyond, views, { low: true }), cw = cut * w / h;
  const m = new THREE.ShaderMaterial({ fog: false, uniforms: { uPic: u.uPic, uOn: u.uOn, uCut: { value: new THREE.Vector4(mid[0] - cw / 2, mid[1] + cut / 2, cw, -cut) }, uTone: { value: k } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D uPic; uniform float uOn, uTone; uniform vec4 uCut; varying vec2 vUv; void main(){ if ( uOn < 0.5 ) discard; vec3 s = texture2D( uPic, uCut.xy + vUv * uCut.zw ).rgb; vec2 e = min( vUv, 1.0 - vUv ); gl_FragColor = vec4( s * s * s * ${SHOT.top.toFixed(1)} * uTone * ( 0.78 + 0.22 * smoothstep( 0.0, 0.10, min( e.x, e.y ) ) ) * ( 0.86 + 0.24 * vUv.y ), 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.userData.soft = o.userData.noAir = o.userData.noAO = true; o.name = 'view-' + name; return o;
}
export const VIEW_GLSL = /* glsl */`uniform sampler2D uPic; uniform float uOn; uniform vec4 uBox;
      vec3 beyond( vec3 o, vec3 d ){ d.x = d.x >= 0.0 ? max( d.x, 1e-4 ) : min( d.x, -1e-4 ); d.y = d.y >= 0.0 ? max( d.y, 1e-4 ) : min( d.y, -1e-4 ); vec3 q = vec3( o.xy, 0.0 );
        float t = min( ( sign( d.x ) * uBox.x - q.x ) / d.x, min( ( ( d.y > 0.0 ? uBox.y : 0.0 ) - q.y ) / d.y, uBox.z / - d.z ) ); vec3 p = q + d * max( t, 0.0 );
        vec2 u = vec2( p.x, p.y - ${SHOT.eye.toFixed(2)} ) / ( max( uBox.w - p.z, 0.20 ) + ${SHOT.back.toFixed(2)} ); vec3 s = texture2D( uPic, vec2( 0.5 + 0.5 * u.x, 0.5 - 0.5 * u.y ) ).rgb; return s * s * s * ${SHOT.top.toFixed(1)}; }`;
