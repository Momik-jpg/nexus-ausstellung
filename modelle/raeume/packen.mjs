// Dateiformat der gebackenen Teile: gzip über [Länge des Kopfs, Kopf als JSON, Zahlenfelder].
// Lage auf 16 Bit im Hüllwürfel gerundet, Normale, Farbe und Licht auf 8 Bit (Farbe und Licht als Wurzel).
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const MIT_UV = new Set(['holz', 'putz', 'stein', 'ziegel', 'fliese', 'loch', 'stoff', 'teppich', 'diele', 'schiefer', 'spielteppich']);
export const wurzel = (v, max) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v / max))));

/** @param fertig [{ stoff, t, n, licht }] mit licht = rgb + Freiheit je Punkt */
export function schreiben(pfad, kopf, fertig, max) {
  kopf.teile = [];
  const stuecke = []; let ort = 0, punkte = 0, dreiecke = 0;
  const ablegen = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), rest = (4 - b.length % 4) % 4, o0 = ort; stuecke.push(b, Buffer.alloc(rest)); ort += b.length + rest; return o0; };
  for (const { stoff, t, n, licht } of fertig) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], t.pos[i]); hi[i % 3] = Math.max(hi[i % 3], t.pos[i]); }
    const s = Math.max(...lo.map((v, i) => hi[i] - v)), P = new Uint16Array(n * 4), N = new Int8Array(n * 4), F = new Uint8Array(n * 4), Li = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { P[i * 4 + c] = Math.round((t.pos[i * 3 + c] - lo[c]) / s * 65535); N[i * 4 + c] = Math.round(t.nor[i * 3 + c] * 127); F[i * 4 + c] = Math.round(255 * Math.sqrt(t.ton[i * 3 + c])); Li[i * 4 + c] = wurzel(licht[i * 4 + c], max); } Li[i * 4 + 3] = Math.round(255 * licht[i * 4 + 3]); }
    const q = { o: stoff, n, i: t.idx.length, lo: lo.map((v) => +v.toFixed(5)), s: +s.toFixed(5), pos: ablegen(P), nor: ablegen(N), ton: ablegen(F), licht: ablegen(Li), idx: ablegen(n > 65535 ? Uint32Array.from(t.idx) : Uint16Array.from(t.idx)) };
    if (MIT_UV.has(stoff)) q.uv = ablegen(Float32Array.from(t.uv.map((v) => Math.round(v * 500) / 500)));
    kopf.teile.push(q); punkte += n; dreiecke += t.idx.length / 3;
  }
  let k = Buffer.from(JSON.stringify(kopf)); k = Buffer.concat([k, Buffer.alloc((4 - k.length % 4) % 4, 32)]);
  const datei = gzipSync(Buffer.concat([Buffer.from(Uint32Array.of(k.length).buffer), k, ...stuecke]), { level: 9 }); writeFileSync(pfad, datei);
  return `${punkte} Punkte, ${dreiecke} Dreiecke, ${(datei.length / 1024).toFixed(0)} KB`;
}
