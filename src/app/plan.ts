/** What the service worker saves, written by scripts/apps.ts at build time. All paths start with "/". */
export interface OfflinePlan {
  /** Changes whenever any saved file changes, so a new build gets a fresh cache. */
  version: string;
  /** Files every app needs: styles, fonts, the offline page. */
  shared: string[];
  /** Per app ("desk" or a tool's slug): its pages, scripts, workers and the files they load. */
  apps: Record<string, string[]>;
  /** Shown when a page is not saved and there is no internet. */
  offlinePage: string;
}
