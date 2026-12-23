import { ShaderChunk } from 'three';

/**
 * Erkennt ungültige Farbwerte (keine Zahl oder unendlich) an den Bits: Vergleiche und `isnan` dürfen Treiber wegoptimieren.
 * Ein einziger solcher Bildpunkt genügt, damit das Leuchten (Bloom) ein Rechteck von rund 1000 Bildpunkten schwarz macht:
 * Jede Unschärfestufe trägt ihn weiter. Er entsteht zum Beispiel aus `pow` mit negativer Basis; Grafikkarten liefern dafür
 * keine Zahl, die Software-Darstellung der Tests rechnet darüber hinweg.
 */
export const BROKEN_GLSL = /* glsl */ `
bool broken(vec3 c) { return any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
`;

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
