# Mute Tabs

One-click quiet for noisy Chrome tabs: **Focus mode**, **mute all sound**, and automatic mute rules that remember which sites and pages should stay silent.

Mute Tabs is a lightweight Manifest V3 extension (only `storage` and `tabs` permissions). It has no account and no analytics; the extension itself makes no network requests, and your rules live in Chrome's synced storage. (As in earlier releases, install/update opens the hosted welcome or changelog page on `chrome-tool.github.io`, and uninstall opens the hosted uninstall page.)

> **中文简介**：Mute Tabs 是一款让 Chrome 标签页“该响才响”的静音扩展。支持专注模式（只让当前活动标签页发声）、一键静音所有正在发声的标签页、始终静音，以及按整站 / 单页自动静音规则（在弹窗或规则页都可添加）；提供带实时预览与防误操作提示的规则管理页、导入导出、快捷键和 5 种完整界面语言。无账号、无统计、扩展本身不联网。

## Why Mute Tabs?

Chrome can mute one tab at a time. Mute Tabs adds the layer Chrome is missing:

- **See what is making noise** — the toolbar badge shows how many tabs are audible right now, and every tab gets a muted / unmuted icon and tooltip.
- **Silence everything at once** — the popup lists every audible tab in every window, with per-tab mute buttons and a single **Mute all sound** action (with undo).
- **Stay focused** — **Focus mode** keeps only the active tab in your focused window audible as you switch tabs, windows, and open new tabs.
- **Decide once** — auto-mute rules silence a whole site (including subdomains) or one specific page every time it loads. The rules page lets you add either kind with a live preview; social-feed presets cover Facebook, Instagram, X, Reddit, and TikTok, while video and music sites work better as single-page rules.
- **Know what happened** — the current-tab card explains _why_ a tab is muted (whole-site rule, page rule, Always mute, Focus mode, or manual) with a one-click way to undo it.

## Features

| Feature                      | What it does                                                                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mute / unmute current tab    | Click the main button in the popup or press `Alt+Shift+M`                                                                                                                                               |
| Audible tabs list            | Every tab currently making sound across all windows, each with its own mute / unmute button                                                                                                              |
| Mute all sound               | Mutes every audible unmuted tab in one click; Undo restores them (and Focus mode if it was on)                                                                                                           |
| Focus mode                   | Only the focused window's active tab stays unmuted; switching tabs or windows follows you, and tabs opened in the background start muted. `Alt+Shift+F`                                                |
| Always mute                  | Mutes every tab immediately and any new tab as it loads; unmute individual tabs manually until they reload                                                                                                |
| All tabs in this window      | One-time mute / unmute of the tabs in the current window. `Alt+Shift+A`                                                                                                                                  |
| Auto-mute this site          | Whole-site rule for a domain and all of its subdomains (e.g. `youtube.com`); add it from the popup or the rules page                                                                                     |
| Auto-mute this page          | Page rule for one exact URL; YouTube videos and Bilibili videos are normalized so the rule follows the video; add it from the popup or the rules page                                                    |
| Rules manager (options page) | Auto-mute rules page: active / paused counters, whole-site & single-page add form with live preview, URL-paste warning, validation, 5 feed-site presets, search, per-rule switches, delete, Export / Import JSON, Clear all + Undo, shortcuts panel and version footer |
| Keyboard shortcuts           | Customizable in Chrome; a shortcuts panel with a direct link lives in the options page                                                                                                                   |
| Onboarding                   | Unchanged from earlier releases: install opens the hosted welcome page (`chrome-tool.github.io/welcome/`), feature updates open its changelog page, and the uninstall URL is the hosted uninstall page   |
| Localization                 | Fully translated UI in English, 简体中文, 繁體中文, 日本語, 한국어; all other Chrome locales automatically display English                                                                               |

## Whole-site rules vs. page rules

Auto-mute rules come in two scopes:

