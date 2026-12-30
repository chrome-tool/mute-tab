(() => {
  const STORAGE_KEY = "muteRules";
  const DEFAULT_RULES = { pages: {}, sites: {} };
  const SETTINGS_KEY = "muteSettings";
  const DEFAULT_SETTINGS = { alwaysMute: false, focusMode: false };
  const SITE_PRESETS = [
    { label: "Facebook", domain: "facebook.com" },
    { label: "Instagram", domain: "instagram.com" },
    { label: "X / Twitter", domain: "x.com" },
    { label: "Reddit", domain: "reddit.com" },
    { label: "TikTok", domain: "tiktok.com" },
  ];
  const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

  function normalizeHostname(hostname) {
    return String(hostname || "")
      .toLowerCase()
      .replace(/^www\./, "");
  }

  function isValidHostname(hostname) {
    if (!hostname || hostname.length > 253) return false;
    const labels = hostname.split(".");
    if (labels.length < 2) return false;
    if (!labels.every((label) => HOST_LABEL.test(label))) return false;
    const tld = labels[labels.length - 1];
    return tld.length >= 2 && !/^\d+$/.test(tld);
  }

  function parseHttpUrl(value) {
    let input = String(value || "").trim();
    if (!input) return null;
    if (/^https?:\/\//i.test(input)) {
      // Already has an http(s) scheme.
    } else if (
      /^[a-z][a-z0-9+.-]*:/i.test(input) &&
      !/^[^/?#]+:\d+(?:[/?#]|$)/.test(input)
    ) {
      // Reject other schemes such as mailto:, javascript:, or chrome:
      // instead of turning them into a bogus "https://..." host.
      return null;
    } else {
      input = `https://${input}`;
    }
    try {
      const parsed = new URL(input);
      if (!/^https?:$/.test(parsed.protocol)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function normalizeDomain(value) {
    const parsed = parseHttpUrl(value);
    if (!parsed) return "";
    const hostname = normalizeHostname(parsed.hostname);
    return isValidHostname(hostname) ? hostname : "";
  }

  function normalizePageUrl(value) {
    const parsed = parseHttpUrl(value);
    if (!parsed) return "";
    const hostname = normalizeHostname(parsed.hostname);
    if (!isValidHostname(hostname)) return "";
    return parsed.href;
  }

  function looksLikePageUrl(value) {
    const parsed = parseHttpUrl(value);
    if (!parsed) return false;
    const hostname = normalizeHostname(parsed.hostname);
    if (!isValidHostname(hostname)) return false;
    return parsed.pathname !== "/" || Boolean(parsed.search);
  }

  function cloneDefaultRules() {
    return { pages: {}, sites: {} };
  }

  function isSafeKey(key) {
    return key !== "__proto__" && key !== "prototype" && key !== "constructor";
  }

  function sanitizeMap(value) {
    const out = {};
    if (!value || typeof value !== "object") return out;
    for (const [key, enabled] of Object.entries(value)) {
      if (typeof key !== "string" || !key || !isSafeKey(key)) continue;
      if (typeof enabled === "boolean") out[key] = enabled;
    }
    return out;
  }

  function sanitizeRules(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const sites = {};
    for (const [domain, enabled] of Object.entries({
      ...(source.domains || {}),
      ...(source.sites || {}),
    })) {
      if (typeof enabled !== "boolean") continue;
      const normalized = normalizeDomain(domain);
      if (normalized) sites[normalized] = enabled;
    }
    return {
      pages: sanitizeMap(source.pages),
      sites,
    };
  }

  async function getRules() {
    const stored = await chrome.storage.sync.get({
      [STORAGE_KEY]: cloneDefaultRules(),
    });
    return sanitizeRules(stored[STORAGE_KEY]);
  }

  async function saveRules(rules) {
    await chrome.storage.sync.set({
      [STORAGE_KEY]: sanitizeRules(rules),
    });
  }

  async function ensureStorageShape() {
    const rules = await getRules();
    await saveRules(rules);
    return rules;
  }

  function isSupportedUrl(url) {
    try {
      const parsed = new URL(url);
      return /^https?:$/.test(parsed.protocol);
    } catch {
      return false;
    }
  }

  function displayHost(parsedUrl, siteKey) {
    return parsedUrl.port ? `${siteKey}:${parsedUrl.port}` : siteKey;
  }

  function buildRuleKeys(url) {
    if (!isSupportedUrl(url)) {
      return { pageKey: "", siteKey: "" };
    }

    const parsed = new URL(url);
    const siteKey = normalizeHostname(parsed.hostname);
    return {
      pageKey: buildPageKey(parsed, siteKey),
      siteKey,
    };
  }

  function isSameOrSubdomain(hostname, domain) {
    return hostname === domain || hostname.endsWith(`.${domain}`);
  }

  function buildPageKey(parsedUrl, siteKey) {
    if (
      isSameOrSubdomain(siteKey, "youtube.com") &&
      parsedUrl.pathname === "/watch" &&
      parsedUrl.searchParams.get("v")
    ) {
      return `youtube:${parsedUrl.searchParams.get("v")}`;
    }

    if (isSameOrSubdomain(siteKey, "bilibili.com")) {
      const match = parsedUrl.pathname.match(/\/video\/(BV[\dA-Za-z]+|av\d+)/i);
      if (match) {
        return `bilibili:${match[1]}`;
      }
    }

    return `${parsedUrl.protocol}//${displayHost(parsedUrl, siteKey)}${parsedUrl.pathname}${parsedUrl.search}`;
  }

  function getPageLabel(url) {
    if (!isSupportedUrl(url)) return "";

    const parsed = new URL(url);
    const siteKey = normalizeHostname(parsed.hostname);

    if (
      isSameOrSubdomain(siteKey, "youtube.com") &&
      parsed.pathname === "/watch" &&
      parsed.searchParams.get("v")
    ) {
      return `YouTube video ${parsed.searchParams.get("v")}`;
    }

    if (isSameOrSubdomain(siteKey, "bilibili.com")) {
      const match = parsed.pathname.match(/\/video\/(BV[\dA-Za-z]+|av\d+)/i);
      if (match) {
        return `Bilibili video ${match[1]}`;
      }
    }

    return `${displayHost(parsed, siteKey)}${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search || ""}`;
  }

  function formatPageKey(pageKey) {
    if (!pageKey) return "";
    const youtube = pageKey.match(/^youtube:(.+)$/);
    if (youtube) return `YouTube video ${youtube[1]}`;
    const bilibili = pageKey.match(/^bilibili:(.+)$/i);
    if (bilibili) return `Bilibili video ${bilibili[1]}`;
    if (/^https?:\/\//.test(pageKey)) {
      try {
        const parsed = new URL(pageKey);
        const host = displayHost(parsed, normalizeHostname(parsed.hostname));
        return `${host}${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`;
      } catch {
        return pageKey;
      }
    }
    return pageKey;
  }

  function getPageRuleUrl(pageKey) {
    if (!pageKey) return "";
    const youtube = pageKey.match(/^youtube:(.+)$/);
    if (youtube) {
      return `https://www.youtube.com/watch?v=${encodeURIComponent(youtube[1])}`;
    }
    const bilibili = pageKey.match(/^bilibili:(.+)$/i);
    if (bilibili) {
      return `https://www.bilibili.com/video/${encodeURIComponent(bilibili[1])}`;
    }
    return /^https?:\/\//.test(pageKey) ? pageKey : "";
  }

  function getSiteLabel(url) {
    if (!isSupportedUrl(url)) return "";
    return normalizeHostname(new URL(url).hostname);
  }

  function getMatchingSite(url, sites) {
    if (!isSupportedUrl(url)) return "";
    const hostname = normalizeHostname(new URL(url).hostname);
    const matches = Object.keys(sites || {})
      .filter(
        (site) =>
          sites[site] === true && isSameOrSubdomain(hostname, site),
      )
      .sort((a, b) => b.length - a.length);
    return matches[0] || "";
  }

  function matchesSiteRule(url, sites) {
    return Boolean(getMatchingSite(url, sites));
  }

  function getRuleMatch(url, rules) {
    const current = rules || {};
    if (!isSupportedUrl(url)) return { type: "none", key: "", label: "" };
    const keys = buildRuleKeys(url);
    if (keys.pageKey && current.pages && current.pages[keys.pageKey] === true) {
      return { type: "page", key: keys.pageKey, label: getPageLabel(url) };
    }
    const site = getMatchingSite(url, current.sites || {});
    if (site) {
      return { type: "site", key: site, label: site };
    }
    return { type: "none", key: "", label: "" };
  }

  function getMuteStateForUrl(url, rules) {
    return getRuleMatch(url, rules).type === "none" ? null : true;
  }

  function getSiteEntries(rules) {
    const sites = rules?.sites || {};
    return Object.keys(sites)
      .sort()
      .map((domain) => ({ domain, enabled: sites[domain] === true }));
  }

  function getPageRuleEntries(rules) {
    const pages = rules?.pages || {};
    return Object.keys(pages)
      .map((key) => ({
        key,
        label: formatPageKey(key),
        url: getPageRuleUrl(key),
        enabled: pages[key] === true,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  function getActiveRuleCounts(rules) {
    const siteEntries = getSiteEntries(rules);
    const pageEntries = getPageRuleEntries(rules);
    const sites = siteEntries.filter((entry) => entry.enabled).length;
    const pages = pageEntries.filter((entry) => entry.enabled).length;
    return {
      sites,
      pages,
      paused:
        siteEntries.length -
        sites +
        (pageEntries.length - pages),
      total: sites + pages,
    };
  }

  function mergeRules(baseRules, incomingRules) {
    const base = sanitizeRules(baseRules);
    const incoming = sanitizeRules(incomingRules);
    return {
      pages: { ...base.pages, ...incoming.pages },
      sites: { ...base.sites, ...incoming.sites },
    };
  }

  async function getSettings() {
    const stored = await chrome.storage.sync.get({
      [SETTINGS_KEY]: DEFAULT_SETTINGS,
    });
    return { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
  }

  async function saveSettings(settings) {
    await chrome.storage.sync.set({ [SETTINGS_KEY]: settings });
  }

  globalThis.MuteRules = {
    STORAGE_KEY,
    SETTINGS_KEY,
    DEFAULT_RULES,
    DEFAULT_SETTINGS,
    SITE_PRESETS,
    ensureStorageShape,
    getRules,
    saveRules,
    sanitizeRules,
    mergeRules,
    normalizeHostname,
    normalizeDomain,
    normalizePageUrl,
    looksLikePageUrl,
    isValidHostname,
    isSupportedUrl,
    buildRuleKeys,
    getPageLabel,
    formatPageKey,
    getPageRuleUrl,
    getSiteLabel,
    getMatchingSite,
    matchesSiteRule,
    getRuleMatch,
    getMuteStateForUrl,
    isSameOrSubdomain,
    getSiteEntries,
    getPageRuleEntries,
    getActiveRuleCounts,
    getSettings,
    saveSettings,
  };
})();
