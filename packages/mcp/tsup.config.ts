import { defineConfig } from 'tsup';

/** One self-contained file, so teammates only need Node.js and this file. */
export default defineConfig({
  entry: { 'workbase-mcp': 'src/index.ts' },
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  clean: true,
  noExternal: [/.*/],
  outExtension: () => ({ js: '.mjs' }),
  banner: { js: "#!/usr/bin/env node\nimport { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);" },
});
