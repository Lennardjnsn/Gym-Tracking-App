# Setlist Push-Server (Cloudflare Worker)

Schickt Erinnerungen als echte Push-Mitteilungen an die Setlist-App.

**Was der Server speichert:** nur die Push-Adresse des Geräts, die Zeitzone und die Erinnerungszeiten
(Trainingstage/-uhrzeit, Mahlzeiten, Wiegen, Eiweiß-Check, einmalig „nach dem Training“).
Kein Essen, kein Training, keine Körperdaten – den Text der Mitteilung schreibt die App selbst
im Service Worker (`src/lib/pushMessages.ts`) aus den lokalen Daten.

- Läuft alle 5 Minuten (Cron) und verschickt fällige Erinnerungen.
- Web Push mit VAPID + aes128gcm-Verschlüsselung, nur WebCrypto (`src/webpush.ts`).
- Kostenlos im Cloudflare Free-Plan (Workers + KV).

## Endpunkte
| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/` | Status + öffentlicher VAPID-Schlüssel |
| POST | `/subscribe` | `{ subscription, tz, reminders }` anlegen/aktualisieren |
| POST | `/unsubscribe` | `{ endpoint }` |
| POST | `/after-workout` | `{ endpoint, inMinutes }` einmalige Erinnerung |
| POST | `/test` | `{ endpoint }` Test-Mitteilung |

## Entwickeln & veröffentlichen
```bash
npm install
npm test            # Verschlüsselung, Signatur, Zeitplan
npx wrangler deploy # braucht CLOUDFLARE_API_TOKEN
```
Der private VAPID-Schlüssel liegt nur als Secret bei Cloudflare (`wrangler secret put VAPID_PRIVATE_KEY`).
Wird er neu erzeugt, muss in `wrangler.toml` auch `VAPID_PUBLIC_KEY` ersetzt werden; die App meldet sich dann beim
nächsten Einschalten automatisch neu an.
