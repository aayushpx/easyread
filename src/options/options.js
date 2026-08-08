(function () {
  "use strict";

  const form = document.getElementById("settings-form");
  const statusEl = document.getElementById("status");
  const errorEl = document.getElementById("error");
  const testButton = document.getElementById("test-button");
  const restoreButton = document.getElementById("restore-button");

  function showStatus(message) {
    statusEl.textContent = message;
    errorEl.hidden = true;
    errorEl.textContent = "";
  }

  function showError(message) {
    statusEl.textContent = "";
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function settingsFromForm() {
    return EasyReadSettings.normalize({
      apiBaseUrl: form.apiBaseUrl.value,
      model: form.model.value,
      voice: form.voice.value,
      speed: form.speed.value,
      responseFormat: form.responseFormat.value
    });
  }

  function fillForm(settings) {
    form.apiBaseUrl.value = settings.apiBaseUrl;
    form.model.value = settings.model;
    form.voice.value = settings.voice;
    form.speed.value = settings.speed;
    form.responseFormat.value = settings.responseFormat;
  }

  function originPatternForApiBaseUrl(apiBaseUrl) {
    const url = new URL(apiBaseUrl);
    return `${url.protocol}//${url.hostname}/*`;
  }

  function hasBuiltInLocalPermission(apiBaseUrl) {
    const hostname = new URL(apiBaseUrl).hostname.toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1";
  }

  async function ensureEndpointPermission(settings) {
    if (hasBuiltInLocalPermission(settings.apiBaseUrl)) {
      return;
    }

    const origins = [originPatternForApiBaseUrl(settings.apiBaseUrl)];
    // Firefox requires optional permission prompts to be triggered directly from
    // a user action. Calling request here avoids inserting an awaited check
    // between the click handler and the permission prompt.
    const granted = await browser.permissions.request({ origins });
    if (!granted) {
      throw new Error(`EasyRead needs permission to contact ${new URL(settings.apiBaseUrl).origin}.`);
    }
  }

  async function load() {
    try {
      fillForm(await EasyReadSettings.load());
    } catch (error) {
      fillForm(EasyReadSettings.DEFAULT_EASYREAD_SETTINGS);
      showError(error.message || "Could not load EasyRead settings.");
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const settings = settingsFromForm();
      await ensureEndpointPermission(settings);
      const saved = await EasyReadSettings.save(settings);
      fillForm(saved);
      showStatus("EasyRead settings saved.");
    } catch (error) {
      showError(error.message || "Could not save EasyRead settings.");
    }
  });

  restoreButton.addEventListener("click", () => {
    fillForm(EasyReadSettings.DEFAULT_EASYREAD_SETTINGS);
    showStatus("Defaults restored in the form. Press Save settings to keep them.");
  });

  testButton.addEventListener("click", async () => {
    let settings;
    try {
      settings = settingsFromForm();
    } catch (error) {
      showError(error.message || "Check the settings before testing.");
      return;
    }

    testButton.disabled = true;
    showStatus("Testing the TTS server...");
    try {
      await ensureEndpointPermission(settings);
      const response = await browser.runtime.sendMessage({ type: "EASYREAD_TEST_TTS", settings });
      if (!response || !response.ok) {
        throw new Error(response && response.error ? response.error : "EasyRead could not test the TTS server.");
      }
      showStatus(`Connection test succeeded. Received ${response.contentType} audio (${response.byteLength.toLocaleString()} bytes).`);
    } catch (error) {
      showError(error.message || "EasyRead could not connect to the TTS server.");
    } finally {
      testButton.disabled = false;
    }
  });

  load();
})();
