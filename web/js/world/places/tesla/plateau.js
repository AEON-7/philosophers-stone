// The high dry plateau behind the laboratory, seen from the terrace only: dark ground that falls away, flat-topped hills, and a storm a long
// way off whose inside glows slowly.  Three draw calls, painted without the hall's lamps.
import { THREE } from '../common.js';
import { mulberry32 } from '../tesla-parts.js';
import { tree, ribbons, turns } from './storm.js';

export function plateau(engine, st, { moon, q }) {
  const object = new THREE.Group(), N = st.S.uniforms.uNoiseA; object.name = 'plateau';
  // ground: a fan of rings to the north, 10 m to nearly 3 km; its height is drawn from two octaves of a sine lattice, its hills are cut flat
  const hillAt = [[-420, -900, 210, 95], [-760, -1300, 300, 150], [330, -1050, 170, 80], [620, -1500, 340, 170], [60, -2100, 420, 130], [-1500, -2000, 520, 210], [1500, -2300, 600, 190], [980, -760, 130, 60], [-1050, -620, 150, 72]];
  const wob = (x, z) => Math.sin(x * 0.013 + 1.3) * Math.cos(z * 0.011) + 0.5 * Math.sin(x * 0.031 - z * 0.027) + 0.25 * Math.sin(x * 0.083 + z * 0.071);
  const height = (x, z) => { const d = Math.hypot(x, z + 60); let y = -1.5 - 26 * (1 - Math.exp(-Math.max(0, d - 30) / 260)) + wob(x, z) * Math.min(5, d * 0.02); for (const [hx, hz, r, h] of hillAt) { const a = Math.atan2(z - hz, x - hx), e = Math.hypot(x - hx, (z - hz) * 1.3) / (r * (1 + 0.16 * Math.sin(a * 3 + hx) + 0.09 * Math.sin(a * 7 + hz) + 0.04 * Math.sin(a * 17))); if (e < 1.7) { const t = Math.min(1, Math.max(0, (1.02 - e) / 0.14)), sk = Math.min(1, Math.max(0, (1.7 - e) / 0.7)); y += h * (0.72 * t * t * (3 - 2 * t) + 0.28 * sk * sk); } } return y; };
  const na = q ? 220 : 110, nr = q ? 90 : 46, p = [], ix = []; for (let j = 0; j <= nr; j++) { const r = 10 * Math.pow(275, j / nr); for (let i = 0; i <= na; i++) { const a = Math.PI + (i / na) * Math.PI * 1.44 - 0.22 * Math.PI, x = Math.cos(a) * r, z = -62 + Math.sin(a) * r; p.push(x, height(x, z), z); } }
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + 1, c = a + na + 1, d = c + 1; ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  const uGlow = { value: 0 }, sun = { value: new THREE.Vector3(...moon.at).normalize() };
  const land = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: N, uM: sun, uGlow },
    vertexShader: 'varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseA; uniform vec3 uM; uniform float uGlow; varying vec3 vP, vN;
      void main(){ vec3 n = normalize( vN ); if ( n.y < 0.0 ) n = - n; float dist = length( vP - cameraPosition ), near = 1.0 - smoothstep( 60.0, 700.0, dist ); vec4 a = texture( uNoiseA, vP.xz * 0.012 ), b = texture( uNoiseA, vP.xz * 0.11 ), c = texture( uNoiseA, vP.xz * 0.0017 );
        float bands = texture( uNoiseA, vec2( vP.y * 0.021 + a.r * 0.03, 0.37 ) ).r, cliff = 1.0 - smoothstep( 0.55, 0.86, n.y );
        vec3 col = mix( vec3( 0.085, 0.045, 0.040 ), vec3( 0.20, 0.105, 0.075 ), smoothstep( 0.35, 0.65, c.r ) ) * ( 0.65 + 0.7 * a.g ) * mix( 1.0, 0.55 + 0.9 * b.r, near ); col = mix( col, vec3( 0.30, 0.15, 0.11 ) * ( 0.45 + 1.1 * bands ), cliff );
        float scrub = smoothstep( 0.60, 0.74, b.g * 0.6 + a.r * 0.5 ) * ( 1.0 - cliff ); col = mix( col, vec3( 0.035, 0.045, 0.04 ), scrub * 0.75 );
        float m = max( dot( n, uM ), 0.0 ), back = pow( max( dot( n, normalize( vec3( -0.25, 0.35, -1.0 ) ) ), 0.0 ), 2.0 );
        vec3 lit = col * ( vec3( 0.42, 0.50, 0.95 ) * m * 0.75 + vec3( 0.10, 0.13, 0.30 ) * ( 0.55 + 0.45 * n.y ) + vec3( 0.55, 0.40, 1.0 ) * back * ( 0.10 + 0.5 * uGlow ) );
        lit += vec3( 1.0, 0.50, 0.24 ) * col * 1.6 * exp( - length( vP - vec3( 0.0, 0.0, -66.0 ) ) / 26.0 );
        lit = mix( lit, vec3( 0.036, 0.046, 0.125 ), 1.0 - exp( - dist / 1500.0 ) ); gl_FragColor = vec4( lit, 1.0 );
        #include <tonemapping_fragment>
      }` })); land.frustumCulled = false; object.add(land);
  // the storm: a low bank of cloud along the northern sky, its base in shadow, its inside lit now here, now there, never quicker than a breath
  const lights = Array.from({ length: 5 }, () => new THREE.Vector4()), bank = new THREE.Mesh(new THREE.CylinderGeometry(2700, 2700, 1500, 96, 1, true, Math.PI * 0.66, Math.PI * 0.68).translate(0, 700, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: N, uL: { value: lights }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseA; uniform vec4 uL[ 5 ]; uniform float uTime; varying vec3 vP;
      float heap( vec2 q ){ return texture( uNoiseA, q ).r * 0.62 + texture( uNoiseA, q * 2.3 + 0.3 ).r * 0.27 + texture( uNoiseA, q * 5.9 + 0.7 ).r * 0.11; }
      void main(){ float a = atan( vP.x, - vP.z ), y = ( vP.y + 50.0 ) / 1500.0; vec2 q = vec2( a * 0.34 + uTime * 0.0003, y * 0.17 ); float n = heap( q ), up = heap( q + vec2( -0.004, 0.012 ) );
        float middle = exp( - pow( abs( a + 0.12 ) / 0.50, 2.0 ) ), top = 0.12 + 0.72 * middle + ( n - 0.5 ) * 0.95, body = ( 1.0 - smoothstep( top - 0.07, top + 0.03, y ) ) * smoothstep( 0.0, 0.05, y ) * ( 1.0 - smoothstep( 0.45, 0.95, abs( a ) ) );
        float lit = clamp( ( n - up ) * 5.0 + 0.30, 0.0, 1.0 ) * ( 0.35 + 0.9 * y ), rim = smoothstep( top - 0.10, top + 0.02, y );
        vec3 c = mix( vec3( 0.012, 0.014, 0.042 ), vec3( 0.085, 0.095, 0.23 ), clamp( lit + rim * 0.45, 0.0, 1.0 ) );
        for ( int i = 0; i < 5; i++ ) { vec2 d = vec2( a - uL[ i ].x, ( y - uL[ i ].y ) * 0.55 ); c += vec3( 0.55, 0.42, 1.15 ) * uL[ i ].z * exp( - dot( d, d ) / uL[ i ].w ) * ( 0.10 + 1.1 * smoothstep( 0.36, 0.66, n ) ); }
        float rain = smoothstep( 0.35, 0.75, texture( uNoiseA, vec2( a * 1.9 + y * 0.12, y * 0.02 ) ).r ) * ( 1.0 - smoothstep( 0.02, 0.22, y ) ) * middle * 0.6; float al = max( body * 0.97, rain ); if ( al < 0.003 ) discard;
        gl_FragColor = vec4( mix( vec3( 0.022, 0.028, 0.080 ), c, body ), al );
        #include <tonemapping_fragment>
      }` })); bank.position.set(0, 0, -62); bank.scale.y = 0.72; bank.renderOrder = -10; bank.frustumCulled = false; object.add(bank);
  // four slow bolts under the cloud, kilometres away, the same kind as in the hall
  const V = (x, y, z) => new THREE.Vector3(x, y, z), spots = [[-900, 0.9], [-1500, 0.6], [150, 0.7], [-420, 0.5]], sets = [0, 1].map(v => { const list = []; spots.forEach(([x, k], i) => tree(list, V(x * 0.62 + v * 100, 265, -2360), V(x * 0.62 + v * 100 + 80 - 56 * i, -22, -2330), { seed: 31 + i * 7 + v * 50, k, w: 1, branches: 6, rough: 0.16, arc: i, thin: true })); return ribbons(engine, list, { width: 8, k: 0.6 }); }); for (const s of sets) object.add(s.object);
  const storm = turns(sets, spots.length, { turn: 17, grow: 3.2, fade: 3, hold: 5 }), r = mulberry32(4), glow = lights.map((l, i) => ({ a: -0.75 + i * 0.3 + r() * 0.1, y: 0.18 + 0.22 * r(), w: 0.19 + r() * 0.16, p: r() * 6 })); let clock = 0;
  const step = still => { let s = 0; glow.forEach((l, i) => { const b = still ? 0.45 : Math.pow(0.5 + 0.5 * Math.sin(clock * l.w * 2.2 + l.p), 3); s += b; lights[i].set(l.a, l.y, b * 0.85, 0.014 + 0.009 * i); }); uGlow.value = s / 5; }; step(true);
  return { object, update(t, dt, still) { if (!still) clock += dt; bank.material.uniforms.uTime.value = clock; storm.update(dt, still); step(still); } };
}
