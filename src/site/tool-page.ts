// The static half of ToolShell: the HTML of every tool page, built at build time.
// The live half (src/shell/mount.ts) attaches to the data-* hooks below.
import { formatBytes, formatNumber } from '../shell/format.ts';
import type { FileKind, OptionSpec, ToolDefinition } from '../shell/types.ts';
import { CATEGORIES, reportLink } from './config.ts';
import { canonical } from './layout.ts';
import { APP_LABELS, iconPath } from './apps.ts';
import { copy, KIND_LABEL } from './copy.ts';
import { html, trusted, type Safe } from './html.ts';
import counted from './facts.json' with { type: 'json' };

const ACCEPT_ATTR: Record<FileKind, string> = {
  pdf: '.pdf,application/pdf',
  png: '.png,image/png',
  jpeg: '.jpg,.jpeg,image/jpeg',
  webp: '.webp,image/webp',
  gif: '.gif,image/gif',
  zip: '.zip,application/zip',
  svg: '.svg,image/svg+xml',
  text: '.txt,text/plain',
  any: '',
};

/** Wraps an option's field so ToolShell can show or hide it (OptionSpec.showIf). Hidden at first unless its default applies. */
function shownIf(o: OptionSpec, all: readonly OptionSpec[]): Safe {
  if (!o.showIf) return html``;
  const ctl = all.find((c) => c.id === o.showIf?.option);
  const visible = ctl?.type === 'select' && ctl.default === o.showIf.value;
  return html` data-show-if="${o.showIf.option}" data-show-if-value="${o.showIf.value}"${visible ? '' : html` hidden`}`;
}

