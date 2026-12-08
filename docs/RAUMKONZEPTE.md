# Raumkonzepte: drei Prototypen und ihr Vergleich

Stand 6. Dezember 2026. Die Prototypen liegen unter `prototypes/` und gehören nicht zum Produktionsbuild.

```powershell
npm run dev
```

Danach `http://localhost:5181/prototypes/` öffnen. Oben lässt sich zwischen den drei Konzepten wechseln; die Adresse
merkt sich die Wahl (`?konzept=system`, `cathedral`, `campus`).

## Was die Prototypen sind und was nicht

Es sind Blockmodelle: einfache Körper, ein Licht, keine Texturen, keine Exponate. Sie beantworten eine einzige Frage:
Wie liegen elf Projekte im Raum, und was sagt diese Lage aus? Über Material, Licht und Typografie sagen sie nichts.
Alle drei nutzen denselben Katalog (`src/data/projects.ts`) und denselben Technologiegraphen (`src/data/graph.ts`).

Bedienbar ist in allen dreien: Kamera drehen und zoomen, Klick auf ein Projekt fliegt hin, die Projektliste rechts
tut dasselbe per Tastatur, und ein Klick auf eine Technologie hebt die Projekte hervor, die sie laut Katalog teilen.

## Die Datenlage, an der sich alle drei messen müssen

Der Technologiegraph entsteht durch exakten Vergleich der Katalogeinträge. Er ist dünn:

| Art | Technologie | Projekte |
|---|---|---|
| Originalprojekt | Java | Useless Mobs Reworked, Project Ferrum |
| Originalprojekt | GitHub | AgentDock, Befund |
| NEXUS-Demo | Three.js | Useless Mobs Reworked, Orbit Defender |
| NEXUS-Demo | GLSL | Project Ferrum, AgentDock, Create Vanilla Plus |
| NEXUS-Demo | Canvas 2D | Orbit Defender, Prüfungs-Countdown |
| NEXUS-Demo | InstancedMesh | ASA & AI Home Server, Create Vanilla Plus |

