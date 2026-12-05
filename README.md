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
3c. ✅ Ernährung: Grundumsatz & Tagesziele (Training wird dazugerechnet), Suche, Barcode (Open Food Facts), Foto/Text-Erkennung mit Claude (eigener Schlüssel), Essens-Tipps vor/nach dem Training, Kalender-Erinnerungen, Vergleich mit dem letzten Training & Ziele fürs nächste Mal
3d. ✅ Echte Push-Mitteilungen über einen eigenen Cloudflare Worker (`worker/`): Training, Mahlzeiten, Wiegen, Eiweiß-Check am Abend, Essen nach dem Training – Text entsteht auf dem Gerät
3e. ✅ Lebensmittel-Datenbank mit ~280 Grundlebensmitteln in 16 Kategorien, Synonym-Suche, „Beschreiben“ rechnet sofort offline (Mengen, Portionen, Mahlzeit, „gestern“)
4. Weitere Statistiken, Teilen als Bild
5. Körperdaten, Cardio & Aktivitäten, Teilen als Bild
6. Native App-Store-Version
