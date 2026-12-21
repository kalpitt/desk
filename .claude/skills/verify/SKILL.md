---
name: verify
description: How to check a Desk change the way a visitor would. Use after changing a tool, a page or its wording, before marking a pull request ready.
---

# Verify a change

1. Run `scripts/check.sh`. While working, run only the tool you touched:
   `npx playwright test tests/e2e/<tool>.spec.ts --project=chromium`. In a cloud session put
   `PW_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium` in front.
2. Use the tool like a visitor: `npm run build`, then `npm run serve`, open
   `http://127.0.0.1:8788/<tool>`, choose a made-up file, press the button, download the result.
3. Open the result with something other than our own code. Is it the right type? Is it smaller, if
   the page says so? Is text still selectable? Did Hindi and ₹ survive?
4. Try one bad file (damaged, locked, wrong type) and Cancel. The message should say what to do.
5. Look at the page at phone width (390 px) and on a computer.
6. The browser console must be clean, with no request to another site.

Traps: `npm run serve` and the browser tests both use port 8788, so stop one before the other.
Firefox and WebKit run only where they are installed. CI always runs them.
