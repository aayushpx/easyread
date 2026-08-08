(function () {
  "use strict";

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) {
      return "0:00";
    }
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${minutes}:${remainder}`;
  }

  class EasyReadPlayer {
    constructor() {
      this.audio = new Audio();
      this.state = "idle";
      this.closedByUser = false;
      this.onStop = null;
      this.onRestart = null;
      this.currentPlaybackCancel = null;
      this._buildUi();
      this._bindAudioEvents();
    }

    _buildUi() {
      this.root = document.createElement("section");
      this.root.id = "easyread-player-root";
      this.root.setAttribute("aria-label", "EasyRead audio player");
      this.root.hidden = true;

      this.root.innerHTML = `
        <div class="easyread-player" role="region" aria-live="polite">
          <div class="easyread-player__header">
            <h2 class="easyread-player__title">EasyRead</h2>
            <button type="button" class="easyread-player__close" aria-label="Close EasyRead player">Close</button>
          </div>
          <div class="easyread-player__body">
            <p class="easyread-player__status">Ready</p>
            <div class="easyread-player__progress-wrap">
              <progress class="easyread-player__progress" value="0" max="100" aria-label="Playback progress"></progress>
              <span class="easyread-player__time">0:00 / 0:00</span>
            </div>
            <div class="easyread-player__controls">
              <button type="button" class="easyread-player__play" aria-label="Play or pause EasyRead audio">Play</button>
              <button type="button" class="easyread-player__restart" aria-label="Restart current EasyRead audio">Restart</button>
              <button type="button" class="easyread-player__stop" aria-label="Stop EasyRead audio">Stop</button>
            </div>
            <p class="easyread-player__error" role="alert" hidden></p>
          </div>
        </div>`;

      const attach = () => {
        if (document.body && !this.root.isConnected) {
          document.body.appendChild(this.root);
        }
      };
      if (document.body) {
        attach();
      } else {
        document.addEventListener("DOMContentLoaded", attach, { once: true });
      }

      this.status = this.root.querySelector(".easyread-player__status");
      this.error = this.root.querySelector(".easyread-player__error");
      this.progress = this.root.querySelector(".easyread-player__progress");
      this.time = this.root.querySelector(".easyread-player__time");
      this.playButton = this.root.querySelector(".easyread-player__play");
      this.restartButton = this.root.querySelector(".easyread-player__restart");
      this.stopButton = this.root.querySelector(".easyread-player__stop");
      this.closeButton = this.root.querySelector(".easyread-player__close");

      this.playButton.addEventListener("click", () => {
        this.togglePlayPause().catch((error) => this.setError(error.message || "EasyRead could not control playback."));
      });
      this.restartButton.addEventListener("click", () => {
        if (typeof this.onRestart === "function") {
          Promise.resolve(this.onRestart()).catch((error) => this.setError(error.message || "EasyRead could not restart playback."));
        } else {
          this.restartCurrentAudio().catch((error) => this.setError(error.message || "EasyRead could not restart playback."));
        }
      });
      this.stopButton.addEventListener("click", () => {
        if (typeof this.onStop === "function") {
          this.onStop();
        }
      });
      this.closeButton.addEventListener("click", () => this.hide());
      this._renderControls();
    }

    _bindAudioEvents() {
      this.audio.addEventListener("timeupdate", () => this.updateProgress());
      this.audio.addEventListener("loadedmetadata", () => this.updateProgress());
      this.audio.addEventListener("play", () => {
        this.state = "playing";
        this.setStatus("Playing");
      });
      this.audio.addEventListener("pause", () => {
        if (this.state === "playing") {
          this.state = "paused";
          this.setStatus("Paused");
        }
      });
    }

    show() {
      this.closedByUser = false;
      this.root.hidden = false;
    }

    hide() {
      this.closedByUser = true;
      this.root.hidden = true;
    }

    revealIfActive() {
      if (!this.closedByUser || this.state === "idle" || this.state === "error") {
        this.root.hidden = false;
      }
    }

    forceShow() {
      this.closedByUser = false;
      this.root.hidden = false;
    }

    setStatus(message, options) {
      this.status.textContent = message;
      if (options && options.state) {
        this.state = options.state;
      }
      if (!options || !options.keepHidden) {
        this.revealIfActive();
      }
      this._renderControls();
    }

    setError(message) {
      this.state = "error";
      this.error.textContent = message;
      this.error.hidden = false;
      this.status.textContent = "Could not read selection";
      this.forceShow();
      this._renderControls();
    }

    clearError() {
      this.error.textContent = "";
      this.error.hidden = true;
    }

    async togglePlayPause() {
      if (!this.audio.src) {
        return;
      }
      if (this.audio.paused) {
        await this.audio.play();
      } else {
        this.audio.pause();
      }
      this._renderControls();
    }

    async restartCurrentAudio() {
      if (!this.audio.src) {
        return;
      }
      this.audio.currentTime = 0;
      await this.audio.play();
      this._renderControls();
    }

    stopAudio() {
      if (this.currentPlaybackCancel) {
        this.currentPlaybackCancel(new Error("Playback was stopped."));
        this.currentPlaybackCancel = null;
      }
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
      this.progress.value = 0;
      this.time.textContent = "0:00 / 0:00";
      this.state = "idle";
      this.setStatus("Stopped");
    }

    playDataUrl(dataUrl) {
      return new Promise((resolve, reject) => {
        const cleanup = () => {
          if (this.currentPlaybackCancel === cancel) {
            this.currentPlaybackCancel = null;
          }
          this.audio.removeEventListener("ended", handleEnded);
          this.audio.removeEventListener("error", handleError);
        };
        const cancel = (error) => {
          cleanup();
          reject(error);
        };
        const handleEnded = () => {
          cleanup();
          resolve();
        };
        const handleError = () => {
          cleanup();
          reject(new Error("EasyRead could not play the audio returned by the TTS server. Try a different response format such as mp3 or wav."));
        };

        this.currentPlaybackCancel = cancel;
        this.audio.addEventListener("ended", handleEnded, { once: true });
        this.audio.addEventListener("error", handleError, { once: true });
        this.audio.src = dataUrl;
        this.audio.play().catch((error) => {
          if (error && error.name === "NotAllowedError") {
            this.state = "paused";
            this.setStatus("The browser blocked autoplay. Press Play to start EasyRead audio.");
            return;
          }

          cleanup();
          reject(new Error("EasyRead could not start audio playback."));
        });
      });
    }

    updateProgress() {
      const current = this.audio.currentTime || 0;
      const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
      this.progress.value = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;
      this.time.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
    }

    _renderControls() {
      const hasAudio = Boolean(this.audio.src);
      const isLoading = this.state === "loading";
      this.playButton.textContent = !this.audio.paused && hasAudio ? "Pause" : "Play";
      this.playButton.disabled = !hasAudio || isLoading;
      this.restartButton.disabled = !hasAudio || isLoading;
      this.stopButton.disabled = this.state === "idle";
    }
  }

  globalThis.EasyReadPlayer = EasyReadPlayer;
})();
