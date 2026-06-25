import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O backend (DevPlataforma API) roda em http://localhost:5180.
// O Vite faz proxy de /api para ele, evitando CORS no dev.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.API_URL ?? 'http://localhost:5180',
        changeOrigin: true,
      },
    },
  },
});
