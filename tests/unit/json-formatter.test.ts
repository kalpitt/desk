// JSON formatter: exact output, error positions, and agreement with JSON.parse on made-up documents.
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { processJson, type JsonResult } from '../../src/tools/json-formatter/json.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

const fmt = (s: string, mode: 'format' | 'minify' | 'tree' = 'format', indent = '  ') => processJson(s, mode, indent);
const ok = (r: JsonResult) => {
  if (!r.ok) throw new Error(`expected valid JSON, got line ${r.line} column ${r.column}`);
  return r;
};

describe('JSON formatter', () => {
  it('formats like JSON.stringify for ordinary documents, with any indent', () => {
    const doc = { name: TRICKY_TEXT, n: [1, 2.5, -3e5, true, false, null], nested: { a: { b: [] }, c: {} }, s: 'quote " back \\ tab \t' };
    const src = JSON.stringify(doc);
    expect(ok(fmt(src)).text).toBe(JSON.stringify(doc, null, 2));
    expect(ok(fmt(src, 'format', '\t')).text).toBe(JSON.stringify(doc, null, '\t'));
    expect(ok(fmt(JSON.stringify(doc, null, 4), 'minify')).text).toBe(src);
  });

  it('keeps big numbers, escapes, duplicate keys and key order exactly', () => {
    const src = '{"id":12345678901234567890,"price":1.10,"e":"\\u00e9\\n","id":2}';
    expect(ok(fmt(src, 'minify')).text).toBe(src);
    expect(ok(fmt(src)).text).toBe('{\n  "id": 12345678901234567890,\n  "price": 1.10,\n  "e": "\\u00e9\\n",\n  "id": 2\n}');
  });

  it('shows a tree outline with counts', () => {
    expect(ok(fmt('{"a":[1,{"b":null}],"c":{}}', 'tree')).text).toBe(
      '(top) (object, 2 keys)\n  "a" (array, 2 items)\n    [0]: 1\n    [1] (object, 1 key)\n      "b": null\n  "c" (object, 0 keys)',
    );
  });

  it('points at the first problem with line, column and a caret', () => {
    const cases: [string, number, number][] = [
      ['{"a":1,}', 1, 8],
      ['{\n  "a": 1\n  "b": 2\n}', 3, 3],
      ["{'a':1}", 1, 2],
      ['[1,2', 1, 5],
      ['[01]', 1, 3],
      ['{"a":tru}', 1, 6],
      ['"tab\there"', 1, 5],
      ['{"a":1} x', 1, 9],
      ['', 1, 1],
      ['{"किताब": ₹}', 1, 11],
      ['[NaN]', 1, 2],
      ['"\\x"', 1, 2],
    ];
    for (const [src, line, column] of cases) {
      const r = fmt(src);
      expect(r, src).toMatchObject({ ok: false, line, column });
    }
    const r = fmt('{\n  "a": 1\n  "b": 2\n}');
    expect(!r.ok && r.excerpt).toBe('  "b": 2\n  ^');
  });

  it('agrees with JSON.parse on what is valid', () => {
    const samples = ['0', '-0.5e-3', '"\\ud83d\\ude00"', '[[[]]]', '{"":""}', ' \n{ "a" : [ 1 , 2 ] } \n', '﻿[1]', '1.', '.5', '-', '+1', '[1,]', '{"a"}', '"\\u12"', '1e', 'nul', '[1 2]'];
    for (const s of samples) {
      let valid = true;
      try {
        JSON.parse(s.replace(/^﻿/, ''));
      } catch {
        valid = false;
      }
      expect(fmt(s).ok, s).toBe(valid);
    }
  });

  it('handles 100,000 levels of nesting and 5 MB quickly, without running out of stack', () => {
    const deep = '['.repeat(100_000) + ']'.repeat(100_000);
    expect(ok(fmt(deep, 'minify')).depth).toBe(100_000);
    // Indenting that would make gigabytes of spaces: refused with a code, not a crash.
    expect(() => fmt(deep)).toThrowError(ToolError);
    expect(() => fmt(deep, 'tree')).toThrowError(ToolError);
    const big = JSON.stringify(Array.from({ length: 60_000 }, (_, i) => ({ id: i, name: `item ${i}`, tags: ['a', 'b'] })));
    const start = performance.now();
    const r = ok(fmt(big));
    expect(performance.now() - start).toBeLessThan(5_000);
    expect(JSON.parse(r.text)).toEqual(JSON.parse(big));
    // The outline of the same file: about 360,000 lines, in order, without a crash.
    const t0 = performance.now();
    const lines = ok(fmt(big, 'tree')).text.split('\n');
    expect(performance.now() - t0).toBeLessThan(5_000);
    expect(lines[0]).toBe('(top) (array, 60000 items)');
    expect(lines.slice(-6)).toEqual(['  [59999] (object, 3 keys)', '    "id": 59999', '    "name": "item 59999"', '    "tags" (array, 2 items)', '      [0]: "a"', '      [1]: "b"']);
    expect(lines).toHaveLength(1 + 60_000 * 6);
  });
});

describe('output size', () => {
  it('refuses to indent deep nesting with many values into gigabytes, and minify still works', () => {
    const deep = '['.repeat(900) + Array.from({ length: 200_000 }, () => '1').join(',') + ']'.repeat(900);
    const code = (() => {
      try {
        processJson(deep, 'format', '  ');
        return 'ok';
      } catch (e) {
        return e instanceof ToolError ? e.code : String(e);
      }
    })();
    expect(code).toBe('too-complex');
    const min = processJson(deep, 'minify', '');
    expect(min.ok && min.text.length).toBe(deep.length);
  });
});
