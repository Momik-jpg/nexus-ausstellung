# Veröffentlichungen

## 23. Dezember 2026 · (36) Dampf im Labor, lesbare Namen, bessere Blickwinkel

- **Stand:** **noch nicht deployt**.
- **Raum 01:** violetter Dampf über dem Rundkolben im Abzug; steht bei reduzierter Bewegung still.
- **Raumnamen:** Helle Schrift an der Rückwand leuchtet schwach mit und ist auf Ziegeln (02) und dunklen Wänden (04) lesbar.
- **Raum 03 und 08:** Die Kamera steht beim Betreten weiter hinten. Vorher waren die Infotafeln und der Name von Raum 08 am
  Bildrand abgeschnitten. In Raum 08 steht die Tafel jetzt links neben dem Tisch.
- **Ausbauplan:** Damit sind die Punkte umgesetzt, die kein Material und kein eigenes Gerät von Momik brauchen. Bewusst
  gestrichen: Code je Raum nachladen (T3), weil die Halle beim Start alle Räume aufbaut.

## 23. Dezember 2026 · (35) Echtes Material für drei Räume

- **Stand:** main `c613a8b` (PR 21), live seit 23.12.2026, 20:33 Uhr (`nexus-ekxm4okue-momik`). Rückweg: `nexus-bczrdhr0f-momik`.
- **Raum 09, Create Vanilla Plus:** Drehbühne mit den fünf Fahrzeugen der eigenen Mod (drei Traktoren, Fracht- und Tieranhänger)
  und drei Anbaugeräten, Mass für Mass aus dem Java-Code übertragen (`modelle/cvp.mjs`). Lenken, Gerät senken, Farbe, Klappe.
- **Raum 03, AgentDock:** Wandbildschirm nach der App. Agenten antworten nur mit einer Freigabe, die nach 30 Minuten oder
  12 Antworten abläuft und sich widerrufen lässt. Chats und Antworten sind erfunden.
- **Raum 05, Heimserver:** Wandbildschirm mit fünf echten, gekürzten Änderungen am ARK-Server: sichern, ändern, prüfen, neu
  starten. Eine veraltete Datei wird abgelehnt. Keine Adressen, Zugangsdaten oder Spielernamen.
- **Texte:** Beschreibungen, Technik und Hinweise der drei Projekte entsprechen dem Material.
- **Fast schwarzes Metall behoben:** Wer von einem Raum direkt in den nächsten ging, sah dort Boden (05) oder Sockel (09) fast
  schwarz. Das Rundumbild für die Spiegelungen entstand, während der Nachbarraum ausgeblendet war (`src/world/reflections.ts`).
- **Offen:** Zu Project Ferrum (02) und Umbra (11) liegen keine Projektdateien vor.

## 23. Dezember 2026 · (34) Schwarze Bildhälfte behoben

- **Stand:** main `6590eac` (PR 20), live seit 23.12.2026, 19:20 Uhr (`nexus-bczrdhr0f-momik`). Rückweg: `nexus-7ajt6zomi-momik`.
- **Fehler:** Vor Raum 06 wurde ein grosses Rechteck des Bildes schwarz. Der Dampf über der Teetasse (neu seit Version 33)
  rechnete an seinem oberen Rand `pow` mit negativer Basis. Grafikkarten liefern dafür keine Zahl, und das Leuchten (Bloom)
  verbreitet einen einzigen solchen Bildpunkt auf rund 1000 × 1000 Bildpunkte. Nachgestellt mit einem künstlich gesetzten
  Bildpunkt; die Software-Darstellung der Tests rechnet mit negativer Basis weiter und zeigte den Fehler darum nie.
- **Behoben:** alle `pow` in eigenen Shadern nach unten begrenzt (Dampf, Ferrum, Glas, Lichtschächte, Kreaturen).
- **Netz darunter:** Ungültige Bildpunkte werden nach dem Szenendurchgang durch ihre Nachbarn ersetzt (`BROKEN_GLSL`), auch vor
  dem Leuchten und in der zeitlichen Glättung. Kein Bildpunkt darf heller als 16 sein (hellste Lampe: 6).
- **Test:** `tests/shader.test.mts` lässt keine unbegrenzte Basis mehr zu.

## 23. Dezember 2026 · (33) Feinschliff

- **Stand:** main `752fc7b` (PR 19), live seit 23.12.2026, 18:32 Uhr (`nexus-7ajt6zomi-momik`). Rückweg: `nexus-hv69ne6xo-momik`.
  Vierte und letzte Etappe des Ausbauplans.
- **Räume** (`modelle/raeume/feinschliff.mjs`): eine Farbe je Agent (03), offener Server auf dem Hubwagen (05), Teetasse mit
  Dampf (06), Mobile aus Papierfliegern (07), Bildleuchten und Namensschilder über und unter den Waffen (09), Kulisse mit
  Hügeln, Wald, Häusern und Wolken (11). Dampf und Papierflieger stehen bei reduzierter Bewegung still.
- **Pflanzen:** drei neue Arten (Palme, Pilea, Kaktus), Efeu hängt über die Regalkante, Licht scheint durch die Blätter.
- **Licht:** alle elf Räume neu gerechnet, mit leichten Gebrauchsspuren an Wandfuss, Ecken und Laufwegen.
- **Lichtblitze behoben:** Einzelne Bildpunkte wurden beim Gehen für ein Bild bis zu zehntausendfach heller als Weiss, und das
  Leuchten (Bloom) überstrahlte dann einen Teil der Ansicht. Zwei Ursachen: entgleiste Farbwerte an fast senkrecht gesehenen
  Dreiecken (jetzt begrenzt, `src/world/interior.ts`) und Lampenspiegelungen kleiner als ein Bildpunkt (`src/core/calm.ts`).
  Nachgemessen mit 192 Bildern je Raum und in der Halle, Stufe Ultra, Software-Grafik: kein Bildpunkt über 6 mehr.
- **Fernbilder** (Blick vom Gang in entfernte Räume): neu aufgenommen. Raum 04 war verwischt, weil die zeitliche Glättung das
  Bild der vorigen Kamera noch enthielt; `fernbild.cjs` wartet jetzt, bis alles geladen ist.
- **Ton:** eigene Klangfarbe je Raum, Uhrticken in Raum 06. Der Ton startet weiterhin ausgeschaltet.

## 23. Dezember 2026 · (32) Halle und Führung

- **Stand:** main `fdf4205` (PR 18), live seit 23.12.2026, 17:20 Uhr (`nexus-hv69ne6xo-momik`). Rückweg: `nexus-6fyvz5868-momik`.
  Dritte von vier Etappen des Ausbauplans.
- **Halle:** neun Sitzinseln zwischen den Bodenschildern (Rundbank mit Pflanzen, Sitzgruppe mit Teppich) und an der
  Stirnwand eine beschriftete Vitrine mit einem Fundstück je Projekt (`modelle/raeume/inseln.mjs`). Licht der Halle neu
  gerechnet. Der Schriftzug NEXUS sitzt mittig, eine Wandlampe verdeckte vorher das N.
- **Übersichtsplan** (Knopf «Plan» oder Taste M, `src/ui/plan.ts`): Grundriss mit allen elf Räumen, ein Klick führt direkt vor
  das Ausstellungsstück. Besuchte Räume sind im Plan und in der Leiste markiert; das bleibt nur im eigenen Browser gespeichert.
- **Bedienen am Objekt:** Kreatur anhalten (01), Kühler misst (02), Säule reiht eine Aufgabe ein (03), Pult startet das Spiel
  (04), Einschub schaltet den Dienst (05), Stück wählen (09), Handrad sichert eine Version (10). Ausgelöst wird beim Loslassen,
  Umsehen durch Ziehen löst nichts aus.
- **Regler** im Info-Fenster: Sichtfeld, Empfindlichkeit beim Umsehen, Kopfbewegung beim Gehen.
- **Entlastung:** Feste Wände, Türrahmen, Schwellen und Schildträger werden je Material gebündelt gezeichnet. Am Eingang der
  Halle sinken die Zeichenaufrufe auf Hoch von 483 auf 319 (vor dieser Etappe, ohne Sitzinseln: 436). Die Dreiecke steigen durch
  die neuen Möbel von 626'000 auf 793'000. Bildrate auf einer echten Grafikkarte nicht gemessen.

## 23. Dezember 2026 · (31) Echte Projekte

- **Stand:** main `45e213d` (PR 17), live seit 23.12.2026, 15:38 Uhr (`nexus-6fyvz5868-momik`). Rückweg: `nexus-a3pdxqaok-momik`.
  Zweite von vier Etappen des Ausbauplans.
- **Raum 01:** acht Kreaturen der Mod UMR zum Durchschalten statt nur des Silberfischs, in Spielgrösse auf Blöcken, mit
  einer grauen Figur (1,8 Blöcke) zum Vergleich und dem Licht des Spiels (feste Helligkeit je Würfelseite). Der Lader kann
  jetzt auch Grössenschlüssel und Leuchtmasken.
- **Raum 04:** Spielregeln Zeile für Zeile aus dem C#-Original übertragen (`src/exhibits/orbit-rules.ts`, `tests/orbit.test.mts`):
  Kollision mit Kreisen, Erscheinen, Drift und Punkte der Asteroiden, Sterne. Neu sind Pause mit P, Bestenliste und die
  Farben und Texte des Originals. Die Schrift bleibt grösser als dort.
- **Raum 06:** Handy mit Prüfungen, Plan, Agenda und Noten nach dem heutigen App-Quelltext.
- **Raum 07:** Wandbildschirm mit Übersicht, Zimmeransicht und Audit-Log, Knöpfe auf dem Bildschirm bedienbar.
- **Raum 08:** Erklärung in drei Schritten mit beschrifteten Ländern, die bisherige Ansicht heisst jetzt Fachansicht.
- **Raum 10:** Versionsarchiv im Aussehen von Befund mit drei Beispielversionen, die nie gespeichert werden.
- **Projektübersicht:** Raumbilder von heute, Texte an die neuen Räume angepasst. Die Vergleichsbilder `bild-linux` sind
  erneuert, die für Windows (`bild-win32`) nicht.
- **Laden:** Die Ausstellungsstücke liegen in einer eigenen Datei, die 3D-Engine schrumpft von 261 auf 215 KB (gzip).

## 23. Dezember 2026 · (30) Licht und Lesbarkeit

- **Stand:** main `9575701` (PR 16), live seit 23.12.2026, 14:07 Uhr (`nexus-a3pdxqaok-momik`). Rückweg: `nexus-4v6u70t2n-momik`.
  Erste von vier Etappen des Ausbauplans.
- **Licht mit Richtung:** Der Lichtrechner speichert neben der Helligkeit, aus welcher Seite das Licht kommt. Putz, Ziegel und
  Holz bekommen dadurch wieder Relief. Alle elf Räume und die Halle sind neu gerechnet.
- **Rundumbild je Raum** (`src/world/reflections.ts`): Figuren, Metall und Glas spiegeln ihren eigenen Raum statt eines
  allgemeinen Studios. Aufgenommen wird es einmal je Raum, beim ersten Zeigen.
- **Räume:** Ausstellungsstücke stärker angestrahlt, Wandstrahler laufen weich aus (vorher harte Bögen in 01),
  Räume 02 und 04 heller, Schattentheater mit warmem Licht und kräftigerem Schatten.
- **Halle:** weniger Grundlicht, dafür Licht vor jedem Eingang und auf dem Schriftzug; Kugellampen weniger hell.
- **Lesbar:** Bodenschilder nur noch mit Nummer und Name (vorher liefen vier Zeilen ineinander), Raumnamen an der Wand
  kräftiger, Infotafeln 25 % breiter mit grösserer Schrift und ohne abgeschnittene Texte, Nummern in 02, 04 und 10 nicht mehr
  von Rohren, Leuchtröhre oder Lampe verdeckt.
- **Messen:** Die Technik-Anzeige zeigt die mittlere Bildrate je Raum, soweit besucht.
- Farbabstimmung verglichen (ACES, AgX, Neutral): ACES bleibt, die anderen wirkten flauer oder dunkler.

## 23. Dezember 2026 · (29) Ruhiger Gang, Bänke frei, feinere Pflanzen

- **Stand:** main `b924b96` (PR 15), live seit 23.12.2026, 09:43 Uhr (`nexus-4v6u70t2n-momik`). Rückweg: `nexus-btip64mjj-momik`.
- **Blinken im Gang (gemeldet).** Beim Gehen sprangen feine Muster von Bild zu Bild: Holzlamellen, Trogrippen, Blätter,
  Deckenkanten, ferne Schilder und Staubpunkte sind aus der Ferne schmaler als ein Bildpunkt. Neu verrechnet
  `src/core/temporal.ts` jedes Bild mit den vorangehenden (zeitliche Glättung über die Tiefe, Stufen Mittel bis Ultra).
  Staubpunkte sind mindestens 2,5 Bildpunkte gross und dafür blasser.
