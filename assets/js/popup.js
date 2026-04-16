const POPUP_MESSAGES = {
  smartMute: "Smart mute rules",
  popupSubtitle:
    "Keep quick mute actions in the popup and manage long-term rules without friction.",
  currentTabMuted: "This tab is muted right now.",
  currentTabUnmuted: "This tab is not muted.",
  muteCurrentTab: "Mute current tab",
  muteCurrentWindow: "Mute all tabs in this window",
  muteCurrentTabDescription: "Toggle mute only for the current tab right now.",
  muteCurrentWindowDescription: "Toggle mute for every tab in this window one time.",
  rememberPage: "Remember mute for this page",
  rememberPageDescription: "Best for one specific video or a single noisy page.",
  rememberSite: "Remember mute for this site",
  rememberSiteDescription:
    "Use this when you want the whole website muted by default.",
  unsupportedRule:
    "Rules only work on regular websites like youtube.com or bilibili.com.",
  manageSites: "Manage muted websites",
  manageSitesDescription: "Open settings to add or remove custom websites.",
};

document.addEventListener("DOMContentLoaded", async () => {
  const elements = getElements();
  setStaticText(elements);
  await refreshPopup(elements);
  attachEvents(elements);
});

function getElements() {
  return {
    pageTitle: document.getElementById("pageTitle"),
    eyebrowLabel: document.getElementById("eyebrowLabel"),
    subtitleLabel: document.getElementById("subtitleLabel"),
    currentTabStatus: document.getElementById("currentTabStatus"),
    muteCurrentTabLabel: document.getElementById("muteCurrentTabLabel"),
    muteCurrentWindowLabel: document.getElementById("muteCurrentWindowLabel"),
    muteCurrentTabDescription: document.getElementById("muteCurrentTabDescription"),
    muteCurrentWindowDescription: document.getElementById("muteCurrentWindowDescription"),
    rememberPageLabel: document.getElementById("rememberPageLabel"),
    rememberPageDescription: document.getElementById("rememberPageDescription"),
    rememberSiteLabel: document.getElementById("rememberSiteLabel"),
    rememberSiteDescription: document.getElementById("rememberSiteDescription"),
    pageRuleHint: document.getElementById("pageRuleHint"),
    siteRuleHint: document.getElementById("siteRuleHint"),
    manageSitesLabel: document.getElementById("manageSitesLabel"),
    manageSitesDescription: document.getElementById("manageSitesDescription"),
    muteCurrentTab: document.getElementById("muteCurrentTab"),
    muteCurrentWindow: document.getElementById("muteCurrentWindow"),
    rememberPage: document.getElementById("rememberPage"),
    rememberSite: document.getElementById("rememberSite"),
    openOptionsButton: document.getElementById("openOptionsButton"),
    rememberPageRow: document.getElementById("rememberPageRow"),
    rememberSiteRow: document.getElementById("rememberSiteRow"),
  };
}

function t(name, fallback) {
  return chrome.i18n.getMessage(name) || fallback;
}

function setStaticText(elements) {
  const extensionName = t("extensionName", "Mute Tabs");
  document.title = extensionName;
  elements.pageTitle.textContent = extensionName;
  elements.eyebrowLabel.textContent = t("smartMute", POPUP_MESSAGES.smartMute);
  elements.subtitleLabel.textContent = t("popupSubtitle", POPUP_MESSAGES.popupSubtitle);
  elements.muteCurrentTabLabel.textContent = t(
    "muteCurrentTab",
    POPUP_MESSAGES.muteCurrentTab,
  );
  elements.muteCurrentTabDescription.textContent = t(
    "muteCurrentTabDescription",
    POPUP_MESSAGES.muteCurrentTabDescription,
  );
  elements.muteCurrentWindowLabel.textContent = t(
    "muteCurrentWindow",
    POPUP_MESSAGES.muteCurrentWindow,
  );
  elements.muteCurrentWindowDescription.textContent = t(
    "muteCurrentWindowDescription",
    POPUP_MESSAGES.muteCurrentWindowDescription,
  );
  elements.rememberPageLabel.textContent = t(
    "rememberPageMute",
    POPUP_MESSAGES.rememberPage,
  );
  elements.rememberPageDescription.textContent = t(
    "rememberPageMuteDescription",
    POPUP_MESSAGES.rememberPageDescription,
  );
  elements.rememberSiteLabel.textContent = t(
    "rememberSiteMute",
    POPUP_MESSAGES.rememberSite,
  );
  elements.rememberSiteDescription.textContent = t(
    "rememberSiteMuteDescription",
    POPUP_MESSAGES.rememberSiteDescription,
  );
  elements.manageSitesLabel.textContent = t(
    "domainRulesLabel",
    POPUP_MESSAGES.manageSites,
  );
  elements.manageSitesDescription.textContent = t(
    "domainRulesDescription",
    POPUP_MESSAGES.manageSitesDescription,
  );
}

