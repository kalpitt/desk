// Home page: "Drop a file on the desk." The chosen files appear on a file card: a short reading moment (the pencil
// line round the card, as on the wait screen), then what Desk found (name, type, size) and the tools that can open
// them, the most likely one first. Picking a tool hands the files over, so they are never chosen twice
// (src/shell/handoff.ts). Files are only sniffed here (first bytes read locally) and, on a tool click, kept in this
// browser's storage until that tool page takes them.
// CSP and Trusted Types: the card is built with createElement and textContent only.
import { HANDOFF_HASH, leaveFiles, sweepFiles } from '../shell/handoff.ts';
import { formatBytes } from '../shell/format.ts';
import { readHeader } from '../shell/image-header.ts';
import { sniff, SNIFF_BYTES } from '../shell/sniff.ts';
import { copy, KIND_LABEL } from './copy.ts';
import { kindCounts, offer, pdfVersion, takesFiles, type Kind, type ToolCard } from './home-match.ts';
import { prepare, search } from './home-search.ts';

/** The reading moment lasts at least this long, so the change is seen. Skipped with reduced motion. */
const READ_MS = 700;
/** Suggestions shown before "Show all". */
const SHOWN = 4;
/** Files listed by name on a card for several files. */
const LISTED = 5;
/** Search results shown before "Show all". */
const FOUND = 6;
/** Enough of an image to find its size in the header. */
const IMAGE_HEAD = 512 * 1024;

const $ = <T extends Element>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);

const zone = $<HTMLElement>('[data-home-drop]');
const input = $<HTMLInputElement>('[data-home-input]');
const status = $<HTMLElement>('[data-home-status]');
const card = $<HTMLElement>('[data-home-card]');
const cards = Array.from(document.querySelectorAll<HTMLElement>('.card[data-accepts]'));

interface Tool extends ToolCard {
  name: string;
  lead: string;
  href: string;
  category: string;
}

const tools: Tool[] = cards.map((c) => {
  const a = c.querySelector('a');
  return {
    slug: new URL(a?.href ?? location.href).pathname.slice(1),
    accepts: (c.dataset.accepts ?? '').split(' '),
    multiple: c.dataset.multiple !== undefined,
    name: c.querySelector('.card-name')?.textContent ?? '',
    lead: c.querySelector('.card-lead')?.textContent ?? '',
    href: a?.getAttribute('href') ?? '/',
    category: c.closest('.category')?.querySelector('h3')?.textContent ?? '',
  };
});

/** The files the user chose on this page, waiting for a tool. */
let chosen: File[] = [];
/** Kinds of the chosen files, as sniffed, in the same order. */
let chosenKinds: Kind[] = [];
let opening = false;
/** Each pick gets a number, so a slow earlier pick cannot overwrite a later one. */
let generation = 0;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** "PDF 1.7 · 2.4 MB", "JPG · 4032 × 3024 px · 2.1 MB", "Unknown type · 12 KB". */
async function describe(file: File, kind: Kind, head: Uint8Array): Promise<string> {
  const parts: string[] = [];
  if (kind === 'unknown') parts.push(copy.homeKindUnknown);
  else if (kind === 'pdf') parts.push(['PDF', pdfVersion(head)].filter(Boolean).join(' '));
  else parts.push(kind === 'text' ? 'Text' : KIND_LABEL[kind]);
  if (kind === 'jpeg' || kind === 'png' || kind === 'webp') {
    try {
      const h = readHeader(await file.slice(0, IMAGE_HEAD).arrayBuffer(), 0);
      parts.push(`${h.width} × ${h.height} px`);
    } catch {
      // A size not found in the first part of the file is left out, not guessed.
    }
  }
  parts.push(formatBytes(file.size));
  return parts.join(' · ');
}

function show(...nodes: (HTMLElement | null)[]) {
  for (const n of nodes) if (n) n.hidden = false;
}

function row(t: Tool, main: boolean): HTMLLIElement {
  const li = el('li', main ? 'open-item open-item-main' : 'open-item');
  const a = el('a', 'open-row');
  a.href = t.href;
  a.append(el('span', 'open-name', t.name), el('span', 'open-lead', t.lead));
  const arrow = el('span', 'open-arrow', '→');
  arrow.setAttribute('aria-hidden', 'true');
  a.append(arrow);
  a.addEventListener('click', (e) => openWith(e, t));
  li.append(a);
  return li;
}

