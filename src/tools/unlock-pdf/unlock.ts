// Unlock PDF: opens a password-protected PDF with the password the user knows and saves a copy without it.
// pdf-lib decrypts every string and stream while loading. Desk never guesses or searches for a password.
import { PDFDocument } from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';
import { checkPdf, openPdf, type MergeInput } from '../merge-pdf/merge.ts';

/**
 * The ways a typed password may have been stored: AES-256 files use the NFKC (SASLprep) form, older files the
 * characters as typed. The empty password comes last: it opens files that only limit printing or copying, even
 * when someone typed a password for one of those.
 */
export function candidates(password: string): string[] {
  return [...new Set([password.normalize('NFKC'), password, ''])];
}

/** Whether the file has a password, from a first quick parse that is let go before the file is decrypted. */
async function isEncrypted(bytes: Uint8Array, fileIndex: number): Promise<boolean> {
  try {
    const probe = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false, warnOnInvalidObjects: false });
    return probe.isEncrypted;
  } catch {
    throw new ToolError('damaged', fileIndex);
  }
}

export async function unlockPdf(file: MergeInput, fileIndex: number, password: string): Promise<{ bytes: Uint8Array; wasLocked: boolean }> {
  const bytes = file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes);
  if (!(await isEncrypted(bytes, fileIndex))) {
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
    // The same checks as every PDF tool (no pages, too many, cut-off page contents), now that the file can be read.
    // Made on the decrypted file itself, so it is not parsed a third time from the saved copy.
    checkPdf(doc, fileIndex);
    return { bytes: await doc.save({ useObjectStreams: true }), wasLocked: true };
  }
  throw new ToolError('wrong-password', fileIndex);
}
