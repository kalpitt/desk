// CSV to JSON and back: exact results for made-up tables, quoting rules and problem positions.
import { describe, expect, it } from 'vitest';
import { parseCsv, writeCsv } from '../../src/tools/csv-json/csv.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

describe('CSV', () => {
  it('reads quoted fields with separators, quotes and line breaks', () => {
    const r = parseCsv('name,note\r\n"Rao, A","said ""hi""\nthen left"\n,empty first\n', ',');
    expect(r).toEqual({ ok: true, rows: [['name', 'note'], ['Rao, A', 'said "hi"\nthen left'], ['', 'empty first']] });
  });

  it('writes CSV that reads back the same, quoting only when needed', () => {
    const rows = [['a', 'b,c', 'say "x"', 'line\nbreak', ' pad', TRICKY_TEXT]];
    const text = writeCsv(rows, ',');
    expect(text).toBe(`a,"b,c","say ""x""","line\nbreak"," pad","${TRICKY_TEXT}"`);
    expect(parseCsv(text, ',')).toEqual({ ok: true, rows });
  });
});
