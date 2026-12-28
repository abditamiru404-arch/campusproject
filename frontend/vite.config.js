import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Optional local backend used by the dev-server proxy. When it is set the
  // browser talks to Vite on the same origin, so no CORS allowlist entry and no
  // absolute URL is needed during development.
  const proxyTarget = env.VITE_DEV_API_PROXY_TARGET || env.VITE_API_PROXY_TARGET

  /**
   * The backend only accepts an allowlisted set of `Origin` values
   * (defaults: http://localhost:5173 and http://127.0.0.1:5173, plus
   * `CLIENT_ORIGINS` in backend/app.js). A browser talking to Vite sends its own
   * origin on POST/PATCH and the proxy forwards it verbatim, so the API rejected
   * proxied logins with "CORS policy blocked origin" — in preview environments
   * and on any non-localhost hostname.
   *
   * Rewriting the header to the dev-server origin keeps the backend allowlist
   * untouched and makes the same-origin setup work everywhere. Not needed in
   * production: there the SPA is served from the same origin as the API.
   */
  const browserOrigin = `http://localhost:${env.VITE_DEV_PORT || 5173}`
  const proxyEntry = (target) => ({
    target,
    changeOrigin: true,
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.setHeader('origin', browserOrigin)
      })
    },
  })

  return {
    plugins: [react()],
    server: {
      host: true, // allow LAN access
      port: 5173,
      // Hosted preview environments serve the dev server from a generated
      // hostname; without this Vite answers those requests with 403.
      allowedHosts: ['.e2b.app', '.arena.ai'],
      proxy: proxyTarget
        ? {
            '/api': proxyEntry(proxyTarget),
            '/uploads': proxyEntry(proxyTarget),
          }
        : undefined,
    },
    preview: {
      host: true,
      port: 4173,
      allowedHosts: ['.e2b.app', '.arena.ai'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'ui-vendor': ['framer-motion', 'lucide-react'],
            'pdf-vendor': ['jspdf', 'html2canvas'],
          },
        },
      },
    },
  }
})
