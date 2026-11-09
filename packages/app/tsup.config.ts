import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/main/index.ts', 'src/preload/index.ts'],
  outDir: 'dist',
  format: ['cjs'],
  target: 'node22',
  external: ['electron', 'zod'],
  clean: true,
  shims: true,
});
