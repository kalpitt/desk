import type { Category, ToolDefinition } from '../shell/types.ts';
import { CATEGORIES, CATEGORY_ORDER, POPULAR, REPO_URL } from './config.ts';
import { canonical } from './layout.ts';
import { copy } from './copy.ts';
import { FORMS_HUB } from './forms.ts';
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
  /** Where to get the source code (shown for LGPL files). */
  sourceUrl?: string | undefined;
}

function card(t: ToolDefinition): Safe {
  // What the home page needs to filter the cards and hand a chosen file to the tool (src/site/home.ts).
  // A text tool that also takes a file takes any file; one without a file option takes text files into its box.
  const accepts = t.input.kind === 'files' ? t.input.accepts.join(' ') : t.input.kind === 'text' && t.input.file ? 'text any' : t.input.kind;
  const multiple = t.input.kind === 'files' && t.input.multiple;
  return html`<li class="card" data-accepts="${accepts}"${multiple ? html` data-multiple` : ''}><a href="/${t.slug}"><span class="card-name">${t.name}</span><span class="card-lead">${t.lead}</span></a></li>`;
}

export function grouped(tools: readonly ToolDefinition[]): [Category, ToolDefinition[]][] {
  return CATEGORY_ORDER.map((c) => [c, tools.filter((t) => t.category === c)] as [Category, ToolDefinition[]]).filter(
    ([, list]) => list.length > 0,
  );
}

