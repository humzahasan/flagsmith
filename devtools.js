'use strict';

/*
 * Registers the FlagSmith panel. Chrome hands the panel's own window object to
 * onShown, so the panel can re-read page storage each time the user returns to
 * the tab. On the very first show panel.js may still be loading; it performs its
 * own initial sync, so a missing hook at that moment is expected.
 */
chrome.devtools.panels.create('🚩 FlagSmith', 'icon16.png', 'panel.html', (panel) => {
  if (chrome.runtime.lastError || !panel) {
    console.error('FlagSmith: panel registration failed.', chrome.runtime.lastError);
    return;
  }

  panel.onShown.addListener((panelWindow) => {
    if (panelWindow && typeof panelWindow.__flagsmithOnPanelShown === 'function') {
      panelWindow.__flagsmithOnPanelShown();
    }
  });
});
