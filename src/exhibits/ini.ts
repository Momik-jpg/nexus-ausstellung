// Sichere Änderungen an Server-Konfigurationen für Raum 05, nach den eigenen Werkzeugen zum ARK-Server:
// nichts entfernen, nichts umsortieren, jede Änderung klein und einzeln geprüft. Ohne Abhängigkeiten, damit es testbar ist.

export interface Step { name: string; short: string; /** Bestehende Werte ändern */ set?: Record<string, string>; /** Neue Zeilen nach einem Schlüssel */ after?: { key: string; lines: string[] }; /** Neue Abschnitte ans Ende */ append?: string[] }

/** Auszug der Serverdatei vor den Änderungen, ohne Namen und Zugangsdaten */
export const BASE = `[ServerSettings]
ShowFloatingDamageText=False
serverPVE=True
AllowFlyerCarryPvE=False
DisableStructureDecayPvE=False
PreventTribeAlliances=False
OverrideOfficialDifficulty=1.000000
DifficultyOffset=0.200000

[SessionSettings]
SessionName=Mein ARK-Server

[MessageOfTheDay]
Duration=20`.split('\n');

/** Ältere, kleinere Datei: So sah die Vorlage aus, die nie als Ganzes hochgeladen werden darf */
export const OLD = `[ServerSettings]
serverPVE=True
DifficultyOffset=1.000000

[SessionSettings]
SessionName=Mein ARK-Server`.split('\n');

/** Die Änderungen in der Reihenfolge des Projekts; lange Abschnitte sind gekürzt */
export const STEPS: Step[] = [
  { name: 'Schwierigkeit und Raten', short: 'Raten', set: { 'ServerSettings.OverrideOfficialDifficulty': '5.000000', 'ServerSettings.DifficultyOffset': '1.000000' }, after: { key: 'ServerSettings.DifficultyOffset', lines: ['XPMultiplier=3.000000', 'TamingSpeedMultiplier=5.000000', 'HarvestAmountMultiplier=4.000000'] } },
  { name: 'Eigene Level', short: 'Level', append: ['[CustomLevelDistrib]', 'MinLevel=1.000000', 'MaxLevel=30.000000', 'WantsEqualLevels=True', 'PreventTitan=True'] },
  { name: 'Fernglas und Rettung', short: 'Fernglas', append: ['[AwesomeSpyGlass]', 'AllowGPS=True', 'AllowCrosshair=True', '', '[DeathRecovery]', 'DisableDecay=True'] },
  { name: 'Seltene Sichtungen', short: 'Sichtungen', append: ['[RareSightings]', 'SightingMinLevel=150', 'SightingMaxLevel=150', 'MaxSimultaneousSightings=1'] },
  { name: 'Dino-Mods', short: 'Dinos', append: ['[BetterDinos]', 'WildBabies=True', 'WildChanceOfBaby=0.080000', '', '[PaleoArk]', 'GigaBerserkThreshold=2'] }
];

const SECTION = /^\s*\[([^\]]+)\]\s*$/, KEY = /^\s*([^;#][^=]*?)\s*=/;

/** Kennung je Zeile: Abschnitt, «Abschnitt.Schlüssel» oder null für Leeres und Kommentare */
export function tokens(lines: readonly string[]): (string | null)[] {
  let section = '';
  return lines.map((l) => {
    const s = SECTION.exec(l);
    if (s) return `[${section = s[1]}]`;
    const k = KEY.exec(l);
    return k ? `${section}.${k[1]}` : null;
  });
}

/** Wendet einen Schritt an. @throws, wenn ein verlangter Schlüssel fehlt; dann bleibt die Datei, wie sie war */
export function apply(lines: readonly string[], step: Step): string[] {
  const ids = tokens(lines), out: string[] = [], open = new Set([...Object.keys(step.set ?? {}), ...(step.after ? [step.after.key] : [])]);
  lines.forEach((l, i) => {
    const id = ids[i], v = id ? step.set?.[id] : undefined;
    out.push(v === undefined ? l : l.replace(/=.*$/, `=${v}`));
    if (id) open.delete(id);
    if (step.after && id === step.after.key) out.push(...step.after.lines);
  });
  if (open.size) throw new Error(`Schlüssel fehlt: ${[...open].join(', ')}`);
  if (step.append) out.push('', ...step.append);
  return out;
}

export interface Check { ok: boolean; missing: string[]; added: number; changed: number }
/** Vergleicht zwei Fassungen: Jeder alte Schlüssel muss in derselben Reihenfolge noch da sein */
export function check(before: readonly string[], after: readonly string[]): Check {
  const a = tokens(before), b = tokens(after), ids = b.filter((x) => x !== null), had = new Set(ids);
  const missing = a.filter((x): x is string => x !== null && !had.has(x));
  let at = 0, ordered = true;
  for (const id of a) { if (id === null || !had.has(id)) continue; const i = ids.indexOf(id, at); if (i < 0) ordered = false; else at = i + 1; }
  const value = new Map(b.map((id, i) => [id, after[i]]));
  const changed = a.filter((id, i) => id !== null && value.has(id) && value.get(id) !== before[i]).length;
  return { ok: !missing.length && ordered && ids.length === had.size, missing, added: ids.length - (a.filter((x) => x !== null).length - missing.length), changed };
}
