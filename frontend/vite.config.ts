import { execFileSync } from 'node:child_process';

import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

import manifest from './package.json' with { type: 'json' };

// Not the time of the build: the same code must always give the same files.
const released = execFileSync('git', ['log', '-1', '--format=%cI', '--', '.'], {
  cwd: import.meta.dirname,
  encoding: 'utf8',
}).trim();

export default defineConfig({
  define: { __VERSION__: JSON.stringify(manifest.version), __RELEASED__: JSON.stringify(released) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Done by src/update, which also reloads the page.
      injectRegister: false,
      manifest: {
        name: 'Arcana Musica',
        short_name: 'Arcana',
        description: 'Suivi musical personnel',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#14101f',
        theme_color: '#14101f',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // A new version waits for the signal of the page: see update.ts.
        skipWaiting: false,
        // Interface only: user data is never kept offline.
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname === '/config.json',
            handler: 'NetworkFirst',
            options: { cacheName: 'config', networkTimeoutSeconds: 3 },
          },
          {
            // Covers rarely change, and their server is slow.
            urlPattern: ({ url }) => url.origin === 'https://coverartarchive.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'covers',
              expiration: { maxEntries: 500, maxAgeSeconds: 90 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
  },
});
