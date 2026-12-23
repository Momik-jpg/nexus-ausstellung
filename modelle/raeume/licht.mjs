// Lichtrechner: Wegverfolgung über Dreiecke, für Räume und Halle (Aufruf in backen.mjs und backen-halle.mjs).
/** Strahlenbaum über Dreiecke (Teilung nach Oberfläche, 12 Fächer) */
function baum(tri) {
  const n = tri.length / 9, idx = new Uint32Array(n), c = new Float32Array(n * 3), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { idx[i] = i; for (let a = 0; a < 3; a++) { const p = tri[i * 9 + a], q = tri[i * 9 + 3 + a], r = tri[i * 9 + 6 + a]; lo[i * 3 + a] = Math.min(p, q, r); hi[i * 3 + a] = Math.max(p, q, r); c[i * 3 + a] = (lo[i * 3 + a] + hi[i * 3 + a]) / 2; } }
  const box = new Float32Array(n * 12), info = new Int32Array(n * 4); let k = 1;
  const flaeche = (b) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; };
  const leer = () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  const stapel = [[0, 0, n]];
  while (stapel.length) {
    const [k0, a, b] = stapel.pop(), bb = leer(), cb = leer();
    for (let i = a; i < b; i++) for (let d = 0; d < 3; d++) { const t = idx[i] * 3 + d; bb[d] = Math.min(bb[d], lo[t]); bb[d + 3] = Math.max(bb[d + 3], hi[t]); cb[d] = Math.min(cb[d], c[t]); cb[d + 3] = Math.max(cb[d + 3], c[t]); }
    box.set(bb, k0 * 6);
    let best = Infinity, bd = -1, bs = 0;
    if (b - a > 4) for (let d = 0; d < 3; d++) {
      const w = cb[d + 3] - cb[d]; if (w < 1e-6) continue;
      const F = 12, fb = Array.from({ length: F }, leer), fn = new Int32Array(F);
      for (let i = a; i < b; i++) { const t = idx[i], f = Math.min(F - 1, Math.floor((c[t * 3 + d] - cb[d]) / w * F)); fn[f]++; for (let e = 0; e < 3; e++) { fb[f][e] = Math.min(fb[f][e], lo[t * 3 + e]); fb[f][e + 3] = Math.max(fb[f][e + 3], hi[t * 3 + e]); } }
      for (let s = 1; s < F; s++) { const l = leer(), r = leer(); let nl = 0, nr = 0; for (let f = 0; f < F; f++) { const z = f < s ? l : r; if (f < s) nl += fn[f]; else nr += fn[f]; for (let e = 0; e < 3; e++) { z[e] = Math.min(z[e], fb[f][e]); z[e + 3] = Math.max(z[e + 3], fb[f][e + 3]); } } const kosten = flaeche(l) * nl + flaeche(r) * nr; if (nl && nr && kosten < best) { best = kosten; bd = d; bs = cb[d] + w * s / F; } }
    }
    if (bd < 0) { info[k0 * 2] = -(a + 1); info[k0 * 2 + 1] = b - a; continue; }
    let i = a, j = b - 1; while (i <= j) { if (c[idx[i] * 3 + bd] < bs) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j--] = t; } }
    if (i === a || i === b) i = (a + b) >> 1;
    info[k0 * 2] = k; stapel.push([k, a, i], [k + 1, i, b]); k += 2;
  }
  const st = new Int32Array(96), treffer = { t: 0, i: -1 };
  /** Nächster Treffer bis `max`; mit `irgend` genügt der erste */
  return (ox, oy, oz, dx, dy, dz, max, irgend) => {
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let sp = 0, bestT = max, bestI = -1; st[sp++] = 0;
    while (sp) {
      const q = st[--sp], b = q * 6;
      let t0 = (box[b] - ox) * ix, t1 = (box[b + 3] - ox) * ix, u; if (t0 > t1) { u = t0; t0 = t1; t1 = u; }
      let y0 = (box[b + 1] - oy) * iy, y1 = (box[b + 4] - oy) * iy; if (y0 > y1) { u = y0; y0 = y1; y1 = u; } if (y0 > t0) t0 = y0; if (y1 < t1) t1 = y1;
      let z0 = (box[b + 2] - oz) * iz, z1 = (box[b + 5] - oz) * iz; if (z0 > z1) { u = z0; z0 = z1; z1 = u; } if (z0 > t0) t0 = z0; if (z1 < t1) t1 = z1;
      if (t1 < Math.max(t0, 0) - 1e-6 || t0 > bestT) continue;
      const a = info[q * 2];
      if (a >= 0) { st[sp++] = a; st[sp++] = a + 1; continue; }
      for (let i = -a - 1, e = i + info[q * 2 + 1]; i < e; i++) {
        const f = idx[i] * 9, ax = tri[f], ay = tri[f + 1], az = tri[f + 2], e1x = tri[f + 3] - ax, e1y = tri[f + 4] - ay, e1z = tri[f + 5] - az, e2x = tri[f + 6] - ax, e2y = tri[f + 7] - ay, e2z = tri[f + 8] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, uu = (sx * px + sy * py + sz * pz) * inv; if (uu < 0 || uu > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, vv = (dx * qx + dy * qy + dz * qz) * inv; if (vv < 0 || uu + vv > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 1e-4 && t < bestT) { bestT = t; bestI = idx[i]; if (irgend) return treffer; }
      }
    }
    if (bestI < 0) return null;
    treffer.t = bestT; treffer.i = bestI; return treffer;
  };
}

