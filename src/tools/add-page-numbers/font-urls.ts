// The two fonts, shipped unchanged from this site by the build (`import url from '...woff'` gives the URL).
// Kept apart from numbers.ts so unit tests can read the same files from disk instead.
import devanagari from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff';
import latin from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff';

export const FONT_URLS = { latin, devanagari };
