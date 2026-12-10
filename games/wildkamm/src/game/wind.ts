// Wind für Pflanzen und Baumkronen: Böen ziehen als Wellen über die Insel (sichtbar als Wogen im Gras),
// Kronen wiegen langsam und zittern leicht, Gräser biegen sich von der Wurzel aus. Bei Regen weht es stärker.
// Alles im Vertex-Shader, damit auch tausende Pflanzen nichts kosten.
import type * as THREE from 'three';

/** Gemeinsame Windzeit (setzt die Welt jedes Bild) */
export const windTime = { value: 0 };
/** Windstärke: 1 = normal, bei Regen und Gewitter mehr (setzt die Welt jedes Bild) */
export const windStrength = { value: 1 };

/** GLSL: Böe am Ort p (0 … 1) und Windrichtung */
const COMMON = /* glsl */ `
uniform float uWind;
uniform float uWindK;
const vec2 WIND_DIR = vec2(0.94, 0.34);
float windGust(vec2 p) {
  float a = sin(dot(p, WIND_DIR) * 0.045 - uWind * 0.9);
  float b = sin(dot(p, vec2(-0.34, 0.94)) * 0.031 + uWind * 0.37);
  float c = sin(dot(p, WIND_DIR) * 0.13 - uWind * 2.1);
  return clamp(0.5 + 0.38 * a * (0.65 + 0.35 * b) + 0.12 * c, 0.0, 1.0);
}
`;

/** Weltlage der Pflanze (Instanz oder Objekt), damit jede eine eigene Phase hat */
const BASE = /* glsl */ `
  vec3 bp = vec3(0.0);
  #ifdef USE_INSTANCING
    bp = instanceMatrix[3].xyz;
  #endif
  bp += modelMatrix[3].xyz;
  float gust = windGust(bp.xz) * uWindK;
  float ph = bp.x * 0.21 + bp.z * 0.17;
`;

/** Baumkronen: langsames Wiegen in Windrichtung, dazu ein Zittern bei Böen. Ganze Blöcke bewegen sich fast gleich, damit die Kanten hart bleiben. */
export const WIND_LEAVES = /* glsl */ `{
  ${BASE}
  float k = smoothstep(1.5, 9.0, transformed.y) * (0.6 + 0.4 * smoothstep(9.0, 20.0, transformed.y));
  float sway = sin(uWind * 1.1 + ph) * 0.5 + sin(uWind * 0.53 + ph * 1.7) * 0.5;
  float push = (0.05 + 0.16 * gust) * (0.75 + 0.25 * sway);
  vec3 cell = floor(transformed * 2.0);
  float flutter = sin(uWind * 7.3 + dot(cell, vec3(1.7, 2.3, 1.3)) + ph) * 0.022 * (0.3 + gust);
  transformed.x += (WIND_DIR.x * push + sway * 0.04) * k + flutter * k;
  transformed.z += (WIND_DIR.y * push + cos(uWind * 0.97 + ph) * 0.035) * k;
  transformed.y += flutter * 0.5 * k;
}`;

/** Gräser, Farne, Blumen: biegen sich von der Wurzel aus, stärker je höher, und federn bei Böen nach */
export const WIND_PLANT = /* glsl */ `{
  ${BASE}
  float h = max(0.0, transformed.y);
  float k = h * h * 0.8 + h * 0.2;
  float flick = sin(uWind * 4.1 + ph * 3.0) * 0.35 + sin(uWind * 6.7 + ph * 5.0) * 0.15;
  float bend = (0.05 + 0.22 * gust) * (0.8 + flick * (0.4 + gust));
  transformed.x += WIND_DIR.x * bend * k + sin(uWind * 2.3 + ph) * 0.03 * k;
  transformed.z += WIND_DIR.y * bend * k + cos(uWind * 1.9 + ph) * 0.03 * k;
  transformed.y -= bend * bend * k * 0.5;
}`;

/** Wind-Uniforms und GLSL in einen Shader hängen (in onBeforeCompile aufrufen, vor project_vertex einsetzen) */
export function windUniforms(sh: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }): void {
  sh.uniforms.uWind = windTime;
  sh.uniforms.uWindK = windStrength;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}`);
}

/** Pflanzen-Material (Sprite über Kreuz) im Wind */
export function windPlant(m: THREE.Material): void {
  m.onBeforeCompile = (sh) => {
    windUniforms(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `${WIND_PLANT}\n#include <project_vertex>`);
  };
  m.customProgramCacheKey = () => 'wind-plant';
}
