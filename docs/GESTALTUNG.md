# Gestaltungstokens und geprüfte Kontraste

Stand 2. Dezember 2026. Die Tokens stehen in `src/styles.css` unter `:root`. Die Kontraste sind aus den
Farbwerten berechnet (WCAG-Formel für relative Leuchtdichte), nicht geschätzt.

## Richtung

Warme Galerie: heller ruhiger Putz, Eiche, Pflanzen und Tageslicht in der 3D-Szene. Die Bedienflächen darüber
sind dunkel und deckend (92 % Deckkraft), damit Text unabhängig vom Bild dahinter lesbar bleibt. Ein einziger
warmer Akzent (Amber) markiert Hauptaktion, Fokus und Auswahl.

## Farben

| Token | Wert | Verwendung |
|---|---|---|
| `--bg` | `#0b0b0c` | Seitenhintergrund |
| `--surface` | `#151518` | Panels, Dialoge |
| `--surface-2` | `#1c1c20` | Hover, eingebettete Flächen |
| `--surface-3` | `#232328` | gedrückte Flächen |
| `--ink` | `#f3f3ef` | Fliesstext, Titel |
| `--ink-2` | `#d2d2d6` | Zweittext |
| `--ink-3` | `#b4b4bc` | Beschriftungen, Hinweise |
| `--signal` | `#ff9f57` | Akzent: Hauptaktion, Fokus, Auswahl |
| `--signal-ink` | `#0b0b0c` | Text auf Akzentflächen |
| `--ok` | `#7fd6a8` | Status «in Entwicklung», Erfolg |
| `--line` | `#797981` | Konturen von Bedienelementen |
| `--line-soft` | `#35353c` | dekorative Trennlinien |

## Kontraste

Text, Ziel mindestens 4,5:1:

| Vordergrund | auf `--bg` | auf `--surface` | auf `--surface-2` | auf `--surface-3` |
|---|---|---|---|---|
| `--ink` | 17,7 | 16,4 | 15,3 | 14,1 |
| `--ink-2` | 13,1 | 12,1 | 11,3 | 10,4 |
| `--ink-3` | 9,6 | 8,8 | 8,2 | 7,6 |
| `--signal` | 9,7 | 9,0 | 8,4 | 7,7 |
| `--ok` | 11,3 | 10,5 | 9,8 | 9,0 |

- `--signal-ink` auf `--signal`: 9,7.
- Zeilenvergleich im Versionstisch: `--ink` auf der grünen Fläche 11,9, auf der roten 13,0. Plus und Minus
  tragen die Bedeutung zusätzlich als Zeichen.

Konturen von Bedienelementen, Ziel mindestens 3:1: `--line` erreicht 4,6 auf `--bg`, 4,2 auf `--surface`,
3,9 auf `--surface-2` und 3,6 auf `--surface-3`.

`--line-soft` (1,6 und 1,5) ist nur dekorativ; kein Bedienelement ist allein daran erkennbar.

Nicht berechnet: Text auf halbtransparenten Flächen über der bewegten 3D-Szene (die Flächen decken 92 %) und
die Schilder und Tafeln in der 3D-Szene selbst.

## Schrift, Abstände, Bewegung

- **Schrift:** IBM Plex Sans für Text und Titel, IBM Plex Mono für Beschriftungen und Messwerte. Grundgrösse 16 px,
  Zeilenhöhe 1,55; Fliesstext ist auf rund 62 Zeichen Breite begrenzt.
- **Abstände:** `--s1` bis `--s8` = 4, 8, 12, 16, 24, 32, 48, 64 px.
- **Radius:** `--r` = 2 px, bewusst kantig.
- **Bewegung:** `--t-fast` 150 ms für Zustandswechsel, `--t-panel` 240 ms für Panels, Kurve `--ease`.
  Bei «Bewegung reduzieren» und `prefers-reduced-motion` entfallen Übergänge, Kamerafahrten und Parallaxe.
- **Tippziele:** mindestens 44 × 44 px auf Geräten mit Fingerbedienung (`any-pointer: coarse`) und unter 760 px Breite.
- **Grosse Bildschirme:** Die Oberfläche wächst über `--zoom` in Stufen mit (ab 2300 × 1700 CSS-Pixeln).

## Raumthemen

Die Leitfarben der Räume stehen in `src/world/themes.ts`. Sie erscheinen als Licht und auf Schildern in der
3D-Szene, nicht als Textfarbe in der Bedienoberfläche.
