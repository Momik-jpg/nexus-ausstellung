// Kreaturen in Raum 01. Namen, Lebenspunkte, Trefferkasten und Grösse stehen so im Bestiarium des Mods UMR.
import type { Ground } from './habitat';

export type MobId = 'corrupted_silverfish' | 'void_reaper' | 'witch_boss' | 'rooted_husk' | 'frost_stray' | 'living_polar_bear' | 'web_cave_spider' | 'living_axolotl';
export interface Mob {
  id: MobId; name: string; kind: string; text: string; can: string;
  hp: number; box: [number, number];
  /** Grösse im Spiel: Faktor auf das Modell (16 Pixel = 1 Block) */
  scale: number;
  glow: boolean; ground: Ground;
  /** Bezeichnung der drei Animationen, falls sie nicht Ruhe, Laufen und Angriff heissen */
  walk?: string; attack?: string;
}
export const MOBS: Mob[] = [
  { id: 'corrupted_silverfish', name: 'Verderbter Silberfisch', kind: 'Leere', hp: 14, box: [0.72, 0.5], scale: 0.9, glow: false, ground: 'stein',
    text: 'Silberfisch mit Kristallen im Panzer.', can: 'Kristallsprung, Kristall-Nova, Flucht durch Wände' },
  { id: 'void_reaper', name: 'Leerensensenmann', kind: 'Leere', hp: 180, box: [0.7, 2], scale: 1, glow: true, ground: 'leere', walk: 'Schweben', attack: 'Sensenhieb',
    text: 'Schwebender Schnitter mit Kapuze, Sichelsense und drei kreisenden Seelenlichtern.', can: 'Sensenspalter, Leerenriss, Todesmal, Fesselschlinge, Lebensentzug, Schattenschritt' },
  { id: 'witch_boss', name: 'Hexe des Lebens', kind: 'Lebendig, Endgegner', hp: 240, box: [1.15, 1.95], scale: 1, glow: true, ground: 'sumpf',
    text: 'Uralte, gebeugte Hexe mit krummem Hut. Der Kampf hat drei Phasen.', can: 'Trank-Salve, Kesselregen, Hexenkreis, Verwandlungsfluch, Dornenkerker, Spiegelbilder' },
  { id: 'rooted_husk', name: 'Verwurzelter Wüstenzombie', kind: 'Lebendig', hp: 32, box: [1.1, 2.15], scale: 1, glow: true, ground: 'sand', attack: 'Axthieb',
    text: 'Halb toter Wanderer, halb lebender Baum, mit Wurzelgeweih und Holzfälleraxt.', can: 'Beidhändiger Axthieb über den Kopf' },
  { id: 'frost_stray', name: 'Frost-Eiswanderer', kind: 'Lebendig', hp: 34, box: [1.1, 1.95], scale: 1, glow: true, ground: 'schnee', attack: 'Bogenschuss',
    text: 'Bogenschütze der Eiswüste im zerlumpten Mantel, mit einer Krone aus Eis.', can: 'Eispfeil mit Verlangsamung, aufgeladene Eissalve' },
  { id: 'living_polar_bear', name: 'Lebendiger Eisbär', kind: 'Lebendig', hp: 36, box: [1.9, 1.4], scale: 1, glow: false, ground: 'schnee', attack: 'Prankenhieb',
    text: 'Eisbär im echten Körperbau: langer Hals, hohe Hüfte, breite Pfoten.', can: 'Sprintangriff, Aufrichten und Prankenhieb' },
  { id: 'web_cave_spider', name: 'Netz-Höhlenspinne', kind: 'Lebendig', hp: 22, box: [1.3, 0.56], scale: 0.7, glow: true, ground: 'stein', attack: 'Biss',
    text: 'Höhlenspinne mit eingesponnenem Hinterleib.', can: 'Netzschuss, Netzfalle am Boden, Giftbiss' },
  { id: 'living_axolotl', name: 'Lebendiger Axolotl', kind: 'Lebendig', hp: 20, box: [1.6, 0.65], scale: 1, glow: false, ground: 'moos', attack: 'Biss',
    text: 'Heller Axolotl mit drei Kiemenästen auf jeder Seite.', can: 'Blasenstoss, Biss, verteidigt Freunde unter Wasser' }
];
