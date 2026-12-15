// Installable apps on the page (docs/ARCHITECTURE.md, "Apps"). Loaded on every page.
// - In an installed app (or right after installing one), it starts the service worker and asks it to save this
//   page's app (a tool, or the Desk home), so the app opens without internet next time. On a tool page in a
//   browser tab it saves that tool quietly too, so the tool keeps working if the connection drops.
//   The first time an app is saved it says so ("now works without internet"), and it says so if saving failed.
// - On a tool page, after the tool has worked once, it offers to install the tool in a sheet: the browser's own
//   install prompt where there is one, the steps on iPhone, iPad and Safari on a Mac, and "open this in your
//   browser" inside apps such as Instagram. "Not now" keeps it away for that tool for 30 days (localStorage).
// - It counts each app once per device when it is installed, or first opened as an app (iPhone and iPad never
//   say when one is installed): it sends only the app's name to /api/installed (src/worker/index.ts) and keeps a
//   note in localStorage so the same device is not counted again.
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

/** What saving an app for use without internet came to. */
export interface SaveResult {
  /** No service worker here (some private windows and settings): nothing was tried. */
  readonly tried: boolean;
  readonly ok: boolean;
  /** Saved on this device for the first time. */
  readonly fresh: boolean;
}

/** Starts the service worker and has it save this page's app. */
export async function saveForOffline(name: string): Promise<SaveResult> {
  if (!name || !('serviceWorker' in navigator)) return { tried: false, ok: false, fresh: false };
  try {
    await navigator.serviceWorker.register(serviceWorkerUrl(), { scope: '/', type: 'classic', updateViaCache: 'none' });
    const reg = await navigator.serviceWorker.ready;
    const worker = reg.active;
    if (!worker) return { tried: true, ok: false, fresh: false };
    return await new Promise<SaveResult>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (e: MessageEvent<{ ok?: boolean; fresh?: boolean }>) =>
        resolve({ tried: true, ok: e.data?.ok === true, fresh: e.data?.ok === true && e.data.fresh === true });
      worker.postMessage({ type: 'save', app: name }, [channel.port2]);
    });
  } catch {
    // Private windows and some settings block service workers. The app still works with internet.
    return { tried: false, ok: false, fresh: false };
  }
}

/** A short line at the bottom of the screen, read out by screen readers, that goes away by itself. */
function toast(text: string): void {
  const el = document.createElement('p');
  el.className = 'app-toast';
  el.setAttribute('role', 'status');
  el.dataset.appToast = '';
  document.body.append(el);
  // Filled after it is in the page, so screen readers announce it.
  requestAnimationFrame(() => {
    el.textContent = text;
  });
  setTimeout(() => el.remove(), 8000);
}

/** Saves the app and says so: right after installing, else only the first time it is saved; and when it failed. */
async function saveAndTell(name: string, always: boolean): Promise<void> {
  const result = await saveForOffline(name);
  if (result.ok && (always || result.fresh)) {
    const tool = document.querySelector<HTMLElement>('[data-install]')?.dataset.installName;
    toast(name === 'desk' || !tool ? copy.offlineReadyDesk : copy.offlineReady(tool));
  } else if (result.tried && !result.ok) {
    toast(copy.offlineSaveFailed);
  }
}

type Way = 'prompt' | 'ios' | 'mac-safari' | 'in-app';

/**
 * The app whose built-in browser this is (Instagram, Facebook, LinkedIn), or null. Those browsers cannot install
 * apps or keep a site, so the offer only says how to leave them.
 */
