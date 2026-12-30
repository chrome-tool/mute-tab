const FALLBACK_FAVICON =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8a97ad" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
  );

const els = {};
const state = {
  activeTab: null,
  windowAllMuted: false,
  undoAction: null,
  toastTimer: null,
};

document.addEventListener("DOMContentLoaded", async () => {
  collectElements();
  applyStaticText();
  attachEvents();
  attachLiveRefresh();
  await loadShortcutHints();
  await refresh();
});

function t(name, fallback, substitutions) {
  const args = Array.isArray(substitutions)
    ? substitutions.map((value) => String(value ?? ""))
    : substitutions;
  const message = chrome.i18n.getMessage(name, args);
  if (message) return message;
  let text = fallback || "";
  if (Array.isArray(substitutions)) {
    substitutions.forEach((value, index) => {
      text = text.split(`$${index + 1}`).join(String(value ?? ""));
    });
  }
  return text;
}

function sendMessage(payload) {
  return chrome.runtime.sendMessage(payload);
}

function collectElements() {
  const ids = [
    "pageTitle",
    "currentTabStatus",
    "currentFavicon",
    "currentTabLabel",
    "currentTabTitle",
    "currentTabReason",
    "toggleCurrentButton",
    "toggleCurrentText",
    "toggleCurrentKbd",
    "audibleCard",
    "audibleTitle",
    "audibleCount",
    "muteAudibleButton",
    "audibleList",
    "audibleEmpty",
    "modesTitle",
    "focusModeLabel",
    "focusModeDesc",
    "focusModeToggle",
    "alwaysMuteLabel",
    "alwaysMuteDesc",
    "alwaysMuteToggle",
    "windowTabsLabel",
    "windowTabsDesc",
    "toggleWindowTabsButton",
    "rulesTitle",
    "rememberSiteRow",
    "rememberSiteLabel",
    "siteRuleHint",
    "rememberSite",
    "rememberPageRow",
    "rememberPageLabel",
    "pageRuleHint",
    "rememberPage",
    "openOptionsButton",
    "manageRulesLabel",
    "toast",
    "toastText",
    "toastUndo",
  ];
  for (const id of ids) {
    els[id] = document.getElementById(id);
  }
}

function applyStaticText() {
  const name = t("extensionName", "Mute Tabs");
  document.title = name;
  els.pageTitle.textContent = name;
  els.currentTabLabel.textContent = t("popupCurrentTabLabel", "Current tab");
  els.audibleTitle.textContent = t("popupAudibleTitle", "Making sound");
  els.muteAudibleButton.textContent = t("popupMuteAllSound", "Mute all sound");
  els.audibleEmpty.textContent = t(
    "popupAudibleNone",
    "No tabs are playing sound.",
  );
  els.modesTitle.textContent = t("popupModesTitle", "Mute modes");
  els.focusModeLabel.textContent = t("focusModeLabel", "Focus mode");
  els.focusModeDesc.textContent = t(
    "popupFocusDesc",
    "Only the active tab can make sound.",
  );
  els.alwaysMuteLabel.textContent = t(
    "alwaysMuteLabel",
    "Always mute all tabs",
  );
  els.alwaysMuteDesc.textContent = t(
    "popupAlwaysMuteDesc",
    "Mute all tabs now and every new tab.",
  );
  els.windowTabsLabel.textContent = t(
    "popupWindowTabsLabel",
    "All tabs in this window",
  );
  els.windowTabsDesc.textContent = t(
    "popupWindowTabsDesc",
    "One-time action for this window.",
  );
  els.rulesTitle.textContent = t("popupRulesTitle", "Auto-mute rules");
  els.rememberSiteLabel.textContent = t(
    "rememberSiteMute",
    "Auto-mute this site",
  );
  els.rememberPageLabel.textContent = t(
    "rememberPageMute",
    "Auto-mute this page",
  );
  els.manageRulesLabel.textContent = t(
    "manageRulesLabel",
    "Manage rules & shortcuts",
  );
  els.toastUndo.textContent = t("popupUndo", "Undo");
}

async function loadShortcutHints() {
  if (!chrome.commands?.getAll) return;
  try {
    const commands = await chrome.commands.getAll();
    const muteCommand = commands.find(
      (command) => command.name === "mute_unmute_tab" && command.shortcut,
    );
    if (muteCommand) {
      els.toggleCurrentKbd.textContent = muteCommand.shortcut;
      els.toggleCurrentKbd.hidden = false;
    }
  } catch {
    // Shortcut hints are optional.
  }
}

