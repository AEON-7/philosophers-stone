// The inlaid figures as GLSL: gold lines and lapis fields drawn from distances, no image files.
//
// `figure( q, gX, gY, k, hw )` takes a point q in cells, its screen derivatives, the figure's number and half the line's
// width in cells.  It returns ( line, field ): how much of this pixel is line, how much is the figure's second field.
// Every line is measured along its OWN direction on the screen, so a line that runs away from the eye stays a line.  A
// line thinner than a pixel fades, and a figure whose cells are smaller than a pixel turns into its own mean colour: that
// is why none of them shimmers.
export const FIG = { flower: 0, star: 1, pentagrid: 2, asanoha: 3, meander: 4, sunflower: 5, rays: 6 };

export const FIGURE_GLSL = /* glsl */`
uniform float uFigK, uFigHW, uFigFill, uFigInk; uniform vec3 uFigO, uFigU, uFigV; uniform vec4 uFigR;
// share of a pixel covered by a line of half width hw at distance d; px = the size of a pixel, all in cells
float ink( float d, float px, float hw ){ float ww = max( hw, px * 0.62 ); return ( hw / ww ) * ( 1.0 - smoothstep( ww - px * 0.5, ww + px * 0.5, d ) ); }
float pxAlong( vec2 n, vec2 gX, vec2 gY ){ return max( length( vec2( dot( gX, n ), dot( gY, n ) ) ), 1e-6 ); }
float segI( vec2 p, vec2 a, vec2 b, vec2 gX, vec2 gY, float hw ){
  vec2 e = b - a, k = p - a; k -= e * clamp( dot( k, e ) / dot( e, e ), 0.0, 1.0 );
  float l = length( k ); vec2 n = l > 1e-5 ? k / l : normalize( vec2( - e.y, e.x ) );
  return ink( l, pxAlong( n, gX, gY ), hw );
}
float famI( float x, vec2 n, vec2 gX, vec2 gY, float hw ){ return ink( abs( fract( x ) - 0.5 ), pxAlong( n, gX, gY ), hw ); }
vec2 figure( vec2 q, vec2 gX, vec2 gY, float k, float hw ){
  float px = max( length( vec2( gX.x, gY.x ) ), length( vec2( gX.y, gY.y ) ) );
  vec2 r = vec2( 0.0 ), mean = vec2( hw * 4.0, 0.5 );
  if ( k < 0.5 ) {                                     // 0 flower of life: circles of radius 1 on a hexagonal lattice of step 1
    vec2 i = floor( vec2( q.x + q.y * 0.57735, q.y * 1.1547 ) ); float c = 0.0;
    for ( int y = -1; y <= 2; y++ ) for ( int x = -1; x <= 2; x++ ) {
      vec2 g = i + vec2( float( x ), float( y ) ); vec2 v = q - vec2( g.x - g.y * 0.5, g.y * 0.8660254 );
      float l = length( v ), p1 = pxAlong( v / max( l, 1e-5 ), gX, gY );
      r.x = max( r.x, ink( abs( l - 1.0 ), p1, hw ) ); c += 1.0 - smoothstep( 1.0 - p1 * 0.5, 1.0 + p1 * 0.5, l );
    }
    r.y = 1.0 - clamp( c - 3.0, 0.0, 1.0 );            // a petal lies in four circles, the triangle between petals in three
    mean = vec2( hw * 7.0, 0.37 );
  } else if ( k < 1.5 ) {                              // 1 star and cross (khatam): two squares in each cell, tips touching
    vec2 s = fract( q ) - 0.5, p = abs( s ); float a = max( p.x, p.y ), b = ( p.x + p.y ) * 0.7071068;
    vec2 n = a < b ? ( p.x > p.y ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 ) ) : vec2( sign( s.x ), sign( s.y ) ) * 0.7071068;
    float p1 = pxAlong( n, gX, gY ), d = min( a, b ) - 0.3536; r = vec2( ink( abs( d ), p1, hw ), 1.0 - smoothstep( - p1 * 0.5, p1 * 0.5, d ) );
    mean = vec2( hw * 8.0, 0.586 );
  } else if ( k < 2.5 ) {                              // 2 pentagrid: five families of lines, never repeating
    for ( int j = 0; j < 5; j++ ) { float t = float( j ) * 1.2566371; vec2 n = vec2( cos( t ), sin( t ) ); r.x = max( r.x, famI( dot( q, n ) + 0.2, n, gX, gY, hw ) ); }
    mean = vec2( hw * 9.0, 0.0 );
  } else if ( k < 3.5 ) {                              // 3 hemp leaf (asanoha)
    vec2 f = fract( vec2( q.x - q.y * 0.57735, q.y * 1.1547 ) ); float up = step( 1.0, f.x + f.y ); f = mix( f, 1.0 - f, up );
    vec2 p = vec2( f.x + f.y * 0.5, f.y * 0.8660254 ), A = vec2( 0.0 ), B = vec2( 1.0, 0.0 ), C = vec2( 0.5, 0.8660254 ), O = vec2( 0.5, 0.2886751 );
    r.x = max( max( segI( p, A, B, gX, gY, hw ), segI( p, B, C, gX, gY, hw ) ), max( segI( p, C, A, gX, gY, hw ), max( segI( p, A, O, gX, gY, hw ), max( segI( p, B, O, gX, gY, hw ), segI( p, C, O, gX, gY, hw ) ) ) ) );
    mean = vec2( hw * 13.0, 0.0 );
  } else if ( k < 4.5 ) {                              // 4 running meander: ONE unbroken line, one unit wide, one unit of ground between; 8 units a key
    vec2 p = vec2( fract( q.x ) * 8.0, q.y * 8.0 ); vec2 X = gX * 8.0, Y = gY * 8.0; float h = 0.5;
    r.x = max( max( segI( p, vec2( 0.0, 0.0 ), vec2( 0.0, 6.0 ), X, Y, h ), segI( p, vec2( 0.0, 6.0 ), vec2( 6.0, 6.0 ), X, Y, h ) ), max( segI( p, vec2( 6.0, 6.0 ), vec2( 6.0, 2.0 ), X, Y, h ), segI( p, vec2( 6.0, 2.0 ), vec2( 4.0, 2.0 ), X, Y, h ) ) );
    r.x = max( r.x, max( max( segI( p, vec2( 4.0, 2.0 ), vec2( 4.0, 4.0 ), X, Y, h ), segI( p, vec2( 4.0, 4.0 ), vec2( 2.0, 4.0 ), X, Y, h ) ), max( segI( p, vec2( 2.0, 4.0 ), vec2( 2.0, 0.0 ), X, Y, h ), segI( p, vec2( 2.0, 0.0 ), vec2( 8.0, 0.0 ), X, Y, h ) ) ) );
    r.x = max( r.x, segI( p, vec2( 8.0, 0.0 ), vec2( 8.0, 6.0 ), X, Y, h ) );
    float py = pxAlong( vec2( 0.0, 1.0 ), X, Y );      // the two rails that hold the band
    r.x = max( r.x, max( ink( abs( p.y + 2.0 ), py, h ), ink( abs( p.y - 8.0 ), py, h ) ) );
    r.y = smoothstep( -2.0 - py * 0.5, -2.0 + py * 0.5, p.y ) * ( 1.0 - smoothstep( 8.0 - py * 0.5, 8.0 + py * 0.5, p.y ) );
    float inner = step( -0.5, p.y ) * step( p.y, 6.5 ); mean = vec2( mix( r.x, 0.55, inner ), r.y ); px *= 3.0;
  } else if ( k < 5.5 ) {                              // 5 sunflower: the 21 and 34 arms by which a sunflower packs its seeds
    float l = max( length( q ), 0.02 ), a = atan( q.y, q.x ), lg = log( l ); vec2 er = q / l, et = vec2( - er.y, er.x );
    vec2 n1 = ( et * 21.0 + er * 34.0 ) / ( 6.2831853 * l ), n2 = ( et * 34.0 - er * 21.0 ) / ( 6.2831853 * l );
    float h1 = hw * length( n1 );
    r.x = max( famI( ( a * 21.0 + lg * 34.0 ) / 6.2831853, n1, gX, gY, h1 ), famI( ( a * 34.0 - lg * 21.0 ) / 6.2831853, n2, gX, gY, h1 ) );
    mean = vec2( min( 1.0, h1 * 4.0 ), 0.0 ); px = max( pxAlong( n1, gX, gY ), pxAlong( n2, gX, gY ) );
  } else {                                             // 6 rays: one line a cell, along v
    r.x = famI( q.x, vec2( 1.0, 0.0 ), gX, gY, hw ); mean = vec2( hw * 2.0, 0.0 ); px = length( vec2( gX.x, gY.x ) );
  }
  return mix( r, mean, smoothstep( 0.3, 0.8, px ) );
}
/** The point in cells and its derivatives.  Flat: from uFigO along uFigU and uFigV (each 1 / cell size long).
 *  Round (uFigR.x > 0): uFigR = ( cells round the circle, radius where v = 0, 1 / depth of a cell ). */
void figFrame( vec3 P, vec3 dX, vec3 dY, out vec2 q, out vec2 gX, out vec2 gY, out float hw ){
  vec3 o = P - uFigO;
  if ( uFigR.x > 0.0 ) {                                // round, in the plane of the two (unit) axes: a floor band, or the face of a ring that stands
    vec2 c = vec2( dot( o, uFigU ), dot( o, uFigV ) ), cX = vec2( dot( dX, uFigU ), dot( dX, uFigV ) ), cY = vec2( dot( dY, uFigU ), dot( dY, uFigV ) );
    float r = max( length( c ), 1e-3 ); vec2 er = c / r, et = vec2( - er.y, er.x ); float k = uFigR.x / 6.2831853;
    q = vec2( atan( c.y, c.x ) * k, ( r - uFigR.y ) * uFigR.z );
    gX = vec2( dot( cX, et ) / r * k, dot( cX, er ) * uFigR.z ); gY = vec2( dot( cY, et ) / r * k, dot( cY, er ) * uFigR.z );
    hw = uFigHW * k / r;
  } else {
    q = vec2( dot( o, uFigU ), dot( o, uFigV ) ); gX = vec2( dot( dX, uFigU ), dot( dX, uFigV ) ); gY = vec2( dot( dY, uFigU ), dot( dY, uFigV ) );
    hw = uFigHW * length( uFigU );
  }
}
`;
