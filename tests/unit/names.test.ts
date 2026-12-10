import { describe, expect, it } from 'vitest';
import { fileName, plainName, stemOf, suffix } from '../../src/shell/names.ts';

describe('Download names', () => {
  it('keeps the original name and adds the stamp word and "by desk"', () => {
    expect(fileName('report.pdf', 'MERGED', 'pdf')).toBe('report-merged-by-desk.pdf');
    expect(fileName('Holiday.PNG', 'COMPRESSED', 'jpg')).toBe('Holiday-compressed-by-desk.jpg');
    expect(fileName('वेतन ₹ फोटो.jpg', 'COMPRESSED', 'jpg')).toBe('वेतन ₹ फोटो-compressed-by-desk.jpg');
  });

  it('only replaces the last extension', () => {
    expect(fileName('backup.tar.gz', 'COMPRESSED', 'zip')).toBe('backup.tar-compressed-by-desk.zip');
    // Several files made from one: a part label goes before the suffix.
    expect(fileName('report.pdf', 'SPLIT', 'pdf', 'pages 1-3')).toBe('report-pages-1-3-split-by-desk.pdf');
    expect(fileName('report-split-by-desk.pdf', 'SPLIT', 'pdf', 'page-4')).toBe('report-page-4-split-by-desk.pdf');
    expect(fileName('a.pdf', 'SPLIT', 'pdf', '../..')).toBe('a-split-by-desk.pdf');
    expect(fileName('noext', 'COMPRESSED', 'webp')).toBe('noext-compressed-by-desk.webp');
  });

  it('does not add the suffix twice when a file is run through the same tool again', () => {
    expect(fileName('photo-compressed-by-desk.jpg', 'COMPRESSED', 'jpg')).toBe('photo-compressed-by-desk.jpg');
    expect(fileName('photo-Compressed-By-Desk.jpg', 'COMPRESSED', 'jpg')).toBe('photo-Compressed-By-Desk.jpg');
    // A different tool still adds its own word.
    expect(fileName('photo-compressed-by-desk.pdf', 'MERGED', 'pdf')).toBe('photo-compressed-by-desk-merged-by-desk.pdf');
  });

  it('never gives an empty, hidden or folder name', () => {
    expect(stemOf('.png')).toBe('png');
    expect(stemOf('...')).toBe('file');
    expect(stemOf('')).toBe('file');
    expect(stemOf('../../etc/passwd')).toBe('passwd');
    expect(stemOf('a\\b\\c.pdf')).toBe('c');
    expect(stemOf('bad\u0000\u001fname.pdf')).toBe('badname');
    expect(fileName('', 'MERGED', 'pdf')).toBe('file-merged-by-desk.pdf');
  });

  it('cuts very long names by whole characters, never inside a Hindi letter or emoji', () => {
    // "वे" is two code points (व + the vowel sign): the cut keeps them together.
    expect(stemOf(`${'वे'.repeat(200)}.jpg`)).toBe('वे'.repeat(80));
    expect(stemOf(`${'वे'.repeat(80)}व.jpg`)).toBe('वे'.repeat(80));
    expect(stemOf(`${'👍🏽'.repeat(100)}.pdf`)).toBe('👍🏽'.repeat(80));
  });

  it('names typed text and ZIPs by the stamp word alone', () => {
    expect(suffix('SORTED')).toBe('sorted-by-desk');
    expect(plainName('SORTED', 'txt')).toBe('sorted-by-desk.txt');
    expect(plainName('COMPRESSED', 'zip')).toBe('compressed-by-desk.zip');
  });
});
