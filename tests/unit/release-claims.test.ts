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

  // enableScripting only matters to pdf.js's annotation layer (form scripts). Desk draws pages to a canvas and never
  // uses that layer.
  it('no Desk code uses the annotation layer, where PDF scripts could run', () => {
    const files = readdirSync(new URL('../../src', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    for (const f of files) expect(read(`src/${f}`), f).not.toMatch(/AnnotationLayer|enableScripting:\s*true/);
  });
});

describe('page text', () => {
  // Only installed apps work without internet (src/app/sw.ts), and tests/e2e/apps.spec.ts proves it. A tool page
  // seen in a browser tab saves nothing, so no tool's own text may claim it.
  it('no tool claims to work offline', () => {
    const tools = readdirSync(new URL('../../src/tools', import.meta.url));
    for (const t of tools) {
      if (t.startsWith('_')) continue;
      expect(read(`src/tools/${t}/tool.ts`), t).not.toMatch(/offline/i);
    }
  });

  it('only the install offer and the offline page talk about working without internet', () => {
    const lines = read('src/site/copy.ts')
      .split('\n')
      .filter((l) => /offline|without (an )?internet|no internet/i.test(l));
    for (const l of lines) expect(l.trim()).toMatch(/^(\/\/|install\w*:|offline\w*:)/);
    // The e2e test that backs the claim must exist and run real tools with the network off.
    expect(read('tests/e2e/apps.spec.ts')).toMatch(/setOffline\(true\)/);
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
