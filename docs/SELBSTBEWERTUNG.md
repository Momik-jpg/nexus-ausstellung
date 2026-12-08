# Kritische Selbstbewertung gegenüber den Referenzen

Stand 6. Dezember 2026, Branch `ascension-1`. Massstab ist nicht, was sich verbessert hat, sondern welche berechtigte
Kritik übrig bleibt. Die Aussagen über die Referenzen beruhen auf dem, was diese Seiten öffentlich zeigen und was ich
über sie weiss; ich habe sie für diese Bewertung nicht neu vermessen. Wo ich nur ein Urteil habe und keine Messung,
steht das dabei.

## Wo NEXUS heute steht

| Bereich | Stand | Grundlage |
|---|---|---|
| Datenintegrität des Versionstresors | belastbar | atomare Transaktionen, 26 Logiktests, Browser-Tests mit zwei Tabs |
| Testinfrastruktur | vorhanden, jung | Playwright in drei Browsern, Pipeline mit Freigabeprüfung; wenige Läufe |
| Fehlerisolation der Exponate | vorhanden | Hülle mit Lebenszyklus, 9 Logiktests; kein Browser-Test mit echtem Ausfall |
| Gestaltung der Ausstellung | unverändert | ein Gang mit elf Türen |
| Tiefe der Exponate | ungleich | UMR und Befund tief, die übrigen neun flach |
| Projektbelege | fast leer | Fallstudienfelder aller elf Projekte `null`, ein Beleg |
| Leistung | nur auf einem Gerät bekannt | Intel Iris Xe, je ein Lauf; nichts auf der RX 7800 XT, nichts auf Handys |

## Gegenüber den Referenzen

**Bruno Simon (bruno-simon.com).** Dort ist die Fortbewegung selbst das Erlebnis: Man fährt, stösst Dinge um, und
jede Ecke reagiert. In NEXUS ist die Fortbewegung ein Kameraflug zwischen Tafeln; die Welt reagiert auf nichts ausser
auf Klicks in den Panels. Die Halle ist Kulisse. Das ist der grösste Abstand: NEXUS hat kein Spielgefühl und keine
Physik, und die Interaktion sitzt in HTML-Panels neben der Szene statt in der Szene.

**Lusion (lusion.co).** Der Unterschied liegt in Material, Licht und Bewegung: Übergänge sind dort komponiert, jede
Kamerabewegung hat eine Kurve und einen Grund. NEXUS hat ordentliche PBR-Materialien und einen stabilen Renderpfad,
aber keine Art Direction: gleiche Raumhülle elfmal, gleiche Tafel, gleiche Pflanze. Der Renderer ist solide, das Bild
ist beliebig.

**Bartosz Ciechanowski (ciechanow.ski).** Dort erklärt jede Grafik genau einen Gedanken, lässt sich anfassen, und der
Text führt von einer zur nächsten. In NEXUS erreicht das nur der UMR-Inspektor mit seiner sechsstufigen Erklärung, und
auch er trennt Text (Panel) und Objekt (Szene). Ferrum zeigt einen Benchmark ohne zu erklären, warum das eine Layout
schneller ist; ML zeigt eine Trennlinie ohne Verlustkurve; Umbra bewegt eine Lampe ohne die Schattenkarte zu zeigen.
Neun Räume demonstrieren, statt zu erklären.

**Linear (linear.app).** Der Abstand liegt in der Disziplin der Oberfläche: Dichte, Tastaturführung, Geschwindigkeit
jeder einzelnen Interaktion. NEXUS hat eine brauchbare Tastaturbedienung und saubere Semantik (axe ohne Befund in
Projektansicht und Raum, soweit geprüft), aber die Panels sind lange Formularspalten, und der erste Raumeintritt
dauert mehrere Sekunden Ladezeit.

**Digitale Museen und wissenschaftliche Visualisierung.** Gute Beispiele trennen sauber zwischen Original und
Rekonstruktion und nennen Quellen am Objekt. Das tut NEXUS konsequent (Demo-Hinweise, getrennte Technikfelder,
Herkunft der Medien). Es ist die eine Stelle, an der NEXUS mithalten kann. Nur gibt es fast nichts Originales zu
zeigen: ein Modell aus UMR, sonst Nachbauten.

## Die Schwächen, die NEXUS am meisten zurückhalten, in dieser Reihenfolge

1. **Es gibt kaum Projektinhalt.** Sechs von elf Projekten bestehen im Katalog aus einem Satz und einem Stichwort.
   Keine Architektur und kein Shader ersetzt das. Das kann nur Andrin liefern.
2. **Die Ausstellung ist ein Gang.** Die Entscheidung für einen Grundriss mit Höfen ist getroffen
   (`docs/RAUMKONZEPTE.md`), umgesetzt ist nichts.
3. **Neun Räume erklären nichts.** Sie brauchen je eine Hauptinteraktion auf dem Niveau des UMR-Inspektors.
4. **Interaktion sitzt neben der Szene.** Bedienelemente im Raum (Regler am Objekt, Messwerte am Bauteil) fehlen fast
   überall.
5. **Vier Dateien mit je rund 40 KB** (`engine.ts`, `umr.ts`, `hall.ts`, `ui.ts`) sind unzerlegt. Die Hülle für
   Exponate ist ein erster Schnitt, mehr nicht.
6. **Leistung ist auf genau einem Gerät gemessen.** Kein kalter Cache über das Netz, keine Handys, keine RX 7800 XT.
   Ruckler wurden zum Teil in die Ladephase verlagert (Ladezeit 6 bis 9 s), nicht beseitigt.
7. **Kein echter Gerätetest, kein Screenreader-Durchlauf, kein Nutzertest.** «Mobil» heisst überall: emuliert.

## Was diese Etappe daran geändert hat

Punkt 5 ein wenig, Punkt 2 um eine Entscheidung. Die Punkte 1, 3, 4, 6 und 7 sind unverändert. Die Etappe hat NEXUS
verlässlicher und prüfbarer gemacht, nicht aussergewöhnlicher.
