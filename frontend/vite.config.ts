import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// allowedHosts: cho phép mở qua tên miền tunnel (vd *.trycloudflare.com); preview dùng chung proxy /api của server
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, allowedHosts: true, proxy: { '/api': 'http://localhost:3000' } },
  preview: { port: 4173, allowedHosts: true, proxy: { '/api': 'http://localhost:3000' } },
});
