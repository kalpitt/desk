import { describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import { hostileFiles, makeLockedPdf, makePdf, makePng, makeZipBomb, TRICKY_TEXT } from '../fixtures/hostile.ts';

const enc = new TextEncoder();

describe('sniff', () => {
  it('recognises real file signatures', () => {
    expect(sniff(makePdf())).toBe('pdf');
    expect(sniff(makeLockedPdf())).toBe('pdf');
    expect(sniff(makePng(2, 2))).toBe('png');
    expect(sniff(makeZipBomb(1000))).toBe('zip');
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]))).toBe('jpeg');
    expect(sniff(enc.encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
    expect(sniff(enc.encode('GIF89a\x01\0\x01\0'))).toBe('gif');
  });

  it('finds a PDF header after junk bytes, as PDF readers do', () => {
    expect(sniff(enc.encode(`${' '.repeat(500)}%PDF-1.4`))).toBe('pdf');
  });

  it('ignores names: a renamed file is what its bytes say', () => {
    const renamedText = hostileFiles().find((f) => f.name === 'notes.pdf')!;
    expect(sniff(renamedText.bytes)).toBe('text');
    const renamedPdf = hostileFiles().find((f) => f.name === 'photo.png')!;
    expect(sniff(renamedPdf.bytes)).toBe('pdf');
  });

  it('treats SVG as SVG, including with an XML prolog and BOM', () => {
    expect(sniff(enc.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('svg');
    expect(sniff(enc.encode('\uFEFF<?xml version="1.0"?>\n<svg></svg>'))).toBe('svg');
    expect(sniff(enc.encode('<!-- Generator: test -->\n<svg></svg>'))).toBe('svg');
    expect(sniff(enc.encode('<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x">\n<svg></svg>'))).toBe('svg');
    expect(sniff(enc.encode('<!-- just a comment -->'))).toBe('text');
  });

  it('accepts UTF-8 text with Hindi and the rupee sign, even cut mid-character', () => {
    const bytes = enc.encode(TRICKY_TEXT.repeat(100));
    expect(sniff(bytes)).toBe('text');
    // 1024-byte sample boundary may split a multi-byte character.
    for (let cut = 1020; cut < 1030; cut++) expect(sniff(bytes.subarray(0, cut))).toBe('text');
  });

  it('rejects binary junk, invalid UTF-8 and empty input', () => {
    expect(sniff(hostileFiles().find((f) => f.name === 'random.bin')!.bytes)).toBe('unknown');
    expect(sniff(new Uint8Array([0xc3, 0x28, 0x41]))).toBe('unknown');
    expect(sniff(new Uint8Array())).toBe('text'); // validateFiles rejects 0-byte files before sniffing
  });
});
