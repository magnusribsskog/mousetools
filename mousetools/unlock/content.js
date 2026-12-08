// MouseTools — Unlock · content script (document_start, every frame)
//
// Gives back right-click, text selection, copy and paste on a page that
// takes them away. Switched on from the popup for this tab and this site; it
// stays on as you move around the site in that tab, and nowhere else.
//
// HOW. Pages block these by listening for the event and cancelling it
// (contextmenu, selectstart, copy, cut, paste, dragstart), or with
// `user-select: none`. This script runs before any of the page's own
// scripts, so its listener on window, capture phase, is the first listener
// the event meets anywhere. When the tab is unlocked it stops the event
// there: the page's handlers never run, so nothing can cancel it, and the
// browser does its normal thing. A stylesheet puts selection back.
//
// WHAT IT DOES NOT DO. It gives you the browser's ordinary right-click,
// selection and clipboard on what the page already shows. It does not
// reveal hidden content, and it is not a way past a paywall: see "What
// MouseTools will not do" in the README.
//
// THE COST, said up front: while it is on, the page's own right-click menu,
// copy handling and paste handling are off too. A web editor (a document or
// spreadsheet app) can misbehave. That is why it is a switch, per tab.
//
// It always does one other small thing, on or off: it remembers where the
// last right-click happened (window.__MT_LAST_CTX), which "Image under the
// pointer" needs, because the menu API reports which item was chosen but not
// where.

(() => {
    "use strict";
    if (window.__MTU_LOADED) return;
    window.__MTU_LOADED = true;

    const hasChrome = typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage;
    const EVENTS = ["contextmenu", "selectstart", "copy", "cut", "paste", "dragstart"];
    const OUR_HOSTS = new Set(["mousetools-root", "mousetools-piercer-root", "mousetools-grab-root",
                               "mousetools-unlock-note"]);
    let on = false;
    // The site this frame belongs to: the top-level page's origin.
    const anc = location.ancestorOrigins;
    const SITE = anc && anc.length ? anc[anc.length - 1] : location.origin;

    // Our own UI (AutoClicker icons are configured by right-click) must keep
    // its events: never stop one whose path runs through a MouseTools host.
    const ours = (e) => e.composedPath().some(n => n && n.id && OUR_HOSTS.has(n.id));

    function guard(e) {
        if (e.type === "contextmenu")
            window.__MT_LAST_CTX = { clientX: e.clientX, clientY: e.clientY, pageX: e.pageX, pageY: e.pageY };
        if (!on || ours(e)) return;
        // AutoClicker records the right-click point in its own document-level
        // listener, which this stop would hide from it. Feed it directly.
        if (e.type === "contextmenu" && typeof window.__MT_CTX_FEED === "function") {
            try { window.__MT_CTX_FEED(e); } catch (_) {}
        }
        e.stopImmediatePropagation();
    }
    for (const t of EVENTS) addEventListener(t, guard, true);

    const css = document.createElement("style");
    css.id = "mousetools-unlock-css";
    css.textContent =
        "*, *::before, *::after { -webkit-user-select: text !important; user-select: text !important;" +
        " -webkit-touch-callout: default !important; }";

    // A short, plain notice when it switches on, in the top frame only: a
    // tool that changes how the page behaves says so (nothing silent).
    function announce() {
        if (window !== window.top) return;
        const put = () => {
            const host = document.createElement("div");
            host.id = "mousetools-unlock-note";
            host.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:2147483647;";
            const r = host.attachShadow({ mode: "open" });
            r.innerHTML = `<style>
                div { font: 12px/1.5 monospace; color: #eee; background: #1a1a1a; border: 1px solid #c56cf0;
                      border-radius: 4px; padding: 6px 10px; box-shadow: 0 2px 10px rgba(0,0,0,.4);
                      transition: opacity .4s; }
                b { color: #c56cf0; font-weight: 700; }</style>
                <div><b>MouseTools</b> · right-click, select and copy unlocked on this tab</div>`;
            document.documentElement.appendChild(host);
            setTimeout(() => { r.querySelector("div").style.opacity = "0"; }, 3500);
            setTimeout(() => host.remove(), 4000);
        };
        if (document.documentElement) put();
        else addEventListener("DOMContentLoaded", put, { once: true });
    }

    function set(want) {
        if (want === on) return;
        on = want;
        if (on) {
            (document.head || document.documentElement).appendChild(css);
            announce();
        } else css.remove();
    }

    if (hasChrome) {
        chrome.runtime.onMessage.addListener((msg) => {
            if (msg && msg.type === "UNLOCK_SET" && msg.site === SITE) set(!!msg.on);
        });
        try {
            chrome.runtime.sendMessage({ type: "UNLOCK_ASK", site: SITE })
                .then((r) => { if (r && r.on) set(true); }, () => {});
        } catch (_) { /* extension reloaded under us: stay as we are */ }
    }

    window.__MTU = { set, site: SITE, get on() { return on; } };   // read by the popup and the tests
})();
