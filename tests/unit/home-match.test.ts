import { describe, expect, it } from 'vitest';
import { kindCounts, offer, pdfVersion, type Kind, type ToolCard } from '../../src/site/home-match.ts';

const tools: ToolCard[] = [
  { slug: 'add-page-numbers', accepts: ['pdf'], multiple: true },
  { slug: 'compress-pdf', accepts: ['pdf'], multiple: true },
  { slug: 'merge-pdf', accepts: ['pdf'], multiple: true },
  { slug: 'split-pdf', accepts: ['pdf'], multiple: false },
  { slug: 'jpg-to-pdf', accepts: ['jpeg', 'png', 'webp'], multiple: true },
  { slug: 'compress-image', accepts: ['jpeg', 'png', 'webp'], multiple: true },
  { slug: 'png-to-jpg', accepts: ['png'], multiple: true },
  { slug: 'word-counter', accepts: ['text'], multiple: false },
  { slug: 'hash-generator', accepts: ['text', 'any'], multiple: false },
  { slug: 'csv-json', accepts: ['text', 'any'], multiple: false },
  { slug: 'uuid-generator', accepts: ['none'], multiple: false },
  { slug: 'create-zip', accepts: ['any'], multiple: true },
];
const k = (...kinds: Kind[]) => new Set(kinds);

describe('home page tool offer', () => {
  it('puts the likeliest tool first, then the rest in directory order', () => {
    expect(offer(tools, k('pdf'), 1).match).toEqual(['compress-pdf', 'merge-pdf', 'split-pdf', 'add-page-numbers']);
  });
  it('puts combining tools first for several files, and leaves out one-file tools', () => {
    expect(offer(tools, k('pdf'), 3).match).toEqual(['merge-pdf', 'compress-pdf', 'add-page-numbers']);
    expect(offer(tools, k('png', 'jpeg'), 2).match).toEqual(['jpg-to-pdf', 'compress-image']);
  });
  it('offers a text file to text tools, and never to generators', () => {
    expect(offer(tools, k('text'), 1).match).toEqual(['word-counter', 'hash-generator', 'csv-json']);
    expect(offer(tools, k('text'), 2).match).toEqual([]);
  });
  it('offers only the any-file tools, in a set order, when nothing opens the files', () => {
    expect(offer(tools, k('unknown'), 1)).toEqual({ match: [], any: ['create-zip', 'hash-generator'] });
    expect(offer(tools, k('pdf', 'png'), 2)).toEqual({ match: [], any: ['create-zip'] });
  });
  it('reads the PDF version from the header, junk before it allowed', () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(pdfVersion(enc('%PDF-1.7\n%âãÏÓ'))).toBe('1.7');
    expect(pdfVersion(enc('junk junk %PDF-2.0\n'))).toBe('2.0');
    expect(pdfVersion(enc('%PDF-'))).toBeNull();
  });
  it('counts kinds, most first', () => {
    expect(kindCounts(['png', 'pdf', 'pdf'])).toEqual([['pdf', 2], ['png', 1]]);
  });
});
