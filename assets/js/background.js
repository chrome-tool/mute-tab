importScripts("rules.js");

const MUTE_ICON = "../../icons/mute_icon.png";
const UNMUTE_ICON = "../../icons/unmute_icon.png";

class Background {
  constructor() {
    chrome.runtime.onInstalled.addListener(async () => {
      await MuteRules.ensureStorageShape();
      await this.applyRulesToAllTabs();
    });

    chrome.runtime.onStartup.addListener(async () => {
      await MuteRules.ensureStorageShape();
      await this.applyRulesToAllTabs();
    });

    chrome.commands.onCommand.addListener(async (command) => {
      if (command === "mute_unmute_tab") {
        await this.toggleCurrentTab();
      }

      if (command === "mute_unmute_all_tabs") {
        await this.toggleAllTabs();
      }

      if (command === "focus_mode") {
        await this.focusCurrentTab();
      }
    });

    chrome.tabs.onActivated.addListener(async ({ windowId, tabId }) => {
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      const settings = await MuteRules.getSettings();
      if (settings.focusMode) {
        await this.applyFocusMode(tabId, windowId);
      } else {
        await this.applyRuleToTab(tab);
      }
    });

    chrome.tabs.onUpdated.addListener(async (_, changeInfo, tab) => {
      if (changeInfo.url || changeInfo.status === "complete") {
        await this.applyRuleToTab(tab, true);
        return;
      }

      if (tab?.id && tab.mutedInfo) {
        await this.updateIcon(Boolean(tab.mutedInfo.muted), tab.id);
      }
    });

    chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
      this.handleMessage(request)
        .then((response) => sendResponse(response))
        .catch((error) =>
          sendResponse({ success: false, error: error.message }),
        );
      return true;
    });
  }

  async handleMessage(request) {
    switch (request.action) {
      case "updateIcon":
        await this.updateIcon(request.isMuted, request.tabId);
        return { success: true };
      case "applyRulesToAllTabs":
        await this.applyRulesToAllTabs();
        return { success: true };
      case "focusCurrentTab":
        await this.focusCurrentTab();
        return { success: true };
      case "toggleFocusMode": {
        const settings = await MuteRules.getSettings();
        settings.focusMode = !settings.focusMode;
        await MuteRules.saveSettings(settings);
        if (settings.focusMode) {
          const [activeTab] = await chrome.tabs.query({
            active: true,
            currentWindow: true,
          });
          if (activeTab)
            await this.applyFocusMode(activeTab.id, activeTab.windowId);
        } else {
          await this.applyRulesToAllTabs();
        }
        return { success: true, focusMode: settings.focusMode };
      }
      default:
        return { success: false };
    }
  }

  async applyRuleToTab(tab, isNewLoad = false) {
    if (!tab?.id || !tab.url) return;

    const [rules, settings] = await Promise.all([
      MuteRules.getRules(),
      MuteRules.getSettings(),
    ]);

    let shouldMute;
    if (isNewLoad && settings.alwaysMute) {
      shouldMute = true;
    } else {
      shouldMute = MuteRules.getMuteStateForUrl(tab.url, rules);
    }

    if (shouldMute !== null && Boolean(tab.mutedInfo?.muted) !== shouldMute) {
      await chrome.tabs.update(tab.id, { muted: shouldMute });
    }

    await this.updateIcon(Boolean(shouldMute ?? tab.mutedInfo?.muted), tab.id);
  }

  async applyRulesToAllTabs() {
    const tabs = await chrome.tabs.query({});
    await Promise.all(tabs.map((tab) => this.applyRuleToTab(tab)));
  }

  async toggleCurrentTab() {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id) return;

    const nextMuted = !Boolean(tab.mutedInfo?.muted);
    await chrome.tabs.update(tab.id, { muted: nextMuted });
    await this.updateIcon(nextMuted, tab.id);
  }

  async toggleAllTabs() {
    // Mutual exclusion: turn off Focus Mode if on
    const settings = await MuteRules.getSettings();
    if (settings.focusMode) {
      settings.focusMode = false;
      await MuteRules.saveSettings(settings);
    }
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const nextMuted = !tabs.every((tab) => Boolean(tab.mutedInfo?.muted));

    await Promise.all(
      tabs.map(async (tab) => {
        await chrome.tabs.update(tab.id, { muted: nextMuted });
        await this.updateIcon(nextMuted, tab.id);
      }),
    );
  }

  async focusCurrentTab() {
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!activeTab?.id) return;
    await this.applyFocusMode(activeTab.id, activeTab.windowId);
  }

  async applyFocusMode(activeTabId, windowId) {
    const tabs = await chrome.tabs.query({ windowId });
    await Promise.all(
      tabs.map(async (tab) => {
        const shouldMute = tab.id !== activeTabId;
        await chrome.tabs.update(tab.id, { muted: shouldMute });
        await this.updateIcon(shouldMute, tab.id);
      }),
    );
  }

  async updateIcon(isMuted, tabId) {
    await chrome.action.setIcon({
      path: isMuted ? MUTE_ICON : UNMUTE_ICON,
      ...(tabId ? { tabId } : {}),
    });
  }
}

new Background();


const SITE_URL = "https://chrome-tool.github.io/";
const EXT_SLUG = "mute-tabs";

function isFeatureUpdate(previousVersion) {
  const minor = (v) => (v || "").split(".").slice(0, 2).join(".");
  return minor(previousVersion) !== minor(chrome.runtime.getManifest().version);
}

function siteUrl(path, campaign) {
  const url = new URL(path, SITE_URL);
  url.searchParams.set("utm_source", "extension");
  url.searchParams.set("utm_medium", EXT_SLUG);
  url.searchParams.set("utm_campaign", campaign);
  url.searchParams.set("lang", chrome.i18n.getUILanguage());
  return url.href;
}

chrome.runtime.setUninstallURL(siteUrl("uninstall/", "uninstall"));

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === chrome.runtime.OnInstalledReason.INSTALL) {
    chrome.tabs.create({ url: siteUrl("welcome/", "install") });
  } else if (details.reason === chrome.runtime.OnInstalledReason.UPDATE && isFeatureUpdate(details.previousVersion)) {
    chrome.tabs.create({ url: siteUrl("changelog/", "update") });
  }
});
