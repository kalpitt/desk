# Competitor teardown

Phase 0, item 3. Checked 5 December 2026 (live pages in Chrome, plus the sources listed). Patterns only: no code, text or assets are to be copied from any site below.

## Summary

| Site | Model | Files processed | Trackers seen on page | Ads | Free limits |
|---|---|---|---|---|---|
| iLovePDF | Freemium, ~US$5–9/month | **On their servers**, deleted within 2 h | Google Analytics, Google Ads (doubleclick), Criteo | Yes, display banner on tool page | Per tool: 1–25 files, 15–200 MB |
| Smallpdf | Freemium, Pro trial | **On their servers** ("cloud-based"), deleted after 1 h | Google Tag Manager, Google Analytics, Bing, Microsoft Clarity, TrackJS, Google ad syndication | No banner seen | Unpublished "standard limits"; many features Pro-only |
| JellyKit (jellykit.site) | Free, donations + sponsors | In browser | First-party analytics subdomain only | Sponsor block on home page | None stated |
| it-tools | Free, open source (GPL-3.0) | In browser | Cloudflare Web Analytics + a self-hosted analytics domain | No | None |
| OmniTools | Free, open source (MIT) | In browser | Google Tag Manager, Google Analytics, Amplitude (on omnitools.app) | No | None |

No site sent a Content-Security-Policy header on the pages checked. Desk's strict CSP is a real difference, not a copy.

**Biggest openings for Desk**
1. The two market leaders upload files. Desk's "Your files never leave your device" is a clear, checkable difference.
2. Every browser-only rival still loads some analytics, two of them third-party. Desk's single cookie-free counter is the cleanest of the five.
3. Nobody publishes tests or proof of quality. "Every tool tested" is unclaimed.
4. The all-in-browser rivals compete on tool count (540+, "thousands"). Desk should compete on each tool being good, and never print a count it cannot back.

## iLovePDF

**Does well**
- One tool, one job: the tool page is a title, one sentence, and a single big "Select files" button with drag-and-drop below. Almost nothing else above the fold.
- Clear top nav with the 3 most-used tools (Merge, Split, Compress) named directly, the rest in "All PDF tools".
- Publishes per-tool limits (files per task, MB per file), so the limits are predictable.

