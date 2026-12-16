// Results moved out of the worker's way: a Blob of the exact bytes, and an ArrayBuffer of their own without a
// needless copy. Every byte here is made up (AGENTS.md rule 3).
import { describe, expect, it } from 'vitest';
import { asBlob, outputSize, ownBuffer } from '../../src/shell/output-blob.ts';

describe('ownBuffer', () => {
  it('hands back the buffer itself when the bytes fill it, without copying', () => {
    const bytes = new TextEncoder().encode('%PDF ₹ हिंदी');
    expect(ownBuffer(bytes)).toBe(bytes.buffer);
  });

  it('copies a view into a bigger buffer (such as WASM memory), so nothing outside the view is handed over', () => {
    const memory = new Uint8Array(1000).map((_, i) => i % 251);
    const view = memory.subarray(100, 140);
    const out = ownBuffer(view);
    expect(out).not.toBe(memory.buffer);
    expect(out.byteLength).toBe(40);
    expect(new Uint8Array(out)).toEqual(view);
    // A later change to the memory does not reach the result.
    memory[100] = 255;
    expect(new Uint8Array(out)[0]).toBe(100);
    // A view that starts at 0 but stops short is copied too.
    expect(ownBuffer(memory.subarray(0, 10)).byteLength).toBe(10);
  });
});

describe('asBlob', () => {
  it('moves the bytes into a Blob of the right type and size', async () => {
    const bytes = new TextEncoder().encode('a,b\n1,₹2\n');
    const out = asBlob({ ext: 'csv', type: 'text/csv', bytes: ownBuffer(bytes) });
    expect(out.bytes.byteLength).toBe(0);
    expect(out.blob!.type).toBe('text/csv');
    expect(outputSize(out)).toBe(bytes.length);
    expect(new Uint8Array(await out.blob!.arrayBuffer())).toEqual(bytes);
  });
});
