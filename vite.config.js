import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }
import deployHeaders from './deploy/headers.json' with { type: 'json' }

// https://vite.dev/config/
function localPreviewHeaders(headers) {
  const { 'Strict-Transport-Security': _hsts, ...rest } = headers
  return {
    ...rest,
    'Content-Security-Policy': rest['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, ''),
  }
}

export default defineConfig({
  // Shown in Settings → App.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // `vite preview` sends the production security headers, so the CSP can be tried locally
  // (minus HSTS and the https upgrade, which don't apply to http://localhost).
  preview: { headers: localPreviewHeaders(deployHeaders.security) },
  plugins: [
    react(),
    tailwindcss(),
    // PWA (spec §16): installable, offline app shell, and an update prompt
    // instead of a silent reload. Only the app's own files are cached: API
    // responses are never stored by the service worker (they're per user and
    // per role); offline data comes from IndexedDB, cleared on sign-out.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: '/',
        name: 'EventSplit',
        short_name: 'EventSplit',
        description: 'Plan together, spend together, split fairly. Shared expenses for trips and events.',
        lang: 'en-IN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#2c3540',
        background_color: '#eef3f7',
        categories: ['finance', 'travel', 'productivity'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'All events', url: '/', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Create event', url: '/events/create', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The report exporters (ExcelJS, jsPDF) are large lazy chunks; cache them too so exports work offline.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    // Long screen tests take about a second alone, but over 5 s on a busy computer.
    testTimeout: 15_000,
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.{js,jsx}'],
    css: false,
    // Supabase credentials are never needed by unit tests: services are mocked.
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
    },
  },
})