async function pick(list: FileList | readonly File[] | null | undefined, instant = false) {
  if (!list || list.length === 0 || !card || !zone) return;
  const files = Array.from(list);
  const mine = ++generation;
  opening = false;

  const name = $<HTMLElement>('[data-card-name]', card);
  const tag = $<HTMLElement>('[data-card-tag]', card);
  const meta = $<HTMLElement>('[data-card-meta]', card);
  const fileList = $<HTMLUListElement>('[data-card-files]', card);
  const note = $<HTMLElement>('[data-card-note]', card);
  const label = $<HTMLElement>('[data-card-label]', card);
  const list2 = $<HTMLUListElement>('[data-card-tools]', card);
  const all = $<HTMLButtonElement>('[data-card-all]', card);
  const another = $<HTMLButtonElement>('[data-card-another]', card);

  // The reading moment: the card replaces the drop area at once, with the name, while the files are checked.
  const many = files.length > 1;
  if (name) name.textContent = many ? copy.homeManyTitle(files.length) : files[0]!.name;
  if (tag) tag.textContent = '';
  if (meta) meta.textContent = '';
  if (fileList) fileList.replaceChildren();
  if (another) another.textContent = many ? copy.homeChangeMany : copy.homeChange;
  card.dataset.state = instant || reduced() ? 'ready' : 'reading';
  zone.hidden = true;
  card.hidden = false;
  name?.focus({ preventScroll: true });
  card.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });

  const started = performance.now();
  const heads = await Promise.all(files.map(async (f) => new Uint8Array(await f.slice(0, SNIFF_BYTES).arrayBuffer())));
  const kinds = heads.map((h) => sniff(h));
  const metas = await Promise.all(files.map((f, i) => describe(f, kinds[i]!, heads[i]!)));
  if (!instant && !reduced()) await wait(Math.max(0, READ_MS - (performance.now() - started)));
  if (mine !== generation) return;

  chosen = files;
  chosenKinds = kinds;
  const kindSet = new Set(kinds);
  const counts = kindCounts(kinds);
  const single = counts.length === 1 ? counts[0]![0] : null;

  // What was found.
  if (tag) {
    if (!many) tag.textContent = single && single !== 'unknown' ? copy.homeTag(single) : copy.homeTagUnknown;
    else if (single && single !== 'unknown') tag.textContent = copy.homeTagMany(files.length, single);
    else tag.textContent = copy.homeMixed(counts.map(([k, n]) => `${n} ${k === 'unknown' ? copy.homeKindUnknown.toLowerCase() : k === 'text' ? 'text' : KIND_LABEL[k]}`).join(', '));
  }
  if (meta) meta.textContent = many ? copy.homeSizeAll(files.reduce((s, f) => s + f.size, 0)) : metas[0]!;
  if (fileList) {
    fileList.hidden = !many;
    if (many) {
      files.slice(0, LISTED).forEach((f, i) => {
        const li = el('li', 'file-card-file');
        li.append(el('span', 'file-card-file-name', f.name), el('span', 'file-card-file-meta', metas[i]!));
        fileList.append(li);
      });
      if (files.length > LISTED) fileList.append(el('li', 'file-card-file file-card-file-more', copy.homeMore(files.length - LISTED)));
    }
  }

  // The tools that can open them, the most likely first.
  const found = offer(tools, kindSet, files.length);
  const bySlug = new Map(tools.map((t) => [t.slug, t]));
  const matches = found.match.map((s) => bySlug.get(s)!);
  const anyTools = found.any.map((s) => bySlug.get(s)!);
  const noMatch = matches.length === 0;
  if (note) {
    note.hidden = !noMatch;
    note.textContent = noMatch ? (many ? copy.homeNoToolMany : copy.homeNoTool) : '';
  }
  if (label) label.textContent = noMatch ? copy.homeAlsoAny : copy.homeOpenWith;
  // Files no tool opens get a red tag, like a rejected form.
  if (tag) tag.dataset.unknown = String(noMatch);
  const ordered = noMatch ? anyTools : matches;
  const shownCount = noMatch ? ordered.length : Math.min(SHOWN, matches.length);
  list2?.replaceChildren(...ordered.map((t, i) => {
    const li = row(t, i === 0 && !noMatch);
    li.hidden = i >= shownCount;
    return li;
  }));
  if (all) {
    all.hidden = ordered.length <= shownCount;
    all.setAttribute('aria-expanded', 'false');
    all.textContent = copy.homeShowAll(ordered.length, single && single !== 'unknown' ? single : null, many);
    all.onclick = () => {
      const open = all.getAttribute('aria-expanded') !== 'true';
      list2?.querySelectorAll<HTMLElement>('li').forEach((li, i) => (li.hidden = !open && i >= shownCount));
      all.setAttribute('aria-expanded', String(open));
      all.textContent = open ? copy.homeShowFewer : copy.homeShowAll(ordered.length, single && single !== 'unknown' ? single : null, many);
    };
  }
  show(label, list2);
  card.dataset.state = 'ready';
  if (status) status.textContent = copy.homeReady(many ? copy.homeManyTitle(files.length) : files[0]!.name, many, matches.length);
}

function reset() {
  generation++;
  chosen = [];
  chosenKinds = [];
  if (card) card.hidden = true;
  if (zone) zone.hidden = false;
  if (status) status.textContent = '';
}

/** Opens a tool with the chosen files. A click with a modifier key or the middle button opens a new tab as usual,
 *  without the files: only one page should take them. */
