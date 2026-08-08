(function () {
  "use strict";

  const message = document.getElementById("message");

  async function activeTabId() {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    return tabs && tabs[0] ? tabs[0].id : null;
  }

  function setMessage(text) {
    message.textContent = text;
  }

  async function sendPopupMessage(payload) {
    const tabId = await activeTabId();
    if (!tabId) {
      throw new Error("No active tab is available.");
    }
    const response = await browser.runtime.sendMessage(Object.assign({ tabId }, payload));
    if (!response || !response.ok) {
      throw new Error(response && response.error ? response.error : "EasyRead could not reach this page.");
    }
  }

  async function run(action, successText) {
    try {
      await action();
      setMessage(successText);
    } catch (error) {
      setMessage(error.message || "EasyRead could not complete that action.");
    }
  }

  document.getElementById("read-selection").addEventListener("click", () => {
    run(() => sendPopupMessage({ type: "EASYREAD_POPUP_READ_SELECTION" }), "Reading selected text...");
  });

  document.getElementById("show-player").addEventListener("click", () => {
    run(() => sendPopupMessage({ type: "EASYREAD_POPUP_CONTROL", command: "EASYREAD_SHOW_PLAYER" }), "Player shown.");
  });

  document.getElementById("toggle-play-pause").addEventListener("click", () => {
    run(() => sendPopupMessage({ type: "EASYREAD_POPUP_CONTROL", command: "EASYREAD_TOGGLE_PLAY_PAUSE" }), "Playback toggled.");
  });

  document.getElementById("stop").addEventListener("click", () => {
    run(() => sendPopupMessage({ type: "EASYREAD_POPUP_CONTROL", command: "EASYREAD_STOP" }), "Stopped.");
  });

  document.getElementById("options-link").addEventListener("click", (event) => {
    event.preventDefault();
    browser.runtime.openOptionsPage();
  });
})();
