const MUTE_ICON = "../../icons/mute_icon.png";
const UNMUTE_ICON = "../../icons/unmute_icon.png";

class BackGround {
  constructor() {
    chrome.commands.onCommand.addListener(async (command) => {
      switch (command) {
        case "mute_unmute_tab":
          const [tab] = await chrome.tabs.query({
            active: true,
            currentWindow: true,
          });
          if (tab?.id) {
            await chrome.tabs.update(tab?.id, {
              muted: !tab?.mutedInfo?.muted,
            });
            await this.updateIcon(!tab?.mutedInfo?.muted, tab?.id);
          }
          break;
        case "mute_unmute_all_tabs":
          const alltabs = await chrome.tabs.query({ currentWindow: true });
          const isAllMuted = alltabs.reduce((acc, curr) => {
            if (curr.active) return acc;
            else return acc && curr.mutedInfo.muted;
          }, true);
          alltabs.forEach(async (tab) => {
            await chrome.tabs.update(tab.id, { muted: !isAllMuted });
            await this.updateIcon(!isAllMuted, tab.id);
          });

          break;
      }
    });

    chrome.tabs.onActivated.addListener(async (activeInfo) => {
      const [tab] = await chrome.tabs.query({
        active: true,
        windowId: activeInfo.windowId,
      });

      if (tab?.id) await this.updateIcon(tab.mutedInfo.muted, tab.id);
    });

    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (tab.mutedInfo) await this.updateIcon(tab.mutedInfo.muted, tabId);
    });

    chrome.runtime.onMessage.addListener(
      async (request, sender, sendResponse) => {
        switch (request.action) {
          case "updateIcon":
            await this.updateIcon(request.isMuted, request.tabId);
            sendResponse({ success: true });
            break;
        }
      },
    );
  }

  updateIcon = async (isMuted, tabId = null) => {
    if (tabId) {
      await chrome.action.setIcon({
        path: isMuted ? MUTE_ICON : UNMUTE_ICON,
        tabId: tabId,
      });
    } else {
      await chrome.action.setIcon({
        path: isMuted ? MUTE_ICON : UNMUTE_ICON,
      });
    }
  };
}

new BackGround();
