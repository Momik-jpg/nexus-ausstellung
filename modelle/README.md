# Modelle der Exponate

Die Quellen der Möbel, Geräte und Figuren in den elf Räumen. Alle Formen sind für NEXUS geschrieben; es stecken keine
fremden Modelle darin. Ergebnis ist eine Datei, `public/models/ausstellung.pack` (ein gzip-gepacktes GLB).

| Datei | Raum | Inhalt |
|---|---|---|
| `labor.sculta` | 01 | Mikroskop, Glasglocke, Probengläser, Schubladenkorpus |
| `ferrum.sculta` | 02 | Hauptplatine, Prozessorkühler mit Kupferrohren |
| `agenten.sculta` | 03 | Roboter, Ladestation, Koordinator |
| `spielhalle.sculta` | 04 | Spielautomat, Steuerpult, Planetarium |
| `server.sculta` | 05 | Rack, Platten- und Rechnereinschub, Kabeltrasse, Arbeitsplatz |
| `uhr.sculta` | 06 | Standuhr mit passendem Räderwerk (96, 72, 48 und 16 Zähne, Modul 12 mm) |
| `klasse.sculta` | 07, 08 | Pult, Stuhl, Laptop, Sender, Hocker |
| `waffenkammer.sculta` | 09 | Amboss, Hammer, Rundschild, Schwert, Ständer mit Stangenwaffen |
| `tresor.sculta` | 10 | Tresortür mit Handrad |
| `theater.pipe` | 11 | Baum, Tänzerin, gotischer Bogen, Theaterscheinwerfer |
| `raum.sculta` | alle | Sitzbank |

## Bauen

Die `.sculta`-Dateien baut [Sculta](https://github.com/wrong-nebula/sculta) (GPL-3.0), die `.pipe`-Datei
[Bob](https://github.com/Bndrwe/bob) (MIT). Beide sind Kommandozeilenprogramme und kein Teil dieses Projekts; ins
Repository kommen nur die Quellen und die gebaute Datei.

```
SCULTA=sculta BOB=bob node modelle/bauen.mjs
```

Der Autor von Bob ist nicht bekannt. Bob lief darum nur in einem abgeschotteten Container: ohne Netz, ohne Rechte und mit
Schreibzugriff auf einen einzigen Ordner (`BOB_TMP`).

## Regeln

- Einheit Meter, z zeigt nach oben, vorne ist −y. In NEXUS wird daraus y nach oben und vorne +z.
- `gruppe_teil = material(form)`: Alle Teile mit gleichem Wort vor dem ersten `_` bilden eine Gruppe und kommen als
  `datei/gruppe` in NEXUS an, je Material ein Zeichenaufruf. Bewegliche Teile stehen in `SINGLE` in `bauen.mjs`.
- Die Materialien stehen in `_material.sculta`; `src/world/models.ts` ersetzt sie durch die Materialien der Halle.
- Lädt die Datei nicht, zeigen die Räume einfache Formen, alle Demos bleiben bedienbar.

## Gegenstände aus UMR

`node modelle/umr.mjs <Pfad zum UMR-Klon>` liest Waffen, Rüstungen und Trophäe aus der Mod und schreibt
`public/models/umr/gegenstaende.json` samt Texturen. `src/world/gear.ts` lädt sie. Lizenz und Herkunft:
`public/models/umr/HERKUNFT.txt`. Texturen von Mojang sind nicht enthalten.
