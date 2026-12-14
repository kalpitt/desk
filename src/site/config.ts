import type { Category } from '../shell/types.ts';

export const SITE_ORIGIN = 'https://desk.kalpit.me';
export const REPO_URL = 'https://github.com/kalpitt/desk';

export const CATEGORIES: Record<Category, { name: string; blurb: string }> = {
  pdf: { name: 'PDF', blurb: 'Merge, split, compress and convert PDF files.' },
  images: { name: 'Images', blurb: 'Compress, resize and convert pictures.' },
  text: { name: 'Text', blurb: 'Count, compare and clean up text.' },
  developer: { name: 'Developer and data', blurb: 'Format, encode and check data.' },
  security: { name: 'Security', blurb: 'Passwords, hashes and locked PDFs.' },
  converters: { name: 'Converters and files', blurb: 'Units, ZIP files and more.' },
};

/** Shown first on the home page, so a phone visitor reaches them without scrolling: the most searched-for tasks. */
export const POPULAR: readonly string[] = ['compress-image', 'merge-pdf', 'remove-photo-metadata', 'compress-pdf'];

export const CATEGORY_ORDER: readonly Category[] = ['pdf', 'images', 'text', 'developer', 'security', 'converters'];
