// MouseTools — Piercer · background (imported by ../background.js)
//
// One job: own per-tab on/off and broadcast it to every frame, so an
// iframe pierces together with the page around it.
//
// MV3 workers idle out and lose the Map. Fine: MTP_SET carries an
// absolute on/off, never a toggle, so a stale assumption re-synchronizes
// on the next broadcast.
//
// Merged 2026-09-23. The toolbar button now opens the shared popup, so the
// switch arrives three ways: Alt+Shift+P, the popup (MTP_SETTAB, an absolute
// on/off decided from the page's own state, which outlives this worker's
// memory), and Esc on the page (MTP_EXITED). The "ON" badge is gone: the
// badge is AutoClicker's click counter, and Piercer announces itself on the
// page, per doctrine 1.

const modeByTab = new Map();   // tabId → bool (best effort, see above)

function setMode(tabId, on) {
    modeByTab.set(tabId, on);
    chrome.tabs.sendMessage(tabId, { type: "MTP_SET", on }).catch(() => {});
}

chrome.commands.onCommand.addListener((cmd) => {
    if (cmd !== "mtp-toggle") return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (tab && tab.id) setMode(tab.id, !modeByTab.get(tab.id));
    });
});

chrome.runtime.onMessage.addListener((msg, sender) => {
    if (!msg) return;
    // Esc in any frame stops the whole tab — the frame reports, we broadcast.
    if (msg.type === "MTP_EXITED" && sender.tab && sender.tab.id)
        setMode(sender.tab.id, false);
    if (msg.type === "MTP_SETTAB" && msg.tabId)
        setMode(msg.tabId, !!msg.on);
});

// Navigation kills the content scripts; the mode dies with them, and the
// peels die with the document.
chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status === "loading") modeByTab.set(tabId, false);
});
chrome.tabs.onRemoved.addListener((tabId) => modeByTab.delete(tabId));