Zwei Verbindungen betreffen die Originalprojekte, vier nur die Demos in NEXUS. Drei Projekte (Classroom Internet,
LB259 Machine Learning, Umbra) haben gar keine Verbindung. Sechs der elf Projekte nennen im Katalog nur ein oder zwei
allgemeine Stichworte als Technik («Webentwicklung», «Android», «C#»). Mehr steht nicht drin, und mehr wird nicht
erfunden. Ein Konzept, das seine Form aus dem Graphen bezieht, steht deshalb heute auf wenig Substanz.

## A · Living Systems Museum

![Übersicht](aufnahmen/2026-12-06/konzept-system-uebersicht.png)

Die Lage der Pavillons errechnet ein Kräftemodell aus dem Graphen: Verbundene Projekte rücken zusammen, Stege
verbinden sie, der Rest steht am Rand.

- **Stärke:** Die Anordnung ist selbst die Aussage. Niemand hat sie von Hand gesetzt; kommt ein Projekt oder eine
  Technik dazu, verschiebt sich das Museum.
- **Schwäche:** Mit der heutigen Datenlage bilden sieben Projekte ein Geflecht und vier stehen beziehungslos daneben
  (Prüfungs-Countdown hängt nur über «Canvas 2D» der Demo daran). Vier von sechs Stegen zeigen Technik der Demos, nicht
  der Projekte: Das Museum würde vor allem sich selbst erklären.
- **Orientierung:** schwach. Es gibt kein Vorn und kein Hinten, keine Reihenfolge, und die Lage ändert sich mit den
  Daten. Wer wiederkommt, findet nichts am alten Platz.

## B · Computational Cathedral

![Übersicht](aufnahmen/2026-12-06/konzept-cathedral-uebersicht.png)

Ein Schiff mit Jochen. Die Pfeilerhöhe zählt die Verbindungen eines Projekts, gemeinsame Technik spannt sich als Rippe
durch das Gewölbe.

- **Stärke:** die stärkste Raumwirkung der drei und eine klare Blickachse. Die Rippen über dem Kopf sind als
  Darstellung von Beziehungen sofort lesbar.
- **Schwäche:** Es ist wieder ein Gang mit Räumen links und rechts, nur höher. Genau diese Monotonie soll weg. Die
  Pfeilerhöhe kodiert heute Werte von 0 bis 3; drei Pfeiler wären gleich niedrig, weil der Katalog nichts hergibt.
  Monumentalität für elf Schul- und Hobbyprojekte kippt leicht ins Unfreiwillige.
- **Orientierung:** gut, aber linear: Wer zu Raum 11 will, geht an zehn Räumen vorbei.

## C · Digital Research Campus

![Übersicht](aufnahmen/2026-12-06/konzept-campus-uebersicht.png)

Vier Höfe auf Terrassen, gruppiert nach dem Katalogfeld «Bereich» (Spiele 4, Systeme 2, KI 2, Web und Mobile 3).
Brücken zeigen geteilte Technik zwischen den Höfen.

- **Stärke:** Die Gruppierung beruht auf einem Feld, das alle elf Projekte ausgefüllt haben. Jeder Hof kann eine
  eigene Identität bekommen (Material, Licht, Massstab), ohne dass elf Räume einzeln erfunden werden müssen. Wege sind
  kurz: von jedem Hof in jeden anderen ohne Umweg.
- **Schwäche:** Die Zuordnung zu vier Höfen ist meine Lesart des Feldes «Bereich»: «Hackathon & Software Development»
  landet bei «Web und Mobile», weil der Katalog als Technik «Webentwicklung» nennt. Das ist eine Entscheidung, keine
  Rechnung, und gehört von Andrin bestätigt. Im Blockmodell wirkt der Campus am wenigsten spektakulär.
- **Orientierung:** am besten. Höhe und Farbe der Terrassen geben auch aus der Ferne Auskunft, wo man ist.

## Vergleich

Gemessen im sichtbaren Browserfenster, Dev-Server, Intel Iris Xe, 1440 × 900, 60-Hz-Anzeige, je zwei Läufe von vier
Sekunden in der Übersicht. Der Median liegt in allen Fällen an der Bildwiederholrate der Anzeige. Die Zahlen beschreiben Blockmodelle; sie sagen nur, dass keines der Konzepte von Haus aus
teuer ist. Ein Vergleich mit der heutigen Halle (752 Zeichenaufrufe, 243 000 Dreiecke auf Stufe Hoch) wäre unfair.

| | A · System | B · Cathedral | C · Campus |
|---|---|---|---|
| Zeichenaufrufe (Übersicht) | 48 | 52 | 39 |
| Dreiecke (Übersicht) | 3 414 | 3 178 | 354 |
| Bildabstand Median | 16,7 ms | 16,7 ms | 16,7 ms |
| Bildabstand p95 (zwei Läufe) | 18,2 und 18,9 ms | 19,6 und 20,7 ms | 25,6 und 18,8 ms |

| Kriterium | A · System | B · Cathedral | C · Campus |
|---|---|---|---|
| Originalität | hoch | mittel | mittel |
| Orientierung | schwach | gut, aber linear | gut |
| Technische Aussagekraft heute | schwach (dünner Graph) | schwach (Höhen 0 bis 3) | mittel (vollständiges Feld) |
| Bedienbarkeit | freie Kamera nötig | Rad genügt | freie Kamera nötig |
| Performance | unkritisch | unkritisch | unkritisch |
| Erweiterbarkeit auf 50 Exponate | Lage rechnet sich selbst, wird aber unübersichtlich | ein 25 Joche langes Schiff | weitere Höfe oder mehr Labore je Hof |
| Sichtbarkeitsgrenzen (was muss gezeichnet werden) | alles liegt offen | Joche verdecken sich | je Hof abgrenzbar |

Die Einstufungen sind mein Urteil am Blockmodell, keine Messung und kein Nutzertest.

## Entscheidung

**C als Grundriss, mit den Verbindungen aus A als zuschaltbarer Ebene. B wird nicht weiterverfolgt.**

- B löst das eigentliche Problem nicht: Es bleibt ein Gang.
- A ist die eigenständigste Idee, aber sie braucht Daten, die es nicht gibt. Sie als Grundriss zu nehmen hiesse, die
  Architektur auf vier Verbindungen der Demotechnik zu bauen. Als Ebene über einem festen Grundriss kostet der dünne
  Graph nichts und wird von selbst reicher, sobald der Katalog es wird.
- C hat als einziges Konzept eine vollständige, ehrliche Datengrundlage und trennt die Welt in Teile, die sich einzeln
  laden, zeichnen und gestalten lassen.

## Was das noch nicht ist

- Keine Designrevolution, sondern deren Vorentscheidung. Kein Hof hat Material, Licht oder Typografie.
- Kein Nutzertest. Niemand ausser mir hat die Prototypen bedient.
- Nicht geprüft: Handy, Tastatur über die Projektliste hinaus, Screenreader.
- Der Vergleich mit Bruno Simon, Lusion, Ciechanowski und Linear steht in `docs/SELBSTBEWERTUNG.md`.
