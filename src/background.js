// Unlikely — service worker. Its only job is to keep time for the content script.
// Chrome throttles timers in hidden tabs (down to one a minute), but not here,
// so a hidden tab asks us to wake it instead of trusting its own setTimeout.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'timer') return;
  port.onMessage.addListener(({ id, ms }) => {
    setTimeout(() => {
      try {
        port.postMessage({ id });
      } catch { } // the tab went away
    }, ms);
  });
});
