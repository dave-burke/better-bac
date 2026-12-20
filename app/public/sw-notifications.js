/* global self, clients */

// Notification clicks focus the existing app window and route it to the app
// shell. If no window is open, open one at the app base URL.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const baseUrl = new URL('./', self.registration.scope).href
  const dataUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : null
  let targetUrl = baseUrl
  if (dataUrl) {
    try {
      const parsed = new URL(dataUrl)
      if (parsed.origin === self.location.origin) {
        targetUrl = parsed.href
      }
    } catch {
      // Ignore malformed notification data and use the app base URL.
    }
  }

  event.waitUntil(
    (async () => {
      const basePath = new URL(baseUrl).pathname
      const windowClients = await clients.matchAll({ type: 'window', includeUncontrolled: true })

      for (const client of windowClients) {
        const clientUrl = new URL(client.url)
        if (clientUrl.origin === self.location.origin && clientUrl.pathname.startsWith(basePath)) {
          await client.focus()
          if (typeof client.navigate === 'function') {
            try {
              await client.navigate(targetUrl)
            } catch {
              // Focusing the existing client still satisfies the tap action.
            }
          }
          return
        }
      }

      await clients.openWindow(targetUrl)
    })(),
  )
})