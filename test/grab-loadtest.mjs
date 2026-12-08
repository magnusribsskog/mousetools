// MouseTools — load test for Unlock and Grab (MouseTools 0.7.0), on the REAL
// unpacked extension in headless Chromium, against two local origins: the
// page's, and an image server's with no CORS headers.
//
//   node test/grab-loadtest.mjs          (CHROME=/path/to/chromium to override)
//
// The page does what hostile pages do: cancels right-click and copy, turns
// off selection, and lays a transparent cover over a photo. Checked: Unlock
// on, through a reload, and off again; Grab finds the photo under the cover,
// a CSS background and a canvas; "Save original" fetches the cross-origin
// file byte for byte; "Save as shown" crops the screen to the photo.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { chromePath } from "./find-chrome.mjs";

const B = chromePath();
const EXT = join(dirname(fileURLToPath(import.meta.url)), "..", "mousetools");
const S = mkdtempSync(join(tmpdir(), "mt-grab-"));

// A PNG by hand: left half red, right half blue, so a crop can be checked by colour.
function png(w, h, px) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = px(x, y); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const PHOTO = png(200, 120, (x) => x < 100 ? [255, 0, 0] : [0, 0, 255]);
const BG = png(40, 40, () => [0, 160, 0]);

const listen = (handler) => new Promise(r => { const s = createServer(handler); s.listen(0, "127.0.0.1", () => r(s)); });
const imgSrv = await listen((req, res) => {
  req.url = req.url.split("?")[0];
  if (req.url === "/photo.png") { res.writeHead(200, { "content-type": "image/png" }); return res.end(PHOTO); }
  if (req.url === "/bg.png") { res.writeHead(200, { "content-type": "image/png" }); return res.end(BG); }
  res.writeHead(404); res.end();
});
const IMG = `http://127.0.0.1:${imgSrv.address().port}`;
const PAGE_HTML = `<!DOCTYPE html><html><body style="margin:0;user-select:none;-webkit-user-select:none">
<img id="photo" src="${IMG}/photo.png" width="200" height="120" style="position:absolute;left:20px;top:20px">
<div id="cover" style="position:absolute;left:20px;top:20px;width:200px;height:120px;z-index:5"></div>
<div id="bg" style="position:absolute;left:300px;top:20px;width:80px;height:80px;background:url(${IMG}/bg.png)"></div>
<canvas id="cv" width="60" height="40" style="position:absolute;left:20px;top:200px"></canvas>
<p id="txt" style="position:absolute;left:20px;top:300px">Select me if you can.</p>
<div id="viewer" style="position:absolute;left:420px;top:20px;width:160px;height:100px;overflow:hidden">
  <img id="ghost" src="${IMG}/photo.png?ghost" style="pointer-events:none;width:200px;height:120px"></div>
<div id="pebg" style="position:absolute;left:420px;top:150px;width:80px;height:80px;pointer-events:none;background:url(${IMG}/bg.png?pe)"></div>
<script>
  window.copyBlocked = 0;
  document.addEventListener("contextmenu", e => e.preventDefault());
  document.addEventListener("copy", e => { e.preventDefault(); window.copyBlocked++; });
  const g = document.getElementById("cv").getContext("2d"); g.fillStyle = "#ff00ff"; g.fillRect(0, 0, 60, 40);
</script></body></html>`;
const pageSrv = await listen((req, res) => { res.writeHead(200, { "content-type": "text/html" }); res.end(PAGE_HTML); });
const SITE = `http://127.0.0.1:${pageSrv.address().port}`;

