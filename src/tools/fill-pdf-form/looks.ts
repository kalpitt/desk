// Draws a form field's text with ₹ or Hindi digits, which the built-in PDF font lacks, in the two fonts this site
// ships: IBM Plex Sans, and Noto Sans Devanagari for what Plex lacks. pdf-lib draws a field in one font only. So it
// lays the text out with a stand-in font that measures both, and each line is then split into one piece per font.
import {
  asPDFName,
  defaultDropdownAppearanceProvider,
  defaultOptionListAppearanceProvider,
  defaultTextFieldAppearanceProvider,
  PDFDict,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFOperatorNames,
  PDFOptionList,
  PDFStream,
  PDFTextField,
  setFontAndSize,
  showText,
  type PDFDocument,
  type PDFField,
  type PDFFont,
  type PDFOperator,
} from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit/core';
import type { FontFiles } from '../add-page-numbers/numbers.ts';
import { woffToSfnt } from '../add-page-numbers/woff.ts';
import { fontRuns } from '../annotate-pdf/annotate.ts';

export type TextualField = PDFTextField | PDFDropdown | PDFOptionList;

export function isTextual(f: PDFField): f is TextualField {
  return f instanceof PDFTextField || f instanceof PDFDropdown || f instanceof PDFOptionList;
}

const AP = PDFName.of('AP');
const DA = PDFName.of('DA');

/**
 * Draws a field without changing the font and size it is set to use. pdf-lib writes the ones it drew with into the
 * field, which would fix a "fit the box" size at this answer's, and point later edits at a font with only its letters.
 * False when pdf-lib cannot draw the field.
 */
export function keepingItsFont(f: TextualField, draw: () => void): boolean {
  const dicts = [f.acroField.dict, ...f.acroField.getWidgets().map((w) => w.dict)];
  const before = dicts.map((d) => d.get(DA));
  try {
    draw();
    return true;
  } catch {
    return false;
  } finally {
    dicts.forEach((d, i) => {
      const da = before[i];
      if (da) d.set(DA, da);
      else d.delete(DA);
    });
  }
}

interface Fonts {
  latin: PDFFont;
  devanagari: PDFFont;
  latinSet: ReadonlySet<number>;
  devanagariSet: ReadonlySet<number>;
}

export class DeskLooks {
  private fonts?: Promise<Fonts>;
  private readonly doc: PDFDocument;
  private readonly files: () => Promise<FontFiles>;

  constructor(doc: PDFDocument, files: () => Promise<FontFiles>) {
    this.doc = doc;
    this.files = files;
  }

  private async embed(): Promise<Fonts> {
    const files = await this.files();
    this.doc.registerFontkit(fontkit);
    const latin = await this.doc.embedFont(woffToSfnt(files.latin), { subset: true });
    const devanagari = await this.doc.embedFont(woffToSfnt(files.devanagari), { subset: true });
    return { latin, devanagari, latinSet: new Set(latin.getCharacterSet()), devanagariSet: new Set(devanagari.getCharacterSet()) };
  }

  /** Redraws the field. False when its text needs joining (Hindi words) or has a character neither font has. */
  async draw(f: TextualField, text: string): Promise<boolean> {
    const fonts = await (this.fonts ??= this.embed());
    const split = (s: string) => fontRuns(s, fonts.latinSet, fonts.devanagariSet);
    if (!split(text.replace(/[\r\n]/g, ''))) return false;
    // Each piece of text the layout asks for gets a number in hex; its operator is found again by that number.
    const pieces = new Map<string, string>();
    const both = Object.create(fonts.latin, {
      widthOfTextAtSize: { value: (s: string, size: number) => (split(s) ?? []).reduce((w, r) => w + fonts[r.font].widthOfTextAtSize(r.text, size), 0) },
      encodeText: {
        value: (s: string) => {
          const mark = PDFHexString.fromText(String(pieces.size));
          pieces.set(`${mark} ${PDFOperatorNames.ShowText}`, s);
          return mark;
        },
      },
    }) as PDFFont;
    /** Swaps each line's stand-in for its real text, one piece per font. Showing a piece moves on by its width. */
    const real = (ops: PDFOperator[]): PDFOperator[] => {
      let size = 0;
      return ops.flatMap((op) => {
        const written = op.toString();
        const font = /^\/\S+ (\S+) Tf$/.exec(written);
        if (font) size = Number(font[1]);
        const s = pieces.get(written);
        if (s === undefined) return [op];
        return (split(s) ?? []).flatMap((r) => [
          setFontAndSize(fonts[r.font].name, size),
          showText(fonts[r.font].encodeText(r.text)),
        ]);
      });
    };

    const drawn = keepingItsFont(f, () => {
      if (f instanceof PDFTextField) f.updateAppearances(fonts.latin, (x, w) => real(defaultTextFieldAppearanceProvider(x, w, both) as PDFOperator[]));
      else if (f instanceof PDFDropdown) f.updateAppearances(fonts.latin, (x, w) => real(defaultDropdownAppearanceProvider(x, w, both) as PDFOperator[]));
      else f.updateAppearances(fonts.latin, (x, w) => real(defaultOptionListAppearanceProvider(x, w, both) as PDFOperator[]));
    });
    if (!drawn) return false;
    // pdf-lib lists only the first font with the drawing.
    for (const w of f.acroField.getWidgets()) {
      const look = w.dict.lookupMaybe(AP, PDFDict)?.lookup(PDFName.of('N'));
      const list = look instanceof PDFStream ? look.dict.lookup(PDFName.of('Resources'), PDFDict).lookup(PDFName.of('Font'), PDFDict) : undefined;
      list?.set(asPDFName(fonts.devanagari.name), fonts.devanagari.ref);
    }
    return true;
  }
}
