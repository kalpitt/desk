// CSV to JSON and back: exact results for made-up tables, quoting rules and problem positions.
import { describe, expect, it } from 'vitest';
import { csvToJson, jsonToCsv } from '../../src/tools/csv-json/convert.ts';
import { parseCsv, writeCsv } from '../../src/tools/csv-json/csv.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

const json = (r: ReturnType<typeof csvToJson>) => (r.ok ? JSON.parse(r.text) : r);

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

describe('CSV to JSON', () => {
  it('turns exact numbers and booleans into JSON values only when asked', () => {
    expect(json(csvToJson('a,b,c,d,e\n42,1.50,true,,007\n', ',', true, true))).toEqual([{ a: 42, b: '1.50', c: true, d: null, e: '007' }]);
  });

  it('a numbered name never takes the name of a real column', () => {
    expect(json(csvToJson('a,a,a 2,a\n1,2,3,4\n', ',', true, false))).toEqual([{ a: '1', 'a 3': '2', 'a 2': '3', 'a 4': '4' }]);
  });

  it('keeps the order of columns named like years', () => {
    const r = csvToJson('Name,2024,2023\nकिताब,5,6\n', ',', true, true);
    expect(r).toMatchObject({ ok: true, text: '[\n  {\n    "Name": "किताब",\n    "2024": 5,\n    "2023": 6\n  }\n]' });
    expect(r.ok && jsonToCsv(r.text, ',')).toMatchObject({ ok: true, text: 'Name,2024,2023\r\nकिताब,5,6' });
  });
});

describe('JSON to CSV', () => {
  it('writes every number exactly as it was typed, also inside nested values', () => {
    expect(jsonToCsv('[{"id":12345678901234567890,"price":1.10,"big":1e400,"in":{"id":12345678901234567890}}]', ',')).toMatchObject({
      ok: true,
      text: 'id,price,big,in\r\n12345678901234567890,1.10,1e400,"{""id"":12345678901234567890}"',
    });
  });

  it('reads escaped letters, quotes and brackets inside text, and empty lists and objects', () => {
    expect(jsonToCsv('[ {"a" : "\\u0915 \\"x\\" ]}, \\\\", "b": {"c":"\\u0915"}}, {}, {"a": [], "a": "last"} ]', ',')).toMatchObject({
      ok: true,
      text: 'a,b\r\n"क ""x"" ]}, \\","{""c"":""क""}"\r\n,\r\nlast,',
    });
    expect(jsonToCsv('[]', ',')).toMatchObject({ ok: true, rows: 0 });
    expect(jsonToCsv('7', ',')).toMatchObject({ ok: true, text: 'value\r\n7' });
  });
});