- Gemessen auf Ultra bei 1280 × 720, zehn Bilder mit 2 cm Schritt, Anteil der Werte, die für ein Bild um mehr als
  18 Stufen springen, gegen main `7369b4a`: vorn im Gang 3,33 → 1,56 Promille, hinten 3,49 → 0,90, schräg zur Seite
  9,67 → 5,94. Der Rest liegt vor allem an nahen Trogrippen und Schrift, die sich wirklich bewegen, und an den
  blinkenden Lämpchen der Serverschränke. Bildzeit auf einer echten Grafikkarte nicht gemessen.
- **Bank in Raum 03 (gemeldet)** ging durch Pflanze und Schrank; sie steht jetzt frei unter der Tafel. Gleiche Fehler:
  Raum 08 (Farn in der Bank, umgestellt), Raum 09 (Bank in Fässern und Säcken, entfernt), je eine Aloe in Raum 02 und 07.
- **Pflanzen im Gang:** Blätter mit doppelt so vielen Abschnitten, schmalen Rissen statt Stufen und Blattadern; sie biegen
  sich vor der Wand nach vorn, statt durch Lamellen und Türrahmen zu stossen.
- Schwelle und Sturz der Raumeingänge: Holzmaserung läuft jetzt der Länge nach.

## 22. Dezember 2026 · (28) Feiner, heller, schneller

- **Stand:** main `7369b4a` (PR 14), live seit 23.12.2026, 07:47 Uhr (`nexus-btip64mjj-momik`). Rückweg: `nexus-gyclx5utw-momik`.
- **Einrichtung:** Kleinteile und Requisiten in allen elf Räumen (`modelle/raeume/details.mjs`), in der Halle Sitzbänke,
  Prospekt- und Schirmständer, Uhr und Deckenlautsprecher; vor dem Eingang Bäume und Hecke mit einzelnen Blättern.
- **Licht:** Räume und Halle neu gerechnet, Lichtbild und Schatten rund doppelt so fein, dunkle Räume heller ohne neue
  Blendstellen.
- **Texturen:** Raumtexturen mit 1024 statt 512 Pixeln, dazu Feinzeichnung aus der Nähe (Relief, Ton, Glanz).
- **Effizienz:** Umgebungsverdeckung nutzt die Tiefe des Hauptbilds statt die Szene neu zu zeichnen, Mattglas und Schatten
  der Exponate nur im betretenen Raum. Die drei Mattglasscheiben in Raum 01 (alles dahinter unscharf) sind weg.
  Halle auf Ultra (720 × 406, Mittel aus zwölf Bildern): Zeichenaufrufe 1230 → 544, Dreiecke 1,15 → 0,64 Mio. je Bild.
  Bildzeit nur ohne Grafikkarte (Software-Grafik) gemessen: Niedrig etwa gleich, Mittel bis Ultra rund 7 bis 20 %
  länger, weil Feinzeichnung und Nachglättung mehr je Pixel rechnen. Auf Niedrig ist die Feinzeichnung aus.
- **Glatte Kanten.** Gemeldet: Bild wirkt verpixelt. Nachgestellt auf Ultra bei 1919 × 1039: Treppen an hellen Kanten (Lampenringe, Schilder) und
  an dünnen Blättern. Ursache: Die Kantenglättung der Szene (MSAA 4×) mittelt vor der Helligkeitsanpassung; ein sehr
  heller Anteil überstrahlt die anderen, die Kante bleibt hart.
- Der letzte Durchgang glättet jetzt zusätzlich das fertige Bild entlang harter Kanten (FXAA-Verfahren, kein weiterer
  Durchgang, Stufen Mittel bis Ultra). Flächen und Schrift bleiben scharf. Kosten auf einer echten Grafikkarte nicht gemessen.
- Die Minecraft-Modelle in Raum 09 bleiben absichtlich im Pixelstil.

## 22. Dezember 2026 · (27) Blinkende Pflanzen

- **Stand:** main `115b3bb` (PR 13), live seit 22.12.2026, 22:43 Uhr (`nexus-gyclx5utw-momik`). Rückweg: `nexus-6zj2jy4gk-momik`.
- Ursache: Bei Kantenglättung liegt die Pixelmitte am Rand schmaler Dreiecke ausserhalb. Farbton und vorberechnetes Licht
  wurden dort über ihren Wertebereich hinaus hochgerechnet und quadriert; einzelne Pixel an Blatträndern wurden weiss,
  gelb oder rot und wechselten bei jeder Bewegung. Beide Werte werden jetzt innerhalb des Dreiecks abgelesen (`centroid`).
- Gemessen am Trog vor Raum 03 auf Ultra (960 × 540, 9 Bilder, 1,2 cm Schritt): Pixel, die für ein Bild um mehr als 25 Stufen
  springen, 13,4 → 4,1 Promille (ohne Pflanzen: 4,3); mehr als 60 Stufen: 2,0 → 0,2. Gilt auch für Pflanzen und Möbel in
  den Räumen.

## 22. Dezember 2026 · (26) Volle Schärfe, geschlossene Türöffnungen, Kerze im Schattentheater

- **Stand:** main `357edb4` (PR 12), live seit 22.12.2026, 22:19 Uhr (`nexus-6zj2jy4gk-momik`). Rückweg: `nexus-cy2nft5sf-momik`.

### Unscharfes Bild auf Ultra (gemeldet mit Bildschirmfoto)

- Ursache: Fiel die Bildrate unter 50, senkte die Regelung auch bei einer von Hand gewählten Stufe die Auflösung bis
  auf 80 % je Achse, und der Browser zog das Bild wieder hoch. Nachgestellt bei 1920 × 1039: Puffer 1536 × 831, dieselbe
  weiche Schrift wie im gemeldeten Bild.
- Von Hand gewählt behalten Mittel, Hoch und Ultra jetzt immer die volle Auflösung (Niedrig darf für das Tempo weiter
  auf 80 % sinken). Dafür kann die Bildrate auf Ultra tiefer liegen als vorher. Auf Auto sinkt die Auflösung höchstens auf 90 %, danach sinkt die Stufe.
- Die Bodenspiegelung (nur Ultra) zeichnet den Inhalt der Räume nicht mehr mit. Halle auf Ultra, Mittel über 16 Bilder:
  1'265 → 1'255 Zeichenaufrufe, 1,25 → 1,14 Mio. Dreiecke. Die Bildrate auf einer echten Grafikkarte ist nicht gemessen.

### Fast weisse Türöffnungen hinten im Gang

- Räume ab 52 m und Räume, deren Shader noch übersetzt wurden, waren ganz ausgeblendet. Durch die leere Öffnung schien
  der Himmel. Jetzt bleiben Rahmen, Schild und Fernbild immer stehen; nur Exponat und Einrichtung werden ausgeblendet.
- Hängeschilder: Die Schrift lag 1 mm vor dem Träger und verschwand aus der Ferne teilweise (R03). Jetzt 8 mm.

### Kerze im Schattentheater (Raum 11)

- «Kerze» änderte das Licht nur um 6 %, eine Kerze war nicht zu sehen. Jetzt ersetzt sie den Scheinwerfer: Wachs,
  Docht, Flamme und Messinghalter, wärmeres Licht, langsames Flackern um höchstens 15 %, leicht wandernde Schatten.
  Bei «Bewegung reduzieren» steht die Flamme still. Die Wahl bleibt beim erneuten Betreten erhalten.
- Vor den elf leeren Messingmuscheln an der Leinwand brennen Teelichter.

### Gemeldete und ähnliche Stellen

- Bodenmarken lagen 25 cm weit auf der Bordüre des Läufers. Sie enden jetzt 15 cm davor (alle elf Räume).
- Raum 06: Die unterste Kalenderreihe hing über der Holzverkleidung. Die Tafeln sind niedriger, enden immer darüber und
  zeigen die Tageszahlen; heute ist umrandet. In den Fugen der Verkleidung schien die Wandfarbe durch.
- Raum 10: Von unten sah man durch den Schirm der Hängelampen. Jetzt mit tieferem Schirm, weisser Innenseite und Birne.
- Lampen, Neonröhren und Leuchten der Räume waren auf Hoch und Ultra grau: Ihnen fehlten die Normalen, die
  Umgebungsverdeckung hielt sie für ganz verdeckt.
- Raum 04: Die Beschriftung lief in die Neonröhren. Raum 09: Eine Laterne hing vor der Raumnummer.
- Räume 04, 06, 09 und 10 neu gerechnet, Fernbilder neu gezeichnet.

## 22. Dezember 2026 · (25) Räume, Pflanzen und Beleuchtung neu gebaut

- **Stand:** PR 11, **Live seit dem 22. Dezember 2026, 21:04 Uhr** (`nexus-cy2nft5sf-momik`). Rollback: `nexus-b44j5e819-momik`.
- **Räume:** Jeder der elf Räume hat eine eigene Einrichtung mit eigenem Wandbelag, Möbeln, Leuchten, Bildern und Pflanzen:
  Labor, Werkstatt, Agentenzentrale, Spielhalle, Serverraum, Bibliothek, Schulzimmer, Lernstudio, Waffenkammer, Archiv, Theater.
  Die Exponate selbst sind unverändert.
- **Pflanzen:** acht Arten aus eigenem Code (Monstera, Gummibaum, Strelitzie, Sansevieria, Aloe, Olive, Farn, Efeu). Sie
  ersetzen die Scans von Poly Haven.
- **Beleuchtung:** Licht von Räumen und Gang ist vorberechnet (Wegverfolgung mit bis zu drei Rückwürfen, weiche Schatten),
  mit einer Obergrenze gegen ausgebrannte Stellen. Wandfluter und farbige Bodenflecken entfallen.
- **Gang:** Lichtgesims, Stromschienen mit Strahlern, Läufer mit Bordüre, Pflanztröge aus Eichenstäben mit Wandleuchten.
- **Ferne Räume** zeigen in der Türöffnung ein Bild des Raums statt einer Farbfläche.
- **Freies Gehen:** Möbel sind Hindernisse.
- Quellen, Lichtrechner und Anleitung: `modelle/raeume/`, `modelle/README.md`.

### Gemessen

Cloud, Chromium mit Software-Grafik, Stufe Hoch, 1120 × 630, ein Bild je Raum. Die Bildrate auf einer Grafikkarte ist
**nicht gemessen**. Vorher = Eintrag 23 (1280 × 720).

| Raum | Zeichenaufrufe vorher → nachher | Dreiecke vorher → nachher | Pixel heller als 200 |
|---|---|---|---|
| Halle | 821 → 883 | 268k → 791k | 1,5 % |
| 01 | 600 → 621 | 128k → 306k | 1,1 % |
| 02 | 410 → 447 | 191k → 359k | 0,9 % |
| 03 | 301 → 326 | 355k → 546k | 3,6 % |
| 04 | 277 → 289 | 165k → 280k | 0,6 % |
| 05 | 245 → 251 | 396k → 514k | 0,5 % |
| 06 | 269 → 290 | 291k → 468k | 0,2 % |
| 07 | 214 → 257 | 149k → 354k | 8,6 % (Wandbildschirm) |
| 08 | 258 → 246 | 166k → 514k | 2,2 % |
| 09 | 306 → 347 | 233k → 353k | 0,9 % |
| 10 | 244 → 254 | 189k → 390k | 0,6 % |
| 11 | 204 → 220 | 145k → 227k | 0,0 % |

### Geprüft

- Browser-Tests in der Cloud (Chromium, Handy, Ultrabreit): 76 von 77 grün. Rot ist «langer Text: Tippen blockiert die
  Seite nicht» (Grenze 200 ms): 296 ms, auf `main` auf derselben Maschine 295 ms, also nicht durch diesen Stand.
- Die Einrichtung wirft keinen zusätzlichen Echtzeitschatten; ihre Schatten stecken im vorberechneten Licht.
- Vergleichsbilder `bild-linux` erneuert (Eingangsbild geändert). Die Umgebung gab die Bilder von `main` vorher ohne
  Abweichung wieder. `bild-win32` ist noch auf dem alten Stand.

## 10. Dezember 2026 · (24) Flackern der Eichenlamellen und Deckenstangen

- **Stand:** PR 3, **Live seit dem 22. Dezember 2026, 21:04 Uhr** (`nexus-cy2nft5sf-momik`), zusammen mit Eintrag 25.

### Zugeordnet

- Aufnahme in der Cloud, Bild für Bild: Die Kamera wird über `parallax` in Schritten unter einem Pixel je Bild
  verschoben, gezählt werden Pixel, deren Helligkeit sich zweimal hintereinander gegenläufig ändert (Schwelle 12).
  Die Cloud hat keine Grafikkarte (SwiftShader); Zeiten sind dort nicht aussagekräftig, die Bilder selbst schon.
