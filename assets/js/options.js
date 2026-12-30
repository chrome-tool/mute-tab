const els = {};
const state = {
  rules: { pages: {}, sites: {} },
  scope: "site",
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
    "addRuleForm",
    "ruleInput",
    "addRuleButton",
    "ruleError",
    "rulePreview",
    "scopeSwitch",
    "scopeSite",
    "scopePage",
    "scopeSiteLabel",
    "scopePageLabel",
    "scopeDesc",
    "scopeWarning",
    "scopeWarningText",
    "usePageInsteadButton",
    "ruleNoteLoad",
    "ruleNoteImmediate",
    "quickPresetsLabel",
    "presetsDesc",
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
  document.title = `${name} — ${t("optionsEyebrow", "Auto-mute")}`;
  els.optionsEyebrow.textContent = t("optionsEyebrow", "Auto-mute");
  els.optionsTitle.textContent = t("optionsTitle", "Auto-mute rules");
  els.optionsSubtitle.textContent = t(
    "optionsSubtitle",
    "Keep chosen sites and pages silent whenever they load. Add rules here, or switch one on in the popup while you browse.",
  );
  els.activeRulesLabel.textContent = t(
    "optionsActiveRulesLabel",
    "active rules",
  );
  els.pausedRulesLabel.textContent = t("optionsPausedRulesLabel", "paused");
  els.addRuleTitle.textContent = t(
    "optionsAddRuleTitle",
    "Add an auto-mute rule",
  );
  els.addRuleDesc.textContent = t(
    "optionsAddRuleDesc",
    "Choose whether to mute a whole site or a single page, then enter a domain or page address.",
  );
  els.scopeSwitch.setAttribute(
    "aria-label",
    t("optionsScopeAria", "Rule scope"),
  );
  els.scopeSiteLabel.textContent = t("optionsScopeSite", "Whole site");
  els.scopePageLabel.textContent = t("optionsScopePage", "Single page");
  els.quickPresetsLabel.textContent = t(
    "quickPresetsLabel",
    "Social feeds worth muting",
  );
  els.presetsDesc.textContent = t(
    "presetsDesc",
    "Feeds that tend to autoplay videos. Click one to mute the whole site — undo is available right after.",
  );
  els.ruleNoteLoad.textContent = t(
    "optionsRuleNoteLoad",
    "Rules mute a tab when the page loads or navigates. If you unmute it by hand, it stays unmuted until you reload or navigate again.",
  );
  els.ruleNoteImmediate.textContent = t(
    "optionsRuleNoteImmediate",
    "Adding or enabling a rule mutes matching tabs that are already open right away. Pausing keeps the rule saved but inactive.",
  );
  updateScopeUI();
  els.savedRulesTitle.textContent = t("optionsSavedRulesTitle", "Saved rules");
  els.savedRulesDesc.textContent = t(
    "optionsSavedRulesDesc",
    "Whole-site rules mute a domain and its subdomains. Page rules mute one exact page or video. Paused rules stay saved but stop muting.",
  );
  const searchLabel = t("optionsSearchPlaceholder", "Search rules");
  els.ruleSearch.placeholder = searchLabel;
  els.ruleSearch.setAttribute("aria-label", searchLabel);
  els.siteRulesTitle.textContent = t(
    "optionsSiteRulesTitle",
    "Whole-site rules",
  );
  els.pageRulesTitle.textContent = t("optionsPageRulesTitle", "Page rules");
  els.siteEmpty.textContent = t(
    "optionsSiteEmpty",
    "No whole-site rules yet. Add a domain above, or turn on “Auto-mute this site” in the popup on the site you want quiet.",
  );
  els.pageEmpty.textContent = t(
    "optionsPageEmpty",
    "No page rules yet. Switch to “Single page” above to add a URL, or turn on “Auto-mute this page” in the popup on a video or article.",
  );
  els.searchEmpty.textContent = t(
    "optionsSearchEmpty",
    "No rules match your search.",
  );
  els.exportButton.textContent = t("optionsExportButton", "Export rules");
  els.importButton.textContent = t("optionsImportButton", "Import rules");
  els.clearAllButton.textContent = t(
    "optionsClearAllButton",
    "Clear all rules",
  );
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
  els.addRuleForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.scope === "page") await addPage(els.ruleInput.value);
    else await addSite(els.ruleInput.value);
  });

  els.ruleInput.addEventListener("input", () => {
    clearRuleError();
    updateRulePreview();
  });

  for (const radio of [els.scopeSite, els.scopePage]) {
    radio.addEventListener("change", () => {
      if (radio.checked) setScope(radio.value);
    });
  }

  els.usePageInsteadButton.addEventListener("click", async () => {
    setScope("page");
    await addPage(els.ruleInput.value);
  });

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

function showRuleError(message) {
  els.ruleError.textContent = message;
  els.ruleError.hidden = false;
  els.ruleInput.setAttribute("aria-invalid", "true");
  els.ruleInput.focus();
}

function clearRuleError() {
  els.ruleError.hidden = true;
  els.ruleError.textContent = "";
  els.ruleInput.removeAttribute("aria-invalid");
}

