import type { RegisterSWOptions } from 'virtual:pwa-register'

/** Test-environment stand-in for the Vite PWA registration module. */
export function registerSW(_options?: RegisterSWOptions): (reloadPage?: boolean) => Promise<void> {
  return async () => {}
}