| Scope           | What it matches                                                                                   | When to use it                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Whole site**  | Every page on a domain and all of its subdomains (`youtube.com` also covers `music.youtube.com`)  | Sites you only read or browse, where autoplaying videos get in the way (social feeds, news sites).            |
| **Single page** | One exact page URL; YouTube `watch?v=` and Bilibili `/video/BV…` links match by video ID          | A specific video or article you want silent — a YouTube playlist, a Netflix episode link, one loud article.   |

- Add rules while browsing from the popup (**Auto-mute this site** / **Auto-mute this page**), or from the top of the rules page.
- Pasting a full page URL into the **Whole site** form shows a warning and offers to add it as a **Single page** rule instead, so a long URL never silently mutes an entire domain.
- Rules apply when a page loads or navigates, so a manual unmute lasts until the next reload or navigation. Adding or enabling a rule mutes matching open tabs right away; pausing keeps the rule saved but inactive.

## How modes and rules interact

Mute Tabs resolves every tab in this priority order:

1. **Focus mode** — the active tab in the focused window is kept unmuted; every other tab is muted. A tab opened in the background starts muted; a new foreground tab becomes the active tab and may make sound.
2. **Always mute** — every tab is muted, including new ones.
3. **Auto-mute rules** — a matching **page rule** wins over a **whole-site rule**; among whole-site rules the most specific domain wins. Only enabled (`true`) rules apply — paused rules stay saved but are ignored.
4. **Manual state** — otherwise the tab keeps whatever mute state you set.

Good to know:

- **Focus mode and Always mute are mutually exclusive.** Turning one on turns the other off.
- **Turning Focus mode or Always mute off restores the mute states from before it was enabled**, then auto-mute rules are re-applied. A tab that was unmuted before Focus mode is unmuted again after you exit.
- **Manual actions can override a mode.** Unmuting a background tab in Focus mode (or unmuting all tabs in the window) turns Focus mode off; the popup tells you with a toast. Unmuting a tab while Always mute is on does not turn Always mute off — it just unmutes that tab until it reloads.
- **Rules run on page load / navigation, not on tab activation.** If you manually unmute a rule-muted tab, it stays unmuted while you switch away and back; reloading or navigating re-applies the rule.
- **Mute all sound** turns Focus mode off (and says so); **Undo** unmutes the tabs it muted and restores Focus mode.
- Auto-mute rules only apply to `http(s)` pages. `chrome://` pages, the Web Store, and other restricted URLs can still be muted manually or by Focus mode / Always mute, but never receive rule-based mutes.

## Install

### From the Chrome Web Store

The public listing still serves an older release; v2.1.1 lives in this repository. Ready-to-paste store copy and a release checklist are in [`docs/store-listing.md`](docs/store-listing.md).

### Load unpacked (developer / latest version)

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select this folder (the one containing `manifest.json`).
5. The original hosted welcome page opens automatically in a new tab. Pin Mute Tabs from the puzzle-piece menu so you can see the audible-tab badge.

## Keyboard shortcuts

| Shortcut      | Action                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------- |
| `Alt+Shift+M` | Mute / unmute the current tab                                                                       |
| `Alt+Shift+A` | Mute / unmute all tabs in the focused window (unmuting while Focus mode is on turns Focus mode off) |
| `Alt+Shift+F` | Toggle Focus mode                                                                                   |

Shortcuts can be changed at any time from the options page (**Change shortcuts**) or `chrome://extensions/shortcuts`.

## Permissions and privacy

