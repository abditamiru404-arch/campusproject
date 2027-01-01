import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Optional local backend used by the dev-server proxy. The browser talks to
  // Vite on the same origin; Vite forwards /api and /uploads to this target.
  const proxyTarget = env.VITE_DEV_API_PROXY_TARGET || env.VITE_API_PROXY_TARGET
  const devPort = Number(env.VITE_DEV_PORT) || 5173

  // Use the backend's default local allowlist entry, independently of the
  // Vite listener port or hosted preview hostname.
  const browserOrigin = "http://localhost:5173"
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
      port: devPort,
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
