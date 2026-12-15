// Find a tool on the home page: instant, on this device, no network. No DOM here, so it can be unit tested
// (tests/unit/home-search.test.ts). src/site/home.ts reads names and leads from the directory cards and calls search().

/**
 * Words people type for each tool, beyond its name and one-line lead: other names for the task, file types and
 * common misspellings. Lowercase. A phrase is fine: its words count one by one.
 */
export const WORDS: Readonly<Record<string, string>> = {
  'add-page-numbers': 'page number numbering paginate pagination footer bates count pages',
  'annotate-pdf': 'edit pdf write on pdf type on pdf add text whiteout white out redact cover markup draw comment highlight editor',
  base64: 'base 64 b64 encode decode encoder decoder data uri',
  'blur-image': 'blur pixelate pixelize hide face number plate redact censor mosaic obscure privacy photo picture',
  'case-converter': 'uppercase lowercase capital capitals capitalize title case sentence case caps camel snake kebab',
  'compress-image': 'shrink reduce size smaller lower file size kb mb optimize optimise resize compressor photo picture pic jpeg jpg png webp under 100kb 50kb 20kb',
  'compress-pdf': 'shrink reduce size smaller lower file size kb mb optimize optimise compressor',
  'convert-to-webp': 'webp jpg to webp png to webp jpeg converter web images optimize',
  'create-zip': 'zip compress files folder archive pack bundle',
  'crop-image': 'crop cut trim photo picture pic aspect ratio square passport',
  'crop-pdf': 'crop cut trim margins edges whitespace',
  'csv-json': 'csv json excel spreadsheet table convert converter',
  'extract-zip': 'unzip unpack open zip archive decompress extract files',
  'fill-pdf-form': 'fill form fillable fields application type into pdf',
  'find-and-replace': 'find replace search substitute regex regular expression',
  'hash-generator': 'hash md5 sha sha1 sha256 sha512 checksum checksums verify integrity',
  'jpg-to-pdf': 'jpg jpeg png webp image photo picture pic to pdf convert images scan scans',
  'jpg-to-png': 'jpg jpeg to png convert converter photo picture',
  'json-formatter': 'json format beautify pretty print prettify minify validate validator viewer lint',
  'jwt-decoder': 'jwt token json web token decode bearer auth',
  'merge-pdf': 'merge combine join pdfs together one pdf append attach add',
  'organize-pdf': 'organize organise reorder rearrange order sort delete remove pages move pages',
  'password-generator': 'password passphrase random strong secure generate pin',
  'pdf-to-jpg': 'pdf to jpg jpeg png image images picture convert pages to images',
  'pdf-to-text': 'pdf to text txt extract text copy text from pdf',
  'png-to-jpg': 'png to jpg jpeg convert converter screenshot',
  'protect-pdf': 'protect password lock encrypt secure pdf',
  'qr-code-generator': 'qr code make qr create qr generator barcode wifi wi-fi link',
  'qr-code-scanner': 'qr code scan scanner read qr reader camera barcode decode',
  'regex-tester': 'regex regexp regular expression pattern test match',
  'remove-duplicate-lines': 'duplicate duplicates dedupe deduplicate unique repeated lines list',
  'remove-line-breaks': 'line breaks newlines join lines paragraphs extra spaces unwrap',
  'remove-photo-metadata': 'gps location exif metadata geotag geo tag camera data strip remove hide privacy photo',
  'resize-image': 'resize scale dimensions width height pixels px smaller bigger enlarge photo picture pic passport',
  'rotate-image': 'rotate turn flip mirror sideways upside down photo picture',
  'rotate-pdf': 'rotate turn flip sideways upside down pages landscape portrait',
  'sign-pdf': 'sign signature esign e-sign e-signature initials autograph',
  'sort-lines': 'sort alphabetical alphabetize order lines list a to z az ascending descending',
  'split-pdf': 'split separate extract pages cut pdf into pages break apart',
  'text-compare': 'compare diff difference differences changes two texts versions',
  'unit-converter': 'unit units convert converter length weight temperature area volume speed cm inch feet kg lb celsius fahrenheit km miles',
  'unix-timestamp': 'unix epoch timestamp time date ist utc convert',
  'unlock-pdf': 'unlock remove password decrypt unprotect open locked pdf forgot',
  'url-encode': 'url uri percent encode decode link escape',
  'uuid-generator': 'uuid guid random id generate',
  'watermark-image': 'watermark logo stamp text on photo picture copyright',
  'watermark-pdf': 'watermark stamp draft confidential logo text on pdf',
  'webp-to-jpg': 'webp to jpg jpeg convert converter',
  'webp-to-png': 'webp to png convert converter transparent',
  'word-counter': 'word count counter characters character count letters sentences paragraphs length essay',
};

