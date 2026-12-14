// Installable apps: each tool is its own app, and Desk is one app with every tool (docs/ARCHITECTURE.md, "Apps").
// This module builds the web app manifests and draws the icons. Nothing here runs in the browser.
import type { FileKind, ToolDefinition } from '../shell/types.ts';
import { copy } from './copy.ts';
import { html, type Safe } from './html.ts';

/** Ink, paper and stamp colours from src/styles/site.css. */
const PAPER = '#f5efcf';
const RULE = '#d9cfbb';
const STAMP = '#b3261e';
const INK = '#1f1d1a';

/**
 * Each tool's app name (short enough for a phone's home screen, about 12 letters) and the one or two words on its
 * icon. A unit test checks that every tool has one.
 */
export const APP_LABELS: Readonly<Record<string, { short: string; icon: readonly [string] | readonly [string, string] }>> = {
  'add-page-numbers': { short: 'Page numbers', icon: ['PAGE', 'NUMBERS'] },
  'annotate-pdf': { short: 'Annotate PDF', icon: ['ANNOTATE', 'PDF'] },
  base64: { short: 'Base64', icon: ['BASE64'] },
  'blur-image': { short: 'Blur image', icon: ['BLUR', 'IMAGE'] },
  'case-converter': { short: 'Change case', icon: ['CHANGE', 'CASE'] },
  'compress-image': { short: 'Shrink image', icon: ['SHRINK', 'IMAGE'] },
  'compress-pdf': { short: 'Shrink PDF', icon: ['SHRINK', 'PDF'] },
  'convert-to-webp': { short: 'To WebP', icon: ['TO', 'WEBP'] },
  'create-zip': { short: 'Create ZIP', icon: ['CREATE', 'ZIP'] },
  'crop-image': { short: 'Crop image', icon: ['CROP', 'IMAGE'] },
  'crop-pdf': { short: 'Crop PDF', icon: ['CROP', 'PDF'] },
  'csv-json': { short: 'CSV to JSON', icon: ['CSV', 'JSON'] },
  'extract-zip': { short: 'Extract ZIP', icon: ['EXTRACT', 'ZIP'] },
  'fill-pdf-form': { short: 'Fill PDF form', icon: ['FILL', 'FORM'] },
  'find-and-replace': { short: 'Find, replace', icon: ['FIND', 'REPLACE'] },
  'hash-generator': { short: 'Hash', icon: ['HASH'] },
  'jpg-to-pdf': { short: 'JPG to PDF', icon: ['JPG', 'TO PDF'] },
  'jpg-to-png': { short: 'JPG to PNG', icon: ['JPG', 'TO PNG'] },
  'json-formatter': { short: 'JSON format', icon: ['JSON', 'FORMAT'] },
  'jwt-decoder': { short: 'JWT decoder', icon: ['JWT', 'DECODE'] },
  'merge-pdf': { short: 'Merge PDF', icon: ['MERGE', 'PDF'] },
  'organize-pdf': { short: 'Organize PDF', icon: ['ORGANIZE', 'PDF'] },
  'password-generator': { short: 'Passwords', icon: ['PASS', 'WORDS'] },
  'pdf-to-jpg': { short: 'PDF to JPG', icon: ['PDF', 'TO JPG'] },
  'pdf-to-text': { short: 'PDF to text', icon: ['PDF', 'TO TEXT'] },
  'png-to-jpg': { short: 'PNG to JPG', icon: ['PNG', 'TO JPG'] },
  'protect-pdf': { short: 'Protect PDF', icon: ['PROTECT', 'PDF'] },
  'qr-code-generator': { short: 'Make QR', icon: ['MAKE', 'QR'] },
  'qr-code-scanner': { short: 'Scan QR', icon: ['SCAN', 'QR'] },
  'regex-tester': { short: 'Regex tester', icon: ['REGEX', 'TEST'] },
  'remove-duplicate-lines': { short: 'Dedupe lines', icon: ['DEDUPE', 'LINES'] },
  'remove-line-breaks': { short: 'Join lines', icon: ['JOIN', 'LINES'] },
  'remove-photo-metadata': { short: 'Photo data', icon: ['PHOTO', 'DATA'] },
  'resize-image': { short: 'Resize image', icon: ['RESIZE', 'IMAGE'] },
  'rotate-image': { short: 'Rotate image', icon: ['ROTATE', 'IMAGE'] },
  'rotate-pdf': { short: 'Rotate PDF', icon: ['ROTATE', 'PDF'] },
  'sign-pdf': { short: 'Sign PDF', icon: ['SIGN', 'PDF'] },
  'sort-lines': { short: 'Sort lines', icon: ['SORT', 'LINES'] },
  'split-pdf': { short: 'Split PDF', icon: ['SPLIT', 'PDF'] },
  'text-compare': { short: 'Compare text', icon: ['COMPARE', 'TEXT'] },
  'unit-converter': { short: 'Units', icon: ['UNITS'] },
  'unix-timestamp': { short: 'Timestamps', icon: ['UNIX', 'TIME'] },
  'unlock-pdf': { short: 'Unlock PDF', icon: ['UNLOCK', 'PDF'] },
  'url-encode': { short: 'URL encode', icon: ['URL', 'ENCODE'] },
  'uuid-generator': { short: 'UUIDs', icon: ['UUID'] },
  'watermark-image': { short: 'Mark image', icon: ['MARK', 'IMAGE'] },
  'watermark-pdf': { short: 'Mark PDF', icon: ['MARK', 'PDF'] },
  'webp-to-jpg': { short: 'WebP to JPG', icon: ['WEBP', 'TO JPG'] },
  'webp-to-png': { short: 'WebP to PNG', icon: ['WEBP', 'TO PNG'] },
  'word-counter': { short: 'Word count', icon: ['WORD', 'COUNT'] },
};

