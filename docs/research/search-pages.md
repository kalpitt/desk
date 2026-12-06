# Search pages: how to structure one page per tool

Phase 0 research, item 4. Checked against Google Search Central and Cloudflare docs on 2026-12-05.
Status: research only. Nothing here is built yet. Decisions for Kalpit are marked **Decide**. Decided 2026-12-06: flat URLs, no `WebApplication` markup, similarity check on tool-specific text only ([CHECKLIST.md](../CHECKLIST.md)).

## Summary

1. **Every tool page is plain pre-rendered HTML.** The title, heading, explanation and links are in the HTML file at build time. JavaScript only adds the working tool. No client-side routing. [1]
2. **One clear job per page, named the way people search.** `<title>` and `<h1>` both name the job ("Merge PDF"). [2]
3. **The text under the tool must be specific to that tool.** Google lists "many pages generated without adding value" as scaled content abuse. 100 templated pages with swapped nouns is exactly that risk. [3][4]
4. **Structured data is small.** `WebSite` on the home page (gives the site name "Desk" in results) and `BreadcrumbList` on tool pages. Skip FAQ (retired in 2026) and software-app rich results (they need ratings, which we will not fake). [5][6][7][8]
5. **Fast by default.** Load the heavy library only when a file is dropped. Targets: LCP under 2.5 s, INP under 200 ms, CLS under 0.1. [9]
6. **No special work for AI search.** Google says AI Overviews use the normal ranking systems. No `llms.txt`, no "AI markup". [10]

## 1. URLs and hosting setup (Cloudflare Workers Static Assets)

| Page | File in `dist/` | Canonical URL |
|---|---|---|
| Home (directory) | `index.html` | `https://desk.kalpit.me/` |
| Category | `pdf.html` | `https://desk.kalpit.me/pdf` |
| Tool | `merge-pdf.html` | `https://desk.kalpit.me/merge-pdf` |
| Not found | `404.html` | served with real 404 status |

- Short, flat tool URLs that match the search phrase (`/merge-pdf`, `/compress-image`, `/word-counter`). Category is shown in breadcrumbs, not in the tool URL, so a tool can change category without a URL change.
- With the default `html_handling = "auto-trailing-slash"`, `merge-pdf.html` is served at `/merge-pdf`, and `/merge-pdf/`, `/merge-pdf.html` redirect to it (307). [11] Every internal link, the sitemap and the canonical tag must use the slash-less form so the 307s are never hit by our own links.
- Set `not_found_handling = "404-page"`. It serves `404.html` with a real **404 status**, so missing pages are not "soft 404s". [12][1]
- Paths are case-sensitive on Workers. [11] Keep all URLs lowercase.
- Never change a tool URL after launch. If we must, add a permanent redirect in `_redirects`.

**Decide:** flat tool URLs (`/merge-pdf`, recommended) or nested (`/pdf/merge`)?

## 2. The `<head>` of a tool page

| Element | Rule | Source |
|---|---|---|
| `<title>` | `{Tool name}: {what it does, plainly} \| Desk`. Unique per page. Site name at the end after a pipe. No keyword repeats. Keep the important words first because results truncate. | [2] |
| `<meta name="description">` | One or two sentences of facts: what it does, the limit that matters, that files stay on the device, free, no sign-up. Unique per page. Google may still write its own snippet from page text. | [13] |
| `<link rel="canonical">` | Absolute, self-referencing, in the HTML (not added by JS). | [1] |
| `<html lang="en">` | Title language must match page language. | [2] |
| Open Graph (`og:title`, `og:description`, `og:url`, `og:image`) | For link previews when shared. `og:title` is also one of Google's title sources, so keep it equal to the `<title>` minus "\| Desk". | [2] |
| Favicon | One site-wide icon (Google needs a square, at least 48x48 px). | [14] |

Title examples (final wording should use the phrases item 1 "Tool demand" finds):
- `Merge PDF: combine PDF files in your browser | Desk`
- `Compress image: make JPG, PNG and WebP files smaller | Desk`
- `Word counter: count words, characters and reading time | Desk`

Description example:
- "Combine PDF files into one, in the order you choose. Runs in your browser, so your files never leave your device. Free, no sign-up."

Do not put fake or unverified numbers in titles or descriptions ("used by 1M people"). The brief already bans fake numbers.

## 3. The page body: what goes where

Google treats an interactive tool as the page's **main content**, so the tool itself must be above the fold and work. [4] The text below it exists to answer questions a real user has, not to hit a word count. Google says it has no preferred word count. [4]

Order on every tool page (ToolShell owns this layout):

