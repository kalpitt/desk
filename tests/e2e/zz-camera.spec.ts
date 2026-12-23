// TEMPORARY: measures how often the made-up camera gets stuck in WebKit, off screen (A) and on screen (B). Not for merging.
import { expect, test } from '@playwright/test';
import { makeGrid } from '../../src/tools/qr-code-generator/qr.ts';
/**
 * Stands in for a phone camera: getUserMedia gives a video of a canvas that shows a blank card for the first second,
 * then the QR code. The page's own code is unchanged; only the camera is made up.
 */
async function fakeCamera(page: import('@playwright/test').Page, text: string | null) {
  const grid = text === null ? null : makeGrid(text, 'M');
  await page.addInitScript(
    ({ size, cells }) => {
      const md = navigator.mediaDevices as MediaDevices & { getUserMedia: MediaDevices['getUserMedia'] };
      (window as unknown as { cameraTracks: MediaStreamTrack[] }).cameraTracks = [];
      md.getUserMedia = async () => {
        if (size === 0) throw new DOMException('Permission denied', 'NotAllowedError');
        // Each picture has a canvas and a track of its own. WebKit's stream from a canvas can get stuck on its first
        // picture, so a canvas that went from blank to code stayed blank in about 1 run in 4.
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
        const blank = show(() => {});
        const stream = new MediaStream([blank]);
        setTimeout(() => {
          // Stopped already: a camera that is off shows nothing more.
          if (blank.readyState === 'ended') return;
          const code = show((x) => {
            const cell = Math.floor(360 / (size + 8));
            const left = Math.floor((640 - cell * size) / 2);
            const top = Math.floor((480 - cell * size) / 2);
            x.fillStyle = '#000';
            for (let i = 0; i < size * size; i++) if (cells[i]) x.fillRect(left + (i % size) * cell, top + Math.floor(i / size) * cell, cell, cell);
          });
          stream.addTrack(code);
          stream.removeTrack(blank);
          blank.stop();
        }, 1000);
        return stream;
      };
    },
    { size: grid?.size ?? 0, cells: grid ? Array.from(grid.cells) : [] },
  );
}


for (const [name, fake] of [['S', fakeCamera]] as const) {
  for (let i = 0; i < 100; i++) {
    test(`camera ${name} ${i}`, async ({ page, browserName }) => {
      if (browserName !== 'webkit') return;
      await fake(page, 'upi://pay?pa=asha@example&pn=Asha Rao&am=500');
      await page.goto('/qr-code-scanner');
      await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
      await page.getByRole('button', { name: 'Use the camera' }).click();
      await expect(page.locator('[data-text-output]')).toHaveValue(/pa=asha@example/, { timeout: 7_000 });
    });
  }
}