/** Icon files of one app, under /icons/. */
export const ICON_SIZES = [
  { suffix: '192', size: 192, purpose: 'any' },
  { suffix: '512', size: 512, purpose: 'any' },
  { suffix: 'maskable-512', size: 512, purpose: 'maskable' },
] as const;

export function iconPath(app: string, suffix: string): string {
  return `/icons/${app}-${suffix}.png`;
}

function escapeXml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/**
 * A tool's icon as SVG at 512 x 512: grid paper with the tool's words in a red rubber stamp, tilted a little, like
 * the stamp a finished job gets. Maskable icons keep everything inside the middle 80% circle, since phones cut the
 * corners off. `font` is the family name of Bricolage Grotesque, loaded by whoever draws the SVG.
 */
export function toolIconSvg(words: readonly string[], opts: { maskable: boolean; font: string }): string {
  const S = 512;
  // Maskable: the safe zone is a circle of radius 0.4 * S. The stamp's corners must stay inside it.
  const boxW = opts.maskable ? 300 : 400;
  const longest = Math.max(...words.map((w) => w.length));
  // Bricolage Grotesque ExtraBold capitals are about 0.68 em wide. Fit the longest word inside the stamp.
  const inner = boxW - 56;
  const size = Math.min(words.length === 1 ? 116 : 84, inner / (longest * 0.68)) * (opts.maskable ? 0.98 : 1);
  const lineH = size * 1.02;
  // Every stamp has the same shape, so a row of tool icons looks like one set.
  const boxH = Math.round(boxW * 0.5);
  // The stamp sits a little above the middle, leaving the bottom right corner for Desk's D mark.
  const cy = S / 2 - (opts.maskable ? 30 : 24);
  const x = (S - boxW) / 2;
  const y = cy - boxH / 2;
  // The D mark: maskable icons keep it inside the safe circle (its far corner at most 0.4 * S from the middle).
  const markSize = opts.maskable ? 72 : 88;
  const markEnd = opts.maskable ? S / 2 + 144 : S - 28;
  const markAt = markEnd - markSize;
  const grid: string[] = [];
  for (let i = 32; i < S; i += 32) grid.push(`M${i} 0V${S}M0 ${i}H${S}`);
  const firstBaseline = cy - (lineH * (words.length - 1)) / 2 + size * 0.36;
  const text = words
    .map((w, i) => `<text x="${S / 2}" y="${(firstBaseline + i * lineH).toFixed(1)}">${escapeXml(w)}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
<rect width="${S}" height="${S}" fill="${PAPER}"/>
<path d="${grid.join('')}" stroke="${RULE}" stroke-width="2"/>
<g transform="rotate(-6 ${S / 2} ${cy})">
<rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="14" fill="${PAPER}" stroke="${STAMP}" stroke-width="14"/>
<g fill="${STAMP}" font-family="${escapeXml(opts.font)}" font-weight="800" font-size="${size.toFixed(1)}" text-anchor="middle" letter-spacing="1">${text}</g>
</g>
${deskMark(markAt, markAt, markSize)}
</svg>`;
}

/** The D mark from favicon.svg (drawn on 48 x 48), at x, y and size pixels wide. */
function deskMark(x: number, y: number, size: number): string {
  return `<g transform="translate(${x} ${y}) scale(${size / 48})"><rect width="48" height="48" rx="8" fill="${INK}"/><path d="M14 12h10c8 0 13 5 13 12s-5 12-13 12H14z" fill="${PAPER}"/><path d="M20 18h4c4 0 7 2 7 6s-3 6-7 6h-4z" fill="${INK}"/></g>`;
}

/** Desk's own icon: the D mark from favicon.svg on paper. */
export function deskIconSvg(opts: { maskable: boolean }): string {
  const S = 512;
  // favicon.svg is drawn on 48 x 48; scale it so the mark fills about 60% (maskable: 46%) of the icon.
  const scale = (opts.maskable ? 0.5 : 0.62) * (S / 48);
  const off = (S - 48 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
<rect width="${S}" height="${S}" fill="${PAPER}"/>
<g transform="translate(${off} ${off}) scale(${scale})">
<rect width="48" height="48" rx="8" fill="${INK}"/><path d="M14 12h10c8 0 13 5 13 12s-5 12-13 12H14z" fill="${PAPER}"/><path d="M20 18h4c4 0 7 2 7 6s-3 6-7 6h-4z" fill="${INK}"/>
</g>
</svg>`;
}

export interface WebManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: 'standalone';
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; type: 'image/png'; purpose: string }[];
  file_handlers?: { action: string; accept: Record<string, string[]>; launch_type: 'single-client' }[];
  launch_handler?: { client_mode: 'focus-existing' };
  shortcuts?: { name: string; url: string; icons: { src: string; sizes: string; type: 'image/png' }[] }[];
}

function icons(app: string): WebManifest['icons'] {
  return ICON_SIZES.map((i) => ({ src: iconPath(app, i.suffix), sizes: `${i.size}x${i.size}`, type: 'image/png', purpose: i.purpose }));
}

/** File types a tool app opens from the computer's "Open with" menu (manifest file_handlers, src/shell/launch.ts). */
const OPEN_WITH: Partial<Record<FileKind, Record<string, string[]>>> = {
  pdf: { 'application/pdf': ['.pdf'] },
  png: { 'image/png': ['.png'] },
  jpeg: { 'image/jpeg': ['.jpg', '.jpeg'] },
  webp: { 'image/webp': ['.webp'] },
  zip: { 'application/zip': ['.zip'] },
};

/**
 * The file types a tool opens, or null. Only tools that take files of named types: a tool that takes any file
 * (Create ZIP) would put itself in the menu of every file on the computer.
 */
export function openWith(def: ToolDefinition): Record<string, string[]> | null {
  if (def.input.kind !== 'files' || def.input.accepts.includes('any')) return null;
  const accept: Record<string, string[]> = {};
  for (const k of def.input.accepts) Object.assign(accept, OPEN_WITH[k] ?? {});
  return Object.keys(accept).length > 0 ? accept : null;
}

/** Where a tool's manifest is served. */
/** The list of code files a tool's page fetches in the background (scripts/apps.ts writes it). */
export function warmUpPath(app: string): string {
  return `/apps/${app}.code.json`;
}

export function manifestPath(app: string): string {
  return `/apps/${app}.webmanifest`;
}

export function toolManifest(def: ToolDefinition): WebManifest {
  const label = APP_LABELS[def.slug];
  if (!label) throw new Error(`src/site/apps.ts: APP_LABELS has no entry for ${def.slug}`);
  const accept = openWith(def);
  return {
    id: `/${def.slug}`,
    // Kalpit asked for "Tool @Desk" (13 Dec). Phones may cut a long name under the icon.
    name: `${def.name} @Desk`,
    short_name: `${label.short} @Desk`,
    description: def.description,
    start_url: `/${def.slug}`,
    // A tool's app covers its own page only. Links to other pages (Privacy, other tools) open in the browser.
    scope: `/${def.slug}`,
    display: 'standalone',
    background_color: PAPER,
    theme_color: PAPER,
    icons: icons(def.slug),
    ...(accept
      ? {
          // Several files chosen together open in one window, and a window already open takes them in.
          file_handlers: [{ action: `/${def.slug}`, accept, launch_type: 'single-client' as const }],
          launch_handler: { client_mode: 'focus-existing' as const },
        }
      : {}),
  };
}

export function deskManifest(tools: readonly ToolDefinition[], shortcuts: readonly string[]): WebManifest {
  const bySlug = new Map(tools.map((t) => [t.slug, t]));
  return {
    id: '/',
    name: 'Desk',
    short_name: 'Desk',
    description: 'Free PDF, image, text and developer tools that run in your browser. Your files never leave your device.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: PAPER,
    theme_color: PAPER,
    icons: icons('desk'),
    shortcuts: shortcuts
      .map((s) => bySlug.get(s))
      .filter((t) => t !== undefined)
      .map((t) => ({ name: t.name, url: `/${t.slug}`, icons: [{ src: iconPath(t.slug, '192'), sizes: '192x192', type: 'image/png' as const }] })),
  };
}

/** Tools in the Desk app's shortcut menu (right-click or long-press on its icon). */
export const DESK_SHORTCUTS = ['merge-pdf', 'compress-pdf', 'compress-image', 'word-counter'] as const;

/** Shown by an installed app with no internet, for a page it has not saved (src/app/sw.ts). */
export function offlineBody(): Safe {
  return html`<h1>${copy.offlineHeading}</h1>
<p class="lead">${copy.offlineLead}</p>
<p>${copy.offlineHow}</p>
<p><a class="button button-primary" href="/">See all tools</a></p>`;
}