function notifyModeChanges(response) {
  if (!response) return;
  const focusOff = Boolean(response.focusModeDisabled);
  const alwaysOff = Boolean(response.alwaysMuteDisabled);
  if (focusOff && alwaysOff) {
    showToast(
      t(
        "popupModesDisabledToast",
        "Focus mode and Always mute were turned off by your manual change",
      ),
    );
  } else if (focusOff) {
    showToast(
      t(
        "popupFocusDisabledToast",
        "Focus mode was turned off by your manual change",
      ),
    );
  } else if (alwaysOff) {
    showToast(
      t(
        "popupAlwaysMuteDisabledToast",
        "Always mute was turned off by your manual change",
      ),
    );
  }
}

function attachEvents() {
  els.toggleCurrentButton.addEventListener("click", async () => {
    if (!state.activeTab?.id) return;
    const isMuted = Boolean(state.activeTab.mutedInfo?.muted);
    const response = await sendMessage({
      action: "setTabMuted",
      tabId: state.activeTab.id,
      muted: !isMuted,
      windowId: state.activeTab.windowId,
    });
    notifyModeChanges(response);
    await refresh();
  });

  els.muteAudibleButton.addEventListener("click", async () => {
    const response = await sendMessage({ action: "muteAudibleTabs" });
    if (response?.success && response.muted?.length) {
      const updates = response.muted.map((item) => ({
        tabId: item.tabId,
        muted: Boolean(item.prevMuted),
      }));
      const restoreFocusMode = Boolean(response.focusModeWasOn);
      const undoAction = async () => {
        await sendMessage({ action: "setTabsMuted", updates });
        if (restoreFocusMode) {
          await sendMessage({ action: "setFocusMode", enabled: true });
        }
      };
      showToast(
        restoreFocusMode
          ? t(
              "popupMutedToastFocusOff",
              "All sound muted — Focus mode turned off",
            )
          : t("popupMutedToast", "All sound muted"),
        undoAction,
      );
    }
    await refresh();
  });

  els.focusModeToggle.addEventListener("change", async (event) => {
    const response = await sendMessage({
      action: "setFocusMode",
      enabled: event.target.checked,
    });
    notifyModeChanges(response);
    await refresh();
  });

  els.alwaysMuteToggle.addEventListener("change", async (event) => {
    const response = await sendMessage({
      action: "setAlwaysMute",
      enabled: event.target.checked,
    });
    notifyModeChanges(response);
    await refresh();
  });

  els.toggleWindowTabsButton.addEventListener("click", async () => {
    if (!state.activeTab?.windowId) return;
    const response = await sendMessage({
      action: "setWindowTabsMuted",
      windowId: state.activeTab.windowId,
      muted: !state.windowAllMuted,
    });
    notifyModeChanges(response);
    await refresh();
  });

  els.rememberSite.addEventListener("change", async (event) => {
    await updateRememberRule("site", event.target.checked);
    await refresh();
  });

  els.rememberPage.addEventListener("change", async (event) => {
    await updateRememberRule("page", event.target.checked);
    await refresh();
  });

  els.openOptionsButton.addEventListener("click", async () => {
    await chrome.runtime.openOptionsPage();
    window.close();
  });

  els.toastUndo.addEventListener("click", async () => {
    const undoAction = state.undoAction;
    hideToast();
    if (!undoAction) return;
    await undoAction();
    await refresh();
  });
}

let refreshTimer = null;

function scheduleRefresh() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refresh().catch(() => {});
  }, 120);
}

function attachLiveRefresh() {
  chrome.tabs?.onUpdated?.addListener((tabId, changeInfo) => {
    if (
      changeInfo.mutedInfo !== undefined ||
      changeInfo.audible !== undefined ||
      changeInfo.title !== undefined ||
      changeInfo.url !== undefined ||
      changeInfo.status === "complete"
    ) {
      scheduleRefresh();
    }
  });
  chrome.tabs?.onActivated?.addListener(scheduleRefresh);
  chrome.tabs?.onRemoved?.addListener(scheduleRefresh);
  chrome.windows?.onFocusChanged?.addListener(scheduleRefresh);
  chrome.storage?.onChanged?.addListener(scheduleRefresh);
}

function showToast(text, undoAction = null) {
  els.toastText.textContent = text;
  state.undoAction = typeof undoAction === "function" ? undoAction : null;
  els.toastUndo.hidden = !state.undoAction;
  els.toast.hidden = false;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(hideToast, 7000);
}

function hideToast() {
  els.toast.hidden = true;
  state.undoAction = null;
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
}

function setFavicon(img, url) {
  img.onerror = () => {
    img.onerror = null;
    img.src = FALLBACK_FAVICON;
  };
  if (url) img.src = url;
  else img.src = FALLBACK_FAVICON;
}

