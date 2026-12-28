const els = {};
const state = {
  rules: { pages: {}, sites: {} },
  search: "",
  undoAction: null,
  toastTimer: null,
};

document.addEventListener("DOMContentLoaded", async () => {
  collectElements();
  applyStaticText();
  state.rules = await MuteRules.getRules();
  attachEvents();
  render();
  await loadShortcuts();
  chrome.storage.onChanged.addListener(handleStorageChanged);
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

function collectElements() {
  const ids = [
    "optionsEyebrow",
    "optionsTitle",
    "optionsSubtitle",
    "activeRuleCount",
    "activeRulesLabel",
    "pausedRuleCount",
    "pausedRulesLabel",
    "addRuleTitle",
    "addRuleDesc",
    "addSiteForm",
    "domainInput",
    "addDomainButton",
    "domainError",
    "quickPresetsLabel",
    "presetList",
    "savedRulesTitle",
    "savedRulesDesc",
    "ruleSearch",
    "siteRulesTitle",
    "siteRuleCount",
    "siteEmpty",
    "siteRuleList",
    "pageRulesTitle",
    "pageRuleCount",
    "pageEmpty",
    "pageRuleList",
    "searchEmpty",
    "exportButton",
    "importButton",
    "importFile",
    "clearAllButton",
    "dataHint",
    "shortcutsTitle",
    "editShortcutsButton",
    "shortcutList",
    "versionLabel",
    "toast",
    "toastText",
    "toastUndo",
  ];
  for (const id of ids) els[id] = document.getElementById(id);
}

function applyStaticText() {
  const name = t("extensionName", "Mute Tabs");
  document.title = `${name} — ${t("optionsEyebrow", "Settings")}`;
  els.optionsEyebrow.textContent = t("optionsEyebrow", "Settings");
  els.optionsTitle.textContent = t("optionsTitle", "Rules & settings");
  els.optionsSubtitle.textContent = t(
    "optionsSubtitle",
    "Rules mute matching sites and pages automatically whenever they load.",
  );
  els.activeRulesLabel.textContent = t("optionsActiveRulesLabel", "active rules");
  els.pausedRulesLabel.textContent = t("optionsPausedRulesLabel", "paused");
  els.addRuleTitle.textContent = t(
    "optionsAddRuleTitle",
    "Add a website rule",
  );
  els.addRuleDesc.textContent = t(
    "optionsAddRuleDesc",
    "Enter a domain and every page on it, including subdomains, will start muted.",
  );
  els.domainInput.placeholder = t("optionsDomainPlaceholder", "youtube.com");
  els.addDomainButton.textContent = t("addWebsiteButton", "Add website");
  els.quickPresetsLabel.textContent = t("quickPresetsLabel", "Quick presets");
  els.savedRulesTitle.textContent = t("optionsSavedRulesTitle", "Saved rules");
  els.savedRulesDesc.textContent = t(
    "optionsSavedRulesDesc",
    "Website rules mute every page on a domain. Page rules target one specific page or video.",
  );
  const searchLabel = t("optionsSearchPlaceholder", "Search rules");
  els.ruleSearch.placeholder = searchLabel;
  els.ruleSearch.setAttribute("aria-label", searchLabel);
  els.siteRulesTitle.textContent = t("optionsSiteRulesTitle", "Websites");
  els.pageRulesTitle.textContent = t("optionsPageRulesTitle", "Pages");
  els.siteEmpty.textContent = t(
    "optionsSiteEmpty",
    "No website rules yet. Add a domain above or pick a preset.",
  );
  els.pageEmpty.textContent = t(
    "optionsPageEmpty",
    "No page rules yet. Open the popup on a video or article and switch on “Remember this page”.",
  );
  els.searchEmpty.textContent = t(
    "optionsSearchEmpty",
    "No rules match your search.",
  );
  els.exportButton.textContent = t("optionsExportButton", "Export rules");
  els.importButton.textContent = t("optionsImportButton", "Import rules");
  els.clearAllButton.textContent = t("optionsClearAllButton", "Clear all rules");
  els.dataHint.textContent = t(
    "optionsDataHint",
    "Rules sync with your Chrome profile. Importing merges a rules file into your existing rules.",
  );
  els.shortcutsTitle.textContent = t(
    "optionsShortcutsTitle",
    "Keyboard shortcuts",
  );
  els.editShortcutsButton.textContent = t(
    "optionsEditShortcutsButton",
    "Change shortcuts",
  );
  els.toastUndo.textContent = t("optionsUndoButton", "Undo");

  const version = chrome.runtime.getManifest().version;
  els.versionLabel.textContent = `${name} v${version}`;
}

function attachEvents() {
  els.addSiteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await addSite(els.domainInput.value);
  });

  els.domainInput.addEventListener("input", clearDomainError);

  els.ruleSearch.addEventListener("input", () => {
    state.search = els.ruleSearch.value.trim().toLowerCase();
    render();
  });

  els.exportButton.addEventListener("click", exportRules);
  els.importButton.addEventListener("click", () => els.importFile.click());
  els.importFile.addEventListener("change", importRules);
  els.clearAllButton.addEventListener("click", clearAllRules);

  els.editShortcutsButton.addEventListener("click", async () => {
    try {
      await chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
    } catch {
      // Some managed browsers block opening chrome:// pages.
    }
  });

  els.toastUndo.addEventListener("click", async () => {
    const undoAction = state.undoAction;
    hideToast();
    if (undoAction) await undoAction();
  });
}

