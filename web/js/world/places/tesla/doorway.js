// Between the hall of coils and the Workshop: what one sees of one from the other.
import { THREE } from '../common.js';
import * as P from '../tesla-parts.js';

/** An arched opening as a path: foot x0, y0, width w, height h. */
export const arch = (path, x, y, w, h) => { const r = w / 2; path.moveTo(x - r, y); path.lineTo(x + r, y); path.lineTo(x + r, y + h - r); path.absarc(x, y + h - r, r, 0, Math.PI, false); path.closePath(); return path; };

// The nave as a ray meets it: floor, twelve columns with the aisles behind them, the beam, the vault with its ribs, the north window, the great stand.
// ro lies in the doorway (z = 0), rd looks in (z < 0); the first columns stand 4.5 m behind the door, then every 6 m.
const NAVE = /* glsl */`
      float hash( vec2 p ){ return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      float bayOf( float z ){ return ( fract( ( - z - 4.5 ) / 6.0 + 0.5 ) - 0.5 ) * 6.0; }                    // how far from the nearest column
      vec3 marble( vec3 q ){ return vec3( 0.80, 0.74, 0.74 ) * ( 0.84 + 0.30 * texture( uNoiseA, q.xz * 0.11 + q.y * 0.13 ).r ); }
      vec3 ground( vec3 q ){ float warm = smoothstep( 4.6, 7.6, abs( q.x ) ), rib = smoothstep( 0.75, 0.45, abs( bayOf( q.z ) + 1.2 ) ) * ( 1.0 - warm ); vec2 j = abs( fract( q.xz * 0.5 ) - 0.5 ); float line = smoothstep( 0.492, 0.497, max( j.x, j.y ) );
        return marble( q ) * mix( vec3( 0.52, 0.55, 0.78 ), vec3( 0.80, 0.62, 0.50 ), warm ) * ( 1.0 - 0.34 * rib ) * ( 1.0 - 0.25 * line ); }
      vec3 seen( vec3 ro, vec3 rd ){
        float sx = rd.x > 0.0 ? 1.0 : -1.0, tz = -36.0 / rd.z, tf = rd.y < 0.0 ? - ro.y / rd.y : 1e5, ts = ( sx * 6.0 - ro.x ) / rd.x, t = min( tz, tf ); vec3 q, c;
        vec2 p = vec2( ro.x / 6.0, ( ro.y - 5.6 ) / 4.2 ), d = vec2( rd.x / 6.0, rd.y / 4.2 ); float A = max( dot( d, d ), 0.000001 ), B = dot( p, d ), tv = ( - B + sqrt( max( B * B - A * ( dot( p, p ) - 1.0 ), 0.0 ) ) ) / A; bool high = ro.y + rd.y * ts > 5.6;
        if ( high && tv < t ) { t = tv; q = ro + rd * t; float a = atan( ( q.y - 5.6 ) / 4.2, q.x / 6.0 ), rib = 1.0 - smoothstep( 0.20, 0.26, abs( bayOf( q.z ) ) ), bar = 1.0 - smoothstep( 0.012, 0.022, abs( fract( a * 3.8197 + 0.5 ) - 0.5 ) ); vec2 net = abs( fract( vec2( q.z / 3.0 + a * 1.9, q.z / 3.0 - a * 1.9 ) ) - 0.5 ); float fine = smoothstep( 0.480, 0.490, max( net.x, net.y ) );
          vec3 sky = mix( vec3( 0.030, 0.050, 0.190 ), vec3( 0.012, 0.018, 0.085 ), sin( clamp( a, 0.0, 3.14159 ) ) ); vec2 cell = vec2( floor( a * 46.0 ), floor( q.z * 5.0 ) ); sky += vec3( 0.75, 0.80, 1.0 ) * step( 0.988, hash( cell ) ) * smoothstep( 0.45, 0.10, length( fract( vec2( a * 46.0, q.z * 5.0 ) ) - 0.5 ) );
          c = mix( sky, vec3( 0.34, 0.15, 0.09 ), max( rib, max( bar, fine * 0.8 ) ) ); }
        else if ( ! high && ts < t ) { t = ts; q = ro + rd * t; float b = bayOf( q.z ), u = b / 0.30;
          if ( q.y > 5.0 ) { float y = q.y - 5.0; c = marble( q ) * vec3( 0.86, 0.74, 0.66 ); c = mix( c, vec3( 0.03, 0.06, 0.30 ), step( 0.22, y ) * step( y, 0.42 ) ); c = mix( c, vec3( 0.80, 0.52, 0.18 ), step( 0.18, y ) * step( y, 0.22 ) + step( 0.42, y ) * step( y, 0.46 ) ); }
          else if ( abs( u ) < 1.0 || ( q.y > 4.35 && abs( b ) < 0.36 + 0.25 * ( q.y - 4.35 ) ) ) { float r = 1.0 - min( u * u, 1.0 ), flute = 0.90 + 0.10 * cos( u * 22.0 ); c = q.y > 4.35 ? vec3( 0.86, 0.56, 0.20 ) * ( 0.45 + 0.65 * r ) : vec3( 0.95, 0.88, 0.86 ) * ( 0.40 + 0.55 * r ) * flute; c += vec3( 1.0, 0.72, 0.42 ) * 0.55 * exp( - ( q.y - 3.25 ) * ( q.y - 3.25 ) * 0.9 ) * r; }
          else { float t2 = min( ( sx * 13.0 - ro.x ) / rd.x, tz ); if ( rd.y < 0.0 ) t2 = min( t2, tf ); else t2 = min( t2, ( 5.0 - ro.y ) / rd.y ); q = ro + rd * t2; t = t2;
            if ( q.y > 4.99 ) { vec2 g = abs( fract( vec2( ( abs( q.x ) - 6.39 ) / 1.65, q.z / 1.5 ) ) - 0.5 ); c = mix( vec3( 0.05, 0.09, 0.38 ), vec3( 0.88, 0.74, 0.62 ), step( 0.42, max( g.x, g.y ) ) ); }
            else if ( q.y < 0.01 ) c = ground( q );
            else { vec2 g = vec2( q.z / 1.6 + step( 0.5, fract( q.y / 1.35 ) ) * 0.5, q.y / 0.675 ); vec2 j = abs( fract( g ) - 0.5 ); c = marble( q ) * vec3( 0.84, 0.68, 0.58 ) * ( 1.0 - 0.30 * max( smoothstep( 0.490, 0.496, j.x ), smoothstep( 0.480, 0.492, j.y ) ) ); c = mix( c, vec3( 0.03, 0.06, 0.30 ), step( 4.62, q.y ) * step( q.y, 4.88 ) ); }
            { vec3 l = vec3( sx * 9.6, 3.95, floor( ( q.z + 7.5 ) / 6.0 + 0.5 ) * 6.0 - 7.5 ) - ro; float k = dot( l, rd ); vec3 e = rd * k - l; c += vec3( 1.0, 0.72, 0.40 ) * 0.9 * exp( - dot( e, e ) * 18.0 ); } } }
        else { q = ro + rd * t; if ( tz < tf ) { float a = length( vec2( q.x, max( q.y - 4.5, 0.0 ) ) ), win = step( a, 4.5 ) * step( 0.55, q.y ), bar = max( 1.0 - smoothstep( 0.03, 0.08, abs( a - 2.9 ) ), 1.0 - smoothstep( 0.05, 0.10, abs( q.y - 4.5 ) ) ); c = mix( marble( q ) * vec3( 0.66, 0.60, 0.70 ), mix( vec3( 0.040, 0.050, 0.150 ), vec3( 0.30, 0.14, 0.09 ), bar * 0.7 ), win ); } else c = ground( q ); }
        { float k = ( -19.5 - ro.z ) / rd.z; vec2 e = ( ro + rd * k ).xy; if ( k < t + 1.5 ) { if ( e.y > 0.0 && e.y < 0.95 && abs( e.x ) < mix( 2.5, 1.2, smoothstep( 0.0, 0.34, e.y ) ) ) c = vec3( 0.74, 0.70, 0.78 ) * ( 0.62 + 0.3 * e.y ); c += vec3( 0.80, 0.82, 1.0 ) * 0.10 * exp( - e.x * e.x * 1.1 ) * smoothstep( 0.9, 1.6, e.y ); float r = length( e - vec2( 0.22, 2.05 ) ); c = mix( c, vec3( 0.42, 0.46, 0.58 ), ( 1.0 - smoothstep( 0.60, 0.64, r ) ) * smoothstep( 0.16, 0.20, r ) ); c = mix( c, vec3( 0.86, 0.54, 0.16 ), 1.0 - smoothstep( 0.24, 0.27, length( e - vec2( -0.62, 2.12 ) ) ) ); } }
        return mix( c, vec3( 0.16, 0.17, 0.34 ), 0.16 * clamp( t / 40.0, 0.0, 1.0 ) ); }`;
