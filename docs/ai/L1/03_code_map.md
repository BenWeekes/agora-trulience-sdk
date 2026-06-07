# 03 Code Map

> Where things live across the web app and the two native hosts.

## Top-level layout

```
agora-trulience-sdk/
├── react/      # React web app — the integration core
├── ios/        # SwiftUI + WKWebView host
├── android/    # Jetpack Compose + WebView host
├── README.md   # web ↔ native event-passing reference
└── docs/ai/    # this progressive-disclosure documentation
```

## react/ (web app)

```
react/
├── src/
│   ├── index.js            # React root; preloads insertable streams; unregisters SWs
│   ├── App.js              # Hub: useReducer(connectionReducer) + all hooks
│   ├── overrideFetch.js    # window.fetch shim serving inlined base64 model data
│   ├── components/         # UI (see table)
│   ├── hooks/              # Subsystem logic (see table)
│   ├── utils/              # Bridge, Agora/RTM helpers, message engine, logger
│   └── skins/              # Per-skin CSS themes
├── server.js               # Express static server (port 3040, cache policy)
├── ecosystem.config.js     # PM2 app config
├── craco.config.js         # Webpack override (inline model file)
├── fetch-bundled-files.mjs # Downloads bundled assets into src/BUNDLED/
├── ai/                     # Pre-existing dev docs (claude.md, feature_0001/)
└── .env.example            # Env var template
```

### Hooks — `react/src/hooks/`

| Hook                              | Responsibility                                  |
| --------------------------------- | ----------------------------------------------- |
| `useAgoraConnection.jsx`          | Master orchestrator: agent endpoint + RTC + RTM |
| `useAgoraRTC.jsx`                 | RTC client, join/publish mic, mute, mic perms   |
| `useAgoraRTM.jsx`                 | RTM login/subscribe, chat, presence/state sync  |
| `useAppConfig.jsx`                | Merge env vars + URL params + native-bridge config |
| `useTrulienceAvatarManager.jsx`   | Avatar connect/params/messaging, speaker toggle |
| `useContentManager.jsx`           | Show/play video/image content overlays          |
| `useLayoutState.jsx`              | Layout mode (default/wide/overlay) calculation  |
| `useOrientationListener.jsx`      | Portrait/landscape detection                    |
| `useKeyboardAwareAvatarPosition.jsx` | Keep avatar/input visible over soft keyboard |

### Utils — `react/src/utils/`

| File                          | Responsibility                                   |
| ----------------------------- | ------------------------------------------------ |
| `nativeBridge.js`             | `NativeBridge` event emitter + native call shims |
| `agoraUtils.js`               | `getParamsFromUrl()`, random channel name        |
| `rtmUtils.js`                 | RTM client init, message/presence handlers       |
| `messageService.js`          | `MessageEngine`: RTC stream-message → subtitles  |
| `trulienceUtils.js`           | Find/process/strip `<trl-*>` commands            |
| `connectionState.js`          | State schema, `ConnectionState` enum, reducer    |
| `encodedInsertableStreams.js` | Force insertable streams on `RTCPeerConnection`  |
| `setupAudioPassthrough.js`    | Identity transform on RTP sender/receiver        |
| `logger.js`                   | Leveled logger (`?loglevel=`)                    |
| `utils.js`                    | `decodeStreamMessage`, `genUUID`, normalize freq |

### Components — `react/src/components/`

| File                       | Responsibility                              |
| -------------------------- | ------------------------------------------- |
| `AvatarView.js`            | Trulience avatar render + load progress     |
| `RtmChatPanel.js`          | Chat UI, message list, subtitles            |
| `ConnectScreen.jsx`        | Profile image + connect/disconnect, ringtone |
| `ContentView.jsx`          | Video/image content container               |
| `ControlButtons.js`        | Mic / speaker / hangup controls             |
| `IconButtons.js`           | Reusable SVG buttons                        |
| `ExpandableChatInput.jsx`  | Contenteditable chat input                   |
| `Toast.js`                 | `useToast()` + toast notifications          |
| `CloseIcon.jsx`            | Close icon                                  |
| `index.js`                 | Component barrel exports                     |

## ios/ (SwiftUI host)

```
ios/agora-trulience-sdk/
├── agora_trulience_sdkApp.swift  # @main entry
├── ContentView.swift             # connection form
├── Webview.swift                 # WKWebView + Coordinator (message handlers, JS bridge)
├── LazyView.swift                # defers WebView creation until navigation
└── Info.plist                    # ATS / encryption flags
```

## android/ (Compose host)

```
android/app/src/main/java/com/example/agora_trulience_sdk/
├── MainActivity.kt        # Compose nav: Home → WebView
├── ContentView.kt         # connection form
├── TrulienceWebView.kt    # WebView setup, JS interface, permissions
└── Coordinator.kt         # event dispatch + callJavaScriptFunction
```

Build config: `android/app/build.gradle.kts` (incl. `copyReactBuild` task),
`android/gradle/libs.versions.toml` (versions), `AndroidManifest.xml` (permissions).

## Related Deep Dives

- [Native Bridge](L2/native_bridge.md) — exact handler/interface names per platform
