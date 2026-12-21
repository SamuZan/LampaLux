// Luce del sole nella stanza (compito 6.1a, docs/fisica.md «Sole»). Si aggiunge ai
// MeshStandardMaterial della stanza (src/render/luceSole.ts): la luce direzionale del sole viene
// moltiplicata per la trasmissione dell'apertura da cui il raggio punto → sole esce dalla stanza
// (0 se esce da una parete piena o dal soffitto) e per l'ombra colorata del paralume. Le ombre
// degli arredi e della base restano quelle della shadow map della luce direzionale.

#define SOLE_MAX_APERTURE 16

uniform bool soleAttivo;
// Versore verso il sole e misure della stanza (m), nel sistema della stanza (z in alto).
uniform vec3 soleDirezione;
uniform vec3 soleStanza;
// Posizione nella scena dell'angolo frontale-sinistro del pavimento.
uniform vec3 soleOrigine;
// Aperture: (u0, u1, z0, z1) assolute, parete (0 frontale, 1 destra, 2 posteriore, 3 sinistra),
// trasmissione all'angolo attuale del sole.
uniform vec4 soleAperture[ SOLE_MAX_APERTURE ];
uniform float soleParete[ SOLE_MAX_APERTURE ];
uniform float soleTrasmissione[ SOLE_MAX_APERTURE ];
uniform int soleNumeroAperture;
// Ombra del paralume: mappa sul piano perpendicolare ai raggi che passa per il centro della
// lampadina; uv = (r · S, r · T) · 0,5 + 0,5 con r = punto − centro (m).
uniform bool soleOmbraAttiva;
uniform sampler2D soleOmbraMappa;
uniform vec3 soleOmbraCentro;
uniform vec3 soleOmbraS;
uniform vec3 soleOmbraT;

// posizione è nello spazio della vista, come geometryPosition in lights_fragment_begin.
vec3 luceSole( const in vec3 posizione ) {
	if ( ! soleAttivo ) return vec3( 1.0 );
	// viewMatrix è ortonormale: per le direzioni la sua inversa è la trasposta.
	vec3 s = cameraPosition + ( vec4( posizione, 0.0 ) * viewMatrix ).xyz - soleOrigine;
	// Dalla scena (x, y, z) alla stanza (x, −z, y).
	vec3 p = vec3( s.x, - s.z, s.y );
	vec3 d = soleDirezione;
	const float eps = 1e-3;
	// Fuori dalla stanza (facciate, tapparelle): sole pieno.
	if ( any( lessThan( p, vec3( - eps ) ) ) || any( greaterThan( p, soleStanza + eps ) ) ) return vec3( 1.0 );
	float t = 1e9;
	float parete = 4.0;
	if ( d.x > 1e-6 ) { float ti = ( soleStanza.x - p.x ) / d.x; if ( ti < t ) { t = ti; parete = 1.0; } }
	else if ( d.x < -1e-6 ) { float ti = - p.x / d.x; if ( ti < t ) { t = ti; parete = 3.0; } }
	if ( d.y > 1e-6 ) { float ti = ( soleStanza.y - p.y ) / d.y; if ( ti < t ) { t = ti; parete = 2.0; } }
	else if ( d.y < -1e-6 ) { float ti = - p.y / d.y; if ( ti < t ) { t = ti; parete = 0.0; } }
	if ( d.z > 1e-6 ) { float ti = ( soleStanza.z - p.z ) / d.z; if ( ti < t ) { t = ti; parete = 4.0; } }
	if ( parete > 3.5 ) return vec3( 0.0 );
	vec3 q = p + t * d;
	float u = ( parete < 0.5 || abs( parete - 2.0 ) < 0.5 ) ? q.x : q.y;
	float trasmissione = 0.0;
	for ( int i = 0; i < SOLE_MAX_APERTURE; i ++ ) {
		if ( i >= soleNumeroAperture ) break;
		vec4 a = soleAperture[ i ];
		if ( abs( soleParete[ i ] - parete ) < 0.5 && u >= a.x && u <= a.y && q.z >= a.z && q.z <= a.w ) {
			trasmissione = soleTrasmissione[ i ];
			break;
		}
	}
	vec3 risultato = vec3( trasmissione );
	if ( trasmissione > 0.0 && soleOmbraAttiva ) {
		vec3 r = p - soleOmbraCentro;
		// Solo i punti dietro la lampada rispetto al sole.
		if ( dot( r, d ) < 0.0 ) {
			vec2 uv = vec2( dot( r, soleOmbraS ), dot( r, soleOmbraT ) ) * 0.5 + 0.5;
			if ( all( greaterThanEqual( uv, vec2( 0.0 ) ) ) && all( lessThanEqual( uv, vec2( 1.0 ) ) ) ) {
				risultato *= texture2D( soleOmbraMappa, uv ).rgb;
			}
		}
	}
	return risultato;
}
