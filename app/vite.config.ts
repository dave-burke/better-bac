import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import vuetify from 'vite-plugin-vuetify'
import { VitePWA } from 'vite-plugin-pwa'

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
              registerType: 'autoUpdate',
              includeAssets: ['favicon.ico', 'pwa-192x192.png', 'pwa-512x512.png'],
              manifest: {
                name: 'Better BAC',
                short_name: 'Better BAC',
                description: 'Blood alcohol concentration (BAC) calculator',
                theme_color: '#6750a4',
                background_color: '#fffbfe',
                display: 'standalone',
                start_url: base,
                scope: base,
                icons: [
                  {
                    src: 'pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                  },
                  {
                    src: 'pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                  },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,woff2}'],
                importScripts: ['sw-notifications.js'],
              },
            }),
          ]
        : []),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
