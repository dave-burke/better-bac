/**
 * Thin browser adapter for notification support, permission, and delivery.
 * Keeps Web Notification and Service Worker details out of scheduling logic.
 */

import type { AlarmNotificationContent } from '../domain/alarms'

export type NotificationPermissionState = NotificationPermission | 'unsupported'
export type NotificationDelivery = 'service-worker' | 'constructor' | 'unavailable'

export interface AlarmNotifier {
  isSupported(): boolean
  permission(): NotificationPermissionState
  requestPermission(): Promise<NotificationPermissionState>
  show(content: AlarmNotificationContent): Promise<NotificationDelivery>
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.Notification === 'function'
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) {
    return 'unsupported'
  }
  return window.Notification.permission
}

/** Must be called directly from a user gesture so browsers allow the prompt. */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) {
    return 'unsupported'
  }
  return window.Notification.requestPermission()
}

/** Absolute URL of the app shell, respecting the configured base path. */
export function appBaseUrl(): string {
  const base = import.meta.env.BASE_URL || '/'
  if (typeof window === 'undefined') {
    return base
  }
  return new URL(base, window.location.href).href
}

async function activeRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null
  }

  const serviceWorker = navigator.serviceWorker
  try {
    if (typeof serviceWorker.getRegistration === 'function') {
      const registration = await serviceWorker.getRegistration()
      if (!registration) {
        return null
      }
      if (registration.active) {
        return registration
      }
      // A registration that is still installing will become ready shortly.
      return await serviceWorker.ready
    }
    return await serviceWorker.ready
  } catch {
    return null
  }
}

function openApp(url: string) {
  if (typeof window === 'undefined') {
    return
  }
  window.focus()
  window.location.href = url
}

/**
 * Show an alarm notification. Service worker registration is preferred
 * because mobile browsers generally require it; the constructor is a
 * fallback for browsers and development contexts without an active worker.
 */
export async function showAlarmNotification(
  content: AlarmNotificationContent,
  onActivate: (url: string) => void = openApp,
): Promise<NotificationDelivery> {
  if (!isNotificationSupported() || getNotificationPermission() !== 'granted') {
    return 'unavailable'
  }

  const url = appBaseUrl()
  const options: NotificationOptions = {
    body: content.body,
    tag: content.tag,
    data: { url },
  }

  const registration = await activeRegistration()
  if (registration) {
    await registration.showNotification(content.title, options)
    return 'service-worker'
  }

  const notification = new window.Notification(content.title, options)
  notification.onclick = () => {
    notification.close()
    window.focus()
    onActivate(url)
  }
  return 'constructor'
}

export const browserNotifier: AlarmNotifier = {
  isSupported: isNotificationSupported,
  permission: getNotificationPermission,
  requestPermission: requestNotificationPermission,
  show: showAlarmNotification,
}
