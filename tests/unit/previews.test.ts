import { describe, expect, it } from 'vitest';
import { cleanPreview } from '../../src/shell/previews.ts';
import { copy } from '../../src/site/copy.ts';
import type { FileInput } from '../../src/shell/types.ts';

describe('cleanPreview', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer;

  it('keeps a small image of an allowed type and a whole page count', () => {
    expect(cleanPreview({ image: { bytes: png, type: 'image/png' }, pages: 12 })).toEqual({ image: { bytes: png, type: 'image/png' }, pages: 12 });
  });

  it('drops anything ToolShell cannot safely show', () => {
    expect(cleanPreview({ image: { bytes: png, type: 'text/html' } })).toEqual({});
    expect(cleanPreview({ image: { bytes: png, type: 'image/svg+xml' } })).toEqual({});
    expect(cleanPreview({ image: { bytes: new ArrayBuffer(0), type: 'image/png' } })).toEqual({});
    expect(cleanPreview({ image: { bytes: new ArrayBuffer(2_000_001), type: 'image/png' } })).toEqual({});
    expect(cleanPreview({ image: { bytes: 'blob:x', type: 'image/png' } })).toEqual({});
    expect(cleanPreview({ pages: -1 })).toEqual({});
    expect(cleanPreview({ pages: 1.5 })).toEqual({});
    expect(cleanPreview({ pages: Number.NaN })).toEqual({});
    expect(cleanPreview({ pages: '3' })).toEqual({});
    expect(cleanPreview(null)).toEqual({});
    expect(cleanPreview('nope')).toEqual({});
  });
});

describe('wording for reordering and previews', () => {
  const merge: FileInput = { kind: 'files', accepts: ['pdf'], multiple: true, minFiles: 2, maxFiles: 200, maxFileBytes: 100_000_000, maxTotalBytes: 300_000_000, reorder: true };

  it('says how many files are needed, and the range in the limits line', () => {
    expect(copy.error('too-few', { input: merge })).toBe('Choose at least 2 files.');
    expect(copy.fileLimits(merge)).toBe('Limits on this tool: 2 to 200 files, each up to 100 MB and 300 MB together.');
    const { minFiles: _unused, ...oneOrMore } = merge;
    expect(copy.fileLimits(oneOrMore)).toContain('200 files at most');
  });

  it('names the file in move buttons and in the announcement', () => {
    expect(copy.moveUp('a.pdf')).toBe('Move a.pdf up');
    expect(copy.moveDown('a.pdf')).toBe('Move a.pdf down');
    expect(copy.moved('a.pdf', 2, 5)).toBe('a.pdf is now number 2 of 5.');
    expect(copy.pages(1)).toBe('1 page');
    expect(copy.pages(1200)).toBe('1,200 pages');
  });

  it('keeps the visible label inside the accessible name (WCAG 2.5.3)', () => {
    expect(copy.moveUp('a.pdf').toLowerCase()).toContain(copy.moveUpLabel.toLowerCase());
    expect(copy.moveDown('a.pdf').toLowerCase()).toContain(copy.moveDownLabel.toLowerCase());
    expect(copy.remove('a.pdf')).toContain(copy.removeLabel);
  });
});
