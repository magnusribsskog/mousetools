# MouseTools

A Chrome extension with two local tools for what sits under your pointer:

- **AutoClicker 0.5.25** attaches a visible clicker to an element you choose. It can click at an interval, hold a button, or act when a second element meets a condition. It saves the chosen element's fingerprint, re-finds it after a page change, and stops rather than guessing when identity cannot be established. Clickers restore armed but stopped unless you opt into restart on page load.
- **Piercer 0.7.0** temporarily lets a click reach a visible control when another page layer covers it. A cursor ring, outline, and readout show the proposed recipient and pierced layers. Press Esc to restore the page; `f` freezes the current view.

This is the unpacked Manifest V3 build, **MouseTools 0.6.11**. It is not yet on the Chrome Web Store. Everything runs in the browser; there is no analytics or network transport in the extension.

## AutoClicker: repairs with a boundary

Right-click a page and choose **Pick element to auto-click**, then select the control. The clicker records identifying evidence such as a declared id, text, surrounding link, classes, and position. If the page replaces or moves the element, a candidate must clear the match threshold without a tie. Accepted repairs are announced and saved; the original fingerprint remains as a baseline so repeated small repairs cannot wander indefinitely. A changed direct `aria-label` stops a click instead of silently adopting a new action name. The tool cannot prove the effect of an unlabelled button from the page's markup alone; use stop-after limits and review the target on consequential pages.

A fresh clicker stops after ten minutes unless you change the setting. STOP ALL is available in the popup and with `Alt+Shift+S`. The extension dispatches synthetic clicks, which some sites ignore (`isTrusted: false`).

## Install locally

1. Open `chrome://extensions` and enable **Developer mode**.
2. Select **Load unpacked** and choose this repository's `mousetools/` directory.
3. Open the popup to see AutoClicker and Piercer controls.
4. Under the extension's **Details → Site access**, choose specific sites if you do not want it available on every permitted site.

Reload the extension after updating its files. Reinstalling removes Chrome's local storage for that extension ID, including saved clickers.

The manifest requests `contextMenus`, `storage`, `scripting`, and access to all URLs. AutoClicker can operate in frames; Piercer inspects the visible page layers while enabled. Chrome's site-access control can narrow where either tool runs. See [PRIVACY.md](PRIVACY.md) and [site access](docs/SITE-ACCESS.md).

## Test the code

The `test/` folder holds browser fixtures for both tools. The HTML harnesses stub `chrome.*` and drive the real content scripts; the three load tests start the real unpacked extension in headless Chromium and drive it over the DevTools protocol.

```sh
chrome --headless=new --no-sandbox --window-size=1400,1000 \
  --virtual-time-budget=120000 \
  --dump-dom file:///absolute/path/to/MouseTools/test/harness.html
node test/extension-loadtest.mjs
```

Set `--window-size`: the headless default viewport is too small for some fixtures. The load tests need a Chromium that allows `--load-extension` (the Playwright build or Chrome for Testing; branded Chrome 137 and later ignores it). They use `CHROME` if set, and otherwise the newest Playwright Chromium they can find (`npx playwright install chromium`).

Results on this release, 3 December 2026: every fixture green, 392 of 392 checks, on Windows with Chrome for Testing 158 and Node 26; each load test passed three runs out of three. On a small Linux VM the load tests can take longer to start Chromium; they wait for what they need rather than for a fixed time.

| Fixture | What it covers | Checks |
| --- | --- | --- |
| `harness.html` | AutoClicker, end to end | 197 |
| `identity-regression-harness.html` | re-finding a control without drifting to the wrong one | 35 |
| `compiled-dom-harness.html` | AutoClicker on a compiled, generated DOM | 31 |
| `oracle-harness.html` | Piercer, cross-checked by an independent detector | 28 |
| `aim-harness.html` | aiming and re-binding a clicker | 23 |
| `acts-on-harness.html` | conditional clicks on a second element | 19 |
| `pick-card-harness.html` | the pick card | 17 |
| `extension-loadtest.mjs` | the real extension in headless Chromium | 13 |
| `autostart-loadtest.mjs` | restart on page load, real extension | 8 |
| `sound-loadtest.mjs` | tab muting, real extension | 8 |
| `occlusion-harness.html` | whether a control can actually be reached | 7 |
| `generated-id-harness.html` | framework-generated ids | 6 |

Automated fixtures are not a substitute for real sites; report what you find.

The retired Inspector is not part of the extension. It survives only as `test/instruments/inspector.js`, an independent detector the oracle and compiled-DOM harnesses use to cross-check Piercer.

## Licence

Free for personal use, hobby projects, research, education and nonprofits,
and for commercial use by organisations of up to 10 people. Larger
organisations need a commercial licence: contact **magnus.ribsskog@gmail.com**.

The full terms are in [LICENSE](LICENSE): the PolyForm Noncommercial License
1.0.0, plus the small-organisation permission stated at its top.

## Credits

Made by Magnus Ribsskog, with Florence and Sophie: persistent, multimodal AIs
running on Claude and Codex.
