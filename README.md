# Setlist

Persönlicher Gym-Tracker als Web-App (PWA) für das iPhone: schnell Sätze erfassen, Pläne nutzen, Fortschritt sehen.

## Entwicklung

```bash
npm install
npm run dev      # lokaler Dev-Server
npm run build    # Produktions-Build nach dist/
```

## Technik

- React + TypeScript + Vite
- Daten lokal im Browser (IndexedDB via Dexie), offline-fähig über Service Worker
- Deployment: GitHub Pages über `.github/workflows/deploy.yml` bei jedem Push auf `main`

## Fahrplan

1. ✅ Grundgerüst, Datenmodell, Übungsbibliothek, Einstellungen, Backup
2. ✅ Live-Training: Sätze, Pausentimer, Satztypen, Supersätze, Rekorde, Verlauf
3. ✅ Pläne, Einführung mit Planvorschlag, Stoppuhr, Pause pro Satz (Kalender folgt)
3b. ✅ Planbibliothek (5×5, PPL, Oberkörper/Unterkörper …), Übungsvorschläge, Körpergewicht mit Grafik, Wochenziel, Serien, XP und Abzeichen
4. Statistiken, Rekorde, Steigerungsvorschläge
5. Körperdaten, Cardio & Aktivitäten, Teilen als Bild
6. Native App-Store-Version
