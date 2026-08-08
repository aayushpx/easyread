(function () {
  "use strict";

  const MENU_ID = "easyread-read-selection";
  const activeFrameByTab = new Map();
  let menuCreation = Promise.resolve();

  function sendToTab(tabId, message, options) {
    if (!tabId) {
      return Promise.reject(new Error("No active tab is available."));
    }
    return browser.tabs.sendMessage(tabId, message, options || undefined);
  }

  function userError(error) {
    return error && error.message ? error.message : "EasyRead encountered an unexpected error.";
  }

  async function getActiveTab() {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    return tabs && tabs[0] ? tabs[0] : null;
  }

  async function readSelectionInTab(tabId, source, frameId) {
    const targetFrameId = typeof frameId === "number" && frameId >= 0 ? frameId : activeFrameByTab.get(tabId) || 0;
    activeFrameByTab.set(tabId, targetFrameId);
    const options = { frameId: targetFrameId };
    return sendToTab(tabId, { type: "EASYREAD_READ_SELECTION", source: source || "unknown" }, options);
  }

  function controlFrameOptions(tabId) {
    return { frameId: activeFrameByTab.get(tabId) || 0 };
  }

  async function createContextMenu() {
    await browser.menus.removeAll().catch(() => null);
    browser.menus.create({
      id: MENU_ID,
      title: "Read with EasyRead",
      contexts: ["selection"]
    });
  }

  function queueCreateContextMenu() {
    menuCreation = menuCreation
      .then(() => createContextMenu())
      .catch((error) => console.warn("EasyRead could not create its context menu:", userError(error)));
  }

  queueCreateContextMenu();

  browser.runtime.onInstalled.addListener(() => {
    queueCreateContextMenu();
  });

  browser.runtime.onStartup.addListener(() => {
    queueCreateContextMenu();
  });

  browser.menus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === MENU_ID && tab && tab.id) {
      readSelectionInTab(tab.id, "context-menu", info.frameId).catch((error) => {
        console.warn("EasyRead could not start from the context menu:", userError(error));
      });
    }
  });

  browser.commands.onCommand.addListener(async (command) => {
    try {
      const tab = await getActiveTab();
      if (!tab || !tab.id) {
        return;
      }

      if (command === "read-selection") {
        await readSelectionInTab(tab.id, "shortcut");
      } else if (command === "toggle-play-pause") {
        await sendToTab(tab.id, { type: "EASYREAD_TOGGLE_PLAY_PAUSE" }, controlFrameOptions(tab.id));
      } else if (command === "stop-reading") {
        await sendToTab(tab.id, { type: "EASYREAD_STOP" }, controlFrameOptions(tab.id));
      }
    } catch (error) {
      console.warn("EasyRead command could not run on this page:", userError(error));
    }
  });

  browser.runtime.onMessage.addListener((message, sender) => {
    if (!message || typeof message.type !== "string") {
      return false;
    }

    if (message.type === "EASYREAD_GET_SETTINGS") {
      return EasyReadSettings.load();
    }

    if (message.type === "EASYREAD_SAVE_SETTINGS") {
      return EasyReadSettings.save(message.settings);
    }

    if (message.type === "EASYREAD_FRAME_HAS_SELECTION" && sender.tab && sender.tab.id) {
      activeFrameByTab.set(sender.tab.id, typeof sender.frameId === "number" ? sender.frameId : 0);
      return Promise.resolve({ ok: true });
    }

    if (message.type === "EASYREAD_TTS_REQUEST") {
      return EasyReadSettings.load()
        .then((settings) => EasyReadTtsClient.requestSpeechAudio(message.text, settings, {
          readId: message.readId,
          chunkIndex: message.chunkIndex
        }))
        .then((audio) => ({ ok: true, audio }))
        .catch((error) => ({ ok: false, error: userError(error) }));
    }

    if (message.type === "EASYREAD_CANCEL_TTS") {
      const cancelled = EasyReadTtsClient.cancelSpeechRequest(message.readId);
      return Promise.resolve({ ok: true, cancelled });
    }

    if (message.type === "EASYREAD_TEST_CONNECTION") {
      return EasyReadSettings.normalize(message.settings);
    }

    if (message.type === "EASYREAD_TEST_TTS") {
      return EasyReadTtsClient.requestSpeechAudio("EasyRead test.", message.settings, {
        readId: `test-${Date.now()}`,
        chunkIndex: 0
      })
        .then((audio) => ({ ok: true, byteLength: audio.byteLength, contentType: audio.contentType }))
        .catch((error) => ({ ok: false, error: userError(error) }));
    }

    if (message.type === "EASYREAD_POPUP_READ_SELECTION") {
      const tabId = message.tabId || (sender.tab && sender.tab.id);
      return readSelectionInTab(tabId, "popup")
        .then(() => ({ ok: true }))
        .catch((error) => ({ ok: false, error: userError(error) }));
    }

    if (message.type === "EASYREAD_POPUP_CONTROL") {
      return sendToTab(message.tabId, { type: message.command }, controlFrameOptions(message.tabId))
        .then(() => ({ ok: true }))
        .catch((error) => ({ ok: false, error: userError(error) }));
    }

    return false;
  });
})();
