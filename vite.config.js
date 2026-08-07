import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // Use relative paths so it can run directly from file://
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    emptyOutDir: true,
  }
});
