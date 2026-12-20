import { afterEach, describe, expect, test, vi } from 'vitest'

import {
  appBaseUrl,
  getNotificationPermission,
  isNotificationSupported,
  requestNotificationPermission,
  showAlarmNotification,
} from './notifications'

class FakeNotification {
  static permission: NotificationPermission = 'granted'
  static requestPermission = vi.fn<() => Promise<NotificationPermission>>(
    async () => FakeNotification.permission,
  )
  static instances: FakeNotification[] = []

  onclick: (() => void) | null = null
  close = vi.fn<() => void>()

  constructor(
    public title: string,
    public options?: NotificationOptions,
  ) {
    FakeNotification.instances.push(this)
  }
}

const content = {
  title: 'Better BAC',
  body: 'Your estimated BAC has reached 0.08',
  tag: 'better-bac-at-limit',
}

function stubNotification(permission: NotificationPermission) {
  FakeNotification.permission = permission
  FakeNotification.instances = []
  FakeNotification.requestPermission.mockClear()
  vi.stubGlobal('Notification', FakeNotification)
}

function stubServiceWorker(value: unknown) {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value,
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
  vi.restoreAllMocks()
})

describe('notification support and permission', () => {
  test('reports unsupported browsers', async () => {
    // given
    vi.stubGlobal('Notification', undefined)

    // then
    expect(isNotificationSupported()).toBe(false)
    expect(getNotificationPermission()).toBe('unsupported')
    expect(await requestNotificationPermission()).toBe('unsupported')
  })

  test('reads and requests permission when supported', async () => {
    // given
    stubNotification('default')

    // then
    expect(isNotificationSupported()).toBe(true)
    expect(getNotificationPermission()).toBe('default')

    // when
    FakeNotification.requestPermission.mockResolvedValueOnce('granted')
    const result = await requestNotificationPermission()

    // then
    expect(FakeNotification.requestPermission).toHaveBeenCalledTimes(1)
    expect(result).toBe('granted')
  })
})

describe('showAlarmNotification', () => {
  test('prefers the active service worker registration', async () => {
    // given
    stubNotification('granted')
    const showNotification = vi.fn<() => Promise<void>>(async () => {})
    stubServiceWorker({
      getRegistration: async () => ({ active: {}, showNotification }),
      ready: Promise.resolve({ showNotification }),
    })

    // when
    const delivery = await showAlarmNotification(content)

    // then
    expect(delivery).toBe('service-worker')
    expect(showNotification).toHaveBeenCalledWith('Better BAC', {
      body: content.body,
      tag: content.tag,
      data: { url: appBaseUrl() },
    })
    expect(FakeNotification.instances).toHaveLength(0)
  })

  test('uses the service worker ready promise when getRegistration is unavailable', async () => {
    // given
    stubNotification('granted')
    const showNotification = vi.fn<() => Promise<void>>(async () => {})
    stubServiceWorker({ ready: Promise.resolve({ showNotification }) })

    // when
    const delivery = await showAlarmNotification(content)

    // then
    expect(delivery).toBe('service-worker')
    expect(showNotification).toHaveBeenCalledTimes(1)
  })

  test('falls back to the Notification constructor and activates the app on click', async () => {
    // given
    stubNotification('granted')
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    const activate = vi.fn<(url: string) => void>()

    // when
    const delivery = await showAlarmNotification(content, activate)

    // then
    expect(delivery).toBe('constructor')
    const notification = FakeNotification.instances[0]
    expect(notification).toBeDefined()
    expect(notification?.options).toMatchObject({ body: content.body, tag: content.tag })

    // when
    notification?.onclick?.()

    // then
    expect(notification?.close).toHaveBeenCalledTimes(1)
    expect(focus).toHaveBeenCalledTimes(1)
    expect(activate).toHaveBeenCalledWith(appBaseUrl())
  })

  test('does not deliver without granted permission', async () => {
    // given
    stubNotification('denied')

    // when
    const delivery = await showAlarmNotification(content)

    // then
    expect(delivery).toBe('unavailable')
    expect(FakeNotification.instances).toHaveLength(0)
  })
})
