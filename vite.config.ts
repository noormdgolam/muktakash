import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  build: { target: ['chrome90', 'safari15'], sourcemap: false, chunkSizeWarningLimit: 900 },
});
