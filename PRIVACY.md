# MouseTools privacy note

MouseTools has no analytics, account, remote code, or network transport in its extension scripts. Its content scripts are injected on sites Chrome permits; Chrome's site-access setting can restrict those sites. No page content or saved clicker data is sent to us.

AutoClicker stores your chosen clickers in `chrome.storage.local`, keyed by page origin and path. A record includes position, interval and stop settings, action and sensor settings, and fingerprints of the chosen controls. A fingerprint can contain a short visible text label, an element id or test id, classes, CSS path, surrounding link path, and position. These are used to re-find the controls after the page changes. The suite also stores your arm/restart preference, sound preference, and Piercer legend preference locally. Temporary per-tab state uses `chrome.storage.session` and ends with the browser session: AutoClicker's mute state, which tabs have Piercer switched on, and whether Keep Awake is on and which tabs it nudges. The sites you unlock are kept in `chrome.storage.local` as a list of site addresses (origins, such as `https://www.example.com`), until you lock or forget them; the options page shows the list.

Piercer examines page layers under the pointer while it is enabled and keeps its short diagnostic log in page memory. It does not persist a browsing history. AutoClicker observes the page enough to find saved controls and respond to your actions; Piercer responds to the visible layer under the pointer. Neither tool sends these observations to a server.

Unlock runs from the start of every page so that it can act before the page's own scripts; until you switch it on for a site, it only remembers where your last right-click was, in page memory. Image under the pointer runs only when you choose it from the menu. It reads the images under that point, and if you save an original it downloads that file from the address the page used, from your browser, with your browser's cookies for that site, as the page itself did. A screenshot for "save as shown" is taken only when you press it, and is cropped and saved to your downloads; nothing is kept.

Keep Awake asks Chrome to keep the display awake and, for tabs you choose, dispatches a synthetic mouse movement into the page every 30 seconds. It reads nothing from the page.

The manifest requests `contextMenus` to create clickers, `storage` for local settings and saved clickers, `scripting` for cross-frame controls and Keep Awake's nudge, `power` to keep the display awake, `alarms` to time the nudge, and access to all URLs so the tools can run wherever you choose to use them. You can restrict this access in Chrome's extension details. The extension includes no external libraries or remotely hosted scripts.

Contact: Magnus Ribsskog, magnus.ribsskog@gmail.com.