function option(o: OptionSpec, all: readonly OptionSpec[]): Safe {
  const id = `opt-${o.id}`;
  const show = shownIf(o, all);
  switch (o.type) {
    case 'select':
      return html`<div class="field"${show}>
<label for="${id}">${o.label}</label>
<select id="${id}" name="${o.id}">${o.choices.map(
        (c) => html`<option value="${c.value}"${c.value === o.default ? html` selected` : ''}>${c.label}</option>`,
      )}</select>
</div>`;
    case 'number':
      if (o.slider) {
        return html`<div class="field field-slider"${show}>
<label for="${id}">${o.label}</label>
<div class="slider-row"><input id="${id}" name="${o.id}" type="range" min="${o.min}" max="${o.max}" step="${o.step}" value="${o.default}"><output for="${id}" data-slider-value>${o.default}${o.unit ? html` ${o.unit}` : ''}</output></div>
</div>`;
      }
      return html`<div class="field"${show}>
<label for="${id}">${o.label}${o.unit ? html` <span class="unit">(${o.unit})</span>` : ''}</label>
<input id="${id}" name="${o.id}" type="number" inputmode="decimal" min="${o.min}" max="${o.max}" step="${o.step}" value="${o.default}">
</div>`;
    case 'text':
      if (o.multiline) {
        return html`<div class="field field-text"${show}>
<label for="${id}">${o.label}</label>
<textarea id="${id}" name="${o.id}" rows="10" spellcheck="false" maxlength="${o.maxChars}">${o.default}</textarea>
</div>`;
      }
      return html`<div class="field"${show}>
<label for="${id}">${o.label}</label>
${o.secret
  ? html`<input id="${id}" name="${o.id}" type="password" autocomplete="new-password" maxlength="${o.maxChars}" value="">`
  : html`<input id="${id}" name="${o.id}" type="text" spellcheck="false" autocomplete="off" maxlength="${o.maxChars}" value="${o.default}">`}
</div>`;
    case 'image':
      return html`<div class="field field-image"${show}>
<label for="${id}">${o.label}</label>
<input id="${id}" name="${o.id}" type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp">
<p class="hint">PNG, JPG or WebP, up to ${formatBytes(o.maxBytes)}.</p>
</div>`;
    case 'region': {
      // The picture and the box are filled in by src/shell/region.ts once a file is chosen. The number boxes do
      // everything the box does, for keyboards and screen readers.
      const page = o.source === 'preview';
      return html`<fieldset class="field field-region" data-region="${o.id}"${o.ratio ? html` data-region-ratio="${o.ratio}"` : ''}${page ? html` data-region-source="preview"` : ''}${o.page ? html` data-region-page="${o.page}"` : ''}${o.initial ? html` data-region-initial="${o.initial.join(',')}"` : ''}${show}>
<legend>${o.label}</legend>
<p class="hint" data-region-empty>${page ? copy.regionPageEmpty : copy.regionEmpty}</p>
<div class="region-stage" data-region-stage data-region-alt="${page ? copy.regionPageImage : copy.regionImage}" hidden>
<div class="region-box" data-region-box tabindex="0" role="group" aria-label="${copy.regionBox}"><span class="region-handle" data-handle="nw"></span><span class="region-handle" data-handle="ne"></span><span class="region-handle" data-handle="sw"></span><span class="region-handle" data-handle="se"></span></div>
</div>
<div class="region-numbers">${(['x', 'y', 'w', 'h'] as const).map(
        (k) => html`<label>${copy.regionField[k]} <input type="number" inputmode="numeric" min="${k === 'w' || k === 'h' ? 1 : 0}" step="1" data-region-n="${k}"></label>`,
      )}</div>
<input type="hidden" id="${id}" name="${o.id}" value="">
</fieldset>`;
    }
    case 'marks':
      // Filled in by src/shell/marks.ts once the page is drawn. Every mark can be moved and changed with the keyboard.
      return html`<fieldset class="field field-marks" data-marks="${o.id}" data-marks-page="${o.page}"${show}>
<legend>${o.label}</legend>
<p class="hint">${copy.marksHelp}</p>
<div class="marks-tools" role="group" aria-label="${o.label}">${(['text', 'white', 'box', 'line'] as const).map(
        (k) => html`<button type="button" class="button button-quiet" data-marks-add="${k}" disabled>${copy.marksAdd[k]}</button>`,
      )}</div>
<div class="marks-props">
<div class="marks-text"><label for="${id}-text">${copy.marksText}</label>
<textarea id="${id}-text" rows="3" maxlength="2000" data-marks-text disabled></textarea></div>
<label>${copy.marksSize} <select data-marks-size disabled>${(['s', 'm', 'l', 'xl'] as const).map(
        (k) => html`<option value="${k}"${k === 'm' ? html` selected` : ''}>${copy.marksSizes[k]}</option>`,
      )}</select></label>
<label>${copy.marksColor} <select data-marks-color disabled>${(['black', 'blue', 'red'] as const).map(
        (k) => html`<option value="${k}">${copy.marksColors[k]}</option>`,
      )}</select></label>
<button type="button" class="button button-quiet" data-marks-delete disabled>${copy.marksDelete}</button>
</div>
<p class="hint" data-marks-empty>${copy.marksEmpty}</p>
<div class="marks-stage" data-marks-stage data-marks-alt="${copy.marksImage}" tabindex="-1" hidden></div>
<p class="hint" data-marks-count aria-live="polite"></p>
<input type="hidden" id="${id}" name="${o.id}" value="">
</fieldset>`;
    case 'form':
      // Filled in by src/shell/formfields.ts once the worker has read the fields.
      return html`<fieldset class="field field-form" data-form="${o.id}"${show}>
<legend>${o.label}</legend>
<p class="hint" data-form-status>${copy.formEmpty}</p>
<div class="form-fields" data-form-fields></div>
<input type="hidden" id="${id}" name="${o.id}" value="">
</fieldset>`;
    case 'signature':
      // Filled in by src/shell/signature.ts. Type is the way to sign without a pointer.
      return html`<fieldset class="field field-signature" data-signature="${o.id}"${show}>
<legend>${o.label}</legend>
<div class="sig-modes">${(['draw', 'type', 'picture'] as const).map(
        (m) => html`<label><input type="radio" name="sig-mode-${o.id}" value="${m}" data-sig-mode${m === 'draw' ? html` checked` : ''}> ${copy.sigModes[m]}</label>`,
      )}</div>
<div class="sig-panel" data-sig-panel="draw">
<canvas class="sig-pad" data-sig-pad width="900" height="300" role="img" aria-label="${copy.sigPad}"></canvas>
<button type="button" class="button button-quiet" data-sig-clear>${copy.sigClear}</button>
</div>
<div class="sig-panel" data-sig-panel="type" hidden>
<label for="${id}-name">${copy.sigName}</label>
<input id="${id}-name" type="text" maxlength="80" autocomplete="name" data-sig-name>
</div>
<div class="sig-panel" data-sig-panel="picture" hidden>
<label for="${id}-file">${copy.sigPicture}</label>
<input id="${id}-file" type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" data-sig-file>
<div class="field-check"><input id="${id}-bg" type="checkbox" checked data-sig-clear-bg><label for="${id}-bg">${copy.sigClearBg}</label></div>
</div>
<label for="${id}-ink">${copy.sigInk}</label>
<select id="${id}-ink" data-sig-ink>${(['black', 'blue'] as const).map((k) => html`<option value="${k}">${copy.sigInks[k]}</option>`)}</select>
</fieldset>`;
    case 'pages':
      // The tiles are made by src/shell/pagegrid.ts once the pages are drawn.
      return html`<fieldset class="field field-pages" data-pages="${o.id}"${show}>
<legend>${o.label}</legend>
<p class="hint">${copy.pagesHelp}</p>
<p class="hint" data-pages-status>${copy.pagesEmpty}</p>
<div class="pages-tools" data-pages-tools hidden>${(['earlier', 'later', 'start', 'end', 'delete', 'undo'] as const).map(
        (a) => html`<button type="button" class="button button-quiet" data-pages-act="${a}" disabled>${copy.pagesAct[a]}</button>`,
      )}</div>
<ol class="page-grid" data-pages-grid></ol>
<input type="hidden" id="${id}" name="${o.id}" value="">
</fieldset>`;
    case 'color':
      return html`<div class="field field-color"${show}>
<label for="${id}">${o.label}</label>
<input id="${id}" name="${o.id}" type="color" value="${o.default}">
</div>`;
    case 'checkbox':
      return html`<div class="field field-check"${show}>
<input id="${id}" name="${o.id}" type="checkbox"${o.default ? html` checked` : ''}>
<label for="${id}">${o.label}</label>
</div>`;
  }
}

