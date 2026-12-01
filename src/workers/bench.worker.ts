// Mikrobenchmark: dieselbe Entity-Aktualisierung mit zwei Datenlayouts.
// AoS = ein JS-Objekt pro Entity, SoA = zusammenhängende Float64Arrays.
// Misst nur dieses Gerät und diesen Browser. Das sind keine Ferrum-Ergebnisse.

interface Req { n: number; steps: number; }

function runAoS(n: number, steps: number): number {
  const ents: { x: number; y: number; z: number; vx: number; vy: number; vz: number }[] = [];
  for (let i = 0; i < n; i++) ents.push({ x: Math.random() * 100, y: Math.random() * 100, z: Math.random() * 100, vx: Math.random() - 0.5, vy: 0, vz: Math.random() - 0.5 });
  const t0 = performance.now();
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < n; i++) {
      const e = ents[i];
      e.vy -= 0.0098;
      e.x += e.vx; e.y += e.vy; e.z += e.vz;
      if (e.y < 0) { e.y = 0; e.vy *= -0.6; }
      if (e.x < 0 || e.x > 100) e.vx = -e.vx;
      if (e.z < 0 || e.z > 100) e.vz = -e.vz;
    }
  }
  return performance.now() - t0;
}

function runSoA(n: number, steps: number): number {
  // Float64 vermeidet die Umrechnung double ↔ float32 bei jedem Zugriff in V8
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n);
  const vx = new Float64Array(n), vy = new Float64Array(n), vz = new Float64Array(n);
  for (let i = 0; i < n; i++) { x[i] = Math.random() * 100; y[i] = Math.random() * 100; z[i] = Math.random() * 100; vx[i] = Math.random() - 0.5; vz[i] = Math.random() - 0.5; }
  const t0 = performance.now();
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < n; i++) {
      vy[i] -= 0.0098;
      x[i] += vx[i]; y[i] += vy[i]; z[i] += vz[i];
      if (y[i] < 0) { y[i] = 0; vy[i] *= -0.6; }
      if (x[i] < 0 || x[i] > 100) vx[i] = -vx[i];
      if (z[i] < 0 || z[i] > 100) vz[i] = -vz[i];
    }
  }
  return performance.now() - t0;
}

self.onmessage = (ev: MessageEvent<Req>) => {
  const { n, steps } = ev.data;
  // Aufwärmen, damit der JIT beide Varianten kompiliert hat
  runAoS(Math.min(n, 5000), 5);
  runSoA(Math.min(n, 5000), 5);
  const aos = runAoS(n, steps);
  const soa = runSoA(n, steps);
  (self as unknown as Worker).postMessage({ aos, soa, n, steps });
};
