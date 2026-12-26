// Checks behind launch audit questions, so they stay true as the code and pdf.js change.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('pdf.js cannot run code from a PDF', () => {
  // pdf.js once compiled PDF functions with new Function (isEvalSupported, CVE-2024-4367). The version we ship has
  // no such path and no such option, so there is nothing to turn off; this fails if a pdf.js update brings it back.
  it('the shipped pdf.js has no eval path and no isEvalSupported option', () => {
    for (const file of ['node_modules/pdfjs-dist/legacy/build/pdf.mjs', 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs']) {
      const code = read(file);
      expect(code, file).not.toMatch(/isEvalSupported|new Function\(|\beval\(/);
    }
  });
});

describe('camera', () => {
  // public/_headers lets only /qr-code-scanner use the camera. A camera button on any other page could never work.
  it('only the QR code scanner asks for the camera, and only its page allows it', () => {
    const tools = readdirSync(new URL('../../src/tools', import.meta.url));
    for (const t of tools) {
      const asks = /camera:\s*true/.test(read(`src/tools/${t}/tool.ts`));
      expect(asks, t).toBe(t === 'qr-code-scanner');
    }
    const headers = read('public/_headers');
    expect(headers.match(/camera=\(self\)/g)).toHaveLength(1);
    expect(headers).toMatch(/\/qr-code-scanner\n {2}! Permissions-Policy\n {2}Permissions-Policy: [^\n]*camera=\(self\)/);
  });
});

describe('PDF tools in older browsers', () => {
  // The normal pdf.js build needs Chrome 145 or Safari 26.2. On an older phone every PDF tool stopped without a word,
  // though the build promises Safari 16.4. The newest browsers, which the browser tests use, cannot show that.
  it('every tool that reads PDFs with pdf.js uses its build for older browsers', () => {
    const files = readdirSync(new URL('../../src', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'));
    for (const f of files) {
      const code = read(`src/${f}`).replace(/^import type .*$/gm, '');
      expect(code, f).not.toMatch(/from 'pdfjs-dist(?:'|\/build)/);
    }
  });

  it('older-browsers.ts gives Promise.withResolvers where the browser has none', async () => {
    const added = Promise as unknown as { withResolvers: () => { promise: Promise<unknown>; resolve: (v: unknown) => void; reject: (e: unknown) => void } };
    const own = added.withResolvers;
    Reflect.deleteProperty(Promise, 'withResolvers');
    try {
      await import('../../src/tools/merge-pdf/older-browsers.ts');
      const a = added.withResolvers();
      a.resolve(7);
      expect(await a.promise).toBe(7);
      const b = added.withResolvers();
      b.reject(new Error('no'));
      await expect(b.promise).rejects.toThrow('no');
    } finally {
      added.withResolvers = own;
    }
  });
});
