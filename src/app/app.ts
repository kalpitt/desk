// Installable apps on the page (docs/ARCHITECTURE.md, "Apps"). Loaded on every page.
// - In an installed app (or right after installing one), it starts the service worker and asks it to save this
//   page's app (a tool, or the Desk home), so the app opens without internet next time.
// - On a tool page, after the tool has been used once, it offers to install the tool: the browser's own install
//   prompt where there is one, or a line saying how to add it on iPhone, iPad and Safari on a Mac.
import { copy } from '../site/copy.ts';
import { serviceWorkerUrl } from '../shell/trusted.ts';

/** The browser's install prompt (Chrome, Edge, Samsung Internet). Not in TypeScript's DOM types. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Set on every page that belongs to an app: "desk" for the home and category pages, else the tool's slug. */
const app = document.querySelector<HTMLMetaElement>('meta[name="desk-app"]')?.content ?? '';

function standalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Starts the service worker and has it save this page's app. Resolves to whether it was saved. */
export async function saveForOffline(name: string): Promise<boolean> {
  if (!name || !('serviceWorker' in navigator)) return false;
  try {
    await navigator.serviceWorker.register(serviceWorkerUrl(), { scope: '/', type: 'classic', updateViaCache: 'none' });
    const reg = await navigator.serviceWorker.ready;
    const worker = reg.active;
    if (!worker) return false;
    return await new Promise<boolean>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (e: MessageEvent<{ ok?: boolean }>) => resolve(e.data?.ok === true);
      worker.postMessage({ type: 'save', app: name }, [channel.port2]);
    });
  } catch {
    // Private windows and some settings block service workers. The app still works with internet.
    return false;
  }
}

/** iPhone and iPad (any browser there is Safari underneath), and Safari on a Mac: no install prompt, a menu instead. */
function manualInstall(): 'ios' | 'mac-safari' | null {
  const ua = navigator.userAgent;
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return 'ios';
  if (/Macintosh/.test(ua) && /Version\/[\d.]+ Safari\//.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)) return 'mac-safari';
  return null;
}

function mountInstall(root: HTMLElement): void {
  const button = root.querySelector<HTMLButtonElement>('[data-install-button]');
  const note = root.querySelector<HTMLElement>('[data-install-note]');
  const name = root.dataset.installName ?? '';
  if (!button || !note) return;
  let prompt: InstallPromptEvent | null = null;
  let used = false;

  const update = () => {
    const manual = manualInstall();
    const can = !standalone() && used && (prompt !== null || manual !== null);
    root.hidden = !can;
    if (!can) return;
    button.hidden = prompt === null;
    note.textContent = prompt ? copy.installNote : manual === 'ios' ? copy.installIos(name) : copy.installMacSafari(name);
  };

  addEventListener('beforeinstallprompt', (e) => {
    // Keep the browser's own banner away; the button below offers it once the tool has been used.
    e.preventDefault();
    prompt = e as InstallPromptEvent;
    update();
  });
  addEventListener('appinstalled', () => {
    prompt = null;
    root.hidden = true;
  });
  document.addEventListener('desk:used', () => {
    used = true;
    update();
  });
  button.addEventListener('click', () => {
    const p = prompt;
    if (!p) return;
    prompt = null;
    void p.prompt().then(() => p.userChoice).finally(update);
  });
}

if (app) {
  if (standalone()) void saveForOffline(app);
  // Installed from this page, with our button or the browser's own menu: save it now, while there is internet.
  addEventListener('appinstalled', () => void saveForOffline(app));
}
const installRoot = document.querySelector<HTMLElement>('[data-install]');
if (installRoot && app && app !== 'desk') mountInstall(installRoot);