function handleStorageChanged(changes, areaName) {
  if (areaName !== "sync" || !changes[MuteRules.STORAGE_KEY]) return;
  const next = changes[MuteRules.STORAGE_KEY].newValue;
  state.rules = MuteRules.sanitizeRules(next);
  render();
}

async function notifyRulesChanged() {
  try {
    await chrome.runtime.sendMessage({ action: "rulesChanged" });
  } catch {
    // Saving already succeeded; the service worker will reconcile on its next event.
  }
}

async function commitRules(nextRules, { toast = "", undoable = true } = {}) {
  const previous = MuteRules.sanitizeRules(state.rules);
  const sanitized = MuteRules.sanitizeRules(nextRules);
  await MuteRules.saveRules(sanitized);
  state.rules = sanitized;
  render();
  await notifyRulesChanged();
  if (!toast) return;

  const undoAction = undoable
    ? async () => {
        await MuteRules.saveRules(previous);
        state.rules = previous;
        render();
        await notifyRulesChanged();
      }
    : null;
  showToast(toast, undoAction);
}

function showDomainError(message) {
  els.domainError.textContent = message;
  els.domainError.hidden = false;
  els.domainInput.setAttribute("aria-invalid", "true");
  els.domainInput.focus();
}

function clearDomainError() {
  els.domainError.hidden = true;
  els.domainError.textContent = "";
  els.domainInput.removeAttribute("aria-invalid");
}

async function addSite(value) {
  const normalized = MuteRules.normalizeDomain(value);
  if (!normalized) {
    showDomainError(
      t(
        "optionsInvalidDomain",
        "Enter a valid website domain, like youtube.com.",
      ),
    );
    return { ok: false };
  }

  const existing = state.rules.sites[normalized];
  if (existing === true) {
    clearDomainError();
    showToast(
      t("optionsRuleAlreadyToast", "Rule already exists: $1", [normalized]),
    );
    return { ok: true };
  }

  const next = MuteRules.sanitizeRules(state.rules);
  next.sites[normalized] = true;
  clearDomainError();
  await commitRules(next, {
    toast:
      existing === false
        ? t("optionsRuleEnabledToast", "Enabled rule: $1", [normalized])
        : t("optionsRuleAddedToast", "Added rule: $1", [normalized]),
  });
  els.domainInput.value = "";
  return { ok: true };
}

async function toggleRule(kind, key, enabled) {
  const next = MuteRules.sanitizeRules(state.rules);
  const label = kind === "site" ? key : MuteRules.formatPageKey(key);
  if (kind === "site") next.sites[key] = Boolean(enabled);
  else next.pages[key] = Boolean(enabled);

  await commitRules(next, {
    toast: enabled
      ? t("optionsRuleEnabledToast", "Enabled rule: $1", [label])
      : t("optionsRulePausedToast", "Paused rule: $1", [label]),
  });
}

