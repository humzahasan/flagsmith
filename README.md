# 🚩 FlagLens: Dynamic Feature Flag Panel

A Chrome DevTools panel for finding, filtering, toggling and presetting client-side feature flags in LocalStorage, SessionStorage and cookies. It also searches Redux and other global page state.

FlagLens has no built-in knowledge of any app. The first time you open it on a site, it scans page storage and asks you where the flags are, then remembers your answer for that domain.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Open DevTools on any site and choose the **🚩 FlagLens** tab. It may be behind the `»` menu.
4. Read the privacy notice and choose **Agree and Continue**. FlagLens reads nothing from the page before that. It asks only once.

Needs Chrome 105 or later. There is no build step.

## Map a site

1. Pick a domain rule: the exact host, `*.example.com`, or `*` for every site. The most specific rule wins.
2. In the scanner, click **+ Map JSON**, **+ Map Key**, a nested branch, or a detected prefix such as `ff_*`. You can also add a source by hand.
3. Click **💾 Save Sources & Load Flags**.

Reopen this view at any time with **⚙ Sources**. Export the mappings to share them with your team.

## Shortcuts

| Keys | Action |
| --- | --- |
| `/` or `Ctrl/Cmd + K` | Focus the filter |
| `↑` `↓` | Move through the flags |
| `Space` or `Enter` | Flip the highlighted flag (`Enter` opens the editor for other values) |
| `Shift + Enter` in the filter | Flip the highlighted flag |
| `Ctrl/Cmd + Enter` or `Ctrl/Cmd + S` | Commit the editor |
| `Ctrl/Cmd + B` | Collapse the sidebar, or switch views when docked narrow |
| `Escape` | Close a dialog or clear the filter |

## Good to know

- **Permissions:** FlagLens requests only `storage`. It reads and writes the page through `chrome.devtools.inspectedWindow.eval()`, and its content security policy blocks all network requests.
- **Formats are preserved:** `"Y"` flips to `"N"`, `["Y"]` to `["N"]`, and `true` to `false`.
- **Writes are all-or-nothing:** if one write in a batch fails, the others are rolled back.
- **Cookies:** page scripts cannot see HttpOnly cookies, or read a cookie's path, domain or expiry. If a cookie was set with a specific path or domain, enter the same values in **⚙ Sources**. FlagLens refuses a write that would create a duplicate. Cookies it writes last one year, use `SameSite=Lax`, and are `Secure` on HTTPS.
- **Undo:** the audit log keeps the last 75 changes. Undo works only on the site where the change was made. After **Clear All LocalStorage** or **Clear SessionStorage**, undo works only until DevTools closes, because that data can include session tokens and is never saved.

## Privacy

Everything stays on your device. See the [privacy policy](PRIVACY.md) and [terms of use](TERMS.md).

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 configuration |
| `devtools.html`, `devtools.js` | Register the panel and refresh it when shown |
| `panel.html` | Markup and styles |
| `panel.js` | All panel behavior |
| `generate_icons.py` | Regenerates the icons (needs Pillow) |
| `PRIVACY.md`, `TERMS.md` | Privacy policy and terms of use |
| `STORE_LISTING.md`, `store/` | Chrome Web Store text, checklist and screenshots |

To package it for the Chrome Web Store:

```sh
zip flaglens.zip manifest.json devtools.html devtools.js panel.html panel.js icon*.png
```