| Permission | Why it is needed                                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tabs`     | Read tab URLs (to match rules), read `audible` / `mutedInfo`, update mute state, and set per-tab icons/titles plus the toolbar badge. No tab content is injected or read.         |
| `storage`  | Save rules and mode settings in `chrome.storage.sync`; keep temporary per-tab runtime state (Focus / Always mute snapshots, rule-muted tab tracking) in `chrome.storage.session`. |

- No host permissions, no content scripts, no remote code, no analytics, no accounts.
- Rules are validated before use; unsafe property keys are dropped; imports are sanitized and merged (incoming rules win on conflict). Clear all and Import can be undone right after, and pausing a rule is non-destructive.
- The only external pages are the original hosted `chrome-tool.github.io` welcome (on install), changelog (on feature updates), and uninstall pages — opened as browser tabs, never embedded in the extension. No other remote URLs are loaded.

## Supported languages

The interface is fully maintained in five locales:

| Locale  | Language          |
| ------- | ----------------- |
| `en`    | English (default) |
| `zh_CN` | 简体中文          |
| `zh_TW` | 繁體中文          |
| `ja`    | 日本語            |
| `ko`    | 한국어            |

Only those five locale folders ship with 2.1.1. Older releases carried 49 partial legacy locale folders (47 untranslated copies plus stale French and Russian files) that mixed v1 copy with new keys; they were removed so every other Chrome locale cleanly falls back to English instead of showing half-updated, mismatched strings.

Translations can be added by copying `_locales/en/messages.json` into `_locales/<chrome_locale>/messages.json` and translating every value (keep the `$1` / `$2` placeholders).

## Project structure

```
manifest.json            Manifest V3 definition (v2.1.1)
popup.html               Toolbar popup UI
options.html             Auto-mute rules & shortcuts page
assets/
  css/                   popup.css, options.css
  js/
    rules.js             Shared rule engine: keys, matching, sanitization, merge, settings
    background.js        Service worker: tab state, modes, rules, badge, icons, messages, hosted install/update/uninstall links
    popup.js             Popup controller
    options.js           Auto-mute rules controller
icons/                   Toolbar/action icons (16/32/48/128) + muted/unmuted tab icons (16/32/48/128)
_locales/                111 UI messages each: en, zh_CN, zh_TW, ja, ko
docs/store-listing.md    Store listing copy, permission justifications, screenshot plan
```

### Storage schema

| Key            | Area      | Shape                                                                                                                                                                             |
| -------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `muteRules`    | `sync`    | `{ sites: { "youtube.com": true, ... }, pages: { "https://example.com/watch?v=1": true, "youtube:VIDEO_ID": true, "bilibili:BV...": true } }` — `true` = active, `false` = paused |
| `muteSettings` | `sync`    | `{ focusMode: boolean, alwaysMute: boolean }`                                                                                                                                     |
| `muteRuntime`  | `session` | `{ focusSnapshot, alwaysSnapshot, ruleMutedTabs }` — per-tab pre-mode state used for restore and undo                                                                             |

### Messages between popup/options and the service worker

`setTabMuted`, `setTabsMuted`, `setWindowTabsMuted`, `setFocusMode`, `setAlwaysMute`, `muteAudibleTabs`, `toggleAllTabs`, `rulesChanged`. Mode-changing responses include `focusModeDisabled` / `alwaysMuteDisabled` flags so the popup can show the right toast.

## Development

No build step or dependencies — edit the files and reload the unpacked extension from `chrome://extensions`.

Manual smoke test checklist:

1. Load unpacked → the original hosted welcome page opens (`chrome-tool.github.io/welcome/?utm_source=extension&utm_medium=mute-tabs&utm_campaign=install&lang=…`), same as before 2.1.0.
2. Open two tabs playing audio → toolbar badge shows `2`; popup lists both under **Making sound**; mute them individually and with **Mute all sound** + Undo.
3. Turn on **Focus mode** → only the active tab stays audible; switch tabs; open a new tab; turn Focus mode off → previous states return and rules re-apply.
4. In the popup enable **Auto-mute this site** (and **this page** on a video page) → reload the page; open the options page and test adding a whole-site rule and a single-page rule (paste a full page URL in Whole-site mode and check the warning + **Add as a page rule instead**), search, pause switch, export, import, and Clear all + Undo.
5. Check `Alt+Shift+M`, `Alt+Shift+A`, `Alt+Shift+F`.

## Changelog

### 2.1.1

