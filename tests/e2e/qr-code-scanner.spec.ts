import { expect, test } from '@playwright/test';
import { makeGrid, toPng } from '../../src/tools/qr-code-generator/qr.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// QR code scanner in a real browser: codes made by the generator are read back exactly; links are shown, not opened.

const qrPng = (text: string) => Buffer.from(toPng(makeGrid(text, 'M'), 8));

test('reads codes from pictures, names a link without opening it, and says when there is none', async ({ page, context }) => {
  const w = await watch(page);
  await page.goto('/qr-code-scanner');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-file-input]').setInputFiles([
    { name: 'menu.png', mimeType: 'image/png', buffer: qrPng('https://example.com/menu?table=4') },
    { name: 'note.png', mimeType: 'image/png', buffer: qrPng('श्री गणेश ₹500') },
    { name: 'plain.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(64, 48))) },
  ]);
  await page.getByRole('button', { name: 'Scan for QR codes' }).click();
  const out = page.locator('[data-text-output]');
  await expect(out).toHaveValue(/menu\.png: 1 QR code\n\n1\. A link \(not opened\)\. Check where it goes before you open it\.\nhttps:\/\/example\.com\/menu\?table=4/, { timeout: 30_000 });
  await expect(out).toHaveValue(/note\.png: 1 QR code\n\n1\. Text\.\nश्री गणेश ₹500/);
  await expect(out).toHaveValue(/plain\.png: no QR code found/);
  expect(context.pages()).toHaveLength(1);
  await expectClean(page, w);
});

test('a picture too big to decode safely is refused from its header with a plain message', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/qr-code-scanner');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const huge = hostileFiles().find((f) => f.name === 'huge.png')!;
  await page.locator('[data-file-input]').setInputFiles({ name: huge.name, mimeType: 'image/png', buffer: Buffer.from(huge.bytes) });
  await page.getByRole('button', { name: 'Scan for QR codes' }).click();
  await expect(page.locator('[data-error]')).toContainText('huge.png is too complex');
  await expectClean(page, w);
});

/**
 * Stands in for a phone camera: getUserMedia gives a video of a canvas that shows a blank card for the first second,
 * then the QR code. The page's own code is unchanged; only the camera is made up.
 */
async function fakeCamera(page: import('@playwright/test').Page, text: string | null) {
  const grid = text === null ? null : makeGrid(text, 'M');
  await page.addInitScript(
    ({ size, cells, newTrack }) => {
      const md = navigator.mediaDevices as MediaDevices & { getUserMedia: MediaDevices['getUserMedia'] };
      (window as unknown as { cameraTracks: MediaStreamTrack[] }).cameraTracks = [];
      md.getUserMedia = async () => {
        if (size === 0) throw new DOMException('Permission denied', 'NotAllowedError');
        const show = (picture: (x: CanvasRenderingContext2D) => void): MediaStreamTrack => {
          const c = document.createElement('canvas');
          c.width = 640;
          c.height = 480;
          // WebKit sends nothing from a canvas that is not in the page. Kept in the page, off screen.
          c.style.cssText = 'position:fixed;left:-10000px;top:0';
          document.documentElement.append(c);
          const x = c.getContext('2d')!;
          const track = c.captureStream(10).getVideoTracks()[0]!;
          const draw = () => {
            x.fillStyle = '#fff';
            x.fillRect(0, 0, 640, 480);
            picture(x);
            (track as MediaStreamTrack & { requestFrame?: () => void }).requestFrame?.();
          };
          draw();
          setInterval(draw, 100);
          // Kept to check later that every track has ended (patching track.stop does not stick in WebKit).
          (window as unknown as { cameraTracks: MediaStreamTrack[] }).cameraTracks.push(track);
          return track;
        };
        const drawCode = (x: CanvasRenderingContext2D) => {
          const cell = Math.floor(360 / (size + 8));
          const left = Math.floor((640 - cell * size) / 2);
          const top = Math.floor((480 - cell * size) / 2);
          x.fillStyle = '#000';
          for (let i = 0; i < size * size; i++) if (cells[i]) x.fillRect(left + (i % size) * cell, top + Math.floor(i / size) * cell, cell, cell);
        };
        const started = Date.now();
        // WebKit's stream from a canvas can get stuck on its first picture: a canvas that went from blank to code stayed
        // blank in about 1 run in 4. There the code comes as a new track, which Firefox's video would not follow.
        if (!newTrack) return new MediaStream([show((x) => (Date.now() - started < 1000 ? undefined : drawCode(x)))]);
        const blank = show(() => {});
        const stream = new MediaStream([blank]);
        setTimeout(() => {
          // Stopped already: a camera that is off shows nothing more.
          if (blank.readyState === 'ended') return;
          const code = show(drawCode);
          stream.addTrack(code);
          stream.removeTrack(blank);
          blank.stop();
        }, 1000);
        return stream;
      };
    },
    { size: grid?.size ?? 0, cells: grid ? Array.from(grid.cells) : [], newTrack: page.context().browser()?.browserType().name() === 'webkit' },
  );
}

