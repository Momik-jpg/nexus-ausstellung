// Regressionsbaum (CART) wie in LB259: teilt die Daten dort, wo die Summe der quadratischen Fehler am stärksten sinkt.
// Ohne DOM und three.js, damit tests/tree.test.mts ihn in Node prüfen kann.

export interface Row { x: number[]; y: number }
export interface Node { value: number; n: number; feature?: number; threshold?: number; left?: Node; right?: Node }

const mean = (rows: Row[]) => rows.reduce((s, r) => s + r.y, 0) / rows.length;

export function fitTree(rows: Row[], depth: number, minLeaf = 10): Node {
  const node: Node = { value: mean(rows), n: rows.length };
  if (depth <= 0 || rows.length < minLeaf * 2) return node;
  let best = Infinity;
  const total = rows.reduce((s, r) => s + r.y, 0);
  for (let f = 0; f < rows[0].x.length; f++) {
    const sorted = [...rows].sort((a, b) => a.x[f] - b.x[f]);
    let sum = 0;
    for (let i = 1; i < sorted.length; i++) {
      sum += sorted[i - 1].y;
      if (i < minLeaf || sorted.length - i < minLeaf || sorted[i].x[f] === sorted[i - 1].x[f]) continue;
      // Quadratsumme bis auf einen festen Anteil: kleiner ist besser
      const cost = -(sum * sum / i + (total - sum) ** 2 / (sorted.length - i));
      if (cost < best - 1e-9) { best = cost; node.feature = f; node.threshold = (sorted[i].x[f] + sorted[i - 1].x[f]) / 2; }
    }
  }
  if (node.feature === undefined) return node;
  const { feature, threshold } = node as Required<Node>;
  node.left = fitTree(rows.filter((r) => r.x[feature] <= threshold), depth - 1, minLeaf);
  node.right = fitTree(rows.filter((r) => r.x[feature] > threshold), depth - 1, minLeaf);
  return node;
}

export function predictTree(n: Node, x: number[]): number {
  while (n.left && n.right) n = x[n.feature!] <= n.threshold! ? n.left : n.right;
  return n.value;
}

export const leaves = (n: Node): number => (n.left && n.right ? leaves(n.left) + leaves(n.right) : 1);

/** Lineare Regression (kleinste Quadrate) über die Normalgleichungen; Merkmale werden vorher standardisiert */
export function fitLinear(rows: Row[]): (x: number[]) => number {
  const k = rows[0].x.length, n = rows.length;
  const mu = Array.from({ length: k }, (_, f) => rows.reduce((s, r) => s + r.x[f], 0) / n);
  const sd = mu.map((m, f) => Math.sqrt(rows.reduce((s, r) => s + (r.x[f] - m) ** 2, 0) / n) || 1);
  const z = (x: number[]) => [1, ...x.map((v, f) => (v - mu[f]) / sd[f])];
  const A = Array.from({ length: k + 1 }, () => new Array<number>(k + 2).fill(0));
  for (const r of rows) { const v = z(r.x); for (let i = 0; i <= k; i++) { for (let j = 0; j <= k; j++) A[i][j] += v[i] * v[j]; A[i][k + 1] += v[i] * r.y; } }
  for (let i = 0; i <= k; i++) {
    let p = i;
    for (let j = i + 1; j <= k; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
    [A[i], A[p]] = [A[p], A[i]];
    for (let j = 0; j <= k; j++) if (j !== i) { const q = A[j][i] / A[i][i]; for (let c = i; c <= k + 1; c++) A[j][c] -= q * A[i][c]; }
  }
  const w = A.map((row, i) => row[k + 1] / row[i]);
  return (x) => z(x).reduce((s, v, i) => s + v * w[i], 0);
}

/** Mittlerer absoluter Fehler */
export const mae = (rows: Row[], f: (x: number[]) => number): number => rows.reduce((s, r) => s + Math.abs(f(r.x) - r.y), 0) / rows.length;
