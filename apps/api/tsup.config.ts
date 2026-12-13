import { defineConfig } from 'tsup';

// Bundle workspace packages (TS source) into the output; keep npm deps external.
export default defineConfig({
  entry: ['src/index.ts', 'src/seed.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  noExternal: [/^@tworoutes\//],
});
