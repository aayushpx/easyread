# EasyRead

EasyRead is a Firefox WebExtension for Zen Browser that reads selected webpage text aloud through a locally hosted OpenAI-compatible text-to-speech service.

It is designed for a Linux + Zen Browser setup: select text, right-click **Read with EasyRead**, and listen immediately in the browser without manually downloading audio files.

### Reading technical content

EasyRead reading selected text from a GitHub repository.

![EasyRead reading GitHub content](assets/easyread-github-reading.png)

### Generating speech

EasyRead generating audio from selected Wikipedia content.

![EasyRead generating Wikipedia content](assets/easyread-wikipedia-generating.png)

## Requirements

- Linux or another desktop OS that can run Zen Browser.
- Zen Browser with Firefox-compatible extension support.
- A locally hosted OpenAI-compatible TTS endpoint.
- Default endpoint expected by EasyRead:

  ```text
  http://localhost:8880/v1
  ```

EasyRead sends selected text only to the configured TTS endpoint. It does not collect telemetry, load remote scripts, or send text to any other service.

## TTS API expected by EasyRead

EasyRead calls:

```text
POST {API_BASE_URL}/audio/speech
Content-Type: application/json
Accept: audio/*
```

Request body:

```json
{
  "model": "kokoro",
  "input": "Selected text goes here",
  "voice": "af_heart",
  "speed": 1,
  "response_format": "mp3"
}
```

The response must be a non-empty audio response such as `audio/mpeg` or `audio/wav`.

## Install temporarily in Zen Browser

Use this during development or for quick local installation:

1. Open Zen Browser.
2. Go to:

   ```text
   about:debugging#/runtime/this-firefox
   ```

3. Click **Load Temporary Add-on...**.
4. Select this file from the project:

   ```text
   easyread/manifest.json
   ```

5. EasyRead should appear in the temporary extensions list and in the toolbar/extensions area.

Temporary add-ons are removed when the browser restarts. For normal installation, package the extension and sign it through Mozilla's add-on workflow or use a developer/unbranded Firefox-compatible build that permits unsigned extensions.

## Configure the local TTS endpoint

1. Open EasyRead's popup from the toolbar.
2. Click **Options**.
3. Configure:
   - **API base URL**: default `http://localhost:8880/v1`
   - **TTS model**: default `kokoro`
   - **Voice**: default `af_heart`
   - **Speech speed**: default `1.0`
   - **Audio response format**: default `mp3`
4. Click **Save settings**.

Settings are stored with Firefox extension storage on the local browser profile.

## Test the connection

1. Start the local TTS server.
2. Open EasyRead **Options**.
3. Click **Test Connection**.

EasyRead sends a short TTS request (`"EasyRead test."`) to the configured `/audio/speech` endpoint. A successful test reports the returned audio content type and byte count.

If the server is unavailable, EasyRead shows a human-readable error, for example:

```text
EasyRead could not connect to your local TTS server. Check that your TTS service is running at http://localhost:8880/v1.
```

## Read selected text

### Context menu

1. Visit any normal webpage.
2. Select text.
3. Right-click the selected text.
4. Choose **Read with EasyRead**.

### Toolbar popup

1. Select text on the page.
2. Open the EasyRead toolbar popup.
3. Click **Read selected text**.

### Keyboard shortcuts

Default shortcuts:

- **Alt+Shift+R**: read selected text.
- **Alt+Shift+P**: play/pause current EasyRead audio.
- **Alt+Shift+S**: stop playback.

Firefox/Zen may allow changing extension shortcuts from the browser's add-on shortcut settings if a shortcut conflicts with your desktop environment.

## Audio player

When EasyRead is active, a small floating player appears at the bottom-right of the page.

The player includes:

- Current playback state.
- Play/pause.
- Stop.
- Restart.
- Close.
- Playback progress when the browser can determine audio duration.

Closing the player only hides it. Selecting text and using EasyRead again brings it back. The popup's **Show player** button also brings it back on the active tab.

## Long selections

EasyRead trims unnecessary whitespace before sending text. Empty selections are rejected.

Long selections are split into chunks of about 3,500 characters and played sequentially. Very large selections over 60,000 characters are rejected with an explanation so text is not silently lost or skipped.

