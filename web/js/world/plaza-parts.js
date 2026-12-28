// Plaza parts: the pieces the Hall of Temples needs beyond the kit, written as parametric builders
// (Part contract where they are architecture) plus the helpers that keep a city of many temples cheap:
// per-material merging of static geometry, instanced accents and one points cloud for every halo.
import { THREE } from '../core/engine.js';
import { Profile, lathe, merge, place, prep, box, cyl, groundOcc, setWeather, TAU } from '../core/geo.js';
import { softDisc } from '../core/textures.js';
import { mulberry32 } from '../core/geo.js';

// ---------------------------------------------------------------------------------------------
// Merging
// ---------------------------------------------------------------------------------------------
/**
 * Bake every static kit mesh under `root` into one mesh per material (world transforms applied).
 * Everything that cannot merge (sprites, shader effects, points, lights, instanced meshes) is moved
 * into the result unchanged, keeping its world transform.  Returns a Group.
 */
export function consolidate(root, { shadows = true, name = 'merged' } = {}) {
  root.updateMatrixWorld(true);
  const groups = new Map(), loose = [];
  root.traverse(o => {
    if (o === root) return;
    const m = o.material;
    const mergeable = o.isMesh && !o.isInstancedMesh && m && !Array.isArray(m) && m.userData && m.userData.ld && !o.userData.noMerge;
    if (mergeable) {
      let g = groups.get(m); if (!g) groups.set(m, g = { geos: [], cast: false });
      const geo = prep(o.geometry.clone()).applyMatrix4(o.matrixWorld);
      g.geos.push(geo); g.cast = g.cast || o.castShadow;
      return;
    }
    if (o.isMesh || o.isSprite || o.isPoints || o.isLight || o.isLine) {
      // only the top-most loose object of a branch (its children travel with it)
      let p = o.parent, inLoose = false;
      while (p && p !== root) { if (loose.includes(p)) { inLoose = true; break; } p = p.parent; }
      if (!inLoose) loose.push(o);
    }
  });
  const out = new THREE.Group(); out.name = name;
  for (const [mat, g] of groups) {
    const geo = merge(g.geos);
    if (!geo) continue;
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = shadows && g.cast; mesh.receiveShadow = shadows;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    out.add(mesh);
  }
  for (const o of loose) out.attach(o);
  out.updateMatrixWorld(true);
  return out;
}

/** Instance every mesh of a Part at the given matrices (rows of props, groves). */
export function instancePart(p, matrices, shadows, { cast = true } = {}) {
  const grp = new THREE.Group();
  if (!matrices.length) return grp;
  p.object.updateMatrixWorld(true);
  p.object.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m.clone().multiply(o.matrixWorld)));
    im.castShadow = shadows && cast; im.receiveShadow = shadows; im.computeBoundingSphere();
    grp.add(im);
  });
  return grp;
}

/**
 * instancePart split into spatial chunks (one InstancedMesh set per chunk) so each chunk gets a tight
 * bounding sphere and is frustum-culled on its own: rows of trees or lanterns that ring the whole plaza
 * otherwise always draw in full, in the main pass and in the water mirror.  key(x, z) → chunk id.
 */
export function instanceChunks(p, matrices, shadows, key, opts) {
  const by = new Map();
  for (const m of matrices) { const k = key(m.elements[12], m.elements[14]); let a = by.get(k); if (!a) by.set(k, a = []); a.push(m); }
  const grp = new THREE.Group();
  for (const list of by.values()) grp.add(instancePart(p, list, shadows, opts));
  return grp;
}
/** Chunk key by polar sector around the origin (n sectors, boundaries turned by `phase`), optionally split into an inner and an outer band at rSplit. */
export const polarKey = (n, rSplit = 0, phase = 0) => (x, z) => {
  const k = Math.floor(((Math.atan2(z, x) + Math.PI - phase) % TAU + TAU) % TAU / (TAU / n)) % n;
  return rSplit && Math.hypot(x, z) > rSplit ? k + n : k;
};

export const mat4At = (x, y, z, rotY = 0, s = 1, sy = s) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(s, sy, s));

