const STORAGE_KEY = "muteRules";

const FALLBACK_MESSAGES = {
  smartMute: "Smart mute rules",
  popupSubtitle: "Simple controls for now, automatic mute rules for later.",
  currentTabMuted: "Current tab is muted",
  currentTabUnmuted: "Current tab is playing audio normally",
  muteUnmuteTab: "Mute current tab",
  muteUnmuteAllTabs: "Mute all tabs in this window",
  rememberPageMute: "Mute this page every time",
  rememberPageMuteDescription:
    "Useful for a specific YouTube video or a single noisy page.",
  rememberSiteMute: "Mute this site every time",
  rememberSiteMuteDescription:
    "Useful when you want the entire website to stay muted.",
  unavailableRule: "This page cannot be saved as a mute rule. Visit a regular website (http/https) instead.",
  unavailableRuleDetail: "Rules work on websites like youtube.com, reddit.com, etc. Not on chrome:// or special pages.",
  ruleHintPage: "Specific page rule",
  ruleHintSite: "Website-wide rule",
  domainRulesLabel: "Muted site list",
  domainRulesDescription:
    "Add custom domains like youtube.com or bilibili.com in settings.",
};

const TEXT_MAPPING = [
  { id: "title", key: "extensionName", fallback: "Mute Tabs" },
  { id: "eyebrowLabel", key: "smartMute", fallback: FALLBACK_MESSAGES.smartMute },
  { id: "subtitleLabel", key: "popupSubtitle", fallback: FALLBACK_MESSAGES.popupSubtitle },
  { id: "muteUnmuteTabsLabel", key: "muteUnmuteTab", fallback: FALLBACK_MESSAGES.muteUnmuteTab },
  { id: "muteUnmuteAllTabsLabel", key: "muteUnmuteAllTabs", fallback: FALLBACK_MESSAGES.muteUnmuteAllTabs },
  { id: "rememberPageMuteLabel", key: "rememberPageMute", fallback: FALLBACK_MESSAGES.rememberPageMute },
  { id: "rememberPageMuteDescription", key: "rememberPageMuteDescription", fallback: FALLBACK_MESSAGES.rememberPageMuteDescription },
  { id: "rememberSiteMuteLabel", key: "rememberSiteMute", fallback: FALLBACK_MESSAGES.rememberSiteMute },
  { id: "rememberSiteMuteDescription", key: "rememberSiteMuteDescription", fallback: FALLBACK_MESSAGES.rememberSiteMuteDescription },
  { id: "pageRuleHint", key: "ruleHintPage", fallback: FALLBACK_MESSAGES.ruleHintPage },
  { id: "siteRuleHint", key: "ruleHintSite", fallback: FALLBACK_MESSAGES.ruleHintSite },
  { id: "domainRulesLabel", key: "domainRulesLabel", fallback: FALLBACK_MESSAGES.domainRulesLabel },
  { id: "domainRulesDescription", key: "domainRulesDescription", fallback: FALLBACK_MESSAGES.domainRulesDescription },
];

const ELEMENT_IDS = [
  "title", "subtitleLabel", "currentTabStatus", "muteUnmuteTab", "muteUnmuteAllTabs",
  "rememberPageMute", "rememberSiteMute", "pageRuleHint", "siteRuleHint",
  "rememberPageMuteLabel", "rememberPageMuteDescription", "rememberSiteMuteLabel",
  "rememberSiteMuteDescription", "muteUnmuteTabsLabel", "muteUnmuteAllTabsLabel",
  "domainRulesLabel", "domainRulesDescription", "openOptionsButton"
];

document.addEventListener("DOMContentLoaded", async () => {
  const elements = getElements();
  setStaticText();
  await refreshPopup(elements);
  attachEventListeners(elements);
});

function getElements() {
  const elements = {};
  ELEMENT_IDS.forEach(id => {
    elements[id] = document.getElementById(id);
  });
  return elements;
}

