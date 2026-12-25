import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // relative asset paths so the build also works under a sub-path such as GitHub Pages
  base: './',
  plugins: [react()],
  server: { host: true, port: 5173 },
});
