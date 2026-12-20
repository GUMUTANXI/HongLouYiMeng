import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://127.0.0.1:8848', changeOrigin: true } },
  },
  build: { chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
});