function attachEventListeners(elements) {
  const handlers = {
    muteUnmuteTab: (checked) => toggleCurrentTabMute(checked, elements),
    muteUnmuteAllTabs: (checked) => toggleWindowMute(checked, elements),
    rememberPageMute: (checked) => updateRememberRule("page", checked, elements),
    rememberSiteMute: (checked) => updateRememberRule("site", checked, elements),
    openOptionsButton: () => {
      chrome.runtime.openOptionsPage();
      window.close();
    },
  };

  Object.entries(handlers).forEach(([id, handler]) => {
    const elem = elements[id];
    if (elem) {
      const isCheckbox = elem.type === "checkbox";
      elem.addEventListener(isCheckbox ? "change" : "click", (e) => {
        handler(isCheckbox ? e.target.checked : undefined);
      });
    }
  });
}

function getMessage(name, fallback = "") {
  return chrome.i18n.getMessage(name) || fallback || FALLBACK_MESSAGES[name] || "";
}

function setStaticText() {
  TEXT_MAPPING.forEach(({ id, key, fallback }) => {
    const element = document.getElementById(id);
    if (element) {
      element.textContent = getMessage(key, fallback);
    }
  });
}

async function refreshPopup(elements) {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab) return;

  const rules = await getRules();
  const keys = buildRuleKeys(activeTab.url);
  const allTabs = await chrome.tabs.query({ currentWindow: true });
  const isCurrentMuted = Boolean(activeTab.mutedInfo?.muted);
  const areAllMuted = allTabs.length > 0 && allTabs.every((tab) => tab.mutedInfo?.muted);
  const canSaveRule = Boolean(keys.pageKey && keys.siteKey);
  const isSiteRuleEnabled = Boolean(
    (keys.siteKey && rules.sites[keys.siteKey]) ||
      (keys.domainKey && rules.domains[keys.domainKey]),
  );

  elements.currentTabStatus.textContent = getMessage(
    isCurrentMuted ? "currentTabMuted" : "currentTabUnmuted",
    isCurrentMuted
      ? FALLBACK_MESSAGES.currentTabMuted
      : FALLBACK_MESSAGES.currentTabUnmuted,
  );
  elements.muteUnmuteTab.checked = isCurrentMuted;
  elements.muteUnmuteAllTabs.checked = areAllMuted;

  elements.rememberPageMute.checked = Boolean(keys.pageKey && rules.pages[keys.pageKey]);
  elements.rememberSiteMute.checked = isSiteRuleEnabled;
  elements.rememberPageMute.disabled = !canSaveRule;
  elements.rememberSiteMute.disabled = !canSaveRule;

  if (!canSaveRule) {
    const disabledMsg = "This page type doesn't support mute rules. Visit a regular website (youtube.com, reddit.com, etc.)";
    elements.rememberPageMute.setAttribute("title", disabledMsg);
    elements.rememberSiteMute.setAttribute("title", disabledMsg);
    elements.pageRuleHint.textContent = getMessage(
      "unavailableRule",
      FALLBACK_MESSAGES.unavailableRule,
    );
    elements.siteRuleHint.textContent = getMessage(
      "unavailableRule",
      FALLBACK_MESSAGES.unavailableRule,
    );
    // 添加禁用样式标记
    elements.rememberPageMute.parentElement.classList.add("disabled");
    elements.rememberSiteMute.parentElement.classList.add("disabled");
  } else {
    elements.rememberPageMute.removeAttribute("title");
    elements.rememberSiteMute.removeAttribute("title");
    elements.pageRuleHint.textContent = getPageLabel(activeTab.url);
    elements.siteRuleHint.textContent = getSiteLabel(activeTab.url);
    elements.rememberPageMute.parentElement.classList.remove("disabled");
    elements.rememberSiteMute.parentElement.classList.remove("disabled");
  }
}

async function toggleCurrentTabMute(muted, elements) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  await chrome.tabs.update(tab.id, { muted });
  await chrome.runtime.sendMessage({
    action: "updateIcon",
    isMuted: muted,
    tabId: tab.id,
  });

  await refreshPopup(elements);
}

async function toggleWindowMute(muted, elements) {
  const allTabs = await chrome.tabs.query({ currentWindow: true });
  await Promise.all(
    allTabs.map(async (tab) => {
      await chrome.tabs.update(tab.id, { muted });
      await chrome.runtime.sendMessage({
        action: "updateIcon",
        isMuted: muted,
        tabId: tab.id,
      });
    }),
  );

  await refreshPopup(elements);
}

