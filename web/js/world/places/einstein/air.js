// Sun in a dusty room, worked out exactly instead of stepped through: every window sends in one straight prism of light; the sight line is cut with
// it, and the few samples it needs all lie inside the prism.  So the shafts are smooth, have an edge, and the air between them is quite dark.
import { THREE } from '../../../core/engine.js';
import { createMirror } from '../common.js';
import { sheetMirror, leaningLight } from '../tesla-air.js';

/** sun: direction toward it; wall: x of the west wall; panes: [z0, z1, y0, y1] at the wall; box: the room [x0, y0, z0, x1, y1, z1].  Every shaft is a body of its
 *  own in the room, a leaning box round its light: a column, a lamp or a person before it covers it, and one can walk round it and stand in it. */
export function shafts(S, { sun, wall, panes, k = 0.2, color = 0xffb060, box, steps = 10 }) {
  const s = sun.clone().normalize(), f = v => v.toFixed(4), sz = s.z / -s.x, sy = s.y / -s.x, pos = [], pane = [], idx = [], b = new THREE.BoxGeometry(1, 1, 1), p = b.attributes.position, wide = 0.15;
  panes.forEach(([z0, z1, y0, y1], n) => { for (let i = 0; i < p.count; i++) { const x = p.getX(i) < 0 ? box[0] : box[3], d = x - wall; pos.push(x, (p.getY(i) < 0 ? y0 - wide : y1 + wide) - d * sy, (p.getZ(i) < 0 ? z0 - wide : z1 + wide) - d * sz); pane.push(z0, z1, y0, y1); } for (const i of b.index.array) idx.push(i + n * p.count); }); b.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(pane, 4)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uC: { value: new THREE.Color(color).multiplyScalar(k) } },
    vertexShader: 'attribute vec4 aW; flat varying vec4 vW; varying vec3 vP; void main(){ vW = aW; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uC; flat varying vec4 vW; varying vec3 vP;
      vec2 cut( float o, float d, float a, float b ){ d = abs( d ) < 1e-5 ? 1e-5 : d; float u = ( a - o ) / d, v = ( b - o ) / d; return vec2( min( u, v ), max( u, v ) ); }
      vec2 both( vec2 a, vec2 b ){ return vec2( max( a.x, b.x ), min( a.y, b.y ) ); }
      void main(){ vec3 o = cameraPosition, d = normalize( vP - o ); vec4 w = vW;
        float qx = o.z + ( o.x - ${f(wall)} ) * ${f(sz)}, qy = o.y + ( o.x - ${f(wall)} ) * ${f(sy)}, dx = d.z + d.x * ${f(sz)}, dy = d.y + d.x * ${f(sy)};
        bool inside = o.x > ${f(box[0])} && o.x < ${f(box[3])} && qx > w.x - ${f(wide)} && qx < w.y + ${f(wide)} && qy > w.z - ${f(wide)} && qy < w.w + ${f(wide)}; if ( inside == gl_FrontFacing ) discard;
        vec2 r = both( vec2( 0.12, 60.0 ), both( cut( o.x, d.x, ${f(box[0])}, ${f(box[3])} ), both( cut( qx, dx, w.x - 0.07, w.y + 0.07 ), cut( qy, dy, w.z - 0.07, w.w + 0.07 ) ) ) ); if ( r.y <= r.x ) discard; float sum = 0.0, len = r.y - r.x;
        for ( float i = 0.0; i < ${steps}.0; i++ ) { float t = r.x + ( i + 0.5 ) / ${steps}.0 * len; vec3 p = o + d * t; float x = qx + dx * t, y = qy + dy * t, e = 0.02 + 0.005 * ( p.x - ${f(wall)} );
          float a = smoothstep( w.x - e, w.x + e, x ) * smoothstep( w.y + e, w.y - e, x ) * smoothstep( w.z - e, w.z + e, y ) * smoothstep( w.w + e, w.w - e, y ); a *= 1.0 - 0.55 * smoothstep( 0.03 + e * 0.6, 0.0, abs( x - 0.5 * ( w.x + w.y ) ) );
          float n = ${steps > 5 ? 'texture( uNoiseA, vec2( p.x * 0.07 + p.z * 0.05, y * 0.30 ) + uTime * 0.002 ).r * 0.55 + texture( uNoiseA, vec2( p.x * 0.21, y * 0.55 + p.z * 0.2 ) - uTime * 0.003 ).g * 0.45' : 'dot( texture( uNoiseA, vec2( p.x * 0.10 + p.z * 0.07, y * 0.36 ) + uTime * 0.002 ).rg, vec2( 0.55, 0.45 ) )'}; sum += a * ( 0.62 + 0.70 * smoothstep( 0.32, 0.68, n ) ) * mix( 1.15, 0.62, clamp( ( p.x - ${f(wall)} ) / 11.0, 0.0, 1.0 ) ) * smoothstep( 0.0, 1.4, t ); }
        sum *= mix( 1.0, 0.42, smoothstep( 0.0, 0.80, dot( d, vec3( ${f(s.x)}, ${f(s.y)}, ${f(s.z)} ) ) ) );      // whoever looks up the shafts to their windows sees three rays, not one haze
        gl_FragColor = vec4( uC * sum / ${steps}.0 * len, 1.0 );
        #include <tonemapping_fragment>
      }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 12; return o;
}

