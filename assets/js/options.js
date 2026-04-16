const STORAGE_KEY = "muteRules";
const MAX_DOMAINS = 100;
const DOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;

document.addEventListener("DOMContentLoaded", async () => {
  const elements = {
    domainInput: document.getElementById("domainInput"),
    addDomainButton: document.getElementById("addDomainButton"),
    domainList: document.getElementById("domainList"),
  };

  await renderDomainList(elements);

  const addDomain = async () => await addCustomDomain(elements);
  elements.addDomainButton.addEventListener("click", addDomain);
  elements.domainInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addDomain();
    }
  });
});

async function getRules() {
  const stored = await chrome.storage.sync.get({
    [STORAGE_KEY]: { pages: {}, sites: {}, domains: {} },
  });
  return stored[STORAGE_KEY] || { pages: {}, sites: {}, domains: {} };
}

async function saveRules(rules) {
  await chrome.storage.sync.set({ [STORAGE_KEY]: rules });
}

function isValidDomain(domain) {
  if (!domain || domain.length > 253) return false;
  return DOMAIN_REGEX.test(domain);
}

function normalizeDomain(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
}

async function addCustomDomain(elements) {
  const domain = normalizeDomain(elements.domainInput.value);
  
  if (!domain) {
    elements.domainInput.classList.add("error");
    setTimeout(() => elements.domainInput.classList.remove("error"), 1500);
    return;
  }

  if (!isValidDomain(domain)) {
    elements.domainInput.classList.add("error");
    elements.domainInput.setAttribute("data-error", "Invalid domain format");
    setTimeout(() => {
      elements.domainInput.classList.remove("error");
      elements.domainInput.removeAttribute("data-error");
    }, 1500);
    return;
  }

  const rules = await getRules();
  const domainCount = Object.keys(rules.domains).length;

  if (domainCount >= MAX_DOMAINS) {
    elements.domainInput.classList.add("error");
    elements.domainInput.setAttribute("data-error", `Max ${MAX_DOMAINS} domains`);
    setTimeout(() => {
      elements.domainInput.classList.remove("error");
      elements.domainInput.removeAttribute("data-error");
    }, 1500);
    return;
  }

  if (rules.domains[domain]) return; // Already exists

  rules.domains[domain] = true;
  await saveRules(rules);
  await chrome.runtime.sendMessage({ action: "applyRulesToAllTabs" });
  elements.domainInput.value = "";
  elements.domainInput.classList.add("success");
  setTimeout(() => elements.domainInput.classList.remove("success"), 800);
  await renderDomainList(elements);
}

async function renderDomainList(elements) {
  const rules = await getRules();
  const items = Object.keys(rules.domains).sort();
  elements.domainList.innerHTML = "";

  items.forEach((domain) => {
    const chip = document.createElement("div");
    chip.className = "domain-chip";
    chip.textContent = domain;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "chip-remove";
    removeButton.setAttribute("aria-label", `Remove ${domain}`);
    removeButton.textContent = "×";
    removeButton.addEventListener("click", async () => {
      const nextRules = await getRules();
      delete nextRules.domains[domain];
      await saveRules(nextRules);
      await chrome.runtime.sendMessage({ action: "applyRulesToAllTabs" });
      await renderDomainList(elements);
    });

    chip.appendChild(removeButton);
    elements.domainList.appendChild(chip);
  });
}
