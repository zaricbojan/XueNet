import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    allowedHosts: ['snugly-undiluted-overdrawn.ngrok-free.dev'], 
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        secure: false, // Wichtig für Ngrok-Tunnel
        ws: true       // Erlaubt WebSockets über Tunnel
      },
    },
  },
});