import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { cpSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

// GitHub project page: https://<user>.github.io/papernotes/
// Override with VITE_BASE=/ for a user page or a custom domain.
const base = process.env.VITE_BASE ?? '/papernotes/';

// PDF.js loads its fonts, colour profiles, decoders and icons by URL at run time, so they are
// served as static files (public/pdfjs, git-ignored) copied from the installed package.
const pdfjs = (p: string) => fileURLToPath(new URL(`./node_modules/pdfjs-dist/${p}`, import.meta.url));
for (const [from, to] of [['standard_fonts', 'standard_fonts'], ['wasm', 'wasm'], ['iccs', 'iccs'], ['cmaps', 'cmaps'], ['web/images', 'images']]) {
  cpSync(pdfjs(from!), fileURLToPath(new URL(`./public/pdfjs/${to}`, import.meta.url)), { recursive: true });
}

export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
