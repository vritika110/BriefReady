import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use relative base so builds work cleanly on GitHub Pages subpaths, Vercel, Netlify, or static preview.
export default defineConfig({
  base: './',
  plugins: [react()],
});