function inputArea(t: ToolDefinition, markScript: string): Safe {
  if (t.input.kind === 'text') {
    return html`<div class="field field-text">
<label for="text-input">${t.input.label}</label>
<textarea id="text-input" data-text-input rows="10" spellcheck="false"></textarea>
${t.input.file ? html`<div class="text-file">
<input type="file" id="text-file" class="visually-hidden" data-text-file>
<label for="text-file" class="button">${copy.chooseTextFile}</label>
<span data-text-file-name></span>
<button type="button" class="button button-quiet" data-text-file-clear hidden>${copy.removeLabel}</button>
</div>` : ''}
<p class="limits">${copy.textLimits(t.input)}</p>
</div>`;
  }
  // A generator has no input: its options are all it needs.
  if (t.input.kind === 'none') return html``;
  const input = t.input;
  const accept = input.accepts.includes('any') ? '' : [...new Set(input.accepts.map((k) => ACCEPT_ATTR[k]))].join(',');
  // With files chosen, ToolShell turns this into a small file card (data-filled, docs/design/file-loaded.md).
  // The plain script above it marks a page opened from the home page with files, before the drop zone is drawn, so
  // the card waits for them instead of asking for a file (src/shell/handoff-mark.ts).
  return html`<script src="${markScript}"></script>
<div class="intake" data-intake>
<svg class="wait-frame" aria-hidden="true" focusable="false"><rect class="wait-line" width="100%" height="100%" rx="4" pathLength="1000"></rect></svg>
<div class="dropzone" data-dropzone>
<p class="file-card-tag" data-intake-tag hidden></p>
<span class="chooser"><input type="file" id="file-input" class="visually-hidden"${accept ? html` accept="${accept}"` : ''}${input.multiple ? html` multiple` : ''} data-file-input>
<label for="file-input" class="button button-primary" data-choose>${copy.chooseFiles(input)}</label></span>${input.folders ? html`
<span class="chooser"><input type="file" id="folder-input" class="visually-hidden" webkitdirectory multiple data-folder-input>
<label for="folder-input" class="button" data-choose-folder>${copy.chooseFolder}</label></span>` : ''}${input.camera ? html`
<button type="button" class="button" data-camera-start hidden>${copy.cameraStart}</button>` : ''}
<p class="dropzone-hint"><span class="hint-drop">${copy.dropOnly(input)} </span>${copy.kindsHint(input)}</p>
<p class="runs-here">${copy.runsHere}</p>
</div>${input.camera ? html`
<div class="camera" data-camera hidden>
<video data-camera-video playsinline muted aria-label="${copy.cameraLabel}"></video>
<p class="camera-status" data-camera-status></p>
<div class="camera-actions">
<button type="button" class="button button-primary" data-camera-play hidden>${copy.cameraPlay}</button>
<button type="button" class="button" data-camera-stop>${copy.cameraStop}</button>
</div>
</div>` : ''}
<p class="limits"${input.multiple ? html` data-limits-many` : ''}>${copy.fileLimits(input)}</p>
<ul class="file-list" data-file-list aria-label="Chosen files"></ul>
<p class="intake-more" data-intake-more hidden></p>
</div>`;
}

