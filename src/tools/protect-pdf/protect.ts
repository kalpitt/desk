// Protect PDF: encrypts the whole file with AES-256 (PDF 2.0 standard security, revision 6), so it opens only
// with the password. pdf-lib encrypts every string and stream when it saves.
import { ToolError } from '../../shell/errors.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';

/** Longest password: AES-256 PDF passwords are cut to 127 bytes of UTF-8 by every reader. */
export const MAX_PASSWORD_BYTES = 127;

/**
 * The password to encrypt with. PDF readers prepare a typed AES-256 password with SASLprep, which includes NFKC
 * normalisation, so the same is done here: a Hindi password typed on another keyboard still opens the file.
 */
export function checkPasswords(password: string, again: string): string {
  if (password === '') throw new ToolError('no-input');
  if (password !== again) throw new ToolError('passwords-differ');
  const prepared = password.normalize('NFKC');
  if (new TextEncoder().encode(prepared).length > MAX_PASSWORD_BYTES) throw new ToolError('too-long');
  return prepared;
}

export async function protectPdf(file: MergeInput, fileIndex: number, password: string): Promise<Uint8Array> {
  const doc = await openPdf(file, fileIndex);
  doc.encrypt({ userPassword: password, ownerPassword: password, algorithm: 'AES-256' });
  return doc.save({ useObjectStreams: false });
}
