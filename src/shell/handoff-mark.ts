// The one script a tool page runs before it is drawn (a plain, blocking <script> just above the drop zone).
//
// A tool opened from the home page with files has HANDOFF_HASH in its address. ToolShell only runs once the page is
// parsed and its module scripts have loaded, so without this the browser would first draw the empty "Choose a file"
// box, then swap it for the file a moment later. This marks the page at once, and site.css draws the waiting card
// instead (docs/design/file-loaded.md). ToolShell takes over from there: it still checks the address itself.
import { HANDOFF_HASH } from './handoff.ts';

if (location.hash === HANDOFF_HASH) document.documentElement.setAttribute('data-handoff', '');
