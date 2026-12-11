import { defineConfig, type Plugin } from 'vitest/config';

// In the site build, `import url from 'x.wasm'` (or a font file) gives the shipped file's URL (scripts/build.ts).
// In unit tests it gives the file's path on disk, so a test can read the same bytes with readFile.
const shippedFiles: Plugin = {
  name: 'shipped-files-as-paths',
  enforce: 'pre',
  load(id) {
    const file = id.split('?')[0]!;
    if (/\.(wasm|ttf|otf|woff2?)$/i.test(file)) return `export default ${JSON.stringify(file)};`;
    return null;
  },
};

export default defineConfig({
  plugins: [shippedFiles],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