/** True when the made-up camera was started and every one of its tracks has ended. */
const cameraOff = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const tracks = (window as unknown as { cameraTracks: MediaStreamTrack[] }).cameraTracks;
    return tracks.length > 0 && tracks.every((t) => t.readyState === 'ended');
  });

/** The scan result once there is one; until then, what the camera panel and video are doing. */
const cameraState = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const result = document.querySelector<HTMLTextAreaElement>('[data-text-output]')?.value ?? '';
    if (result) return result;
    const video = document.querySelector<HTMLVideoElement>('[data-camera-video]');
    // A frame drawn from the video: the made-up code is black on white, so 0 means a blank frame.
    const darkPixels = (v: HTMLVideoElement) => {
      const c = document.createElement('canvas');
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const x = c.getContext('2d');
      if (!x || c.width === 0) return -1;
      x.drawImage(v, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if ((d[i] ?? 255) < 100 && (d[i + 3] ?? 0) > 0) n++;
      return n;
    };
    return JSON.stringify({
      status: document.querySelector('[data-camera-status]')?.textContent,
      panelHidden: document.querySelector<HTMLElement>('[data-camera]')?.hidden,
      playButtonHidden: document.querySelector<HTMLElement>('[data-camera-play]')?.hidden,
      error: document.querySelector('[data-error]')?.textContent,
      video: video && { readyState: video.readyState, paused: video.paused, width: video.videoWidth, time: video.currentTime, darkPixels: darkPixels(video) },
    });
  });

test('the camera reads a code as soon as it shows, then turns off; the frame becomes the chosen picture', async ({ page, context }) => {
  const w = await watch(page);
  await fakeCamera(page, 'upi://pay?pa=asha@example&pn=Asha Rao&am=500');
  await page.goto('/qr-code-scanner');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Use the camera' }).click();
  await expect(page.locator('[data-camera]')).toBeVisible();
  const out = page.locator('[data-text-output]');
  // The result, or where the camera got stuck, so a failure says which step never happened.
  await expect.poll(() => cameraState(page), { timeout: 25_000 }).toMatch(/camera\.png: 1 QR code/);
  await expect(out).toHaveValue(/pa=asha@example/);
  await expect(page.locator('.stamp')).toHaveText('SCANNED');
  await expect(page.locator('[data-camera]')).toBeHidden();
  expect(await cameraOff(page)).toBe(true);
  expect(context.pages()).toHaveLength(1);
  await expectClean(page, w);
});

test('Stop the camera turns it off, and a blocked camera gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await fakeCamera(page, 'never shown');
  await page.goto('/qr-code-scanner');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Use the camera' }).click();
  await expect(page.locator('[data-camera]')).toBeVisible();
  await page.getByRole('button', { name: 'Stop the camera' }).click();
  await expect(page.locator('[data-camera]')).toBeHidden();
  expect(await cameraOff(page)).toBe(true);
  await expectClean(page, w);

  const blocked = await page.context().newPage();
  const w2 = await watch(blocked);
  await fakeCamera(blocked, null);
  await blocked.goto('/qr-code-scanner');
  await expect(blocked.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await blocked.getByRole('button', { name: 'Use the camera' }).click();
  await expect(blocked.locator('[data-error]')).toHaveText(/not allowed to use the camera/);
  await expect(blocked.locator('[data-camera]')).toBeHidden();
  await expectClean(blocked, w2);
});