/** The river of stars, finer than the sky's own: thousands of small suns that thin out to the sides, a warm heart, dark lanes that branch.  A shell
 *  of light added over the sky.  normal: pole of the band; heart: direction of its bright middle. */
export function starRiver(S, { normal = [0.8, 0.42, 0.1], heart = [0, 0.6, -0.8], k = 1, radius = 7000, low = 0.06, high = 0.42 } = {}) {
  const N = new THREE.Vector3(...normal).normalize(), H = new THREE.Vector3(...heart), X = H.clone().addScaledVector(N, -H.dot(N)).normalize(), Y = N.clone().cross(X);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uNoiseA: S.uniforms.uNoiseA, uN: { value: N }, uX: { value: X }, uY: { value: Y }, uK: { value: k } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4( cameraPosition + position, 1.0 ); gl_Position = p; }',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseA; uniform vec3 uN, uX, uY; uniform float uK; varying vec3 vD;
      float h( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
      float n4( vec2 p ){ return texture( uNoiseA, p ).r * 0.5 + texture( uNoiseA, p * 2.3 + 0.31 ).g * 0.27 + texture( uNoiseA, p * 5.1 + 0.17 ).r * 0.15 + texture( uNoiseA, p * 11.0 ).g * 0.08; }
      float grains( vec2 g, float keep, float size ){ vec2 i = floor( g ), f = fract( g ) - 0.5, o = 0.6 * ( vec2( h( i ), h( i + 17.3 ) ) - 0.5 ); float px = max( fwidth( g.x ), fwidth( g.y ) ), s = max( size, px * 0.75 ), b = h( i + 5.7 ); return step( 1.0 - keep, h( i + 3.1 ) ) * ( 0.15 + b * b * b * 2.0 ) * exp( - dot( f - o, f - o ) / ( s * s ) ) * min( 1.0, size * size / ( s * s ) * 4.0 ); }
      void main(){ vec3 d = normalize( vD ); float g = dot( d, uN ), a = atan( dot( d, uY ), dot( d, uX ) ); vec2 q = vec2( a, g ); float bend = ( n4( vec2( a * 0.10, 0.3 ) ) - 0.5 ) * 0.10, gg = g + bend, mid = exp( - a * a * 1.3 );
        float wide = 0.085 + 0.07 * mid, body = exp( - gg * gg / ( wide * wide ) ), cloud = n4( q * vec2( 0.22, 0.42 ) );
        float lane = smoothstep( 0.50, 0.62, n4( q * vec2( 0.17, 0.55 ) + 0.43 ) + 0.16 * exp( - gg * gg * 900.0 ) ) * exp( - gg * gg * 110.0 ), fine = smoothstep( 0.52, 0.66, n4( q * vec2( 0.55, 0.9 ) + 0.77 ) ) * 0.55;
        float glow = body * ( 0.25 + 1.5 * smoothstep( 0.36, 0.68, cloud ) ) * ( 1.0 - 0.92 * lane ) * ( 1.0 - fine ); vec3 col = mix( vec3( 0.30, 0.42, 0.95 ), vec3( 1.0, 0.66, 0.42 ), clamp( mid * exp( - gg * gg * 130.0 ) + 0.35 * ( cloud - 0.45 ), 0.0, 1.0 ) ); col += vec3( 0.75, 0.18, 0.40 ) * smoothstep( 0.63, 0.74, n4( q * vec2( 0.8, 1.1 ) + 0.11 ) ) * 0.8;
        float dens = clamp( body * 1.1 * ( 1.0 - 0.8 * lane ), 0.0, 1.0 ), st = grains( q * 240.0, 0.03 + 0.20 * dens, 0.10 ) * 0.36 + grains( q * 520.0 + 9.0, 0.40 * dens, 0.16 ) * 0.17;
        float vis = smoothstep( ${low.toFixed(3)}, ${high.toFixed(3)}, d.y ); gl_FragColor = vec4( uK * vis * ( col * glow * 0.17 + mix( vec3( 0.75, 0.85, 1.0 ), vec3( 1.0, 0.85, 0.68 ), h( floor( q * 240.0 ) + 2.2 ) ) * st * ( 0.25 + 0.75 * dens ) ), 1.0 );
        #include <tonemapping_fragment>
      }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), m); o.frustumCulled = false; o.renderOrder = -800; return o;
}

