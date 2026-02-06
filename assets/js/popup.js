document.addEventListener("DOMContentLoaded", async function () {
  const muteUnmuteTab = document.getElementById("muteUnmuteTab");
  const muteUnmuteAllTabs = document.getElementById("muteUnmuteAllTabs");
  const alltabs = await chrome.tabs.query({ currentWindow: true });
  alltabs.forEach((tab) => {
    if (tab.active) {
      muteUnmuteTab.checked = tab.mutedInfo.muted;
    }
  });
  let isAllMuted = alltabs.reduce((acc, curr) => {
    return acc && curr.mutedInfo.muted;
  }, true);
  muteUnmuteAllTabs.checked = isAllMuted;

  muteUnmuteTab.addEventListener("change", async function (e) {
    await muteOrUnmuteCurrentTab(e.target.checked);
  });
  muteUnmuteAllTabs.addEventListener("change", async function (e) {
    await muteAllOrUnmuteAllTab(e.target.checked);
  });

  document.getElementById("muteUnmuteTabsLabel").innerHTML =
    chrome.i18n.getMessage("muteUnmuteTab");
  document.getElementById("muteUnmuteAllTabsLabel").innerHTML =
    chrome.i18n.getMessage("muteUnmuteAllTabs");
});

async function muteOrUnmuteCurrentTab(muted) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    await chrome.tabs.update(tab?.id, { muted: muted });
    await chrome.runtime.sendMessage({
      action: "updateIcon",
      tabId: tab?.id,
      isMuted: muted,
    });
  }
  const muteUnmuteAllTabs = document.getElementById("muteUnmuteAllTabs");
  const alltabs = await chrome.tabs.query({ currentWindow: true });
  const isAllMuted = alltabs.reduce((acc, curr) => {
    if (curr.active) return acc && muted;
    else return acc && curr.mutedInfo.muted;
  }, true);
  muteUnmuteAllTabs.checked = isAllMuted;
}

async function muteAllOrUnmuteAllTab(muted) {
  const muteUnmuteTab = document.getElementById("muteUnmuteTab");
  muteUnmuteTab.checked = muted;
  const alltabs = await chrome.tabs.query({ currentWindow: true });
  alltabs.forEach(async (tab) => {
    await chrome.tabs.update(tab.id, { muted: muted });
    await chrome.runtime.sendMessage({
      action: "updateIcon",
      isMuted: muted,
      tabId: tab.id,
    });
  });
}
