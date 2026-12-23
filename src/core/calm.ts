import { ShaderChunk } from 'three';

/** Hellster Glanz, den ein Bildpunkt haben darf. Weiss auf dem Bildschirm liegt bei etwa 1. */
const LIMIT = 4;

/**
 * Ruhiger Glanz: Auf glattem Metall und Glas ist das Spiegelbild einer Lampe rechnerisch zehntausendfach heller als
 * Weiss und kleiner als ein Bildpunkt. Beim Gehen trifft ihn mal ein Bild, mal keines, und das Leuchten (Bloom) macht daraus
 * einen Blitz über die halbe Ansicht. Darum hat der Glanz eine Obergrenze; Weiss bleibt Weiss.
 * Gilt für alle Standardmaterialien und muss laufen, bevor das erste übersetzt wird.
 */
export function calmHighlights(): void {
  if (ShaderChunk.lights_fragment_end.includes('CALM')) return;
  ShaderChunk.lights_fragment_end += `
#define CALM vec3( ${LIMIT.toFixed(1)} )
reflectedLight.directSpecular = min( reflectedLight.directSpecular, CALM );
reflectedLight.indirectSpecular = min( reflectedLight.indirectSpecular, CALM );
#ifdef USE_CLEARCOAT
	clearcoatSpecularDirect = min( clearcoatSpecularDirect, CALM );
	clearcoatSpecularIndirect = min( clearcoatSpecularIndirect, CALM );
#endif
`;
}
