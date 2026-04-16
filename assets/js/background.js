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
    });

    chrome.tabs.onActivated.addListener(async ({ windowId }) => {
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      await this.applyRuleToTab(tab);
    });

    chrome.tabs.onUpdated.addListener(async (_, changeInfo, tab) => {
      if (changeInfo.url || changeInfo.status === "complete") {
        await this.applyRuleToTab(tab);
        return;
      }

      if (tab?.id && tab.mutedInfo) {
        await this.updateIcon(Boolean(tab.mutedInfo.muted), tab.id);
      }
    });

    chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
      this.handleMessage(request)
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: error.message }));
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
      default:
        return { success: false };
    }
  }

  async applyRuleToTab(tab) {
    if (!tab?.id || !tab.url) return;

    const rules = await MuteRules.getRules();
    const shouldMute = MuteRules.getMuteStateForUrl(tab.url, rules);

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
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    const nextMuted = !Boolean(tab.mutedInfo?.muted);
    await chrome.tabs.update(tab.id, { muted: nextMuted });
    await this.updateIcon(nextMuted, tab.id);
  }

  async toggleAllTabs() {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const nextMuted = !tabs.every((tab) => Boolean(tab.mutedInfo?.muted));

    await Promise.all(
      tabs.map(async (tab) => {
        await chrome.tabs.update(tab.id, { muted: nextMuted });
        await this.updateIcon(nextMuted, tab.id);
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
