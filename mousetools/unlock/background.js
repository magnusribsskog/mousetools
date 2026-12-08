// MouseTools — Unlock · background (imported by ../background.js)
//
// Owns which tabs are unlocked, and for which site. Per tab AND per site:
// unlocking a shop's image gallery should not follow you, in the same tab,
// into a web editor whose own right-click and paste you need. A "site" is the
// top-level page's origin; every frame computes it (location.ancestorOrigins)
// and asks, so frames inside an unlocked page unlock with it.
//
// storage.session, like Piercer's mode: survives the worker idling out, ends
// with the browser.

const UNLOCK_KEY = (tabId) => "unlock:tab:" + tabId;

async function unlockedSites(tabId) {
    const got = await chrome.storage.session.get(UNLOCK_KEY(tabId));
    return got[UNLOCK_KEY(tabId)] || [];
}

async function setUnlock(tabId, site, on) {
    const sites = new Set(await unlockedSites(tabId));
    if (on) sites.add(site); else sites.delete(site);
    if (sites.size) await chrome.storage.session.set({ [UNLOCK_KEY(tabId)]: [...sites] });
    else await chrome.storage.session.remove(UNLOCK_KEY(tabId));
    chrome.tabs.sendMessage(tabId, { type: "UNLOCK_SET", site, on }).catch(() => {});
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg) return;
    if (msg.type === "UNLOCK_ASK" && sender.tab && sender.tab.id != null) {
        unlockedSites(sender.tab.id).then(s => reply({ on: s.includes(msg.site) }), () => reply({ on: false }));
        return true;
    }
    if (msg.type === "UNLOCK_SETTAB" && msg.tabId != null && msg.site) {
        setUnlock(msg.tabId, msg.site, !!msg.on).then(() => reply(true), () => reply(false));
        return true;
    }
    if (msg.type === "UNLOCK_GET" && msg.tabId != null) {
        unlockedSites(msg.tabId).then(s => reply({ sites: s }), () => reply({ sites: [] }));
        return true;
    }
});

chrome.tabs.onRemoved.addListener((tabId) => {
    chrome.storage.session.remove(UNLOCK_KEY(tabId)).catch(() => {});
});
