import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const previewMode = process.env.BASE44_PREVIEW_MODE === '1';
const sandboxDomain = process.env.BASE44_SANDBOX_HOST_DOMAIN;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    // The API runs as its own service; same-origin /api keeps cookies simple.
    proxy: {
      '/api': {
        target: process.env.API_URL || 'http://api:4000',
        changeOrigin: false,
      },
    },
    // Bind mounts in containers do not emit native file events reliably.
    watch: { usePolling: true, interval: 400 },
    // Only in the Base44 preview: accept the proxied sandbox hostname.
    ...(previewMode && sandboxDomain
      ? { allowedHosts: [`.${sandboxDomain}`, 'localhost', '127.0.0.1'] }
      : {}),
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