/** Words that say nothing about which tool: left out of the query. */
const STOP = new Set(['a', 'an', 'the', 'to', 'my', 'of', 'for', 'in', 'into', 'from', 'with', 'how', 'i', 'me', 'on', 'and', 'or', 'do', 'can', 'online', 'free', 'tool', 'tools', 'app', 'file', 'files', 'please', 'make', 'get']);

/** What Desk cannot do, so a search for it says so instead of showing nothing. Checked on whole query words. */
export type Gap = 'heic' | 'office' | 'ocr' | 'media';
const GAPS: Readonly<Record<string, Gap>> = {
  heic: 'heic',
  heif: 'heic',
  doc: 'office',
  docx: 'office',
  xls: 'office',
  xlsx: 'office',
  ppt: 'office',
  pptx: 'office',
  powerpoint: 'office',
  ocr: 'ocr',
  video: 'media',
  mp4: 'media',
  mov: 'media',
  audio: 'media',
  mp3: 'media',
};

export interface Searchable {
  slug: string;
  name: string;
  lead: string;
  /** Category name, such as "PDF" or "Images". */
  category: string;
}

export interface Found {
  /** Matching tools, best first. */
  slugs: string[];
  /** Set when the query names something Desk does not do. */
  gap: Gap | null;
  /** True when no tool matched every word, so these match only some of them. */
  partial: boolean;
}

/** Lowercase words, accents and punctuation removed. "Wi-Fi" stays findable as "wi fi" and "wifi". */
export function words(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** At most one letter added, left out, changed or two swapped. Only for words long enough to be a typo. */
function nearly(a: string, b: string): boolean {
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  const rest = (x: number, y: number) => a.slice(i + x) === b.slice(i + y);
  if (rest(1, 1) || rest(1, 0) || rest(0, 1)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

/** How well one typed word fits a list of words: 3 whole word, 2 start of a word, 1 a near miss, 0 not at all. */
function matchScore(q: string, list: readonly string[]): number {
  let best = 0;
  for (const w of list) {
    if (w === q) return 3;
    if (w.startsWith(q)) best = Math.max(best, 2);
    else if (best === 0 && nearly(q, w)) best = 1;
  }
  return best;
}

interface Prepared {
  slug: string;
  name: string[];
  /** The extra words above. */
  extra: string[];
  /** The lead and category: a match here counts a little less. */
  other: string[];
}

export function prepare(tools: readonly Searchable[]): Prepared[] {
  return tools.map((t) => {
    const name = words(t.name);
    // "Wi-Fi" is typed as "wifi" too: joined neighbours count as well.
    const extra = words(WORDS[t.slug] ?? '');
    const joined = extra.slice(1).map((w, i) => extra[i] + w);
    return { slug: t.slug, name, extra: [...extra, ...joined], other: [...words(t.lead), ...words(t.category)] };
  });
}

/** The tools that fit the query, best first. Among equal fits the popular ones come first, then directory order. */
export function search(prepared: readonly Prepared[], query: string, popular: readonly string[] = []): Found {
  const all = words(query);
  const gap = all.map((w) => GAPS[w]).find((g) => g !== undefined) ?? (all.includes('word') && all.includes('pdf') ? 'office' : null);
  const qs = all.filter((w) => !STOP.has(w) && !GAPS[w]);
  if (qs.length === 0) return { slugs: [], gap, partial: false };

  const scored = prepared.map((t, order) => {
    let score = 0;
    let hits = 0;
    for (const q of qs) {
      const inName = matchScore(q, t.name);
      const inOther = matchScore(q, t.other);
      const s = inName > 0 ? inName * 2 + 1 : Math.max(matchScore(q, t.extra), inOther > 0 ? inOther - 0.5 : 0);
      if (s > 0) hits++;
      score += s;
    }
    // Among equal fits, a name that starts with what was typed goes first: "jpg to pdf" is JPG to PDF.
    if (score > 0 && t.name.filter((w) => !STOP.has(w)).join(' ').startsWith(qs.join(' '))) score += 0.5;
    if (score > 0 && popular.includes(t.slug)) score += 0.75;
    return { slug: t.slug, score, hits, order };
  });
  const byScore = (a: { score: number; order: number }, b: { score: number; order: number }) => b.score - a.score || a.order - b.order;

  const every = scored.filter((s) => s.hits === qs.length);
  if (every.length > 0) return { slugs: every.sort(byScore).map((s) => s.slug), gap, partial: false };
  // Nothing fits every word: show the tools that fit the most of them, when that is more than nothing.
  const most = Math.max(...scored.map((s) => s.hits));
  if (most === 0 || qs.length < 2 || gap) return { slugs: [], gap, partial: false };
  return { slugs: scored.filter((s) => s.hits === most).sort(byScore).map((s) => s.slug), gap, partial: true };
}