**Does badly**
- Files are uploaded to their servers and kept up to 2 hours ([source](https://www.ilovepdf.com/blog/files-safe-with-ilovepdf)).
- Ad banner sits under the drop zone on the tool page (an Adobe Acrobat ad on 5 Dec 2026). Ad and tracking cookies (`_ga`, `__gads`, `cto_bundle`) set before any interaction; no consent banner shown in our session.
- Free caps are low for common jobs: Compress takes 2 files, Split and PDF to Word take 1 ([source](https://thedroidguy.com/ilovepdf-limit-reached-1290845)).
- Tool page has ~45 words of visible text: thin for search and gives no help.

## Smallpdf

**Does well**
- Strong tool page structure for search: breadcrumb, H1, short intro, "How to" steps, FAQ, related tools; structured data for SoftwareApplication, HowTo, FAQPage and BreadcrumbList.
- Thumbnail preview to reorder and rotate pages before merging.
- Big, high-contrast drop zone with one primary button.

**Does badly**
- Mixed privacy message: the same page says "browser-based" and "cloud-based processing", with files "deleted from our servers after one hour" (seen on [smallpdf.com/merge-pdf](https://smallpdf.com/merge-pdf)).
- Heaviest tracking of the five: session-recording tool (Microsoft Clarity) plus Google, Bing and error tracking.
- Free plan limits are not stated in numbers; strong compression, OCR, batch and text editing are Pro-only ([source](https://smallpdf.com/blog/smallpdf-free-vs-pro-plan-comparison)).
- Constant upsell: "Get Pro" button in the header, AI PDF tools pushed in nav.
- Copy uses words Desk bans ("effortless", "seamlessly").

## JellyKit (jellykit.site)

Note: many lookalike sites use the JellyKit name (jellykit.dev, .io, .net, .org, .space). jellykit.dev itself says it is not affiliated with jellykit.site and calls jellykit.site the original ([source](https://jellykit.dev/)). This review covers jellykit.site.

**Does well**
- Every tool runs in the browser and the page says so in the tool itself ("Runs in this browser · nothing uploaded" in the status bar, a "Local" badge in the header).
- Universal drop zone on the home page: drop any file and it suggests tools.
- Global search with Ctrl/⌘+K; Recent and Favorites stored in the browser.
- Tool pages are pre-rendered static HTML (the home page HTML is ~390 KB with full content), with H1, how-to steps, FAQ and related tools.
- Clean tool workspace: one panel, one primary action, action button in the header that stays disabled until input is ready.

**Does badly**
- Breadth over depth: 540+ tools with many near-duplicates (for example several JSON formatters and URL cleaners, many single-purpose case converters).
- Templated tool copy: the how-to steps are generic across tools ("Adjust the options…") and end with a keyword list ("Also useful for: merge · combine · join…"). Search engines can treat this as thin or stuffed content.
- Home page carries a large sponsor block (10+ sponsors) next to the hero; a user count ("3,000,000+ users") is shown with no source.
- Name confusion from clones weakens trust; the privacy claim cannot be checked against source code.

## it-tools

**Does well**
- Best developer-tool UX of the five: card grid with icon, name and one-line description, favourite (heart) on each card, sidebar grouped by category, Ctrl/⌘+K search, dark mode.
- Instant results as you type; no "submit" step for text tools.
- Open source and self-hostable; 41.4k GitHub stars.

**Does badly**
- Maintenance has slowed: latest release v2024.10.22, last commit Feb 2026, 498 open issues and 375 open PRs (seen on [GitHub](https://github.com/CorentinTh/it-tools), 5 Dec 2026).
- Single-page app: the HTML served is ~2.8 KB with no tool content, so every tool depends on JavaScript to be seen by search engines.
- Developer-only audience; no PDF or image tools.
- GPL-3.0 licence: not usable by Desk, which allows only MIT, Apache-2.0, BSD and ISC.

## OmniTools

**Does well**
- Broad set for general users: image, PDF, text, list, date, data, and video tools.
- Home page splits "General users" and "Developers", and shows task-named shortcuts ("Compress PNG", "Split PDF") under the search box.
- Open source (MIT), self-host image about 28 MB, unit and end-to-end tests in the repo ([README](https://raw.githubusercontent.com/iib0011/omni-tools/main/README.md)). Active: v0.7.0, last commit 24 Oct 2026, 10.9k stars.

**Does badly**
- The repo says "No ads, no tracking", but the hosted site omnitools.app loads Google Tag Manager, Google Analytics and Amplitude, and fetches icons from a third-party icon API at runtime.
- Home page claims "thousands" of utilities; the count is not shown anywhere.
- Single-page app: served HTML is ~1.4 KB, so tool content is not pre-rendered.
- Reviewers noted no dark mode, weak mobile layout and no search in earlier versions ([source](https://www.virtualizationhowto.com/2025/06/omnitools-a-swiss-army-knife-of-self-hosted-utilities/)); search exists now.
- Generic marketing copy ("Boost your productivity", "the ultimate toolkit").

## Patterns for Desk

### Keep

| Pattern | Seen at | How it fits Desk |
|---|---|---|
| One big drop zone, one primary button, nothing else above the fold | iLovePDF, Smallpdf, JellyKit | ToolShell's flat white work area |
| "Runs on this device" stated inside the tool, not only on the home page | JellyKit | One quiet line in ToolShell's status area |
| Primary action disabled until input is valid | JellyKit | ToolShell owns this state |
| Page thumbnails to reorder, rotate, remove before merging | Smallpdf | Merge PDF, Organize PDF |
| Ctrl/⌘+K search across all tools | JellyKit, it-tools | Directory header |
| Recent and Favorites stored in the browser only (localStorage, no cookie) | JellyKit, it-tools | Fits "no cookies" |
| Card grid: icon, name, one-line description | it-tools | Desk's index cards in the directory |
| Task-named shortcuts under search ("Compress image") | OmniTools | Home page |
| Instant output for text tools, no submit step | it-tools | Text and developer tools |
| Tool page structure: H1, one-line intro, tool, short how-to, FAQ, related tools, breadcrumb, structured data | Smallpdf, JellyKit | Coordinate with the search pages report |
| Pre-rendered static HTML for every tool page | JellyKit | Workers Static Assets |
| Published limits per tool | iLovePDF | State real browser limits (for example max file size before memory cap) |

### Avoid

| Pattern | Seen at | Why |
|---|---|---|
| Uploading files, even with "deleted after 1–2 h" | iLovePDF, Smallpdf | Breaks Desk's core promise |
| Ads or sponsor blocks near the tool | iLovePDF, JellyKit | Clutters the work area; trackers |
| Third-party analytics, session recording, runtime icon or font APIs | Smallpdf, OmniTools, iLovePDF | Breaks "no trackers" and self-hosting rule |
| Saying "no tracking" in one place while the live site tracks | OmniTools | Desk must test its own promise in CI |
| Unbacked numbers ("3,000,000+ users", "thousands of tools") | JellyKit, OmniTools | Banned "fake numbers" |
| Tool-count race with near-duplicate tools | JellyKit | Quality over count; merge variants into one tool with options |
| Templated how-to text and keyword lists | JellyKit | Thin content, poor search ranking |
| Pro upsells, hidden limits, header "Get Pro" button | Smallpdf | Desk is free; no paywall |
| SPA shell with no content in HTML | it-tools, OmniTools | Weak for search |
| Hype copy ("effortless", "seamlessly", "ultimate", "boost your productivity") | Smallpdf, OmniTools | Banned words in Desk's voice |

## Suggested changes to the plan

1. **Add a privacy check to CI**: a test that loads each built tool page and fails if any request goes to another host. OmniTools shows how easily a "no tracking" promise drifts.
2. **Show the promise in the tool, not just the home page**: one line in ToolShell, near the drop zone. JellyKit proves it is the strongest trust signal for this kind of site.
3. **Merge near-duplicates** in the tool list: one Case converter with options, not eleven. Keeps "100+ tools" honest.
4. **Publish each tool's real limits** (file size, page count) in ToolShell, set from the memory caps.

## Sources

- Live pages checked in Chrome on 5 Dec 2026: [iLovePDF Merge](https://www.ilovepdf.com/merge_pdf), [Smallpdf Merge](https://smallpdf.com/merge-pdf), [it-tools](https://it-tools.tech/), [OmniTools](https://omnitools.app/), [JellyKit](https://jellykit.site/), [JellyKit Merge PDF](https://jellykit.site/tools/pdf-merge/), [it-tools repo](https://github.com/CorentinTh/it-tools), [OmniTools repo](https://github.com/iib0011/omni-tools). Trackers = hosts in the browser's resource list after 3–4 s; cookies from `document.cookie`; CSP from the response header.
- [iLovePDF: Are my files safe?](https://www.ilovepdf.com/blog/files-safe-with-ilovepdf)
- [iLovePDF limits (The Droid Guy)](https://thedroidguy.com/ilovepdf-limit-reached-1290845)
- [Smallpdf: Free vs Pro](https://smallpdf.com/blog/smallpdf-free-vs-pro-plan-comparison)
- [jellykit.dev home page (affiliation note)](https://jellykit.dev/)
- [OmniTools README](https://raw.githubusercontent.com/iib0011/omni-tools/main/README.md)
- [OmniTools review, Virtualization Howto](https://www.virtualizationhowto.com/2025/06/omnitools-a-swiss-army-knife-of-self-hosted-utilities/)

Limits of this review: one session per site, desktop Chrome; no files were uploaded to any service. Tracker lists are what loaded on that visit and can vary by region and consent state.
