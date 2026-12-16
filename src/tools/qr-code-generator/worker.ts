import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { makeGrid, toPng, toSvg, vcardPayload, wifiPayload, type Level } from './qr.ts';
import { ownBuffer } from '../../shell/output-blob.ts';

const SCALE: Record<string, number> = { small: 6, medium: 10, large: 20 };

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const str = (id: string) => (typeof options[id] === 'string' ? (options[id] as string) : '');
  const kind = str('kind');
  const text =
    kind === 'wifi'
      ? wifiPayload(input.text, str('wifiPassword'), str('wifiSecurity') === 'WEP' ? 'WEP' : str('wifiSecurity') === 'nopass' ? 'nopass' : 'WPA', options.wifiHidden === true)
      : kind === 'contact'
        ? vcardPayload(input.text, str('phone'), str('email'))
        : input.text;
  const level = (['L', 'M', 'Q', 'H'] as const).find((l) => l === str('level')) ?? ('M' satisfies Level);
  let grid;
  try {
    grid = makeGrid(text, level);
  } catch {
    // More than a QR code can hold at this error correction level.
    throw new ToolError('over-capacity');
  }
  const png = toPng(grid, SCALE[str('size')] ?? 10);
  const svg = new TextEncoder().encode(toSvg(grid));
  return {
    files: [
      { ext: 'png', type: 'image/png', bytes: ownBuffer(png) },
      { ext: 'svg', type: 'image/svg+xml', bytes: ownBuffer(svg) },
    ],
    metrics: [
      { label: 'Version', value: grid.version },
      { label: 'Squares per side', value: grid.size },
      { label: 'Bytes stored', value: new TextEncoder().encode(text).length },
    ],
  };
});
