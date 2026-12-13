// Home page: "Drop a file on the desk." Shows which tools can open the dropped files, and hands the files to the tool
// the user picks, so they never choose them twice (src/shell/handoff.ts). Files are only sniffed here (first bytes
// read locally) and, on a tool click, kept in this browser's storage until that tool page takes them.
import { HANDOFF_HASH, leaveFiles, sweepFiles } from '../shell/handoff.ts';
import { sniff, SNIFF_BYTES } from '../shell/sniff.ts';
import { copy } from './copy.ts';

const zone = document.querySelector<HTMLElement>('[data-home-drop]');
const input = document.querySelector<HTMLInputElement>('[data-home-input]');
const status = document.querySelector<HTMLElement>('[data-home-status]');
const cards = Array.from(document.querySelectorAll<HTMLElement>('.card[data-accepts]'));

/** The files the user chose on this page, waiting for a tool. */
let chosen: File[] = [];
/** Kinds of the chosen files, as sniffed. */
let kinds: Set<string> = new Set();
let opening = false;

function acceptsOf(card: HTMLElement): string[] {
  return (card.dataset.accepts ?? '').split(' ');
}

/** The tool on this card can open every chosen file at once. */
function canOpen(card: HTMLElement): boolean {
  const accepts = acceptsOf(card);
  if (chosen.length > 1 && card.dataset.multiple === undefined) return false;
  return [...kinds].every((k) => k !== 'unknown' && accepts.includes(k));
}

/** The tool on this card takes files at all, so it is worth handing them over (generators take none). */
function takesFiles(card: HTMLElement): boolean {
  const accepts = acceptsOf(card);
  if (accepts.includes('none')) return false;
  // A text tool without a file option only takes one text file, into its box.
  if (accepts.length === 1 && accepts[0] === 'text') return chosen.length === 1 && kinds.has('text');
  return true;
}

async function pick(list: FileList | readonly File[] | null | undefined) {
  if (!list || list.length === 0 || !status) return;
  const files = Array.from(list);
  const sniffed = await Promise.all(files.map(async (f) => sniff(new Uint8Array(await f.slice(0, SNIFF_BYTES).arrayBuffer()))));
  chosen = files;
  kinds = new Set(sniffed);
  let shown = 0;
  for (const c of cards) {
    // A tool that takes any file (Create ZIP) is always shown, but alone it does not count as "a tool can open this".
    const match = canOpen(c);
    const any = acceptsOf(c).includes('any') && (chosen.length === 1 || c.dataset.multiple !== undefined);
    c.hidden = !match && !any;
    if (match) shown++;
  }
  const single = files.length === 1 ? sniffed[0] : undefined;
  if (shown === 0) {
    for (const c of cards) c.hidden = false;
    status.textContent = files.length === 1 ? copy.homeNoMatch : copy.homeNoMatchMany;
  } else {
    status.textContent = single && single !== 'unknown' ? copy.homeMatch(single) : copy.homeMatchMany(files.length);
  }
}

// A plain click on a tool card with files chosen opens the tool with them. A click with a modifier key or the middle
// button opens a new tab as usual, without the files: only one page should take them.
for (const card of cards) {
  const link = card.querySelector<HTMLAnchorElement>('a');
  link?.addEventListener('click', (e) => {
    if (chosen.length === 0 || !takesFiles(card)) return;
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (opening) return;
    opening = true;
    const name = card.querySelector('.card-name')?.textContent ?? '';
    if (status) status.textContent = copy.homeOpening(name);
    const slug = new URL(link.href).pathname.slice(1);
    // Whether or not the browser stored them, the tool page is told to look: if they are missing it says so.
    void leaveFiles(slug, chosen).finally(() => location.assign(`${link.pathname}${HANDOFF_HASH}`));
  });
}

if (zone && input) {
  input.addEventListener('change', () => void pick(input.files));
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
  if (chosen.length > 0) void pick(chosen);
});

void sweepFiles();
