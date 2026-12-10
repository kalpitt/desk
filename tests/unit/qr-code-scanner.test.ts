// QR code scanner: what people are told about each code. Links, Wi-Fi and UPI requests are named, never acted on.
import { describe, expect, it } from 'vitest';
import { describe as kindOf, report } from '../../src/tools/qr-code-scanner/report.ts';

describe('QR code scanner report', () => {
  it('names each kind of content so nothing is opened by surprise', () => {
    expect(kindOf('https://example.com/pay')).toBe('A link (not opened). Check where it goes before you open it.');
    expect(kindOf('www.example.com')).toMatch(/^A link \(not opened\)/);
    expect(kindOf('WIFI:T:WPA;S:Home;P:made-up;;')).toMatch(/^Wi-Fi network details/);
    expect(kindOf('BEGIN:VCARD\r\nVERSION:3.0\r\nEND:VCARD')).toBe('A contact card.');
    expect(kindOf('upi://pay?pa=shop@examplebank&pn=Example%20Shop')).toMatch(/^A UPI payment request \(not opened\)\. Scanning a code never receives money/);
    expect(kindOf('mailto:someone@example.com')).toBe('A MAILTO link (not opened).');
    expect(kindOf('Table 4 ₹ menu')).toBe('Text.');
  });

  it('lists every code under its picture, and says when a picture has none', () => {
    const text = report([
      { name: 'poster.png', texts: ['https://example.com', 'श्री गणेश'] },
      { name: 'blurry.jpg', texts: [] },
    ]);
    expect(text).toBe(
      [
        'poster.png: 2 QR codes',
        '',
        '1. A link (not opened). Check where it goes before you open it.',
        'https://example.com',
        '',
        '2. Text.',
        'श्री गणेश',
        '',
        'blurry.jpg: no QR code found. Try a sharper, closer picture with the whole code in it.',
      ].join('\n'),
    );
  });
});
