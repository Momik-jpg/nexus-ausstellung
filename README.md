# NEXUS

Eine begehbare 3D-Ausstellung mit zwölf Softwareprojekten. Gebaut ist sie als Halle aus hellem Putz, Eiche, Glas und Metall: Jedes Projekt hat einen eigenen Raum mit einer Demo, die man bedienen kann.

## Lokal starten

Installiere Node.js 24 und führe im Repository-Ordner aus:

```powershell
npm ci
npm run dev
```

Die Entwicklungsvorschau läuft unter http://localhost:5181. Mit `npm run build`
prüfst du Typen, Logik und Projektkatalog und erstellst den Produktionsbuild in
`dist/`. `npm run preview` liefert diesen Build unter http://localhost:5182 aus.

### Projektansicht im Browser testen

```powershell
npx playwright install chromium
npm run build
npm run e2e:fast -- tests/e2e/lite.spec.ts
```

Der letzte Befehl startet die Vorschau selbst und prüft unter anderem
Direktlinks, Tastaturbedienung und die Ansicht ohne JavaScript. Unter Linux
kannst du fehlende Chromium-Systempakete mit `npx playwright install --with-deps chromium`
installieren. Den Chromium-Lauf inklusive 3D startest du mit `npm run e2e:fast`. Seine 3D-Tests
brauchen WebGL 2.

