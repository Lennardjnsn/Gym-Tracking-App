import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import * as z from 'zod/v4'

/**
 * Meal recognition with Claude (photo or short text description).
 * Runs directly from the phone with the user's own API key – no server involved.
 * This module is loaded lazily, so the SDK only downloads when it is used.
 */

const KEY = 'setlist-ai-key'
export const getApiKey = () => localStorage.getItem(KEY) ?? ''
export const setApiKey = (k: string) => (k ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY))

const MealSchema = z.object({
  items: z.array(
    z.object({
      name: z.string().describe('Kurzer deutscher Name des Lebensmittels, z. B. "Reis (gekocht)"'),
      grams: z.number().describe('Geschätzte Menge in Gramm (bei Getränken ml)'),
      kcal: z.number().describe('Kalorien für diese Menge'),
      protein: z.number().describe('Eiweiß in g für diese Menge'),
      carbs: z.number().describe('Kohlenhydrate in g für diese Menge'),
      fat: z.number().describe('Fett in g für diese Menge'),
      confidence: z.enum(['hoch', 'mittel', 'niedrig']),
    }),
  ),
  note: z.string().describe('Ein kurzer Satz auf Deutsch: was unsicher ist (z. B. versteckte Öle, Soßen) – oder leer'),
})
export type MealAnalysis = z.infer<typeof MealSchema>

const SYSTEM = `Du bist ein präziser Ernährungsassistent in einer Fitness-App.
Zerlege die Mahlzeit in einzelne Lebensmittel bzw. Zutaten und schätze für jede die Menge in Gramm sowie Kalorien und Makronährstoffe für genau diese Menge.
- Schätze Portionsgrößen anhand von Teller, Besteck, Händen und Verpackungen.
- Rechne sichtbares oder typisches Bratfett und Soßen als eigene Zutat mit ein.
- Nutze für Nährwerte übliche Werte aus deutschen Nährwerttabellen.
- Ist ein verpacktes Produkt mit Nährwerttabelle zu sehen, nutze diese Angaben.
- Ist auf dem Foto kein Essen zu erkennen, gib eine leere Liste zurück und erkläre es in "note".`

function client() {
  const apiKey = getApiKey()
  if (!apiKey) throw new Error('Kein KI-Schlüssel hinterlegt. Trage ihn unter Profil → KI-Erkennung ein.')
  // The key is the user's own and stays on this device.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
}

/** Downscale to ≤1280 px JPEG – keeps uploads small and fast. */
export async function imageToBase64(file: Blob, max = 1280): Promise<string> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * s)
  canvas.height = Math.round(bmp.height * s)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  const url = canvas.toDataURL('image/jpeg', 0.85)
  return url.slice(url.indexOf(',') + 1)
}

export async function analyzeMeal(input: { photo?: Blob; text?: string }): Promise<MealAnalysis> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = []
  if (input.photo) {
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await imageToBase64(input.photo) } })
  }
  content.push({
    type: 'text',
    text: input.text?.trim()
      ? `${input.photo ? 'Zusatzinfo zur Mahlzeit' : 'Beschreibung der Mahlzeit'}: ${input.text.trim()}`
      : 'Was ist auf diesem Foto und wie viel davon?',
  })

  try {
    const response = await client().beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: betaZodOutputFormat(MealSchema) },
      system: SYSTEM,
      messages: [{ role: 'user', content }],
    })
    if (response.stop_reason === 'refusal') throw new Error('Die KI konnte dieses Bild nicht auswerten.')
    if (!response.parsed_output) throw new Error('Die Antwort der KI war unvollständig – bitte nochmal versuchen.')
    return response.parsed_output
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Der KI-Schlüssel ist ungültig. Prüfe ihn unter Profil → KI-Erkennung.')
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('Der KI-Schlüssel hat keine Berechtigung (Guthaben aufgeladen?).')
    if (e instanceof Anthropic.RateLimitError) throw new Error('Zu viele Anfragen – bitte kurz warten.')
    if (e instanceof Anthropic.BadRequestError) throw new Error(`Anfrage abgelehnt: ${e.message}`)
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Keine Verbindung zur KI – bist du online?')
    if (e instanceof Anthropic.APIError) throw new Error(`KI-Fehler (${e.status ?? '?'})`)
    throw e
  }
}

/** Cheap check that the key works. */
export async function testApiKey(): Promise<void> {
  try {
    await client().models.retrieve('claude-opus-5-5')
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Schlüssel ungültig')
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Keine Verbindung')
    if (e instanceof Anthropic.APIError) throw new Error(`Fehler ${e.status ?? ''}`.trim())
    throw e
  }
}
