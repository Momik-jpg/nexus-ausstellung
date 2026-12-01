# NEXUS

Eine begehbare 3D-Ausstellung mit elf Softwareprojekten. Gebaut ist sie als Halle aus Sichtbeton, Glas und Metall: Jedes Projekt hat einen eigenen Raum mit einer Demo, die man bedienen kann.

## Starten

```powershell
npm install
npm run dev      # http://localhost:5181
npm run build    # Typprüfung + Produktionsbuild nach dist/
```

## Technik

- **Rendering:** Three.js r180 auf WebGL 2, PBR-Materialien (`MeshStandardMaterial` / `MeshPhysicalMaterial` mit Transmission, Anisotropie und Clearcoat). Die Umgebungsreflexionen kommen aus einem PMREM.
- **Prozedurale Texturen** (`src/world/textures.ts`): Sichtbeton mit Schalungspaneelen und Ankerlöchern, polierter Estrich und gebürstetes Metall. Alles wird zur Laufzeit erzeugt (Farbe, Rauheit, Normalen), es gibt keine Bilddateien.
- **Eigene GLSL-Shader:** Lichtschächte mit 3D-Rauschen, Staubpartikel, ein Abschluss-Pass mit Korn, Vignette und Tonkurve, Leiterbahnen mit Truchet-Muster (Ferrum), Kabelimpulse (AgentDock), Signalfeld (Classroom), Entscheidungsgrenze (ML) und ein Verzauberungsschimmer (Armory).
- **Licht:** Die Sonne fällt durch Deckenschlitze und wirft echte Schatten. Ihre Schattenkamera folgt dem Geschehen. Drei Spots werden als Pool immer den nächsten Räumen zugeteilt, so bleiben die Shaderkosten konstant.
- **Kamera** (`src/core/director.ts`): Intro-Einstellung, Rundgang per Scrollen, Pfeiltasten oder Wischen, Bézier-Flüge zwischen den Räumen und begrenzte Orbit-Kamera im Raum.
- **Adaptive Qualität** (`src/core/quality.ts`): Lite (2D), Niedrig, Mittel, Hoch und Ultra. Die Startstufe ist vorsichtig gewählt (unbekannte GPUs starten auf Mittel, schwache Geräte auf Niedrig). Danach misst die App rohe Frame-Zeiten in Fenstern von einer Sekunde (Bildrate, p95, Ruckler über 50 ms). Bei Überlast sinkt zuerst die interne Renderauflösung bis 60 %, erst dann die Stufe. Nach einem Abstieg wird nicht mehr hochgestuft. Reicht auch Niedrig nicht, schlägt die App die 2D-Ansicht vor. Jede Stufe hat ein Pixelbudget, damit grosse Bildschirme nicht unbemerkt teuer werden. Die manuelle Wahl wird gespeichert. Die Messwerte stehen live unter «Info».
- **Leichte 2D-Ansicht** (`src/lite/markup.ts`): wird beim Build als statisches HTML in `index.html` geschrieben, funktioniert also ohne JavaScript und ohne WebGL. Wer sie wählt, lädt Three.js gar nicht erst. Im Intro und oben rechts jederzeit erreichbar, die Wahl bleibt gespeichert.
- **Laden bei Bedarf:** Der Einstieg ist rund 11 KB gzip gross. Three.js und die Räume liegen in einem eigenen Chunk (rund 175 KB gzip), der nur für die 3D-Ansicht geladen wird. Räume werden erst gebaut, wenn die Kamera auf etwa 42 Einheiten herankommt oder man sie auswählt, höchstens einer pro Bild, mit asynchroner Shader-Kompilierung. Gebaute Räume bleiben im Speicher (höchstens elf) und werden ausserhalb von 52 Einheiten ausgeblendet und nicht animiert.
- **Pausieren:** Im Hintergrund-Tab und in der 2D-Ansicht stoppt die Render-Schleife, und der Ton wird angehalten.
- **Direktlinks:** `…/#umr`, `…/#ferrum` usw. öffnen den Raum oder springen in der 2D-Ansicht zum Projekt. Browser-Zurück führt aus dem Raum in die Halle.
- **GitHub** (`src/services/github.ts`): Repository-Daten und die letzten Commits kommen live aus der öffentlichen API, 10 Minuten zwischengespeichert.
- **Mobil:** Unten erscheint ein Sheet, die Projektleiste lässt sich wischen, und Spiele haben Touch-Steuerung. Ohne WebGL zeigt die Seite eine Textfassung.

## Die Räume

| # | Projekt | Raum | Demo |
|---|---|---|---|
| 01 | Useless Mobs Reworked | Creature Laboratory | Würfel-Kreatur mit Knochenhierarchie: Ruhe, Laufen und Angriff, Drahtgitter- und Knochenansicht, GitHub live |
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
- KTX2 und Meshopt bringen hier nichts: Es gibt keine Bild- oder Modelldateien, alles entsteht zur Laufzeit. Vorberechnete Beleuchtung gibt es nicht; Stufe Niedrig verzichtet stattdessen auf Schatten und nutzt nur Umgebungs- und Pool-Licht.
- Mehr als die Bildwiederholrate des Monitors (meist 60 Hz) ist im Browser nicht möglich, 120 fps also nur auf 120-Hz-Bildschirmen.
- Messwerte: Die alten Zahlen (Iris Xe, Mittel: Halle rund 42 fps, Raum rund 50 fps) stammen von vor diesem Umbau. Die neue Fassung ist noch nicht auf einem sichtbaren Fenster neu gemessen. Safari, Firefox und echte Mobilgeräte sind nicht getestet.
- Der Ferrum-Benchmark kam in Chromium auf 0,60× (die Objekte waren schneller als die Typed Arrays). Die App zeigt das Ergebnis so an, wie es gemessen wurde.