1. Breadcrumb: `Desk / PDF / Merge PDF` (real `<a href>` links).
2. `<h1>` = tool name, the most prominent text on the page. Only one `<h1>`. [2]
3. One-line lead: what it does + "Your files never leave your device."
4. **The tool** (drop zone, options, Run, Cancel). Space reserved so nothing jumps when it loads.
5. `<h2>How to merge PDF files</h2>`: 3 to 5 numbered steps that match the real buttons.
6. `<h2>What happens to your file</h2>`: tool-specific, testable facts. Example for Merge PDF: "Pages are copied as they are. Text stays selectable. Bookmarks are kept / dropped. Password-protected files must be unlocked first."
7. `<h2>Limits</h2>`: the real caps from the worker (file size, page count, browsers). Honest numbers from the code.
8. `<h2>Privacy</h2>`: short, the same promise everywhere, plus one tool-specific line (for example "This tool never sends the file anywhere, even for big PDFs"). Do not claim offline use: there is no Service Worker at launch (decided 2026-12-06).
9. `<h2>Questions</h2>`: 3 to 5 real questions as `<h3>` + answer. Visible, not in collapsed accordions, so Google can show "Read more" links to them. [13]
10. `<h2>Related tools</h2>`: 3 to 6 links with descriptive anchor text ("Split PDF", "Compress PDF").
11. Footer: category links, About, Privacy, source on GitHub, "Built by Kalpit at his desk in Bengaluru".

### Staying clear of "scaled content abuse"

The biggest search risk for a 100-tool site is looking templated. Google's spam policy names "using generative AI tools... to generate many pages without adding value". [3] Rules:

- Sections 5 to 9 must contain facts true only of this tool. If a sentence would be true on any page, it belongs in ToolShell (once, short) or not at all.
- Do not make extra pages for query variations ("merge PDF on Mac", "merge PDF on iPhone"). Google lists this as doorway abuse and scaled content abuse. [3][10] One tool, one page; mention devices inside the page.
- No placeholder or "coming soon" tool pages in the sitemap or directory.
- Say who built it and how. Google's "Who, How, Why" guidance asks sites to disclose substantial AI use where readers would wonder. [4] An About page explaining "built with AI agents, every tool tested" fits the portfolio goal anyway.