async function updateRememberRule(type, enabled, elements) {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.url) return;

  const keys = buildRuleKeys(activeTab.url);
  const rules = await getRules();
  const targetKey = type === "page" ? keys.pageKey : keys.siteKey;
  const collection = type === "page" ? rules.pages : rules.sites;

  if (!targetKey) {
    await refreshPopup(elements);
    return;
  }

  if (enabled) {
    collection[targetKey] = true;
    if (type === "site" && keys.domainKey) {
      rules.domains[keys.domainKey] = true;
    }
    if (!activeTab.mutedInfo?.muted && activeTab.id) {
      await chrome.tabs.update(activeTab.id, { muted: true });
      await chrome.runtime.sendMessage({
        action: "updateIcon",
        isMuted: true,
        tabId: activeTab.id,
      });
    }
  } else {
    delete collection[targetKey];
    if (type === "site" && keys.domainKey) {
      delete rules.domains[keys.domainKey];
    }
  }

  await saveRules(rules);
  await chrome.runtime.sendMessage({ action: "applyRulesToAllTabs" });
  await refreshPopup(elements);
}

async function getRules() {
  const stored = await chrome.storage.sync.get({
    [STORAGE_KEY]: { pages: {}, sites: {} },
  });
  const rules = stored[STORAGE_KEY] || {};
  return {
    pages: rules.pages || {},
    sites: rules.sites || {},
    domains: rules.domains || {},
  };
}

async function saveRules(rules) {
  await chrome.storage.sync.set({ [STORAGE_KEY]: rules });
}

function buildRuleKeys(url) {
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) {
      return { pageKey: "", siteKey: "", domainKey: "" };
    }

    const domainKey = normalizeHostname(parsed.hostname);
    const siteKey = `${parsed.protocol}//${domainKey}`;
    const pageKey = buildPageKey(parsed, domainKey);
    return { pageKey, siteKey, domainKey };
  } catch {
    return { pageKey: "", siteKey: "", domainKey: "" };
  }
}

function buildPageKey(parsedUrl, domainKey) {
  // YouTube: 仅保留视频ID
  if (
    parsedUrl.hostname.includes("youtube.com") &&
    parsedUrl.pathname === "/watch" &&
    parsedUrl.searchParams.get("v")
  ) {
    return `${parsedUrl.protocol}//${domainKey}/watch?v=${parsedUrl.searchParams.get("v")}`;
  }

  // Bilibili: 仅保留视频ID (BV号或av号)
  if (parsedUrl.hostname.includes("bilibili.com")) {
    const pathMatch = parsedUrl.pathname.match(/\/video\/(BV[\dA-Za-z]+|av\d+)/);
    if (pathMatch) {
      return `${parsedUrl.protocol}//${domainKey}/video/${pathMatch[1]}/`;
    }
  }

  // 其他网站：完整URL含参数
  return `${parsedUrl.protocol}//${domainKey}${parsedUrl.pathname}${parsedUrl.search}`;
}

function getPageLabel(url) {
  try {
    const parsed = new URL(url);
    
    // YouTube
    if (
      parsed.hostname.includes("youtube.com") &&
      parsed.pathname === "/watch" &&
      parsed.searchParams.get("v")
    ) {
      return `/watch?v=${parsed.searchParams.get("v")}`;
    }

    // Bilibili
    if (parsed.hostname.includes("bilibili.com")) {
      const pathMatch = parsed.pathname.match(/\/video\/(BV[\dA-Za-z]+|av\d+)/);
      if (pathMatch) {
        return `/video/${pathMatch[1]}`;
      }
    }

    return `${parsed.pathname || "/"}${parsed.search || ""}`;
  } catch {
    return "";
  }
}

function getSiteLabel(url) {
  try {
    return normalizeHostname(new URL(url).hostname);
  } catch {
    return "";
  }
}

function normalizeHostname(hostname) {
  return hostname.toLowerCase().replace(/^www\./, "");
}
