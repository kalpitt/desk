// "Open with": an installed tool app opens files from the computer's own menus (right-click a PDF, Open with,
// Merge PDF). The manifest lists the file types (file_handlers, src/site/apps.ts); the browser asks the user once
// before an app may open files this way, then hands the files to the page through window.launchQueue.
// Chrome and Edge on Windows, macOS, Linux and ChromeOS only. Elsewhere there is no launchQueue and nothing happens.

interface FileHandleLike {
  kind: string;
  getFile(): Promise<File>;
}
interface LaunchParamsLike {
  readonly files?: readonly FileHandleLike[];
}
interface LaunchQueueLike {
  setConsumer(consumer: (params: LaunchParamsLike) => void): void;
}

/** Calls `use` with the files of each launch: the first, and any later one into the same window. */
export function onLaunchFiles(use: (files: File[]) => void): void {
  const queue = (globalThis as { launchQueue?: LaunchQueueLike }).launchQueue;
  if (!queue) return;
  queue.setConsumer((params) => {
    const handles = (params.files ?? []).filter((h) => h.kind === 'file');
    if (handles.length === 0) return;
    // A file that cannot be read (moved, deleted) is left out; the rest still open.
    void Promise.allSettled(handles.map((h) => h.getFile())).then((results) => {
      const files = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      if (files.length > 0) use(files);
    });
  });
}