function setScope(scope) {
  state.scope = scope === "page" ? "page" : "site";
  els.scopeSite.checked = state.scope === "site";
  els.scopePage.checked = state.scope === "page";
  clearRuleError();
  updateScopeUI();
}

function updateScopeUI() {
  const isPage = state.scope === "page";
  els.scopeDesc.textContent = isPage
    ? t(
        "optionsScopePageDesc",
        "Mutes only this one exact page or video. YouTube and Bilibili video links are matched by video ID, so playlist or timestamp parameters don't matter.",
      )
    : t(
        "optionsScopeSiteDesc",
        "Mutes every page on the domain and all its subdomains — handy for sites you only read or browse. Example: youtube.com also covers music.youtube.com.",
      );
  els.ruleInput.placeholder = isPage
    ? t("optionsPagePlaceholder", "https://www.youtube.com/watch?v=...")
    : t("optionsDomainPlaceholder", "youtube.com");
  els.addRuleButton.textContent = isPage
    ? t("addPageRuleButton", "Add page rule")
    : t("addSiteRuleButton", "Add whole-site rule");
  els.usePageInsteadButton.textContent = t(
    "optionsUsePageInstead",
    "Add as a page rule instead",
  );
  updateRulePreview();
}

function updateRulePreview() {
  const value = els.ruleInput.value.trim();
  els.rulePreview.hidden = true;
  els.rulePreview.textContent = "";
  els.scopeWarning.hidden = true;
  els.scopeWarningText.textContent = "";
  if (!value) return;

  if (state.scope === "page") {
    const url = MuteRules.normalizePageUrl(value);
    const keys = url ? MuteRules.buildRuleKeys(url) : { pageKey: "" };
    if (!keys.pageKey) return;
    els.rulePreview.textContent = t(
      "optionsPagePreview",
      "Will mute only this page: $1",
      [MuteRules.formatPageKey(keys.pageKey)],
    );
    els.rulePreview.hidden = false;
    return;
  }

  const domain = MuteRules.normalizeDomain(value);
  if (!domain) return;
  els.rulePreview.textContent = t(
    "optionsSitePreview",
    "Will mute every page on $1 and its subdomains.",
    [domain],
  );
  els.rulePreview.hidden = false;

  if (MuteRules.looksLikePageUrl(value)) {
    els.scopeWarningText.textContent = t(
      "optionsSiteUrlWarning",
      "This address points to a single page. As a whole-site rule it would mute all of $1.",
      [domain],
    );
    els.scopeWarning.hidden = false;
  }
}

async function addSite(value) {
  const normalized = MuteRules.normalizeDomain(value);
  if (!normalized) {
    showRuleError(
      t("optionsInvalidDomain", "Enter a valid domain, like youtube.com."),
    );
    return { ok: false };
  }

  const existing = state.rules.sites[normalized];
  if (existing === true) {
    clearRuleError();
    showToast(
      t("optionsRuleAlreadyToast", "Rule already exists: $1", [normalized]),
    );
    return { ok: true };
  }

  const next = MuteRules.sanitizeRules(state.rules);
  next.sites[normalized] = true;
  clearRuleError();
  await commitRules(next, {
    toast:
      existing === false
        ? t("optionsRuleEnabledToast", "Enabled rule: $1", [normalized])
        : t("optionsRuleAddedToast", "Added rule: $1", [normalized]),
  });
  els.ruleInput.value = "";
  updateRulePreview();
  return { ok: true };
}

async function addPage(value) {
  const url = MuteRules.normalizePageUrl(value);
  const keys = url ? MuteRules.buildRuleKeys(url) : { pageKey: "" };
  if (!keys.pageKey) {
    showRuleError(
      t(
        "optionsInvalidPage",
        "Enter a valid page URL, like https://www.youtube.com/watch?v=…",
      ),
    );
    return { ok: false };
  }

  const label = MuteRules.formatPageKey(keys.pageKey);
  const existing = state.rules.pages[keys.pageKey];
  if (existing === true) {
    clearRuleError();
    showToast(t("optionsRuleAlreadyToast", "Rule already exists: $1", [label]));
    return { ok: true };
  }

  const next = MuteRules.sanitizeRules(state.rules);
  next.pages[keys.pageKey] = true;
  clearRuleError();
  await commitRules(next, {
    toast:
      existing === false
        ? t("optionsRuleEnabledToast", "Enabled rule: $1", [label])
        : t("optionsRuleAddedToast", "Added rule: $1", [label]),
  });
  els.ruleInput.value = "";
  updateRulePreview();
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
      "Remove all whole-site and page rules? You can undo this right after.",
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
      showToast(t("optionsImportEmptyToast", "No rules found in that file."));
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
    !query ||
    String(value || "")
      .toLowerCase()
      .includes(query);
  const siteEntries = siteEntriesAll.filter((entry) => matches(entry.domain));
  const pageEntries = pageEntriesAll.filter(
    (entry) => matches(entry.label) || matches(entry.key) || matches(entry.url),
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

function createRuleRow({ kind, key, name, meta, enabled }) {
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
    meta: t("optionsSiteRuleMeta", "Whole-site rule · includes subdomains"),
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