function attachEvents(elements) {
  elements.muteCurrentTab.addEventListener("change", async (event) => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    await chrome.tabs.update(tab.id, { muted: event.target.checked });
    await chrome.runtime.sendMessage({
      action: "updateIcon",
      tabId: tab.id,
      isMuted: event.target.checked,
    });
    await refreshPopup(elements);
  });

  elements.muteCurrentWindow.addEventListener("change", async (event) => {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    await Promise.all(
      tabs.map(async (tab) => {
        await chrome.tabs.update(tab.id, { muted: event.target.checked });
        await chrome.runtime.sendMessage({
          action: "updateIcon",
          tabId: tab.id,
          isMuted: event.target.checked,
        });
      }),
    );
    await refreshPopup(elements);
  });

  elements.rememberPage.addEventListener("change", async (event) => {
    await updateRememberRule("page", event.target.checked, elements);
  });

  elements.rememberSite.addEventListener("change", async (event) => {
    await updateRememberRule("site", event.target.checked, elements);
  });

  elements.openOptionsButton.addEventListener("click", async () => {
    await chrome.runtime.openOptionsPage();
    window.close();
  });
}

async function refreshPopup(elements) {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab) return;

  const rules = await MuteRules.getRules();
  const keys = MuteRules.buildRuleKeys(activeTab.url);
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const isSupported = MuteRules.isSupportedUrl(activeTab.url);
  const isCurrentMuted = Boolean(activeTab.mutedInfo?.muted);
  const areAllMuted = tabs.length > 0 && tabs.every((tab) => tab.mutedInfo?.muted);

  elements.currentTabStatus.textContent = t(
    isCurrentMuted ? "currentTabMuted" : "currentTabUnmuted",
    isCurrentMuted
      ? POPUP_MESSAGES.currentTabMuted
      : POPUP_MESSAGES.currentTabUnmuted,
  );
  elements.muteCurrentTab.checked = isCurrentMuted;
  elements.muteCurrentWindow.checked = areAllMuted;
  elements.rememberPage.checked = Boolean(keys.pageKey && rules.pages[keys.pageKey]);
  elements.rememberSite.checked = Boolean(keys.siteKey && rules.sites[keys.siteKey]);

  elements.pageRuleHint.textContent = isSupported
    ? MuteRules.getPageLabel(activeTab.url)
    : POPUP_MESSAGES.unsupportedRule;
  elements.siteRuleHint.textContent = isSupported
    ? MuteRules.getSiteLabel(activeTab.url)
    : POPUP_MESSAGES.unsupportedRule;

  [elements.rememberPage, elements.rememberSite].forEach((input) => {
    input.disabled = !isSupported;
  });
  [elements.rememberPageRow, elements.rememberSiteRow].forEach((row) => {
    row.classList.toggle("disabled", !isSupported);
  });
}

async function updateRememberRule(type, enabled, elements) {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id || !MuteRules.isSupportedUrl(activeTab.url)) {
    await refreshPopup(elements);
    return;
  }

  const rules = await MuteRules.getRules();
  const keys = MuteRules.buildRuleKeys(activeTab.url);
  const key = type === "page" ? keys.pageKey : keys.siteKey;

  if (!key) {
    await refreshPopup(elements);
    return;
  }

  if (enabled) {
    if (type === "page") {
      rules.pages[key] = true;
    } else {
      rules.sites[key] = true;
    }

    if (!activeTab.mutedInfo?.muted) {
      await chrome.tabs.update(activeTab.id, { muted: true });
      await chrome.runtime.sendMessage({
        action: "updateIcon",
        tabId: activeTab.id,
        isMuted: true,
      });
    }
  } else if (type === "page") {
    delete rules.pages[key];
  } else {
    delete rules.sites[key];
  }

  await MuteRules.saveRules(rules);
  await chrome.runtime.sendMessage({ action: "applyRulesToAllTabs" });
  await refreshPopup(elements);
}