Der [Freigabeablauf](RELEASES.md#testinfrastruktur) beschreibt den vollständigen
Browsertest und die Veröffentlichung.

## Technik

- **Rendering:** Three.js r180 auf WebGL 2, PBR-Materialien (`MeshStandardMaterial` / `MeshPhysicalMaterial` mit Transmission, Anisotropie und Clearcoat). Die Umgebungsreflexionen kommen aus einem PMREM.
- **Oberflächen** (`src/world/materials.ts`): Beton und Estrich sind fotogescannte PBR-Texturen von Poly Haven (CC0, siehe `public/textures/CREDITS.txt`), als WebP in zwei Grössen (Stufe Niedrig und Mobilgeräte laden die kleine). Schalungsfugen, Ankerlöcher und Estrichfugen legt der Browser zur Laufzeit darüber; ein Shader-Zusatz variiert die Farbe grossräumig in Weltkoordinaten, damit sich die Kacheln nicht sichtbar wiederholen, und dunkelt Wände zum Boden hin ab. Fällt der Download aus, nutzt die App die prozeduralen Texturen aus `src/world/textures.ts`. Metall bleibt prozedural.
- **Modelle:** Bauteile der Räume haben gefaste Kanten (`RoundedBoxGeometry`), Sockel einen weichen Kontaktschatten. Im UMR-Raum steht der Corrupted Silverfish aus einem UMR-Arbeitsstand; Geometrie, Textur und Animationen liegen unter `public/models/umr/` (frühere Kopie aus dem UMR-Worktree, Animationen gekürzt auf Ruhe, Laufen, Angriff). Stand 2. Dezember 2026: Textur identisch mit dem Worktree, Geometrie und Animationsdatei weichen inhaltlich ab.
- **Umgebungsverdeckung:** Ab Stufe Hoch dunkelt ein GTAO-Pass Ecken, Fugen und Kontaktstellen ab; Glas und Lichtschächte sind davon ausgenommen.
- **Räume:** Im Arcade-Raum stehen zwei Spielautomaten, deren Bildschirme das laufende Minispiel zeigen; der Lichtschein der Bildschirmwand und das Streiflicht an der Archivwand im Version Vault sind leuchtende Flächen mit weichem Rand, keine echten Flächenlichter (seit dem 3. Dezember 2026, damit beim Betreten keine Shader neu übersetzt werden).
- **Vorplatz:** Dämmerungshimmel als eigener Shader, Wasserbecken mit leicht bewegter Oberfläche und beleuchtetem Steg, Wandstrahler auf der Fassade (als additive Lichtverläufe, ohne echte Lichtquellen) und ein Eingangsschild.
- **Halle:** Über jeder Raumöffnung hängt ein Schild mit Nummer und Projektname, am Boden markiert eine Lichtschwelle den Eingang. Der Raum, an dem man gerade vorbeigeht, hebt Schild und Schwelle sanft hervor. Das Portal hat eine Laibung aus schwarzem Metall mit Lichtband, die Fassade eine Metallabdeckung mit Schattenfuge.
- **Oberfläche (UI):** Gestaltung «Technisches Instrument»: IBM Plex Sans und Mono, Haarlinien, eine Signalfarbe. Das Intro zeigt die echten Ladeschritte mit gemessener Dauer, der Index links markiert die Position im Gang.
- **Eigene GLSL-Shader:** Lichtschächte mit 3D-Rauschen, Staubpartikel, ein Abschluss-Pass mit Korn, Vignette und Tonkurve, Leiterbahnen mit Truchet-Muster (Ferrum), Kabelimpulse (AgentDock), Signalfeld (Classroom), Entscheidungsgrenze (ML) und ein Verzauberungsschimmer (Armory).
- **Licht:** Die Sonne fällt durch Deckenschlitze und wirft echte Schatten. Ihre Schattenkamera folgt dem Geschehen. Drei Spots werden als Pool immer den nächsten Räumen zugeteilt, so bleiben die Shaderkosten konstant.
- **Kamera** (`src/core/director.ts`): Intro-Einstellung, Rundgang per Scrollen, Pfeiltasten oder Wischen, Bézier-Flüge zwischen den Räumen und begrenzte Orbit-Kamera im Raum.
- **Adaptive Qualität** (`src/core/quality.ts`): Lite (2D), Niedrig, Mittel, Hoch und Ultra. Die Startstufe ist vorsichtig gewählt (unbekannte GPUs starten auf Mittel, schwache Geräte auf Niedrig). Danach misst die App rohe Frame-Zeiten in Fenstern von einer Sekunde (Bildrate, p95, Ruckler über 50 ms). Bei Überlast sinkt zuerst die interne Renderauflösung bis 60 %, erst dann die Stufe. Nach einem Abstieg wird nicht mehr hochgestuft. Reicht auch Niedrig nicht, schlägt die App die 2D-Ansicht vor. Jede Stufe hat ein Pixelbudget, damit grosse Bildschirme nicht unbemerkt teuer werden. Die manuelle Wahl wird gespeichert. Die Messwerte stehen live unter «Info».
- **Leichte 2D-Ansicht** (`src/lite/markup.ts`): wird beim Build als statisches HTML in `index.html` geschrieben, funktioniert also ohne JavaScript und ohne WebGL. Wer sie wählt, lädt Three.js gar nicht erst. Im Intro und oben rechts jederzeit erreichbar, die Wahl bleibt gespeichert.
- **Erstbesuch ohne 3D-Last:** Beim ersten Besuch zeigt das Intro ein vorgerendertes Bild des Eingangs (WebP, 32 KB). Three.js wird erst nach dem Klick auf «3D-Ausstellung betreten» geladen; wer 3D schon einmal gewählt hat, bekommt die Engine beim nächsten Besuch sofort.
- **Projektbilder:** UMR zeigt in der 2D-Ansicht und im Panel eine Aufnahme des Mod-Modells, gerendert in NEXUS (keine Aufnahme aus Minecraft).
- **Laden bei Bedarf:** Der Einstieg ist rund 19 KB gzip gross (Skript; dazu 7 KB HTML und 7 KB CSS). Three.js und die Räume liegen in einem eigenen Chunk (rund 237 KB gzip, Stand 5. Dezember 2026), der nur für die 3D-Ansicht geladen wird. Seit Release v2026.12.05 werden die Pflanzenmodelle und alle elf Räume schon in der Ladephase vorbereitet (Zeitbudget 12 Sekunden; was dann fehlt, entsteht im Stand). Gebaute Räume bleiben im Speicher und werden ausserhalb des Sichtradius der Stufe ausgeblendet und nicht animiert. Die gemessenen Ladezeiten stehen in `RELEASES.md`.
- **Pausieren:** Im Hintergrund-Tab und in der 2D-Ansicht stoppt die Render-Schleife, und der Ton wird angehalten.
- **Direktlinks:** `…/#umr`, `…/#ferrum` usw. öffnen den Raum oder springen in der 2D-Ansicht zum Projekt. Browser-Zurück führt aus dem Raum in die Halle.
- **GitHub** (`src/services/github.ts`): Repository-Daten und die letzten Commits kommen live aus der öffentlichen API, 10 Minuten zwischengespeichert.
- **Mobil:** Unten erscheint ein Sheet, die Projektleiste lässt sich wischen, und Spiele haben Touch-Steuerung. Ohne WebGL zeigt die Seite eine Textfassung.

## Einstieg, Inhalte und Sicherheit

- **Erstbesuch:** Wer noch nie 3D gewählt hat, landet in der Projektansicht (statisches HTML) mit dem vorgerenderten Ausstellungsbild. Vor der ausdrücklichen 3D-Auswahl werden weder die Engine geladen noch WebGL gestartet. Wer 3D wählt, wird gemerkt und bekommt beim nächsten Besuch direkt die Ausstellung; der Knopf «2D» setzt das zurück. Ein Fehler beim Start der 3D-Ansicht überschreibt die gespeicherte Wahl nicht.
- **Projektkatalog** (`src/data/projects.ts`): einzige Quelle für Projektansicht, 3D-Panels und Adressen. Felder für Aufgabe, eigenen Beitrag, Team, technische Entscheidung, Ergebnis, Grenzen und Belege bleiben `null`, bis Andrin sie bestätigt; unbestätigte Felder erscheinen öffentlich nicht. Medien tragen Art (Aufnahme, Bildschirmfoto, NEXUS-Rendering, Nachbau), Herkunft, Alternativtext und Bildunterschrift. Projekttechnik und Demotechnik sind getrennte Felder.
- **Katalogprüfung** (`src/data/validate.ts`): läuft bei jedem Build und bricht ihn ab bei doppelten Kennungen, fehlenden Alternativtexten oder Herkunftsangaben, fehlenden Mediendateien, unsicheren Pfaden oder Belegen ohne HTTPS.
- **Befund-Import** (`src/exhibits/befund-store.ts`): Datei höchstens 1 MiB (geprüft vor dem Einlesen), höchstens 16 Versionen, höchstens 32 KiB UTF-8 je Version, gültige Zeitpunkte, Formatversion 1; das alte Format (reines Array) wird migriert. Nur bekannte Felder werden übernommen. Der neue Bestand wird vollständig vorbereitet und erst dann übernommen; ein ungültiger Import verändert nichts. Gespeicherte Daten durchlaufen denselben Validator, ungültige werden unter `nexus.befund.versions.rescue` aufbewahrt statt gelöscht. Beim Sichern wird geprüft, dass der Bestand als Export wieder importierbar bleibt. SHA-256 ist eine Prüfsumme, keine Verschlüsselung und kein Herkunftsnachweis. Seit Etappe 1 von «Ascension» (5. Dezember 2026) wird sie auch wirklich geprüft: Beim Laden und beim Import rechnet die App nach und meldet Versionen, deren Inhalt nicht zur gespeicherten Prüfsumme passt. Der Bestand liegt seit Etappe 2 in IndexedDB (`befund-db.ts`): Bestand, Revision und Rückholbestand in einem Datensatz, jede Änderung eine Transaktion mit Revisionsprüfung. Import, «Alle löschen» und das Verdrängen der ältesten Version lassen sich einen Schritt zurückholen. Frühere Daten aus `localStorage` werden einmalig übernommen.
- **Sicherheitsheader** (`vercel.json`): Content-Security-Policy ohne `unsafe-inline` und ohne `unsafe-eval` (das Inline-Startskript ist per SHA-256 erlaubt; der Build prüft, dass der Hash noch stimmt), `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, eine Permissions-Policy ohne Kamera, Mikrofon und Standort. HSTS setzt Vercel. `npm run preview` sendet dieselben Header.
- **Ausgabe:** Alle Texte werden als Text gesetzt (`textContent`) beziehungsweise im statischen HTML maskiert. Links aus der GitHub-API werden nur übernommen, wenn sie per HTTPS auf github.com zeigen; sonst gilt der Link aus dem Katalog.
- **Fehlerfälle:** Fehlt der Engine-Chunk (alter Tab nach einem Deployment, kein Netz), bleibt die Projektansicht nutzbar, ein Hinweis bietet «Seite neu laden» an, und 3D kann erneut versucht werden. Unbekannte Projektadressen (`#…`) zeigen einen Hinweis über der Übersicht.

## Die Räume

| # | Projekt | Raum | Demo |
|---|---|---|---|
| 01 | Useless Mobs Reworked | Creature Laboratory | Echtes Mod-Modell (Corrupted Silverfish, 23 Knochen, 69 Würfel) mit den GeckoLib-Animationen Ruhe, Laufen und Angriff, geladen mit eigenem Bedrock-Loader (`src/exhibits/bedrock.ts`); Drahtgitter- und Knochenansicht, GitHub live |
| 02 | Project Ferrum | Performance Core | Benchmark im Web Worker: Objekte gegen Typed Arrays, gemessen auf dem eigenen Gerät |
| 03 | AgentDock | Intelligence Network | Scheduler mit «geringste Last» oder «reihum», die Agenten sind simuliert |
| 04 | Orbit Defender | Arcade Chamber | Spielbares Minispiel auf der Leinwand, Rekord lokal gespeichert |
| 05 | ASA & AI Home Server | Infrastructure Room | Dienste werden per First-Fit auf Racks verteilt |
| 06 | Prüfungs-Countdown | Time Monolith | Echter Countdown mit Kalenderrelief, gespeichert in localStorage |
| 07 | Classroom Internet | Signal Field | Sender lassen sich verschieben, das Feld wird im Shader berechnet |
| 08 | LB259 Machine Learning | Learning Table | Logistische Regression, trainiert live auf geklickten Punkten |
| 09 | Create Vanilla Plus | Armory | Voxel-Objekte aus Pixelvorlagen mit Schimmer-Shader |
| 10 | Befund | Version Vault | Versionen mit SHA-256-Hash sichern und wiederherstellen (lokal) |
| 11 | Umbra | Shadow Theatre | Die Lampe folgt dem Zeiger, die Schatten werden in Echtzeit berechnet |

## Grenzen (auch in der App unter «Grenzen»)

- WebGL 2 statt WebGPU. Rust und WebAssembly sind noch nicht eingebaut, weil auf dem Entwicklungsrechner keine Rust-Toolchain installiert war.
- Die Lichtschächte sind eine Shader-Näherung, kein Raymarching.
- Ein Repository ist nur für UMR hinterlegt. Bei den anderen Projekten steht deshalb «nicht hinterlegt».
- Simuliert sind die Agenten, die Server-Hardware und die Arbeitsdauern. Alles Gespeicherte bleibt lokal im Browser.
- WebGPU ist nicht eingebaut. Die eigenen Shader sind GLSL-`ShaderMaterial`s und der Postprocessing-Stack ist WebGL-only; für den WebGPU-Renderer von Three.js müssten sie in TSL neu geschrieben werden.
- KTX2 ist nicht eingesetzt; die Texturen sind WebP (kleiner als JPG, aber auf der GPU unkomprimiert). Meshopt bringt nichts, weil es keine Modelldateien gibt. Vorberechnete Beleuchtung gibt es nicht; Stufe Niedrig verzichtet stattdessen auf Schatten und nutzt nur Umgebungs- und Pool-Licht.
- Mehr als die Bildwiederholrate des Monitors (meist 60 Hz) ist im Browser nicht möglich, 120 fps also nur auf 120-Hz-Bildschirmen.
- Messwerte Produktionsbuild (1. Dezember 2026, `vite preview` mit Sicherheitsheadern, Chrome sichtbar, Intel Iris Xe, 60-Hz-Anzeige, 1440 × 900, Pixelfaktor 1, Netzbetrieb nicht dokumentiert; je 30 Sekunden nach einer Aufwärmrunde durch alle Räume, Bildzeiten aus `requestAnimationFrame`):

  | Stufe | Ort | Median | p95 | Bilder > 50 ms |
  |---|---|---|---|---|
  | Niedrig | Orbit-Raum | 60 fps | 16,9 ms | 0 |
  | Niedrig | Halle | 60 fps | 19,4 ms | 0 |
  | Mittel | Orbit-Raum | 60 fps | 17,0 ms | 0 |
  | Mittel | Halle | 30 fps | 33,8 ms | 15 |
  | Niedrig | UMR-Raum (vor der Canvas-Korrektur) | 60 fps | 16,8 ms | 0 |

  Je Konfiguration ein Durchlauf von 30 Sekunden, nicht drei von 60 Sekunden; die Werte sind deshalb Hinweise, keine Abnahme. Mittel ist in der Halle auf der Iris Xe GPU-begrenzt, die Automatik senkt dort Auflösung oder Stufe. Ältere Dev-Server-Werte für Hoch: Halle 14 bis 29 fps, Räume 21 bis 24 fps.
- Ressourcen: Nach einer Aufwärmrunde blieben über vier weitere Runden durch alle Räume Geometrien (499), Texturen (40), Shaderprogramme (178) und DOM-Knoten konstant; der JavaScript-Heap schwankte zwischen 24 und 34 MB ohne Anstieg. Gefordert sind zehn Runden; gebaute Räume werden absichtlich nicht freigegeben (höchstens elf).
- Gemessene Engpässe und was dagegen getan wurde: Das Hochladen von Canvas-Texturen aus einem GPU-Canvas erzeugte regelmässige Ruckler von 50 ms (Orbit, Mittel: p95 50 ms); mit CPU-Canvas (`willReadFrequently`) sank das p95 auf 17 ms. Die Bodenspiegelung halbierte auf Hoch die Bildrate (jetzt nur Ultra), GTAO rechnet in halber Auflösung, das Hochladen der Orbit-Spieltextur kostete rund die Hälfte der Bildrate im Raum (jetzt 75 % Auflösung, kein Mipmapping, seltener neu gezeichnet), die Umbra-Lampe warf ihren Schatten auch ausserhalb des Raums (jetzt nur im Raum), und im Raum werden nur noch der eigene und der gegenüberliegende Raum gezeichnet.
- Der Ferrum-Benchmark kam in Chromium auf 0,60× (die Objekte waren schneller als die Typed Arrays). Die App zeigt das Ergebnis so an, wie es gemessen wurde.

## Kamera, Licht und Raumausstattung

- **Kamera:** `src/core/space.ts` beschreibt den begehbaren Raum (Korridor, Türöffnungen, Räume). Kamerafahrten führen nur über Wegpunkte in und vor den Türöffnungen; die freie Kamera im Raum wird vor Wänden, Decke, Boden und dem Sturz angehalten. `tests/space.test.mts` prüft alle Raumpaare, Fahrten aus gedrehten Positionen und die Begrenzung.
- **Ruhiges Licht:** Die Sonnen-Schattenkarte verschiebt sich nur in ganzen Texeln. Die drei Raumspots behalten ihren Raum und blenden aus, bevor sie wechseln. Die Server-LEDs pulsieren langsam statt zufällig, das Schattentheater startet ohne Kerzenflackern.
- **Raumausstattung** (`src/world/roomkit.ts`): Holz-, Stein- oder Teppichboden, warme Wandfluter, Sitzbank, Infotafel und Lichtschalter. Die Infotafel zeigt nur Katalogtexte (Kurzbeschreibung, Demo-Hinweis, Technik). Beide Details sind auch als Schaltflächen im Panel unter «Im Raum» erreichbar.

- **Raumthemen** (`src/world/themes.ts`): Jeder Raum hat eine Leitfarbe, einen eigenen Bodenbelag (Holz und Schiefer als Scans, Teppiche gezeichnet), farbiges Deckenlicht und getönte Bodenstrahler. Im Gang tragen Lichtschwelle, Lichtfleck, Bodenmarke und Schild dieselbe Farbe. Die Themen sind Gestaltung für NEXUS, keine Aussagen über die Originalprojekte.
- **Leben in Halle und Räumen:** Eichenlamellen an den Wandstücken des Gangs, Pflanzkübel mit gescannten Pflanzenmodellen von Poly Haven (Calathea und Farn, `src/world/greenery.ts`, instanziert je Wuchsform; einfache Ersatzblätter, falls ein Modell nicht lädt), wärmeres Grundlicht. Die Lichtschächte und die Sonne fallen senkrecht. Holzboden, Eiche und Schiefer sind Scans von Poly Haven (`src/world/scans.ts`); die Teppiche bleiben gezeichnet.
- **Schärfe:** Die Stufe Hoch rendert bis 5,2 Mio. Pixel (3440 × 1440 in voller Auflösung), Mittel bis 2,3 Mio. Die dynamische Auflösung sinkt höchstens auf 80 %; darunter senkt die Automatik die Stufe. Das Filmkorn ist reduziert.
- **Putz und Holz statt Beton:** Wände, Decken und Sockel tragen den hellen Putz-Scan (warm getönt), der Hallenboden den Holzboden-Scan mit Dielen längs der Halle. Die Beton- und Estrich-Scans werden nicht mehr geladen; fällt ein Download aus, greifen weiterhin die prozeduralen Betontexturen. Die Absätze oben zu Sichtbeton und Schalungsfugen beschreiben den früheren Stand, ebenso das Eingangsbild der Projektansicht.
- **Qualität:** Putz, Holzboden und Schiefer liegen in 2K vor (Stufen Hoch und Ultra laden immer die grossen Fassungen, auch auf Touch-Geräten), anisotrope Filterung bis 16-fach, Kantenglättung (MSAA 2×) auch auf Stufe Mittel. Jeder Raum hat einen Türrahmen aus Eiche (Futter und Bekleidung) und eine Eichenschwelle; der Raumbelag reicht von Wand zu Wand bis an die Schwelle.
- **Alle Bildschirmgrössen:** Jede Stufe hat ein Pixelbudget und eine garantierte Mindestschärfe (`minRatio`). Mittel rendert 2560 × 1440 voll, Hoch 3840 × 2160, Ultra 5120 × 2880. Darüber sinkt der Pixelfaktor nie unter 70 % (Mittel) bzw. 80 % (Hoch, Ultra): 5000 × 5000 rendert auf Hoch und Ultra mit 4000 × 4000. Ab 10 Mio. Pixeln halbiert sich die Kantenglättung, damit der Grafikspeicher reicht. Auf sehr grossen Bildschirmen ohne Systemskalierung wachsen Oberfläche und Projektansicht per CSS-`zoom` mit (Stufen ab 2300 × 1700 CSS-Pixeln); ein 3440 × 1440 breiter Bildschirm bleibt bei 100 %.
- **Feinschliff:** Der Start zeigt die Halle von innen (Kamera im Eingang); das Eingangsbild der Projektansicht ist eine Aufnahme dieser Ansicht in Stufe Hoch. Bodenmarken sind dunkle Einlagen mit heller Schrift, in Laufrichtung lesbar. Sockel, Schubladen und Regale sind dunkel gebeizte Eiche. Die Decke trägt Eichenbalken und Pendelleuchten, die Stirnwand zwei grosse Pflanzkübel. Der Putz-Scan wird beim Laden beruhigt (weniger Helligkeitswolken). Pflanzen im Gang werden abschnittsweise gezeichnet und werfen keinen Echtzeitschatten.
- **Quellstand:** Repository `Momik-jpg/nexus-ausstellung` auf GitHub. Commit-Kennungen und PR-Nummern in `RELEASES.md` bis zum 22. Dezember 2026 beziehen sich auf das frühere private Repository.
- **Etappe A (Auflösung und Renderziele):** Die adaptive Skalierung verkleinert den Zeichenpuffer jetzt auf jeder Stufe wirklich (früher blieb er auf Niedrig bei grossen Fenstern gleich, obwohl 80 % angezeigt wurden). Die Kantenglättung der Renderziele wird bei jeder Grössen-, Monitor- und Stufenänderung neu bestimmt und nur bei geänderter Abtastzahl neu angelegt. Die Renderziele sind exakt so gross wie der Zeichenpuffer (ganze Pixel). Der Info-Dialog zeigt den echten Zeichenpuffer, den Anteil an der nativen Auflösung je Achse und als Pixelzahl, die wirksame Begrenzung (Stufenobergrenze, Pixelbudget, Mindestschärfe) und die adaptive Skalierung.
- **Etappe B, erster Teil (UMR-Inspektor):** Animation wählen, abspielen und pausieren, Zeitleiste mit Sprung an eine Stelle, Referenzansichten (Vorne, Seite, Hinten), «Ansicht zurücksetzen» (Kamera und Drehteller), Knochenhierarchie mit Auswahl und Hervorhebung (Elternknochen, Würfel, Kindknochen aus der Geometriedatei). Der Loader meldet, was er nicht darstellt (Molang, andere Easing-Kurven, Skalierung), und führt Dateiinhalte nie aus; `tests/bedrock.test.mts` prüft das und die ausgelieferte Animationsdatei. Himmel am späten Nachmittag statt Dämmerung, senkrechter zurückhaltender Lichtschleier in den Räumen. Touch-Zielgrössen gelten über `any-pointer: coarse`, sichere Ränder auch in der breiten Anordnung.
- **Befund als Versionstisch:** Eine Statuszeile sagt, welcher Stand bearbeitet wird (Entwurf, ungesicherte Änderungen, entspricht Version N) und ob dauerhaft oder nur für die Sitzung gesichert wird. Der Vergleich zeigt geänderte Zeilen zwischen gewählter Version und Entwurf (`diffLines` in `befund-store.ts`, getestet). «Wiederherstellen» lädt eine Version in den Entwurf, fragt bei ungesicherter Arbeit nach und lässt die gesicherten Versionen unverändert. «Beispieltext laden» legt einen gekennzeichneten Beispieltext nur in den Entwurf. Import, Export und Datenrettung sind unverändert.
- **Qualitätsvergleich (Info-Dialog):** Misst zwei wählbare Stufen nacheinander bei gleicher Kameraposition mit einem einzigen Renderer (1,8 s Aufwärmen, 3,2 s Messung je Stufe) und stellt danach die vorige Einstellung wieder her. Zeigt Bildabstand (Median, p95), Zeichenpuffer, Kantenglättung, Zeichenaufrufe und Dreiecke je Bild. Die Regelung ist währenddessen eingefroren. Bei zu wenigen Bildern steht «nicht verfügbar» statt einer Zahl. Beispiel vom Entwicklungsgerät (Intel Iris Xe, 1600 × 900, Halle, 2. Dezember 2026): Niedrig 16,7 ms, Hoch 39,8 ms.
- **Ausleger-Schilder:** An jedem hinteren Türpfosten steht ein beidseitig lesbares Schild mit Raumnummer und Projektname quer im Gang.
- **Last in der Halle gesenkt:** Exponat und Ausstattung ferner Räume werden ausgeblendet (Radius je Stufe 20, 23, 26, 32 m statt bis 52 m); Schatten werden im Gang nur neu berechnet, wenn die Schattenkarte wandert, sonst jedes vierte Bild (im Raum weiterhin jedes Bild). Gemessen mit dem Qualitätsvergleich auf dem Entwicklungsgerät (Intel Iris Xe, 1600 × 900, Halle am Eingang, Stufe Hoch): 1628 → 869 Zeichenaufrufe, 1,31 → 0,85 Mio. Dreiecke, Median 39,8 → 32,8 ms, p95 61,0 → 37,9 ms. Die Zähler stammen aus einem einzelnen Bild und schwanken je nachdem, ob es einen Schattendurchgang enthält.
- **Messroute (Info-Dialog):** Baut zuerst alle Räume, geht dann in 60 Sekunden gleichmässig vom Eingang bis ans Ende der Halle und misst die Bildabstände bei fester Stufe und Auflösung. Das Ergebnis ist ein kopierbarer Text mit Stufe, Fenster, Zeichenpuffer, Median, p95, längstem Bild, Bildern über 50 ms, gebauten Räumen, GPU und Browser. Erster Lauf auf dem Entwicklungsgerät (Intel Iris Xe, 1600 × 900, Stufe Mittel, 2. Dezember 2026): Median 16,9 ms, p95 26,5 ms, längstes Bild 55 ms, ein Bild über 50 ms.
- **Ressourcenverlauf:** Zehn Runden durch alle elf Räume (Dev-Server, Stufe Mittel, 2. Dezember 2026) ergaben ein Plateau: 871 Geometrien und 115 Texturen in jeder Runde, 311 Shaderprogramme nach der ersten und 312 nach allen weiteren, JS-Heap zwischen 34 und 46 MB ohne Aufwärtstrend. Gebaute Räume werden nicht freigegeben; bei höchstens elf Räumen ist das der erklärte Endzustand.
- **Mobile Bedienung:** Der Griff des Detailpanels ist beschriftet («Mehr anzeigen» / «Weniger anzeigen»). In der Emulation bei 375 × 812 sind alle Bedienelemente der 3D-Ansicht mindestens 44 px gross und im Bild.
- **Fehlerfälle, im Browser nachgewiesen (2. Dezember 2026, Dev-Server):** Kontextverlust der Grafikkarte zeigt den Hinweis mit «Neu laden» und «Zur 2D-Ansicht». Fällt das UMR-Modell aus, steht der Würfel-Nachbau mit Hinweis im Raum, Zeitleiste und Knochenwahl entfallen, die übrige Ausstellung bleibt bedienbar. Antwortet die GitHub-Schnittstelle nicht, bleibt der Repository-Link und darunter steht der gespeicherte Stand mit «Keine Verbindung zu GitHub». Sechs schnelle Raumwechsel hinterlassen keinen veralteten Zustand. Der Countdown nennt die Zeitzone der Eingabe; der ruhende Benchmark-Worker endet beim Verlassen des Raums.
- **Niedrige Fenster:** In der breiten Anordnung mit wenig Höhe (Handy im Querformat, 200 % Zoom) endet die Index-Leiste über dem unteren Rand und rollt in sich; im Raum weichen Namensplatte und Bedienhinweis, am Start entfällt das Ladeprotokoll. Gemessen in der Emulation bei 812 × 375: Vorher lagen R09 bis R11 ausserhalb des Bildes. Die Projektansicht ist bei 320, 360, 430, 812 × 375 und 640 × 360 ohne seitliches Scrollen.
- **Auslieferung:** Die Beton- und Estrich-Scans (3,6 MB) liegen unter `archiv/texturen/` und werden nicht mehr ausgeliefert.
- **Bilder in der Projektansicht:** Jedes Projekt hat ein Bild. Die zehn Raumbilder (`public/images/room_*.webp`, 1120 × 630, zusammen 275 KB) sind Aufnahmen aus der laufenden 3D-Ausstellung auf Stufe Hoch vom 2. Dezember 2026, beschriftet als «Rendering in NEXUS» mit dem Zusatz, dass sie die NEXUS-Demo zeigen und nicht das Originalprojekt. Sie laden erst beim Scrollen. UMR behält sein eigenes Rendering.
- **Drei Ebenen je Projekt (Projektansicht):** «Ansehen» (Bild, Kurzbeschreibung, Bereich, Projekt-Stack), «Untersuchen» (was sich im 3D-Raum bedienen lässt, Demo-Hinweis, Demotechnik, Sprung in den Raum) und «Belegen» (bestätigte Fallstudienfelder, Belege, Repository; sonst der Hinweis, dass noch nichts hinterlegt ist). Das Feld `explore` beschreibt die Bedienelemente der NEXUS-Demo, wie sie im Code stehen; die Katalogprüfung verlangt es.
- **Zugänglichkeit, geprüft am 2. Dezember 2026 (Dev-Server, per Skript am DOM, kein Screenreader):** Projektansicht mit einer H1, 48 Überschriften ohne Ebenensprung, einem `main`, benannter Navigation, Sprunglink, Alternativtext an allen Bildern und keinem unbenannten Bedienelement; die elf Knöpfe «Im 3D-Raum ansehen» tragen den Projektnamen im zugänglichen Namen. 3D-Oberfläche im Raum: 30 Bedienelemente, keines unbenannt; Fokus beim Start auf «Raum betreten», nach dem Betreten auf dem Projekttitel; der Info-Dialog nimmt den Fokus und gibt ihn an den auslösenden Knopf zurück; Escape verlässt den Raum. Tastenereignisse ohne Element als Ziel lösen keinen Fehler mehr aus.
- **Pflanzen als grösster Geometrieposten:** Eine Aufschlüsselung der Szene ergab 260'700 von rund 305'000 Dreiecken bei den Pflanzenmodellen (85 %). Jetzt stehen weniger, dafür grössere Pflanzen je Kübel, Kübel fehlen im Verdeckungs-Durchgang (GTAO), und Kübelgruppen im Gang weiter als 42 m werden ausgeblendet. Gemessen mit dem Qualitätsvergleich (Intel Iris Xe, 1600 × 900, Halle am Eingang): Hoch 851'000 → 243'000 Dreiecke und 869 → 752 Zeichenaufrufe je Bild, Median 32,8 → 30,6 ms; Niedrig 250'000 → 79'000 Dreiecke. Die Bildzeit auf Hoch ist danach vor allem durch Pixelarbeit begrenzt (MSAA, Verdeckung, Bloom), nicht mehr durch Geometrie.
- **Spiegeltextur und Raumaufbau:** Die Spiegeltextur (Stufe Ultra) folgt jetzt der Fenstergrösse (halbe Auflösung, höchstens 1280 × 720); geprüft: 640 × 360 bei 1280 × 720, 960 × 540 nach dem Vergrössern auf 1920 × 1080. Der Info-Dialog zeigt den längsten synchronen Raumaufbau seit dem Start; auf dem Entwicklungsgerät waren es 21 ms für die ersten fünf Räume. Die Platzprüfung der Raumausstattung liegt in `src/world/placement.ts` und ist getestet (`tests/placement.test.mts`), auch für mehrfach gesetzte Bauteile.
- **Druck und PDF:** Die Projektansicht hat eine Druckfassung (`@media print`): heller Hintergrund, dunkler Text, ohne Navigation, Knöpfe und 3D-Elemente, Verweise ausgeschrieben, Projekte möglichst ohne Seitenumbruch. Sie funktioniert auch aus der 3D-Ansicht heraus. Geprüft am Bildschirm, indem die Druckregeln ohne Medienbedingung eingespielt wurden; ein echter Ausdruck oder PDF-Export ist nicht geprüft.
- **Teilstrecke Eingang und UMR (Branch `operation-nexus`, 5. Dezember 2026, nicht deployt):**
  - **Führung:** Am Eingang startet «Führung, rund 3 Minuten» eine Fahrt durch alle zwölf Räume (seit Raum 12 WILDKAMM; vorher «rund 2½ Minuten» mit elf); in jedem bleibt die Kamera 12 Sekunden und das Projektpanel öffnet sich. Eine Leiste zeigt den Stand und bietet «Weiter» und «Beenden». Jede Eingabe (Zeiger, Mausrad, Taste ausser Tab und Umschalttasten) übergibt die Steuerung dort, wo man gerade ist; die Adresse nennt dann den Raum, der Verlauf bekommt einen Eintrag statt elf. Gemessen im sichtbaren Fenster (Intel Iris Xe, 1440 × 900, Stufe Hoch, Produktionsbuild, ein Lauf, vor der Shader-Korrektur im UMR-Raum): 158,7 Sekunden. Nach der Korrektur ist die ganze Führung nicht neu gemessen.
  - **Transformationskette (UMR-Inspektor):** Für den gewählten Knochen steht der Weg von der Wurzel bis zu ihm, je Knochen der Winkel zwischen Ruhedrehung und Drehung im aktuellen Bild, dazu der Winkel zur Bindepose im Modell und der Anteil, den der Knochen nur erbt (`src/exhibits/chain.ts`, aus den Quaternionen der Kette gerechnet, getestet). In der Knochenansicht ist der Weg von der Wurzel orange hervorgehoben. Die Erklärung hat dafür einen sechsten Schritt «Kette» mit eigenem Direktlink.
  - **Erster Eintritt in den UMR-Raum:** Das Modell lädt nach dem Raum; seine Shader entstanden bisher blockierend im ersten Bild, in dem es erschien. Jetzt werden sie im Hintergrund übersetzt (`env.prepare`), und der Würfel-Nachbau bleibt so lange stehen. Gemessen (gleiche Bedingungen, je ein Lauf): längstes Bild 1829 → 403 ms, blockierende Grafikaufrufe über 30 ms: drei zu je rund 0,8 s → keiner.
  - **Radiogruppen:** Segmentierte Schalter folgen dem ARIA-Muster (eine Tab-Station je Gruppe, Pfeiltasten, Pos1, Ende).

## Lizenz

Alle Rechte vorbehalten. Du darfst den Code ansehen, aber ohne schriftliche Erlaubnis nicht kopieren, verändern oder
verwenden. Es gilt die [Lizenz](LICENSE). Inhalte Dritter mit eigenen Lizenzen stehen in [THIRD_PARTY.md](THIRD_PARTY.md).
