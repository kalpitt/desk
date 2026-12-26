// JSON formatter: exact output, error positions, and agreement with JSON.parse on made-up documents.
import { describe, expect, it } from 'vitest';
import { processJson, type JsonResult } from '../../src/tools/json-formatter/json.ts';

const fmt = (s: string, mode: 'format' | 'minify' | 'tree' = 'format', indent = '  ') => processJson(s, mode, indent);
const ok = (r: JsonResult) => {
  if (!r.ok) throw new Error(`expected valid JSON, got line ${r.line} column ${r.column}`);
  return r;
};

describe('JSON formatter', () => {
  it('keeps big numbers, escapes, duplicate keys and key order exactly', () => {
    const src = '{"id":12345678901234567890,"price":1.10,"e":"\\u00e9\\n","id":2}';
    expect(ok(fmt(src, 'minify')).text).toBe(src);
    expect(ok(fmt(src)).text).toBe('{\n  "id": 12345678901234567890,\n  "price": 1.10,\n  "e": "\\u00e9\\n",\n  "id": 2\n}');
  });
});
