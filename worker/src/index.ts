import { dueBetween, type Due, type Reminders } from './schedule'
import { sendPush, type PushSubscriptionJSON, type Vapid } from './webpush'
import { fetchRecipe } from './recipe'

/**
 * Setlist push server.
 * Stores only: the device's push subscription, its time zone and the reminder times.
 * No training or food data – the phone writes the actual message text itself.
 */

interface Env {
  SUBS: KVNamespace
  VAPID_PUBLIC_KEY: string
  VAPID_PRIVATE_KEY: string
  VAPID_SUBJECT: string
  ALLOWED_ORIGINS: string
}

interface Record_ {
  sub: PushSubscriptionJSON
  tz: string
  reminders: Reminders
  /** one-off pushes, e.g. "eat after training" */
  once: { at: number; kind: 'post' }[]
  updated: number
}

const MAX_BODY = 8 * 1024

function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? ''
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim())
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

const json = (data: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } })

async function keyFor(endpoint: string) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))
  return 'sub:' + [...h.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function validSub(s: unknown): s is PushSubscriptionJSON {
  const x = s as PushSubscriptionJSON
  return !!x && typeof x.endpoint === 'string' && x.endpoint.startsWith('https://') && typeof x.keys?.p256dh === 'string' && typeof x.keys?.auth === 'string'
}

function validTz(tz: unknown): tz is string {
  try {
    return typeof tz === 'string' && !!new Intl.DateTimeFormat('en-US', { timeZone: tz })
  } catch {
    return false
  }
}

function cleanReminders(r: Partial<Reminders> | undefined): Reminders {
  const t = (v: unknown) => (typeof v === 'string' && /^\d\d:\d\d$/.test(v) ? v : undefined)
  return {
    trainingDays: Array.isArray(r?.trainingDays) ? r!.trainingDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [],
    trainingTime: t(r?.trainingTime) ?? '18:00',
    meals: { breakfast: t(r?.meals?.breakfast), lunch: t(r?.meals?.lunch), dinner: t(r?.meals?.dinner) },
    weighIn: t(r?.weighIn),
    proteinCheck: t(r?.proteinCheck),
  }
}

const vapid = (env: Env): Vapid => ({ publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT })

async function deliver(env: Env, key: string, rec: Record_, due: Due): Promise<boolean> {
  const status = await sendPush(rec.sub, { ...due, sentAt: Date.now() }, vapid(env), due.kind === 'post' ? 1800 : 3600)
  if (status === 404 || status === 410) {
    await env.SUBS.delete(key)
    return false
  }
  if (status >= 400) console.log('push failed', status, due.kind)
  return true
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const h = cors(env, req)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
    const url = new URL(req.url)
    if (req.method === 'GET' && url.pathname === '/') return json({ ok: true, service: 'setlist-push', publicKey: env.VAPID_PUBLIC_KEY }, 200, h)
    if (req.method !== 'POST') return json({ error: 'not found' }, 404, h)

    const text = await req.text()
    if (text.length > MAX_BODY) return json({ error: 'too large' }, 413, h)
    let body: { subscription?: unknown; tz?: unknown; reminders?: Partial<Reminders>; inMinutes?: number; endpoint?: string; url?: string }
    try {
      body = JSON.parse(text)
    } catch {
      return json({ error: 'bad json' }, 400, h)
    }

    switch (url.pathname) {
      case '/recipe': {
        // only for the app itself – not an open proxy
        const origin = req.headers.get('Origin') ?? ''
        if (!env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).includes(origin)) return json({ error: 'forbidden' }, 403, h)
        if (typeof body.url !== 'string' || body.url.length > 2000) return json({ error: 'invalid' }, 400, h)
        try {
          return json(await fetchRecipe(body.url), 200, h)
        } catch (e) {
          return json({ error: e instanceof Error ? e.message : 'failed' }, 502, h)
        }
      }
      case '/subscribe': {
        if (!validSub(body.subscription) || !validTz(body.tz)) return json({ error: 'invalid' }, 400, h)
        const key = await keyFor(body.subscription.endpoint)
        const prev = (await env.SUBS.get<Record_>(key, 'json')) ?? undefined
        const rec: Record_ = { sub: body.subscription, tz: body.tz, reminders: cleanReminders(body.reminders), once: prev?.once ?? [], updated: Date.now() }
        await env.SUBS.put(key, JSON.stringify(rec))
        return json({ ok: true }, 200, h)
      }
      case '/unsubscribe': {
        if (typeof body.endpoint !== 'string') return json({ error: 'invalid' }, 400, h)
        await env.SUBS.delete(await keyFor(body.endpoint))
        return json({ ok: true }, 200, h)
      }
      case '/after-workout': {
        // one reminder ~N minutes after a finished workout
        if (typeof body.endpoint !== 'string') return json({ error: 'invalid' }, 400, h)
        const key = await keyFor(body.endpoint)
        const rec = await env.SUBS.get<Record_>(key, 'json')
        if (!rec) return json({ error: 'unknown subscription' }, 404, h)
        const mins = Math.min(180, Math.max(5, Number(body.inMinutes) || 30))
        rec.once = [{ at: Date.now() + mins * 60000, kind: 'post' as const }]
        await env.SUBS.put(key, JSON.stringify(rec))
        return json({ ok: true }, 200, h)
      }
      case '/test': {
        if (typeof body.endpoint !== 'string') return json({ error: 'invalid' }, 400, h)
        const key = await keyFor(body.endpoint)
        const rec = await env.SUBS.get<Record_>(key, 'json')
        if (!rec) return json({ error: 'unknown subscription' }, 404, h)
        const status = await sendPush(rec.sub, { kind: 'test', sentAt: Date.now() }, vapid(env), 300)
        return json({ ok: status < 300, status }, status < 300 ? 200 : 502, h)
      }
    }
    return json({ error: 'not found' }, 404, h)
  },

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    const to = controller.scheduledTime
    const from = to - 5 * 60000 // cron runs every 5 minutes
    let cursor: string | undefined
    do {
      const page = await env.SUBS.list({ prefix: 'sub:', cursor })
      for (const { name } of page.keys) {
        const rec = await env.SUBS.get<Record_>(name, 'json')
        if (!rec) continue
        const due = dueBetween(rec.reminders, rec.tz, from, to)
        const onceDue = rec.once.filter((o) => o.at <= to)
        for (const d of [...due, ...onceDue.map(() => ({ kind: 'post' as const }))]) {
          if (!(await deliver(env, name, rec, d))) break
        }
        if (onceDue.length) {
          rec.once = rec.once.filter((o) => o.at > to)
          await env.SUBS.put(name, JSON.stringify(rec))
        }
      }
      cursor = page.list_complete ? undefined : page.cursor
    } while (cursor)
  },
} satisfies ExportedHandler<Env>
