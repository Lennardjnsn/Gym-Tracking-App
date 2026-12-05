import type { ReminderSettings } from '../db/types'

/**
 * Web Push via the own Cloudflare Worker (see /worker).
 * The worker stores only the push address, time zone and reminder times.
 */
export const PUSH_SERVER = (import.meta.env.VITE_PUSH_SERVER as string | undefined) ?? 'https://setlist-push.len-janssen.workers.dev'

export type PushSupport = 'ok' | 'install' | 'unsupported' | 'denied'

export function pushSupport(): PushSupport {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    // iOS only offers push to apps added to the home screen
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
    return ios ? 'install' : 'unsupported'
  }
  if (Notification.permission === 'denied') return 'denied'
  return 'ok'
}

const b64ToBytes = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

async function post(path: string, body: unknown) {
  const res = await fetch(PUSH_SERVER + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error(`Push-Server: ${res.status}`)
  return res.json()
}

async function registration() {
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Service Worker nicht bereit – App einmal neu öffnen.')), 8000)),
  ])
  return reg
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Must be called from a tap (iOS requirement). */
export async function enablePush(reminders: ReminderSettings): Promise<void> {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Mitteilungen wurden nicht erlaubt. Du kannst sie in den iPhone-Einstellungen → Setlist aktivieren.')
  const reg = await registration()
  const { publicKey } = (await (await fetch(PUSH_SERVER + '/')).json()) as { publicKey: string }
  let sub = await reg.pushManager.getSubscription()
  if (sub) {
    const current = sub.options.applicationServerKey
    const same = current && btoa(String.fromCharCode(...new Uint8Array(current))) === btoa(String.fromCharCode(...b64ToBytes(publicKey)))
    if (!same) {
      await sub.unsubscribe()
      sub = null
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) })
  await post('/subscribe', { subscription: sub.toJSON(), tz: tz(), reminders })
}

/** Send changed reminder times to the server (no-op if push is off). */
export async function syncPush(reminders: ReminderSettings): Promise<void> {
  const sub = await currentSubscription()
  if (sub) await post('/subscribe', { subscription: sub.toJSON(), tz: tz(), reminders })
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) return
  await post('/unsubscribe', { endpoint: sub.endpoint }).catch(() => {})
  await sub.unsubscribe()
}

export async function testPush(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) throw new Error('Push ist nicht aktiv')
  await post('/test', { endpoint: sub.endpoint })
}

/** Reminder to eat ~N minutes after a finished workout. Silent no-op without push. */
export async function scheduleAfterWorkout(minutes = 30): Promise<void> {
  try {
    const sub = await currentSubscription()
    if (sub) await post('/after-workout', { endpoint: sub.endpoint, inMinutes: minutes })
  } catch {
    /* offline – not important */
  }
}