function openWith(e: MouseEvent, t: Tool) {
  const kinds = new Set(chosenKinds);
  // Any tool that takes files gets them, even one that cannot open them: it says why as soon as it opens.
  if (chosen.length === 0 || !takesFiles(t, kinds, chosen.length)) return;
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (opening) return;
  opening = true;
  if (status) status.textContent = copy.homeOpening(t.name);
  // Whether or not the browser stored them, the tool page is told to look: if they are missing it says so.
  void leaveFiles(t.slug, chosen).finally(() => location.assign(`${t.href}${HANDOFF_HASH}`));
}

// A tool card in the directory, clicked with files chosen, also opens the tool with them.
cards.forEach((c, i) => c.querySelector('a')?.addEventListener('click', (e) => openWith(e, tools[i]!)));

if (zone && input) {
  input.addEventListener('change', () => {
    void pick(input.files);
  });
  $<HTMLButtonElement>('[data-card-another]', card ?? document)?.addEventListener('click', () => {
    reset();
    input.value = '';
    input.click();
    zone.querySelector<HTMLElement>('label')?.focus();
  });
  // A file dropped anywhere on the page counts, instead of making the browser open it in place of Desk.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    void pick(e.dataTransfer?.files);
  });
}

// Back from a tool page (back/forward cache): the files are still here, ready for another tool.
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  opening = false;
  if (chosen.length > 0) void pick(chosen, true);
});

// Find a tool: the list under the box changes as you type. Enter opens the first match; the arrow keys move
// between the box and the matches. Nothing typed here leaves the page.
const find = $<HTMLInputElement>('[data-find]');
const findResults = $<HTMLUListElement>('[data-find-results]');
const findNote = $<HTMLElement>('[data-find-note]');
const findAll = $<HTMLButtonElement>('[data-find-all]');
const findStatus = $<HTMLElement>('[data-find-status]');
const popular = $<HTMLElement>('[data-popular]');
const searchable = prepare(tools);
const bySlugAll = new Map(tools.map((t) => [t.slug, t]));
let announce: ReturnType<typeof setTimeout> | undefined;

function runFind() {
  if (!find || !findResults) return;
  const query = find.value.trim();
  const found = query ? search(searchable, query, Array.from(document.querySelectorAll('[data-popular] a'), (a) => a.getAttribute('href')?.slice(1) ?? '')) : { slugs: [], gap: null, partial: false };
  const list = found.slugs.map((s) => bySlugAll.get(s)!);
  findResults.replaceChildren(
    ...list.map((t, i) => {
      const li = row(t, i === 0 && !found.partial);
      li.hidden = i >= FOUND;
      return li;
    }),
  );
  findResults.hidden = list.length === 0;
  if (findAll) {
    findAll.hidden = list.length <= FOUND;
    findAll.textContent = copy.findShowAll(list.length);
  }
  let note = '';
  if (query) {
    if (found.gap) note = copy.findGap[found.gap];
    else if (list.length === 0) note = copy.findNone(query);
    else if (found.partial) note = copy.findPartial;
  }
  if (findNote) {
    findNote.textContent = note;
    findNote.hidden = note === '';
  }
  if (popular) popular.hidden = query !== '';
  // Said once typing pauses, so a screen reader is not interrupted at every letter.
  clearTimeout(announce);
  announce = setTimeout(() => {
    if (findStatus) findStatus.textContent = query ? [list.length > 0 ? copy.findCount(list.length) : '', note].filter(Boolean).join(' ') : '';
  }, 500);
}

function resultLinks(): HTMLAnchorElement[] {
  return Array.from(findResults?.querySelectorAll<HTMLAnchorElement>('li:not([hidden]) a') ?? []);
}

if (find && findResults) {
  find.addEventListener('input', runFind);
  find.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      resultLinks()[0]?.click();
    } else if (e.key === 'ArrowDown') {
      const first = resultLinks()[0];
      if (first) {
        e.preventDefault();
        first.focus();
      }
    } else if (e.key === 'Escape' && find.value !== '') {
      e.preventDefault();
      find.value = '';
      runFind();
    }
  });
  findResults.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Escape') return;
    const links = resultLinks();
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (at < 0) return;
    e.preventDefault();
    if (e.key === 'Escape') find.focus();
    else if (e.key === 'ArrowDown') links[Math.min(at + 1, links.length - 1)]?.focus();
    else if (at === 0) find.focus();
    else links[at - 1]?.focus();
  });
  findAll?.addEventListener('click', () => {
    const first = findResults.querySelectorAll<HTMLElement>('li[hidden]')[0];
    findResults.querySelectorAll<HTMLElement>('li').forEach((li) => (li.hidden = false));
    findAll.hidden = true;
    first?.querySelector('a')?.focus();
  });
  // Back from a tool: the browser may have kept what was typed.
  if (find.value) runFind();
  window.addEventListener('pageshow', () => {
    if (find.value) runFind();
  });
}

void sweepFiles();
