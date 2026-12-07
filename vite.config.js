import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' → the built site works in any folder on Hostinger (e.g. /school/results/)
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { target: 'es2019', cssCodeSplit: true, chunkSizeWarningLimit: 900 },
});
