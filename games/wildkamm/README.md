# WILDKAMM

Ein kleines Survival-Crafting-Spiel im Browser. Man strandet auf einer zufällig erzeugten Insel mit einem
Gebirgskamm in der Mitte, sammelt Rohstoffe, fertigt Werkzeuge, baut ein Lager, zähmt die Tiere der Insel und
übersteht die kalten Nächte. Eigenes Spiel mit eigenen Tieren, Gegenständen und Modellen; alle Modelle entstehen
zur Laufzeit aus Grundkörpern, es gibt keine Fremdgrafiken, Texturen oder Audiodateien.

## Starten

```powershell
cd games/wildkamm
npm ci
npm run dev
```

Die Entwicklungsvorschau läuft unter http://localhost:5191. `npm run build` prüft Typen, führt die Unit-Tests aus
und erzeugt den Produktionsbuild in `dist/`; `npm run preview` liefert ihn unter http://localhost:5192 aus.
`?insel=1234` in der Adresse erzeugt immer dieselbe Insel.

## Als eigenes Vercel-Projekt bereitstellen

Verwende für WILDKAMM ein eigenes Vercel-Projekt. Der Git-Branch für das Deployment muss den Ordner `games/wildkamm` enthalten. Wähle folgende Einstellungen im Spielprojekt. [Vercel-Anleitung für mehrere Projekte im selben Repository](https://vercel.com/docs/monorepos#add-a-monorepo-through-the-vercel-dashboard)

| Einstellung | Wert |
| --- | --- |
| Root Directory | `games/wildkamm` |
| Framework Preset | Vite |
| Node.js Version | 24.x |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Prüfe zuerst eine Vorschau des Spielprojekts. Öffne ihre Adresse mit `?insel=1337` in einem frischen Browserprofil. Der Tab muss «WILDKAMM» heissen. Wähle «Neue Insel» und prüfe in der Browserkonsole, ob `window.wildkamm.seed` den Wert `1337` hat. Erst nach dieser Prüfung eignet sich die Spieladresse als Ziel für den Knopf im NEXUS-Raum.

## Was drin ist

| System | Umsetzung |
| --- | --- |
| Welt | Prozedurale Insel (`src/logic/terrain.ts`): Höhe aus fraktalem Rauschen, Küste, Grat, sechs Biome (Strand, Wiese, Wald, Fels, Gipfel, Wasser), Himmel als eigener Shader, Wasser, Nebel |
| Rohstoffe | Rund 1600 Knoten (Bäume, Beerenbüsche, Faserpflanzen, Gestein, Kupferadern) als Instanced Meshes; abgebaute Knoten wachsen nach |
| Werkzeuge | Hand, Stein- und Kupferwerkzeuge mit Haltbarkeit; das Werkzeug bestimmt den Ertrag, Erz verlangt eine Hacke |
| Fertigen | 24 Rezepte mit Warteschlange; manche nur in der Nähe von Werkbank, Lagerfeuer oder Schmelzofen |
| Bauen | Fundamente, Wände, Türrahmen und Decken rasten in einem 4-m-Raster ein, Palisaden und Geräte frei; Vorschau grün oder rot mit Begründung, R dreht |
| Überleben | Leben, Hunger, Durst, Ausdauer und Wärme; nachts ist es kalt, ausser am Feuer oder unter einem Dach; trinken am Wasser, Feldflasche füllen, Fleisch am Feuer braten |
| Tiere | Moosbock, Stelzhuhn, Grathund, Panzerschnecke und die Glutmähne, jeweils mit Stufe 1–30 und eigenem Verhalten (fliehen, sich wehren, jagen; Grathunde nachts mutiger) |
| Glutmähne | Grosse Katze mit einer Mähne aus Glut, lebt am Grat (höchstens drei wilde). Speit Feuer, setzt Ziele in Brand, ist selbst feuerfest und wärmt in der Nacht wie ein Lagerfeuer; gezähmt und gesattelt reitbar, F speit Feuer |
| Zähmen | Friedliche Arten wach mit ihrem Lieblingsfutter füttern. Wehrhafte Arten erst bewusstlos machen (Betäubungsbalken): aus der Nähe mit Fäusten oder dem Holzknüppel, aus bis zu 40 m mit dem Blasrohr und Dämmerpfeilen, dann Futter in ihren Vorrat legen; sie fressen alle 3 Sekunden. Dämmerbeeren halten sie im Schlaf, Schaden senkt die Wirksamkeit und damit die Bonusstufen. Gezähmte Tiere folgen, warten auf Befehl (C) und kämpfen mit |
| Reiten | Sattel fertigen (Moosbock, Glutmähne), mit E anlegen, mit E auf- und absteigen; Maus lenkt, W/S fährt, Umschalt sprintet, Klick beisst; Schulterkamera beim Reiten |
| Stufen | Erfahrung aus Sammeln, Fertigen, Betäuben, Jagen und Zähmen; jede Stufe gibt einen Punkt für Leben, Ausdauer, Tragkraft, Nahkampf oder Kälteschutz |
| Gewicht | Jeder Gegenstand wiegt etwas; wer mehr trägt als seine Tragkraft, ist langsam und kann nicht sprinten |
| Tag und Nacht | Ein Tag dauert 10 Minuten; Sonne, Mond, Sterne, Himmelsfarbe und Nebel folgen der Uhrzeit; auf der Schlafmatte schläft man bis zum Morgen |
| Tod | Das Gepäck bleibt als Beutel liegen, man wacht am Schlafplatz oder am Strand wieder auf |
| Speichern | Automatisch alle 45 Sekunden, beim Pausieren und beim Verlassen des Tabs (`localStorage`, versioniert und beim Laden geprüft; Stände der Version 1 werden ergänzt) |
| Oberfläche | Eigene SVG-Symbole für alle Gegenstände und Werte (`src/game/icons.ts`), Lebensbalken mit Zahlen, Zielanzeige mit Leben, Betäubung und Zähmfortschritt, Kompass, Uhr, Schnellleiste, Inventar mit Fertigung, Truhen, Karte (M), Meldungen |
| Grafik | Stufen Niedrig, Hoch und Ultra (Auflösung, Schatten, Sichtweite); Feuerlichter als fester Pool von drei Lichtern, damit beim Bauen keine Shader neu übersetzt werden |
| Ton | Kurze synthetische Geräusche über Web Audio |

## Aufbau

- `src/logic/` – Spiellogik ohne Three.js: Gelände, Gegenstände und Rezepte, Inventar, Lebenswerte, Tiere, Bauraster, Spielstand. Getestet mit `npm test`.
- `src/game/` – Darstellung und Steuerung: Welt, Modelle, Spieler, Anzeigen, Geräusche und die Klasse `Game`, die alles verbindet.
- `tests/logic.test.mts` – Unit-Tests der Logik.
- `tests/e2e/game.spec.ts` – Browsertest, der Sammeln, Fertigen, Bauen, Feuer, Zähmen, Speichern, Tod sowie Betäuben, Satteln, Reiten und Feueratem der Glutmähne durchspielt (`npm run build && npm run e2e`; braucht WebGL 2).

Im laufenden Spiel ist das Spielobjekt als `window.wildkamm` in der Konsole erreichbar.

## Grenzen

Gebaut für Tastatur und Maus; auf Touch-Geräten gibt es noch keine Steuerung. Kein Mehrspielermodus.
