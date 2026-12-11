// The handwriting font for typed signatures (Kalam, OFL-1.1: Latin and Devanagari), shipped unchanged from this site
// by the build (`import url from '...woff2'` gives the URL). Kept apart so unit tests never load font files.
import devanagari from '@fontsource/kalam/files/kalam-devanagari-400-normal.woff2';
import latin from '@fontsource/kalam/files/kalam-latin-400-normal.woff2';

// The build gives URLs relative to this script; the page itself lives elsewhere, so make them whole.
const whole = (u: string) => new URL(u, import.meta.url).href;

export const SIGNATURE_FONT = {
  family: 'Desk Signature',
  faces: [
    { url: whole(latin), range: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20B9, U+2212' },
    { url: whole(devanagari), range: 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF' },
  ],
};
