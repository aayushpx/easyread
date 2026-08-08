(function () {
  "use strict";

  const DEFAULT_EASYREAD_SETTINGS = Object.freeze({
    apiBaseUrl: "http://localhost:8880/v1",
    model: "kokoro",
    voice: "af_heart",
    speed: 1.0,
    responseFormat: "mp3",
    requestTimeoutMs: 90000
  });

  const SPEED_MIN = 0.25;
  const SPEED_MAX = 4.0;

  function normalizeApiBaseUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) {
      throw new Error("Enter an API base URL.");
    }

    let url;
    try {
      url = new URL(raw);
    } catch (_error) {
      throw new Error("Enter a valid HTTP or HTTPS API base URL.");
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("The API base URL must start with http:// or https://.");
    }

    url.hash = "";
    url.search = "";
    return url.toString().replace(/\/$/, "");
  }

  function normalizeSettings(input) {
    const merged = Object.assign({}, DEFAULT_EASYREAD_SETTINGS, input || {});

    const speed = Number.parseFloat(merged.speed);
    if (!Number.isFinite(speed) || speed < SPEED_MIN || speed > SPEED_MAX) {
      throw new Error(`Speech speed must be between ${SPEED_MIN} and ${SPEED_MAX}.`);
    }

    return {
      apiBaseUrl: normalizeApiBaseUrl(merged.apiBaseUrl),
      model: String(merged.model || "").trim() || DEFAULT_EASYREAD_SETTINGS.model,
      voice: String(merged.voice || "").trim() || DEFAULT_EASYREAD_SETTINGS.voice,
      speed,
      responseFormat: String(merged.responseFormat || DEFAULT_EASYREAD_SETTINGS.responseFormat).trim() || DEFAULT_EASYREAD_SETTINGS.responseFormat,
      requestTimeoutMs: DEFAULT_EASYREAD_SETTINGS.requestTimeoutMs
    };
  }

  async function loadEasyReadSettings() {
    const stored = await browser.storage.local.get(DEFAULT_EASYREAD_SETTINGS);
    return normalizeSettings(stored);
  }

  async function saveEasyReadSettings(settings) {
    const normalized = normalizeSettings(settings);
    await browser.storage.local.set(normalized);
    return normalized;
  }

  globalThis.EasyReadSettings = {
    DEFAULT_EASYREAD_SETTINGS,
    SPEED_MIN,
    SPEED_MAX,
    load: loadEasyReadSettings,
    save: saveEasyReadSettings,
    normalize: normalizeSettings,
    normalizeApiBaseUrl
  };
})();