- Ursache ist Kantenflimmern (Moiré) der Geometrie, kein Effekt: Die Eichenlamellen (20 cm Abstand) werden in der
  Ferne schmaler als ein Pixel, ihre Kanten springen bei kleinster Bewegung. Ohne Lamellen fällt die Zählung im
  Lamellenbereich fast ganz weg; einfarbige Lamellen, hellere Rückwand oder Lamellen ohne Schatten helfen nicht.
  Zweite Quelle: die dünnen Pendelstangen der Deckenleuchten (unter einem Pixel breit).

### Geändert

- Lamellen weiter als 9 m vom Betrachter werden durch eine Fläche ersetzt, die das Streifenmuster rechnerisch über
  das Pixel mittelt (`fwidth`), statt es abzutasten (`src/world/hall.ts`, `updateSlats`). Nahe Lamellen bleiben echte
  Geometrie.
- Pendelstangen werden im Vertex-Shader auf mindestens rund ein Pixel verbreitert.
- **Helle senkrechte Striche an den Wänden** (gemeldet nach dem ersten Stand dieses Eintrags): Die Seitenwände und
  die vordere Deckenplatte jedes Raums endeten genau in der Innenfläche der Hallenwand. Zwei Flächen in derselben
  Ebene: Je Pixel entschied die Tiefe zufällig (z-fighting), sichtbar als helle Striche, die beim Bewegen springen.
  In der Cloud nur mit MSAA sichtbar. Jetzt beginnen diese Bauteile erst hinter der 0,6 m dicken Hallenwand.
  Gezählte helle Strichpixel im Wandausschnitt über R04: 406 → 233 (der Rest sind die Pendelstangen davor).
- **Dunkler Bogen auf der Lamellenwand** (gemeldet mit Screenshot, aus der Nähe): Alle Lamellen zeigten denselben
  schmalen Streifen der Eichentextur. Ein dunkler Ast darin lag auf jeder Lamelle an derselben Stelle und ergab über die
  Wand einen grossen Bogen. Jetzt verschiebt der Shader den Ausschnitt je Lamelle (zufällig, fest je Instanz).
- **Ausleger-Schilder** grösser (1,5 × 0,72 m statt 1,15 × 0,54 m), feinere Textur, Name grösser und bei Bedarf
  zweizeilig; Schilder mit voller anisotroper Filterung.
- **Raumlichter beim Gehen** (gemeldet: «beim Bewegen ist immer nur ein Licht an»): Der Lichtpool hatte 3 Spots für
  die nächsten Räume; die Ränge tauschten beim Gehen ständig, ein Raum wurde hell, der vorige dunkel. Ab Stufe Hoch
  (beim Start) jetzt 6 Spots. Mehrkosten auf Iris Xe nicht gemessen.
- **Lampenkugeln**: In der Ferne kleiner als zwei Pixel und sehr hell, sie blitzten mit ihrem Glanz auf. Der Shader
  hält sie mindestens rund 2,5 Pixel breit und dunkelt sie im gleichen Mass ab (gleiche Lichtmenge).
- Regression aus Eintrag 21 behoben: `warmShadows` zeichnete in ein 1 × 1-Ziel. Das Glas-Vorbild (Transmission)
  richtet sich nach dem aktuellen Ziel und bekam 0 Pixel; WebGL meldete rund 250 Mal «Framebuffer incomplete». Jetzt
  zeichnet `warmShadows` ins Zwischenbild des Composers.

### Unscharf und verpixelt (gemeldet als «Ultra»)

- Momiks Info → Technik zeigte: **Niedrig (Automatik)**, 61 fps, p95 27 ms, Zeichenpuffer 1272 × 634 (67 % je Achse,
  Bildschirm mit 150 % Skalierung), Kantenglättung keine. Es lief also gar nicht Ultra: Der Dev-Server hat eine eigene
  Adresse und damit eine eigene gespeicherte Stufe (Automatik), und Auto war auf Niedrig gefallen.
- Auto stieg nach einem Abstieg nie wieder auf, und «Reserve» verlangte p95 unter 22 ms. Jetzt steigt Auto nach
  20 ruhigen Sekunden in Folge (mindestens 55 fps, p95 unter 34 ms) noch genau einmal eine Stufe auf.
- Intel Iris Xe und Arc starten auf Hoch statt Mittel (gemessen in Eintrag 21: Hoch und Ultra ohne Bild über 100 ms).

### Gemessen (Cloud, Hoch, Feinschwenk, Umkehrungen je Million Pixel)

| Stand | Gesamt | Lamellen rechts | Decke |
|---|---|---|---|
| main | 1'293 | 8'445 | 2'070 |
| nur Lamellen-Fläche | 775 | 802 | 2'111 |
| Lamellen-Fläche + Stangen | 710 | 783 | 1'749 |

Rest: Türkanten und Pflanzen. Auf echter Grafikkarte (Momiks PC) noch nicht nachgemessen.

