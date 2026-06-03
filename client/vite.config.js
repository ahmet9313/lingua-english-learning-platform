import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// host:true → accessible from phone on the same LAN. Proxy /api + /uploads to the backend.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
});
