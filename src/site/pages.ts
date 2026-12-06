import type { Category, ToolDefinition } from '../shell/types.ts';
import { CATEGORIES, CATEGORY_ORDER, REPO_URL } from './config.ts';
import { canonical } from './layout.ts';
import { copy } from './copy.ts';
import { html, type Safe } from './html.ts';

export interface LicenceEntry {
  name: string;
  version: string;
  licence: string;
  /** What it does on the site, in plain words. */
  use: string;
  /** Path of the licence text under /licenses/. */
  file: string;
  homepage?: string | undefined;
}

function card(t: ToolDefinition): Safe {
  const accepts = t.input.kind === 'files' ? t.input.accepts.join(' ') : 'text';
  return html`<li class="card" data-accepts="${accepts}"><a href="/${t.slug}"><span class="card-name">${t.name}</span><span class="card-lead">${t.lead}</span></a></li>`;
}

export function grouped(tools: readonly ToolDefinition[]): [Category, ToolDefinition[]][] {
  return CATEGORY_ORDER.map((c) => [c, tools.filter((t) => t.category === c)] as [Category, ToolDefinition[]]).filter(
    ([, list]) => list.length > 0,
  );
}

export function homeBody(tools: readonly ToolDefinition[]): Safe {
  const groups = grouped(tools);
  return html`<div class="home-hero">
<h1>Everyday tools that run in your browser</h1>
<p class="lead">${copy.promise} Free, no sign-up, no cookies.</p>
${
  tools.length > 0
    ? html`<div class="dropzone home-drop" data-home-drop>
<input type="file" id="home-file" class="visually-hidden" data-home-input>
<label for="home-file" class="button button-primary">Choose a file</label>
<p class="dropzone-hint">${copy.homeLine} You will see the tools that can open it.</p>
<p class="runs-here">${copy.runsHere}</p>
</div>
<p class="status" role="status" data-home-status></p>`
    : ''
}
</div>
<section id="tools" class="directory" aria-labelledby="tools-h">
<h2 id="tools-h">All tools</h2>
${
  groups.length === 0
    ? html`<p class="empty">The desk is clear for now. The first tools are being built and tested.</p>`
    : groups.map(
        ([c, list]) => html`<section class="category" aria-labelledby="cat-${c}">
<h3 id="cat-${c}"><a href="/${c}">${CATEGORIES[c].name}</a></h3>
<ul class="cards">${list.map(card)}</ul>
</section>
`,
      )
}
</section>`;
}

export function homeLd(): unknown {
  return { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Desk', alternateName: 'desk.kalpit.me', url: canonical('/') };
}

export function categoryBody(c: Category, list: readonly ToolDefinition[]): Safe {
  return html`<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Desk</a> <span aria-hidden="true">/</span> <span aria-current="page">${CATEGORIES[c].name}</span></nav>
<h1>${CATEGORIES[c].name} tools</h1>
<p class="lead">${CATEGORIES[c].blurb} ${copy.promise}</p>
<ul class="cards">${list.map(card)}</ul>`;
}

export function categoryLd(c: Category): unknown {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Desk', item: canonical('/') },
      { '@type': 'ListItem', position: 2, name: CATEGORIES[c].name },
    ],
  };
}

export function privacyBody(): Safe {
  return html`<h1>Privacy</h1>
<p class="lead">${copy.promise}</p>
<section class="about">
<h2>Your files and text</h2>
<p>Every tool on Desk runs inside your browser, on your own device. Files and text you open here are never uploaded, stored or sent anywhere. When you close the tab, they are gone.</p>
<h2>Cookies and tracking</h2>
<p>Desk sets no cookies and uses no trackers or advertising. It does not use local storage for your files.</p>
<h2>The one counter</h2>
<p>Desk counts page views with Cloudflare Web Analytics, which sets no cookies and does not follow you across sites. It sees which page was opened, not what you did with your files.</p>
<h2>What the browser fetches</h2>
<p>Every script, font and library comes from desk.kalpit.me itself. The site's security settings (its Content Security Policy) block requests to any other server, apart from that one counter.</p>
<h2>Check it yourself</h2>
<p>The code is public on <a href="${REPO_URL}">GitHub</a>. You can also open your browser's developer tools, choose the Network tab, and watch: no file you use leaves the page.</p>
</section>`;
}

export function licencesBody(entries: readonly LicenceEntry[]): Safe {
  return html`<h1>Licences</h1>
<p class="lead">Desk's own code is under the MIT licence. These are the other people's work that Desk sends to your browser, with their licences.</p>
<section class="about">
<table class="licences">
<thead><tr><th scope="col">Component</th><th scope="col">Version</th><th scope="col">Licence</th><th scope="col">Used for</th></tr></thead>
<tbody>
<tr><td><a href="${REPO_URL}">Desk</a></td><td>this site</td><td><a href="/licenses/desk.txt">MIT</a></td><td>Everything not listed below</td></tr>
${entries.map(
  (e) => html`<tr><td>${e.homepage ? html`<a href="${e.homepage}">${e.name}</a>` : e.name}</td><td>${e.version}</td><td><a href="/licenses/${e.file}">${e.licence}</a></td><td>${e.use}</td></tr>
`,
)}</tbody>
</table>
</section>`;
}

export function notFoundBody(): Safe {
  return html`<h1>This page is not on the desk</h1>
<p class="lead">The address may be mistyped, or the page has moved.</p>
<p><a class="button button-primary" href="/">See all tools</a></p>`;
}
