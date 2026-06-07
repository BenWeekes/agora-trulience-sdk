# Deep Dive — Native Bridge

> **When to Read This:** You are adding or debugging a web ↔ native event, or
> pushing connection config from an iOS/Android host into the web app. For the
> event list alone, [06_interfaces](../06_interfaces.md) is enough.

The bridge lets a native WebView host and the embedded React app talk both ways
using a shared event vocabulary (`trl*`, `agora*`, and `*DetailsUpdated`). The
same names are implemented on all three sides; adding an event means touching all
three.

## Web side — `react/src/utils/nativeBridge.js`

- `NativeBridge` is a singleton event emitter exposed as `window.NativeBridge`:
  - `on(event, listener)` / `off(event, listener)` / `emit(event, data)`
  - convenience emitters `agoraDetailsUpdated(...)`, `trulienceDetailsUpdated(...)`
    that native code calls to push config into the app.
- Web→native call shims:
  - `callNativeAndroidFunction(fn, msg)` → `window.AndroidNativeHandler.onMessage(fn, JSON.stringify(msg))`
  - `callNativeIOSFunction(fn, msg)` → `window.webkit.messageHandlers[fn].postMessage(stringified)`
  - `callNativeAppFunction(fn, msg)` auto-selects the platform.
- Listeners are typically registered in `useAppConfig` (config events) and in the
  hooks that own each subsystem.

## iOS side — `ios/agora-trulience-sdk/Webview.swift`

- The `Coordinator` implements `WKScriptMessageHandler`. In `init` it registers
  one handler **per event name** on
  `webView.configuration.userContentController` (the `trl*` + `agora*` set in
  [06_interfaces](../06_interfaces.md)), plus console handlers
  (`consoleLog`/`consoleDebug`/`consoleError`).
- Incoming events arrive in `userContentController(_:didReceive:)`, dispatched by
  `message.name`.
- Native→web:
  ```swift
  func callJavaScriptFunction(functionName: String, parameter: Any? = nil) {
      // serializes parameter to JSON, then:
      // script = "window?.NativeBridge?.\(functionName)(\(jsonString));"
      webView.evaluateJavaScript(script) { ... }
  }
  ```
  e.g. `sendAgoraDetailsToReact` builds `{appId, channelName, uid}` and calls
  `agoraDetailsUpdated`.

## Android side — `android/.../TrulienceWebView.kt` + `Coordinator.kt`

- One JS interface handles all inbound events:
  ```kotlin
  addJavascriptInterface(object {
      @JavascriptInterface
      fun onMessage(name: String, body: String?) { /* -> Coordinator */ }
  }, "AndroidNativeHandler")
  ```
- `Coordinator.userContentController(eventName, body)` switches on `eventName`
  for the same `trl*`/`agora*` set.
- Native→web:
  ```kotlin
  private fun callJavaScriptFunction(functionName: String, jsonString: String) {
      val script = "window.NativeBridge.$functionName($jsonString);"
      webView.evaluateJavascript(script) { ... }
  }
  ```
  `sendAgoraDetailsToReact` serializes `ConnectionInfo` with Gson and calls
  `agoraDetailsUpdated`.

## Adding an event — checklist

1. **Web:** add the emitter/listener in `nativeBridge.js` (native→web) or call
   `callNativeAppFunction(name, payload)` (web→native); consume it where needed.
2. **iOS:** register the handler name in `Webview.swift`, handle it in the
   `Coordinator`, and/or add a `callJavaScriptFunction` call for native→web.
3. **Android:** handle the name in `Coordinator.userContentController(...)`,
   and/or add a `callJavaScriptFunction` call.
4. Update the tables in [06_interfaces](../06_interfaces.md) and `README.md`.

## Gotchas

- Native→web depends on `window.NativeBridge` existing; both platforms inject a
  `NativeBridge` shim, but timing matters — calls before page load are dropped.
- Payloads cross the boundary as JSON strings; keep them serializable.
- iOS intercepts `console.*` and forwards to native logging in addition to the
  normal console.

Back to [02_architecture](../02_architecture.md) · [06_interfaces](../06_interfaces.md)
