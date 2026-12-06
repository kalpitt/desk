// Does a page send visitors to desk.kalpit.me? Used by the live smoke test for the old kalpit.me/desk address.
// Only a meta refresh counts: a canonical link alone sends nobody anywhere.
export function pointsToDesk(html: string): boolean {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/\bhttp-equiv\s*=\s*["']?refresh\b/i.test(tag)) continue;
    const content = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const value = content?.[1] ?? content?.[2] ?? '';
    if (/url\s*=\s*['"]?https:\/\/desk\.kalpit\.me(?:[\/'"?#]|$)/i.test(value)) return true;
  }
  return false;
}
