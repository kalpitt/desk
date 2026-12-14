import type { Category } from '../shell/types.ts';

export const SITE_ORIGIN = 'https://desk.kalpit.me';
export const REPO_URL = 'https://github.com/kalpitt/desk';
/** Where "Report a problem" writes to. An email link: nothing is sent until the visitor sends the email themselves. */
export const FEEDBACK_EMAIL = 'tiwari.kalpit@gmail.com';
/** "Built by Kalpit": how Desk and Kalpit's other products are built with AI agents. */
export const BUILDER_URL = 'https://kalpit.me/systems/';
/** Kalpit's other products, also built with AI. */
export const MORE_URL = 'https://kalpit.me/#apps';

/** A mailto: link for "Report a problem", with the tool and the message shown filled in when there is one. */
export function reportLink(tool?: string, shown?: string): string {
  const subject = tool ? `Desk: problem with ${tool}` : 'Desk: problem';
  const body = shown ? `Message shown: ${shown}\n\nWhat I was doing:\n` : 'What happened:\n';
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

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
