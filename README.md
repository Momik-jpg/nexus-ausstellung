# NEXUS

Eine begehbare 3D-Ausstellung mit elf Softwareprojekten und einer leichten Projektübersicht ohne WebGL. Die Halle verbindet hellen Putz, Holzboden, Eichenrahmen und Deckenbalken mit Glas, Metall und Pflanzen. Der Einstieg zeigt den Blick vom Eingang durch die Halle.

Quellcode: [Momik-jpg/nexus](https://github.com/Momik-jpg/nexus) (privat). Veröffentlichte Stände, Prüfbedingungen und Rückwege stehen in [RELEASES.md](RELEASES.md). Ein neuer Repository-Commit ist nicht automatisch auf der Produktionsadresse veröffentlicht.

## Starten und prüfen

Die bisherigen Builds wurden mit Node 24 ausgeführt. Für einen reproduzierbaren Checkout die Versionen aus `package-lock.json` installieren:

```powershell
npm ci
npm run dev      # http://localhost:5181
npm test         # Befund-Datengrenzen, Katalog, Qualitätsregeln und Kameraraum
npm run build    # Typprüfung + Tests + Katalogprüfung + Produktionsbuild nach dist/
npm run preview  # Produktionsbuild mit Sicherheitsheadern auf Port 5182
```

`.gitattributes` legt LF-Zeilenenden für Textdateien fest. Das Inline-Startskript wird über seine exakten Bytes in der Content-Security-Policy erlaubt; der Build prüft den Hash.

## Einstieg und Inhalte

- **2D zuerst:** `src/lite/markup.ts` wird beim Build als statisches HTML in die Seite geschrieben. Der Erstbesuch benötigt weder JavaScript noch WebGL. Die 3D-Engine wird erst nach der Auswahl geladen. Eine gespeicherte 3D-Auswahl startet bei weiteren Besuchen direkt die Ausstellung; «2D» setzt diese Wahl zurück. Ein Startfehler überschreibt sie nicht.
- **Eingangsbild:** Aufnahme der aktuellen Halle in Stufe Hoch. Es gibt eine 1600w-Fassung mit rund 94 KB und eine 800w-Fassung mit rund 25 KB; `srcset` und `sizes` lassen den Browser nach Darstellungsgrösse und Pixeldichte wählen. Schriften und weitere Ressourcen gehören zusätzlich zum gesamten Startbudget.
- **Ein Katalog:** `src/data/projects.ts` liefert Texte, Projektansicht, Raum-Panels und Adressen. Aufgabe, eigener Beitrag, Team, Entscheidungen, Ergebnisse und Belege bleiben unbestätigt verborgen. Projekttechnik und Technik der Browserdemo sind getrennt. Bilder tragen Herkunft, Alternativtext und eine Kennzeichnung als Aufnahme, Rendering oder Nachbau.
- **UMR:** Der Corrupted Silverfish stammt aus einem UMR-Arbeitsstand. Geometrie V07, Textur V06 und Animationen V08 liegen unter `public/models/umr/`; die Animationen umfassen Ruhe, Laufen und Angriff. Laut Abgleich vom 2. Dezember 2026 ist die Textur mit dem damaligen Mod-Worktree identisch, Geometrie und Animationen weichen ab. Das Bild ist ein NEXUS-Rendering, keine Minecraft-Aufnahme.
- **Navigation:** Direktlinks wie `#umr` und `#ferrum`, Browser-Zurück, Rundgang per Scrollen/Pfeiltasten/Wischen, Kamerafahrten und begrenzte Orbit-Kamera. `src/core/space.ts` beschreibt Türen, Korridor und begehbare Raumgrenzen; die Tests prüfen Fahrten und Begrenzungen.
- **Mobil:** Projektübersicht, untere Raumleiste und ausklappbares Detailpanel; Spiele haben Touch-Controls. Ton und Bewegung sind auch im Info-Dialog erreichbar. Reale Geräteprüfungen bleiben separat erforderlich.
- **GitHub:** `src/services/github.ts` lädt öffentliche Repository-Daten und Commits mit zehn Minuten Cache. Im Projektkatalog ist derzeit nur für UMR ein öffentliches Repository hinterlegt; das private NEXUS-Quellrepository ist davon unabhängig.

## Darstellung und Laufzeit

- **Renderer:** Three.js r180 auf WebGL 2, PBR-Materialien und PMREM-Umgebung. Eigene GLSL-Shader erzeugen Lichtschächte, Staub, Korn/Vignette sowie Effekte in den einzelnen Räumen. Die Lichtschächte sind eine Näherung, kein volumetrisches Raymarching.
- **Materialien:** Putz, Holzboden, Eiche und Schiefer sind Poly-Haven-Scans (CC0; siehe `public/textures/CREDITS.txt`) als WebP in zwei Grössen. Der Putz-Farbscan wird beim Laden beruhigt, Sockel und Möbel verwenden dunkel getönte Eiche. Texturgrösse und anisotrope Filterung werden beim 3D-Start gewählt: Niedrig sowie Mittel auf Touch-Geräten verwenden kleine Fassungen; sonst werden grosse Fassungen geladen, mit Filterung bis zum Gerätemaximum beziehungsweise 16-fach. Ein späterer Stufenwechsel lädt die bestehenden Texturen nicht neu.
- **Ersatzpfad:** Scheitert das Laden der Hauptmaterialien, erscheinen weiterhin prozeduraler Beton und Estrich aus `src/world/textures.ts`. Diese Gestaltung ist noch nicht an Putz und Holz angepasst. Die alten Beton-/Estrich-Scans liegen noch unter `public/textures` und werden mit ausgeliefert, aber von den aktuellen Material-Loadern nicht angefordert.
- **Raumausstattung:** Bodenbeläge und Leitfarben je Raum, Eichenrahmen und Schwellen, Sitzbänke, Infotafeln und Lichtschalter. Tafeln zeigen Katalogtexte und sind auch über das Panel bedienbar. Im Gang stehen dunkle Bodenmarken mit heller Schrift; Deckenbalken, Pendelleuchten und Pflanzkübel ergänzen die Halle. Der Vorplatz verwendet weiterhin einen Dämmerungshimmel und ein Wasserbecken.
- **Pflanzen:** Calathea und Farn werden als GLTF-Modelle geladen und je Wuchsform instanziert. Kübel im Gang sind abschnittsweise gruppiert. Geladene Pflanzenblätter und die einfachen Ersatzblätter bei Modellfehlern werfen keine Echtzeitschatten; Kübel werfen weiterhin Schatten.
- **Licht und Zusatzpässe:** Die Sonnen-Schattenkamera folgt dem Geschehen in ganzen Texelschritten; drei Spots beleuchten die nächsten Räume. GTAO rechnet ab Hoch in halber Auflösung. Sein Normalenpass setzt zusätzliche Schatten- und Spiegelungsupdates aus. Die planare Bodenspiegelung ist nur auf Ultra aktiv, wird höchstens einmal je Anwendungsbild aktualisiert und verwendet ein begrenztes Renderziel ohne MSAA.
- **Laden und Pausieren:** Three.js und die Raumdemos liegen in einem separat geladenen Engine-Chunk. Räume werden bei Annäherung oder Auswahl gebaut, höchstens einer pro Bild; Shader werden anschliessend asynchron vorbereitet. Gebaute Räume bleiben im Speicher (höchstens elf), entfernte Raumgruppen werden ausgeblendet und ihre Animationen ausgesetzt. Im Raum werden die sichtbaren Nachbarräume zusätzlich begrenzt. Hintergrund-Tab und 2D-Ansicht halten Render-Schleife und Ton an.

## Qualitätsstufen und Auflösung

`src/core/quality.ts` trennt Effektstufe und dynamische Renderauflösung. Unbekannte GPUs starten auf Mittel, schwache Geräte und Touch-Geräte auf Niedrig. Die Messung verwendet rohe Frame-Zeiten in Fenstern von ungefähr einer Sekunde; Bildrate, p95 und Ruckler stehen unter «Info».

| Stufe | Zielbudget Hauptbild | Mindestfaktor vor dynamischer Skalierung | Maximale Pixeldichte | MSAA | Schattenkarte |
|---|---:|---:|---:|---:|---:|
| Niedrig | 0,92 Mio. Pixel | 0,5 | 1 | 0 | aus |
| Mittel | 3,7 Mio. Pixel | 0,7 | 1,25 | 2× | 1024² |
| Hoch | 8,3 Mio. Pixel | 0,8 | 1,5 | 4× | 2048² |
| Ultra | 14,8 Mio. Pixel | 0,8 | 2 | 4× | 4096² |

**Die Zielbudgets sind keine harten Obergrenzen.** Bei sehr grossen Fenstern hat der Mindestfaktor Vorrang. Bei Gerätefaktor 1 und dynamischem Faktor 1 kann Mittel 2560 × 1440, Hoch 3840 × 2160 und Ultra 5120 × 2880 in voller Auflösung berechnen. Ein Fenster von 5000 × 5000 CSS-Pixeln ergibt auf Hoch und Ultra wegen des Mindestfaktors 0,8 bereits 4000 × 4000 Renderpixel, also 16 Mio. Pixel. Schärfe hat hier bewusst Vorrang vor dem Zielbudget; diese Regel garantiert keine flüssige Bildrate.

- **Dynamische Auflösung:** 80–100 % des zuvor bestimmten Basisfaktors, auch bei manuell gewählter Stufe. Die manuelle Effektstufe bleibt fest. Auf Niedrig wird die dynamische Skalierung ebenfalls nach der Basiswahl angewendet.
- **Automatik:** Bei anhaltender Überlast reduziert sie die Auflösung und danach die Stufe; bei starkem Einbruch kann sie die Stufe direkt senken. Nach einer Herabstufung steigt sie nicht erneut auf. Reicht Niedrig nicht, kann sie die 2D-Ansicht vorschlagen. Zielwerte sind 30 fps auf Niedrig und 50 fps ab Mittel, keine zugesicherten Ergebnisse.
- **Kantenglättung:** Oberhalb von 10 Mio. nominalen Renderpixeln wird MSAA auf höchstens 2× begrenzt. Die Auswahl wird bei Stufen- und Fenstergrössenänderungen aktualisiert. Massgeblich ist die Auflösung vor der dynamischen Reduktion, damit MSAA während einer Lastsenkung nicht wieder hochschaltet.
- **Oberfläche:** Auf sehr grossen Fenstern ohne entsprechende Systemskalierung wächst die UI über CSS-`zoom`. Diese UI-Skalierung ist von der Renderauflösung getrennt.

## Die Räume

| # | Projekt | Raum | Demo |
|---|---|---|---|
| 01 | Useless Mobs Reworked | Creature Laboratory | Corrupted Silverfish aus einem UMR-Arbeitsstand; eigener Bedrock-/GeckoLib-Loader, Animationen, Drahtgitter- und Knochenansicht, GitHub-Daten |
| 02 | Project Ferrum | Performance Core | JavaScript-Benchmark im Web Worker: Objekte gegen Typed Arrays |
| 03 | AgentDock | Intelligence Network | Scheduler mit «geringste Last» oder «reihum»; simulierte Agenten |
| 04 | Orbit Defender | Arcade Chamber | Spielbares Minispiel mit lokalem Rekord |
| 05 | ASA & AI Home Server | Infrastructure Room | Dienste werden per First-Fit auf simulierte Racks verteilt |
| 06 | Prüfungs-Countdown | Time Monolith | Countdown und Kalenderrelief, lokal gespeichert |
| 07 | Classroom Internet | Signal Field | Verschiebbare Sender und Signalfeld im Shader |
| 08 | LB259 Machine Learning | Learning Table | Logistische Regression auf angeklickten Punkten |
| 09 | Create Vanilla Plus | Armory | Voxel-Objekte aus Pixelvorlagen mit Schimmer-Shader |
| 10 | Befund | Version Vault | Lokale Versionen mit SHA-256-Prüfsumme, Export und Import |
| 11 | Umbra | Shadow Theatre | Bewegliche Lampe und Echtzeitschatten |

## Datenerhalt und Sicherheit

- **Buildprüfung:** `src/data/validate.ts` prüft Kennungen, Alternativtexte, Medienherkunft, vorhandene Mediendateien sowie erlaubte Pfade und HTTPS-Belege.
- **Befund:** Höchstens 1 MiB Importdatei, 16 Versionen und 32 KiB UTF-8 je Version; Formatversion und Zeitpunkte werden validiert, das alte Arrayformat wird migriert. Import und Speichern prüfen auch die Grösse des vollständig serialisierten Exports vor der Übernahme. Nur bekannte Felder werden übernommen. SHA-256 ist eine Prüfsumme, keine Verschlüsselung und kein Herkunftsnachweis.
- **Beschädigte lokale Daten:** Bis zu acht Rettungsschlüssel erhalten unterschiedliche Fassungen. Eine Sicherung gilt erst nach erfolgreichem Schreiben und Rücklesen als gelungen. Bei Fehlschlag gibt es einen Download des Originals und eine ausdrückliche Bestätigung vor dessen Überschreiben. Bereits mit einer älteren Version gespeicherte übergrosse Bestände werden durch den neuen Importschutz nicht automatisch repariert.
- **Header:** `vercel.json` enthält CSP ohne `unsafe-inline`/`unsafe-eval`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy und eine eingeschränkte Permissions-Policy. Das Inline-Startskript ist per SHA-256 erlaubt; `vite preview` verwendet dieselben konfigurierten Header. HSTS setzt Vercel.
- **Ausgabe und Fehler:** Projekttexte werden als Text gesetzt beziehungsweise für statisches HTML maskiert. GitHub-API-Links müssen HTTPS auf `github.com` verwenden. Fehlt die Engine-Datei, bleibt die Projektansicht nutzbar und bietet einen erneuten Versuch beziehungsweise Neuladen. Unbekannte Projektadressen zeigen einen Hinweis.

## Bekannte Grenzen und offene Abnahme

- WebGPU, Rust/WASM und vorberechnete Beleuchtung sind nicht eingebaut. Die GLSL-Shader und das Postprocessing verwenden WebGL; Ferrum misst JavaScript. KTX2 und Meshopt sind nicht eingesetzt. UMR- und Pflanzenmodelle sind vorhanden; ihr tatsächlicher Optimierungsbedarf muss gemessen werden.
- Projektstatus, eigener Beitrag, Fallstudien, Kontakt und freigegebene Belege müssen von Andrin bestätigt werden. Simulierte Agenten, Server und Arbeitsdauern sind keine Anbindung an reale Dienste; gespeicherte Demodaten bleiben lokal.
- Gestaltung: Dämmerung draussen und hellere Innenbeleuchtung, harte Lichtschächte, Lesbarkeit von Schildern/Gravuren sowie der Beton-Ersatzpfad benötigen weitere Prüfung beziehungsweise Überarbeitung.
- Für den heutigen Quellstand fehlt eine belastbare FPS-Abnahme, besonders auf Ultra und bei grossen Auflösungen. Weniger Zeichenaufrufe oder Dreiecke pro Bild belegen keine entsprechende FPS-Steigerung. Vergleiche benötigen dieselbe Kamera, Auflösung, Stufe, geladenen Räume und Messbedingungen.
- Offen sind reale Android-/iPhone-Geräte, Firefox/Safari, Screenreader, 200-%-Text, längere Leistungsläufe, zehn Ressourcenrunden und eine Rückweg-Probe. Gedrosselte Hintergrundfenster sind für eine FPS-Abnahme ungeeignet.

## Historische Messungen

Die folgenden Werte gehören zum **früheren Stand vom 1. Dezember 2026**. Sie sind keine Leistungszusage für die aktuelle Putz-/Holzszene, Pflanzen oder die erhöhten Auflösungsziele.

Produktionsbuild mit `vite preview` und Sicherheitsheadern; sichtbares Chrome-Fenster, Intel Iris Xe, 60-Hz-Anzeige, 1440 × 900, Pixelfaktor 1. Je ein Lauf von 30 Sekunden nach einer Aufwärmrunde durch die Räume, Frame-Zeiten aus `requestAnimationFrame`; Netzbetrieb nicht dokumentiert.

| Stufe | Ort | Median | p95 | Bilder > 50 ms |
|---|---|---|---|---|
| Niedrig | Orbit-Raum | 60 fps | 16,9 ms | 0 |
| Niedrig | Halle | 60 fps | 19,4 ms | 0 |
| Mittel | Orbit-Raum | 60 fps | 17,0 ms | 0 |
| Mittel | Halle | 30 fps | 33,8 ms | 15 |
| Niedrig | UMR-Raum vor der Canvas-Korrektur | 60 fps | 16,8 ms | 0 |

Damals blieb die Ressourcenanzahl nach einer Aufwärmrunde über vier weitere Runden konstant: 499 Geometrien, 40 Texturen, 178 Shaderprogramme; der JavaScript-Heap schwankte zwischen 24 und 34 MB. Drei Läufe à 60 Sekunden, zehn Minuten Dauerbetrieb und zehn Ressourcenrunden wurden damit nicht erfüllt.

Weitere frühere Befunde: Im Orbit-Raum sank p95 auf Mittel durch CPU-Canvas statt GPU-Canvas von 50 auf 17 ms. Die Bodenspiegelung war auf Hoch teuer und wurde auf Ultra beschränkt; Spieltexturen wurden verkleinert und seltener aktualisiert, Mipmapping abgeschaltet. Frühere Dev-Server-Messungen für Hoch lagen bei 14–29 fps in der Halle und 21–24 fps in Räumen. Ein früherer Ferrum-Test in Chromium ergab 0,60×, wobei die Objekte schneller als die Typed Arrays waren; das Ergebnis bleibt geräte- und laufabhängig.

[RELEASES.md](RELEASES.md) dokumentiert zusätzlich die späteren Codeänderungen und Messungen der Arbeit pro Bild. Diese Aufzeichnungen bleiben historische Nachweise unter ihren jeweiligen Prüfbedingungen.
