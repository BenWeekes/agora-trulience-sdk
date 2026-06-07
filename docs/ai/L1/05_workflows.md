# 05 Workflows

> Step-by-step guides for the most common tasks in this repo.

## Run the web app locally

```bash
cd react
npm install --legacy-peer-deps
cp .env.example .env          # fill in Agora + Trulience values
npm start                     # http://localhost:3040
```

Click the connect button to join; the avatar loads and animates from audio. Use
URL params to vary behaviour, e.g. `http://localhost:3040/?purechat=true&skin=whatsapp`.

## Build & serve the web app for production

```bash
cd react
npm run build                 # -> react/build/
npm run prod                  # build + PM2 start (server.js on port 3040)
# manage: npm run restart | npm run stop | npm run monitor
```

`server.js` serves `build/` with gzip and a cache policy: `index.html` is
no-cache; hashed JS/CSS are immutable for a year; SPA fallback to `index.html`.

## Build & run the iOS host

```bash
cd react && pnpm build        # produce react/build first
```

1. Open `ios/agora-trulience-sdk.xcodeproj` in Xcode (iOS 16.4+ target).
2. Run. `ContentView` collects appId/channel/avatar params; tapping Connect
   pushes `Webview`, which loads `build/index.html` from the bundle and forwards
   params to the web app via `agoraDetailsUpdated` / `trulienceDetailsUpdated`.

> The web `build/` must be present in the app bundle. Re-run `pnpm build` after
> web changes.

## Build & run the Android host

```bash
cd react && pnpm build        # produce react/build first
```

1. Open `android/` in Android Studio.
2. Build/run. The `copyReactBuild` Gradle task (wired to `preBuild`) copies
   `../react/build` into `app/src/main/assets/embedded-web/`. **If the build is
   missing the Gradle build fails with a clear error** — run `pnpm build` and retry.
3. `MainActivity` shows the form, then loads
   `file:///android_asset/embedded-web/index.html` in `TrulienceWebView`.

## Add a new web ↔ native event

Events must exist on all three sides (see [Native Bridge](L2/native_bridge.md)).

1. **Web:** add a method/emit on `NativeBridge` (`src/utils/nativeBridge.js`) for
   native→web, or call `callNativeAppFunction(name, payload)` for web→native.
   Register a listener where the data is consumed (often `useAppConfig`).
2. **iOS:** register the handler name in `Webview.swift` (the message-handler
   list) and handle it in the `Coordinator`; for native→web add a
   `callJavaScriptFunction(functionName:...)` call.
3. **Android:** handle the name in `Coordinator.userContentController(...)`; for
   native→web call `callJavaScriptFunction(name, json)`.
4. Document it in the event table in [06_interfaces](06_interfaces.md) and `README.md`.

## Add a runtime option (URL param / bridge field)

1. Parse it in `getParamsFromUrl()` (`src/utils/agoraUtils.js`).
2. Surface it through `useAppConfig` (and, if native-supplied, the relevant
   `*DetailsUpdated` bridge field).
3. Consume it in the owning hook/component. Avoid new `REACT_APP_*` vars when a
   runtime param will do.

## Run tests

```bash
cd react && npm test          # web (craco/Jest)
# iOS: ⌘U in Xcode    Android: ./gradlew test / connectedAndroidTest
```

## Regenerate / test these docs

Follow the AgoraIO-Community/ai-devkit progressive-disclosure workflow
(generate/update/test/fix). Results are written to
[test-results.md](../test-results.md).

## Related Deep Dives

- [Connection Lifecycle](L2/connection_lifecycle.md) — what happens on connect/hangup
- [Native Bridge](L2/native_bridge.md) — event wiring across platforms
