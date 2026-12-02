# Veröffentlichungen

## 2. Dezember 2026 · Befund-Datenerhalt, mobile Bedienung, Modelltext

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
