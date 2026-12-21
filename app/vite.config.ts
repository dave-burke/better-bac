import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import vuetify from 'vite-plugin-vuetify'
import { VitePWA } from 'vite-plugin-pwa'

import { lightThemeColors } from './src/theme/colors.ts'

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string }

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const base = mode === 'production' ? '/better-bac/' : '/'
  const isTest = mode === 'test'

  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(packageJson.version),
    },
    build: {
      target: 'esnext',
    },
    plugins: [
      vue(),
      vuetify({ autoImport: true }),
      ...(!isTest
        ? [
            vueDevTools(),
            VitePWA({
              registerType: 'prompt',
              injectRegister: false,
              includeAssets: [
                'favicon.ico',
                'icon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              manifest: {
                id: base,
                name: 'Better BAC',
                short_name: 'Better BAC',
                description: 'Blood alcohol concentration (BAC) calculator',
                theme_color: lightThemeColors.primary,
                background_color: lightThemeColors.background,
                display: 'standalone',
                orientation: 'any',
                start_url: base,
                scope: base,
                icons: [
                  {
                    src: 'pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: 'pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: 'pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                cleanupOutdatedCaches: true,
                globPatterns: ['**/*.{js,css,html,woff2}'],
                ignoreURLParametersMatching: [/^v$/],
                importScripts: ['sw-notifications.js'],
              },
            }),
          ]
        : []),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        ...(isTest
          ? {
              'virtual:pwa-register': fileURLToPath(
                new URL('./src/test/pwa-register-stub.ts', import.meta.url),
              ),
            }
          : {}),
      },
    },
  }
})
