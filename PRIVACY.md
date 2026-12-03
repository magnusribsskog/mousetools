# MouseTools privacy note

MouseTools has no analytics, account, remote code, or network transport in its extension scripts. Its content scripts are injected on sites Chrome permits; Chrome's site-access setting can restrict those sites. No page content or saved clicker data is sent to us.

AutoClicker stores your chosen clickers in `chrome.storage.local`, keyed by page origin and path. A record includes position, interval and stop settings, action and sensor settings, and fingerprints of the chosen controls. A fingerprint can contain a short visible text label, an element id or test id, classes, CSS path, surrounding link path, and position. These are used to re-find the controls after the page changes. The suite also stores your arm/restart preference, sound preference, and Piercer legend preference locally. Temporary per-tab mute state uses `chrome.storage.session` and ends with the browser session.

Piercer examines page layers under the pointer while it is enabled and keeps its short diagnostic log in page memory. It does not persist a browsing history. AutoClicker observes the page enough to find saved controls and respond to your actions; Piercer responds to the visible layer under the pointer. Neither tool sends these observations to a server.

The manifest requests `contextMenus` to create clickers, `storage` for local settings and saved clickers, `scripting` for cross-frame controls, and access to all URLs so the tools can run wherever you choose to use them. You can restrict this access in Chrome's extension details. The extension includes no external libraries or remotely hosted scripts.

Contact: Magnus Ribsskog, magnus.ribsskog@gmail.com.