Zweiter Stand (Ultra, Blick wie Momiks Screenshot, gleiche Messung): gesamt 1'142 → 999, Decke 3'225 → 2'709,
Lamellen 1'640 → 1'471. Ohne Umgebungsverdeckung kaum anders (920 / 2'660): Der Rest an der Decke sind die dünnen
Stangen, die sich bewegen; das zählt die Messung mit.

## 22. Dezember 2026 · (23) Neue Modelle, echte Projekte in den Räumen, ruhigeres Licht, Raum 12 entfernt

- **Stand:** Branch `claude/project-thread-byow68` (PR 10), noch nicht gemergt. **Live seit dem 22. Dezember 2026, 19:02 Uhr**,
  freigegeben von Momik.
- **Deployment:** `https://nexus-b44j5e819-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`, gebaut aus
  Commit `50e6dba` des früheren Repos. Dieser Branch ergänzt nur Lizenzdateien. Zurück geht es auf `nexus-ovbfjn38c-momik.vercel.app`.
- **Ohne Freigabelauf deployt:** `npm run deploy:prod` wurde mit Momiks Ja übersprungen, der Lauf auf einer Grafikkarte fehlt.
- **Raum 12 entfernt:** WILDKAMM ist eingestellt. Die Ausstellung endet nach Raum 11, die Halle ist wieder eine Raumbreite
  kürzer, der Spiellink kommt nicht mehr vor. `games/wildkamm` und die Website des Spiels sind nicht berührt.
- **Neue Modelle:** Mikroskop und Glasglocke (01), Platine mit Kupferkühler (02), Roboter mit Ladestationen (03),
  Spielautomaten, Steuerpult und Planetarium (04), Serverracks und Arbeitsplatz (05), Standuhr mit laufendem Räderwerk (06),
  Pulte, Stühle und Laptops (07), Hocker (08), Schilde, Schwerter und Amboss (09), Tresortür mit Handrad (10), Baum, Tänzerin,
  gotischer Bogen und Scheinwerfer (11). Gebaut mit Sculta und Bob, Quellen und Anleitung in `modelle/`.
- **Echte Projekte:** Orbit Defender (04) spielt nach Regeln, Massen und Farben des C#-Originals. Raum 06 zeigt die Startseite
  der App Prüfungs-Countdown. Raum 07 (jetzt «Control Room») schaltet das Internet je Schulzimmer wie der Hackathon-Prototyp,
  mit Zeitplan und Audit-Log. Raum 08 trainiert Entscheidungsbaum und lineare Regression auf den Daten von LB259, geprüft
  gegen scikit-learn (`tests/tree.test.mts`). Raum 09 zeigt Waffen, Rüstungen und die King-Slime-Trophäe aus UMR.
- **Licht:** Wandfluter 40 % schwächer, Spots in 04, 06, 07, 08 und 09 gedämpft, dunklere Böden in 04, 06, 07 und 08. Anteil sehr heller Pixel
  (Helligkeit über 200 von 255) im Raumbild: Raum 07 von 32 auf 6 %, Raum 08 von 6 auf 2 %; die 6 % sind der Wandbildschirm.
- **2D-Ansicht:** die zehn Raumbilder neu aufgenommen, Alternativtexte angepasst.

### Gemessen

Cloud, Chromium mit Software-Grafik, Stufe Hoch, 1280 × 720, ein Bild je Raum. Eine Bildrate lässt sich so nicht messen.

| Raum | Zeichenaufrufe vorher → nachher | Dreiecke vorher → nachher |
|---|---|---|
| Halle | 765 → 821 | 243k → 268k |
| 01 | 545 → 600 | 103k → 128k |
| 02 | 395 → 410 | 133k → 191k |
| 03 | 367 → 301 | 156k → 355k |
| 04 | 285 → 277 | 91k → 165k |
| 05 | 356 → 245 | 308k → 396k |
| 06 | 203 → 269 | 122k → 291k |
| 07 | 203 → 214 | 131k → 149k |
| 08 | 249 → 258 | 137k → 166k |
| 09 | 268 → 306 | 136k → 233k |
| 10 | 221 → 244 | 122k → 189k |
| 11 | 193 → 204 | 65k → 145k |

Shaderprogramme unverändert 68. Zusätzlicher Download: eine Datei von 1,4 MB.

### Geprüft

- `npm run build`: Typen, Unit-Tests, Ladebudget (3D-Engine 242,1 von 262 KB gzip, Startseite 7,0 von 7,5 KB).
- Browser-Tests in der Cloud (Chromium samt Handy- und Ultrabreit-Format, Software-Grafik): 71 von 72 grün, ganze Führung
  grün. Rot: `befund.spec.ts` «langer Text» (264 ms, Grenze 200 ms). Der Stand davor ist unter gleichen Bedingungen
  ebenso rot (244 und 282 ms).
- Neuer Test: Fehlt die Modelldatei, stehen alle elf Räume mit einfachen Formen da und bleiben bedienbar.

### Offen

- Bildrate auf echter Grafikkarte, Freigabelauf (`npm run e2e:release`), Firefox und WebKit mit 3D.

## 10. Dezember 2026 · (22) Raum 12: WILDKAMM als Insel-Diorama

- **Stand:** `main` 76facef (PR 19, 23, 24; enthält PR 16 aus Eintrag 21). **Live seit 10. Dezember 2026, 23:21 Uhr**,
  freigegeben von Andrin (Entscheid im Projekt-Thread). Kein Tag.
- **Deployment:** `https://nexus-ovbfjn38c-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`,
  über `npm run deploy:prod` (Freigabeprüfung bestanden: Pipeline https://github.com/Momik-jpg/nexus/actions/runs/48606138961).
- **Rückweg:** `npx vercel@latest rollback nexus-nypcpod5k-momik.vercel.app --scope momik` (`v2026.12.05.1`). Nicht ausgeführt.
- **Freigabelauf** auf Andrins PC (Windows, Node 24.11.1), Ordner `NEXUS-release`: 185 Tests bestanden, 3 mit bekanntem
  Grund übersprungen, 0 gescheitert (22:09 UTC). Ein erster Lauf auf 6726452 hatte zwei Firefox-Tests mit axe über dem
  Zeitlimit von 90 s (`keyboard.spec.ts:83`, `lite.spec.ts:88`); im Lauf auf 76facef bestanden beide. Ursache nicht geklärt.
- Nach dem Deployment geprüft: Startseite 200, zwölf Projekte in der Projektansicht, `images/room_wildkamm.webp` 200.
- **Neu:** Raum 12 «Island Diorama» zeigt das Spiel WILDKAMM (`games/wildkamm`) als Inselmodell. Konzept in
  `docs/RAUM-WILDKAMM.md`. Der Knopf im Panel öffnet https://wildkamm.vercel.app/ mit derselben
  Inselnummer. Die Adresse lieferte am Nachmittag kurz den NEXUS-Katalog (PR 23 blendete den Knopf aus); nach der
  Korrektur des Vercel-Projekts liefert sie WILDKAMM, geprüft von Andrins PC aus.
  Die Projektansicht verlinkt das Spiel.
- **Halle:** eine Raumbreite länger (Ende bei z = −89 statt −82). Die Führung geht durch zwölf Räume und heisst jetzt
  «Führung, rund 3 Minuten».
- **2D-Ansicht:** Bild `images/room_wildkamm.webp` (29 KB), aufgenommen in der Cloud mit Software-Grafik, Stufe Hoch.

### Geprüft

- `npm run build`: Typen, Unit-Tests, Ladebudget (3D-Engine 242,6 von 262 KB gzip). Die Startseite liegt mit 7,49 von
  7,5 KB gzip an der Grenze: Ein dreizehntes Projekt geht nur mit höherem Budget oder kleinerem HTML.
- Browser-Tests Chromium in der Cloud (SwiftShader, keine Grafikkarte): 56 von 57 grün, ganze Führung grün.
  Rot: `befund.spec.ts` «langer Text: Tippen blockiert die Seite nicht» (222 bis 317 ms, Grenze 200 ms), schon auf
  `main` (c4ccf6f) in der Cloud rot. Vermutlich die Software-Grafik; auf einer Grafikkarte nicht nachgeprüft.
- GitHub-Pipeline auf PR 19: alle Prüfungen grün.
- Der Vercel-Status «wildkamm» ist auf diesem Branch rot, weil das Projekt `games/wildkamm` baut und der Ordner erst
  mit PR 17 kommt. Kein Fehler von NEXUS.

### Offen

- Bildrate des neuen Raums auf echter Hardware nicht gemessen.

## 9. Dezember 2026 · (21) Schatten-Shader beim Gehen

- **Stand:** PR 16, gemergt (c4ccf6f); live mit Eintrag 22.

### Zugeordnet und geändert

- **Schatten-Shader entstand mitten im Gehen** (offen seit Eintrag 16). `compileAsync` übersetzt nur die Materialien der
  Szene, nicht die Tiefenmaterialien der Schattenkarten. Die Tiefenvariante für instanzierte Teile mit Farbe je Instanz
  (die Eichenlamellen im Gang) entstand erst, als die Lamellen in die Sonnenkamera kamen: blockierend 133 ms (Hoch) und
  91 ms (Ultra) in einem einzigen Grafikaufruf. Jetzt zeichnet die Engine nach dem Vorab-Übersetzen einmal die Szene in
  ein 1 × 1-Ziel, mit der Halle bzw. dem neuen Raum ohne Sichtbarkeitsprüfung (`warmShadows` in `src/engine.ts`).
  Dabei entstehen alle Schattenvarianten. Danach entsteht beim Gang durch die Halle kein Shader mehr.

### Gemessen

Produktionsbuild, Chromium mit Fenster, Intel Iris Xe, 1440 × 900, Gang durch die ganze Halle (26 s) sofort nach dem
Laden, WebGL-Aufrufe mitgeschnitten (Messskript ausserhalb des Repositorys).

| Stufe | Stand | Bilder | Längstes Bild | über 100 ms | über 50 ms | Shader nach dem Laden |
|---|---|---|---|---|---|---|
| Hoch | main (1 Lauf) | 1'501 | 197 ms | 3 | 172 | 1 |
| Hoch | neu (2 Läufe) | 1'924 / 2'309 | 79 / 66 ms | 0 / 0 | 19 / 1 | 0 / 0 |
| Ultra | main (1 Lauf) | 1'562 | 133 ms | 2 | 63 | 1 |
| Ultra | neu (2 Läufe) | 1'963 / 1'978 | 66 / 79 ms | 0 / 0 | 54 / 48 | 0 / 0 |

Die Ultra-Läufe «neu» enthielten zusätzlich eine Änderung an der Bodenspiegelung (jedes Bild neu spiegeln, solange die
Kamera sich bewegt). Sie ist wieder entfernt, weil sie das Flackern nicht messbar verringerte; ohne sie rechnet Ultra
beim Gehen weniger, die Werte sollten also nicht schlechter werden. Nachgemessen ist das nicht.

### Flackern auf Ultra (gemeldet: Holzlamellen an der Seite, Deckenleuchten)

- Messung: Bildfolge per Screencast (rund 40 Bilder je Sekunde, 720 × 450) über 3 s, gezählt werden Pixel, die
  hell-dunkel-hell springen. Bei ruhender Maus: praktisch keine (1 je Million Pixel). Beim langsamen Mitschwenken mit
  der Maus: 500 bis 800 je Million, auf Hoch ähnlich (557).
- Einzeln abgeschaltet (Dev-Server, Ultra, je ein Lauf): Spiegelung 687, Bloom 700, Umgebungsverdeckung 736, alles an
  790 und 666. Kein einzelner Effekt ist die Ursache; die Streuung zwischen zwei gleichen Läufen ist so gross wie die
  Unterschiede.
- Nicht behoben. Vermutlich Kantenflimmern feiner, heller Teile in Bewegung; das ist nicht bewiesen.

### Offen

- Der automatische Auflösungswechsel legt alle Renderziele neu an. In einem Ultra-Lauf auf `main` fiel das mit einem
  Bild von 120 ms zusammen; in den vier Läufen mit dem neuen Stand gab es Wechsel, aber kein Bild über 80 ms.
- Canvas-Bildschirme (Orbit 960 × 540, Countdown 720 × 1600) kosten beim Hochladen je 10 bis 15 ms; kein Hänger,
  aber ein Teil der Bilder über 50 ms.
- Keine Messung auf der RX 7800 XT.

## 6. Dezember 2026 · (20) Ascension, Etappe 2: atomarer Speicher, Browser-Tests, Pipeline, Exponat-Hülle, Raumkonzepte

- **Stand:** Branch `ascension-1`, **nicht gemergt, nicht deployt**. Live bleibt `v2026.12.05.1`.
- Eintrag (19) beschreibt den Zwischenstand `8b2436d`. Seine Lösung für den Speicher (Abgleich in `localStorage`,
  Web Locks, nachträglicher Rückholbestand) ist durch diese Etappe ersetzt.

### Schwächen aus `8b2436d`, nachgestellt und an der Ursache behoben

Nachgestellt mit einem Skript gegen den damaligen Code (6. Dezember 2026, Node 24):

| Schwäche | Nachstellung vorher | Jetzt | Regressionstest |
|---|---|---|---|
| `knownRaw` wird während des Wartens auf die Sperre aktualisiert | Ergebnis «saved», Version des anderen Tabs verloren | Die Ausgangsrevision wird vor dem Rechnen festgehalten; die Datenbank prüft sie in der Transaktion | `befund-db`: veralteter Stand; Browser: zwei Tabs |
| ohne Web Locks nicht atomar | beide Prüfungen bestanden, eine Version verloren | Prüfen und Schreiben sind eine IndexedDB-Transaktion | `befund-db`: 50 Runden gleichzeitig, 12 Schreiber aus 4 Tabs |
| Rückholbestand erst nach dem Ersetzen, Erfolg ungeprüft | Bestand ersetzt, Rückholbestand fehlt, keine Meldung | Rückholbestand steht im selben Datensatz und entsteht in derselben Transaktion | `befund-db`: Kontingent erschöpft; Browser |
| fehlende Prüfsumme im aktuellen Format galt als «alt» | nicht gemeldet (Exportdatei und eigener Speicher) | Nur das alte Format ohne Hülle darf Prüfsummen auslassen | `befund-db`, Browser: «Prüfsumme fehlt» |
| Zeilenvergleich blockiert | 85 bis 220 ms je Eingabe bei 1990 Zeilen | gemeinsamer Anfang und Schluss abgetrennt, Budget 250 000 Felder | `befund-db`: 1 Feld statt 3,96 Mio.; Browser (nur Chromium) |

- **Speicher:** `src/exhibits/befund-db.ts`. Ein Datensatz mit Bestand, Revision und Rückholbestand; jede Änderung
  liest, prüft die Revision und schreibt in einer Transaktion. Ein unlesbarer Datensatz wird nie still überschrieben
  und beim ausdrücklichen Ersetzen in derselben Transaktion aufbewahrt.
- **Migration:** Bestand aus `localStorage` wird einmalig übernommen: schreiben, zurücklesen, Kopie unter
  `nexus.befund.versions.migrated` anlegen, erst dann den alten Schlüssel entfernen. Scheitert ein Schritt, bleiben die
  alten Daten stehen. Ungültige alte Daten bleiben unberührt und lassen sich herunterladen.
- **Ohne IndexedDB** (zum Beispiel gesperrt): Versionen gelten nur für die Sitzung, die Seite sagt das. Der frühere
  Rückfall auf `localStorage` entfällt; wer IndexedDB sperrt und `localStorage` erlaubt, verliert die dauerhafte Sicherung.
- **Entfernt:** `commitRaw`, `serializeStore`, `rescueRaw` samt Tests.

### Weitere bestätigte Fehler (Audit über Befund hinaus)

| Schwere | Fehler | Gefunden durch | Korrektur | Test |
|---|---|---|---|---|
| hoch | Hinweis «Seite neu laden» nach gescheitertem 3D-Download war in der Projektansicht unsichtbar (ganze 3D-Oberfläche ausgeblendet). Das README behauptete das Gegenteil. | Browser-Test | Hinweis bleibt sichtbar | `resilience.spec` |
| mittel | Zugängliche Namen von «NEXUS» und «Info» enthielten die sichtbare Beschriftung nicht (WCAG 2.5.3) | axe im Browser-Test | Namen ergänzt | `keyboard.spec` |
| mittel | Der Hinweis an den unterlegenen Tab stand nur 3 s als Einblendung | Browser-Test in WebKit | Hinweis bleibt im Panel, bis wieder gesichert wird | `befund.spec` |
| mittel | Ein Fehler in einem Exponat (`update`, Zeiger, Aufbau) hätte die Renderschleife für alle Räume angehalten | Lesen des Codes | Hülle `core/lifecycle.ts` | `lifecycle` (9 Prüfungen) |
| niedrig | Arcade-Rekord: veränderter Speichereintrag ergab `NaN`, der Rekord liess sich nie mehr überbieten | Lesen des Codes | `parseStoredNumber` | `storage` |
| niedrig | Ferrum: ein gescheiterter Worker wurde weiterverwendet | Lesen des Codes | beenden und neu anlegen | keiner (nur gelesen) |

**Geprüft und ohne Befund:** GitHub-Antworten mit Skript-, Bild- und `javascript:`-Inhalten erscheinen nicht als
Markup oder Link (Browser-Test). Die Sicherheitsrichtlinie blockiert ein eingeschleustes Inline-Skript (Browser-Test).

**Gefunden und offen:** Der Prüfungs-Countdown hat dieselbe Schwäche mit zwei Tabs, die Befund hatte (letzter
Schreiber gewinnt). Der GitHub-Abruf hat keine Zeitgrenze. Der Zwischenspeicher für GitHub-Daten wird ungeprüft
gelesen (Ausgabe bleibt Text, Links werden geprüft).

### Testinfrastruktur

- **Playwright** (`playwright.config.ts`, `tests/e2e/`), 61 Tests, über alle Projekte 182 Ausführungen, gegen den Produktionsbuild mit den Sicherheitsheadern
  von Vercel. Projekte: `chromium`, `firefox`, `webkit`, `mobil` (emuliertes Pixel 7), `ultrabreit` (3440 × 1440),
  `bild` (Bildvergleich der Projektansicht).
- **Pipeline** (`.github/workflows/ci.yml`) bei jedem Push und Pull Request: Build mit Unit-Tests und Budgets,
  `npm audit`, gitleaks über den ganzen Verlauf, die Browser-Tests ohne 3D in drei Browsern und zwei emulierten
  Fenstergrössen, Bildvergleich. Der Job `release-gate` ist nur grün, wenn alles bestanden ist.
- **Die Pipeline prüft die 3D-Ansicht nicht.** Die Rechner von GitHub haben keine Grafikkarte. Im ersten Lauf
  (47589149584) meldete Firefox «bestanden» mit 41 von 52 übersprungenen Tests (kein WebGL 2), Chromium und WebKit
  wurden mit Software-Darstellung nach 45 Minuten abgebrochen. Die 3D-Tests laufen deshalb als **Freigabelauf**
  (`npm run e2e:release`) auf einem Rechner mit Grafikkarte: sauberer Arbeitsordner, frischer Build, WebGL 2 Pflicht,
  instabile Tests gelten als nicht bestanden, übersprungen werden darf nur, was auf einer kurzen Liste bekannter
  Browser-Grenzen steht. Das Ergebnis gilt für genau einen Commit.
- **Freigabe:** `npm run deploy:prod` deployt nur, wenn für denselben Commit auf `main` sowohl die Pipeline mit
  `release-gate` als auch der Freigabelauf bestanden sind (`scripts/release-gate.mjs`).
- **Vercel:** `vercel.json` setzt `buildCommand` auf `npm run build`. Vorher baute Vercel mit `vite build` und
  übersprang Typprüfung, Unit-Tests und Budgets. Die Browser-Tests laufen nicht auf Vercel; dafür ist die Freigabe da.
  Ein direktes `vercel deploy` an der Freigabe vorbei bleibt technisch möglich.
- **Unit-Tests:** 122 Prüfungen in 13 Dateien (auf `main`: 75 in 9).

### Ergebnisse der Browser-Tests

**Nachweis ist der Freigabelauf für Commit `c354cbc`** (`npm run e2e:release`, 6. Dezember 2026, Windows 11,
Intel Iris Xe, Testbrowser von Playwright 1.65 ohne Fenster, frischer Build, WebGL 2 Pflicht, Dauer 1 h):

| Projekt | bestanden | gescheitert | übersprungen |
|---|---|---|---|
| Chromium | 55 | 0 | 0 |
| Firefox | 53 | 0 | 1 |
| WebKit | 52 | 0 | 2 |
| mobil (emuliertes Pixel 7, Chromium) | 12 | 0 | 0 |
| ultrabreit (3440 × 1440, Chromium) | 3 | 0 | 0 |
| Bildvergleich der Projektansicht | 4 | 0 | 0 |
| **Summe** | **179** | **0** | **3** |

Kein Test brauchte einen zweiten Anlauf. Übersprungen: die Messung der Hauptthread-Unterbrechung in Firefox und
WebKit (nur Chromium liefert sie) und der Sprunglink per Tab in WebKit (Systemeinstellung von Safari).

**Pipeline für denselben Commit:** Lauf 47601951197, alle Jobs und `release-gate` bestanden. Sie prüft Build,
Unit-Tests, Budgets, Abhängigkeiten, Secrets, Bildvergleich auf Linux und alle Browser-Tests ohne 3D.

**Der erste Freigabelauf (Commit `3a25f9f`) scheiterte** mit 9 von 182 Tests: drei Tests in je drei Browsern,
verursacht durch Änderungen, die ich nach den einzelnen Gruppenläufen gemacht hatte. Die Gruppenläufe davor waren
grün; ohne den Gesamtlauf wäre das unbemerkt geblieben.

Im Freigabelauf gemessen (Testbrowser ohne Fenster, Stufe Niedrig, kein Massstab für Besucher):

| Messung | Wert |
|---|---|
| Ganze Führung mit reduzierter Bewegung (Chromium) | 133,5 s |
| Längste Unterbrechung des Hauptthreads beim Tippen in 1990 Zeilen (Chromium) | keine über 50 ms gemeldet |
| Bildrate in den elf Räumen, Chromium | 54 bis 61 Bilder je Sekunde |
| Bildrate in den elf Räumen, Firefox | 19 bis 38 Bilder je Sekunde |
| Bildrate in den elf Räumen, WebKit von Playwright | 2 bis 3 Bilder je Sekunde |

Die 2 bis 3 Bilder je Sekunde in WebKit sind eine Eigenschaft dieses Testbrowsers unter Windows und sagen nichts
über Safari auf einem Mac oder iPhone. Dass Firefox auf demselben Gerät nur ein Drittel bis zwei Drittel der Bildrate
von Chromium erreicht, ist dagegen ein offener Befund.

Was die Browser-Tests gefunden haben, steht oben unter «Weitere bestätigte Fehler». Vier Auffälligkeiten erwiesen
sich als Fehler meiner Tests und sind dort behoben: doppeltes Laden der Seite (brach Downloads ab), Abhängigkeit von
der echten GitHub-Schnittstelle, der Testserver ohne HTTPS (WebKit lud wegen `upgrade-insecure-requests` keine
Skripte) und eine feste Schwelle für die Bildrate.

**Nach `c354cbc` kam nur noch dieser Bericht dazu.** Für den Commit mit dem Bericht gibt es keinen eigenen
Freigabelauf; `npm run deploy:prod` würde ihn deshalb verweigern, bis der Lauf wiederholt ist.

### Architektur

- `core/lifecycle.ts`: Zustände `ready`, `active`, `inactive`, `failed`, `disposed`; kein doppeltes Betreten oder
  Verlassen; Zeiger und Tasten erreichen nur das aktive Exponat. Die Engine ruft Exponate nur noch über die Hülle auf.
- `data/graph.ts`: Technologiegraph aus exakten Katalogeinträgen, Projekt- und Demotechnik getrennt.
- **Nicht getan:** Die vier grossen Dateien sind unzerlegt. Exponate geben ihre Ressourcen weiterhin nie frei
  (`dispose` ist in der Hülle vorgesehen, kein Exponat implementiert es). Budgets gibt es nur für Bundles, nicht für
  Texturen, Zeichenaufrufe, CPU- oder GPU-Zeit.

### Raumkonzepte

Drei bedienbare Blockmodelle unter `prototypes/`, Vergleich und Entscheidung in `docs/RAUMKONZEPTE.md`, Aufnahmen in
`docs/aufnahmen/2026-12-06/`. Entscheidung: Höfe nach Bereich (Konzept C) als Grundriss, die Verbindungen aus dem
Technologiegraphen (Konzept A) als zuschaltbare Ebene, das Schiff (Konzept B) wird nicht weiterverfolgt.
Umgesetzt ist davon in der Ausstellung nichts. Die kritische Einordnung steht in `docs/SELBSTBEWERTUNG.md`.

### Nicht geprüft oder offen

- Echte Geräte: keines. «Mobil» und «ultrabreit» sind emulierte Fenstergrössen in Chromium.
- Screenreader, echter Safari auf macOS oder iOS (WebKit von Playwright ist nicht Safari), Firefox auf Android.
- Leistung: in dieser Etappe keine neuen Messungen der Ausstellung; weiterhin nur Intel Iris Xe. Kein kalter Cache
  über das Netz. Die Ladezeit von 6 bis 9 s ist unverändert.
- Vercel-Build mit dem neuen Build-Befehl: nicht ausgeführt, weil nichts deployt wurde.
- Ausfall eines Exponats im Browser: nur als Logiktest der Hülle.
- Phase 4 des Auftrags (elf Räume als eigenständige Anwendungen): nicht begonnen.

## 5. Dezember 2026 · (19) Ascension, Etappe 1: Datenintegrität im Befund-Speicher, Budgets, Scans

- **Stand:** Branch `ascension-1`, **nicht deployt**. Live bleibt `v2026.12.05.1`.
- **Anlass:** adversariales Audit des Befund-Speichers (`src/exhibits/befund.ts`, `befund-store.ts`).

### Bestätigte Fehler und Korrekturen

| Nr. | Schwere | Fehler vorher | Jetzt | Regressionstest |
|---|---|---|---|---|
| 1 | hoch | Prüfsummen wurden nie verglichen. Beim Laden galt jede 64-stellige Hex-Angabe als gültig, beim Import wurde die Prüfsumme der Datei verworfen und still neu berechnet. Ein veränderter Inhalt fiel nirgends auf. | Laden: Prüfsumme wird nachgerechnet; passt sie nicht, bleibt sie stehen und die Version ist markiert. Import: Abweichungen werden mit Versionsnummer genannt und brauchen eine Bestätigung. | `verifyHashes` (4 Prüfungen), Browser: Speicher und Importdatei verändert |
| 2 | hoch | Zwei Tabs: Der später sichernde Tab überschrieb den Bestand des anderen (verlorene Version). | Schreiben nur, wenn der Speicher noch dem zuletzt bekannten Stand entspricht (`commitRaw`, mit Zurücklesen); sonst wird der fremde Stand geladen und nichts überschrieben. Dazu `storage`-Ereignis und Web Locks, wo vorhanden. | `commitRaw` (4 Prüfungen), Browser: zwei Tabs, einmal mit unterdrücktem Ereignis |
| 3 | mittel | Import ersetzte alle Versionen ohne Rückfrage und ohne Rückweg. | Rückfrage mit Anzahl; der vorige Bestand bleibt einen Schritt lang erhalten («Vorigen Bestand zurückholen»), auch nach «Alle löschen». | Browser |
| 4 | mittel | Die 17. Version entfernte still die älteste. | Rückfrage mit Datum und Länge der betroffenen Version. | Browser |
| 5 | niedrig | Eine beliebig lange Zeichenkette im Feld `hash` wäre mitgespeichert worden. | Angaben über 128 Zeichen gelten als unpassend und werden nicht übernommen. | Fuzzing |

- **Fuzzing:** 20 000 zufällige Eingaben gegen `checkVersions` (auch über JSON, mit `__proto__`, überlangen Feldern,
  ungültigen Zeiten, einzelnen Surrogaten): kein Fehler, Grenzen eingehalten, Angenommenes übersteht Speichern und
  Lesen unverändert. 3000 zufällige Textpaare gegen den Zeilenvergleich. Fester Startwert, also wiederholbar.
- **Im Browser geprüft** (Produktionsbuild, sichtbares Fenster, Iris Xe, Stufe Niedrig, ein Lauf): zwei Tabs sichern
  nacheinander, beide Versionen bleiben; Tab mit veraltetem Stand und unterdrücktem Ereignis schreibt nicht;
  veränderter Speicher zeigt «Bei 1 von 3 Versionen …»; veränderte Importdatei wird nach Ablehnen nicht übernommen und
  nach Annehmen mit neuer Prüfsumme; Rückholen stellt die drei Versionen samt Markierung wieder her; 17. Version nach
  Ablehnen unverändert 16, nach Annehmen ohne «Stand 1». Keine Konsolenmeldungen.

### Sicherheit und Bauprüfung

- **Abhängigkeiten:** `npm audit`: 0 bekannte Schwachstellen (5. Dezember 2026).
- **Secrets:** `gitleaks` über alle 75 Commits: keine Funde. Im Arbeitsordner eine Fundstelle: `.env.local` mit einem
  Vercel-OIDC-Token. Die Datei ist von Git ignoriert, nicht im Verlauf und wird live nicht ausgeliefert (404).
- **HTML-Einschleusung:** im Quelltext kein `innerHTML`, `insertAdjacentHTML`, `outerHTML`, `document.write`, `eval`,
  `new Function`.
- **Neu:** `npm run audit` (Abhängigkeiten und Secrets). Läuft lokal; eine automatische Ausführung bei jedem Push gibt
  es noch nicht.
- **Bundle-Budgets** (`tests/bundle-budget.mjs`, Teil von `npm run build`): Einstieg 19,4 von 22 KB, Stile 7,4 von 8,5,
  3D-Engine 234,7 von 262, Worker 0,5 von 1,5, HTML 6,7 von 7,5 (gzip). Jede neue Skript- oder Stildatei ohne Budget
  bricht den Build ab. Vites Warnwert ist von 1200 auf 900 KB gesenkt und gilt nur noch für den einen bekannten 3D-Chunk.

### Nicht geprüft oder offen

- Zwei gleichzeitig schreibende Tabs im selben Augenblick: Ohne Web Locks bleibt ein sehr kurzes Fenster zwischen
  Lesen und Schreiben; nicht nachgestellt.
- Voller oder gesperrter Speicher im echten Browser (nur als Logiktest), Firefox, Safari, Handy.
- Die übrigen Speicher (Countdown, Orbit-Rekord, Einstellungen) sind nicht geprüft.
- Alle weiteren Phasen von «Ascension»: Browser-Tests im Repository, Zerlegung der grossen Dateien, Lifecycle-Verträge,
  Technologiegraph, Gestaltung, die übrigen Räume, Kontextverlust, Messungen mit kaltem Cache, echte Geräte.

## 5. Dezember 2026 · (18) Teilstrecke Eingang und UMR: Führung, Transformationskette

- **Release:** Tag `v2026.12.05.1` auf Commit `6760b73`.
- **Deployment:** `https://nexus-nypcpod5k-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`,
  freigegeben von Andrin am 5. Dezember 2026. Vercel hat den Commit ohne Blockade angenommen.
- **Rückweg:** `npx vercel@latest rollback nexus-mrn2chwfe-momik.vercel.app --scope momik` (`v2026.12.05`). Nicht ausgeführt.
- **Inhalt:** Führung ab dem Eingang durch alle elf Räume (12 s je Raum, jede Eingabe übergibt die Steuerung);
  Transformationskette im UMR-Inspektor mit sechstem Erklärschritt und Direktlink; das nachträglich geladene UMR-Modell
  wird im Hintergrund übersetzt (`env.prepare`); segmentierte Schalter als Radiogruppen nach ARIA-Muster; README berichtigt.
- **Live geprüft** (Iris Xe, 1440 × 900, sichtbares Fenster, Stufe Hoch, je ein Lauf): gleiche Asset-Namen wie der lokale
  Build. Führung: «Weiter» wechselt den Raum, Tab lässt sie laufen, das Mausrad beendet sie, danach 20 s kein
  Weiterspringen, ein Verlaufseintrag, Adresse `#ferrum`. Direktlink «Kette»: fünf Glieder von `root` bis `tibia_1_1`,
  Winkel und Satz wie lokal. Erster Eintritt in den UMR-Raum: längstes Bild 182 ms, kein blockierender Grafikaufruf
  über 30 ms (vor diesem Release lokal gemessen: 1829 ms, drei Aufrufe zu je rund 0,8 s). Keine Konsolenmeldungen.
- **Nicht geprüft:** ganze Führung auf der Live-Seite (lokal ein Lauf: 158,7 s, vor der Shader-Korrektur), «Bewegung
  reduziert», Handy und Hochformat (Lage der Führungsleiste), 3440 × 1440, Screenreader, RX 7800 XT.
- **Offen aus dem Audit:** Fallstudienfelder aller elf Projekte leer (brauchen Andrins Angaben), keine Browser-Tests im
  Repository, vier Dateien über 40 KB, keine Wiederherstellung nach Kontextverlust.

## 5. Dezember 2026 · (17) Messmethode berichtigt, Pflanzen und Räume in der Ladephase

- **Release:** Tag `v2026.12.05` auf Commit `5e5f71c`.
- **Deployment:** `https://nexus-mrn2chwfe-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`,
  freigegeben von Andrin am 5. Dezember 2026. Zwei Versuche davor blockierte Vercel (`TEAM_ACCESS_REQUIRED`: Commit-Autor
  ohne Zugriff aufs Team; `nexus-obz4jg3ye`, `nexus-oj15vjvn4`). Nachdem Andrin die Autor-E-Mail im Vercel-Konto ergänzt
  hatte, ging derselbe Commit durch.
- **Rückweg:** `npx vercel@latest rollback nexus-jdvtg6cxd-momik.vercel.app --scope momik` (Commit `22a0446`). Nicht ausgeführt.
- **Live geprüft** (Iris Xe, 1440 × 900, sichtbares Fenster, sofort losgegangen, je ein Lauf): gleicher Asset-Name wie
  der lokale Build; Niedrig längstes Bild 85 ms, Hoch 189 ms, Ultra 199 ms, auf keiner Stufe ein Bild über 200 ms;
  Ladezeit 6,4 / 7,6 / 8,5 s. Neun Direktlinks funktionieren, keine Konsolenmeldungen.

### Messmethode berichtigt

Der fensterlose Testbrowser (Chromium headless) zeigte auf Hoch und Ultra wiederkehrende Aussetzer von 1 bis 7 s,
auch im Stand am Hallenende und im Abstand von rund 4 s. Sie verschwinden, sobald nach jedem Grafikbefehl gewartet wird
(`gl.finish`), und treten im sichtbaren Browserfenster nicht auf (Stand am Hallenende, 30 s, 1'546 Bilder, kein Bild
über 0,3 s). Es ist ein Rückstau des fensterlosen Browsers, kein Fehler der Seite.

Folge für frühere Einträge: Zeiten zu «längstes Bild» und «Bilder über 200 ms» auf Hoch und Ultra aus den Einträgen 15
und 16 stammen aus dem fensterlosen Browser und können diesen Rückstau enthalten. Unberührt bleibt der Hauptbefund aus
Eintrag 15: Das blockierende Neuübersetzen der Shader lief im Skript der Seite (32 und 24 s) und ist behoben.

### Geändert

- Pflanzenmodelle laden vor dem Bau der Halle (höchstens 6 s Wartezeit); ihre Shader entstehen nicht mehr nach dem Start.
- Übrige Räume werden schon in der Ladephase gebaut und übersetzt (Zeitbudget 12 s); was nicht hineinpasst, entsteht
  später nur im Stand.

### Gemessen im sichtbaren Fenster

Produktionsbuild, Chromium mit Fenster, Intel Iris Xe, 1440 × 900, Gang durch die ganze Halle (26 s), sofort nach dem
Start losgegangen, je ein Lauf. «Live» ist `22a0446`, «Neu» der lokale Build dieses Eintrags.

| Stufe | Stand | Ladezeit | Bilder | Längstes Bild | Bilder über 200 ms | Bilder über 50 ms |
|---|---|---|---|---|---|---|
| Niedrig | live | 4,0 s | 1'622 | 95 ms | 0 | 9 |
| Niedrig | neu | 5,6 s | 1'571 | 68 ms | 0 | 3 |
| Hoch | live | 5,2 s | 1'393 | 263 ms | 1 | 31 |
| Hoch | neu | 8,3 s | 1'379 | 191 ms | 0 | 23 |
| Ultra | live | 5,1 s | 982 | 341 ms | 4 | 59 |
| Ultra | neu | 8,4 s | 1'114 | 338 ms | 1 | 52 |

Der neue Stand ist beim Losgehen etwas ruhiger und lädt dafür 1,6 bis 3,3 s länger.

### Offen

- Je ein Lauf auf einem Gerät; keine Messung auf der RX 7800 XT.
- Ein versuchsweises Vorzeichnen aller Räume in der Ladephase brachte keine messbare Verbesserung, verlängerte das
  Laden um 5 bis 8 s und ist wieder entfernt.
- Ultra liegt auf der Iris Xe bei 23 ms je Bild im Median; die Stufe ist für dieses Gerät zu schwer.

## 4. Dezember 2026 · (16) Resthänger auf Hoch und Ultra

- **Quellstand:** Commit `22a0446`. **Deployment:** `https://nexus-jdvtg6cxd-momik.vercel.app`, live seit dem 4. Dezember 2026, freigegeben von Andrin. Kein Tag.

### Zugeordnet und geändert

- **Anfangs unsichtbare Teile** (Türschleier, Knochenansicht, Vergleichsmodell) wurden nicht vorab übersetzt; ihr Shader
  entstand blockierend beim ersten Erscheinen (40 bis 240 ms). Das Vorab-Übersetzen erfasst sie jetzt.
- **Bodenspiegelung auf Ultra** rechnet nur noch jedes zweite Bild neu. Im Profil (Dev-Server) lag rund ein Drittel der
  Rechenzeit je Bild im zweiten Szenendurchgang der Spiegelung. Sichtvergleich der Halle auf Ultra: kein Unterschied erkennbar.

### Gemessen

Produktionsbuild, lokales Chromium, Intel Iris Xe, 1440 × 900, Gang durch die ganze Halle (26 s), 8 s nach dem Laden.
«Live» ist `v2026.12.03.1`, «Neu» der lokale Build.

| Stufe | Stand | Bilder | Längstes Bild | Bilder über 200 ms | Bilder über 50 ms |
|---|---|---|---|---|---|
| Niedrig | neu (1 Lauf) | 1'652 | 185 ms | 0 | 9 |
| Hoch | live (1 Lauf) | 1'460 | 776 ms | 3 | 12 |
| Hoch | neu (1 Lauf) | 1'507 | 136 ms | 0 | 14 |
| Ultra | live (1 Lauf) | 1'331 | 631 ms | 2 | 45 |
| Ultra | neu (3 Läufe) | 995 / 1'261 / 1'352 | 1'405 / 203 / 203 ms | 13 / 1 / 1 | 74 / 61 / 49 |

Der erste Ultra-Lauf lief direkt nach einem Build auf demselben Rechner und ist ein Ausreisser; er steht trotzdem hier.

### Offen

- Auf Hoch und Ultra entsteht beim Gehen noch ein Shader blockierend (rund 50 bis 110 ms), vermutlich eine Variante für
  Schatten oder für die Rückseite von Glas; nicht behoben.
- Texturen, die beim Raumaufbau noch laden, werden weiterhin beim ersten Erscheinen hochgeladen (je rund 20 ms).
- Ultra liegt auf der Iris Xe im Mittel bei 18 ms je Bild und hat viele Bilder über 50 ms: Die Stufe ist für dieses
  Gerät zu schwer, das ist kein Hänger.
- Keine Messung auf der RX 7800 XT.

## 3. Dezember 2026 · (15) Hänger beim Gehen: fester Lichtsatz, Vorab-Aufbau

- **Release:** Tag `v2026.12.03.1` auf Commit `e1c5578`.
- **Deployment:** `https://nexus-9v9ezst60-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`,
  freigegeben von Andrin am 3. Dezember 2026. Zwei Versuche davor blockierte Vercel («commit author doesn't have access
  to this team», `nexus-aat4pry4u`, `nexus-qpg0wfch3`); der dritte ging ohne Änderung am Repository durch.
- **Rückweg:** `npx vercel@latest rollback nexus-dbwrjw2i6-momik.vercel.app --scope momik` (`v2026.12.03`). Nicht ausgeführt.
- **Live geprüft:** gleicher Asset-Name wie der lokale Build; Gang durch die Halle auf der Live-Adresse (Iris Xe,
  1440 × 900, je ein Lauf): Niedrig 1'705 Bilder, längstes 113 ms, keines über 200 ms; Hoch 1'576 Bilder, längstes
  765 ms, zwei über 200 ms. Neun Direktlinks funktionieren, keine Konsolenmeldungen.

### Ursache

Auf jeder Stufe, auch auf Niedrig, fror das Bild beim Gehen sekundenlang ein. Die Grafikkarte war nicht ausgelastet
(Niedrig: rund 5 ms je Bild). Vier Räume brachten eigene Lichter mit (Ferrum, Orbit, Befund, Umbra), zwei davon kamen
verspätet dazu, und Umbra schaltete beim Betreten die Schatten seines Spots um. Jede Änderung an Zahl oder Schatten der
Lichter zwingt three.js, die Shader aller beleuchteten Materialien neu zu übersetzen, und zwar blockierend im Bild.
Zusätzlich übersetzte das Vorab-Übersetzen auf Stufen mit Nachbearbeitung die falsche Variante (Zeichenfläche statt
Zwischenziel).

### Geändert

- **Fester Lichtsatz:** Ein Punktlicht und ein Spot mit Schatten bestehen von Anfang an in der Szene; Ferrum und Umbra
  benutzen sie. Die beiden Flächenlichter (Orbit, Befund) sind durch additiven Lichtschein ersetzt. Schatten des Spots
  hängen nur noch an der Qualitätsstufe.
- **Vorab-Übersetzen** trifft jetzt die Variante, die gezeichnet wird.
- **Räume entstehen im Hintergrund** kurz nach dem Start, der nächste zuerst; ihre Texturen werden einzeln je Bild hochgeladen.
- Die Fehlerabfrage nach dem Übersetzen ist im Produktionsbuild aus.

### Gemessen

Produktionsbuild, lokales Chromium, Intel Iris Xe, 1440 × 900. Einmal mit dem Mausrad durch die ganze Halle (26 s),
8 s nach dem Laden gestartet. «Alt» ist die Live-Seite `v2026.12.03`, «Neu» der lokale Build. Je ein Lauf.

| Stufe | Stand | Bilder in 26 s | Längstes Bild | Bilder über 200 ms | Blockiert in Grafikaufrufen | Weg geschafft |
|---|---|---|---|---|---|---|
| Niedrig | alt | 55 | 13'477 ms | 10 | 32,5 s | 52 % |
| Niedrig | neu | 1'700 | 62 ms | 0 | 0,01 s | 96 % |
| Hoch | alt | 60 | 18'775 ms | 6 | 23,7 s | 39 % |
| Hoch | neu | 1'475 | 541 ms | 3 | 0,13 s | 96 % |

Im Stand war und ist Niedrig bei 60 Bildern pro Sekunde (Skriptzeit je Bild Median 5 bis 6 ms, alt wie neu).

### Geprüft

- `npm run build` (57 Prüfungen), neun Direktlinks im Produktionsbuild, keine Konsolenmeldungen.
- Sichtvergleich der vier umgebauten Räume bei 1440 × 900: Ferrum und Umbra unverändert bis auf die jetzt richtig
  ausgerichtete Lampe in Umbra; Orbit und Befund ohne Flächenlicht etwas flacher beleuchtet.

### Offen

- Nur auf einem Gerät und je einmal gemessen; keine Messung auf der RX 7800 XT.
- Auf Hoch bleiben drei kurze Hänger (bis 0,5 s), vermutlich Raumaufbau und Texturen; nicht einzeln zugeordnet.
- Ein Stufenwechsel übersetzt weiterhin alle Shader neu.
- Alle elf Räume liegen jetzt kurz nach dem Start im Speicher (vorher erst nach einem ganzen Rundgang).

## 3. Dezember 2026 · (14) Inspektor, Durchgangsdiagnose, Übergänge, Verlauf

- **Release:** Tag `v2026.12.03` auf Commit `34f3cdb` (`Momik-jpg/nexus`, privat).
- **Quellstand:** Commits `8a5a08f`, `ced405f`, `c41d907`, `c9f91a8`, `2c0dbc6`, `4cd7d36`, `e9208fa`, `34f3cdb` auf `main`.
- **Deployment:** `https://nexus-dbwrjw2i6-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`,
  freigegeben von Andrin am 3. Dezember 2026. Als Metadatum `gitCommit` hinterlegt.
- **Rückweg:** `npx vercel@latest rollback nexus-dn0ifpz0w-momik.vercel.app --scope momik` (Commit `70fbb95`). Nicht ausgeführt.
- **Live geprüft:** Status «Ready», Startseite 200, Sicherheitsheader gesetzt, dieselben Asset-Namen wie der lokale Build;
  alle neun Direktlinks samt Browser-Zurück funktionieren auf der Live-Adresse, keine Konsolenmeldungen
  (lokales Chromium, 1440 × 900, Stufe Mittel).
- **Aufnahmen:** `docs/aufnahmen/2026-12-03/` (Vorher-Nachher bei 2560 × 1440, Inspektor in allen fünf Erklärschritten).

### Neu

- **UMR-Inspektor:** wählbarer Knochenbaum (Maus, Tastatur, Touch), Abschnitte für Wiedergabe, Ansicht, Vergleich,
  gewählten Knochen und Modell; Einzelbildschritt im Raster der Schlüsselbilder; Zeitleiste mit Schlüsselbild-Marken;
  Vergleichsmodell (Bindepose, gemerkte Pose oder zweite Animation); Explosionsansicht; Achsen am Drehpunkt;
  geführte Erklärung in fünf Schritten, die den Inspektor passend einstellt.
- **Durchgangsdiagnose** im Info-Dialog: Zeit der Grafikkarte je Renderdurchgang und je abgeschaltetem Teil,
  mit Kontrollmessung am Ende.
- **Übergänge im Gang:** Pflanzen wachsen ein statt aufzupoppen; ein Schleier in der Türöffnung deckt ferne Räume,
  bevor deren Inhalt abschaltet.
- **Verlauf:** Browser-Zurück aus dem Raum führt an dieselbe Lesestelle der Projektansicht; neuer Knopf
  «Zur Projektbeschreibung» im Raumpanel.

### Nachtrag vom selben Tag

- **Direktlinks:** In der Projektansicht führt bei UMR je ein Knopf direkt in einen der fünf Erklärschritte des Inspektors
  (geprüft: Schritt 3 und 5 werden eingestellt; Browser-Zurück stellt Lesestelle 2320 px und Fokus wieder her).
- **Licht:** Raum «Signal Field» überstrahlte in der Mitte zu Weiss (additive Fläche auf hellem Holz), der Lerntisch hatte
  einen hellen Fleck, der Drehteller im UMR-Raum lief im Lichtkegel ins Weiss. Alle drei korrigiert; der Drehteller ist jetzt
  matt anthrazit. Aufnahmen: `raeume_alle.jpg`, `raeume_licht_vorher_nachher.jpg`.
- **Kamera:** Der Raum «Version Vault» öffnet näher am Exponat.
- Geprüft mit lokalem Chromium (Playwright aus dem npm-Cache, Iris Xe), Dev-Server, 1440 × 900, Stufe Hoch.
- **Direktlinks für Ferrum und Befund:** Ferrum startet die Messung mit 50'000 oder 500'000 Entities, Befund lädt den
  Beispieltext in den Entwurf (nie über ungesicherte Änderungen, nie in gesicherte Versionen) oder zeigt die Versionsliste.
  Alle neun Direktlinks im Produktionsbuild geprüft: Ziel eingestellt, Browser-Zurück stellt Lesestelle und Fokus wieder
  her, keine Konsolenmeldungen.
- **Wandziffern:** hängen 65 cm tiefer; in «Creature Laboratory», «Infrastructure Room» und «Version Vault» ist die
  Ausgangskamera nachgestellt, später auch in «Performance Core». Die Glasscheiben im «Creature Laboratory» sind
  3,3 statt 4,2 m hoch und verdecken den Raumnamen nicht mehr.
- **Fensterformate:** Geprüft bei 1440 × 900 und 3440 × 1440: Ziffer in allen Räumen mit Gravur ganz im Bild
  (`raeume_alle.jpg`, `raeume_3440x1440.jpg`). In «Time Monolith» und «Armory» steht das Exponat teils davor.
- **Hochformat:** Unter einem Seitenverhältnis von 1,3 wächst der senkrechte Bildwinkel (höchstens 80°), damit das Bild
  waagrecht nicht enger wird. Bei 900 × 1600 sind die Exponate wieder ganz zu sehen (`raeume_hochformat_900x1600.jpg`).
  Offen: Die Ziffern in «Creature Laboratory», «Infrastructure Room» und «Armory» sind dort links angeschnitten, weil das
  Panel das Bild nach links schiebt.

### Gemessen

Gerät für alle Zahlen: Intel Iris Xe (ANGLE, Direct3D 11), Chromium 156. Alles kurze Stichproben, keine Dauermessung.

| Messung | Bedingung | Vorher | Nachher |
|---|---|---|---|
| Zeit der Grafikkarte je Bild | Dev-Server, Stufe Hoch, Halleneingang, Zeichenpuffer 1355 × 1197, MSAA 4×, je 2,4 s | 35,4 ms | 22,1 ms |
| Bildabstand Median | wie oben | 50,2 ms | 33,4 ms |
| davon Verdeckung / Bloom / Tonwert | wie oben | 8,3 / 4,5 / 3,2 ms | 3,4 / 1,9 / 1,3 ms |
| Zeit der Grafikkarte je Bild, Ultra | wie oben, Spiegel 678 × 599, Schatten 4096; **nicht belastbar** (zu wenige Bilder im ersten Abschnitt) | 41,7 ms | 30,5 ms |
| Bildsprung Gangpflanzen | Stufe Hoch, 678 × 599, geänderte Pixel in einem Bild | 563 bis 713 | 30 bis 40 |
| Bildsprung Rauminhalt | wie oben, vier Räume bei 24 bis 26 m | 1'362 bis 6'474 | 26 bis 229 |
| Shader-Programme bei Inspektor-Bedienung | Dev-Server, erste Auswahl, Drahtgitter, Knochen, Vergleich, Explosion | – | unverändert (328) |
| Ressourcen über vier Raumrunden | Dev-Server, nach der ersten Runde | – | 906 Geometrien, 98 Texturen, 326 Programme, konstant |

«Vorher» der Ultra-Zeile enthält bereits die neue Kantenglättung, aber noch volle Glasauflösung und Glas im Spiegelbild.

### Geprüft

| Prüfung | Bedingung | Ergebnis |
|---|---|---|
| `npm run build` | Node 24 | Typprüfung, 57 Prüfungen, CSP-Hash und Build bestanden |
| Inspektor | Produktionsbuild (`vite preview`), Chromium über Playwright | sieben Abschnitte, 23 Baumzeilen, fünf Erklärschritte, Merken und Vergleichen, keine Konsolenmeldungen |
| Verlauf | Produktionsbuild | Projektansicht → Raum → Zurück: gleiche Lesestelle (y = 12'282) und Fokus auf dem auslösenden Knopf; Vor, Raumwechsel und «Zur Projektbeschreibung» stellen den jeweiligen Zustand wieder her |
| Bildvergleich alt gegen neu | beide als Produktionsbuild, 2560 × 1440, Stufe Hoch, Bewegung reduziert | Eingang 0,47 %, Serverraum 1,6 % abweichende Pixel (Schwelle 24 von 255); UMR-Raum 6,9 %, dort durch neues Panel, Drehwinkel und wandernden Glanz des Drehtellers |

### Nicht geprüft oder offen

- Keine Messung auf der RX 7800 XT bei 3440 × 1440; die Diagnose im Info-Dialog liefert dort kopierbare Werte.
- Zeitmessung der Grafikkarte fehlt in Firefox und Safari; die Diagnose zeigt dann nur Bildabstände.
- Touch und Screenreader am Knochenbaum nur über Rollen und Tastaturereignisse geprüft, nicht auf echten Geräten.
- Raumausstattung blendet am Abschaltabstand weiterhin hart um, jetzt hinter dem Schleier; Reste (26 bis 229 Pixel)
  stammen von Teilen, die aus der Türöffnung ragen.

## 2. Dezember 2026 (13) · Etappe B und C: Inspektor, Versionstisch, Messwerkzeuge

- **Quellstand:** Commit `70fbb955c0657a1043f2126522834db55c371c6f` auf `main` (`Momik-jpg/nexus`, privat). **Deployment:** `https://nexus-dn0ifpz0w-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-fte04ydmv-momik.vercel.app --scope momik` (Etappe A, Commit `50c76e4`). Nicht ausgeführt.
- **Enthalten (elf Commits seit Etappe A):** UMR-Inspektor (Pause, Zeitleiste, Referenzansichten, Knochenwahl, Loader-Grenzen), Befund-Versionstisch (Statuszeile, Zeilenvergleich, Wiederherstellen, Beispieltext), Qualitätsvergleich und Messroute im Info-Dialog, Ausleger-Schilder, ferne Räume ausgeblendet und Schatten nur bei Bedarf, Tageshimmel, Touch-Regeln nach Eingabegerät, niedrige Fenster, Countdown-Zeitzone, Worker-Ende, Beton-Scans aus der Auslieferung, Referenzanalyse.
- **Geprüft:** `npm run build` mit 18 + 4 + 10 + 7 + 4 Prüfungen. Live: Engine-Datei bytegleich mit dem lokalen Build; Beton-Scans nicht mehr abrufbar (404), Putz-Scan abrufbar; im Browser Raum UMR mit Inspektor-Gruppen (Animation, Zeitleiste, Referenzansicht, Ansicht, Drehteller, Knochen, Tempo), Info-Dialog mit Technik, Qualitätsvergleich und Messroute, keine CSP-Verstösse, keine Fehler.
- **Messwerte vom Entwicklungsgerät (Intel Iris Xe, Dev-Server, 1600 × 900):** Halle am Eingang auf Hoch 1628 → 869 Zeichenaufrufe, Median 39,8 → 32,8 ms. Messroute auf Mittel: Median 16,9 ms, p95 26,5 ms, ein Bild über 50 ms. Zehn Raumrunden: 871 Geometrien und 115 Texturen konstant.
- **Nicht geprüft:** Zielsystem (RX 7800 XT, 3440 × 1440), drei Läufe à 60 s je Konfiguration, zehn Minuten Dauerbetrieb, echte Android- und Apple-Geräte, Firefox, Safari, Screenreader, Rückweg.
- **Offen:** Fallstudien, eigener Beitrag, Name und Kontakt (Angaben des Eigentümers); Raum-Lebenszyklus mit Freigabe (nach der Ressourcenmessung zurückgestellt).

## 2. Dezember 2026 (12) · Etappe A: Auflösung und Renderziele

- **Quellstand:** Commit `50c76e4d593b010e18356005a43d194166003431`. **Deployment:** `https://nexus-fte04ydmv-momik.vercel.app`.
- Adaptive Auflösung wirkt auf jeder Stufe am Zeichenpuffer, MSAA folgt der Fenstergrösse, Renderziele in ganzer Puffergrösse, ehrliche Auflösungsanzeige. Live: Engine-Datei bytegleich.

## 2. Dezember 2026 (11) · Feinschliff, Repository

- **Quellstand:** Commit `3b779a718356f51324a38d390f39cc721307a7c9` auf `main`, gepusht nach `https://github.com/Momik-jpg/nexus` (privat). **Deployment:** `https://nexus-ikvdbzf4z-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-94fhbe8e2-momik.vercel.app --scope momik` (Commit `539df95`). Nicht ausgeführt.
- **Bauen aus sauberem Stand:** frischer Klon des Repositories, `npm ci && npm run build` bestanden; Engine-Datei identisch mit dem Arbeitsstand. Nötig dafür war `.gitattributes` (LF), sonst bricht unter Windows die CSP-Hashprüfung ab.
- **Geprüft:** `npm run build` mit 15 + 4 + 6 + 7 Prüfungen; Gitleaks über die ganze Historie ohne Funde. Live: Engine-Datei und Eingangsbild bytegleich mit dem lokalen Stand, `robots.txt` und `sitemap.xml` abrufbar, 3D-Start im Browser ohne CSP-Verstösse und ohne Konsolenfehler. Im Dev-Server: Aufnahmen in voller Auflösung (2400 × 1350, Stufe Hoch) von Halle und Raum Befund angesehen.
- **Gemessen:** Raum Befund auf Hoch: 217 Zeichenaufrufe und 0,18 Mio. Dreiecke je Bild nach der Pflanzen-Optimierung; davor 1475 und 1,57 Mio. (bei mehr gebauten Räumen, daher nur eingeschränkt vergleichbar).
- **Bekannt:** `oak_color` wird zweimal angefordert (Materialien und Scan-Lader). Die Beton-Scans (3,5 MB) liegen ungenutzt im Projekt.
- **Nicht geprüft:** Bildraten, übrige Räume einzeln, breite Monitore, echte Geräte, Firefox, Safari.

## 2. Dezember 2026 (10) · Mindestschärfe auf allen Bildschirmgrössen

- **Quellstand:** Commit `539df95ed647703056a30f482f08fa4b218d8b5b`. **Deployment:** `https://nexus-94fhbe8e2-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-4zkiuqah5-momik.vercel.app --scope momik` (Commit `7f274ce`). Nicht ausgeführt.
- **Geprüft:** `npm run build` mit 15 + 4 + 6 + 7 Prüfungen; Engine-Datei live bytegleich mit dem lokalen Build, Zoom-Regel im ausgelieferten CSS. Im Dev-Server bei 3840 × 2160: Zeichenpuffer 3840 × 2160, Oberfläche 1,5-fach, vollständig im Bild. Bei 5000 × 5000: Projektansicht 62 % der Breite, kein seitliches Scrollen.
- **Nicht geprüft:** 3D-Szene bei 5000 × 5000 (Testfenster schafft die Grösse nicht), Bildraten bei hohen Auflösungen, echte Geräte.

## 2. Dezember 2026 (9) · Türrahmen, 2K-Texturen, Kantenglättung

- **Quellstand:** Commit `7f274ce02c118a468617914c9e02856e7a8af0f9`. **Deployment:** `https://nexus-4zkiuqah5-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-kfb1x49fh-momik.vercel.app --scope momik` (Commit `85b5336`). Nicht ausgeführt.
- **Geprüft:** `npm run build` mit 15 + 4 + 4 + 7 Prüfungen; Engine-Datei live bytegleich mit dem lokalen Build; 2K-Putztextur live abrufbar. Im Dev-Server bei 1600 × 900 auf Hoch: Zeichenpuffer 2400 × 1350, grosse Texturen geladen, Türrahmen im Gang sichtbar.
- **Nicht geprüft:** Schärfe am Bild in voller Auflösung, Räume von innen, Bildraten, echte Geräte.

## 2. Dezember 2026 (8) · Farbsäume an den Lamellen

- **Quellstand:** Commit `85b5336d2253b6109105da9b2bf0b7dcfe02b1ad`. **Deployment:** `https://nexus-kfb1x49fh-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-e6aij9j7d-momik.vercel.app --scope momik` (Commit `8bc73b4`). Nicht ausgeführt.
- **Geprüft:** `npm run build` mit 15 + 4 + 4 + 7 Prüfungen; Engine-Datei live bytegleich mit dem lokalen Build und ohne den Farbversatz; im Dev-Server auf Stufe Mittel per Screenshot ohne Farbsäume.
- **Nicht geprüft:** Live-Seite im Browser, Bewegung, andere Stufen.

## 2. Dezember 2026 (7) · Putz und Holz, Schärfe, Pflanzenmodelle

- **Quellstand:** Commit `8bc73b44cad7658a013a5d1ef796b4cfb7c29eed`. **Deployment:** `https://nexus-e6aij9j7d-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-f2eado6mu-momik.vercel.app --scope momik` (Commit `73eb706`). Nicht ausgeführt.
- **Geprüft:** `npm run build` mit 15 + 4 + 4 + 7 Prüfungen; Engine-Datei live bytegleich mit dem lokalen Build. Live im Browser (1280 × 720, Stufe Mittel auto): 3D-Start, Putz- und Holztexturen sowie beide Pflanzenmodelle geladen, keine CSP-Verstösse, keine Konsolenfehler.
- **Bekannt:** Auf Stufe Mittel (ohne Kantenglättung) zeigen die Eichenlamellen aus schrägem Winkel farbige Säume. Das Eingangsbild der Projektansicht zeigt noch die frühere Betonfassade.
- **Nicht geprüft:** Räume einzeln auf der Live-Adresse, Bildraten, breite Monitore, echte Geräte.

## 2. Dezember 2026 (6) · Leben in Halle und Räumen

- **Quellstand:** Commit `73eb706fc4b2ae4ec003b6c268ce964116dd49a3`. **Deployment:** `https://nexus-f2eado6mu-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-7xacjlchl-momik.vercel.app --scope momik` (Commit `c6e28f5`). Nicht ausgeführt.
- **Geprüft:** `npm run build` mit 15 + 4 + 3 + 7 Prüfungen; Engine-Datei live bytegleich mit dem lokalen Build; neue Texturen live abrufbar (Stichprobe von drei Dateien, `image/webp`); CSP-Header gesetzt. Im Dev-Server Gang und UMR-Raum per Screenshot, keine Konsolenfehler.
- **Nicht geprüft:** Live-Seite im Browser (Testbrowser war nicht mehr verbunden), übrige Räume einzeln, Bildraten, echte Geräte.

## 2. Dezember 2026 (5) · Raumthemen und Gang

- **Quellstand:** Commit `c6e28f5d04941e1e595d5b9ee7c5ce8ca378d406`. **Deployment:** `https://nexus-7xacjlchl-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-aajvtgvcz-momik.vercel.app --scope momik` (Commit `71d80dd`). Nicht ausgeführt.
- **Geprüft:** `npm run build` mit 15 + 4 + 3 + 7 Prüfungen; Engine-Datei live bytegleich mit dem lokalen Build; im Dev-Server Gang und Orbit-Raum per Screenshot, keine Konsolenfehler.
- **Nicht geprüft:** die übrigen neun Raumthemen einzeln, Bildraten, echte Geräte, Durchklicken auf der Live-Adresse.

## 2. Dezember 2026 (4) · Kamera, ruhiges Licht, Raumausstattung

- **Quellstand:** Commit `71d80dd4d2967bd6502beffeaa8fefbac450ed3b`. **Deployment:** `https://nexus-aajvtgvcz-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`.
- **Rückweg:** `npx vercel@latest rollback nexus-58siq669d-momik.vercel.app --scope momik` (Commit `1d7c260`). Nicht ausgeführt.
- **Geprüft:** `npm run build` mit 15 + 4 + 3 + 7 Prüfungen; Engine-Datei live bytegleich mit dem lokalen Build; live im Raum Befund: Infotafel blättert und Raumlicht wechselt über die Schaltflächen im Panel. Im Dev-Server: Klick auf die Infotafel in der Szene, Raumwechsel, Rückweg in die Halle, keine Konsolenfehler.
- **Nicht geprüft:** Flackern in Bewegung und Bildraten (Testbrowser gedrosselt), Klick auf den Wandschalter in der Szene, echte Geräte.

## 2. Dezember 2026 (3) · Spiegelung, Schatten, Auflösung bei manueller Stufe

- **Quellstand:** Commit `1d7c260bd9924f0575df0a1df3f0dbbd3d0eddf5` auf `main` (lokales Repository, kein Remote).
- **Deployment:** `https://nexus-58siq669d-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`, Metadatum `gitCommit` gesetzt.
- **Rückweg:** vorige Produktion `https://nexus-hubo7dhqa-momik.vercel.app` (Commit `f4da2e5`):
  `npx vercel@latest rollback nexus-hubo7dhqa-momik.vercel.app --scope momik`. Nicht ausgeführt.

### Geprüft

| Prüfung | Bedingung | Ergebnis |
|---|---|---|
| `npm run build` | Node 24, lokal | Typprüfung, 15 Befund-, 4 Katalog- und 3 Qualitätsprüfungen, CSP-Hash, Build bestanden |
| Arbeit pro Bild | Dev-Server, Halle, 1554 × 873, Zähler im Renderer | Ultra: Spiegel-Renders 3 → 1, Schattendurchläufe 2 → 1, Zeichenaufrufe 2363 → 1368. Hoch: Schatten 2 → 1, Zeichenaufrufe 1110 → 955 |
| Sichtprüfung | Dev-Server, Ultra | Spiegelung und Schatten sichtbar, keine Konsolenfehler |
| Auslieferung | Live | Engine-Datei bytegleich mit dem lokalen Build, Header gesetzt |

### Nicht geprüft oder offen

- Bildraten und Bildzeiten: Das Testfenster war gedrosselt (rund 1 Bild pro Sekunde auf allen Stufen). Belegt ist nur die geringere Arbeit pro Bild, keine FPS-Verbesserung.
- Der neue Stand wurde nicht im Browser auf der Live-Adresse durchgeklickt.
- Unverändert: Ultra-Pixelbudget (8,3 Mio.), 4096er Schattenkarte, synchroner Raumaufbau.

## 2. Dezember 2026 (2) · UMR-Texte

- **Quellstand:** Commit `f4da2e5cc657c89f40f02baddc67967f804ff24c`. **Deployment:** `https://nexus-hubo7dhqa-momik.vercel.app`.
- Projektansicht, Bildlegende, Raumtext und README sprechen von einem UMR-Arbeitsstand statt vom «echten Modell aus der Mod». Live im HTML und in der Engine-Datei nachgesehen, nicht im laufenden 3D-Raum.

## 2. Dezember 2026 (1) · Befund-Datenerhalt, mobile Bedienung, Modelltext

- **Quellstand:** Commit `cf9bfeb489fbea26abb01d286df65d62f179f01c` auf `main` (lokales Repository, kein Remote).
- **Deployment:** `https://nexus-cb2ne0psp-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`, Metadatum `gitCommit` gesetzt.
- **Rückweg:** vorige Produktion `https://nexus-btme3yyrs-momik.vercel.app` (Commit `8991cfd`):
  `npx vercel@latest rollback nexus-btme3yyrs-momik.vercel.app --scope momik`. Nicht ausgeführt.

### Geprüft

| Prüfung | Bedingung | Ergebnis |
|---|---|---|
| `npm run build` | Node 24, lokal | Typprüfung, 15 Befund- und 4 Katalogprüfungen, CSP-Hash, Build bestanden |
| Gitleaks | ganze Historie | keine Funde |
| Rettung beschädigter Daten | Live, Handy-Emulation 375 × 812 | ältere Rettung bleibt, neue unter `.rescue.1`, Meldung und Download-Knopf korrekt |
| Touch-Ziele | Live, Handy-Emulation | alle sichtbaren Bedienelemente in Topbar und Panel mindestens 44 px hoch, kein waagrechtes Scrollen |
| Ton und Bewegung im Info-Dialog | `vite preview`, Handy-Emulation | erreichbar, Zustand mit Topbar synchron |
| Header und CSP | Live | gesetzt, keine CSP-Verstösse beim 3D-Start |

### Nicht geprüft oder offen

- Safe-Area-Abstände nur im CSS ergänzt, nicht auf Geräten mit Home-Indikator geprüft.
- Reale Android- und Apple-Geräte, Screenreader, 200 % Text, längere Messläufe, Rückweg-Probe.
- UMR-Geometrie und -Animation in NEXUS weichen inhaltlich vom aktuellen Mod-Worktree ab (Textur identisch).
- Kein Remote-Repository.

## 1. Dezember 2026 · Projektansicht zuerst, Katalog, Härtung, Sicherheitsheader

- **Quellstand:** Commit `8991cfd59169ca5dcb9a8e7c51cd27e0c56bbbf2` auf `main` (lokales Repository, kein Remote).
- **Deployment:** `https://nexus-btme3yyrs-momik.vercel.app`, Produktion unter `https://nexus-sigma-beige.vercel.app`. Beim Deploy als Metadatum `gitCommit` hinterlegt. Vercel baut aus dem hochgeladenen Quellstand mit `vite build`.
- **Bauen aus sauberem Stand:** `npm ci && npm run build` (Typprüfung, Tests, Katalogprüfung, CSP-Hashprüfung, Build).
- **Rückweg:** Die vorige Produktion ist `https://nexus-h9np7zh3u-momik.vercel.app` (Commit `6b4f01e`). Zurückschalten mit
  `npx vercel@latest rollback nexus-h9np7zh3u-momik.vercel.app --scope momik`.
  Der Rückwechsel wurde nicht ausgeführt, weil er die öffentliche Seite umschaltet.

### Geprüft

| Prüfung | Bedingung | Ergebnis |
|---|---|---|
| `npm test` | Node 24, lokal | 10 Befund-Prüfungen und 4 Katalogprüfungen bestanden |
| CSP und Header | `vite preview` und Live-Adresse, Chrome | Header gesetzt; keine CSP-Verstösse bei Projektansicht, 3D-Start, Ferrum-Worker, GitHub-Abruf |
| Erstbesuch | Live, frischer Browserkontext | Projektansicht, kein Engine-Request vor der Auswahl, rund 108 KiB übertragen (ohne Schriftdateien), LCP 1,36 s im Labor |
| Direktlink, Zurück | Live | `#orbit` öffnet den Raum, Zurück nach Raumwechsel stellt den vorigen Raum wieder her |
| Unbekannte Adresse | `vite preview` | Hinweis über der Übersicht |
| 320 px Breite | Browser-Emulation | kein waagrechtes Scrollen |
| Leistung | siehe README, Produktionsbuild, Iris Xe | Niedrig 60 fps (p95 ≤ 19,4 ms), Mittel in Räumen 60 fps, Halle 30 fps |
| Ressourcen | Dev-Server, vier Runden nach Aufwärmung | Zähler konstant |

### Nicht geprüft oder offen

- Drei Läufe à 60 Sekunden je Konfiguration und zehn Minuten Dauerbetrieb; gemessen wurde je ein Lauf à 30 Sekunden.
- Zehn statt vier Ressourcenrunden; Freigabe gebauter Räume (bewusst nicht umgesetzt, höchstens elf Räume im Speicher).
- Reale Android- und Apple-Geräte, Firefox, Safari, Screenreader-Durchlauf, 200-%-Textvergrösserung.
- Kein Remote-Repository: Der Quellstand liegt nur lokal und im Vercel-Deployment.
- Inhalte, die nur Andrin bestätigen kann: eigener Beitrag, Status, Medien und Belege der Hauptprojekte, Name, Kontakt, GitHub-Profil, Nutzungsrechte der Medien.