async function refresh() {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (!activeTab) return;
  state.activeTab = activeTab;

  const [rules, settings, allTabs, windowTabs] = await Promise.all([
    MuteRules.getRules(),
    MuteRules.getSettings(),
    chrome.tabs.query({}),
    chrome.tabs.query({ windowId: activeTab.windowId }),
  ]);

  const isMuted = Boolean(activeTab.mutedInfo?.muted);
  const supported = MuteRules.isSupportedUrl(activeTab.url);
  const keys = MuteRules.buildRuleKeys(activeTab.url);
  const match = MuteRules.getRuleMatch(activeTab.url, rules);
  const pageRuleOn = Boolean(keys.pageKey && rules.pages[keys.pageKey]);
  const siteRuleOn =
    match.type === "site" || Boolean(keys.siteKey && rules.sites[keys.siteKey]);

  els.currentTabStatus.textContent = isMuted
    ? t("popupStatusMuted", "Muted")
    : t("popupStatusSoundOn", "Sound on");
  els.currentTabStatus.classList.toggle("is-muted", isMuted);

  setFavicon(els.currentFavicon, activeTab.favIconUrl);
  els.currentTabTitle.textContent = activeTab.title || activeTab.url || "—";
  els.currentTabTitle.title = activeTab.title || activeTab.url || "";

  let reason;
  let reasonClass = "";
  if (settings.focusMode) {
    if (isMuted) {
      reason = t("popupMutedManually", "Muted manually");
    } else if (match.type !== "none" && supported) {
      reason = t(
        "popupFocusKeepsActive",
        "Focus mode keeps this tab audible — rules resume when Focus mode is off",
      );
      reasonClass = "is-rule";
    } else {
      reason = t(
        "popupFocusActive",
        "Focus mode is on — only this tab can make sound",
      );
      reasonClass = "is-rule";
    }
  } else if (isMuted) {
    if (match.type === "page") {
      reason = t("popupMutedByPageRule", "Muted by page rule");
      reasonClass = "is-rule";
    } else if (match.type === "site") {
      reason = t("popupMutedBySiteRule", "Muted by whole-site rule: $1", [
        match.key,
      ]);
      reasonClass = "is-rule";
    } else if (settings.alwaysMute) {
      reason = t("popupMutedByAlwaysMute", "Muted by Always mute");
      reasonClass = "is-warn";
    } else {
      reason = t("popupMutedManually", "Muted manually");
    }
  } else if (match.type !== "none" && supported) {
    reason = t(
      "popupTemporarilyUnmuted",
      "Temporarily unmuted — the rule applies again after reload",
    );
    reasonClass = "is-rule";
  } else {
    reason = t("popupSoundOnHint", "This tab can play sound.");
  }
  els.currentTabReason.textContent = reason;
  els.currentTabReason.className = `current-reason ${reasonClass}`.trim();

  els.toggleCurrentText.textContent = isMuted
    ? t("popupUnmuteThisTab", "Unmute this tab")
    : t("popupMuteThisTab", "Mute this tab");

  els.focusModeToggle.checked = Boolean(settings.focusMode);
  els.alwaysMuteToggle.checked = Boolean(settings.alwaysMute);

  const allWindowMuted =
    windowTabs.length > 0 &&
    windowTabs.every((tab) => Boolean(tab.mutedInfo?.muted));
  state.windowAllMuted = allWindowMuted;
  els.toggleWindowTabsButton.textContent = allWindowMuted
    ? t("popupUnmuteAllTabs", "Unmute all tabs")
    : t("popupMuteAllTabs", "Mute all tabs");

  els.rememberSite.checked = siteRuleOn;
  els.rememberPage.checked = pageRuleOn;
  els.rememberSite.disabled = !supported;
  els.rememberPage.disabled = !supported;
  els.rememberSiteRow.classList.toggle("is-disabled", !supported);
  els.rememberPageRow.classList.toggle("is-disabled", !supported);
  els.rulesTitle.textContent = supported
    ? t("popupRulesTitle", "Auto-mute rules")
    : t("popupUnsupportedRule", "Rules work only on regular web pages.");
  els.rulesTitle.classList.toggle("is-note", !supported);
  els.siteRuleHint.textContent = supported
    ? (match.type === "site" ? match.key : keys.siteKey) || "—"
    : "—";
  els.siteRuleHint.title = els.siteRuleHint.textContent;
  els.pageRuleHint.textContent = supported
    ? MuteRules.getPageLabel(activeTab.url) || "—"
    : "—";
  els.pageRuleHint.title = els.pageRuleHint.textContent;

  renderAudibleTabs(allTabs, activeTab);
}

