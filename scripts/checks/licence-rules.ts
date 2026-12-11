// Licence rules shared by scripts/build.ts and scripts/checks/licenses.ts (AGENTS.md "Licences").
import { builtinModules } from 'node:module';

/** Permissive licences: allowed anywhere, including inside our JavaScript bundles. */
export const ALLOWED = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD']);
/** Allowed for font files only. */
export const FONT_ONLY = 'OFL-1.1';
/** Allowed only as separate, unchanged files listed in licenses/manifest.json, never bundled into our code. */
export const LGPL = /^LGPL-(2\.0|2\.1|3\.0)(-only|-or-later|\+)?$/;
/** Never shipped, not even as a build tool. heic2any bundles LGPL libheif inside its own JavaScript, so it can't be a separate file. */
export const BANNED = /(^|\/)(mupdf|ghostscript|gs-wasm|heic2any|@jsquash\/avif|libavif)/i;
/** Files that must never ship even though their package is allowed. pdf.js's Liberation fonts are GPL-based (licence exception). */
export const BANNED_FILES = /Liberation(Sans|Serif|Mono)/i;
/** File names that hold a licence text. */
export const LICENCE_FILE = /^(licen[cs]e|copying|ofl|notice)/i;
export const FONT_FILE = /\.(woff2?|ttf|otf)$/i;

/** True if an SPDX expression is satisfied by allowed licences ("A OR B" needs one, "A AND B" needs both). */
export function spdxAllowed(expr: string, allowed: (id: string) => boolean): boolean {
  const e = expr.trim().replace(/^\((.*)\)$/, '$1');
  if (/\s+OR\s+/i.test(e)) return e.split(/\s+OR\s+/i).some((p) => spdxAllowed(p, allowed));
  if (/\s+AND\s+/i.test(e)) return e.split(/\s+AND\s+/i).every((p) => spdxAllowed(p, allowed));
  return allowed(e);
}

/** True if the expression needs LGPL: it passes when LGPL is allowed but fails with permissive licences alone. */
export function needsLgpl(expr: string, font = false): boolean {
  const base = (id: string) => ALLOWED.has(id) || (font && id === FONT_ONLY);
  return !spdxAllowed(expr, base) && spdxAllowed(expr, (id) => base(id) || LGPL.test(id));
}

/**
 * The package folder a file belongs to, such as node_modules/a/node_modules/@b/c for a nested dependency,
 * and its name (@b/c). Uses the last node_modules in the path. Undefined for files outside node_modules.
 */
export function packageOf(file: string): { dir: string; name: string } | undefined {
  const p = file.split('\\').join('/');
  const i = p.lastIndexOf('node_modules/');
  if (i < 0) return undefined;
  const m = /^((?:@[^/]+\/)?[^/]+)\//.exec(p.slice(i + 'node_modules/'.length));
  if (!m) return undefined;
  return { dir: p.slice(0, i) + 'node_modules/' + m[1], name: m[1]! };
}

/** Node's own modules (fs, path, node:module...). Libraries reach them only in code that runs under Node. */
export const NODE_BUILTINS = new RegExp(`^(node:.*|${builtinModules.map((m) => m.replace(/[/]/g, '\\/')).join('|')})$`);

/** What scripts/build.ts records in .build/shipped.json for the licence check. */
export interface ShippedRecord {
  /** Every file esbuild read from node_modules, relative to the repo root. */
  bundledFiles: string[];
  /** Every file esbuild wrote, relative to dist/. */
  outputs: string[];
}
