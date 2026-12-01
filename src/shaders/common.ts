// Gemeinsame GLSL-Bausteine.

export const NOISE_GLSL = /* glsl */ `
float n_hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float n_noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(n_hash(i + vec3(0,0,0)), n_hash(i + vec3(1,0,0)), f.x),
                 mix(n_hash(i + vec3(0,1,0)), n_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(n_hash(i + vec3(0,0,1)), n_hash(i + vec3(1,0,1)), f.x),
                 mix(n_hash(i + vec3(0,1,1)), n_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float n_fbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * n_noise(p); p *= 2.03; a *= 0.5; }
  return s;
}
`;
