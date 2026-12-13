const files = ["scene.js", "toolbar.js", "session.js"];

chrome.action.onClicked.addListener(async ({ id }) => {
  if (id === undefined) return;

  try {
    await chrome.scripting.executeScript({ target: { tabId: id }, files });
  } catch (error) {
    // Browser-owned pages, the Web Store, and tabs that closed mid-click can reject injection.
    console.debug("justDraw could not start:", error.message);
    await Promise.allSettled([
      chrome.action.setBadgeText({ tabId: id, text: "!" }),
      chrome.action.setTitle({ tabId: id, title: "justDraw is unavailable on this page" }),
    ]);
    return;
  }

  await Promise.allSettled([
    chrome.action.setBadgeText({ tabId: id, text: "" }),
    chrome.action.setTitle({ tabId: id, title: "Toggle justDraw" }),
  ]);
});
