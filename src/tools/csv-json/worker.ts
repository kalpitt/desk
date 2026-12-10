import { ToolError } from '../../shell/errors.ts';
import { locate } from '../../shell/locate.ts';
import type { ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { detectDelimiter, type Delimiter } from './csv.ts';
import { csvToJson, jsonToCsv } from './convert.ts';

const NAMED: Record<string, Delimiter> = { comma: ',', semicolon: ';', tab: '\t', pipe: '|' };

defineWorker(async (input, options): Promise<ToolResult> => {
  let text: string;
  if (input.kind === 'files') {
    const f = input.files[0];
    if (!f) throw new ToolError('failed');
    // Spreadsheet exports are UTF-8 nearly always; a stray byte becomes U+FFFD instead of failing.
    text = new TextDecoder('utf-8').decode(f.bytes);
  } else if (input.kind === 'text') text = input.text;
  else throw new ToolError('failed');
  const toCsv = options.direction === 'json-to-csv';
  const chosen = NAMED[String(options.delimiter)];
  const d: Delimiter = chosen ?? (toCsv ? ',' : detectDelimiter(text));
  const r = toCsv ? jsonToCsv(text, d) : csvToJson(text, d, options.header === true, options.types === true);
  if (!r.ok) {
    const p = locate(text, r.at);
    return {
      notice: 'invalid-input',
      text: p.excerpt,
      metrics: [
        { label: 'Line', value: p.line },
        { label: 'Column', value: p.column },
      ],
    };
  }
  return {
    text: r.text,
    textExt: toCsv ? 'csv' : 'json',
    metrics: [
      { label: 'Rows', value: r.rows },
      { label: 'Columns', value: r.columns },
    ],
  };
});