// The hall of coils from the bright side: dark, with its ring of fire, its robe of violet light and the three lamps that stand by the door.
const COILS = /* glsl */`
      vec3 seen( vec3 ro, vec3 rd ){
        float tz = -60.0 / rd.z, tx = ( ( rd.x > 0.0 ? 15.0 : -15.0 ) - ro.x ) / rd.x, ty = ( ( rd.y > 0.0 ? 24.0 : 0.0 ) - ro.y ) / rd.y, t = min( tz, min( tx, ty ) ); vec3 q = ro + rd * t, c = vec3( 0.035, 0.028, 0.055 ) * ( 0.6 + 0.8 * texture( uNoiseA, q.xz * 0.09 + q.y * 0.07 ).r );
        if ( q.y < 0.01 ) c += vec3( 0.32, 0.10, 0.05 ) * exp( - abs( length( q.xz - vec2( 0.0, -58.0 ) ) - 10.0 ) * 0.10 );
        { vec3 sp = vec3( 0.0, 3.2, -52.0 ); float k = ( sp.z - ro.z ) / rd.z; vec2 e = ( ro + rd * k ).xy - sp.xy; c += vec3( 1.0, 0.36, 0.16 ) * 1.1 * exp( - e.y * e.y * 1.3 ) * ( 1.0 - smoothstep( 9.5, 12.0, abs( e.x ) ) ); c += vec3( 0.42, 0.24, 0.85 ) * 0.20 * exp( - abs( e.x ) * 0.45 ) * smoothstep( -2.0, 8.0, e.y ); c += vec3( 1.0, 0.72, 0.42 ) * 0.10 * exp( - e.x * e.x * 0.10 ) * smoothstep( 0.0, 10.0, e.y ); }
        for ( int i = -1; i <= 1; i++ ) { vec3 sp = vec3( float( i ) * 9.6, 3.6, -7.0 ); float k = dot( sp - ro, rd ); vec3 e = ro + rd * k - sp; c += vec3( 1.0, 0.52, 0.20 ) * 0.8 * exp( - dot( e, e ) * 7.0 ); }
        return c; }`;

