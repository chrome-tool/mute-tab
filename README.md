# Mute Tabs

One-click quiet for noisy Chrome tabs: **Focus mode**, **mute all sound**, and automatic mute rules that remember which sites and pages should stay silent.

Mute Tabs is a lightweight Manifest V3 extension (only `storage` and `tabs` permissions). It has no account and no analytics; the extension itself makes no network requests, and your rules live in Chrome's synced storage. (As in earlier releases, install/update opens the hosted welcome or changelog page on `chrome-tool.github.io`, and uninstall opens the hosted uninstall page.)

> **中文简介**：Mute Tabs 是一款让 Chrome 标签页“该响才响”的静音扩展。支持专注模式（只让当前活动标签页发声）、一键静音所有正在发声的标签页、始终静音，以及按网站 / 按页面自动静音规则；提供可搜索的规则管理页、导入导出、快捷键和 5 种完整界面语言。无账号、无统计、扩展本身不联网。

## Why Mute Tabs?

Chrome can mute one tab at a time. Mute Tabs adds the layer Chrome is missing:

- **See what is making noise** — the toolbar badge shows how many tabs are audible right now, and every tab gets a muted / unmuted icon and tooltip.
- **Silence everything at once** — the popup lists every audible tab in every window, with per-tab mute buttons and a single **Mute all sound** action (with undo).
- **Stay focused** — **Focus mode** keeps only the active tab in your focused window audible as you switch tabs, windows, and open new tabs.
- **Decide once** — auto-mute rules silence a whole site (including subdomains) or one specific page every time it loads. Presets cover YouTube, Bilibili, Twitch, Netflix, Spotify, TikTok, X, Facebook, Instagram, Reddit, Prime Video, and Disney+.
- **Know what happened** — the current-tab card explains _why_ a tab is muted (site rule, page rule, Always mute, Focus mode, or manual) with a one-click way to undo it.

## Features

| Feature                      | What it does                                                                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mute / unmute current tab    | Click the main button in the popup or press `Alt+M`                                                                                                                                                      |
| Audible tabs list            | Every tab currently making sound across all windows, each with its own mute / unmute button                                                                                                              |
| Mute all sound               | Mutes every audible unmuted tab in one click; Undo restores them (and Focus mode if it was on)                                                                                                           |
| Focus mode                   | Only the focused window's active tab stays unmuted; switching tabs or windows follows you, and tabs opened in the background start muted. `Alt+Shift+M`                                                  |
| Always mute                  | Mutes every tab immediately and any new tab as it loads. `Alt+M` / `Alt+U` still unmute manually                                                                                                         |
| All tabs in this window      | One-time mute / unmute of the tabs in the current window                                                                                                                                                 |
| Auto-mute this site          | Rule for a domain and all of its subdomains (e.g. `youtube.com`)                                                                                                                                         |
| Auto-mute this page          | Rule for one exact URL; YouTube videos and Bilibili videos are normalized so the rule follows the video                                                                                                  |
| Rules manager (options page) | Active / paused counters, domain input with validation, 12 quick presets, searchable site & page rule lists, per-rule pause switches, delete, Export / Import JSON, Clear all with confirmation and undo |
| Keyboard shortcuts           | Customizable in Chrome; a shortcuts panel with a direct link lives in the options page                                                                                                                   |
| Onboarding                   | Unchanged from earlier releases: install opens the hosted welcome page (`chrome-tool.github.io/welcome/`), feature updates open its changelog page, and the uninstall URL is the hosted uninstall page   |
| Localization                 | Fully translated UI in English, 简体中文, 繁體中文, 日本語, 한국어; all other Chrome locales automatically display English                                                                               |

## How modes and rules interact

Mute Tabs resolves every tab in this priority order:

1. **Focus mode** — the active tab in the focused window is kept unmuted; every other tab is muted. A tab opened in the background starts muted; a new foreground tab becomes the active tab and may make sound.
2. **Always mute** — every tab is muted, including new ones.
3. **Auto-mute rules** — a matching **page rule** wins over a **site rule**; among site rules the most specific domain wins. Only enabled (`true`) rules apply — paused rules stay saved but are ignored.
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

The public listing still serves an older release; v2.1.0 lives in this repository. Ready-to-paste store copy and a release checklist are in [`docs/store-listing.md`](docs/store-listing.md).

### Load unpacked (developer / latest version)

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select this folder (the one containing `manifest.json`).
5. The original hosted welcome page opens automatically in a new tab. Pin Mute Tabs from the puzzle-piece menu so you can see the audible-tab badge.

## Keyboard shortcuts

| Shortcut      | Action                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------- |
| `Shift+Alt+M`       | Mute / unmute the current tab                                                                       |
| `Shift+Alt+A`       | Mute / unmute all tabs in the focused window (unmuting while Focus mode is on turns Focus mode off) |
| `Shift+Alt+F` | Toggle Focus mode                                                                                   |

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

Only those five locale folders ship with 2.1.0. Older releases carried 49 partial legacy locale folders (47 untranslated copies plus stale French and Russian files) that mixed v1 copy with new keys; they were removed so every other Chrome locale cleanly falls back to English instead of showing half-updated, mismatched strings.

Translations can be added by copying `_locales/en/messages.json` into `_locales/<chrome_locale>/messages.json` and translating every value (keep the `$1` / `$2` placeholders).

## Project structure

```
manifest.json            Manifest V3 definition (v2.1.0)
popup.html               Toolbar popup UI
options.html             Rules manager & settings page
assets/
  css/                   popup.css, options.css
  js/
    rules.js             Shared rule engine: keys, matching, sanitization, merge, settings
    background.js        Service worker: tab state, modes, rules, badge, icons, messages, hosted install/update/uninstall links
    popup.js             Popup controller
    options.js           Rules manager controller
icons/                   Toolbar/action icons (16/32/48/128) + muted/unmuted tab icons (16/32/48/128)
_locales/                96 UI messages each: en, zh_CN, zh_TW, ja, ko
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
4. In the popup enable **Auto-mute this site** (and **this page** on a video page) → reload the page; open the options page and test search, pause switch, export, import, and Clear all + Undo.
5. Check `Alt+M`, `Alt+U`, `Alt+Shift+M`.

## Changelog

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
