// QR code scanner: the words shown for what was found. Links are shown as text and never opened.

export interface Found {
  name: string;
  texts: string[];
}

const LINK = /^(https?:\/\/|www\.)/i;

/** Plain words for one code's content, so a link or Wi-Fi password is recognised before anyone acts on it. */
export function describe(text: string): string {
  if (LINK.test(text)) return 'A link (not opened). Check where it goes before you open it.';
  if (/^WIFI:/i.test(text)) return 'Wi-Fi network details, including the password if it has one.';
  if (/^BEGIN:VCARD/i.test(text)) return 'A contact card.';
  if (/^upi:/i.test(text)) return 'A UPI payment request (not opened). Scanning a code never receives money: check the payee and amount in your UPI app.';
  if (/^(mailto|tel|sms):/i.test(text)) return `A ${text.slice(0, text.indexOf(':')).toUpperCase()} link (not opened).`;
  return 'Text.';
}

export function report(found: readonly Found[]): string {
  const out: string[] = [];
  for (const f of found) {
    if (out.length > 0) out.push('');
    if (f.texts.length === 0) {
      out.push(`${f.name}: no QR code found. Try a sharper, closer picture with the whole code in it.`);
      continue;
    }
    out.push(`${f.name}: ${f.texts.length === 1 ? '1 QR code' : `${f.texts.length} QR codes`}`);
    f.texts.forEach((t, i) => {
      out.push('', `${i + 1}. ${describe(t)}`, t);
    });
  }
  return out.join('\n');
}
