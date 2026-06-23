const POPUP_MESSAGES = {
  smartMute: "Smart mute rules",
  popupSubtitle:
    "Keep quick mute actions in the popup and manage long-term rules without friction.",
  currentTabMuted: "This tab is muted right now.",
  currentTabUnmuted: "This tab is not muted.",
  muteCurrentTab: "Mute current tab",
  muteCurrentWindow: "Mute all tabs in this window",
  muteCurrentTabDescription: "Toggle mute only for the current tab right now.",
  muteCurrentWindowDescription:
    "Toggle mute for every tab in this window one time.",
  focusModeLabel: "Focus mode",
  focusModeDescription:
    "Always keep only the active tab unmuted as you switch tabs.",
  alwaysMuteSubLabel: "Always (also mute new tabs on load)",
  rememberPage: "Remember mute for this page",
  rememberPageDescription:
    "Best for one specific video or a single noisy page.",
  rememberSite: "Remember mute for this site",
  rememberSiteDescription:
    "Use this when you want the whole website muted by default.",
  unsupportedRule:
    "Rules only work on regular websites like youtube.com or bilibili.com.",
  manageSites: "Manage muted websites",
  manageSitesDescription: "Open settings to add or remove custom websites.",
  tabListLabel: "Tabs in this window",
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
    currentTabStatus: document.getElementById("currentTabStatus"),
    muteCurrentTabLabel: document.getElementById("muteCurrentTabLabel"),
    muteCurrentWindowLabel: document.getElementById("muteCurrentWindowLabel"),
    focusModeLabelEl: document.getElementById("focusModeLabelEl"),
    rememberPageLabel: document.getElementById("rememberPageLabel"),
    rememberSiteLabel: document.getElementById("rememberSiteLabel"),
    pageRuleHint: document.getElementById("pageRuleHint"),
    siteRuleHint: document.getElementById("siteRuleHint"),
    manageSitesLabel: document.getElementById("manageSitesLabel"),
    muteCurrentTab: document.getElementById("muteCurrentTab"),
    muteCurrentWindow: document.getElementById("muteCurrentWindow"),
    muteCurrentWindowRow: document.getElementById("muteCurrentWindowRow"),
    focusModeToggle: document.getElementById("focusModeToggle"),
    alwaysMuteLabelEl: document.getElementById("alwaysMuteLabelEl"),
    alwaysMuteToggle: document.getElementById("alwaysMuteToggle"),
    rememberPage: document.getElementById("rememberPage"),
    rememberSite: document.getElementById("rememberSite"),
    openOptionsButton: document.getElementById("openOptionsButton"),
    rememberPageRow: document.getElementById("rememberPageRow"),
    rememberSiteRow: document.getElementById("rememberSiteRow"),
    tabListLabel: document.getElementById("tabListLabel"),
    tabList: document.getElementById("tabList"),
  };
}

function t(name, fallback) {
  return chrome.i18n.getMessage(name) || fallback;
}

function setStaticText(elements) {
  const extensionName = t("extensionName", "Mute Tabs");
  document.title = extensionName;
  elements.pageTitle.textContent = extensionName;
  if (elements.alwaysMuteLabelEl) {
    elements.alwaysMuteLabelEl.textContent = t(
      "alwaysMuteSubLabel",
      POPUP_MESSAGES.alwaysMuteSubLabel,
    );
  }
  if (elements.rememberPageLabel) {
    elements.rememberPageLabel.textContent = t(
      "rememberPageMute",
      POPUP_MESSAGES.rememberPage,
    );
  }
  if (elements.rememberSiteLabel) {
    elements.rememberSiteLabel.textContent = t(
      "rememberSiteMute",
      POPUP_MESSAGES.rememberSite,
    );
  }
  if (elements.manageSitesLabel) {
    elements.manageSitesLabel.textContent = t(
      "domainRulesLabel",
      POPUP_MESSAGES.manageSites,
    );
  }
  if (elements.tabListLabel) {
    elements.tabListLabel.textContent = t(
      "tabListLabel",
      POPUP_MESSAGES.tabListLabel,
    );
  }
}

