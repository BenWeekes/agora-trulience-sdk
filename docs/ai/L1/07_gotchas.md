# 07 Gotchas

> Non-obvious behaviours that bite. Read before debugging the web app or a build.

## Build / install

- **`npm install` fails without `--legacy-peer-deps`.** Peer-dep conflicts
  (React 19 + SDKs) require the legacy resolver.
- **Native builds need a fresh web build.** iOS loads `build/` from the bundle;
  Android's `copyReactBuild` Gradle task copies `../react/build` and **fails the
  build if it is empty/missing**. Re-run `pnpm build` after any web change.
- **Android dev iteration:** `copyReactBuild` runs before `preBuild`, so a stale
  web build won't auto-refresh — rebuild the web app and re-sync/clean Android.
- **Inlined model file.** `craco.config.js` matches a specific file hash
  (`a74adcb0…3be1`) and inlines it as base64; `overrideFetch.js` shims
  `window.fetch` to serve bundled base64 model data. Don't "simplify" either away
  — the avatar SDK depends on the model loading this way.

## Web runtime

- **Insertable streams are forced globally.** `encodedInsertableStreams.js`
  proxies `RTCPeerConnection` to set `encodedInsertableStreams: true` on every
  connection (Chromium-only). This is required for audio passthrough; on
  unsupported browsers the passthrough path won't engage.
- **Audio passthrough reaches into SDK internals.** `setupAudioPassthrough.js`
  accesses `client._p2pChannel.connection.peerConnection` — a private Agora field.
  An Agora SDK upgrade can break it. See [Audio & Media Pipeline](L2/audio_pipeline.md).
- **`index.html` must stay no-cache.** `server.js` sets no-cache on `index.html`
  while hashing JS/CSS for a year; serving a cached HTML shell caused a black
  screen on load historically.
- **Service workers are unregistered on startup** (`index.js`) to avoid stale
  asset caching.

## Trulience avatar (VBA video & speaker)

- **Let the SDK drive the VBA video — don't hand it an `AgoraConfig` and don't
  feed `initRTCVideoTrack`.** The Trulience SDK (build 1.0.188+) loads the VBA
  avatar video itself: `initAgoraAuth` fetches its own Agora credentials and joins
  Trulience's VBA media server (`wvc-*.trulience.com`). Calling
  `setAvatarParams({ AgoraConfig: { Enable: true … } })` trips the SDK guard
  `if (avatarParams.AgoraConfig?.Enable) return`, so that pipeline never starts —
  the avatar stalls at **~94 % load**, the session times out, and the
  `media-disconnected` event hangs up the call. `AvatarView` sets
  `envParams.useAgoraVideo: false` (the avatar's own config enables VBA). The app
  still feeds the **agent audio** to the avatar via `setMediaStream` for lip-sync;
  it must **not** also feed the video.
- **Speaker is muted on load by design (autoplay safety).** For realtime avatars
  the SDK emits `speaker-update(false)` during load — `useTrulienceAvatarManager`
  mirrors that into `isSpeakerMuted`, so the button shows muted. `App.js`
  re-enables it on the `avatar-streaming` event **only when autoplay is actually
  available** (`navigator.getAutoplayPolicy("mediaelement")` / `AudioContext.state`),
  via `getTrulienceObject().setSpeakerEnabled(true)`. Note the
  `@trulience/react-sdk` wrapper's `setMediaStream(stream)` **drops** the
  `{ speakerEnabled }` option, so speaker control must go through the underlying
  trulience object, not the React ref.

## Chat / messaging

- **Always sanitize before display.** Raw `<trl-*>` tags will leak into the chat
  UI if `sanitizeCommandMessage()` isn't applied in the render path as well as in
  message processing.
- **Welcome/first agent messages can be missed on reconnect** if the RTM listener
  isn't registered before the agent starts sending. Register the handler before
  completing connection. (Background in `react/ai/feature_0001/`.)
- **`continue` param timing.** First auto-continue uses a short delay (~200 ms),
  later ones ~3 s (or `continueDelay`); `continueDelay=-1` disables sending but
  still filters the continue text from display. Continue messages go to the real
  channel, not the `purechat` channel.

## PureChat mode

- `?purechat=true` connects RTM only and **auto-connects silently with retries**;
  RTM stays alive across disconnects (unlike normal mode). It uses a `purechat`
  message channel until fully connected, then switches to the real channel.

## Native hosts

- **iOS file-access flags are intentional.** `allowFileAccessFromFileURLs` /
  `allowUniversalAccessFromFileURLs` are enabled to make the AudioWorklet path
  work for mouth rendering; removing them breaks audio synthesis.
- **iOS grants media permissions automatically** via the WebView delegate;
  Info.plist does not declare camera/mic usage strings.
- **iOS audio session** is global `playAndRecord` + `defaultToSpeaker` — affects
  app-wide routing.
- **Android nav state** (`ConnectionInfo` via `savedStateHandle`) does not survive
  process death.

## Mobile layout

- Soft keyboard handling differs by OS (`useKeyboardAwareAvatarPosition`). It
  detects the keyboard via `window.visualViewport` scroll with a ~40px
  `offsetTop` threshold, then applies a CSS `transform: translate(0, offsetTop)`:
  **iOS shifts the input box up**, **Android shifts the avatar/main container
  up** (and adjusts its height via a `setVisibleHeight` callback). Transforms
  reset when the keyboard closes.
- Speaker toggle lives in `useTrulienceAvatarManager` (`toggleSpeaker()` →
  `avatarObj.toggleSpeaker()`, with `isSpeakerMuted` updated from the avatar's
  `speaker-update` event). UI: `SpeakerButton` in `IconButtons.js`, wired through
  `ControlButtons.js`. Mic/speaker/hangup all live in `ControlButtons.js`.

## Related Deep Dives

- [Audio & Media Pipeline](L2/audio_pipeline.md) — passthrough internals
- [RTM & Messaging](L2/rtm_messaging.md) — sanitization & continue logic
- [Connection Lifecycle](L2/connection_lifecycle.md) — purechat & reconnect