const PORT = 9300 + Math.floor(Math.random() * 90);
const chrome = spawn(B, ["--headless=new", "--no-sandbox", `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${S}/prof`, `--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`,
  "--window-size=1000,700", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, init) => (await fetch(`http://127.0.0.1:${PORT}` + p, init)).json();
let id = 0;
function conn(ws) {
  const w = new WebSocket(ws), pend = new Map(), events = [];
  w.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else events.push(m); };
  const ready = new Promise(r => w.onopen = r);
  return { ready, events, send: (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); w.send(JSON.stringify({ id: i, method, params })); }), close: () => w.close() };
}
const out = []; const ok = (n, c, d = "") => out.push(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  — " + d}`);
const val = r => r && r.result && r.result.result ? r.result.result.value : undefined;

try {
  // The worker: ask each background.js for its manifest name (Chrome for Testing ships its own).
  let sw = null;
  for (let i = 0; i < 120 && !sw; i++) {
    try { for (const t of (await J("/json/list")).filter(t => t.type === "service_worker" && /\/background\.js$/.test(t.url))) {
      const c = conn(t.webSocketDebuggerUrl); await c.ready;
      const n = val(await c.send("Runtime.evaluate", { expression: "chrome.runtime.getManifest().name", returnByValue: true }));
      c.close(); if (n === "MouseTools") { sw = t; break; } } } catch {}
    if (!sw) await sleep(250);
  }
  ok("service worker started", !!sw);
  const W = conn(sw.webSocketDebuggerUrl); await W.ready;
  const ev = async (expr) => val(await W.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }));
  ok("Grab's worker loaded", (await ev("[typeof grabAt, typeof grabFetch].join()")) === "function,function");
  const unlockSites = (list) => ev(`chrome.storage.local.set({ "unlock:sites": ${JSON.stringify(list)} })`);

  // Open the page now that the extension is up, so content scripts are registered.
  const tab = await J(`/json/new?${SITE}/`, { method: "PUT" });
  const P = conn(tab.webSocketDebuggerUrl); await P.ready;
  await P.send("Runtime.enable"); await P.send("Page.enable");
  const isoNow = async () => {
    for (let i = 0; i < 120; i++) {
      const ctx = P.events.filter(e => e.method === "Runtime.executionContextCreated").map(e => e.params.context)
        .filter(c => c.auxData && c.auxData.type === "isolated" && c.auxData.isDefault === false).pop();
      if (ctx) { const r = val(await P.send("Runtime.evaluate", { expression: "!!(window.__MTU && window.__MT)", contextId: ctx.id, returnByValue: true }));
                 if (r) return ctx; }
      await sleep(125);
    }
    return null;
  };
  let iso = await isoNow();
  ok("Unlock's content script runs on the page", !!iso);
  const inIso = async (expr) => val(await P.send("Runtime.evaluate", { expression: expr, contextId: iso.id, awaitPromise: true, returnByValue: true }));
  const inPage = async (expr) => val(await P.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }));
  const tabId = await ev(`chrome.tabs.query({}).then(t => t.find(x => (x.url || x.pendingUrl || "").startsWith("${SITE}")).id)`);
  await ev(`chrome.tabs.update(${tabId}, { active: true })`);
  ok("frames name the site as the page's origin", (await inIso("window.__MTU.site")) === SITE, await inIso("window.__MTU.site"));

  const rightClick = (x, y) => inPage(`(() => { const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: ${x}, clientY: ${y} });
      document.elementFromPoint(${x}, ${y}).dispatchEvent(e); return e.defaultPrevented; })()`);
  const copy = () => inPage(`(() => { const e = new Event("copy", { bubbles: true, cancelable: true }); document.getElementById("txt").dispatchEvent(e); return window.copyBlocked; })()`);

  ok("locked: the page cancels right-click", (await rightClick(70, 60)) === true);
  ok("locked: the page's copy handler runs", (await copy()) === 1);

  await unlockSites([SITE]); await sleep(300);
  ok("switching it on shows the notice", (await inPage("!!document.getElementById('mousetools-unlock-note')")) === true);
  ok("unlocked: right-click is no longer cancelled", (await rightClick(70, 60)) === false);
  ok("unlocked: the page's copy handler never sees the copy", (await copy()) === 1);
  ok("unlocked: text is selectable again", (await inPage(`getComputedStyle(document.getElementById("txt")).userSelect`)) === "text");
  ok("AutoClicker still hears right-clicks while unlocked", (await inIso("typeof window.__MT_CTX_FEED")) === "function");

  const seen = P.events.length; await P.send("Page.reload"); await sleep(300);
  P.events.splice(0, seen); iso = await isoNow();
  let stuck = false;
  for (let i = 0; i < 40 && !stuck; i++) { stuck = await inIso("window.__MTU.on"); if (!stuck) await sleep(100); }
  ok("Unlock stays on for this site through a reload", stuck === true);
  ok("a remembered site loads quietly: no notice on every page", (await inPage("!!document.getElementById('mousetools-unlock-note')")) === false);
  ok("the site is remembered in storage.local", JSON.stringify(await ev(`chrome.storage.local.get("unlock:sites").then(v => v["unlock:sites"])`)) === JSON.stringify([SITE]));
  ok("and still works after it", (await rightClick(70, 60)) === false);

  // Grab: right-click over the covered photo, then the menu item's own path.
  await rightClick(70, 60);
  const n = await ev(`grabAt(${tabId}, 0)`);
  const found = await inIso("JSON.stringify(window.__MTG.lastFound)");
  ok("Grab finds the photo under the transparent cover", n >= 1 && /photo\.png/.test(found) && /"under":1/.test(found), found);
  ok("the card is on the page", (await inPage("!!document.getElementById('mousetools-grab-root')")) === true);
  const orig = await inIso(`window.__MTG.saveOriginalAt(0).then(() => [window.__MTG.lastSaved.name, window.__MTG.lastSaved.size, window.__MTG.lastSaved.type].join())`);
  ok("Save original fetches the cross-origin file byte for byte", orig === `photo.png,${PHOTO.length},image/png`, orig);
  const shown = await inIso(`window.__MTG.saveAsShownAt(0).then(async () => {
      const s = window.__MTG.lastSaved, bm = await createImageBitmap(s.blob);
      const c = new OffscreenCanvas(bm.width, bm.height), g = c.getContext("2d"); g.drawImage(bm, 0, 0);
      const L = g.getImageData(Math.floor(bm.width * .25), Math.floor(bm.height / 2), 1, 1).data;
      const R = g.getImageData(Math.floor(bm.width * .75), Math.floor(bm.height / 2), 1, 1).data;
      return [s.name, bm.width / devicePixelRatio, bm.height / devicePixelRatio, L[0] > 200 && L[2] < 60, R[2] > 200 && R[0] < 60].join();
    }, e => "error: " + e.message)`);
  ok("Save as shown crops the screen to the photo (red left, blue right)", shown === "photo-as-shown.png,200,120,true,true", shown);
  await inIso("window.__MTG.close()");

  await rightClick(340, 60); await ev(`grabAt(${tabId}, 0)`);
  const bgf = await inIso("JSON.stringify(window.__MTG.lastFound)");
  ok("Grab finds a CSS background image", /"kind":"background image"/.test(bgf) && /bg\.png/.test(bgf), bgf);
  await inIso("window.__MTG.close()");
  await rightClick(40, 215); await ev(`grabAt(${tabId}, 0)`);
  const cvs = await inIso(`window.__MTG.saveOriginalAt(0).then(() => window.__MTG.lastFound[0].kind + "," + window.__MTG.lastSaved.type)`);
  ok("Grab saves a canvas as PNG", cvs === "canvas,image/png", cvs);
  await inIso("window.__MTG.close()");

  // The Flickr shape (2026-12-08): an image the mouse cannot reach (pointer-events: none) is
  // invisible to elementsFromPoint, so Grab must also look by box.
  await rightClick(480, 60); await ev(`grabAt(${tabId}, 0)`);
  const gh = await inIso("JSON.stringify(window.__MTG.lastFound)");
  ok("Grab finds an image that ignores the mouse", /photo\.png\?ghost/.test(gh) && /"hidden":true/.test(gh), gh);
  const ghs = await inIso(`window.__MTG.saveOriginalAt(0).then(() => window.__MTG.lastSaved.size)`);
  ok("and saves its original", ghs === PHOTO.length, String(ghs));
  await inIso("window.__MTG.close()");
  await rightClick(450, 180); await ev(`grabAt(${tabId}, 0)`);
  const pb = await inIso("JSON.stringify(window.__MTG.lastFound)");
  ok("and a background image that ignores the mouse", /bg\.png\?pe/.test(pb), pb);
  await inIso("window.__MTG.close()");
  await rightClick(700, 400); await ev(`grabAt(${tabId}, 0)`);
  ok("and still finds nothing on bare page", (await inIso("window.__MTG.lastFound.length")) === 0);
  await inIso("window.__MTG.close()");

  // Per site, every tab: a second tab of the same site opens unlocked.
  const tab2 = await J(`/json/new?${SITE}/second`, { method: "PUT" });
  const P2 = conn(tab2.webSocketDebuggerUrl); await P2.ready; await P2.send("Runtime.enable");
  let on2 = false;
  for (let i = 0; i < 80 && !on2; i++) {
    for (const c of P2.events.filter(e => e.method === "Runtime.executionContextCreated").map(e => e.params.context)
                     .filter(c => c.auxData && c.auxData.type === "isolated")) {
      if (val(await P2.send("Runtime.evaluate", { expression: "!!(window.__MTU && window.__MTU.on)", contextId: c.id, returnByValue: true }))) on2 = true;
    }
    if (!on2) await sleep(125);
  }
  ok("a second tab of the same site opens unlocked", on2);
  P2.close(); await J(`/json/close/${tab2.id}`).catch(() => {});

  // Forgetting it on the options page locks the open page at once.
  const ext = sw.url.split("/")[2];
  const op = await J(`/json/new?chrome-extension://${ext}/options.html`, { method: "PUT" });
  const O = conn(op.webSocketDebuggerUrl); await O.ready; await O.send("Runtime.enable");
  let listed = "";
  for (let i = 0; i < 40 && !listed.includes(SITE); i++) { listed = val(await O.send("Runtime.evaluate", { expression: "document.getElementById('unlocked').textContent", returnByValue: true })) || ""; if (!listed.includes(SITE)) await sleep(125); }
  ok("the options page lists the unlocked site", listed.includes(SITE), listed);
  await O.send("Runtime.evaluate", { expression: "document.querySelector('#unlocked button').click()" }); await sleep(400);
  O.close();
  ok("forgotten there: the open page cancels right-click again", (await rightClick(70, 60)) === true);
  ok("and its selection rule is back", (await inPage(`getComputedStyle(document.getElementById("txt")).userSelect`)) === "none");
  W.close(); P.close();
} catch (e) { out.push("FAIL  harness crashed: " + e.stack); }
chrome.kill(); imgSrv.close(); pageSrv.close();
const fails = out.filter(l => l.startsWith("FAIL")).length;
process.exitCode = fails ? 1 : 0;
console.log((fails ? `${out.length - fails} passed, ${fails} FAILED` : `ALL PASS (${out.length})`) + "\n" + out.join("\n"));