function limitItems(t: ToolDefinition): Safe {
  if (t.input.kind === 'text') {
    return html`<li>Up to ${formatNumber(t.input.maxChars)} characters of text.</li>
<li>Each run stops after ${Math.round(t.timeoutMs / 1000)} seconds, so a slow job cannot freeze your browser.</li>`;
  }
  if (t.input.kind === 'none') {
    return html`<li>Each run stops after ${Math.round(t.timeoutMs / 1000)} seconds, so a slow job cannot freeze your browser.</li>`;
  }
  const i = t.input;
  const types = i.accepts.includes('any')
    ? html`<li>Any type of file. Desk does not open the files, so it does not check their type.</li>`
    : html`<li>File types: ${i.accepts.map((k) => KIND_LABEL[k]).join(', ')}. Desk reads the first bytes of each file to check its type, so a renamed file is caught.</li>`;
  return html`${types}
<li>Each file can be up to ${formatBytes(i.maxFileBytes)}.${i.multiple ? html` You can add ${formatNumber(i.maxFiles)} files, up to ${formatBytes(i.maxTotalBytes)} together.` : ''}</li>
<li>Each run stops after ${Math.round(t.timeoutMs / 1000)} seconds, so a slow job cannot freeze your browser.</li>`;
}

/**
 * The wait screen (docs/design/wait-screen.md): a pencil line round the stage, the tool's stamp filling with ink,
 * and facts about Desk. The drawing is decoration (aria-hidden); the hidden <progress> and the status line carry the state.
 * All text is here at build time. src/shell/wait.ts only shows, hides and moves things.
 */
/** The facts for one tool: the shared ones, with the tool's own test count second when it has been counted. */
export function toolFacts(t: ToolDefinition): readonly { hero: string; line: string }[] {
  const tests = (counted as Record<string, { tests: number } | undefined>)[t.slug]?.tests;
  if (!tests) return copy.facts;
  const [first, ...rest] = copy.facts;
  return [...(first ? [first] : []), copy.testFact(tests, t.name), ...rest];
}

function waitArea(t: ToolDefinition): Safe {
  const facts = toolFacts(t);
  const n = facts.length;
  return html`<svg class="wait-frame" aria-hidden="true" focusable="false"><rect class="wait-track" width="100%" height="100%" rx="4" pathLength="1000"></rect><rect class="wait-line" data-wait-line width="100%" height="100%" rx="4" pathLength="1000"></rect></svg>
<svg class="wait-pencil" data-wait-pencil aria-hidden="true" focusable="false" viewBox="-28 -38 32 40" width="32" height="40"><g transform="rotate(-35)"><g class="pencil-hand"><rect class="pencil-body" x="-3.5" y="-34" width="7" height="25"></rect><rect class="pencil-end" x="-3.5" y="-39" width="7" height="5"></rect><polygon class="pencil-tip" points="-3.5,-9 3.5,-9 0,0"></polygon></g></g></svg>
<div class="wait-stamp" data-wait-stamp aria-hidden="true"><span class="wait-stamp-pale">${t.stamp}</span><span class="wait-stamp-ink" data-wait-ink data-word="${t.stamp}"></span></div>
<progress class="visually-hidden" data-progress max="100" aria-label="Progress"></progress>
<p class="wait-text" data-wait-text aria-hidden="true">${copy.waitLine(null)}</p>
<section class="facts" aria-label="${copy.factsLabel}" data-facts>
<div class="facts-head">
<p class="facts-label" aria-hidden="true">${copy.factsLabel}</p>
<div class="facts-controls">
<button type="button" class="facts-pause" data-facts-pause aria-label="${copy.factsPause}"><svg class="icon-pause" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><rect x="3" y="2" width="3.5" height="12" rx="1"></rect><rect x="9.5" y="2" width="3.5" height="12" rx="1"></rect></svg><svg class="icon-play" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 2.5v11a1 1 0 0 0 1.5.86l9-5.5a1 1 0 0 0 0-1.72l-9-5.5A1 1 0 0 0 4 2.5z"></path></svg></button>
<div class="facts-dots">${facts.map((_, i) => html`<button type="button" class="facts-dot" data-fact-dot="${i}" aria-label="${copy.factDot(i + 1, n)}"></button>`)}</div>
</div>
</div>
${facts.map((f, i) => html`<div class="fact" data-fact="${i}" hidden><p class="fact-hero"><span class="fact-mark">${f.hero}</span></p><p class="fact-line">${f.line}</p></div>`)}
</section>`;
}

