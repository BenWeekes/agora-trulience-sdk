# 04 Conventions

> Naming, structure, and patterns used across the web app and native hosts.

## Web app (React)

- **State via reducer, not scattered `useState`.** Connection state flows through
  `connectionReducer` + the `ConnectionState` action enum
  (`src/utils/connectionState.js`). Hooks dispatch `updateConnectionState(action)`
  rather than holding their own ad-hoc booleans for shared status.
- **One hook per subsystem.** RTC, RTM, avatar, config, layout, content each get
  a `useX` hook in `src/hooks/`. `useAgoraConnection` composes RTC + RTM + the
  agent endpoint and is the single entry point `App.js` uses.
- **Pure helpers in `src/utils/`.** Side-effect-light functions (parsing,
  command extraction, message decoding) live in utils; hooks own React state and
  lifecycle.
- **File extensions:** `.jsx` for component/hook files that contain JSX, `.js`
  for plain modules — both conventions exist; match the neighbouring files.
- **Config precedence:** env vars → URL query params → native-bridge updates,
  merged in `useAppConfig`. Prefer adding new runtime options as URL params and
  bridge fields rather than new env vars.
- **Logging:** use `logger` from `src/utils/logger.js` (leveled), not raw
  `console.*`. Level is controlled by `?loglevel=`.

## Avatar commands

Agent/RTM text may embed `<trl-*>` XML commands. Always run display text through
`sanitizeCommandMessage()` before rendering, and route commands through
`processMessageCommands()` (`src/utils/trulienceUtils.js`) so raw tags never reach
the DOM. See [RTM & Messaging](L2/rtm_messaging.md).

## Cross-platform event vocabulary

Event names are shared verbatim across web, iOS, and Android (`trl*` for
Trulience, `agora*` for Agora; native→web functions like `agoraDetailsUpdated`).
When adding an event, update **all three** sides plus the table in
[06_interfaces](06_interfaces.md). See [Native Bridge](L2/native_bridge.md).

## iOS (Swift)

- SwiftUI app; the WebView is a `UIViewRepresentable` with a `Coordinator`
  implementing `WKScriptMessageHandler` / `WKNavigationDelegate` / `WKUIDelegate`.
- Native→web calls go through `callJavaScriptFunction(functionName:parameter:)`,
  which serializes params to JSON and evaluates `window.NativeBridge.<fn>(...)`.
- `LazyView` defers WebView construction until navigation.

## Android (Kotlin)

- Jetpack Compose + Navigation; `ConnectionInfo` is passed between screens via
  `savedStateHandle`.
- Single JS interface `AndroidNativeHandler.onMessage(name, json)` dispatches to
  `Coordinator.userContentController(eventName, body)`.
- JSON (de)serialization uses **Gson**.
- Package namespace: `com.example.agora_trulience_sdk`.

## Testing

- **Web:** `npm test` (craco/Jest + Testing Library). Current coverage is the CRA
  starter (`src/App.test.js`); add tests alongside the code under test.
- **iOS:** unit tests use the Swift Testing framework; UI tests use XCTest.
- **Android:** JUnit 4 unit tests + Espresso instrumented tests (starter stubs).

## Git

See [AGENTS.md](../../../AGENTS.md): conventional commits (`type(scope): desc`),
`type/short-description` branches, no AI tool names in history.

## Related Deep Dives

- [RTM & Messaging](L2/rtm_messaging.md) — command processing in detail
- [Native Bridge](L2/native_bridge.md) — adding an event across all sides
