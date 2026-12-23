// Prüft Regressionsbaum und lineare Regression (Raum 08) gegen scikit-learn 1.10 auf denselben Daten.
// Referenz: DecisionTreeRegressor(max_depth=k, min_samples_leaf=10) und LinearRegression auf public/data/co2.json.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fitLinear, fitTree, leaves, mae, predictTree } from '../src/exhibits/tree.ts';

const d = JSON.parse(readFileSync(new URL('../public/data/co2.json', import.meta.url), 'utf8')) as { laender: string[]; neu: number[]; zeilen: number[][] };
const rows = d.zeilen.map(([c, , pop, gdp, y]) => ({ c, x: [pop, gdp], y }));
const train = rows.filter((r) => !d.neu.includes(r.c)), fresh = rows.filter((r) => d.neu.includes(r.c));
assert.deepEqual([rows.length, d.laender.length, train.length, fresh.length], [1000, 22, 744, 256]);

// Tiefe → Blätter, Fehler bei bekannten und bei neuen Ländern
const REF: [number, number, number, number][] = [[1, 2, 62.719, 54.029], [2, 4, 53.439, 49.871], [3, 5, 46.838, 44.22], [4, 7, 29.24, 29.4], [5, 11, 18.63, 20.523], [6, 18, 14.989, 18.961]];
for (const [depth, n, a, b] of REF) {
  const t = fitTree(train, depth), f = (x: number[]) => predictTree(t, x);
  assert.equal(leaves(t), n, `Blätter bei Tiefe ${depth}`);
  assert.ok(Math.abs(mae(train, f) - a) < 0.01 && Math.abs(mae(fresh, f) - b) < 0.01, `Tiefe ${depth}: ${mae(train, f)} / ${mae(fresh, f)}`);
}
assert.ok(Math.abs(mae(fresh, fitLinear(train)) - 25.06) < 0.01, String(mae(fresh, fitLinear(train))));
console.log('ok Baum und lineare Regression stimmen mit scikit-learn überein');

// Das Modell des Projekts (LB259, validate_model.py): vier Merkmale, Tiefe 6, mittlerer Fehler auf sechs neuen Ländern 16,698 Mt
const four = d.zeilen.map(([c, , pop, , y, gdp, energy, methane]) => ({ c, x: [pop, gdp, energy, methane], y }));
const full = fitTree(four.filter((r) => !d.neu.includes(r.c)), 6), miss = mae(four.filter((r) => d.neu.includes(r.c)), (x) => predictTree(full, x));
assert.ok(Math.abs(miss - 16.698) < 0.05, String(miss));
