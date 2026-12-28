importScripts("rules.js");

const ICONS = {
  muted: {
    16: "../../icons/mute16.png",
    32: "../../icons/mute32.png",
    48: "../../icons/mute48.png",
    128: "../../icons/mute128.png",
  },
  unmuted: {
    16: "../../icons/unmute16.png",
    32: "../../icons/unmute32.png",
    48: "../../icons/unmute48.png",
    128: "../../icons/unmute128.png",
  },
};

const RUNTIME_KEY = "muteRuntime";
const BADGE_COLOR = "#d93025";

class Background {
  constructor() {
    this.queue = Promise.resolve();

    chrome.runtime.onInstalled.addListener(() => {
      this.run(async () => {
        await MuteRules.ensureStorageShape();
        await this.normalizeSettings();
        await this.syncAllTabs();
      });
    });

    chrome.runtime.onStartup.addListener(() => {
      this.run(async () => {
        await MuteRules.ensureStorageShape();
        await this.normalizeSettings();
        await this.syncAllTabs();
      });
    });

    chrome.commands.onCommand.addListener((command) => {
      this.run(() => this.handleCommand(command)).catch(() => {});
    });

    chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
      this.run(() => this.handleTabActivated(tabId, windowId)).catch(() => {});
    });

    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      this.run(() => this.handleTabUpdated(tabId, changeInfo, tab)).catch(
        () => {},
      );
    });

    chrome.tabs.onRemoved.addListener((tabId) => {
      this.run(() => this.pruneTab(tabId)).catch(() => {});
    });

    chrome.tabs.onCreated.addListener(() => {
      this.run(() => this.refreshBadge()).catch(() => {});
    });

    if (chrome.windows?.onFocusChanged) {
      chrome.windows.onFocusChanged.addListener((windowId) => {
        if (windowId === chrome.windows.WINDOW_ID_NONE) return;
        this.run(() => this.handleWindowFocusChanged(windowId)).catch(
          () => {},
        );
      });
    }

    chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
      this.run(() => this.handleMessage(request))
        .then((response) => sendResponse(response))
        .catch((error) =>
          sendResponse({
            success: false,
            error: error?.message || String(error),
          }),
        );
      return true;
    });
  }

  run(task) {
    const result = this.queue.then(task, task);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  // ── Runtime state (persists across service-worker restarts) ───────────

  async getRuntime() {
    const stored = await chrome.storage.session.get({ [RUNTIME_KEY]: null });
    const raw = stored[RUNTIME_KEY] || {};
    const copyMap = (value) =>
      value && typeof value === "object" ? { ...value } : {};
    return {
      focusSnapshot: copyMap(raw.focusSnapshot),
      alwaysSnapshot: copyMap(raw.alwaysSnapshot),
      ruleMutedTabs: copyMap(raw.ruleMutedTabs),
    };
  }

  async saveRuntime(runtime) {
    await chrome.storage.session.set({ [RUNTIME_KEY]: runtime });
  }

  pruneRuntime(runtime, tabs) {
    const alive = new Set(tabs.map((tab) => String(tab.id)));
    let changed = false;
    for (const field of [
      "focusSnapshot",
      "alwaysSnapshot",
      "ruleMutedTabs",
    ]) {
      for (const key of Object.keys(runtime[field])) {
        if (!alive.has(key)) {
          delete runtime[field][key];
          changed = true;
        }
      }
    }
    return changed;
  }

  async normalizeSettings() {
    const settings = await MuteRules.getSettings();
    if (settings.focusMode && settings.alwaysMute) {
      settings.alwaysMute = false;
      await MuteRules.saveSettings(settings);
    }
  }

  async getFocusedActiveTab(windowId) {
    const query =
      windowId === undefined || windowId === null
        ? { active: true, lastFocusedWindow: true }
        : { active: true, windowId };
    const tabs = await chrome.tabs.query(query);
    return tabs[0] || null;
  }

  // ── Tab updates & icons ────────────────────────────────────────────────

  async updateIcon(isMuted, tabId) {
    const target = tabId ? { tabId } : {};
    const name = chrome.i18n.getMessage("extensionName") || "Mute Tabs";
    const state = isMuted
      ? chrome.i18n.getMessage("actionTitleMuted") || "Muted"
      : chrome.i18n.getMessage("actionTitleUnmuted") || "Sound on";
    try {
      await chrome.action.setIcon({
        path: isMuted ? ICONS.muted : ICONS.unmuted,
        ...target,
      });
      await chrome.action.setTitle({ title: `${name} — ${state}`, ...target });
    } catch {
      // The tab may have been closed between query and update.
    }
  }

  async refreshBadge() {
    try {
      const tabs = await chrome.tabs.query({});
      const playing = tabs.filter(
        (tab) => tab.audible && !tab.mutedInfo?.muted,
      ).length;
      await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
      if (chrome.action.setBadgeTextColor) {
        await chrome.action.setBadgeTextColor({ color: "#ffffff" });
      }
      await chrome.action.setBadgeText({
        text: playing > 0 ? String(playing) : "",
      });
    } catch {
      // Badge updates are best-effort.
    }
  }

  async setMuted(tabId, muted) {
    try {
      await chrome.tabs.update(tabId, { muted });
      return true;
    } catch {
      return false;
    }
  }

  // ── Focus mode ─────────────────────────────────────────────────────────

  async applyFocusMode() {
    const [focusedTab, tabs, runtime] = await Promise.all([
      this.getFocusedActiveTab(),
      chrome.tabs.query({}),
      this.getRuntime(),
    ]);
    const focusedId = focusedTab?.id;

    for (const tab of tabs) {
      if (tab.id === undefined) continue;
      const key = String(tab.id);
      const currentlyMuted = Boolean(tab.mutedInfo?.muted);
      if (runtime.focusSnapshot[key] === undefined) {
        runtime.focusSnapshot[key] = currentlyMuted;
      }
      const shouldMute = tab.id !== focusedId;
      if (shouldMute !== currentlyMuted) {
        const ok = await this.setMuted(tab.id, shouldMute);
        if (!ok) continue;
      }
      await this.updateIcon(shouldMute, tab.id);
    }

    this.pruneRuntime(runtime, tabs);
    await this.saveRuntime(runtime);
    await this.refreshBadge();
  }

  async restoreFocusMode() {
    const [tabs, runtime] = await Promise.all([
      chrome.tabs.query({}),
      this.getRuntime(),
    ]);
    for (const tab of tabs) {
      const key = String(tab.id);
      if (!(key in runtime.focusSnapshot)) continue;
      const restore = Boolean(runtime.focusSnapshot[key]);
      if (Boolean(tab.mutedInfo?.muted) !== restore) {
        await this.setMuted(tab.id, restore);
      }
      await this.updateIcon(restore, tab.id);
    }
    runtime.focusSnapshot = {};
    await this.saveRuntime(runtime);
  }

  async setFocusMode(enabled) {
    const settings = await MuteRules.getSettings();
    if (Boolean(settings.focusMode) === enabled) {
      if (enabled) await this.applyFocusMode();
      return;
    }

    if (enabled) {
      if (settings.alwaysMute) {
        settings.alwaysMute = false;
        await MuteRules.saveSettings(settings);
        await this.restoreAlwaysMute({ applyRules: false });
      }
      settings.focusMode = true;
      await MuteRules.saveSettings(settings);
      await this.applyFocusMode();
    } else {
      settings.focusMode = false;
      await MuteRules.saveSettings(settings);
      await this.restoreFocusMode();
      await this.applyRulesToAllTabs();
    }
  }

  // ── Always mute ────────────────────────────────────────────────────────

  async applyAlwaysMuteToExistingTabs() {
    const [tabs, runtime] = await Promise.all([
      chrome.tabs.query({}),
      this.getRuntime(),
    ]);
    for (const tab of tabs) {
      if (tab.id === undefined) continue;
      const key = String(tab.id);
      const currentlyMuted = Boolean(tab.mutedInfo?.muted);
      if (runtime.alwaysSnapshot[key] === undefined) {
        // Exclude rule-driven mutes from the snapshot; rules are re-applied
        // from the current rule set when Always mute is turned off.
        const ruleMuted = Boolean(runtime.ruleMutedTabs[key]);
        runtime.alwaysSnapshot[key] = currentlyMuted && !ruleMuted;
      }
      if (!currentlyMuted) {
        const ok = await this.setMuted(tab.id, true);
        if (!ok) continue;
      }
      await this.updateIcon(true, tab.id);
    }
    this.pruneRuntime(runtime, tabs);
    await this.saveRuntime(runtime);
    await this.refreshBadge();
  }

  async restoreAlwaysMute({ applyRules = true } = {}) {
    const [tabs, runtime] = await Promise.all([
      chrome.tabs.query({}),
      this.getRuntime(),
    ]);
    for (const tab of tabs) {
      const key = String(tab.id);
      if (!(key in runtime.alwaysSnapshot)) continue;
      const restore = Boolean(runtime.alwaysSnapshot[key]);
      if (Boolean(tab.mutedInfo?.muted) !== restore) {
        await this.setMuted(tab.id, restore);
      }
      await this.updateIcon(restore, tab.id);
    }
    runtime.alwaysSnapshot = {};
    await this.saveRuntime(runtime);
    if (applyRules) await this.applyRulesToAllTabs();
    else await this.refreshBadge();
  }

  async setAlwaysMute(enabled) {
    const settings = await MuteRules.getSettings();
    if (Boolean(settings.alwaysMute) === enabled) {
      if (enabled) await this.applyAlwaysMuteToExistingTabs();
      return;
    }

    if (enabled) {
      if (settings.focusMode) {
        settings.focusMode = false;
        await MuteRules.saveSettings(settings);
        await this.restoreFocusMode();
      }
      settings.alwaysMute = true;
      await MuteRules.saveSettings(settings);
      await this.applyAlwaysMuteToExistingTabs();
    } else {
      settings.alwaysMute = false;
      await MuteRules.saveSettings(settings);
      await this.restoreAlwaysMute();
    }
  }

  // ── Persistent rules ───────────────────────────────────────────────────

  computeRuleOutcome(tab, runtime, { fromNavigation, alwaysMute, rules }) {
    const key = String(tab.id);
    const currentlyMuted = Boolean(tab.mutedInfo?.muted);
    const ruleMatched =
      MuteRules.getMuteStateForUrl(tab.url, rules) === true;
    const hadRuleMute = Boolean(runtime.ruleMutedTabs[key]);
    let desiredMuted = currentlyMuted;
    let runtimeChanged = false;

    if (ruleMatched) {
      desiredMuted = true;
      if (!runtime.ruleMutedTabs[key]) {
        runtime.ruleMutedTabs[key] = true;
        runtimeChanged = true;
      }
    } else if (runtime.ruleMutedTabs[key]) {
      desiredMuted = alwaysMute ? true : false;
      delete runtime.ruleMutedTabs[key];
      runtimeChanged = true;
    }

    if (fromNavigation && alwaysMute) {
      if (runtime.alwaysSnapshot[key] === undefined) {
        runtime.alwaysSnapshot[key] =
          ruleMatched || hadRuleMute ? false : desiredMuted;
        runtimeChanged = true;
      }
      desiredMuted = true;
    }

    return { desiredMuted, currentlyMuted, runtimeChanged };
  }

  async applyOutcome(tab, outcome) {
    if (outcome.desiredMuted !== outcome.currentlyMuted) {
      const ok = await this.setMuted(tab.id, outcome.desiredMuted);
      if (!ok) return false;
    }
    await this.updateIcon(outcome.desiredMuted, tab.id);
    return true;
  }

  async reconcileTab(tab, { fromNavigation = false } = {}) {
    if (!tab?.id) return;
    const [settings, rules, runtime] = await Promise.all([
      MuteRules.getSettings(),
      MuteRules.getRules(),
      this.getRuntime(),
    ]);

    if (settings.focusMode) {
      if (fromNavigation) await this.applyFocusMode();
      else await this.refreshBadge();
      return;
    }

    if (!tab.url) {
      await this.updateIcon(Boolean(tab.mutedInfo?.muted), tab.id);
      return;
    }

    const outcome = this.computeRuleOutcome(tab, runtime, {
      fromNavigation,
      alwaysMute: Boolean(settings.alwaysMute),
      rules,
    });
    if (outcome.runtimeChanged) await this.saveRuntime(runtime);
    await this.applyOutcome(tab, outcome);
    await this.refreshBadge();
  }

  async applyRulesToAllTabs() {
    const settings = await MuteRules.getSettings();
    if (settings.focusMode) {
      await this.refreshBadge();
      return;
    }

    const [rules, runtime, tabs] = await Promise.all([
      MuteRules.getRules(),
      this.getRuntime(),
      chrome.tabs.query({}),
    ]);
    let runtimeChanged = false;

    for (const tab of tabs) {
      if (tab.id === undefined) continue;
      if (!tab.url) {
        await this.updateIcon(Boolean(tab.mutedInfo?.muted), tab.id);
        continue;
      }
      const outcome = this.computeRuleOutcome(tab, runtime, {
        fromNavigation: false,
        alwaysMute: Boolean(settings.alwaysMute),
        rules,
      });
      runtimeChanged = runtimeChanged || outcome.runtimeChanged;
      await this.applyOutcome(tab, outcome);
    }

    if (this.pruneRuntime(runtime, tabs)) runtimeChanged = true;
    if (runtimeChanged) await this.saveRuntime(runtime);
    await this.refreshBadge();
  }

  // ── Tab events ─────────────────────────────────────────────────────────

  async syncAllTabs() {
    const settings = await MuteRules.getSettings();
    if (settings.focusMode) {
      await this.applyFocusMode();
    } else if (settings.alwaysMute) {
      await this.applyAlwaysMuteToExistingTabs();
    } else {
      await this.applyRulesToAllTabs();
    }
  }

  async handleCommand(command) {
    if (command === "mute_unmute_tab") {
      await this.toggleCurrentTab();
    } else if (command === "mute_unmute_all_tabs") {
      await this.toggleAllTabs();
    } else if (command === "focus_mode") {
      const settings = await MuteRules.getSettings();
      await this.setFocusMode(!settings.focusMode);
    }
  }

  async handleTabActivated(_tabId, _windowId) {
    // Rules are applied on navigation, never on tab activation. This keeps a
    // manual "unmute once" choice intact until the page reloads or navigates.
    const settings = await MuteRules.getSettings();
    if (settings.focusMode) {
      await this.applyFocusMode();
    }
  }

  async handleWindowFocusChanged(_windowId) {
    const settings = await MuteRules.getSettings();
    if (settings.focusMode) {
      await this.applyFocusMode();
    }
  }

  async handleTabUpdated(tabId, changeInfo, tab) {
    let tabData = tab;
    if (!tabData || tabData.id === undefined) {
      const tabs = await chrome.tabs.query({});
      tabData = tabs.find((item) => item.id === tabId);
    }
    if (!tabData) return;

    const isLoad = Boolean(
      changeInfo.url ||
        changeInfo.status === "loading" ||
        changeInfo.status === "complete",
    );
    if (isLoad) {
      await this.reconcileTab(tabData, { fromNavigation: true });
      return;
    }

    if (changeInfo.mutedInfo) {
      await this.updateIcon(Boolean(tabData.mutedInfo?.muted), tabData.id);
    }
    if (changeInfo.mutedInfo || changeInfo.audible !== undefined) {
      await this.refreshBadge();
    }
  }

  async pruneTab(tabId) {
    const runtime = await this.getRuntime();
    const key = String(tabId);
    let changed = false;
    for (const field of [
      "focusSnapshot",
      "alwaysSnapshot",
      "ruleMutedTabs",
    ]) {
      if (key in runtime[field]) {
        delete runtime[field][key];
        changed = true;
      }
    }
    if (changed) await this.saveRuntime(runtime);
    await this.refreshBadge();
  }

  // ── Manual actions ─────────────────────────────────────────────────────

  async toggleCurrentTab() {
    const tab = await this.getFocusedActiveTab();
    if (!tab?.id) return;
    await this.setTabMuted(tab.id, !Boolean(tab.mutedInfo?.muted));
  }

  async toggleAllTabs() {
    const focused = await this.getFocusedActiveTab();
    if (!focused?.windowId) return;
    const tabs = await chrome.tabs.query({ windowId: focused.windowId });
    const allMuted =
      tabs.length > 0 &&
      tabs.every((tab) => Boolean(tab.mutedInfo?.muted));
    await this.setWindowTabsMuted(focused.windowId, !allMuted);
  }

  async recordFocusOverride(tabId, muted) {
    const runtime = await this.getRuntime();
    const key = String(tabId);
    if (runtime.focusSnapshot[key] === undefined) return;
    if (runtime.focusSnapshot[key] === Boolean(muted)) return;
    runtime.focusSnapshot[key] = Boolean(muted);
    await this.saveRuntime(runtime);
  }

  async setTabMuted(tabId, muted, windowId) {
    const refreshTarget = async () => {
      const tabs = await chrome.tabs.query({});
      return tabs.find((tab) => tab.id === tabId) || null;
    };

    let target = await refreshTarget();
    if (!target) return false;

    const settings = await MuteRules.getSettings();
    let keptFocusMode = Boolean(settings.focusMode);
    if (settings.focusMode) {
      const focused = await this.getFocusedActiveTab(windowId);
      // Focus mode only forbids unmuting a tab other than the focused active one.
      const violatesFocusMode = focused?.id !== tabId && !muted;
      if (violatesFocusMode) {
        await this.setFocusMode(false);
        keptFocusMode = false;
        target = (await refreshTarget()) || target;
      }
    }

    if (Boolean(target.mutedInfo?.muted) !== Boolean(muted)) {
      const ok = await this.setMuted(tabId, Boolean(muted));
      if (!ok) return false;
    }
    if (keptFocusMode) await this.recordFocusOverride(tabId, Boolean(muted));
    await this.updateIcon(Boolean(muted), tabId);
    await this.refreshBadge();
    return true;
  }

  async setTabsMuted(updates) {
    const valid = updates.filter(
      (item) => item && Number.isFinite(Number(item.tabId)),
    );
    if (valid.length === 0) return [];

    const settings = await MuteRules.getSettings();
    let keptFocusMode = Boolean(settings.focusMode);
    if (settings.focusMode) {
      const focused = await this.getFocusedActiveTab();
      const violatesFocusMode = valid.some(({ tabId, muted }) => {
        const id = Number(tabId);
        return focused?.id !== id && !muted;
      });
      if (violatesFocusMode) {
        await this.setFocusMode(false);
        keptFocusMode = false;
      }
    }

    const tabs = await chrome.tabs.query({});
    const byId = new Map(tabs.map((tab) => [tab.id, tab]));
    const results = [];
    for (const item of valid) {
      const tabId = Number(item.tabId);
      const muted = Boolean(item.muted);
      const tab = byId.get(tabId);
      if (!tab) continue;
      if (Boolean(tab.mutedInfo?.muted) !== muted) {
        const ok = await this.setMuted(tabId, muted);
        if (!ok) continue;
      }
      if (keptFocusMode) await this.recordFocusOverride(tabId, muted);
      await this.updateIcon(muted, tabId);
      results.push({ tabId, muted });
    }
    await this.refreshBadge();
    return results;
  }

  async setWindowTabsMuted(windowId, muted) {
    const settings = await MuteRules.getSettings();
    let keptFocusMode = Boolean(settings.focusMode);
    if (settings.focusMode && !muted) {
      await this.setFocusMode(false);
      keptFocusMode = false;
    }
    if (!muted && settings.alwaysMute) await this.setAlwaysMute(false);

    const tabs = await chrome.tabs.query({ windowId });
    for (const tab of tabs) {
      if (tab.id === undefined) continue;
      if (Boolean(tab.mutedInfo?.muted) !== Boolean(muted)) {
        const ok = await this.setMuted(tab.id, Boolean(muted));
        if (!ok) continue;
      }
      if (keptFocusMode) await this.recordFocusOverride(tab.id, muted);
      await this.updateIcon(Boolean(muted), tab.id);
    }
    await this.refreshBadge();
  }

  async muteAudibleTabs() {
    const settings = await MuteRules.getSettings();
    const focusModeWasOn = Boolean(settings.focusMode);
    if (focusModeWasOn) await this.setFocusMode(false);

    const tabs = await chrome.tabs.query({});
    const targets = tabs.filter(
      (tab) => tab.audible && !tab.mutedInfo?.muted,
    );
    const muted = [];
    for (const tab of targets) {
      const ok = await this.setMuted(tab.id, true);
      if (!ok) continue;
      await this.updateIcon(true, tab.id);
      muted.push({ tabId: tab.id, prevMuted: false });
    }
    await this.refreshBadge();
    return { muted, focusModeWasOn };
  }

  // ── Messages ───────────────────────────────────────────────────────────

  modeChangeFlags(before, after) {
    return {
      focusModeDisabled: Boolean(before.focusMode && !after.focusMode),
      alwaysMuteDisabled: Boolean(before.alwaysMute && !after.alwaysMute),
    };
  }

  async handleMessage(request) {
    switch (request?.action) {
      case "setTabMuted": {
        const before = await MuteRules.getSettings();
        const success = await this.setTabMuted(
          Number(request.tabId),
          Boolean(request.muted),
          request.windowId,
        );
        const after = await MuteRules.getSettings();
        return { success, ...this.modeChangeFlags(before, after) };
      }
      case "setTabsMuted": {
        const before = await MuteRules.getSettings();
        const results = await this.setTabsMuted(
          Array.isArray(request.updates) ? request.updates : [],
        );
        const after = await MuteRules.getSettings();
        return { success: true, results, ...this.modeChangeFlags(before, after) };
      }
      case "setWindowTabsMuted": {
        const muted = Boolean(request.muted);
        let windowId = request.windowId;
        if (windowId === undefined || windowId === null) {
          const focused = await this.getFocusedActiveTab();
          windowId = focused?.windowId;
        }
        if (windowId === undefined || windowId === null) {
          return { success: false, error: "No active window" };
        }
        const before = await MuteRules.getSettings();
        await this.setWindowTabsMuted(windowId, muted);
        const after = await MuteRules.getSettings();
        return { success: true, ...this.modeChangeFlags(before, after) };
      }
      case "setFocusMode": {
        let enabled = request.enabled;
        if (enabled === undefined) {
          const settings = await MuteRules.getSettings();
          enabled = !settings.focusMode;
        }
        const before = await MuteRules.getSettings();
        await this.setFocusMode(Boolean(enabled));
        const after = await MuteRules.getSettings();
        return {
          success: true,
          focusMode: Boolean(enabled),
          ...this.modeChangeFlags(before, after),
        };
      }
      case "setAlwaysMute": {
        let enabled = request.enabled;
        if (enabled === undefined) {
          const settings = await MuteRules.getSettings();
          enabled = !settings.alwaysMute;
        }
        const before = await MuteRules.getSettings();
        await this.setAlwaysMute(Boolean(enabled));
        const after = await MuteRules.getSettings();
        return {
          success: true,
          alwaysMute: Boolean(enabled),
          ...this.modeChangeFlags(before, after),
        };
      }
      case "muteAudibleTabs": {
        const { muted, focusModeWasOn } = await this.muteAudibleTabs();
        return { success: true, muted, focusModeWasOn };
      }
      case "toggleAllTabs":
      case "applyRulesToAllTabs":
      case "rulesChanged": {
        if (request.action === "toggleAllTabs") {
          await this.toggleAllTabs();
        } else {
          await this.applyRulesToAllTabs();
        }
        return { success: true };
      }
      default:
        return { success: false, error: "Unknown action" };
    }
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