export function toolPageBody(t: ToolDefinition, workerUrl: string, related: readonly ToolDefinition[], markScript: string): Safe {
  const cat = CATEGORIES[t.category];
  // Generators (input kind 'none') work like live tools, with one button to make a new result.
  const generator = t.input.kind === 'none';
  const live = (t.input.kind === 'text' && t.input.live === true) || generator;
  // Large text boxes (multiline text options) sit under the main text box; the rest go in the Options box.
  const boxes = t.options.filter((o) => o.type === 'text' && o.multiline);
  const small = t.options.filter((o) => !(o.type === 'text' && o.multiline));
  return html`<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Desk</a> <span aria-hidden="true">/</span> <a href="/${t.category}">${cat.name}</a> <span aria-hidden="true">/</span> <span aria-current="page">${t.name}</span></nav>
<h1>${t.name}</h1>
<p class="lead">${t.lead} ${copy.promise}</p>

<section class="shell" id="tool" aria-label="${t.name}" data-tool-shell data-worker="${workerUrl}">
<div class="shell-stage" data-stage="input">
${inputArea(t, markScript)}
${boxes.length > 0 ? html`<div class="text-boxes" data-options>${boxes.map((o) => option(o, t.options))}</div>` : ''}
${small.length > 0 ? html`<fieldset class="options" data-options><legend>Options</legend>${small.map((o) => option(o, t.options))}</fieldset>` : ''}
${live ? '' : html`<button type="button" class="button button-primary button-run" data-run>${t.action}</button>`}
${generator ? html`<button type="button" class="button button-primary button-run" data-again>${t.action}</button>` : ''}
</div>
<div class="shell-stage wait" data-stage="busy" hidden>
${live ? html`<progress class="visually-hidden" data-progress max="100" aria-label="Progress"></progress>` : waitArea(t)}
<button type="button" class="button wait-cancel" data-cancel>${copy.cancel}</button>
</div>
<div class="shell-stage shell-result" data-stage="result"${live ? html` data-live` : ''} hidden>
${live ? '' : html`<div class="stamp" aria-hidden="true">${t.stamp}</div>`}
<h2 class="result-heading" tabindex="-1" data-result-heading>${copy.resultHeading}</h2>
<p data-sizes hidden></p>
<p class="notice" data-notice hidden></p>
<ul class="downloads" data-downloads hidden></ul>
<p class="download-all" data-download-all hidden></p>
<dl class="metrics" data-metrics hidden></dl>
<div class="diff" data-diff hidden></div>
<label class="visually-hidden" for="text-output">Result text</label>
<textarea id="text-output" data-text-output rows="10" readonly hidden></textarea>
<p class="text-actions" data-text-actions hidden><button type="button" class="button button-primary" data-copy>${copy.copyText}</button> <a class="button" data-download-text>${copy.download}</a></p>
${live ? '' : html`<button type="button" class="button" data-reset>${copy.startAgain}</button>`}
</div>
<p class="status" role="status" data-status></p>
<p class="error" role="alert" data-error></p>
<p class="report" data-report hidden><a href="${reportLink(t.name)}" data-report-link>${copy.reportProblem}</a></p>
</section>

${installSheet(t)}

<div class="about">
<section data-tool-text>
<h2>How to use ${t.name}</h2>
<ol>${t.howTo.map((s) => html`<li>${s}</li>`)}</ol>
<h2>${generator ? 'How it works' : 'What happens to your file'}</h2>
<ul>${t.whatHappens.map((s) => html`<li>${s}</li>`)}</ul>
</section>
<section data-shared-text>
<h2>Limits</h2>
<ul>${limitItems(t)}</ul>
<h2>Privacy</h2>
<p>${copy.promise} The work happens in your browser, on this device. Desk doesn't set cookies. <span data-tool-text>${t.privacyNote}</span></p>
</section>
<section data-tool-text>
<h2>Questions</h2>
${t.questions.map((q) => html`<h3>${q.q}</h3>
<p>${q.a}</p>
`)}</section>
${related.length > 0 ? html`<section>
<h2>Related tools</h2>
<ul class="related">${related.map((r) => html`<li><a href="/${r.slug}">${r.name}</a></li>`)}</ul>
</section>` : ''}
</div>`;
}

