// Where the load tests find a Chromium that allows --load-extension.
// CHROME wins; otherwise the newest Playwright Chromium in its cache.
// Branded Chrome 137+ ignores --load-extension, so it is never a fallback.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { homedir, platform } from "node:os";

const BIN = {
  linux: ["chrome-linux64", "chrome"],
  darwin: ["chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"],
  win32: ["chrome-win", "chrome.exe"],
};

const CACHE = {
  linux: join(homedir(), ".cache", "ms-playwright"),
  darwin: join(homedir(), "Library", "Caches", "ms-playwright"),
  win32: join(process.env.LOCALAPPDATA || homedir(), "ms-playwright"),
};

export function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const os = platform(), cache = CACHE[os], bin = BIN[os];
  const builds = cache && existsSync(cache)
    ? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d))
        .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
    : [];
  for (const b of builds) {
    const p = join(cache, b, ...bin);
    if (existsSync(p)) return p;
  }
  console.error("No Chromium found. Run `npx playwright install chromium`, " +
    "or set CHROME=/path/to/chromium (Chrome for Testing works; branded Chrome 137+ does not).");
  process.exit(2);
}
