import { BUILDER_URL, MORE_URL, REPO_URL, reportLink, SITE_ORIGIN } from './config.ts';
import { copy } from './copy.ts';
import { html, jsonForScript, type Safe } from './html.ts';

export interface Assets {
  css: string;
  fonts: readonly string[];
}

export interface DocumentSpec {
  /** Path without trailing slash, for example "/merge-pdf". Home is "/". */
  path: string;
  /** Full <title>. */
  title: string;
  description: string;
  body: Safe;
  scripts?: readonly string[];
  jsonLd?: readonly unknown[];
  /** 404 and test pages are kept out of search results. */
  noindex?: boolean;
  assets: Assets;
  /**
   * The installable app the page belongs to ("desk" or a tool's slug, src/site/apps.ts): links its manifest and icon.
   */
  app?: string | undefined;
  /** Commit the page was built from, so the live smoke test can confirm the new version is served. */
  buildId?: string | undefined;
}

export function canonical(path: string): string {
  return path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
}

export function renderDocument(d: DocumentSpec): string {
  const url = canonical(d.path);
  const ogTitle = d.title.replace(/ \| Desk$/, '');
  const doc = html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${d.title}</title>
<meta name="description" content="${d.description}">
${d.noindex ? html`<meta name="robots" content="noindex">` : html`<link rel="canonical" href="${url}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Desk">
<meta property="og:title" content="${ogTitle}">
<meta property="og:description" content="${d.description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE_ORIGIN}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${copy.ogImageAlt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f5efcf">
${d.buildId ? html`<meta name="desk-build" content="${d.buildId}">` : ''}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${d.app ? html`<meta name="desk-app" content="${d.app}">
<link rel="manifest" href="/apps/${d.app}.webmanifest">
<link rel="apple-touch-icon" href="/icons/${d.app}-192.png">
` : ''}${d.assets.fonts.map((f) => html`<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>
`)}<link rel="stylesheet" href="${d.assets.css}">
${(d.jsonLd ?? []).map((j) => html`<script type="application/ld+json">${jsonForScript(j)}</script>
`)}${(d.scripts ?? []).map((s) => html`<script type="module" src="${s}"></script>
`)}</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
<a class="wordmark" href="/">Desk</a>
<nav aria-label="Site"><a href="/#tools">All tools</a></nav>
</header>
<main id="main">
${d.body}
</main>
<footer class="site-footer">
<p><a href="${BUILDER_URL}">${copy.footerBuilt}</a>${copy.footerRest}. <a href="${MORE_URL}">${copy.footerMore}</a></p>
<nav aria-label="Footer">
<a href="${reportLink()}">${copy.reportProblem}</a>
<a href="/privacy">Privacy</a>
<a href="/licenses">Licences</a>
<a href="${REPO_URL}">Source code</a>
</nav>
</footer>
</body>
</html>
`;
  return doc.value;
}
