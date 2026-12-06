// Does a page send visitors to desk.kalpit.me? Used by the live smoke test for the old kalpit.me/desk address.
export function pointsToDesk(html: string): boolean {
  const refresh = /<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url=\s*https:\/\/desk\.kalpit\.me(?:[\/"'?#]|$)/i;
  const canonical = /<link[^>]+rel=["']?canonical["']?[^>]*href=["']https:\/\/desk\.kalpit\.me\/?["']/i;
  return refresh.test(html) || canonical.test(html);
}
