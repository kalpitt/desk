// fontkit 3 ships no types. pdf-lib only needs the object it is handed to have the shape of its own Fontkit type.
declare module 'fontkit/core' {
  import type { Fontkit } from '@cantoo/pdf-lib/cjs/types/fontkit';
  export const create: Fontkit['create'];
  export function registerFormat(format: unknown): void;
}
declare module 'fontkit/formats/TTFFont' {
  export const TTFFont: unknown;
}
