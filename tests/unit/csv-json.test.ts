// CSV to JSON and back: exact results for made-up tables, quoting rules and problem positions.
import { describe, expect, it } from 'vitest';
import { csvToJson, jsonToCsv } from '../../src/tools/csv-json/convert.ts';
import { detectDelimiter, parseCsv, writeCsv } from '../../src/tools/csv-json/csv.ts';
import { hostileFiles, TRICKY_TEXT } from '../fixtures/hostile.ts';

const json = (r: ReturnType<typeof csvToJson>) => (r.ok ? JSON.parse(r.text) : r);

describe('hostile files', () => {
  it('give a table or a position inside the text, never a crash', () => {
    for (const f of hostileFiles()) {
      const text = new TextDecoder().decode(f.bytes);
      const csv = csvToJson(text, ',', true, true);
      if (csv.ok) expect(Array.isArray(JSON.parse(csv.text)), f.name).toBe(true);
      else expect(csv.at >= 0 && csv.at < text.length, f.name).toBe(true);
      // None of them is JSON.
      const back = jsonToCsv(text, ',');
      expect(!back.ok && back.at >= 0 && back.at <= text.length, f.name).toBe(true);
    }
  });
});

describe('CSV', () => {
  it('reads quoted fields with separators, quotes and line breaks', () => {
    const r = parseCsv('name,note\r\n"Rao, A","said ""hi""\nthen left"\n,empty first\n', ',');
    expect(r).toEqual({ ok: true, rows: [['name', 'note'], ['Rao, A', 'said "hi"\nthen left'], ['', 'empty first']] });
  });

  it('points at a quote that is never closed, or text after a closing quote', () => {
    expect(parseCsv('a,"open\nb', ',')).toEqual({ ok: false, at: 2 });
    expect(parseCsv('"a"b,c', ',')).toEqual({ ok: false, at: 3 });
  });

  it('detects the separator', () => {
    expect(detectDelimiter('a;b;c\n1;2,5;3\n')).toBe(';');
    expect(detectDelimiter('a\tb\n1\t2\n')).toBe('\t');
    expect(detectDelimiter('a|b\n"x|y"|2\n')).toBe('|');
    expect(detectDelimiter('a,b\n1,2\n')).toBe(',');
    expect(detectDelimiter('single')).toBe(',');
  });

  it('writes CSV that reads back the same, quoting only when needed', () => {
    const rows = [['a', 'b,c', 'say "x"', 'line\nbreak', ' pad', TRICKY_TEXT]];
    const text = writeCsv(rows, ',');
    expect(text).toBe(`a,"b,c","say ""x""","line\nbreak"," pad","${TRICKY_TEXT}"`);
    expect(parseCsv(text, ',')).toEqual({ ok: true, rows });
  });
});

describe('CSV to JSON', () => {
  it('makes objects from column names, keeping values as text', () => {
    expect(json(csvToJson('name,phone,amount\nकिताब,+919000000000,007\n', ',', true, false))).toEqual([{ name: 'किताब', phone: '+919000000000', amount: '007' }]);
  });

  it('turns exact numbers and booleans into JSON values only when asked', () => {
    expect(json(csvToJson('a,b,c,d,e\n42,1.50,true,,007\n', ',', true, true))).toEqual([{ a: 42, b: '1.50', c: true, d: null, e: '007' }]);
  });

  it('numbers empty and repeated column names, and fills short rows', () => {
    expect(json(csvToJson('id,,id\n1,2,3\n4\n', ',', true, false))).toEqual([
      { id: '1', 'column 2': '2', 'id 2': '3' },
      { id: '4', 'column 2': '', 'id 2': '' },
    ]);
  });

  it('makes lists without column names, and skips blank lines', () => {
    expect(json(csvToJson('1;2\n\n3;4', ';', false, false))).toEqual([['1', '2'], ['3', '4']]);
  });
});

describe('JSON to CSV', () => {
  it('writes every key in order of first appearance, nested values as JSON', () => {
    const r = jsonToCsv(JSON.stringify([{ a: 1, b: 'x,y' }, { c: { d: [1] }, a: null }, 'loose']), ',');
    expect(r).toEqual({ ok: true, text: 'a,b,c,value\r\n1,"x,y",,\r\n,,"{""d"":[1]}",\r\n,,,loose', rows: 3, columns: 4 });
  });

  it('writes a list of lists as rows', () => {
    expect(jsonToCsv('[["a","b"],[1,2]]', '\t')).toMatchObject({ ok: true, text: 'a\tb\r\n1\t2' });
  });

  it('points at broken JSON', () => {
    expect(jsonToCsv('[{"a":1},]', ',')).toEqual({ ok: false, at: 9 });
  });

  it('converts 100,000 rows quickly', () => {
    const csv = ['id,name', ...Array.from({ length: 100_000 }, (_, i) => `${i},"Name, ${i}"`)].join('\n');
    const start = performance.now();
    const r = csvToJson(csv, ',', true, false);
    expect(r.ok && r.rows).toBe(100_000);
    const back = r.ok ? jsonToCsv(r.text, ',') : r;
    expect(back.ok && back.text.split('\r\n')[1]).toBe('0,"Name, 0"');
    expect(performance.now() - start).toBeLessThan(5_000);
  });

  it('turns 300,000 JSON rows of arrays into CSV without running out of stack', () => {
    const json = JSON.stringify(Array.from({ length: 300_000 }, (_, i) => (i === 7 ? [i, 'x', 'y'] : [i, 'x'])));
    const r = jsonToCsv(json, ',');
    expect(r.ok && [r.rows, r.columns]).toEqual([300_000, 3]);
  });
});

describe('large and tricky input', () => {
  it('converts a CSV of 300,000 rows without running out of stack', () => {
    const csv = 'id,name\n' + Array.from({ length: 300_000 }, (_, i) => `${i},Asha ₹${i}`).join('\n');
    const r = csvToJson(csv, ',', true, true);
    expect(r.ok).toBe(true);
    if (r.ok) expect([r.rows, r.columns]).toEqual([300_000, 2]);
  });

  it('a key some objects lack stays empty, even one named like JavaScript\'s own (constructor, toString)', () => {
    const r = jsonToCsv('[{"name":"Asha"},{"constructor":"x","toString":"y","__proto__":"z"}]', ',');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.text).not.toMatch(/function|native code|\[object/);
      expect(r.text.split(/\r?\n/)[1]).toBe('Asha,,,');
    }
  });
});
