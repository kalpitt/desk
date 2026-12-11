// Unlock PDF: opens a password-protected PDF with the password the user knows and saves a copy without it.
// pdf-lib decrypts every string and stream while loading. Desk never guesses or searches for a password.
import { PDFDocument } from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';

/**
 * The ways a typed password may have been stored: AES-256 files use the NFKC (SASLprep) form, older files the
 * characters as typed. The empty password comes last: it opens files that only limit printing or copying, even
 * when someone typed a password for one of those.
 */
export function candidates(password: string): string[] {
  return [...new Set([password.normalize('NFKC'), password, ''])];
}

export async function unlockPdf(file: MergeInput, fileIndex: number, password: string): Promise<{ bytes: Uint8Array; wasLocked: boolean }> {
  const bytes = file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes);
  let probe: PDFDocument;
  try {
    probe = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false, warnOnInvalidObjects: false });
  } catch {
    throw new ToolError('damaged', fileIndex);
  }
  if (!probe.isEncrypted) {
    // Handed back as it is, but only if it is a whole PDF: a cut-off file is reported, like in every PDF tool.
    await openPdf({ name: file.name, bytes }, fileIndex);
    return { bytes, wasLocked: false };
  }

  for (const pw of candidates(password)) {
    let doc: PDFDocument;
    try {
      doc = await PDFDocument.load(bytes, { password: pw, updateMetadata: false, throwOnInvalidObject: false, warnOnInvalidObjects: false });
    } catch (e) {
      if (e instanceof Error && /password/i.test(e.message)) continue;
      throw new ToolError('damaged', fileIndex);
    }
    // The same checks as every PDF tool (no pages, cut-off page contents), now that the file can be read.
    const saved = await doc.save({ useObjectStreams: true });
    await openPdf({ name: file.name, bytes: saved }, fileIndex);
    return { bytes: saved, wasLocked: true };
  }
  throw new ToolError('wrong-password', fileIndex);
}
