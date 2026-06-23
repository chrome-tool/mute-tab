document.addEventListener("DOMContentLoaded", async () => {
  const elements = getElements();
  setStaticText(elements);
  await renderSiteList(elements);
  renderPresets(elements);
  attachEvents(elements);
});

function getElements() {
  return {
    optionsTitle: document.getElementById("optionsTitle"),
    optionsEyebrow: document.getElementById("optionsEyebrow"),
    optionsSubtitle: document.getElementById("optionsSubtitle"),
    quickPresetsLabel: document.getElementById("quickPresetsLabel"),
    domainInput: document.getElementById("domainInput"),
    addDomainButton: document.getElementById("addDomainButton"),
    domainList: document.getElementById("domainList"),
    emptyState: document.getElementById("emptyState"),
    presetList: document.getElementById("presetList"),
    savedSitesLabel: document.getElementById("savedSitesLabel"),
  };
}

function t(name, fallback) {
  return chrome.i18n.getMessage(name) || fallback;
}

function setStaticText(elements) {
  document.title =
    t("extensionName", "Mute Tabs") +
    " — " +
    t("optionsEyebrow", "Website rules");
  elements.optionsTitle.textContent = t(
    "domainRulesLabel",
    "Manage muted websites",
  );
  elements.optionsEyebrow.textContent = t("optionsEyebrow", "Website rules");
  elements.optionsSubtitle.textContent = t(
    "optionsSubtitle",
    "Add domains you always want muted. Subdomains are matched automatically.",
  );
  if (elements.quickPresetsLabel) {
    elements.quickPresetsLabel.textContent = t(
      "quickPresetsLabel",
      "Quick presets",
    );
  }
  elements.addDomainButton.textContent = t("addWebsiteButton", "Add website");
  elements.savedSitesLabel.textContent = t(
    "savedWebsitesLabel",
    "Saved websites",
  );
  elements.emptyState.textContent = t(
    "noSavedSites",
    "No websites saved yet. Add one above to make it mute automatically.",
  );
}

function attachEvents(elements) {
  elements.addDomainButton.addEventListener("click", async () => {
    await addSite(elements);
  });

  elements.domainInput.addEventListener("keydown", async (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      await addSite(elements);
    }
  });
}

async function addSite(elements, presetDomain = "") {
  const normalized = MuteRules.normalizeDomain(
    presetDomain || elements.domainInput.value,
  );
  if (!normalized) {
    elements.domainInput.focus();
    return;
  }

  const rules = await MuteRules.getRules();
  rules.sites[normalized] = true;
  await MuteRules.saveRules(rules);
  await chrome.runtime.sendMessage({ action: "applyRulesToAllTabs" });
  elements.domainInput.value = "";
  await renderSiteList(elements);
}

async function removeSite(domain, elements) {
  const rules = await MuteRules.getRules();
  delete rules.sites[domain];
  await MuteRules.saveRules(rules);
  await chrome.runtime.sendMessage({ action: "applyRulesToAllTabs" });
  await renderSiteList(elements);
}

async function renderSiteList(elements) {
  const rules = await MuteRules.getRules();
  const items = MuteRules.getSiteEntries(rules);
  elements.domainList.innerHTML = "";
  elements.emptyState.hidden = items.length > 0;

  items.forEach((domain) => {
    const chip = document.createElement("div");
    chip.className = "domain-chip";

    const label = document.createElement("span");
    label.textContent = domain;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "chip-remove";
    removeButton.setAttribute("aria-label", `Remove ${domain}`);
    removeButton.textContent = "Remove";
    removeButton.addEventListener("click", async () => {
      await removeSite(domain, elements);
    });

    chip.append(label, removeButton);
    elements.domainList.appendChild(chip);
  });
}

function renderPresets(elements) {
  elements.presetList.innerHTML = "";
  MuteRules.SITE_PRESETS.forEach((preset) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "preset-chip";
    button.textContent = `${preset.label} (${preset.domain})`;
    button.addEventListener("click", async () => {
      await addSite(elements, preset.domain);
    });
    elements.presetList.appendChild(button);
  });
}
