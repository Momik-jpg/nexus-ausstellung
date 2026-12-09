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

## Was drin ist

| System | Umsetzung |
| --- | --- |
| Welt | Prozedurale Insel (`src/logic/terrain.ts`): Höhe aus fraktalem Rauschen, Küste, Grat, sechs Biome (Strand, Wiese, Wald, Fels, Gipfel, Wasser), Himmel als eigener Shader, Wasser, Nebel |
| Rohstoffe | Rund 1600 Knoten (Bäume, Beerenbüsche, Faserpflanzen, Gestein, Kupferadern) als Instanced Meshes; abgebaute Knoten wachsen nach |
| Werkzeuge | Hand, Stein- und Kupferwerkzeuge mit Haltbarkeit; das Werkzeug bestimmt den Ertrag, Erz verlangt eine Hacke |
| Fertigen | 19 Rezepte mit Warteschlange; manche nur in der Nähe von Werkbank, Lagerfeuer oder Schmelzofen |
| Bauen | Fundamente, Wände, Türrahmen und Decken rasten in einem 4-m-Raster ein, Palisaden und Geräte frei; Vorschau grün oder rot mit Begründung, R dreht |
| Überleben | Leben, Hunger, Durst, Ausdauer und Wärme; nachts ist es kalt, ausser am Feuer oder unter einem Dach; trinken am Wasser, Feldflasche füllen, Fleisch am Feuer braten |
| Tiere | Moosbock, Stelzhuhn, Grathund und Panzerschnecke mit eigenem Verhalten (fliehen, sich wehren, jagen; Grathunde nachts mutiger) |
| Zähmen | Ruhige Tiere mit ihrem Lieblingsfutter füttern; gezähmte Tiere folgen, warten auf Befehl (C) und kämpfen gegen angreifende Tiere |
| Tag und Nacht | Ein Tag dauert 10 Minuten; Sonne, Mond, Sterne, Himmelsfarbe und Nebel folgen der Uhrzeit; auf der Schlafmatte schläft man bis zum Morgen |
| Tod | Das Gepäck bleibt als Beutel liegen, man wacht am Schlafplatz oder am Strand wieder auf |
| Speichern | Automatisch alle 45 Sekunden, beim Pausieren und beim Verlassen des Tabs (`localStorage`, versioniert und beim Laden geprüft) |
| Oberfläche | Lebensbalken, Kompass, Uhr, Schnellleiste, Inventar mit Fertigung, Truhen, Karte (M), Meldungen |
| Grafik | Stufen Niedrig, Hoch und Ultra (Auflösung, Schatten, Sichtweite); Feuerlichter als fester Pool von drei Lichtern, damit beim Bauen keine Shader neu übersetzt werden |
| Ton | Kurze synthetische Geräusche über Web Audio |

## Aufbau

- `src/logic/` – Spiellogik ohne Three.js: Gelände, Gegenstände und Rezepte, Inventar, Lebenswerte, Tiere, Bauraster, Spielstand. Getestet mit `npm test`.
- `src/game/` – Darstellung und Steuerung: Welt, Modelle, Spieler, Anzeigen, Geräusche und die Klasse `Game`, die alles verbindet.
- `tests/logic.test.mts` – Unit-Tests der Logik.
- `tests/e2e/game.spec.ts` – Browsertest, der Sammeln, Fertigen, Bauen, Feuer, Zähmen, Speichern und Tod einmal durchspielt (`npm run build && npm run e2e`; braucht WebGL 2).

Im laufenden Spiel ist das Spielobjekt als `window.wildkamm` in der Konsole erreichbar.

## Grenzen

Gebaut für Tastatur und Maus; auf Touch-Geräten gibt es noch keine Steuerung. Kein Mehrspielermodus.
