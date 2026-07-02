import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  optimizeDeps: {
    // @multi-car/shared is a linked npm workspace package built to CommonJS
    // (server-side consumers need plain Node require()). Force it through
    // esbuild's dependency pre-bundling so its named exports are correctly
    // interop'd to ESM for the browser.
    include: ['@multi-car/shared'],
  },
});
