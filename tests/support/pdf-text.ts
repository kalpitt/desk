// Made-up PDFs with text for the PDF text tools (AGENTS.md rule 3).
// Hindi needs a real font to draw, but extracting it only needs a ToUnicode map: this font maps single-byte codes
// to any Unicode text, so a test can check that Hindi and the rupee sign come out as typed.

/** One page per entry; each line is drawn on its own baseline. Codes 1, 2, 3, ... stand for the characters in `alphabet`. */
export function pdfWithText(pages: readonly (readonly string[])[]): Uint8Array {
  const alphabet = [...new Set(pages.flat().join(''))];
  if (alphabet.length > 250) throw new Error('too many different characters for a test font');
  const code = (ch: string) => alphabet.indexOf(ch) + 1;
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  const utf16 = (ch: string) => [...ch].map((c) => { const v = c.codePointAt(0)!; return v > 0xffff ? [0xd800 + ((v - 0x10000) >> 10), 0xdc00 + ((v - 0x10000) & 0x3ff)] : [v]; }).flat().map((u) => u.toString(16).padStart(4, '0')).join('');
  const cmap = [
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
    '/CMapName /DeskTest def 1 begincodespacerange <00> <FF> endcodespacerange',
    `${alphabet.length} beginbfchar`,
    ...alphabet.map((ch) => `<${hex(code(ch))}> <${utf16(ch)}>`),
    'endbfchar endcmap CMapName currentdict /CMap defineresource pop end end',
  ].join('\n');
  const objects: string[] = [];
  const add = (s: string) => objects.push(s);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('PAGES');
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /FirstChar 1 /LastChar ${alphabet.length} /Widths [${alphabet.map(() => 500).join(' ')}] /ToUnicode 4 0 R >>`);
  add(`<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream`);
  const kids: number[] = [];
  for (const lines of pages) {
    const ops = ['BT', '/F1 12 Tf', ...lines.map((l, i) => `1 0 0 1 40 ${750 - i * 20} Tm <${[...l].map((c) => hex(code(c))).join('')}> Tj`), 'ET'].join('\n');
    add(`<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`);
    const contents = objects.length;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contents} 0 R >>`);
    kids.push(objects.length);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const enc = new TextEncoder();
  let body = '%PDF-1.7\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(enc.encode(body).length);
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = enc.encode(body).length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return enc.encode(body);
}
