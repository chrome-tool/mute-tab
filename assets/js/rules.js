(() => {
  const STORAGE_KEY = "muteRules";
  const DEFAULT_RULES = { pages: {}, sites: {} };
  const SETTINGS_KEY = "muteSettings";
  const DEFAULT_SETTINGS = { alwaysMute: false, focusMode: false };
  const SITE_PRESETS = [
    { label: "YouTube", domain: "youtube.com" },
    { label: "Bilibili", domain: "bilibili.com" },
    { label: "Twitch", domain: "twitch.tv" },
    { label: "Netflix", domain: "netflix.com" },
    { label: "Spotify", domain: "spotify.com" },
    { label: "TikTok", domain: "tiktok.com" },
    { label: "Twitter / X", domain: "x.com" },
    { label: "Facebook", domain: "facebook.com" },
    { label: "Instagram", domain: "instagram.com" },
    { label: "Reddit", domain: "reddit.com" },
    { label: "Amazon Prime", domain: "primevideo.com" },
    { label: "Disney+", domain: "disneyplus.com" },
  ];

  function normalizeHostname(hostname) {
    return hostname.toLowerCase().replace(/^www\./, "");
  }

  function normalizeDomain(value) {
    return value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "")
      .replace(/^www\./, "");
  }

  function cloneDefaultRules() {
    return {
      pages: {},
      sites: {},
    };
  }

  async function getRules() {
    const stored = await chrome.storage.sync.get({
      [STORAGE_KEY]: cloneDefaultRules(),
    });
    const raw = stored[STORAGE_KEY] || cloneDefaultRules();
    const sites = {
      ...(raw.sites || {}),
      ...(raw.domains || {}),
    };

    return {
      pages: raw.pages || {},
      sites,
    };
  }

  async function saveRules(rules) {
    await chrome.storage.sync.set({
      [STORAGE_KEY]: {
        pages: rules.pages || {},
        sites: rules.sites || {},
      },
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

  function buildPageKey(parsedUrl, siteKey) {
    if (
      siteKey.includes("youtube.com") &&
      parsedUrl.pathname === "/watch" &&
      parsedUrl.searchParams.get("v")
    ) {
      return `youtube:${parsedUrl.searchParams.get("v")}`;
    }

    if (siteKey.includes("bilibili.com")) {
      const match = parsedUrl.pathname.match(/\/video\/(BV[\dA-Za-z]+|av\d+)/i);
      if (match) {
        return `bilibili:${match[1]}`;
      }
    }

    return `${parsedUrl.protocol}//${siteKey}${parsedUrl.pathname}${parsedUrl.search}`;
  }

  function getPageLabel(url) {
    if (!isSupportedUrl(url)) return "";

    const parsed = new URL(url);
    const siteKey = normalizeHostname(parsed.hostname);

    if (
      siteKey.includes("youtube.com") &&
      parsed.pathname === "/watch" &&
      parsed.searchParams.get("v")
    ) {
      return `YouTube video ${parsed.searchParams.get("v")}`;
    }

    if (siteKey.includes("bilibili.com")) {
      const match = parsed.pathname.match(/\/video\/(BV[\dA-Za-z]+|av\d+)/i);
      if (match) {
        return `Bilibili video ${match[1]}`;
      }
    }

    return `${parsed.pathname || "/"}${parsed.search || ""}`;
  }

  function getSiteLabel(url) {
    if (!isSupportedUrl(url)) return "";
    return normalizeHostname(new URL(url).hostname);
  }

  function matchesSiteRule(url, sites) {
    if (!isSupportedUrl(url)) return false;
    const hostname = normalizeHostname(new URL(url).hostname);
    return Object.keys(sites).some(
      (site) => hostname === site || hostname.endsWith(`.${site}`),
    );
  }

  function getMuteStateForUrl(url, rules) {
    const keys = buildRuleKeys(url);

    if (keys.pageKey && rules.pages[keys.pageKey]) {
      return true;
    }

    if (keys.siteKey && matchesSiteRule(url, rules.sites || {})) {
      return true;
    }

    return null;
  }

  function getSiteEntries(rules) {
    return Object.keys(rules.sites || {}).sort();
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
    DEFAULT_RULES,
    SITE_PRESETS,
    ensureStorageShape,
    getRules,
    saveRules,
    normalizeHostname,
    normalizeDomain,
    isSupportedUrl,
    buildRuleKeys,
    getPageLabel,
    getSiteLabel,
    matchesSiteRule,
    getMuteStateForUrl,
    getSiteEntries,
    getSettings,
    saveSettings,
  };
})();