**Proposed check (needs Kalpit's OK, as it touches CI):** a build test that fails if a tool page's body text (sections 5 to 9) is more than about 50% the same as any other tool page, or is missing a required section. Threshold to be tuned once 10 pages exist.

## 4. Structured data (JSON-LD)

| Type | Where | Why | Source |
|---|---|---|---|
| `WebSite` (`name: "Desk"`, `url`, optional `alternateName`) | Home page only | Shows "Desk" as the site name in results. Works for subdomains like `desk.kalpit.me`. | [5] |
| `BreadcrumbList` | Every tool and category page | Breadcrumb trail in results. Desktop only since Jan 2025, still cheap to add. | [6] |
| `WebApplication` / `SoftwareApplication` | Not recommended | The rich result needs `aggregateRating` or `review`. We have no real ratings and will not fake them. | [7] |
| `FAQPage` | No | FAQ rich results are no longer shown (deprecated May 2026, docs removed June 2026). | [8] |
| `HowTo` | No | Retired in 2023. | [15] |

Structured data is not needed for AI features either. [10]

**Decide:** add a plain `WebApplication` block anyway (no rating, so no rich result in Google; may help other engines), or leave it out? Recommendation: leave it out at launch, less to maintain.

## 5. Internal linking and discovery

- All links are `<a href="/merge-pdf">`. Google only follows `<a>` elements with `href`. No `onclick` navigation, no hash routes. [1]
- Home directory links to every live tool. Category pages link to every tool in the category. Each tool links to its category (breadcrumb) and 3 to 6 related tools. No tool is more than two clicks from home.
- Anchor text is the tool name, not "click here".
- `sitemap.xml` generated at build from the tool list, with real `lastmod` dates (date the page content changed, not build date). Listed in `robots.txt`.
- `robots.txt` allows everything. Use `noindex` (not robots.txt) for any page that should stay out of search. [2]

## 6. Speed (Core Web Vitals)

Targets from Google: LCP within 2.5 s, INP under 200 ms, CLS under 0.1. Google says good scores align with what its ranking systems reward, but does not say how much weight they carry. [9]

How Desk meets them:
- **LCP:** the `<h1>` and drop zone are in the HTML. Critical CSS inline or one small stylesheet. No library code on first load; pdf-lib, codecs etc. load when the user drops a file.
- **Fonts:** self-hosted WOFF2, subset to the characters used (plus ₹ and Devanagari only where a tool needs them), `font-display: swap` with a metric-matched fallback so text does not jump.
- **CLS:** fixed-size slots for the drop zone, results area and the finish stamp. The stamp animates with `transform`, not layout.
- **INP:** heavy work runs in the Web Worker (already rule 6), so the page stays responsive.
- **Proposed check (needs Kalpit's OK):** Lighthouse CI on every PR with budgets: performance 95+, SEO 100, accessibility 100, initial JS under about 50 KB per tool page.

## 7. Things to skip

- `llms.txt`, "AI-optimised" chunking or rewriting: Google Search does not use them. [10]
- Keyword stuffing in titles, alt text or hidden text. [2][3]
- FAQ and HowTo markup. [8][15]
- Separate landing pages per device, file type pair or city. [3]
- Meta keywords tag (ignored by Google).

## 8. Page template

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Merge PDF: combine PDF files in your browser | Desk</title>
  <meta name="description" content="Combine PDF files into one, in the order you choose. Runs in your browser, so your files never leave your device. Free, no sign-up.">
  <link rel="canonical" href="https://desk.kalpit.me/merge-pdf">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Desk">
  <meta property="og:title" content="Merge PDF: combine PDF files in your browser">
  <meta property="og:description" content="Combine PDF files into one. Your files never leave your device.">
  <meta property="og:url" content="https://desk.kalpit.me/merge-pdf">
  <meta property="og:image" content="https://desk.kalpit.me/og/merge-pdf.png">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/desk.css">
  <script type="application/ld+json">
  {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
    {"@type":"ListItem","position":1,"name":"Desk","item":"https://desk.kalpit.me/"},
    {"@type":"ListItem","position":2,"name":"PDF","item":"https://desk.kalpit.me/pdf"},
    {"@type":"ListItem","position":3,"name":"Merge PDF"}]}
  </script>
  <script type="module" src="/tools/merge-pdf/main.js"></script>
</head>
<body>
  <header><!-- site name + category nav, plain <a href> links --></header>
  <nav aria-label="Breadcrumb"><a href="/">Desk</a> / <a href="/pdf">PDF</a> / Merge PDF</nav>
  <main>
    <h1>Merge PDF</h1>
    <p>Combine PDF files into one. Your files never leave your device.</p>

    <section id="tool"><!-- ToolShell mounts here; fixed-height drop zone in the HTML --></section>

    <h2>How to merge PDF files</h2>
    <ol><li>…</li></ol>

    <h2>What happens to your file</h2>
    <p>…tool-specific, tested facts…</p>

    <h2>Limits</h2>
    <ul><li>…real caps from the worker…</li></ul>

    <h2>Privacy</h2>
    <p>…</p>

    <h2>Questions</h2>
    <h3>…</h3><p>…</p>

    <h2>Related tools</h2>
    <ul><li><a href="/split-pdf">Split PDF</a></li></ul>
  </main>
  <footer><!-- categories, About, Privacy, GitHub, "Built by Kalpit at his desk in Bengaluru" --></footer>
</body>
</html>
```

Home page adds, once:

```html
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"WebSite","name":"Desk","alternateName":"desk.kalpit.me","url":"https://desk.kalpit.me/"}
</script>
```

Each tool supplies only: name, slug, category, title line, description, steps, "what happens" facts, limits, questions, related slugs. The build fills the template. This fits rule 5 (ToolShell owns layout and wording).

## 9. Open questions for Kalpit

1. Flat tool URLs (`/merge-pdf`) or nested (`/pdf/merge`)? Recommended: flat.
2. OK to add the two proposed CI checks (duplicate-text check, Lighthouse budgets)?
3. Plain `WebApplication` markup without ratings: skip (recommended) or add?
4. Search Console and Bing Webmaster Tools: Kalpit verifies `desk.kalpit.me` himself (DNS or HTML file) and submits the sitemap after launch. Add to Kalpit's checklist.

## Sources

1. Google, Understand the JavaScript SEO basics: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
2. Google, Influencing your title links in search results: https://developers.google.com/search/docs/appearance/title-link
3. Google, Spam policies for Google web search (scaled content abuse, doorway abuse): https://developers.google.com/search/docs/essentials/spam-policies
4. Google, Creating helpful, reliable, people-first content: https://developers.google.com/search/docs/fundamentals/creating-helpful-content
5. Google, Provide a site name to Google Search: https://developers.google.com/search/docs/appearance/site-names
6. Google, Breadcrumb structured data (desktop-only note, 2025-01-22): https://developers.google.com/search/docs/appearance/structured-data/breadcrumb
7. Google, Software app (SoftwareApplication) structured data: https://developers.google.com/search/docs/appearance/structured-data/software-app
8. Google, Latest Search documentation updates (FAQ deprecated 2026-05-08, removed 2026-06-15): https://developers.google.com/search/updates
9. Google, Understanding Core Web Vitals and Google search results: https://developers.google.com/search/docs/appearance/core-web-vitals
10. Google, Optimizing your website for generative AI features on Google Search (updated 2026-12-02): https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
11. Cloudflare, Workers Static Assets: HTML handling: https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/
12. Cloudflare, Workers Static Assets: static site generation (`404-page`): https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/
13. Google, Control your snippets in search results (meta description, "Read more" links): https://developers.google.com/search/docs/appearance/snippet
14. Google, Define a favicon to show in search results: https://developers.google.com/search/docs/appearance/favicon-in-search
15. Google Search Central Blog, Changes to HowTo and FAQ rich results (Aug 2023): https://developers.google.com/search/blog/2023/08/howto-faq-changes
