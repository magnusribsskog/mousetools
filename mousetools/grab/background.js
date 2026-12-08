// MouseTools — Grab · background (imported by ../background.js)
//
// "Image under the pointer…" in the right-click menu. Sites put a clear
// layer over a picture so right-click lands on nothing, or draw it as a CSS
// background, or on a canvas. Grab looks through every layer under the
// point where you right-clicked and lists the images it finds, each with:
//   - Save original: the file the page itself loaded, unchanged.
//   - Save as shown: the pixels on your screen, cropped to that image.
//   - Open: the original in a new tab.
//
// THE LINE (README, "What MouseTools will not do"): only what the page has
// already loaded and shown you. Grab fetches the exact URL the page used,
// never a hunted-for larger or unwatermarked one, and it does not remove
// watermarks. Protected (DRM) video comes out black, as the browser renders
// it to any screenshot, and that is left alone.
//
// The menu item itself is created in autoclicker/background.js, inside the
// same removeAll() callback as AutoClicker's two, so creation never races.
// The page half (grab/content.js) is injected only when you choose the item.

// Bytes to a data: URL. Service workers have no FileReader or
// URL.createObjectURL, so base64 by hand, in chunks.
function toDataUrl(buf, type) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return "data:" + (type || "application/octet-stream") + ";base64," + btoa(bin);
}

const GRAB_MAX_BYTES = 40 * 1024 * 1024;

// The original file. From the worker, not the page: the extension holds
// host access, so the page's cross-origin rules do not stop it reading an
// image the page has already displayed.
async function grabFetch(url) {
    if (!/^https?:/i.test(url)) return { error: "not a web address" };
    try {
        const r = await fetch(url, { credentials: "include", cache: "force-cache" });
        if (!r.ok) return { error: `the server answered ${r.status}` };
        const buf = await r.arrayBuffer();
        if (buf.byteLength > GRAB_MAX_BYTES) return { error: "larger than 40 MB" };
        const type = (r.headers.get("content-type") || "").split(";")[0].trim();
        return { dataUrl: toDataUrl(buf, type), type, size: buf.byteLength };
    } catch (e) {
        return { error: "it could not be fetched (" + (e && e.message || e) + ")" };
    }
}

async function grabAt(tabId, frameId) {
    const target = { tabId, frameIds: [frameId] };
    try {
        await chrome.scripting.executeScript({ target, files: ["grab/content.js"] });
        const [r] = await chrome.scripting.executeScript({
            target, func: () => window.__MTG ? window.__MTG.openAtLast() : "missing"
        });
        if (r && r.result === "no-point")
            toast(tabId, frameId, "MouseTools was reloaded. Refresh this page (F5) to use it here.");
        return r && r.result;
    } catch (_) {
        toast(tabId, frameId, "MouseTools cannot run on this page.");
        return "unreachable";
    }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== "mt-grab" || !tab || tab.id == null) return;
    grabAt(tab.id, info.frameId || 0);
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || !sender.tab) return;
    if (msg.type === "GRAB_FETCH") {
        grabFetch(String(msg.url)).then(reply);
        return true;
    }
    if (msg.type === "GRAB_SHOT") {
        // What is on screen in this tab's window, as PNG. The page half hides
        // MouseTools' own layers first and crops afterwards.
        chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" })
            .then(dataUrl => reply({ dataUrl }), e => reply({ error: String(e && e.message || e) }));
        return true;
    }
    if (msg.type === "GRAB_OPEN" && /^https?:/i.test(String(msg.url))) {
        chrome.tabs.create({ url: String(msg.url), index: sender.tab.index + 1, openerTabId: sender.tab.id });
    }
});
