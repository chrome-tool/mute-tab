const MUTE_ICON = "../../icons/mute_icon.png";
const UNMUTE_ICON = "../../icons/unmute_icon.png";
const STORAGE_KEY = "muteRules";
const DEFAULT_RULES = { pages: {}, sites: {}, domains: {} };

class Background {
  constructor() {
    chrome.runtime.onInstalled.addListener(async () => {
      await this.ensureStorageShape();
      await this.applyRulesToAllTabs();
    });

    chrome.runtime.onStartup.addListener(async () => {
      await this.ensureStorageShape();
      await this.applyRulesToAllTabs();
    });

    chrome.commands.onCommand.addListener(async (command) => {
      switch (command) {
        case "mute_unmute_tab":
          await this.toggleCurrentTab();
          break;
        case "mute_unmute_all_tabs":
          await this.toggleAllTabs();
          break;
      }
    });

    chrome.tabs.onActivated.addListener(async (activeInfo) => {
      const [tab] = await chrome.tabs.query({
        active: true,
        windowId: activeInfo.windowId,
      });

      if (!tab?.id) return;
      await this.applyStoredMuteRule(tab);
      await this.updateIcon(Boolean(tab.mutedInfo?.muted), tab.id);
    });

    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (changeInfo.url || changeInfo.status === "complete") {
        await this.applyStoredMuteRule(tab);
      }

      if (tab?.mutedInfo) {
        await this.updateIcon(Boolean(tab.mutedInfo.muted), tabId);
      }
    });

    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request)
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: error.message }));
      return true;
    });
  }

  handleMessage = async (request) => {
    switch (request.action) {
      case "updateIcon":
        await this.updateIcon(request.isMuted, request.tabId);
        return { success: true };
      case "applyRulesToTab":
        if (request.tabId) {
          const tab = await chrome.tabs.get(request.tabId);
          await this.applyStoredMuteRule(tab);
        }
        return { success: true };
      case "applyRulesToAllTabs":
        await this.applyRulesToAllTabs();
        return { success: true };
      default:
        return { success: false };
    }
  };

  ensureStorageShape = async () => {
    const rules = await this.getRules();
    await chrome.storage.sync.set({ [STORAGE_KEY]: rules });
  };

  getRules = async () => {
    const stored = await chrome.storage.sync.get({
      [STORAGE_KEY]: DEFAULT_RULES,
    });
    const rules = stored[STORAGE_KEY] || DEFAULT_RULES;
    return {
      pages: rules.pages || {},
      sites: rules.sites || {},
      domains: rules.domains || {},
    };
  };

  buildRuleKeys = (url) => {
    try {
      const parsed = new URL(url);
      if (!/^https?:$/.test(parsed.protocol)) {
        return { pageKey: "", siteKey: "", domainKey: "" };
      }

      const domainKey = this.normalizeHostname(parsed.hostname);
      const siteKey = `${parsed.protocol}//${domainKey}`;
      let pageKey = `${parsed.protocol}//${domainKey}${parsed.pathname}${parsed.search}`;

      // YouTube: 仅保留视频ID
      if (
        parsed.hostname.includes("youtube.com") &&
        parsed.pathname === "/watch" &&
        parsed.searchParams.get("v")
      ) {
        pageKey = `${parsed.protocol}//${domainKey}/watch?v=${parsed.searchParams.get("v")}`;
      }

      // Bilibili: 仅保留视频ID (BV号或av号)
      if (parsed.hostname.includes("bilibili.com")) {
        const pathMatch = parsed.pathname.match(/\/video\/(BV[\dA-Za-z]+|av\d+)/);
        if (pathMatch) {
          pageKey = `${parsed.protocol}//${domainKey}/video/${pathMatch[1]}/`;
        }
      }

      return { pageKey, siteKey, domainKey };
    } catch {
      return { pageKey: "", siteKey: "", domainKey: "" };
    }
  };

  getRuleMuteState = async (url) => {
    const rules = await this.getRules();
    const keys = this.buildRuleKeys(url);

    if (keys.pageKey && rules.pages[keys.pageKey]) {
      return true;
    }

    if (keys.siteKey && rules.sites[keys.siteKey]) {
      return true;
    }

    if (
      (keys.domainKey && rules.domains[keys.domainKey]) ||
      this.matchesDomainRule(url, rules.domains || {})
    ) {
      return true;
    }

    return null;
  };

  matchesDomainRule = (url, domains) => {
    try {
      const hostname = this.normalizeHostname(new URL(url).hostname);
      return Object.keys(domains).some(
        (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
      );
    } catch {
      return false;
    }
  };

  normalizeHostname = (hostname) => {
    return hostname.toLowerCase().replace(/^www\./, "");
  };

  applyStoredMuteRule = async (tab) => {
    if (!tab?.id || !tab.url) return;

    const shouldMute = await this.getRuleMuteState(tab.url);
    if (shouldMute === null) return;

    if (Boolean(tab.mutedInfo?.muted) !== shouldMute) {
      await chrome.tabs.update(tab.id, { muted: shouldMute });
    }

    await this.updateIcon(shouldMute, tab.id);
  };

  applyRulesToAllTabs = async () => {
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs.map(async (tab) => {
        await this.applyStoredMuteRule(tab);
      }),
    );
  };

  toggleCurrentTab = async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (!tab?.id) return;

    const nextMuted = !Boolean(tab.mutedInfo?.muted);
    await chrome.tabs.update(tab.id, { muted: nextMuted });
    await this.updateIcon(nextMuted, tab.id);
  };

  toggleAllTabs = async () => {
    const allTabs = await chrome.tabs.query({ currentWindow: true });
    const shouldMute = !allTabs.every((tab) => Boolean(tab.mutedInfo?.muted));

    await Promise.all(
      allTabs.map(async (tab) => {
        await chrome.tabs.update(tab.id, { muted: shouldMute });
        await this.updateIcon(shouldMute, tab.id);
      }),
    );
  };

  updateIcon = async (isMuted, tabId = null) => {
    if (tabId) {
      await chrome.action.setIcon({
        path: isMuted ? MUTE_ICON : UNMUTE_ICON,
        tabId,
      });
      return;
    }

    await chrome.action.setIcon({
      path: isMuted ? MUTE_ICON : UNMUTE_ICON,
    });
  };
}

new Background();
