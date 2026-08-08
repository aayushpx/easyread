(function () {
  "use strict";

  const MAX_TTS_CHARS = 3500;
  const ABSOLUTE_MAX_CHARS = 60000;

  function normalizeSelectedText(value) {
    return String(value || "")
      .replace(/\u00a0/g, " ")
      .replace(/[\t\r\f\v ]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function splitTextIntoChunks(text, maxChars) {
    const normalized = normalizeSelectedText(text);
    const limit = Number.isFinite(maxChars) && maxChars > 0 ? Math.floor(maxChars) : MAX_TTS_CHARS;

    if (!normalized) {
      return [];
    }

    const chunks = [];
    let remaining = normalized;

    while (remaining.length > limit) {
      const windowText = remaining.slice(0, limit + 1);
      const candidates = [
        windowText.lastIndexOf("\n\n"),
        windowText.lastIndexOf(". "),
        windowText.lastIndexOf("! "),
        windowText.lastIndexOf("? "),
        windowText.lastIndexOf("; "),
        windowText.lastIndexOf(", "),
        windowText.lastIndexOf(" ")
      ];

      let splitAt = candidates.find((index) => index > Math.floor(limit * 0.45));
      if (!splitAt || splitAt < 1) {
        splitAt = limit;
      }

      const chunk = remaining.slice(0, splitAt + 1).trim();
      if (chunk) {
        chunks.push(chunk);
      }
      remaining = remaining.slice(splitAt + 1).trim();
    }

    if (remaining) {
      chunks.push(remaining);
    }

    return chunks;
  }

  globalThis.EasyReadText = {
    MAX_TTS_CHARS,
    ABSOLUTE_MAX_CHARS,
    normalizeSelectedText,
    splitTextIntoChunks
  };
})();
