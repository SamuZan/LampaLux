// Gobo del paralume (compito 5.3a, docs/fisica.md «Gobo: cubemap di trasmissione»).
// Si aggiunge ai MeshStandardMaterial della stanza (src/render/goboParalume.ts): la luce
// puntiforme della lampada viene moltiplicata per la cubemap di trasmissione del paralume, letta
// nella direzione che va dalla lampadina al punto illuminato. Le ombre degli arredi restano quelle
// della shadow map della luce puntiforme.

uniform samplerCube goboMappa;
// Dal mondo (y in alto) al sistema del paralume (mm, z in alto), con la rotazione della lampada.
uniform mat3 goboDaMondo;
uniform bool goboAttivo;

// posizioneLuce e posizione sono nello spazio della vista, come in lights_fragment_begin.
vec3 goboParalume( const in vec3 posizioneLuce, const in vec3 posizione ) {
	if ( ! goboAttivo ) return vec3( 1.0 );
	vec3 direzioneVista = posizione - posizioneLuce;
	// viewMatrix è ortonormale: per le direzioni la sua inversa è la trasposta (v * M = Mᵀ v).
	vec3 direzioneMondo = ( vec4( direzioneVista, 0.0 ) * viewMatrix ).xyz;
	return textureCube( goboMappa, goboDaMondo * direzioneMondo ).rgb;
}