function inAppBrowser(): string | null {
  const ua = navigator.userAgent;
  if (/Instagram/.test(ua)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'Facebook';
  if (/LinkedInApp/.test(ua)) return 'LinkedIn';
  return null;
}

/** The browser to leave an in-app browser for: Safari on iPhone and iPad, Chrome elsewhere. */
const outsideBrowser = (): string => (/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'Safari' : 'Chrome');

/** iPhone and iPad (any browser there is Safari underneath), and Safari on a Mac: no install prompt, a menu instead. */
function manualInstall(): 'ios' | 'mac-safari' | null {
  const ua = navigator.userAgent;
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return 'ios';
  if (/Macintosh/.test(ua) && /Version\/[\d.]+ Safari\//.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)) return 'mac-safari';
  return null;
}

/** "Not now" keeps the offer away for this tool on this device for 30 days. */
const LATER_MS = 30 * 24 * 60 * 60 * 1000;
const laterKey = (tool: string) => `desk-install-later:${tool}`;

function laterUntil(tool: string): number {
  try {
    return Number(localStorage.getItem(laterKey(tool))) || 0;
  } catch {
    return 0;
  }
}

function rememberLater(tool: string): void {
  try {
    localStorage.setItem(laterKey(tool), String(Date.now() + LATER_MS));
  } catch {
    // Storage is blocked: the offer comes back on the next visit, nothing worse.
  }
}

function mountInstall(root: HTMLElement, tool: string): void {
  const button = root.querySelector<HTMLButtonElement>('[data-install-button]');
  const lead = root.querySelector<HTMLElement>('[data-install-lead]');
  const foot = root.querySelector<HTMLElement>('[data-install-foot]');
  if (!button || !lead || !foot) return;
  const name = root.dataset.installName ?? '';
  let prompt: InstallPromptEvent | null = null;
  let used = false;
  let closed = false;

  // The browser's own prompt wins where there is one; only then the steps for Safari's menus.
  const way = (): Way | null => (inAppBrowser() !== null ? 'in-app' : prompt ? 'prompt' : manualInstall());

  const show = (open: boolean) => {
    root.hidden = !open;
    document.documentElement.classList.toggle('install-open', open);
  };

  const update = () => {
    const w = way();
    const open = w !== null && used && !closed && !standalone() && laterUntil(tool) < Date.now();
    show(open);
    if (!open) return;
    for (const el of root.querySelectorAll<HTMLElement>('[data-install-way]')) el.hidden = el.dataset.installWay !== w;
    button.hidden = w !== 'prompt';
    const browser = outsideBrowser();
    lead.textContent =
      w === 'ios' ? copy.installIosLead : w === 'mac-safari' ? copy.installMacLead : w === 'in-app' ? copy.installInAppLead(inAppBrowser(), browser) : copy.installLead;
    foot.hidden = w === 'prompt' || w === 'in-app';
    foot.textContent = w === 'ios' || w === 'mac-safari' ? copy.installManualNote(name) : '';
  };

  const later = () => {
    rememberLater(tool);
    closed = true;
    update();
  };

  addEventListener('beforeinstallprompt', (e) => {
    // Keep the browser's own banner away; the sheet offers it once the tool has been used.
    e.preventDefault();
    prompt = e as InstallPromptEvent;
    update();
  });
  addEventListener('appinstalled', () => {
    prompt = null;
    closed = true;
    update();
  });
  document.addEventListener('desk:used', () => {
    used = true;
    update();
  });
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-install-later]')) b.addEventListener('click', later);
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') later();
  });
  button.addEventListener('click', () => {
    const p = prompt;
    if (!p) return;
    prompt = null;
    void p
      .prompt()
      .then(() => p.userChoice)
      .then((choice) => {
        // Declined in the browser's own box: the same as Not now.
        if (choice.outcome === 'dismissed') rememberLater(tool);
        closed = true;
      })
      .catch(() => undefined)
      .finally(update);
  });
}

/**
 * On a tool page in a browser tab, saves that tool on the device once the page has loaded (pages, code and fonts,
 * never the user's files), so the tool keeps working if the connection drops, even after a reload. Skipped when
 * the browser asks to save data or the connection is very slow. Quiet: nothing is shown.
 */
function saveQuietly(tool: string): void {
  const conn = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData === true || /2g/.test(conn?.effectiveType ?? '')) return;
  const go = () => {
    if (navigator.onLine) void saveForOffline(tool);
  };
  const idle = (cb: () => void) => {
    const ric = (window as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(cb, { timeout: 4000 });
    else setTimeout(cb, 1500);
  };
  if (document.readyState === 'complete') idle(go);
  else addEventListener('load', () => idle(go), { once: true });
}

const COUNTED_KEY = 'desk-counted-';

/** Counts this app as installed, once per device. Only the app's name is sent. */
export function countInstall(name: string): void {
  if (!navigator.onLine || typeof navigator.sendBeacon !== 'function') return;
  try {
    if (localStorage.getItem(COUNTED_KEY + name)) return;
    localStorage.setItem(COUNTED_KEY + name, '1');
  } catch {
    // Storage refused (some private windows): skip, so the same device is never counted on every launch.
    return;
  }
  navigator.sendBeacon('/api/installed', name);
}

if (app) {
  if (standalone()) {
    countInstall(app);
    void saveAndTell(app, false);
  }
  else if (app !== 'desk') saveQuietly(app);
  // Installed from this page, with our button or the browser's own menu: save it now, while there is internet,
  // and say so even if the tab had saved it already.
  addEventListener('appinstalled', () => {
    countInstall(app);
    void saveAndTell(app, true);
  });
}
const installRoot = document.querySelector<HTMLElement>('[data-install]');
if (installRoot && app && app !== 'desk') mountInstall(installRoot, app);