/** For lampLight at the low tier: `fill( at, colour, reach )` is a lamp that only fills a wall with light and leaves no highlight; it costs a fraction of `lamp`. */
export const FILL = `
            #define fill( at, col, reach ) { vec3 dv = ( at ) - P; float d2 = dot( dv, dv ), k2 = d2 / ( ( reach ) * ( reach ) ), fo = clamp( 1.0 - k2 * k2, 0.0, 1.0 ); reflectedLight.directDiffuse += ( col ) * ( fo * fo * max( 0.0, dot( geometryNormal, ( viewMatrix * vec4( dv, 0.0 ) ).xyz ) ) / ( max( d2, 0.05 ) * sqrt( d2 + 1e-4 ) ) ) * BRDF_Lambert( material.diffuseColor ); }
`;

/** Evening mist lying on a lake: a few upright sheets, thick at the water, thinning upward, torn by noise. */
export function lakeMist(S, { y, sheets, wide = 5000, high = 90, color = 0x6f86d8, k = 0.3 } = {}) {
  const g = new THREE.Group(); sheets.forEach(([z, h = high, a = 1], i) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uC: { value: new THREE.Color(color) }, uK: { value: new THREE.Vector2(k * a, i * 0.37) } },
    vertexShader: 'varying vec2 vU; varying float vX; void main(){ vU = uv; vX = position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uC; uniform vec2 uK; varying vec2 vU; varying float vX; void main(){ float n = texture( uNoiseA, vec2( vX * 0.00042 + uK.y + uTime * 0.0004, vU.y * 0.10 + uK.y ) ).r * 0.6 + texture( uNoiseA, vec2( vX * 0.0016 - uTime * 0.0006, vU.y * 0.3 + uK.y ) ).g * 0.4, top = 0.25 + 1.3 * smoothstep( 0.30, 0.70, n ), a = exp( - vU.y * 3.2 / top ) * smoothstep( 1.0, 0.6, vU.y ) * smoothstep( 0.0, 0.03, vU.y ); gl_FragColor = vec4( uC, clamp( a * uK.x, 0.0, 1.0 ) );\n#include <tonemapping_fragment>\n}' });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(wide, h).translate(0, h / 2, 0), m); o.position.set(0, y, z); o.renderOrder = 3 + i; o.frustumCulled = false; g.add(o); }); return g;
}

/** Stars lie in a lake as faint points, not as flakes: every bright speck in the mirrored picture is drawn in to its darkest neighbour; peaks, glow and beam stay. */
function calm(water) {
  const m = water.material, a = 'textureLod( uMirrorTex, uv, 0.0 ).rgb'; if (!m.fragmentShader.includes(a)) return;
  m.fragmentShader = m.fragmentShader.replace(a, 'still( uv )').replace('void main(){', `vec3 still( vec2 uv ){ vec2 e = 2.3 / vec2( textureSize( uMirrorTex, 0 ) ); vec3 a = textureLod( uMirrorTex, uv, 0.0 ).rgb, m = min( min( textureLod( uMirrorTex, uv + vec2( e.x, 0.0 ), 0.0 ).rgb, textureLod( uMirrorTex, uv - vec2( e.x, 0.0 ), 0.0 ).rgb ), min( textureLod( uMirrorTex, uv + vec2( 0.0, e.y ), 0.0 ).rgb, textureLod( uMirrorTex, uv - vec2( 0.0, e.y ), 0.0 ).rgb ) ); return mix( min( a, m ), a, 0.09 ); }
      void main(){`);
}
/** The beam of the tower: tesla-air's leaning light, ended by the stone it falls past.  A sight line that meets the tower stops there, so that nothing shines through the wall.
 *  tower: { at: [x, z], turn, blocks: [[half width, y0, y1], ...] } */