- **Whole-site vs. single-page rules, made explicit**: every surface (popup switches, rules page, status messages, toasts) now uses the same terms — **whole site** / **single page** in English, 整站 / 单页 in Chinese. The popup switches are labelled **Auto-mute this site** / **Auto-mute this page**.
- **Rules page rebuilt around adding rules**: a Whole site / Single page scope selector, one input with a live preview of exactly what will be muted (`Will mute every page on youtube.com and its subdomains` vs. `Will mute only this page: YouTube video …`), and inline validation.
- **No more accidental whole-domain rules**: pasting a page URL (path or query, e.g. a YouTube watch link) into Whole-site mode shows a warning and a one-click **Add as a page rule instead** button instead of silently stripping the path and muting the entire domain.
- **Page rules can be added from the rules page** — previously only the popup could create them even though the page listed them.
- **Behavior spelled out in the UI**: rules apply when a page loads or navigates; a manual unmute lasts until the next reload/navigation; adding or enabling a rule mutes matching open tabs immediately; pausing keeps the rule saved but inactive.
- **Presets curated**: 5 social-feed presets (Facebook, Instagram, X / Twitter, Reddit, TikTok) with a short explanation; video and music sites (YouTube, Bilibili, Twitch, Netflix, Spotify, Prime Video, Disney+) were removed from presets because they are usually better as single-page rules.
- **Clearer page identity**: the options page is now **Auto-mute rules** (eyebrow **Auto-mute**) and the popup footer link reads **Manage rules & shortcuts**, matching the shortcuts panel on the page.
- **Shared URL parsing hardened**: `parseHttpUrl`, `normalizePageUrl`, and `looksLikePageUrl` added to the rule engine; non-http(s) schemes such as `mailto:` or `javascript:` are rejected instead of being coerced into a domain.
- **i18n**: all five locales (`en`, `zh_CN`, `zh_TW`, `ja`, `ko`) updated together, 111 keys each.
- **Manifest**: version 2.1.1. Permissions, storage schema, and message protocol are unchanged.

### 2.1.0

- **Popup redesigned**: compact two-column-friendly layout (fits Chrome's 600px popup limit even with audible tabs and a toast), current-tab card with reason and primary action, live-updating audible tabs list across windows, "Mute all sound" with Undo, clearer mode and rule descriptions, per-rule domain/page hints, live refresh while open.
- **Toolbar feedback**: badge counts currently audible unmuted tabs; per-tab muted/unmuted icons and localized tooltips; new crisp 16/32/48/128 icon set (blue unmuted speaker, red muted speaker with slash).
- **Focus mode & Always mute are now non-destructive**: turning either off restores the exact pre-mode mute states, then re-applies rules; snapshots survive service-worker restarts via `storage.session`; Focus vs Always mute/rules priority fixed.
- **Manual overrides behave predictably**: rules apply on navigation only, so a manual unmute sticks until reload; unmuting a background tab in Focus mode turns Focus mode off with a toast; Undo of Mute all sound restores Focus mode.
- **Complete rules manager**: active/paused counters, validated site input, presets with state, searchable site/page lists, pause/resume switches, delete, Export / Import JSON (sanitized merge with Undo), Clear all with confirmation + Undo, shortcuts panel, version footer, toast + Undo system.
- **Onboarding untouched**: the original hosted welcome page (install), changelog page (feature update), and uninstall URL are kept exactly as they were; no bundled onboarding page was added.
- **i18n fixes**: positional substitutions now use `chrome.i18n.getMessage(name, substitutions)` correctly; hardcoded English moved into messages; `en`, `zh_CN`, `zh_TW`, `ja`, `ko` fully rewritten (96 keys each) with natural popup copy; `zh_CN` locale name fixed; 49 stale partial legacy locale folders removed so non-maintained locales fall back to consistent English instead of mixing v1 strings with 2.1.0 keys.
- **Rule engine hardening**: prototype-pollution-safe keys, boolean-only rule values, subdomain boundary matching (`notyoutube.com` no longer matches `youtube.com`), YouTube `watch?v=` and Bilibili `/video/BV…` normalization, port-aware page keys, paused rules retained but inactive.
- **Manifest**: version 2.1.0, 32px icons, explicit `action.default_icon`, only `storage` + `tabs` permissions.

### Earlier

- 2.0.x: Focus mode, Always mute, site/page auto-mute rules, popup tab actions, keyboard shortcuts, initial localization.
