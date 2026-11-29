import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/socket.io': { target: 'http://localhost:4000', ws: true }
    }
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    // Signed-in pages are lazy-loaded; the first import of each is slow in jsdom.
    testTimeout: 20_000
  }
});
