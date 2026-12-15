import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { prepare, search, WORDS, words, type Searchable } from '../../src/site/home-search.ts';
import { CATEGORIES, POPULAR } from '../../src/site/config.ts';
import type { ToolDefinition } from '../../src/shell/types.ts';

// The real tools, in directory order, as the home page reads them from its cards.
const slugs = readdirSync('src/tools').filter((d) => !d.startsWith('_'));
const defs = await Promise.all(slugs.map(async (s) => ((await import(`../../src/tools/${s}/tool.ts`)) as { default: ToolDefinition }).default));
const tools: Searchable[] = defs.map((t) => ({ slug: t.slug, name: t.name, lead: t.lead, category: CATEGORIES[t.category].name }));
const ready = prepare(tools);
const find = (q: string) => search(ready, q, POPULAR);
const first = (q: string) => find(q).slugs[0];

describe('home page search', () => {
  it('has extra words for every tool, and none for a tool that does not exist', () => {
    expect(Object.keys(WORDS).sort()).toEqual([...slugs].sort());
  });

  it('finds a tool by its name, from the first letters', () => {
    expect(first('merge')).toBe('merge-pdf');
    expect(first('Merge PDF')).toBe('merge-pdf');
    expect(first('compre')).toMatch(/^compress-/);
    expect(first('jpg to pdf')).toBe('jpg-to-pdf');
    expect(first('pdf to jpg')).toBe('pdf-to-jpg');
    expect(first('word')).toBe('word-counter');
    // Among tools that fit equally, the popular ones come first.
    expect(find('pdf').slugs.slice(0, 2).sort()).toEqual(['compress-pdf', 'merge-pdf']);
  });

  it('finds a tool by the words people type for it', () => {
    expect(find('shrink').slugs.slice(0, 2).sort()).toEqual(['compress-image', 'compress-pdf']);
    expect(find('reduce size').slugs).toContain('compress-image');
    expect(first('reduce pdf size')).toBe('compress-pdf');
    expect(first('shrink photo')).toBe('compress-image');
    expect(first('combine pdf')).toBe('merge-pdf');
    expect(first('gps')).toBe('remove-photo-metadata');
    expect(first('location')).toBe('remove-photo-metadata');
    expect(first('unzip')).toBe('extract-zip');
    expect(first('signature')).toBe('sign-pdf');
    expect(first('wifi')).toBe('qr-code-generator');
    expect(first('Wi-Fi QR')).toBe('qr-code-generator');
    expect(first('md5')).toBe('hash-generator');
    expect(first('epoch')).toBe('unix-timestamp');
  });

  it('forgives one wrong letter in a longer word', () => {
    expect(first('comprss image')).toBe('compress-image');
    expect(first('signatrue')).toBe('sign-pdf');
  });

  it('ignores case, accents, punctuation and filler words', () => {
    expect(first('  how to MERGE my pdf files online, free ')).toBe('merge-pdf');
    expect(words('Wi-Fi, café')).toEqual(['wi', 'fi', 'cafe']);
  });

  it('says what Desk cannot do, instead of showing nothing', () => {
    expect(find('heic')).toEqual({ slugs: [], gap: 'heic', partial: false });
    expect(find('HEIC to JPG').gap).toBe('heic');
    expect(find('word to pdf')).toEqual({ slugs: [], gap: 'office', partial: false });
    expect(find('docx').gap).toBe('office');
    expect(find('mp4').gap).toBe('media');
  });

  it('shows tools that match some words when none match all, and nothing for nonsense', () => {
    const r = find('merge zebra');
    expect(r.partial).toBe(true);
    expect(r.slugs[0]).toBe('merge-pdf');
    expect(find('zebra')).toEqual({ slugs: [], gap: null, partial: false });
    expect(find('   ')).toEqual({ slugs: [], gap: null, partial: false });
  });

  it('keeps Hindi and ₹ in a query without breaking', () => {
    expect(() => find('बजट ₹ pdf')).not.toThrow();
    expect(find('बजट pdf').slugs.length).toBeGreaterThan(0);
  });
});
