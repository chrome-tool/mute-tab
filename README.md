# Mute Tabs

A Chrome extension that gives you granular, persistent control over tab audio — going far beyond Chrome's built-in mute.

## Why use this instead of Chrome's built-in mute?

Chrome lets you right-click a tab to mute it, but that's it. **Mute Tabs** adds:

- **Focus mode** — as you switch tabs, every other tab stays muted automatically. Only the tab you're viewing can make sound.
- **Always mute** — turn on once and every tab (including newly opened ones) gets muted on load.
- **Persistent rules** — tell the extension to always mute a specific site or page. Rules survive browser restarts.
- **Tab list** — see all open tabs in the popup with their mute state and toggle any of them with a single click.
- **Keyboard shortcuts** — `Alt+M` for the current tab, `Alt+U` for all tabs, `Alt+Shift+M` for focus mode.

## Features

| Feature                          | Description                                                                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Mute / unmute current tab        | One-click or `Alt+M`                                                                                                                   |
| Mute / unmute all tabs in window | One-click or `Alt+U`                                                                                                                   |
| Always mute                      | Mute all tabs now and keep new tabs muted on load                                                                                      |
| Focus mode                       | Keep only the active tab unmuted as you switch — toggle with `Alt+Shift+M`                                                             |
| Remember mute for this page      | Saves a rule for a specific URL                                                                                                        |
| Remember mute for this site      | Saves a rule for an entire domain                                                                                                      |
| Preset sites                     | One-click rules for YouTube, Bilibili, Twitch, Netflix, Spotify, TikTok, Twitter/X, Facebook, Instagram, Reddit, Amazon Prime, Disney+ |
| Tab list                         | View and toggle mute state for every tab in the current window                                                                         |

## Installation

1. Clone or download this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the project folder.

## Keyboard shortcuts

| Shortcut      | Action                               |
| ------------- | ------------------------------------ |
| `Alt+M`       | Mute / unmute the current tab        |
| `Alt+U`       | Mute / unmute all tabs in the window |
| `Alt+Shift+M` | Toggle focus mode                    |

## Supported locales

The extension ships with translations for 50+ languages.

## Permissions

- `tabs` — required to read and update tab mute state.
- `storage` — required to persist your mute rules across sessions.
