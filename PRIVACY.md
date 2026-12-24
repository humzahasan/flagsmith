# FlagLens Privacy Policy

Effective December 24, 2026

FlagLens is a Chrome DevTools extension for viewing and changing feature flags stored by the website you are inspecting. **Everything it reads and saves stays on your device.** It has no account, server, analytics or ads, and the developer never receives your data.

## What FlagLens reads

The first time you open its panel, FlagLens shows a short privacy notice. It reads nothing from any page until you agree. After that, it starts when you open its panel in DevTools, runs until you close DevTools, and works only on the tab you are inspecting. There it reads:

- **LocalStorage, SessionStorage and cookies.** This can include sensitive values, such as sign-in tokens, if the site keeps them there. FlagLens cannot read HttpOnly cookies.
- **Page state**, such as `window` variables and Redux stores, when you use State Search.
- **The site's address**, to match it to the flag sources you set up.

It uses this only to find, show and change flags for you. It changes page storage only when you ask it to.

## What FlagLens saves

These are saved in Chrome's extension storage on your device:

- **Flag sources:** the site patterns you set up and where each site keeps its flags.
- **Presets:** the names and values you save.
- **Audit log:** your last 75 changes, with the time, the site, and the old and new values. This is what makes undo work. If you change or reset an entry that holds sensitive data, its old value is saved here too.
- **Your agreement** to the privacy notice, and when you gave it.
- **Panel settings:** theme, layout and similar choices, plus a random ID that keeps several open panels in step.

When you clear all of a site's LocalStorage or SessionStorage, the cleared values are kept in memory for undo and are gone once DevTools closes. Scan results and State Search results are never saved.

Chrome does not encrypt extension storage, so anyone with access to your Chrome profile on this device could read it.

## What FlagLens shares

Nothing. FlagLens does not send, sell or share your data with anyone, and its content security policy blocks its panel from making network requests.

Data leaves FlagLens only when you copy a value or export a file. Exported files can contain flag values and site names, so check them before you share them.

## Keeping and deleting your data

Saved data stays until you delete it:

- **Audit log:** clear it in the Audit Log tab.
- **Presets:** delete them in the Presets tab.
- **Flag sources:** open **⚙ Sources** and choose **Reset Domain Mapping**.
- **Everything:** remove FlagLens from Chrome. This does not undo changes already made to a website's own storage.

## Chrome Web Store Limited Use

FlagLens's use of information complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including the Limited Use requirements. Your data is used only to provide the features described here. It is never used for advertising or credit decisions, and no person other than you reads it.

## Changes and contact

If this policy changes, the new version will be posted here with a new date. If FlagLens starts handling data differently, the extension will show the notice again and ask you to agree before it continues.

Send questions through [GitHub Issues](https://github.com/humzahasan/flagsmith/issues). Issues are public, so please leave out tokens and personal information.
