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
    domainInput: document.getElementById("domainInput"),
    addDomainButton: document.getElementById("addDomainButton"),
    domainList: document.getElementById("domainList"),
    emptyState: document.getElementById("emptyState"),
    presetList: document.getElementById("presetList"),
    savedSitesLabel: document.getElementById("savedSitesLabel"),
  };
}

function setStaticText(elements) {
  document.title = "Mute Tabs Settings";
  elements.optionsTitle.textContent = "Manage muted websites";
  elements.optionsEyebrow.textContent = "Website rules";
  elements.optionsSubtitle.textContent =
    "Add domains you always want muted. Subdomains are matched automatically.";
  elements.addDomainButton.textContent = "Add website";
  elements.savedSitesLabel.textContent = "Saved websites";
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
  const normalized = MuteRules.normalizeDomain(presetDomain || elements.domainInput.value);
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
