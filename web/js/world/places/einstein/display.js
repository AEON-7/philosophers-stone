// THE TABLE OF FORMS AND THE PICTURE FRAME, as furniture: where they stand, the light they give, their two stops and where he stands beside them.  Raised only for whoever has the switch
// `study` (room.js asks); everybody else finds the room as it was and loads none of this.  What they show: forms.js, frame.js.  Who may change it, and by which words: ui/study.js.
import { THREE } from '../../../core/engine.js';
import { V, box, merge, place, prep } from './parts.js';
import { createForms, RADIUS } from './forms.js';
import { pictureFrame } from './frame.js';
import { createStudy } from '../../../ui/study.js';

const T = [-4.42, -3.46], TOP = 0.86, MID = TOP + 0.10 + RADIUS, F = [3.18, 1.80, 4.478];

export function display(engine, { q, ctx, wood, brass, gold, dark, lapis, add, walk }) {
  // a turned column on three feet, a round top with a brass edge, and let into it a disc of lapis, over which the body stands
  const lathe = (pts, n = 40) => prep(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n)), g = [], b = [], put = (geo, x, y, z) => { place(geo, [x, y, z]); return geo; }, [x, z] = T;
  g.push(put(lathe([[0, 0.12], [0.085, 0.12], [0.10, 0.17], [0.075, 0.23], [0.045, 0.30], [0.040, 0.52], [0.055, 0.62], [0.085, 0.67], [0.050, 0.71], [0.060, 0.76], [0.20, 0.80], [0.36, 0.815], [0.385, 0.825], [0.390, 0.845], [0.380, TOP], [0.0, TOP]]), x, 0, z));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.4, pts = [[0.05, 0.22], [0.17, 0.17], [0.27, 0.07], [0.36, 0.025]].map(([r, y]) => V(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); g.push(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.022, 8))); const s = prep(new THREE.SphereGeometry(0.030, 14, 10)); b.push(put(s, x + Math.cos(a) * 0.365, 0.030, z + Math.sin(a) * 0.365)); }
  b.push(put(lathe([[0.385, 0.832], [0.394, 0.838], [0.394, 0.850], [0.385, 0.856]], 56), x, 0, z), put(lathe([[0.300, TOP + 0.0004], [0.302, TOP + 0.005], [0.316, TOP + 0.005], [0.318, TOP + 0.0004]], 56), x, 0, z));
  const disc = put(lathe([[0.300, TOP + 0.002], [0.0, TOP + 0.002]], 56), x, 0, z), m = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; return o; }; add(m(merge(g), wood), m(merge(b), brass), m(disc, lapis)); walk.post({ x, z, r: 0.42 });
  const frame = pictureFrame({ q, gold, brass, dark, at: F }); add(...frame.fixed, frame.sheet);

  const forms = createForms(engine, { q, at: [x, MID, z], foot: TOP + 0.004 - MID }), uForm = { value: 0.5 }; let live = null;
  const study = createStudy(ctx, { forms, frame, him: () => live?.figure || null, poses: { forms: { at: [x, MID - 0.13, z], dir: [-0.74, -0.673], w: 0.98, h: 1.22, near: 1.2, far: 3.2, eye: 1.62 }, picture: { at: [F[0], F[1] + 0.03, F[2]], dir: [0, 1], w: 1.64, h: 1.30, near: 1.2, far: 3.3, eye: 1.68, square: true } } });
  return {
    forms, frame, study, loose: forms.group,
    /** Its share of the room's lamps (room.js, lampLight): the body lights its table, the lamp over the frame the wall; each reckoned in its own corner only. */
    uniforms: { uForm }, pars: 'uniform float uForm;', glsl: `if ( P.x < ${(x + 2.6).toFixed(2)} && P.z < ${(z + 2.6).toFixed(2)} ) lamp( vec3( ${x.toFixed(2)}, ${MID.toFixed(2)}, ${z.toFixed(2)} ), vec3( 0.62, 0.66, 0.95 ) * uForm, 2.6 ); if ( P.x > ${(F[0] - 2.4).toFixed(2)} && P.z > ${(F[2] - 2.74).toFixed(2)} ) lamp( vec3( ${F[0].toFixed(2)}, ${(F[1] + 0.62).toFixed(2)}, ${(F[2] - 0.34).toFixed(2)} ), vec3( 1.0, 0.80, 0.52 ) * 0.30, 2.4 );`,
    stops: [
      { id: 'forms', title: 'The Table of Forms', sub: 'a formula one can walk round', kind: 'form', data: study.forms, note: 'What turns here is worked out from the formula beside it, while you look.', at: [x, 1.15, z], size: [0.9, 1.4, 0.9], lift: 0.75, focus: { pos: [-3.28, 1.62, -2.42], look: [x + 0.02, MID - 0.10, z], fov: 48 }, far: 7 },
      { id: 'picture', title: 'The Picture Frame', sub: 'drawings, tables, pictures', kind: 'picture', data: study.frame, note: 'Drawings, tables of numbers and pictures hang here.', at: [F[0], F[1], F[2] - 0.06], size: [1.6, 1.2, 0.3], lift: 0.78, focus: { pos: [3.02, 1.65, 2.62], look: [F[0], F[1] - 0.06, F[2]], fov: 50 }, far: 7 },
    ],
    spots: {
      forms: { at: [-3.42, -3.62], y: 0, look: [-3.2, -1.6], pose: 'stand', title: 'beside the table of forms', why: 'he has something to show there: a formula one can walk round' },
      picture: { at: [2.02, 3.42], y: 0, look: [3.0, 1.9], pose: 'stand', title: 'beside the picture frame', why: 'what hangs there can be read past him' },
    },
    ways: { forms: [[-2.6, -2.4], [-3.3, -2.5]], picture: [[3.0, 2.7]] },
    met(l) { live = l; }, warm() { return forms.warm(); },
    update(t, dt, cam) { forms.update(t, dt, cam); study.tick(t); uForm.value += ((forms.stats.made || forms.form.kind === 'plant' ? 0.34 : 0.1) - uForm.value) * Math.min(1, dt * 1.5); },
    dispose() { study.dispose(); forms.dispose(); frame.dispose(); },
  };
}