async function removeRule(kind, key) {
  const next = MuteRules.sanitizeRules(state.rules);
  const label = kind === "site" ? key : MuteRules.formatPageKey(key);
  if (kind === "site") delete next.sites[key];
  else delete next.pages[key];

  await commitRules(next, {
    toast: t("optionsRuleRemovedToast", "Removed rule: $1", [label]),
  });
}

async function clearAllRules() {
  const siteEntries = MuteRules.getSiteEntries(state.rules);
  const pageEntries = MuteRules.getPageRuleEntries(state.rules);
  if (siteEntries.length + pageEntries.length === 0) return;

  const confirmed = window.confirm(
    t(
      "optionsClearConfirm",
      "Remove all website and page rules? You can undo this right after.",
    ),
  );
  if (!confirmed) return;

  await commitRules(MuteRules.sanitizeRules({}), {
    toast: t("optionsRulesClearedToast", "All rules cleared"),
  });
}

function exportRules() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    rules: MuteRules.sanitizeRules(state.rules),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "mute-tabs-rules.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(t("optionsExportSuccessToast", "Rules exported"));
}

async function importRules(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const raw =
      parsed && typeof parsed === "object" && parsed.rules
        ? parsed.rules
        : parsed;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Invalid rules file");
    }

    const incoming = MuteRules.sanitizeRules(raw);
    const importedCount =
      Object.keys(incoming.sites).length + Object.keys(incoming.pages).length;
    if (importedCount === 0) {
      showToast(
        t("optionsImportEmptyToast", "No rules found in that file."),
      );
      return;
    }

    const previous = MuteRules.sanitizeRules(state.rules);
    const merged = MuteRules.sanitizeRules(
      MuteRules.mergeRules(state.rules, incoming),
    );
    await MuteRules.saveRules(merged);
    state.rules = merged;
    render();
    await notifyRulesChanged();
    showToast(
      t("optionsImportSuccessToast", "Imported $1 rule(s)", [
        String(importedCount),
      ]),
      async () => {
        await MuteRules.saveRules(previous);
        state.rules = previous;
        render();
        await notifyRulesChanged();
      },
    );
  } catch {
    showToast(
      t(
        "optionsImportFailedToast",
        "Couldn't import that file. Choose a Mute Tabs rules export.",
      ),
    );
  }
}

function render() {
  const siteEntriesAll = MuteRules.getSiteEntries(state.rules);
  const pageEntriesAll = MuteRules.getPageRuleEntries(state.rules);
  const counts = MuteRules.getActiveRuleCounts(state.rules);

  els.activeRuleCount.textContent = String(counts.total);
  els.pausedRuleCount.textContent = String(counts.paused);

  const query = state.search;
  const matches = (value) =>
    !query || String(value || "").toLowerCase().includes(query);
  const siteEntries = siteEntriesAll.filter((entry) =>
    matches(entry.domain),
  );
  const pageEntries = pageEntriesAll.filter(
    (entry) =>
      matches(entry.label) || matches(entry.key) || matches(entry.url),
  );

  const hasAnyRules = siteEntriesAll.length + pageEntriesAll.length > 0;
  els.siteRuleCount.textContent = String(siteEntries.length);
  els.pageRuleCount.textContent = String(pageEntries.length);
  els.siteEmpty.hidden = siteEntriesAll.length > 0;
  els.pageEmpty.hidden = pageEntriesAll.length > 0;
  els.searchEmpty.hidden = !(
    query &&
    hasAnyRules &&
    siteEntries.length === 0 &&
    pageEntries.length === 0
  );

  els.siteRuleList.replaceChildren(
    ...siteEntries.map((entry) => createSiteRow(entry)),
  );
  els.pageRuleList.replaceChildren(
    ...pageEntries.map((entry) => createPageRow(entry)),
  );

  els.exportButton.disabled = !hasAnyRules;
  els.clearAllButton.disabled = !hasAnyRules;

  renderPresets();
}

