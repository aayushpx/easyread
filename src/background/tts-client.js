(function () {
  "use strict";

  const AUDIO_MIME_TYPES = Object.freeze({
    mp3: "audio/mpeg",
    opus: "audio/ogg; codecs=opus",
    aac: "audio/aac",
    flac: "audio/flac",
    wav: "audio/wav",
    pcm: "audio/wav"
  });

  const activeRequests = new Map();

  function speechUrl(apiBaseUrl) {
    return `${apiBaseUrl.replace(/\/$/, "")}/audio/speech`;
  }

  function humanHttpError(status, body) {
    const suffix = body ? ` ${body.slice(0, 240)}` : "";
    return `The TTS server returned HTTP ${status}.${suffix}`;
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const step = 0x8000;
    let binary = "";
    for (let index = 0; index < bytes.length; index += step) {
      binary += String.fromCharCode.apply(null, bytes.subarray(index, index + step));
    }
    return btoa(binary);
  }

  function makeRequestKey(readId, chunkIndex) {
    return `${readId || "manual"}:${chunkIndex || 0}`;
  }

  async function requestSpeechAudio(text, settings, requestMeta) {
    const normalized = EasyReadText.normalizeSelectedText(text);
    if (!normalized) {
      throw new Error("Select some text before asking EasyRead to read it.");
    }

    const safeSettings = EasyReadSettings.normalize(settings);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), safeSettings.requestTimeoutMs);
    const key = makeRequestKey(requestMeta && requestMeta.readId, requestMeta && requestMeta.chunkIndex);
    activeRequests.set(key, controller);

    try {
      const response = await fetch(speechUrl(safeSettings.apiBaseUrl), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "audio/*"
        },
        body: JSON.stringify({
          model: safeSettings.model,
          input: normalized,
          voice: safeSettings.voice,
          speed: safeSettings.speed,
          response_format: safeSettings.responseFormat
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        let body = "";
        try {
          body = await response.text();
        } catch (_error) {
          body = "";
        }
        throw new Error(humanHttpError(response.status, body));
      }

      const buffer = await response.arrayBuffer();
      if (!buffer || buffer.byteLength === 0) {
        throw new Error("The TTS server returned an empty audio response.");
      }

      const contentType = response.headers.get("content-type") || AUDIO_MIME_TYPES[safeSettings.responseFormat] || "audio/mpeg";
      if (!contentType.toLowerCase().startsWith("audio/")) {
        throw new Error(`The TTS server returned ${contentType || "an unsupported response"} instead of audio.`);
      }

      return {
        dataUrl: `data:${contentType.split(";")[0]};base64,${arrayBufferToBase64(buffer)}`,
        contentType,
        byteLength: buffer.byteLength
      };
    } catch (error) {
      if (error && error.name === "AbortError") {
        throw new Error(`EasyRead timed out while contacting ${safeSettings.apiBaseUrl}. Check that the TTS server is running and responsive.`);
      }

      if (error instanceof TypeError) {
        throw new Error(`EasyRead could not connect to your local TTS server. Check that your TTS service is running at ${safeSettings.apiBaseUrl}.`);
      }

      throw error;
    } finally {
      clearTimeout(timeoutId);
      activeRequests.delete(key);
    }
  }

  function cancelSpeechRequest(readId) {
    let cancelled = 0;
    for (const [key, controller] of activeRequests.entries()) {
      if (!readId || key.startsWith(`${readId}:`)) {
        controller.abort();
        activeRequests.delete(key);
        cancelled += 1;
      }
    }
    return cancelled;
  }

  globalThis.EasyReadTtsClient = {
    requestSpeechAudio,
    cancelSpeechRequest,
    speechUrl
  };
})();
