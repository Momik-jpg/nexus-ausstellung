# Veröffentlichungen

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
