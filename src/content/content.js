(function () {
  "use strict";

  const player = new EasyReadPlayer();
  let activeRead = null;
  let selectionNotifyTimer = null;

  function makeReadId() {
    return `read-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function getTextInputSelection() {
    const element = document.activeElement;
    if (!element || typeof element.selectionStart !== "number" || typeof element.selectionEnd !== "number") {
      return "";
    }
    if (element.selectionStart === element.selectionEnd) {
      return "";
    }
    return element.value.slice(element.selectionStart, element.selectionEnd);
  }

  function getSelectedText() {
    const inputSelection = getTextInputSelection();
    if (inputSelection) {
      return EasyReadText.normalizeSelectedText(inputSelection);
    }

    const selection = window.getSelection ? window.getSelection() : null;
    return EasyReadText.normalizeSelectedText(selection ? selection.toString() : "");
  }

  function scheduleSelectionNotification() {
    if (selectionNotifyTimer) {
      clearTimeout(selectionNotifyTimer);
    }
    selectionNotifyTimer = setTimeout(() => {
      selectionNotifyTimer = null;
      if (getSelectedText()) {
        browser.runtime.sendMessage({ type: "EASYREAD_FRAME_HAS_SELECTION" }).catch(() => null);
      }
    }, 120);
  }

  function rejectIfInvalidSelection(text) {
    if (!text) {
      throw new Error("Select some text on the page before choosing Read with EasyRead.");
    }
    if (text.length > EasyReadText.ABSOLUTE_MAX_CHARS) {
      throw new Error(`That selection is ${text.length.toLocaleString()} characters long. EasyRead can read up to ${EasyReadText.ABSOLUTE_MAX_CHARS.toLocaleString()} characters at a time; select a smaller section so no text is lost.`);
    }
  }

  async function requestChunkAudio(readId, chunk, chunkIndex) {
    const response = await browser.runtime.sendMessage({
      type: "EASYREAD_TTS_REQUEST",
      readId,
      chunkIndex,
      text: chunk
    });

    if (!response || !response.ok) {
      throw new Error(response && response.error ? response.error : "EasyRead did not receive audio from the TTS server.");
    }
    if (!response.audio || !response.audio.dataUrl) {
      throw new Error("EasyRead received an invalid audio response from the TTS server.");
    }
    return response.audio.dataUrl;
  }

  async function cancelActiveRead(showStopped) {
    if (!activeRead) {
      if (showStopped) {
        player.stopAudio();
      }
      return;
    }
    activeRead.cancelled = true;
    await browser.runtime.sendMessage({ type: "EASYREAD_CANCEL_TTS", readId: activeRead.id }).catch(() => null);
    player.stopAudio();
    activeRead = null;
  }

  async function readSelectedText(source) {
    const text = getSelectedText();
    try {
      rejectIfInvalidSelection(text);
    } catch (error) {
      player.setError(error.message);
      return;
    }

    await cancelActiveRead(false);
    player.clearError();
    player.forceShow();

    const chunks = EasyReadText.splitTextIntoChunks(text, EasyReadText.MAX_TTS_CHARS);
    const read = createRead(chunks, source);
    activeRead = read;
    configurePlayerControls(read);

    await startReadFromChunk(read, 0).catch((error) => {
      if (!read.cancelled) {
        player.setError(error.message);
      }
    });
  }

  function createRead(chunks, source) {
    return {
      id: makeReadId(),
      chunks,
      currentChunkIndex: 0,
      source: source || "unknown",
      cancelled: false
    };
  }

  function configurePlayerControls(read) {
    player.onStop = () => cancelActiveRead(true);
    player.onRestart = async () => {
      if (read && read.chunks && read.chunks.length) {
        const replacement = createRead(read.chunks.slice(), read.source);
        await cancelActiveRead(false);
        activeRead = replacement;
        configurePlayerControls(replacement);
        await startReadFromChunk(replacement, 0).catch((error) => {
          if (!replacement.cancelled) {
            player.setError(error.message);
          }
        });
        return;
      }

      await player.restartCurrentAudio().catch((error) => player.setError(error.message));
    };
  }

  async function startReadFromChunk(read, startIndex) {
    if (!read || read.cancelled) {
      return;
    }
    player.clearError();
    for (let index = startIndex; index < read.chunks.length; index += 1) {
      if (read.cancelled || activeRead !== read) {
        return;
      }
      read.currentChunkIndex = index;
      const chunkLabel = read.chunks.length > 1 ? ` chunk ${index + 1} of ${read.chunks.length}` : "";
      player.setStatus(`Generating audio${chunkLabel}...`, { state: "loading" });
      const dataUrl = await requestChunkAudio(read.id, read.chunks[index], index);
      if (read.cancelled || activeRead !== read) {
        return;
      }
      player.setStatus(`Playing${chunkLabel}`, { state: "playing" });
      await player.playDataUrl(dataUrl).catch((error) => {
        if (!read.cancelled) {
          throw error;
        }
      });
    }

    if (activeRead === read && !read.cancelled) {
      activeRead = null;
      player.setStatus("Finished", { state: "idle" });
    }
  }

  browser.runtime.onMessage.addListener((message) => {
    if (!message || typeof message.type !== "string") {
      return false;
    }

    if (message.type === "EASYREAD_READ_SELECTION") {
      readSelectedText(message.source).catch((error) => player.setError(error.message || "EasyRead could not read that selection."));
      return Promise.resolve({ ok: true });
    }

    if (message.type === "EASYREAD_TOGGLE_PLAY_PAUSE") {
      player.forceShow();
      return player.togglePlayPause().then(() => ({ ok: true })).catch((error) => ({ ok: false, error: error.message }));
    }

    if (message.type === "EASYREAD_STOP") {
      return cancelActiveRead(true).then(() => ({ ok: true }));
    }

    if (message.type === "EASYREAD_RESTART") {
      player.forceShow();
      if (activeRead) {
        return startReadFromChunk(activeRead, 0).then(() => ({ ok: true })).catch((error) => ({ ok: false, error: error.message }));
      }
      return player.restartCurrentAudio().then(() => ({ ok: true })).catch((error) => ({ ok: false, error: error.message }));
    }

    if (message.type === "EASYREAD_SHOW_PLAYER") {
      player.forceShow();
      return Promise.resolve({ ok: true });
    }

    return false;
  });

  document.addEventListener("selectionchange", scheduleSelectionNotification);
  document.addEventListener("mouseup", scheduleSelectionNotification, true);
  document.addEventListener("keyup", scheduleSelectionNotification, true);
})();
