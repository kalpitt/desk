// Checks behind launch audit questions, so they stay true as the code and pdf.js change.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('pdf.js cannot run code from a PDF', () => {
  // pdf.js once compiled PDF functions with new Function (isEvalSupported, CVE-2024-4367). The version we ship has
  // no such path and no such option, so there is nothing to turn off; this fails if a pdf.js update brings it back.
  it('the shipped pdf.js has no eval path and no isEvalSupported option', () => {
    for (const file of ['node_modules/pdfjs-dist/build/pdf.mjs', 'node_modules/pdfjs-dist/build/pdf.worker.mjs']) {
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
