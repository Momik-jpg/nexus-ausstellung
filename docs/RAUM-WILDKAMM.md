# Raum 12 · WILDKAMM · Island Diorama

Stand 10. Dezember 2026. Entschieden von Andrin: Insel-Diorama mit Link zum Spiel (keine spielbare Kopie in NEXUS).

## Was der Raum zeigt

WILDKAMM ist ein Survival-Crafting-Spiel im Browser. Der Spielquellcode unter `games/wildkamm`
steht in [PR #17](https://github.com/Momik-jpg/nexus/pull/17). Der Raum zeigt die Spielinsel als Modell
auf einem runden Sockel, wie ein Architekturmodell:

- **Insel:** entsteht mit demselben Geländeverfahren wie im Spiel (Wertrauschen, Grat quer über das Innere, sechs
  Biome), verkleinert von 640 m auf 4,6 m Durchmesser, Höhen überhöht. Gleiche Inselnummer, gleiche Insel wie im Spiel.
- **Bewuchs:** Bäume im Wald, Felsen am Grat, als `InstancedMesh` (je ein Zeichenaufruf).
- **Basis:** Fundament, Wände, Dach und Lagerfeuer auf der flachsten Wiese nahe der Mitte.
- **Glutmähne:** eigene Feuerkatze des Spiels, stark vereinfacht, streift um die Basis oder ruht am Feuer.

## Bedienung

| Bedienelement | Wirkung |
|---|---|
| Neue Insel | würfelt eine neue Inselnummer und baut Gelände, Bewuchs und Basis neu |
| Inselnummer 1337 | die feste Testinsel des Spiels (`?insel=1337`) |
| Tageszeit: Tag, Dämmerung, Nacht | tönt die Insel; nachts leuchten Mähne und Lagerfeuer (Punktlicht des festen Lichtsatzes) |
| Glutmähne: Streift umher, Ruht am Feuer | Weg der Katze |
| Insel … in WILDKAMM spielen | erscheint mit einer geprüften öffentlichen Spieladresse und öffnet dieselbe Inselnummer (`?insel=`) in einem neuen Tab |

Direktlinks: `#wildkamm` öffnet den Raum, Stellen `nacht` und `insel1337`.

## Grenzen

- Kein Spielcode in NEXUS: Das Diorama bringt nur das Geländeverfahren mit (rund 60 Zeilen). Das Ladebudget der
  3D-Engine (262 KB gzip) gilt weiter.
- Keine eigenen Lichter: Lagerfeuer und Mähne nutzen das Punktlicht des festen Lichtsatzes (siehe `ExhibitEnv.stage`).
- Die Halle wird um eine Raumbreite länger (Ende bei z = −89 statt −82), damit Raum 12 Platz hat.
- Im Katalog findest du den Pull Request mit dem Spielquellcode.
