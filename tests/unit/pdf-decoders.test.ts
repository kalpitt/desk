// PDF tools: a scanned page whose decoder does not load must stop with a plain error, never come out blank.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('decoders for scanned pages', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('self', { location: { href: 'https://desk.example/assets/worker.js' } });
  });
  afterEach(() => vi.unstubAllGlobals());

  const setUp = async (answer: () => Promise<Response>) => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (url: URL) => {
      asked.push(url.href);
      return answer();
    });
    const { checkDecoders, decoderMissing, decodersFrom } = await import('../../src/tools/merge-pdf/decoders.ts');
    const decoders = new (decodersFrom({ 'jbig2.wasm': '/assets/jbig2-1.wasm' }))();
    return { asked, checkDecoders, decoderMissing, decoders };
  };

  it('load from this site, and nothing else pdf.js asks for is looked up or counts as missing', async () => {
    const t = await setUp(async () => new Response(Uint8Array.from([1, 2, 3])));
    expect(await t.decoders.fetch({ kind: 'wasmUrl', filename: 'jbig2.wasm' })).toEqual(Uint8Array.from([1, 2, 3]));
    await expect(t.decoders.fetch({ kind: 'cMapUrl', filename: 'UniJIS.bcmap' })).rejects.toThrow('Not shipped');
    expect(t.asked).toEqual(['https://desk.example/assets/jbig2-1.wasm']);
    expect(t.decoderMissing()).toBe(false);
    expect(() => t.checkDecoders()).not.toThrow();
  });

  it.each([
    ['offline', async () => Promise.reject(new TypeError('Failed to fetch'))],
    ['not found', async () => new Response('', { status: 404 })],
  ])('stop the job when one does not load: %s', async (_why, answer) => {
    const t = await setUp(answer);
    await expect(t.decoders.fetch({ kind: 'wasmUrl', filename: 'jbig2.wasm' })).rejects.toThrow();
    expect(t.decoderMissing()).toBe(true);
    expect(() => t.checkDecoders()).toThrow(expect.objectContaining({ code: 'failed' }));
  });
});