function attachEvents(elements) {
  elements.muteCurrentTab.addEventListener("change", async (event) => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id) return;

    // Focus Mode priority: muting the current tab contradicts Focus Mode,
    // so turn it off first before applying the manual mute.
    if (event.target.checked) {
      const settings = await MuteRules.getSettings();
      if (settings.focusMode) {
        settings.focusMode = false;
        await MuteRules.saveSettings(settings);
      }
    }

    await chrome.tabs.update(tab.id, { muted: event.target.checked });
    await chrome.runtime.sendMessage({
      action: "updateIcon",
      tabId: tab.id,
      isMuted: event.target.checked,
    });
    await refreshPopup(elements);
  });

  elements.muteCurrentWindow.addEventListener("change", async (event) => {
    // Mutual exclusion: turning on All Tabs disables Focus Mode
    const settings = await MuteRules.getSettings();
    if (event.target.checked && settings.focusMode) {
      settings.focusMode = false;
      await MuteRules.saveSettings(settings);
    }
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

  elements.focusModeToggle.addEventListener("change", async (event) => {
    // Mutual exclusion: turning on Focus Mode unchecks All Tabs
    if (event.target.checked) {
      elements.muteCurrentWindow.checked = false;
    }
    await chrome.runtime.sendMessage({ action: "toggleFocusMode" });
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

  if (elements.alwaysMuteToggle) {
    elements.alwaysMuteToggle.addEventListener("change", async (event) => {
      const settings = await MuteRules.getSettings();
      settings.alwaysMute = event.target.checked;
      await MuteRules.saveSettings(settings);
    });
  }
}

async function refreshPopup(elements) {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (!activeTab) return;

  const rules = await MuteRules.getRules();
  const keys = MuteRules.buildRuleKeys(activeTab.url);
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const isSupported = MuteRules.isSupportedUrl(activeTab.url);
  const isCurrentMuted = Boolean(activeTab.mutedInfo?.muted);
  const areAllMuted =
    tabs.length > 0 && tabs.every((tab) => tab.mutedInfo?.muted);

  elements.currentTabStatus.textContent = isCurrentMuted ? "🔇 Muted" : "🔊 Unmuted";
  elements.currentTabStatus.classList.toggle("is-muted", isCurrentMuted);
  const settings = await MuteRules.getSettings();
  const alwaysMuteOn = Boolean(settings.alwaysMute);
  elements.muteCurrentTab.checked = isCurrentMuted;
  elements.muteCurrentWindow.checked = areAllMuted;
  if (elements.alwaysMuteToggle)
    elements.alwaysMuteToggle.checked = alwaysMuteOn;
  if (elements.focusModeToggle)
    elements.focusModeToggle.checked = Boolean(settings.focusMode);
  elements.rememberPage.checked = Boolean(
    keys.pageKey && rules.pages[keys.pageKey],
  );
  elements.rememberSite.checked = Boolean(
    keys.siteKey && rules.sites[keys.siteKey],
  );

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

  await renderTabList(elements);
}

async function renderTabList(elements) {
  if (!elements.tabList) return;
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  const tabs = await chrome.tabs.query({ currentWindow: true });
  elements.tabList.innerHTML = "";

  tabs.forEach((tab) => {
    const isMuted = Boolean(tab.mutedInfo?.muted);
    const isActive = tab.id === activeTab?.id;

    const item = document.createElement("button");
    item.type = "button";
    item.className =
      "tab-item" +
      (isActive ? " is-active" : "") +
      (isMuted ? " is-muted" : "");
    item.title = isMuted ? "Click to unmute" : "Click to mute";

    const favicon = document.createElement("img");
    favicon.className = "tab-favicon";
    if (tab.favIconUrl) {
      favicon.src = tab.favIconUrl;
      favicon.onerror = () => {
        favicon.style.display = "none";
      };
    } else {
      favicon.style.display = "none";
    }

    const title = document.createElement("span");
    title.className = "tab-title";
    title.textContent = tab.title || tab.url || "—";
    title.title = tab.title || tab.url || "";

    const badge = document.createElement("span");
    badge.className = "tab-badge";
    badge.textContent = isMuted ? "🔇" : "🔊";

    item.append(favicon, title, badge);
    item.addEventListener("click", async () => {
      const next = !isMuted;
      await chrome.tabs.update(tab.id, { muted: next });
      await chrome.runtime.sendMessage({
        action: "updateIcon",
        tabId: tab.id,
        isMuted: next,
      });
      // Refresh the whole popup so "All Tabs" card state stays in sync
      await refreshPopup(elements);
    });

    elements.tabList.appendChild(item);
  });
}

async function updateRememberRule(type, enabled, elements) {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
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
