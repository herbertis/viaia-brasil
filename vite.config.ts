import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viaiaBackendPlugin } from './server/apiPlugin.ts';

export default defineConfig({
  base: '/',
  plugins: [react(), viaiaBackendPlugin()],
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