/** THE DEPTH IN A DOORWAY that leads into another half: a flat pane that shows the room behind it as rays would find it: floor, walls, lamps and a far
 *  window, reckoned in the picture.  One draw call.  kind 'works': the bright nave; 'coils': the dark hall with its ring of fire. */
export function doorLight(st, { w, h, at: p, out, kind }) {
  const sh = arch(new THREE.Shape(), 0, 0, w, h), g = new THREE.ShapeGeometry(sh, 32); if (out < 0) g.rotateY(Math.PI);
  const works = kind === 'works', mat = new THREE.ShaderMaterial({ fog: false, uniforms: { uNoiseA: st.S.uniforms.uNoiseA }, vertexShader: 'varying vec3 vO, vC; void main(){ vO = position; vC = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseA; varying vec3 vO, vC;
      ${works ? NAVE : COILS}
      void main(){ vec3 rd = vO - vC; float s = ${out > 0 ? '1.0' : '-1.0'}; rd.xz *= s; vec3 ro = vec3( vO.x * s, vO.y, 0.0 ); rd = normalize( rd ); rd.z = min( rd.z, -0.02 ); if ( abs( rd.x ) < 0.0001 ) rd.x = 0.0001; if ( abs( rd.y ) < 0.0001 ) rd.y = 0.0001;
        gl_FragColor = vec4( seen( ro, rd ), 1.0 );
        #include <tonemapping_fragment>
      }` });
  const o = new THREE.Mesh(g, mat); o.position.set(...p); o.updateMatrixWorld(true); o.matrixAutoUpdate = false; o.renderOrder = 5; o.name = 'door depth'; return o;
}

/** The Workshop's roof as one sees it from the terrace five metres above: marble over the aisles, and between them the vault, ribs dark, panes warm from the
 *  light beneath.  One mesh, one small shader; it lies in the plateau's group and is drawn with it only. */
export function farRoof() {
  const g = [], flat = (w, y, d, x, z, h) => { const b = P.box(w, h, d); P.place(b, [x, y, z]); g.push(b); }; for (const s of [-1, 1]) { flat(7.6, 5.35, 37.2, s * 9.8, -86, 0.25); flat(0.4, 5.6, 37.2, s * 13.4, -86, 0.5); flat(0.35, 5.6, 37.2, s * 6.3, -86, 0.35); for (const z of [-71, -77, -83, -89, -95, -101]) flat(6.8, 5.6, 0.22, s * 9.9, z, 0.12); } const mb = new P.MeshBuilder(), at = (u, v) => { const a = u * Math.PI; return P.V(6 * Math.cos(a), 5.6 + 4.2 * Math.sin(a), -68 - 36 * v); };
  mb.grid(28, 1, (u, v) => ({ p: at(u, v), n: P.V(Math.cos(u * Math.PI) / 6, Math.sin(u * Math.PI) / 4.2, 0).normalize(), occ: 1 })); g.push(mb.build()); for (const z of [-68, -104]) { const s = new THREE.Shape(); s.moveTo(-6, 5.6); for (let i = 1; i <= 24; i++) { const p = at(1 - i / 24, 0); s.lineTo(p.x, p.y); } s.closePath(); g.push(P.prep(new THREE.ShapeGeometry(s)).translate(0, 0, z)); }
  const m = new THREE.Mesh(P.merge(g), new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, vertexShader: 'attribute vec2 aOcc; varying vec3 vP, vN; varying float vK; void main(){ vP = position; vN = normal; vK = aOcc.x; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`varying vec3 vP, vN; varying float vK;
      void main(){ vec3 n = normalize( vN ); float up = 0.5 + 0.5 * n.y; vec3 c = vec3( 0.060, 0.066, 0.120 ) * ( 0.4 + 0.9 * up ) + vec3( 0.05, 0.06, 0.12 ) * max( dot( n, normalize( vec3( 0.37, 0.76, -0.55 ) ) ), 0.0 );
        if ( vK > 0.5 ) { float z = abs( fract( ( vP.z + 71.0 ) / 6.0 + 0.5 ) - 0.5 ) * 6.0, l = acos( clamp( vP.x / 6.0, -1.0, 1.0 ) ) * 3.8197, a = abs( fract( l ) - 0.5 ), w = fwidth( vP.z ) + 0.02, rib = 1.0 - smoothstep( 0.16, 0.16 + w, z ), bar = ( 1.0 - smoothstep( 0.03, 0.03 + fwidth( l ), 0.5 - a ) ) * 0.7;
          vec3 pane = vec3( 0.20, 0.115, 0.065 ) * ( 0.42 + 0.35 * exp( - ( vP.z + 86.0 ) * ( vP.z + 86.0 ) * 0.02 ) + 0.25 * exp( - z * z * 0.5 ) ); vec2 net = abs( fract( vec2( vP.z / 3.0 + l * 0.5, vP.z / 3.0 - l * 0.5 ) ) - 0.5 ); bar = max( bar, smoothstep( 0.475, 0.490, max( net.x, net.y ) ) * 0.75 ); c = mix( pane, vec3( 0.07, 0.04, 0.035 ), max( rib, bar ) ) + vec3( 0.05, 0.06, 0.13 ) * n.y; }
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
      }` })); m.frustumCulled = false; return m;
}
