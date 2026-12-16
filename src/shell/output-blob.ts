import type { OutputFile } from './types.ts';

/**
 * Moves a result's bytes into a Blob as soon as it is made. The browser can keep a Blob outside the worker's memory
 * (on disk when it is big), so the results of a long batch (Split PDF, PDF to JPG) never sit in memory together.
 * ToolShell links Blob results as they are and the ZIP button reads them in slices.
 */
export function asBlob(file: OutputFile): OutputFile {
  return { ...file, bytes: new ArrayBuffer(0), blob: new Blob([file.bytes], { type: file.type }) };
}

/** The size of a result, whether its bytes are still an ArrayBuffer or were moved into a Blob by asBlob. */
export function outputSize(file: OutputFile): number {
  return file.blob?.size ?? file.bytes.byteLength;
}

/**
 * The bytes of a result as an ArrayBuffer of their own, without a copy when the array already fills its buffer
 * (as a freshly saved PDF or encoded picture does). A view into a bigger buffer, such as WASM memory, is copied.
 */
export function ownBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength && bytes.buffer instanceof ArrayBuffer ? bytes.buffer : bytes.slice().buffer;
}