/**
 * @param TR Dreiecke (9 Zahlen je Dreieck), @param AL Rückstrahlung je Dreieck (rgb)
 * @param L Lichter: strahler (pos, ziel, staerke in cd, winkel, rand), lampe (pos, staerke, r), flaeche (pos, u, v, n, staerke).
 *          `nurRueckwurf` = das direkte Licht zeichnet die Ausstellung selbst
 * @param o rnd = Zufall; sonne(x, z) = fällt dort Sonne ein; himmel(dx, dy, dz) = Licht ausserhalb; grund = kleiner fester
 *          Anteil für die Rückwürfe jenseits des dritten, damit Decken und Ecken lesbar bleiben
 */
export function rechner(TR, AL, L, { rnd, sonne, himmel, grund }) {
  const schuss = baum(TR);
  for (const l of L) { if (l.art === 'strahler') { const d = l.ziel.map((v, i) => v - l.pos[i]), n = Math.hypot(...d); l.d = d.map((v) => v / n); l.c1 = Math.cos(l.winkel); l.c0 = Math.cos(l.winkel * (1 - l.rand)); } if (l.art === 'flaeche') l.a = 4 * Math.hypot(...l.u) * Math.hypot(...l.v); }
  /** Ungestörter Beitrag eines Lichts an p mit Normale n; Ort der Lichtquelle in Q */
  const Q = [0, 0, 0];
  const beitrag = (l, px, py, pz, nx, ny, nz, weich, i = 0, k = 1) => {
    let qx = l.pos[0], qy = l.pos[1], qz = l.pos[2];
    if (l.art === 'flaeche') { const a = (i % k + rnd()) / k * 2 - 1, b = (Math.floor(i / k) % k + rnd()) / k * 2 - 1; qx += l.u[0] * a + l.v[0] * b; qy += l.u[1] * a + l.v[1] * b; qz += l.u[2] * a + l.v[2] * b; }
    else if (weich) { const R = l.r ?? 0.05; qx += (rnd() * 2 - 1) * R; qy += (rnd() * 2 - 1) * R; qz += (rnd() * 2 - 1) * R; }
    const dx = qx - px, dy = qy - py, dz = qz - pz, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), c = (dx * nx + dy * ny + dz * nz) / d; if (c <= 0) return 0;
    Q[0] = qx; Q[1] = qy; Q[2] = qz;
    if (l.art === 'strahler') { const k = -(dx * l.d[0] + dy * l.d[1] + dz * l.d[2]) / d; if (k <= l.c1) return 0; let s = Math.min(1, (k - l.c1) / (l.c0 - l.c1)); s = s * s * (3 - 2 * s); return l.staerke * c * s / Math.max(d2, 0.02); }
    if (l.art === 'flaeche') { const k = -(dx * l.n[0] + dy * l.n[1] + dz * l.n[2]) / d; return k <= 0 ? 0 : l.staerke * c * k * l.a / Math.max(d2, 0.06); }
    return l.staerke * c / Math.max(d2, 0.03);
  };
  const frei = (px, py, pz) => { const dx = Q[0] - px, dy = Q[1] - py, dz = Q[2] - pz, d = Math.hypot(dx, dy, dz); return !schuss(px, py, pz, dx / d, dy / d, dz / d, d - 0.03, true); };
  /** Ist das Licht so weit weg, dass es am Punkt nichts mehr ausmacht? */
  const fern = (l, x, y, z) => { const dx = l.pos[0] - x, dy = l.pos[1] - y, dz = l.pos[2] - z; l.weit ??= l.art === 'flaeche' ? Math.hypot(...l.u) + Math.hypot(...l.v) : 0; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - l.weit; return d > 3 && l.staerke * (l.a ?? 1) < 0.004 * d * d; };
  /** Direktes Licht mit weichen Schatten → out. `vek` (3 Zahlen) sammelt dazu, aus welcher Richtung es kommt:
   *  Strahldichte mal Richtung. Damit weiss die Ausstellung, wie hell eine leicht gekippte Stelle (Fuge, Maserung) wäre. */
  const direkt = (px, py, pz, nx, ny, nz, proben, out, vek) => {
    out[0] = out[1] = out[2] = 0;
    for (const l of L) { if (l.nurRueckwurf || fern(l, px, py, pz)) continue; // Leuchtflächen in gleich grosse Felder teilen und je Feld eine Probe: gleiches Ergebnis mit viel weniger Rauschen
      const k = l.art === 'flaeche' ? Math.max(2, Math.round(Math.sqrt(proben * 1.6))) : 1, n = l.art === 'strahler' ? Math.max(1, proben >> 1) : k > 1 ? k * k : proben; const hell = (l.ton[0] * 0.3 + l.ton[1] * 0.6 + l.ton[2] * 0.1) / n; let s = 0; for (let i = 0; i < n; i++) { const e = beitrag(l, px, py, pz, nx, ny, nz, true, i, k); if (e > 0.001 && frei(px, py, pz)) { s += e; if (vek) { const x = Q[0] - px, y = Q[1] - py, z = Q[2] - pz, w = e * hell / Math.max(0.05 * Math.hypot(x, y, z), x * nx + y * ny + z * nz); vek[0] += x * w; vek[1] += y * w; vek[2] += z * w; } } else if (e === 0 && i === 0 && l.art !== 'flaeche') break; } s /= n; out[0] += l.ton[0] * s; out[1] += l.ton[1] * s; out[2] += l.ton[2] * s; }
  };
  const gew = new Float32Array(L.length), SONNE = 4.2;
  // Weiche Obergrenze: Keine Stelle wird heller als rund 3, nichts blendet
  const deckeln = (a, i) => { const m = Math.max(a[i], a[i + 1], a[i + 2]); if (m > 1.5) { const k = (1.5 + 1.5 * (1 - Math.exp(-(m - 1.5) / 1.5))) / m; a[i] *= k; a[i + 1] *= k; a[i + 2] *= k; } };
  /** Licht aus der Umgebung: `n` Wege mit bis zu drei Rückwürfen; out[3] = wie frei die Stelle liegt */
  const umgebung = (px, py, pz, nx, ny, nz, n, out, vek) => {
    out[0] = out[1] = out[2] = out[3] = 0; const dreh = rnd(), dreh2 = rnd();
    for (let s = 0; s < n; s++) {
      let ox = px, oy = py, oz = pz, mx = nx, my = ny, mz = nz, a = 1, b = 1, c = 1; const vorher = out[0] * 0.3 + out[1] * 0.6 + out[2] * 0.1; let r0 = 0, r1 = 0, r2 = 0, r3 = 1;
      for (let tiefe = 0; tiefe < 3; tiefe++) {
        const u = tiefe ? rnd() : (s + 0.5) / n, v = tiefe ? rnd() : (s * 0.6180339887 + dreh) % 1, w = v * 6.283185, R = Math.sqrt(tiefe ? u : (u + dreh2 / n) % 1), zz = Math.sqrt(Math.max(0, 1 - R * R)), sg = mz >= 0 ? 1 : -1, aa = -1 / (sg + mz), bb = mx * my * aa, x = Math.cos(w) * R, y = Math.sin(w) * R;
        const dx = x * (1 + sg * mx * mx * aa) + y * bb + zz * mx, dy = x * sg * bb + y * (sg + my * my * aa) + zz * my, dz = -x * sg * mx - y * my + zz * mz; if (!tiefe) { r0 = dx; r1 = dy; r2 = dz; r3 = Math.max(0.2, zz); }
        const t = schuss(ox, oy, oz, dx, dy, dz, 40, false);
        if (!t) { if (tiefe === 0) out[3] += 1; const w = himmel(dx, dy, dz); if (w) { out[0] += a * w[0]; out[1] += b * w[1]; out[2] += c * w[2]; } break; }
        if (tiefe === 0) out[3] += Math.min(1, t.t / 1.3);
        const f = t.i * 9, g = t.i * 3; ox += dx * t.t; oy += dy * t.t; oz += dz * t.t;
        const e1x = TR[f + 3] - TR[f], e1y = TR[f + 4] - TR[f + 1], e1z = TR[f + 5] - TR[f + 2], e2x = TR[f + 6] - TR[f], e2y = TR[f + 7] - TR[f + 1], e2z = TR[f + 8] - TR[f + 2];
        mx = e1y * e2z - e1z * e2y; my = e1z * e2x - e1x * e2z; mz = e1x * e2y - e1y * e2x; let l = Math.hypot(mx, my, mz) || 1; if (mx * dx + my * dy + mz * dz > 0) l = -l; mx /= l; my /= l; mz /= l;
        ox += mx * 0.004; oy += my * 0.004; oz += mz * 0.004; a *= AL[g]; b *= AL[g + 1]; c *= AL[g + 2];
        // Ein Licht auslosen, im Verhältnis zu seinem Beitrag
        let sum = 0; for (let i = 0; i < L.length; i++) sum += gew[i] = fern(L[i], ox, oy, oz) ? 0 : beitrag(L[i], ox, oy, oz, mx, my, mz, false);
        if (sum > 0) { let z = rnd() * sum, i = 0; while (i < L.length - 1 && (z -= gew[i]) > 0) i++; const q = L[i], e = beitrag(q, ox, oy, oz, mx, my, mz, false); if (e > 0 && frei(ox, oy, oz)) { const k = Math.min(3, sum / Math.PI * (e / gew[i])); /* seltene Ausreisser kappen */ out[0] += a * q.ton[0] * k; out[1] += b * q.ton[1] * k; out[2] += c * q.ton[2] * k; } }
        if (my > 0.1 && sonne(ox, oz) && !schuss(ox, oy, oz, 0, 1, 0, 30, true)) { const k = SONNE * my / Math.PI; out[0] += a * k; out[1] += b * k * 0.93; out[2] += c * k * 0.84; }
      }
      if (vek) { const w = (out[0] * 0.3 + out[1] * 0.6 + out[2] * 0.1 - vorher) * Math.PI / n / r3; vek[0] += r0 * w; vek[1] += r1 * w; vek[2] += r2 * w; }
    }
    // Mittelwert der Strahldichte mal π = Beleuchtungsstärke
    out[3] /= n; for (let i = 0; i < 3; i++) out[i] = out[i] * Math.PI / n + grund[i] * out[3];
    if (vek) { const g = (grund[0] * 0.3 + grund[1] * 0.6 + grund[2] * 0.1) * out[3]; vek[0] += nx * g; vek[1] += ny * g; vek[2] += nz * g; }
  };

  /** Neigung des Lichts gegen die Fläche, entlang ihrer beiden Achsen, als Bildwerte 0..1 (0,5 = kommt von allen Seiten gleich) */
  const neigung = (v, n) => {
    const s = Math.max(1e-4, v[0] * n[0] + v[1] * n[1] + v[2] * n[2]), [a, b] = Math.abs(n[1]) > 0.5 ? [0, 2] : Math.abs(n[2]) > 0.5 ? [0, 1] : [2, 1];
    return [v[a], v[b]].map((x) => Math.min(1, Math.max(0, 0.5 + x / s / 4)));
  };
  return { direkt, umgebung, deckeln, schuss, neigung };
}