function renderPresets() {
  const buttons = MuteRules.SITE_PRESETS.map((preset) => {
    const stateValue = state.rules.sites[preset.domain];
    const active = stateValue === true;
    const paused = stateValue === false;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `preset-chip${active ? " is-added" : paused ? " is-paused" : ""}`;
    button.disabled = active;

    const name = document.createElement("span");
    name.className = "preset-name";
    name.textContent = preset.label;

    const domain = document.createElement("span");
    domain.className = "preset-domain";
    domain.textContent = preset.domain;

    button.append(name, domain);

    if (active || paused) {
      const badge = document.createElement("span");
      badge.className = "preset-state";
      badge.textContent = active
        ? t("optionsPresetAdded", "Added")
        : t("optionsPresetPaused", "Paused");
      button.append(badge);
    }

    button.addEventListener("click", () => addSite(preset.domain));
    return button;
  });
  els.presetList.replaceChildren(...buttons);
}

function createSwitch(checked, ariaLabel, onChange) {
  const label = document.createElement("label");
  label.className = "switch";

  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.setAttribute("aria-label", ariaLabel);
  input.addEventListener("change", () => onChange(input.checked));

  const slider = document.createElement("span");
  slider.className = "slider";
  label.append(input, slider);
  return label;
}

function createRuleRow({
  kind,
  key,
  name,
  meta,
  enabled,
}) {
  const row = document.createElement("div");
  row.className = `rule-row${enabled ? "" : " is-paused"}`;

  const info = document.createElement("div");
  info.className = "rule-info";

  const nameEl = document.createElement("span");
  nameEl.className = "rule-name";
  nameEl.textContent = name;
  nameEl.title = name;

  const metaEl = document.createElement("span");
  metaEl.className = "rule-meta";
  metaEl.textContent = meta;
  metaEl.title = meta;

  info.append(nameEl, metaEl);
  row.append(info);

  if (!enabled) {
    const chip = document.createElement("span");
    chip.className = "rule-paused-chip";
    chip.textContent = t("optionsPausedChip", "Paused");
    row.append(chip);
  }

  row.append(
    createSwitch(
      enabled,
      t("optionsRuleEnableAria", "Enable rule for $1", [name]),
      (nextEnabled) => toggleRule(kind, key, nextEnabled),
    ),
  );

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "rule-remove";
  removeButton.textContent = t("optionsRemoveButton", "Remove");
  removeButton.setAttribute(
    "aria-label",
    t("optionsRemoveRuleAria", "Remove rule for $1", [name]),
  );
  removeButton.addEventListener("click", () => removeRule(kind, key));
  row.append(removeButton);

  return row;
}

function createSiteRow(entry) {
  return createRuleRow({
    kind: "site",
    key: entry.domain,
    name: entry.domain,
    meta: t("optionsSiteRuleMeta", "Website rule · includes subdomains"),
    enabled: entry.enabled,
  });
}

function createPageRow(entry) {
  return createRuleRow({
    kind: "page",
    key: entry.key,
    name: entry.label,
    meta: entry.url || entry.key,
    enabled: entry.enabled,
  });
}

async function loadShortcuts() {
  if (!chrome.commands?.getAll) return;
  const definitions = [
    {
      name: "mute_unmute_tab",
      label: t("muteUnmuteTab", "Mute / Unmute Current Tab"),
    },
    {
      name: "mute_unmute_all_tabs",
      label: t("muteUnmuteAllTabs", "Mute all tabs in this window"),
    },
    {
      name: "focus_mode",
      label: t("focusModeLabel", "Focus mode"),
    },
  ];

  let commands = [];
  try {
    commands = await chrome.commands.getAll();
  } catch {
    commands = [];
  }

  const rows = definitions.map((definition) => {
    const row = document.createElement("li");
    row.className = "shortcut-row";

    const label = document.createElement("span");
    label.className = "shortcut-label";
    label.textContent = definition.label;

    const keys = document.createElement("span");
    keys.className = "shortcut-keys";
    const shortcut = commands.find(
      (command) => command.name === definition.name,
    )?.shortcut;
    if (shortcut) {
      for (const part of shortcut.split("+").filter(Boolean)) {
        const kbd = document.createElement("kbd");
        kbd.textContent = part;
        keys.append(kbd);
      }
    } else {
      const kbd = document.createElement("kbd");
      kbd.className = "is-unset";
      kbd.textContent = t("shortcutsUnavailable", "Not set");
      keys.append(kbd);
    }

    row.append(label, keys);
    return row;
  });
  els.shortcutList.replaceChildren(...rows);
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
