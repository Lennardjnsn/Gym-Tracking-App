/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { composeNotification, type PushData } from './lib/pushMessages'

declare const self: ServiceWorkerGlobalScope

// ── Offline app shell (same behaviour as before) ──
self.skipWaiting()
clientsClaim()
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// ── Push: the server only says *what kind* of reminder is due. ──
// The text is written here, on the phone, from the local data.
self.addEventListener('push', (event) => {
  let data: PushData = { kind: 'test' }
  try {
    data = event.data?.json() ?? data
  } catch {
    /* keep default */
  }
  event.waitUntil(
    (async () => {
      let n
      try {
        n = await composeNotification(data)
      } catch {
        n = { title: 'Setlist', body: 'Bleib dran – öffne die App für deinen Tagesstand.', path: '#/training', tag: data.kind }
      }
      await self.registration.showNotification(n.title, {
        body: n.body,
        tag: n.tag,
        icon: 'icons/icon-192.png',
        badge: 'icons/icon-192.png',
        data: { path: n.path },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.path ?? '#/training', self.registration.scope).href
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const win = wins[0] as WindowClient | undefined
      if (win) {
        await win.focus()
        try {
          await win.navigate(url)
        } catch {
          win.postMessage({ type: 'navigate', url })
        }
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