function renderAudibleTabs(allTabs, activeTab) {
  const audibleTabs = allTabs
    .filter((tab) => tab.audible)
    .sort(
      (a, b) =>
        Number(Boolean(a.mutedInfo?.muted)) -
        Number(Boolean(b.mutedInfo?.muted)),
    );
  const playingCount = audibleTabs.filter(
    (tab) => !tab.mutedInfo?.muted,
  ).length;

  els.audibleCount.textContent = String(playingCount);
  els.muteAudibleButton.hidden = playingCount === 0;
  els.audibleEmpty.hidden = audibleTabs.length > 0;
  els.audibleCard.classList.toggle("is-empty", audibleTabs.length === 0);
  els.audibleList.replaceChildren();

  for (const tab of audibleTabs) {
    const isMuted = Boolean(tab.mutedInfo?.muted);
    const row = document.createElement("div");
    row.className = `audible-row${isMuted ? " is-muted" : ""}`;

    const main = document.createElement("button");
    main.type = "button";
    main.className = "audible-main";
    main.title = t("popupSwitchToTab", "Switch to this tab");
    main.setAttribute(
      "aria-label",
      `${main.title}: ${tab.title || tab.url || ""}`,
    );

    const favicon = document.createElement("img");
    favicon.className = "favicon";
    favicon.alt = "";
    favicon.width = 16;
    favicon.height = 16;
    setFavicon(favicon, tab.favIconUrl);

    const title = document.createElement("span");
    title.className = "audible-title";
    title.textContent = tab.title || tab.url || "—";

    main.append(favicon, title);
    main.addEventListener("click", async () => {
      try {
        await chrome.tabs.update(tab.id, { active: true });
        if (chrome.windows?.update) {
          await chrome.windows.update(tab.windowId, { focused: true });
        }
        window.close();
      } catch {
        await refresh();
      }
    });

    row.append(main);

    if (isMuted) {
      const chip = document.createElement("span");
      chip.className = "row-chip";
      chip.textContent = t("popupStatusMuted", "Muted");
      row.append(chip);
    }

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "btn btn-secondary btn-small";
    toggle.textContent = isMuted
      ? t("popupUnmuteRow", "Unmute")
      : t("popupMuteRow", "Mute");
    toggle.setAttribute(
      "aria-label",
      `${toggle.textContent}: ${tab.title || tab.url || ""}`,
    );
    toggle.addEventListener("click", async () => {
      await sendMessage({
        action: "setTabMuted",
        tabId: tab.id,
        muted: !isMuted,
        windowId: activeTab.windowId,
      });
      await refresh();
    });

    row.append(toggle);
    els.audibleList.appendChild(row);
  }
}

async function updateRememberRule(type, enabled) {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (!activeTab?.id || !MuteRules.isSupportedUrl(activeTab.url)) return;

  const previousRules = await MuteRules.getRules();
  const rules = MuteRules.sanitizeRules(previousRules);
  const keys = MuteRules.buildRuleKeys(activeTab.url);

  if (type === "site") {
    if (enabled) {
      if (!keys.siteKey) return;
      rules.sites[keys.siteKey] = true;
    } else {
      for (const [domain, active] of Object.entries(rules.sites)) {
        if (
          active === true &&
          (domain === keys.siteKey ||
            MuteRules.isSameOrSubdomain(keys.siteKey, domain))
        ) {
          rules.sites[domain] = false;
        }
      }
      if (keys.siteKey in rules.sites) rules.sites[keys.siteKey] = false;
    }
  } else if (!keys.pageKey) {
    return;
  } else {
    rules.pages[keys.pageKey] = Boolean(enabled);
  }

  if (JSON.stringify(rules) === JSON.stringify(previousRules)) return;

  await MuteRules.saveRules(rules);
  await sendMessage({ action: "rulesChanged" });

  const undoAction = async () => {
    await MuteRules.saveRules(previousRules);
    await sendMessage({ action: "rulesChanged" });
  };

  if (type === "site") {
    const label = keys.siteKey;
    showToast(
      enabled
        ? t("popupSiteRuleAddedToast", "Whole-site rule added: $1", [label])
        : t("popupSiteRuleOffToast", "Whole-site rule turned off: $1", [
            label,
          ]),
      undoAction,
    );
  } else {
    const label = MuteRules.getPageLabel(activeTab.url);
    showToast(
      enabled
        ? t("popupPageRuleAddedToast", "Page rule added: $1", [label])
        : t("popupPageRuleOffToast", "Page rule turned off: $1", [label]),
      undoAction,
    );
  }
}
