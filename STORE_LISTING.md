# Chrome Web Store submission

Text to paste into the [developer dashboard](https://chrome.google.com/webstore/devconsole). Field names may differ slightly from the current dashboard. Google can remove an extension whose answers don't match its behavior or privacy policy, so update this file whenever either one changes. If FlagLens starts reading, saving or sharing anything new, also update the notice in `panel.html` and raise `CONSENT_VERSION` in `panel.js`, which asks everyone to agree again.

## Store listing

| Field | Value |
| --- | --- |
| Title and summary | Taken from `manifest.json` |
| Category | Developer Tools |
| Language | English |
| Homepage URL | `https://github.com/humzahasan/flagsmith` |
| Support URL | `https://github.com/humzahasan/flagsmith/issues` |
| Mature content | No |

**Description**

```text
See and change the feature flags a website keeps in your browser, without digging through raw storage.

FlagLens adds a panel to Chrome DevTools. The first time you open it on a site, it scans LocalStorage, SessionStorage and cookies and asks you where the flags are. It remembers your answer for that domain.

WHAT YOU CAN DO
• Flip a value with one click. FlagLens keeps the original format, so "Y" becomes "N" and true becomes false.
• Search and filter long lists, including ones with thousands of entries.
• Save a group of values as a preset and apply it in one step.
• Undo recent changes from the audit log.
• Edit JSON values, and create or delete entries.
• Search window variables and Redux state.
• Export your setup and presets to share with your team.

PRIVACY
FlagLens reads the storage, cookies and page state of the tab you are inspecting, which can include sensitive values such as sign-in tokens. It uses them only to show and change what you ask for. Your setup, presets and last 75 changes, including old and new values, are saved on your device. Nothing is sent to the developer or anyone else. FlagLens explains this the first time you open it and reads nothing until you agree.

GOOD TO KNOW
• HttpOnly cookies cannot be read or changed.
• Changes affect only your own browser, not the website's server.
• FlagLens works in the DevTools panel only. Open DevTools and choose the FlagLens tab.
```

**Images:** the icon is `icon128.png`. Upload the four 1280×800 screenshots from [`store/`](store) in order. They show made-up data on `shop.example.com`. At least one is required, and up to five are allowed. A 440×280 promo tile is optional.

## Privacy practices

**Single purpose**

```text
FlagLens lets web developers find, view and change the client-side feature flags of the website they are inspecting, from a panel in Chrome DevTools.
```

**Justification for `storage`**

```text
Saves the user's own setup on their device: which storage keys hold flags on each site, presets, panel settings, their agreement to the privacy notice, and a log of the last 75 changes that is used for undo. Nothing is synced or sent anywhere.
```

**Remote code:** No. All code is in the package. The panel uses `chrome.devtools.inspectedWindow.eval()` to run functions from `panel.js` in the inspected page. It never downloads code.

**Data usage:** Google requires disclosure even when data never leaves the device.

| Data type | Answer | Why |
| --- | --- | --- |
| Authentication information | Yes | Page storage and cookies can hold sign-in tokens |
| Web history | Yes | Saves the domains you set up and the sites where you made changes |
| Website content | Yes | Reads page storage and page state |
| Personally identifiable, health, financial, personal communications, location, user activity | No | FlagLens does not look for or record these |

**Certifications:** all three are true for this version.

- User data is not sold or transferred to third parties outside the approved use cases.
- User data is not used or transferred for purposes unrelated to the single purpose.
- User data is not used or transferred to determine creditworthiness or for lending.

**Privacy policy URL**

```text
https://github.com/humzahasan/flagsmith/blob/main/PRIVACY.md
```

## Before you submit

- [ ] Register as a developer, pay the one-time fee and turn on 2-Step Verification.
- [ ] Add a contact email to the account. Google shows contact details on the listing.
- [ ] Declare whether you are a trader or non-trader under EU law. Verified trader details are public.
- [ ] Upload the screenshots from `store/`.
- [ ] Open the privacy policy URL in a private window to check that it loads.
- [ ] Build the zip with the command in the [README](README.md) and upload it.
