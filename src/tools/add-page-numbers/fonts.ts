// The two PDF fonts (IBM Plex Sans, Noto Sans Devanagari), fetched once per worker from this site.
// Shared by Add page numbers and Annotate PDF.
import { ToolError } from '../../shell/errors.ts';
import { FONT_URLS } from './font-urls.ts';
import type { FontFiles } from './numbers.ts';

async function fetchFont(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new ToolError('failed');
  return new Uint8Array(await res.arrayBuffer());
}

let fontFiles: Promise<FontFiles> | undefined;

/** Both fonts, fetched on first use and kept for the next run. A failed fetch is tried again next time. */
export function pdfFonts(): Promise<FontFiles> {
  fontFiles ??= Promise.all([fetchFont(FONT_URLS.latin), fetchFont(FONT_URLS.devanagari)]).then(
    ([latin, devanagari]) => ({ latin, devanagari }),
    (e: unknown) => {
      fontFiles = undefined;
      throw e;
    },
  );
  return fontFiles;
}
