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
- **Adaptive Qualität** (`src/core/quality.ts`): Die Startstufe richtet sich nach Gerät und GPU, danach steigt oder fällt die Stufe automatisch mit der gemessenen Frame-Zeit. Niedrig rendert ohne Postprocessing, Hoch nutzt MSAA, Bloom, Bodenspiegel und Transmission.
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
- Getestet wurde nur in Chromium auf einer Intel Iris Xe. Auf Stufe Mittel lief die Halle mit rund 42 fps und ein Raum mit rund 50 fps. Safari, Firefox und echte Mobilgeräte sind nicht getestet.
- Der Ferrum-Benchmark kam in Chromium auf 0,60× (die Objekte waren schneller als die Typed Arrays). Die App zeigt das Ergebnis so an, wie es gemessen wurde.
