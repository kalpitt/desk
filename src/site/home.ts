// Home page: "Drop a file on the desk." Shows which tools can open the dropped file.
// The file is only sniffed (first bytes read locally); nothing is sent anywhere.
import { sniff, SNIFF_BYTES } from '../shell/sniff.ts';
import { copy } from './copy.ts';

const zone = document.querySelector<HTMLElement>('[data-home-drop]');
const input = document.querySelector<HTMLInputElement>('[data-home-input]');
const status = document.querySelector<HTMLElement>('[data-home-status]');
const cards = Array.from(document.querySelectorAll<HTMLElement>('.card[data-accepts]'));

async function pick(file: File | undefined) {
  if (!file || !status) return;
  const kind = sniff(new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer()));
  let shown = 0;
  for (const c of cards) {
    const accepts = (c.dataset.accepts ?? '').split(' ');
    // A tool that takes any file (Create ZIP) is always shown, but alone it does not count as "a tool can open this".
    const match = kind !== 'unknown' && accepts.includes(kind);
    c.hidden = !match && !accepts.includes('any');
    if (match) shown++;
  }
  if (kind === 'unknown' || shown === 0) {
    for (const c of cards) c.hidden = false;
    status.textContent = copy.homeNoMatch;
  } else {
    status.textContent = copy.homeMatch(kind);
  }
}

if (zone && input) {
  input.addEventListener('change', () => void pick(input.files?.[0]));
  zone.addEventListener('dragover', (e) => e.preventDefault());
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    void pick(e.dataTransfer?.files[0]);
  });
}
