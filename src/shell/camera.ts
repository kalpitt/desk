// "Use the camera" for tools that read something from a picture (QR code scanner, FileInput.camera).
// Frames go from the camera to the tool's own worker, one at a time, a few times a second. Nothing is recorded or
// kept: the first frame in which the worker finds what it looks for becomes the chosen file, and the camera stops.
// It also stops when the page is hidden, when the user presses Stop, and after two minutes.
import type { ErrorCode, ToMain, ToWorker } from './types.ts';
import { workerScriptUrl } from './trusted.ts';

export interface CameraText {
  starting: string;
  looking: string;
  tapToStart: string;
  found: string;
}

/** Longest side of a frame sent to the worker. Plenty for a QR code, and small enough to check several times a second. */
const FRAME_PX = 1280;
const PAUSE_MS = 200;
const FRAME_TIMEOUT_MS = 10_000;
const MAX_MS = 120_000;
/** Frames in a row the worker could not look at before the camera stops with an error, instead of looking forever. */
const MAX_FAILED_FRAMES = 5;

export interface Camera {
  start(): Promise<void>;
  stop(): void;
}

export function cameraAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';
}

export function mountCamera(
  box: HTMLElement,
  workerUrl: string,
  text: CameraText,
  say: (text: string) => void,
  onFound: (file: File) => void,
  onError: (code: ErrorCode) => void,
): Camera {
  const video = box.querySelector<HTMLVideoElement>('[data-camera-video]')!;
  const status = box.querySelector<HTMLElement>('[data-camera-status]')!;
  const stopBtn = box.querySelector<HTMLButtonElement>('[data-camera-stop]')!;
  const playBtn = box.querySelector<HTMLButtonElement>('[data-camera-play]')!;
  const canvas = document.createElement('canvas');
  let stream: MediaStream | null = null;
  let worker: Worker | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let session = 0;
  let startedAt = 0;
  let failedFrames = 0;

  const show = (t: string) => {
    status.textContent = t;
    say(t);
  };

  const stop = () => {
    session++;
    clearTimeout(timer);
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    video.srcObject = null;
    worker?.terminate();
    worker = null;
    playBtn.hidden = true;
    box.hidden = true;
  };

  /** Asks the worker about one frame. True when it found what it looks for. */
  const check = (frame: ImageData): Promise<boolean | 'failed'> =>
    new Promise((resolve) => {
      const w = worker;
      if (!w) return resolve(false);
      const t = setTimeout(() => resolve(false), FRAME_TIMEOUT_MS);
      w.onmessage = (e: MessageEvent<ToMain>) => {
        if (e.data?.type !== 'frame-done') return;
        clearTimeout(t);
        resolve(e.data.failed === true ? 'failed' : e.data.found === true);
      };
      const msg: ToWorker = { type: 'frame', frame };
      w.postMessage(msg, [frame.data.buffer]);
    });

  const tick = async (mine: number) => {
    if (mine !== session) return;
    if (Date.now() - startedAt > MAX_MS) return stop();
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (w > 0 && h > 0) {
      const scale = Math.min(1, FRAME_PX / Math.max(w, h));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const found = await check(ctx.getImageData(0, 0, canvas.width, canvas.height));
        if (mine !== session) return;
        failedFrames = found === 'failed' ? failedFrames + 1 : 0;
        if (failedFrames >= MAX_FAILED_FRAMES) {
          stop();
          onError('failed');
          return;
        }
        if (found === true) {
          show(text.found);
          // The frame on the canvas is the one that was read: it becomes the chosen picture.
          const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
          canvas.width = canvas.height = 0;
          stop();
          if (blob) onFound(new File([blob], 'camera.png', { type: 'image/png' }));
          return;
        }
      }
    }
    timer = setTimeout(() => void tick(mine), PAUSE_MS);
  };

  const begin = async (mine: number) => {
    try {
      await video.play();
    } catch {
      // Browsers can refuse to play until the page is tapped again (the permission prompt may have taken a while).
      playBtn.hidden = false;
      show(text.tapToStart);
      return;
    }
    if (mine !== session) return;
    playBtn.hidden = true;
    show(text.looking);
    startedAt = Date.now();
    failedFrames = 0;
    void tick(mine);
  };

  const start = async () => {
    if (stream) return;
    const mine = ++session;
    box.hidden = false;
    show(text.starting);
    let got: MediaStream;
    try {
      got = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
    } catch (err) {
      if (mine !== session) return;
      stop();
      const name = (err as { name?: unknown } | null)?.name;
      onError(name === 'NotAllowedError' || name === 'SecurityError' ? 'camera-blocked' : 'no-camera');
      return;
    }
    if (mine !== session) {
      for (const track of got.getTracks()) track.stop();
      return;
    }
    stream = got;
    try {
      worker = new Worker(workerScriptUrl(workerUrl), { type: 'module', name: 'desk-camera' });
      // A worker that fails to load would otherwise answer nothing and the camera would look forever.
      worker.onerror = () => {
        if (mine !== session) return;
        stop();
        onError('failed');
      };
    } catch {
      stop();
      onError('failed');
      return;
    }
    video.srcObject = got;
    await begin(mine);
  };

  stopBtn.addEventListener('click', () => {
    stop();
    say('');
  });
  playBtn.addEventListener('click', () => void begin(session));
  // A hidden page must not keep the camera on.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && stream) stop();
  });
  return { start, stop };
}