/** rotation.y that turns a Part's local +Z toward the origin from a point at polar angle `a`. */
export const faceCentre = a => Math.atan2(-Math.cos(a), -Math.sin(a));
/** rotation.y that lays a Part's local +Z along the outward ray at angle `a`. */
export const alongRay = a => Math.atan2(Math.cos(a), Math.sin(a));

// ---------------------------------------------------------------------------------------------
// Halos: every crown light, lantern and beacon glow in one additive points cloud (one draw call).
// ---------------------------------------------------------------------------------------------
let haloDisc = null;
export function createHalos(max) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  g.setDrawRange(0, 0);
  const uScale = { value: 600 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: (haloDisc ||= softDisc(64)) }, uScale },
    vertexShader: /* glsl */`
      attribute float aSize; attribute vec3 color; uniform float uScale; varying vec3 vCol;
      void main(){
        vec4 mv = modelViewMatrix * vec4( position, 1.0 );
        float d = - mv.z;
        gl_PointSize = clamp( aSize * uScale / max( d, 0.1 ), 0.0, 480.0 );
        // never a screen-filling blob up close; a little brighter in the distance so far lights still read
        vCol = color * smoothstep( 1.5, 9.0, d ) * ( 1.0 + 0.6 * smoothstep( 60.0, 220.0, d ) );
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; varying vec3 vCol;
      void main(){ float a = texture2D( uMap, gl_PointCoord ).a; gl_FragColor = vec4( vCol * a * a, 1.0 );
        #include <tonemapping_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false; points.renderOrder = 9; points.userData.noMerge = true;
  let n = 0;
  const c = new THREE.Color();
  return {
    object: points,
    get count() { return n; },
    /** Add a halo; returns its index. */
    add(p, color, s) { const i = n++; if (i >= max) return -1; g.setDrawRange(0, n); this.set(i, p, color, s); return i; },
    set(i, p, color, s) {
      if (i < 0 || i >= max) return;
      if (p) { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; g.attributes.position.needsUpdate = true; }
      if (color !== undefined && color !== null) { c.set(color); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; g.attributes.color.needsUpdate = true; }
      if (s !== undefined) { size[i] = s; g.attributes.aSize.needsUpdate = true; }
    },
    setRGB(i, r, gg, b) { if (i < 0 || i >= max) return; col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b; g.attributes.color.needsUpdate = true; },
    update(camera, renderer, height) {
      const h = height || renderer.domElement.height || 900;       // pass engine.renderHeight: the world may render below canvas size
      uScale.value = h * 0.5 / Math.tan(THREE.MathUtils.degToRad((camera.fov || 60) / 2));
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Dream plume: a soft luminous column of rising aurora rays over a dreaming persona's temple.
// A flared open cylinder drawn from both sides; brightness follows the facing of the surface, so the
// column reads as a glowing volume (bright core, soft rim) rather than a tube with two lit edges.
// ---------------------------------------------------------------------------------------------
export function dreamPlume({ r0 = 6, r1 = 15, height = 70 } = {}) {
  const geo = new THREE.CylinderGeometry(r1, r0, height, 64, 12, true); geo.translate(0, height / 2, 0);
  const uniforms = { uTime: { value: 0 }, uI: { value: 0 }, uCol: { value: new THREE.Color(0.4, 0.9, 1.0) } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying float vFace;
      void main(){ vUv = uv;
        vec4 w = modelMatrix * vec4( position, 1.0 );
        vec3 n = normalize( mat3( modelMatrix ) * vec3( normal.x, 0.0, normal.z ) );
        vec3 v = normalize( vec3( cameraPosition.x - w.x, 0.0, cameraPosition.z - w.z ) );
        vFace = abs( dot( n, v ) );
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uI; uniform vec3 uCol; varying vec2 vUv; varying float vFace;
      float hash( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float vnoise( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main(){
        float x = vUv.x * 24.0;
        // fine vertical rays that drift upward, gathered into slowly wandering curtains
        float rays = vnoise( vec2( x * 1.7, vUv.y * 1.2 - uTime * 0.22 ) ) * 0.6 + vnoise( vec2( x * 4.3, vUv.y * 2.5 - uTime * 0.5 ) ) * 0.4;
        float cur = smoothstep( 0.25, 0.85, vnoise( vec2( x * 0.35 + uTime * 0.03, vUv.y * 0.6 - uTime * 0.05 ) ) );
        float f = clamp( vFace, 0.0, 1.0 ), body = f * sqrt( f );          // ~ f^1.5 (pow(0, y) is NaN on some drivers)
        float fade = smoothstep( 0.0, 0.12, vUv.y ) * ( 1.0 - smoothstep( 0.45, 1.0, vUv.y ) );
        vec3 col = mix( uCol, vec3( 0.62, 0.36, 1.0 ), smoothstep( 0.2, 0.9, vUv.y ) );
        float a = ( 0.25 + 0.75 * rays ) * ( 0.35 + 0.65 * cur ) * body * fade * uI * 0.32;
        gl_FragColor = vec4( col * a, 1.0 );
        #include <tonemapping_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 7; m.userData.noMerge = true;
  m.userData.update = t => { uniforms.uTime.value = t; };
  m.userData.setIntensity = k => { uniforms.uI.value = k; m.visible = k > 0.001; };
  m.userData.setColor = c => { uniforms.uCol.value.copy(c); };
  m.visible = false;
  return m;
}

// ---------------------------------------------------------------------------------------------
// Instanced accents: door veils and banners in each persona's hue (one draw call each).
// ---------------------------------------------------------------------------------------------
/** Luminous door veils.  items: [{ matrix, color }] where the matrix places a unit (1 x 1) sheet standing on y=0. */
export function doorVeils(items, F) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  const time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vCol; varying vec3 vW;
      void main(){ vUv = uv; vCol = vec3( 1.0 );
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor.rgb;
        #endif
        vec4 w = modelMatrix * instanceMatrix * vec4( position, 1.0 ); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec2 vUv; varying vec3 vCol; varying vec3 vW;
      float hash( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float vnoise( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main(){
        float n = vnoise( vec2( vUv.x * 5.0 + vW.x * 0.3, vUv.y * 2.5 - uTime * 0.35 ) ) * 0.6 + vnoise( vec2( vUv.x * 13.0, vUv.y * 6.0 - uTime * 0.8 ) ) * 0.4;
        float edge = smoothstep( 0.0, 0.18, vUv.x ) * smoothstep( 1.0, 0.82, vUv.x ) * smoothstep( 1.0, 0.7, vUv.y );
        float floorGlow = 0.55 + 0.9 * ( 1.0 - vUv.y );
        float a = ( 0.35 + 0.65 * smoothstep( 0.3, 0.85, n ) ) * edge * floorGlow;
        gl_FragColor = vec4( vCol * a * 0.62, 1.0 );
        #include <tonemapping_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const c = new THREE.Color();
  items.forEach((it, i) => { im.setMatrixAt(i, it.matrix); im.setColorAt(i, c.set(it.color)); });
  im.count = items.length; im.renderOrder = 8; im.frustumCulled = false; im.userData.noMerge = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.userData.update = t => { time.value = t; };
  return im;
}

/** Hanging banners (velvet, coloured per instance).  items: [{ matrix, color }]; unit banner 1 wide, 1 tall, hanging below y=0. */
export function banners(items, M, shadows) {
  const W = 1, H = 1, nx = 6, ny = 14;
  const g = new THREE.PlaneGeometry(W, H, nx, ny); g.translate(0, -H / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), t = -y / H;
    // gentle folds that deepen toward the hem, and a shallow swallow-tail at the bottom edge
    const z = Math.sin(x * 9.0 + t * 2.0) * 0.035 * (0.3 + t) + Math.sin(t * 5.0) * 0.02;
    const yy = t > 0.999 ? y + 0.14 * (1 - Math.abs(x) / (W / 2)) : y;
    p.setXYZ(i, x, yy, z);
  }
  g.computeVertexNormals(); prep(g);
  const mat = M.get('velvet', { color: 0xffffff, roughness: 0.82, side: 'double' });
  const im = new THREE.InstancedMesh(g, mat, Math.max(1, items.length));
  const c = new THREE.Color();
  items.forEach((it, i) => { im.setMatrixAt(i, it.matrix); im.setColorAt(i, c.set(it.color)); });
  im.count = items.length; im.castShadow = shadows; im.receiveShadow = shadows; im.userData.noMerge = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere();
  return im;
}

/** Crown orbs: one instanced emissive gem per temple; colours are written by the plaza each frame it changes. */
export function crownOrbs(count) {
  const geo = new THREE.OctahedronGeometry(0.42, 1); geo.scale(1, 1.45, 1);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true, fog: false });
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  im.count = count; im.frustumCulled = false; im.userData.noMerge = true;
  im.setColorAt(0, new THREE.Color(0, 0, 0));
  return im;
}

// ---------------------------------------------------------------------------------------------
// Architecture pieces (Part-like; geometry in local space)
// ---------------------------------------------------------------------------------------------
/** Avenue candelabrum: a travertine pedestal, a slender alabaster shaft and a bronze bowl holding a warm ember glow.
 *  lite (med/low): fewer lathe segments and curve steps, same silhouette.  Returns a Part + lightY (the glow height). */
export function lanternPart(K, M, { lite = false } = {}) {
  const grp = new THREE.Group();
  const ped = K.plinth({ w: 0.56, h: 0.9 });
  grp.add(ped.object);
  const sh = new Profile(0.15, 0.9, lite ? 2 : 3);
  sh.torus(0.1, 0.03).to(0.11, sh.y).up(2.0).to(0.085, sh.y).torus(0.07, 0.03).up(0.05).to(0.12, sh.y).up(0.06).to(0.0, sh.y);
  grp.add(K.mesh(lathe(sh, lite ? 7 : 10), M.get('alabaster', { roughness: 0.4 })));
  const bowl = new Profile(0.0, 3.16, lite ? 2 : 4);
  bowl.to(0.06, 3.16).cavetto(0.1, 0.1).up(0.04).ovolo(0.16, 0.22).up(0.03).out(0.03).up(0.05).to(0.3, bowl.y).to(0.0, bowl.y - 0.08);
  grp.add(K.mesh(lathe(bowl, lite ? 9 : 14), 'bronze'));
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.24, lite ? 7 : 10, 3, 0, TAU, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.6, 0.3).multiplyScalar(2.4) }));
  ember.position.y = 3.36; ember.scale.y = 0.45; ember.updateMatrix(); ember.matrixAutoUpdate = false;
  grp.add(ember);
  return { ...K.part(grp, [{ type: 'circle', x: 0, z: 0, r: 0.42 }]), lightY: 3.62 };
}

/** A flush "water mirror" (walkable, 2 cm of still water over dark stone) with a slim travertine border.
 *  Local frame: centred at the origin, length along Z.  Returns { part, water }. */
export function waterMirror(K, M, { w = 10, l = 26, border = 0.45, material } = {}) {
  const grp = new THREE.Group();
  const water = new THREE.Mesh(prep(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, 0.095, 0)), material || M.get('water'));
  water.receiveShadow = true; water.matrixAutoUpdate = false; water.updateMatrix(); water.name = 'water-mirror';
  water.userData.noMerge = true;
  grp.add(water);
  const b = [];
  for (const sx of [-1, 1]) b.push(place(box(border, 0.12, l + 2 * border, { wea: 0.3 }), [sx * (w / 2 + border / 2), 0, 0]));
  for (const sz of [-1, 1]) b.push(place(box(w, 0.12, border, { wea: 0.3 }), [0, 0, sz * (l / 2 + border / 2)]));
  grp.add(K.mesh(merge(b), M.get('travertine', { tint: 0xf2ece2 }), { cast: false }));
  return { part: K.part(grp), water };
}

/** A raised processional way between radii r0..r1 along polar angle a (radial paving, curbs, dark runner). */
export function avenueGeometry({ a, r0, r1, w, runner = 2.4 }) {
  const L = r1 - r0, mid = (r0 + r1) / 2, rot = alongRay(a), cx = Math.cos(a) * mid, cz = Math.sin(a) * mid;
  const pave = place(box(w, 0.06, L, { wea: 0.2 }), [0, 0, 0]); place(pave, [cx, 0, cz], rot);
  const run = runner > 0 ? place(place(box(runner, 0.02, L), [0, 0.06, 0]), [cx, 0, cz], rot) : null;
  const curbs = [];
  for (const sx of [-1, 1]) { const c = box(0.5, 0.2, L, { wea: 0.6, occBottom: 0.3 }); place(c, [sx * (w / 2 + 0.25), 0, 0]); place(c, [cx, 0, cz], rot); curbs.push(c); }
  return { pave, run, curbs };
}

/** Lawn parterre: an annular sector of grass between radii, with a stone curb and a low clipped hedge on its rim. */
export function parterre({ r0, r1, a0, a1, hedge = true }) {
  const lawn = new THREE.RingGeometry(r0 + 0.5, r1 - 0.5, Math.max(8, Math.round((a1 - a0) * r1 / 2)), 2, -a1, a1 - a0);
  lawn.rotateX(-Math.PI / 2); lawn.translate(0, 0.06, 0);
  const segs = Math.max(8, Math.round((a1 - a0) * r1 / 1.5));
  const curb = [];
  for (const R of [r0, r1]) {
    const p = new Profile(R + 0.25, 0, 2); p.up(0.16, 0.3).ovolo(0.05, -0.04).to(R - 0.25, p.y).to(R - 0.25, 0);
    curb.push(lathe(p, segs, { a0, a1, wea: 0.5 }));
  }
  // radial curb ends
  for (const a of [a0, a1]) { const b = box(0.5, 0.21, r1 - r0); place(b, [Math.cos(a) * (r0 + r1) / 2, 0, Math.sin(a) * (r0 + r1) / 2], alongRay(a)); curb.push(b); }
  let hedgeGeo = null;
  if (hedge) {
    const hp = new Profile(r1 - 0.7, 0.05, 3); hp.up(0.55).ovolo(0.1, 0.08).to(r1 - 1.5, 0.72).cyma(0.12, -0.1).to(r1 - 1.62, 0.05);
    hedgeGeo = lathe(hp, segs, { a0: a0 + 1.2 / r1, a1: a1 - 1.2 / r1 });
    groundOcc(hedgeGeo, 0.05, 0.5, 0.5);
  }
  return { lawn: prep(lawn), curb: merge(curb), hedge: hedgeGeo };
}

/** Gate forecourt: a paved disc with a stone ring kerb (local, centred at the origin). */
export function forecourtGeometry(R, gapAt = null, gapHalf = 0.3) {
  const p = new Profile(R + 0.5, 0, 3); p.up(0.14, 0.3).ovolo(0.06, -0.05).to(R, p.y).to(R, 0.0);
  if (gapAt === null) return lathe(p, 96, { wea: 0.6 });
  return lathe(p, 90, { wea: 0.6, a0: gapAt + gapHalf, a1: gapAt + TAU - gapHalf });
}

/**
 * The kit's cypress (K.tree kind 'cypress': same profile, same ripple, same seed) with a chosen mesh density,
 * so med and low can plant a lighter one.  ws × hs = sphere segments (the kit uses 18 × 36).
 */
export function cypressPart(K, { height = 12, seed = 7, ws = 18, hs = 36 } = {}) {
  const rnd = mulberry32(seed), grp = new THREE.Group(), Hh = height;
  grp.add(K.mesh(cyl(0.12, 0.2, 1.5, ws >= 14 ? 8 : 6), 'bark'));
  const g = new THREE.SphereGeometry(1, ws, hs);
  const p = g.attributes.position; const ph = rnd() * 10, ph2 = rnd() * 10;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = Math.acos(Math.max(-1, Math.min(1, -y))) / Math.PI;
    const prof = (0.55 + 0.45 * Math.sin(Math.min(1, t / 0.18) * Math.PI / 2)) * (1 - Math.pow(t, 2.4)) + 0.02;
    const a = Math.atan2(z, x);
    const n = 1 + 0.16 * Math.sin(t * 31 + ph + a * 4) * Math.sin(a * 3 + t * 7 + ph2) + 0.09 * Math.sin(t * 67 + a * 9) + 0.05 * Math.sin(t * 140 + a * 17);
    const rr = Math.hypot(x, z) || 1;
    const R = prof * Hh * 0.072 * n;
    p.setXYZ(i, x / rr * R * Math.min(1, rr * 4), 0.9 + t * Hh, z / rr * R * Math.min(1, rr * 4));
  }
  g.computeVertexNormals(); prep(g, 0, 0);
  const o2 = g.attributes.aOcc; for (let i = 0; i < p.count; i++) o2.setX(i, 0.5 * Math.max(0, 1 - (p.getY(i) - 0.9) / (Hh * 0.35)));
  grp.add(K.mesh(g, 'foliage'));
  return K.part(grp, [{ type: 'circle', x: 0, z: 0, r: 0.6 }]);
}

/** Cheap distant trees for the groves beyond the bounds (fog turns them into silhouettes). */
export function farTrees(K) {
  const cp = new Profile(0.0, 0.0, 2);
  [[0.16, 0.0], [0.2, 0.9], [0.62, 1.5], [0.98, 3.2], [1.0, 5.2], [0.84, 8.0], [0.5, 10.8], [0.14, 12.8], [0.0, 13.4]].forEach(([r, y]) => cp._push(r, y, 0, false));
  const cg = lathe(cp, 7); groundOcc(cg, 0, 4, 0.4);
  const cypress = K.part(K.mesh(cg, 'foliage'));
  // mid distance: a little rounder, with a faint bulge rhythm so it does not read as a cone
  const mp = new Profile(0.0, 0.0, 2);
  [[0.14, 0.0], [0.18, 0.9], [0.5, 1.2], [0.86, 2.2], [1.02, 3.6], [0.96, 4.6], [1.0, 5.8], [0.9, 7.2], [0.86, 8.2], [0.66, 9.8], [0.48, 11.0], [0.24, 12.4], [0.08, 13.2], [0.0, 13.5]].forEach(([r, y]) => mp._push(r, y, 0, false));
  const mg = lathe(mp, 11); groundOcc(mg, 0, 4, 0.45);
  const p2 = mg.attributes.position;
  for (let i = 0; i < p2.count; i++) { const x = p2.getX(i), y = p2.getY(i), z = p2.getZ(i), a = Math.atan2(z, x); const k = 1 + 0.08 * Math.sin(a * 3 + y * 1.7) + 0.05 * Math.sin(y * 4.1 + a * 5); p2.setXYZ(i, x * k, y, z * k); }
  mg.computeVertexNormals();
  const cypressMid = K.part(K.mesh(mg, 'foliage'));
  const blobs = [];
  for (const [x, y, z, r] of [[0, 3.6, 0, 1.6], [1.1, 3.1, 0.4, 1.2], [-0.9, 3.3, -0.5, 1.25]]) { const b = new THREE.IcosahedronGeometry(r, 0); b.scale(1, 0.72, 1); b.translate(x, y, z); blobs.push(prep(b)); }
  const og = new THREE.Group();
  og.add(K.mesh(merge(blobs), 'foliage')); og.add(K.mesh(cyl(0.12, 0.22, 2.6, 5), 'bark'));
  return { cypress, cypressMid, olive: K.part(og) };
}

/** A low stepped platform (crepidoma) under a gate: geometry + local ground.  Local, centred, top at steps*rise. */
export function steppedPlatform(w, d, steps = 3, rise = 0.22, run = 0.55) {
  const geos = [];
  for (let k = 0; k < steps; k++) { const e = (steps - 1 - k) * run; geos.push(box(w + 2 * e, rise, d + 2 * e, { occBottom: k === 0 ? 0.35 : 0.12, wea: 0.6 }).translate(0, k * rise, 0)); }
  const ground = (x, z) => {
    const dd = Math.max(Math.abs(x) - w / 2, Math.abs(z) - d / 2);
    if (dd <= 0) return steps * rise;
    const outer = Math.floor(dd / run);
    return outer >= steps ? undefined : (steps - 1 - outer) * rise;
  };
  return { geo: merge(geos), ground, top: steps * rise };
}
