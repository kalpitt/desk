// TEMPORARY: measures how often a made-up camera gets stuck in WebKit. T: a track switched off, then on. P: a stream
// checked to be moving before it is handed over. Not for merging.
import { expect, test, type Page } from '@playwright/test';
import { makeGrid } from '../../src/tools/qr-code-generator/qr.ts';

async function fake(page: Page, text: string, kind: 'T' | 'P') {
  const grid = makeGrid(text, 'M');
  await page.addInitScript(
    ({ size, cells, kind }) => {
      const log = ((window as unknown as { camLog: string[] }).camLog = []) as string[];
      type Picture = 'blank' | 'black' | 'code';
      const open = () => {
        const c = document.createElement('canvas');
        c.width = 640;
        c.height = 480;
        c.style.cssText = 'position:fixed;left:-10000px;top:0';
        document.documentElement.append(c);
        const x = c.getContext('2d')!;
        const stream = c.captureStream(10);
        const track = stream.getVideoTracks()[0]!;
        const cam = { stream, track, picture: 'blank' as Picture, end: () => {} };
        const draw = () => {
          x.fillStyle = cam.picture === 'black' ? '#000' : '#fff';
          x.fillRect(0, 0, 640, 480);
          if (cam.picture === 'code') {
            const cell = Math.floor(360 / (size + 8));
            const left = Math.floor((640 - cell * size) / 2);
            const top = Math.floor((480 - cell * size) / 2);
            x.fillStyle = '#000';
            for (let i = 0; i < size * size; i++) if (cells[i]) x.fillRect(left + (i % size) * cell, top + Math.floor(i / size) * cell, cell, cell);
          }
          (track as MediaStreamTrack & { requestFrame?: () => void }).requestFrame?.();
        };
        draw();
        const timer = setInterval(draw, 100);
        cam.end = () => {
          clearInterval(timer);
          track.stop();
          c.remove();
        };
        return cam;
      };
      const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
      const moving = async (cam: ReturnType<typeof open>) => {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.srcObject = cam.stream;
        void v.play().catch(() => {});
        const probe = document.createElement('canvas');
        probe.width = probe.height = 1;
        const x = probe.getContext('2d', { willReadFrequently: true })!;
        const sees = async (dark: boolean) => {
          for (let i = 0; i < 20; i++) {
            if (v.videoWidth > 0) {
              x.drawImage(v, 0, 0, 1, 1);
              if (x.getImageData(0, 0, 1, 1).data[0]! < 100 === dark) return true;
            }
            await wait(50);
          }
          return false;
        };
        let ok = await sees(false);
        cam.picture = 'black';
        ok = ok && (await sees(true));
        cam.picture = 'blank';
        ok = ok && (await sees(false));
        v.srcObject = null;
        return ok;
      };
      navigator.mediaDevices.getUserMedia = async () => {
        let cam = open();
        if (kind === 'T') {
          cam.picture = 'code';
          cam.track.enabled = false;
          setTimeout(() => (cam.track.enabled = true), 1000);
          return cam.stream;
        }
        for (let i = 0; i < 6; i++) {
          const ok = await moving(cam);
          log.push(ok ? 'moving' : 'stuck');
          if (ok) break;
          cam.end();
          cam = open();
        }
        setTimeout(() => (cam.picture = 'code'), 1000);
        return cam.stream;
      };
    },
    { size: grid.size, cells: Array.from(grid.cells), kind },
  );
}

for (const kind of ['T', 'P'] as const) {
  for (let i = 0; i < 50; i++) {
    test(`camera ${kind} ${i}`, async ({ page, browserName }) => {
      if (browserName !== 'webkit' && i > 2) return;
      await fake(page, 'upi://pay?pa=asha@example&pn=Asha Rao&am=500', kind);
      await page.goto('/qr-code-scanner');
      await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
      const t = Date.now();
      await page.getByRole('button', { name: 'Use the camera' }).click();
      const read = await expect(page.locator('[data-text-output]')).toHaveValue(/pa=asha@example/, { timeout: 12_000 }).then(() => true, () => false);
      console.log(`CAM ${kind} ${read ? 'read' : 'STUCK'} ${Date.now() - t}ms ${(await page.evaluate(() => (window as unknown as { camLog: string[] }).camLog)).join(',')}`);
      expect(read).toBe(true);
    });
  }
}
