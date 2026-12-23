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

## Fahrzeuge aus Create Vanilla Plus

`node modelle/cvp.mjs` schreibt `public/models/cvp/fahrzeuge.json`. Die Masse sind aus den Java-Renderern der Mod «CVP
Integration» übertragen und stehen im Skript. `src/world/vehicles.ts` baut daraus Traktoren, Anhänger und Anbaugeräte.
Lizenz und Herkunft: `public/models/cvp/HERKUNFT.txt`.

## Räume, Pflanzen und Licht (`raeume/`)

Einrichtung der elf Räume und des Gangs, geschrieben als Code (three.js in Node), dazu ein eigener Lichtrechner.

| Datei | Inhalt |
|---|---|
| `raeume1.mjs`, `raeume2.mjs` | Einrichtung je Raum: Beläge, Möbel, Leuchten, Bilder, Pflanzen |
| `halle.mjs` | Lichtgesims, Schienen, Läufer und Pflanztröge des Gangs |
| `inseln.mjs` | Rundbank, Sitzgruppe und Vitrine mit den elf Fundstücken des Gangs |
| `werkzeug.mjs`, `moebel.mjs`, `pflanzen.mjs` | Grundformen, Möbel, elf Pflanzenarten |
| `licht.mjs` | Wegverfolgung mit bis zu drei Rückwürfen und weicher Obergrenze; merkt sich auch die Richtung des Lichts |
| `details.mjs` | Kleinteile und Requisiten je Raum, laufen nach der Grundausstattung |
| `feinschliff.mjs` | Requisiten zum Thema des Raums, laufen nach `details.mjs` |
| `backen.mjs`, `backen-halle.mjs` | rechnen das Licht und schreiben `public/raeume/` |
| `exponate.cjs` | liest die Exponate aus der laufenden Ausstellung (sie werfen Schatten) |
| `fernbild.cjs`, `fernbild.py` | Bilder der Räume für die Türöffnungen, solange ein Raum weit weg ist |
| `texturen.py`, `bilder.py` | gezeichnete Beläge und Wandbilder (`public/textures/raum_*.webp`) |

```
npm run dev -- --port 5181                                        # in einem zweiten Fenster
node modelle/raeume/exponate.cjs /tmp/exponate
node modelle/raeume/backen.mjs                                    # rund 15 Minuten auf 4 Kernen; GUETE=0.1 zum Probieren
node --experimental-strip-types modelle/raeume/backen-halle.mjs   # rund 10 Minuten
node modelle/raeume/fernbild.cjs /tmp/fern && python3 modelle/raeume/fernbild.py /tmp/fern
```

`exponate.cjs` und `fernbild.cjs` brauchen Playwright; mit `CHROMIUM=<Pfad>` nehmen sie einen vorhandenen Browser, mit `URL=<Adresse>` einen anderen Entwicklungsserver.
Wer Möbel, Leuchten oder Farben ändert, muss den Raum neu rechnen: Das Licht steckt in den Dateien.

Das Lichtbild (`<raum>.webp`, `halle.webp`) hat zwei Hälften. Oben steht die Helligkeit (Wurzel, 1 = `max`), unten in Grün die
Offenheit und in Rot und Blau die Neigung des Lichts gegen die Fläche (0,5 = senkrecht). Achsen: Boden und Decke x/z,
Rückwand x/y, Seitenwände z/y. `src/world/interior.ts` liest beide Hälften; ändert sich das Format, müssen alle Räume und die
Halle neu gerechnet werden.