export function homeBody(tools: readonly ToolDefinition[]): Safe {
  const groups = grouped(tools);
  const popular = POPULAR.flatMap((slug) => tools.filter((t) => t.slug === slug));
  return html`<div class="home-hero">
<h1>Everyday tools that run in your browser</h1>
<p class="lead">${copy.promise} Free to use, and you don't need an account.</p>
${
  tools.length > 0
    ? html`<div class="find" role="search">
<label for="find-tool" class="find-label">${copy.findLabel}</label>
<input type="search" id="find-tool" class="find-input" placeholder="${copy.findPlaceholder}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-controls="find-results" data-find>
<p class="find-note" data-find-note hidden></p>
<ul class="open-list find-results" id="find-results" aria-label="${copy.findResults}" data-find-results hidden></ul>
<button type="button" class="button button-quiet find-all" data-find-all hidden></button>
<p class="visually-hidden" role="status" data-find-status></p>
</div>
`
    : ''
}${
  popular.length > 0
    ? html`<nav class="popular" aria-labelledby="popular-h" data-popular>
<h2 id="popular-h" class="popular-label">${copy.popular}</h2>
<ul class="popular-list">${popular.map((t) => html`<li><a class="button" href="/${t.slug}">${t.name}</a></li>`)}</ul>
</nav>
`
    : ''
}${
  tools.length > 0
    ? html`<div class="dropzone home-drop" data-home-drop>
<input type="file" id="home-file" class="visually-hidden" multiple data-home-input>
<label for="home-file" class="button button-primary">Choose a file</label>
<p class="dropzone-hint"><span class="hint-drop">${copy.homeLine} </span>${copy.homeFind}</p>
<p class="runs-here">${copy.runsHere}</p>
</div>
<section class="file-card" data-home-card hidden aria-labelledby="file-card-name">
<svg class="wait-frame file-card-edge" aria-hidden="true" focusable="false"><rect class="wait-line" width="100%" height="100%" rx="4" pathLength="1000"></rect></svg>
<div class="file-card-head">
<p class="file-card-tag" data-card-tag></p>
<button type="button" class="button button-quiet file-card-another" data-card-another>${copy.homeChange}</button>
</div>
<h2 class="file-card-name" id="file-card-name" tabindex="-1" data-card-name></h2>
<p class="file-card-meta" data-card-meta></p>
<ul class="file-card-files" data-card-files hidden></ul>
<p class="file-card-reading" data-card-reading>${copy.homeReading}</p>
<p class="file-card-local" data-card-local>${copy.homeLocal}</p>
<div class="file-card-open" data-card-open>
<p class="file-card-note" data-card-note hidden></p>
<h3 class="file-card-label" data-card-label>${copy.homeOpenWith}</h3>
<ul class="open-list" data-card-tools></ul>
<button type="button" class="button button-quiet" data-card-all hidden aria-expanded="false"></button>
</div>
</section>
<p class="visually-hidden" role="status" data-home-status></p>
<p class="forms-note">Filling in an exam or job form? <a href="${FORMS_HUB.path}">Photo, signature and PDF sizes for forms</a></p>`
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
<p>Every tool on Desk runs inside your browser, on your own device. Files and text you open here stay on that device. When you close the tab, they are gone.</p>
<h2>Cookies and visit counts</h2>
<p>Desk doesn't set cookies or show adverts, and it doesn't follow you from site to site. It counts visits anonymously, as described under Scripts and fonts. It doesn't keep your files in browser storage either, with one short exception. When you drop a file on the home page and then pick a tool, your browser holds the file in its storage on this device for the moment it takes to open that tool. The tool page deletes it as soon as it opens it. If the tab is closed before the tool opens, the file is never used again and is deleted the next time you open the Desk home page or pick a tool.</p>
<h2>Installed apps</h2>
<p>Your browser keeps a copy of each tool you open on this device, including its code and fonts. That copy lets the tool keep working if your connection drops, and lets an installed app open without internet. Desk and each of its tools can be installed as an app. Your files are never part of the copy. Clearing this site's data in your browser deletes it.</p>
<p>After you use a tool, Desk may offer to install it. If you choose Not now, your browser keeps a note of that on this device for 30 days. The note contains the tool's name and a date. Desk never sends it anywhere.</p>
<p>To count how many people install each app, Desk sends one message the first time a tool is installed or opened as an app on a device. The message contains only the app's name, such as Merge PDF. Desk's owner sees a count of installs per app per day. Your browser keeps a note on this device that the app was counted, so it is counted only once.</p>
<h2>Scripts and fonts</h2>
<p>Every script, font and library loads from desk.kalpit.me itself, with one exception. Cloudflare Web Analytics, a visit counter from Desk's host, counts page visits and how fast pages load, and shows Desk's owner totals such as visits per page and country. It doesn't set cookies, doesn't follow you to other sites, and collects none of your files or text. It sends its counts to desk.kalpit.me itself. The site's security policy tells your browser to refuse every other outside script, and requests to any other server.</p>
<h2>Hosting</h2>
<p>Desk is hosted on Cloudflare. Like any web host, Cloudflare receives what every browser sends to load a page, such as your IP address and which page you opened. Cloudflare handles these under <a href="https://www.cloudflare.com/privacypolicy/">its own privacy policy</a>. To keep out bots, Cloudflare can also set a short-lived cookie of its own. Desk never reads it. Desk's owner sees only totals, such as how many pages were loaded in a day. Your files and text are never sent, so they are never in these records.</p>
<h2>If you write to report a problem</h2>
<p>The "Report a problem" links open your own email app with a message to Kalpit, with the tool's name and any message Desk showed filled in. The email goes only if you send it, and Desk never attaches your files.</p>
<h2>Check it yourself</h2>
<p>The code is public on <a href="${REPO_URL}">GitHub</a>. To watch it work, open your browser's developer tools and look at the Network tab while you use a tool.</p>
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
  // Package names are code, not prose: <code> keeps them out of the spelling check.
  (e) => html`<tr><td>${e.homepage ? html`<a href="${e.homepage}"><code>${e.name}</code></a>` : html`<code>${e.name}</code>`}</td><td>${e.version}</td><td><a href="/licenses/${e.file}">${e.licence}</a>${e.sourceUrl ? html` (<a href="${e.sourceUrl}">source code</a>)` : ''}</td><td>${e.use}</td></tr>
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