## Troubleshooting

### The context menu item does not appear

- Make sure text is selected before right-clicking.
- Reload the temporary add-on from `about:debugging#/runtime/this-firefox`.
- Some restricted browser pages do not allow content scripts. Test on a normal webpage.

### EasyRead cannot connect to the TTS server

- Confirm the server is running.
- Open the configured base URL in a terminal or browser if your service exposes a health page.
- Confirm EasyRead's API base URL includes `/v1` if your server expects OpenAI-compatible paths.
- Try the Options page **Test Connection** button.

### HTTP errors

- Check that your server implements `POST /v1/audio/speech`.
- Check the configured model and voice.
- Check server logs for unsupported `response_format`, `speed`, model, or voice values.

### Audio does not play

- Try `mp3` or `wav` as the response format.
- If the browser blocks autoplay, press **Play** in the floating EasyRead player.
- Confirm the server returns an `audio/*` content type and a non-empty response body.

### Keyboard shortcut does not work

- Another extension or desktop shortcut may already use it.
- Open the browser's extension shortcut settings and assign a different shortcut.

### Page is not supported

Firefox-compatible browsers do not allow extensions to run content scripts on some internal pages, add-on pages, and browser-controlled documents. Use EasyRead on normal webpages.

## Architecture

```text
easyread/
├── manifest.json
├── README.md
├── LICENSE
├── icons/
├── src/
│   ├── background/
│   │   ├── background.js      # Context menu, shortcuts, popup messages, settings bridge
│   │   └── tts-client.js      # OpenAI-compatible TTS fetch, timeout, audio validation
│   ├── content/
│   │   ├── content.js         # Text selection, chunking flow, page message handling
│   │   ├── player.js          # Floating in-page audio player
│   │   └── player.css
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.css
│   │   └── popup.js
│   ├── options/
│   │   ├── options.html
│   │   ├── options.css
│   │   └── options.js
│   └── shared/
│       ├── browser.js         # Firefox WebExtension API compatibility shim
│       ├── settings.js        # Defaults, validation, storage helpers
│       └── text.js            # Whitespace cleanup and safe chunking
```

EasyRead uses Manifest V2 because it remains the most compatible choice for Firefox WebExtensions and Zen Browser. It uses persistent background scripts instead of Chrome-specific service workers.

Flow:

1. The user selects text in a webpage.
2. Context menu, shortcut, or popup sends `EASYREAD_READ_SELECTION` to the content script.
3. The content script normalizes and chunks text.
4. The content script asks the background script to generate each audio chunk.
5. The background script loads settings and calls `{baseUrl}/audio/speech`.
6. Returned audio is converted to a `data:` URL and sent back to the content script.
7. The floating player plays chunks sequentially.

## Change the TTS model or voice

Use the Options page and change **TTS model** or **Voice**. Values are passed directly to the local OpenAI-compatible service, so the valid names depend on the model/server that is running.

Examples:

- Model: `kokoro` (default), or another model exposed by your local TTS server.
- Voice: `af_heart` (default), or any voice exposed by your local Kokoro server.

After changing model or voice, click **Save settings**, then **Test Connection**.

## Build/package for normal installation

No build step is required. The source files are the extension.

To create a ZIP package from the repository root:

```bash
cd easyread
zip -r ../easyread-1.0.0.zip manifest.json README.md LICENSE icons src
```

For normal Firefox/Zen installation outside temporary debugging mode, the package generally needs to be signed through Mozilla Add-ons unless your browser build/profile explicitly allows unsigned extensions. Upload the ZIP to Mozilla's add-on signing workflow or use the browser-supported developer installation path for unsigned extensions.

## Security notes

- No `eval`.
- No remote scripts.
- No telemetry.
- No API key storage.
- Selected text is sent only to the configured endpoint.
- The extension injects a local content script on normal webpages so it can read the user's selection and show the floating player.
- Required network permissions are limited to local HTTP/HTTPS hosts: `localhost` and `127.0.0.1`.
- If you configure a non-local endpoint, EasyRead asks the browser for permission to contact that endpoint's origin.

If you point EasyRead at a non-local URL, selected text will be sent there. Use a trusted endpoint.
