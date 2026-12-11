import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const backend = process.env.VITE_BACKEND || 'http://localhost:4000';

// host:true → reachable from a phone on the same LAN. /api + /uploads are proxied to the backend.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': { target: backend, changeOrigin: true },
      '/uploads': { target: backend, changeOrigin: true },
    },
  },
  build: {
    target: 'es2023',
    rollupOptions: {
      output: {
        // Framework code changes rarely: keep it in its own long-cached chunk.
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler|react-router|@tanstack)\//.test(id)) return 'vendor';
          // One request for all icons instead of one tiny chunk per shared icon.
          if (id.includes('node_modules/lucide-react/')) return 'icons';
        },
      },
    },
  },
});