export function towerBeam(M, { tower, ...o }) {
  const b = leaningLight(M, o), m = b.material, f = v => v.toFixed(4), a = 'if ( t1 <= t0 ) discard;', c = Math.cos(tower.turn), s = Math.sin(tower.turn); if (!m.fragmentShader.includes(a)) throw new Error('towerBeam: the leaning light has changed');
  m.fragmentShader = m.fragmentShader.replace(a, `{ vec3 w = ( uMM * vec4( ro, 1.0 ) ).xyz - vec3( ${f(tower.at[0])}, 0.0, ${f(tower.at[1])} ), e = ( uMM * vec4( rd, 0.0 ) ).xyz; w = vec3( w.x * ${f(c)} - w.z * ${f(s)}, w.y, w.x * ${f(s)} + w.z * ${f(c)} ); e = vec3( e.x * ${f(c)} - e.z * ${f(s)}, e.y, e.x * ${f(s)} + e.z * ${f(c)} ); e = mix( e, vec3( 1e-5 ), lessThan( abs( e ), vec3( 1e-5 ) ) );
          ${tower.blocks.map(([h, y0, y1]) => `{ vec3 u = ( vec3( ${f(-h)}, ${f(y0)}, ${f(-h)} ) - w ) / e, v = ( vec3( ${f(h)}, ${f(y1)}, ${f(h)} ) - w ) / e, n = min( u, v ), x = max( u, v ); float near = max( n.x, max( n.y, n.z ) ), far = min( x.x, min( x.y, x.z ) ); if ( near < far && far > 0.0 ) t1 = min( t1, max( near, 0.0 ) ); }`).join('\n          ')} }
        ${a}`); return b;
}
/** The light in a door: it stands in the opening like morning mist, brightest at its heart, gone soft at the stone; two slow drifts, no grain, and nothing shows through.  Origin: the middle of the sill. */
export function doorLight(M, { w, h, heart, rim, k = 1 }) {
  const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 24), new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: { value: M.noise.A }, uTime: M.uniforms.uTime, uH: { value: new THREE.Color(heart) }, uR: { value: new THREE.Color(rim) }, uS: { value: new THREE.Vector3(r, h, k) } },
    vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uH, uR, uS; varying vec2 vQ;
      void main(){ float top = uS.y - uS.x, d = uS.x - ( vQ.y > top ? length( vQ - vec2( 0.0, top ) ) : abs( vQ.x ) ), e = smoothstep( 0.0, uS.x * 0.95, d );
        float a = textureLod( uNoiseA, vQ * vec2( 0.050, 0.022 ) + vec2( 0.13, 0.31 - uTime * 0.0016 ), 3.0 ).r, b = textureLod( uNoiseA, vQ * vec2( 0.085, 0.034 ) + vec2( 0.61 + uTime * 0.0011, 0.07 ), 3.0 ).g;
        float g = e * mix( 1.0, 0.62, smoothstep( uS.y * 0.25, uS.y, vQ.y ) ) * mix( 0.72, 1.0, smoothstep( 0.0, 0.7, vQ.y ) );
        gl_FragColor = vec4( mix( uR * 0.55, uH, clamp( g + 0.22 * ( a + b - 1.0 ), 0.0, 1.0 ) ) * ( 0.55 + 0.60 * g ) * uS.z, 1.0 );
        #include <tonemapping_fragment>
      }` })); m.userData.soft = true; return m;
}
/** A glow that sits in the middle of its lamp: only its depth is brought `d` metres toward the eye, so that the glass round it does not hide it. */
export function inLamp(points, d = 0.25) {
  const m = points.material, a = 'gl_Position = projectionMatrix * v;'; if (!m.vertexShader.includes(a)) throw new Error('inLamp: the sparks have changed');
  m.vertexShader = m.vertexShader.replace(a, `gl_Position = projectionMatrix * v; { vec4 q = projectionMatrix * vec4( v.xyz * ( 1.0 - ${d.toFixed(3)} / max( length( v.xyz ), 0.5 ) ), 1.0 ); gl_Position.z = q.z / q.w * gl_Position.w; }`); return points;
}
/** Low tier: the small mirror of the lake holds sky and peaks only.  The quay with its rail, the tower, the gables and the slope behind are laid into the water by arithmetic, or the wall would float over stars. */
export function townInWater(water, { quay, tower, south, east, west }) {
  const m = water.material, a = '#include <fog_fragment>', b = 'gl_FragColor = vec4( uCol'; if (!m.fragmentShader.includes(b)) throw new Error('townInWater: the still water has changed'); void a; const f = v => v.toFixed(3);
  const gable = ([z, x0, x1, T, rise]) => `{ vec2 p = at( ${f(z)} ); float c = ${f((x0 + x1) / 2)}, h = ${f((x1 - x0) / 2)}, u = abs( p.x - c ), top = ${f(T)} + ${f(rise)} * ( 1.0 - u / ( h + 0.9 ) ); c = ( 1.0 - smoothstep( h - 0.15, h + 0.15, u ) ) * ( 1.0 - smoothstep( top - 0.3, top + 0.3, p.y ) ); vec2 w = vec2( fract( ( p.x - ${f(x0)} ) / 2.1 ) - 0.5, fract( ( p.y - 3.75 ) / 2.6 ) - 0.5 ); float lit = step( 0.55, fract( sin( dot( floor( vec2( ( p.x - ${f(x0)} ) / 2.1, ( p.y - 3.75 ) / 2.6 ) ), vec2( 12.99, 78.23 ) ) ) * 43758.5 ) ) * ( 1.0 - smoothstep( 0.16, 0.24, abs( w.x ) ) ) * ( 1.0 - smoothstep( 0.20, 0.30, abs( w.y ) ) ) * step( 3.75, p.y ) * step( p.y, ${f(T)} ); r = mix( r, vec3( 0.050, 0.036, 0.040 ) + vec3( 0.9, 0.42, 0.13 ) * lit, c ); }`;
  m.fragmentShader = m.fragmentShader.replace(b, `{ vec3 R = reflect( - v, normalize( vec3( n.x * 0.7, 1.0, n.z * 0.7 ) ) ); if ( R.z > 0.01 && vP.z < ${f(quay)} ) {
          #define at( Z ) ( vP.xy + R.xy * ( ( Z ) - vP.z ) / R.z )
          { vec2 p = at( 80.0 ); float g = ( p.x - 30.0 ) / 52.0, h = 16.0 + 46.0 * exp( - g * g ); r = mix( vec3( 0.012, 0.014, 0.036 ), r, smoothstep( h - 3.0, h + 3.0, p.y ) ); }
          ${gable(south)} ${gable(west)} ${gable(east)}
          { vec2 p = at( ${f(tower[1])} ); r = mix( r, vec3( 0.026, 0.026, 0.034 ), ( 1.0 - smoothstep( 2.95, 3.15, abs( p.x - ${f(tower[0])} ) ) ) * ( 1.0 - smoothstep( 15.3, 15.7, p.y ) ) ); }
          { vec2 p = at( ${f(quay)} ); float px = fwidth( p.y ) + 0.02, y = p.y, bal = mix( 0.5, smoothstep( 0.10, 0.16, abs( fract( p.x / 0.42 ) - 0.5 ) * 0.42 ), 1.0 - smoothstep( 0.10, 0.30, fwidth( p.x ) ) );
            float row = floor( y / 0.42 ), jy = min( fract( y / 0.42 ), 1.0 - fract( y / 0.42 ) ) * 0.42, jx = abs( fract( p.x / 0.95 + 0.5 * mod( row, 2.0 ) ) - 0.5 ) * 0.95, seam = 1.0 - 0.45 * max( 1.0 - smoothstep( 0.0, 0.02 + px, jy ), 1.0 - smoothstep( 0.0, 0.03 + px, jx ) );
            vec3 wall = vec3( 0.060, 0.050, 0.036 ) * seam * ( 0.8 + 0.4 * texture2D( uNoiseA, p * 0.11 ).r ); r = mix( r, vec3( 0.070, 0.064, 0.080 ), ( 1.0 - bal ) * step( 0.16, y ) * step( y, 0.88 ) ); r = mix( r, wall * 1.5, ( smoothstep( 0.88 - px, 0.88 + px, y ) * smoothstep( 1.0 + px, 1.0 - px, y ) ) ); r = mix( r, wall, smoothstep( 0.16 + px, 0.16 - px, y ) ); } } }
        ${b}`);
}
/** The lake's mirror.  Middle and high tier: sheetMirror.  Low tier: a small one of sky and far peaks only, for without it the water is a grey sheet. */
export function lakeMirror(engine, water, y, { low, scale, only, far }) {
  calm(water); if (!low) return sheetMirror(engine, water, y, { scale, only });
  const u = water.material.uniforms, m = createMirror(engine, { uniforms: u }, { y, scale: 0.4, hide: [water], only: far, evenLow: true }), box = new THREE.Box3().setFromObject(water), M = new THREE.Matrix4(), F = new THREE.Frustum(); let turn = 0;      // what it holds lies kilometres away: a picture of the frame before serves as well, so it is drawn every second time
  return { rt: m.rt, warm: (c, s) => { m.warm(c, s); u.uMirrorOn.value = 1; }, render(cam, scene) { cam.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (!F.intersectsBox(box)) { turn = 0; return false; } if (turn++ % 2 === 0) m.render(cam, scene); return true; } };
}
