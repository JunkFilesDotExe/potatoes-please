import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build runs from a domain root or from a project subfolder alike.
  base: './',
  plugins: [preact()],
});
