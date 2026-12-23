// Holt Kreaturen aus dem Mod-Projekt UMR (github.com/Momik-jpg/UMR) für Raum 01.
//   node modelle/mobs.mjs <Ordner mit UMR>
// Schreibt je Kreatur public/models/umr/mobs/<id>.json (Geometrie und drei Animationen) und die Texturen dazu.
// Zahlen werden auf drei Stellen gerundet, die Texturen bleiben unverändert. Der Silberfisch liegt schon länger daneben.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const umr = process.argv[2];
if (!umr) throw new Error('Aufruf: node modelle/mobs.mjs <Ordner mit UMR>');
const from = `${umr}/Modelle/Blockbench/bestiarium/assets/`;
const out = fileURLToPath(new URL('../public/models/umr/mobs/', import.meta.url));
mkdirSync(out, { recursive: true });

// Clip im Mod → Clip in der Ausstellung
const MOBS = {
  void_reaper: ['idle', 'float_walk', 'cleave'],
  witch_boss: ['idle', 'walk', 'attack'],
  rooted_husk: ['idle', 'walk', 'attack'],
  frost_stray: ['idle', 'walk', 'attack'],
  living_polar_bear: ['idle', 'walk', 'attack'],
  web_cave_spider: ['idle', 'walk', 'attack'],
  living_axolotl: ['idle', 'walk', 'attack']
};
const round = (key, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

for (const [id, names] of Object.entries(MOBS)) {
  const geo = JSON.parse(readFileSync(`${from}${id}.geo.json`, 'utf8'));
  const src = JSON.parse(readFileSync(`${from}${id}.animation.json`, 'utf8')).animations;
  const animations = {};
  ['idle', 'walk', 'attack'].forEach((name, i) => {
    const clip = Object.entries(src).find(([k]) => k.split('.').pop() === names[i]);
    if (!clip) throw new Error(`${id}: ${names[i]} fehlt`);
    const { animation_length, loop, bones } = clip[1];
    // Schlüssel {vector: [x, y, z]} ohne eigene Kurve werden zu [x, y, z]
    const plain = (track) => (track && typeof track === 'object' && !Array.isArray(track)
      ? Object.fromEntries(Object.entries(track).map(([t, k]) => [t, k.vector && Object.keys(k).length === 1 ? k.vector : k])) : track);
    animations[name] = { animation_length, loop, bones: Object.fromEntries(Object.entries(bones).map(([b, tracks]) => [b, Object.fromEntries(Object.entries(tracks).map(([c, t]) => [c, plain(t)]))])) };
  });
  writeFileSync(`${out}${id}.json`, JSON.stringify({ geo, anim: { animations } }, round));
  copyFileSync(`${from}${id}.png`, `${out}${id}.png`);
  if (existsSync(`${from}${id}_glowmask.png`)) copyFileSync(`${from}${id}_glowmask.png`, `${out}${id}_glow.png`);
}
