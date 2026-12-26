// The two picture decoders pdf.js may ask for, from this site. When one does not load, for example offline, pdf.js leaves
// the picture out, draws the rest and says nothing, so a scanned page would come out blank. This remembers it.
import { ToolError } from '../../shell/errors.ts';

let missing = false;

/** Whether a page needed a decoder that did not load. */
export const decoderMissing = (): boolean => missing;

/** Throws when a page needed a decoder that did not load. */
export function checkDecoders(): void {
  if (missing) throw new ToolError('failed');
}

/** What pdf.js loads its data with. `urls` are the decoders by name. It asks for character maps and fonts too, which Desk does not ship. */
export function decodersFrom(urls: Readonly<Record<string, string>>) {
  return class OwnDecoders {
    async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
      const url = kind === 'wasmUrl' ? urls[filename] : undefined;
      if (!url) throw new Error(`Not shipped: ${filename}`);
      try {
        const res = await fetch(new URL(url, self.location.href));
        if (!res.ok) throw new Error(`Decoder not loaded: ${filename}`);
        return new Uint8Array(await res.arrayBuffer());
      } catch (err) {
        missing = true;
        throw err;
      }
    }
  };
}
