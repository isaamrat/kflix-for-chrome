
// background.js (service worker, MV3)
// Opens a new tab with our custom player and passes the page's video links + page URL.

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

chrome.action.onClicked.addListener(async (tab) => {
  try {
    if (!tab.id) return;

    const response = await chrome.tabs.sendMessage(tab.id, { type: "GET_VIDEO_LINKS" }).catch(() => null);
    if (!response || !Array.isArray(response.urls) || response.urls.length === 0) {
      const url = chrome.runtime.getURL("player.html") + "#empty";
      await chrome.tabs.create({ url });
      return;
    }

    const payload = { pageUrl: response.pageUrl || null, urls: response.urls, sharedThumb: response.sharedThumb || null };

    const id = "plist_" + genId();
    await chrome.storage.session.set({ [id]: payload });

    const url = chrome.runtime.getURL("player.html") + "#" + encodeURIComponent(id);
    await chrome.tabs.create({ url });
  } catch (e) {
    console.error("Error launching player:", e);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg && msg.type === "OPEN_PLAYER_WITH_LINKS" && Array.isArray(msg.urls)) {
      const payload = { pageUrl: msg.pageUrl || null, urls: msg.urls };
      const id = "plist_" + genId();
      await chrome.storage.session.set({ [id]: payload });
      const url = chrome.runtime.getURL("player.html") + "#" + encodeURIComponent(id);
      await chrome.tabs.create({ url });
      sendResponse({ ok: true });
      return;
    }
  })();
  return true;
});