export function toolBreadcrumbLd(t: ToolDefinition): unknown {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Desk', item: canonical('/') },
      { '@type': 'ListItem', position: 2, name: CATEGORIES[t.category].name, item: canonical(`/${t.category}`) },
      { '@type': 'ListItem', position: 3, name: t.name },
    ],
  };
}

const TICK = trusted('<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><path d="M4 10.5l4 4 8-9"></path></svg>');
const SHARE = trusted('<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><path d="M10 2.5v10M6.5 6 10 2.5 13.5 6M6 8.5H4.5v9h11v-9H14"></path></svg>');
const ADD = trusted('<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><rect x="3" y="3" width="14" height="14" rx="3.5"></rect><path d="M10 6.5v7M6.5 10h7"></path></svg>');
const POINTER = trusted('<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" focusable="false"><path d="M10 30 30 10M16 10h14v14"></path></svg>');
const CLOSE = trusted('<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><path d="M5 5l10 10M15 5 5 15"></path></svg>');

/**
 * The offer to install the tool as an app (src/app/app.ts shows it after the tool has worked once): a sheet at the
 * bottom of a phone screen, a panel in the corner on a computer. Tools with no app (test tools) have none.
 */
function installSheet(t: ToolDefinition): Safe | '' {
  if (!APP_LABELS[t.slug]) return '';
  const key = (label: string, icon?: Safe) => html`<span class="install-key">${icon ?? ''}${label}</span>`;
  return html`<aside class="install" aria-label="${copy.installLabel}" data-install data-install-name="${t.name}" hidden>
<div class="install-head"><img class="install-icon" src="${iconPath(t.slug, '192')}" alt="" width="56" height="56" loading="lazy"><div><h2 class="install-title">${copy.installTitle(t.name)}</h2><p data-install-lead></p></div><button type="button" class="install-close" data-install-later aria-label="${copy.installClose}">${CLOSE}</button></div>
<ul class="install-points" data-install-way="prompt">${copy.installPoints(t.name).map((p) => html`<li>${TICK}<span>${p}</span></li>`)}</ul>
<ol class="install-steps" data-install-way="ios" hidden><li><span>${copy.installStepTap} ${key(copy.installIosShare, SHARE)} ${copy.installStepIosShare}</span></li><li><span>${copy.installStepChoose} ${key(copy.installIosAdd, ADD)}</span></li></ol>
<ol class="install-steps" data-install-way="mac-safari" hidden><li><span>${copy.installStepChoose} ${key(copy.installMacFile)} ${copy.installMacFileWhere}</span></li><li><span>${copy.installStepChoose} ${key(copy.installMacAdd)}</span></li></ol>
<span class="install-pointer" data-install-way="in-app" aria-hidden="true" hidden>${POINTER}</span>
<p class="install-foot" data-install-foot hidden></p>
<div class="install-row"><button type="button" class="button button-primary" data-install-button hidden>${copy.installButton}</button><button type="button" class="button button-quiet" data-install-later>${copy.installLater}</button></div>
</aside>`;
}
