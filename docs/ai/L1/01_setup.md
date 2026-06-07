# 01 Setup

> Install, configure, and run the React web app and the iOS/Android hosts.

## Prerequisites

| Tool             | Used for                                  |
| ---------------- | ----------------------------------------- |
| Node.js 14+      | React web app (`react/`)                  |
| npm / pnpm       | Web dependencies and build                |
| Xcode (iOS 16.4+) | iOS host (`ios/`)                        |
| Android Studio + JDK 8 | Android host (`android/`), AGP 8.5.1 |

## Web app — quick start

```bash
cd react
npm install --legacy-peer-deps   # peer deps require the legacy resolver
cp .env.example .env             # then fill in real values
npm start                        # craco dev server on http://localhost:3040
```

- `--legacy-peer-deps` is required; install fails without it.
- Dev server runs on **port 3040** (also the prod server port).

## Environment variables

Defined in `react/.env` (see `react/.env.example`). All are build-time
`REACT_APP_*` vars baked into the bundle by CRA/craco.

| Var                              | Purpose                                     |
| -------------------------------- | ------------------------------------------- |
| `REACT_APP_AGENT_ENDPOINT`       | REST endpoint that mints tokens / starts the agent |
| `REACT_APP_AGORA_APP_ID`         | Agora application ID                         |
| `REACT_APP_AGORA_CHANNEL_NAME`   | Default channel (optional; `?channel=` overrides; `random` auto-generates) |
| `REACT_APP_TRULIENCE_AVATAR_ID`  | Trulience avatar identifier                  |
| `REACT_APP_TRULIENCE_AVATAR_TOKEN` | Trulience avatar auth token                |
| `REACT_APP_TRULIENCE_SDK_URL`    | Trulience SDK iframe URL                     |
| `REACT_APP_TRULIENCE_PROFILE_BASE` | Base URL for avatar profile photos        |

Most settings can also be supplied at runtime via URL query params or the native
bridge — see [06_interfaces](06_interfaces.md).

## Common commands (run inside `react/`)

| Command                 | Effect                                            |
| ----------------------- | ------------------------------------------------- |
| `npm start`             | craco dev server (port 3040)                      |
| `npm run build`         | Production build into `react/build/`              |
| `npm test`              | craco/Jest tests                                  |
| `npm run prod`          | `build` then start under PM2 (`ecosystem.config.js`) |
| `npm run restart`/`stop`/`monitor` | PM2 lifecycle (see `react/pm2_notes`)  |
| `npm run fetch-bundled-files` | Download `REACT_BUNDLED_URLS` into `src/BUNDLED/` |

## Native hosts

Both native apps **embed a pre-built web bundle** — build the web app first:

```bash
cd react && pnpm build   # or npm run build -> produces react/build/
```

- **iOS:** open `ios/agora-trulience-sdk.xcodeproj` in Xcode and run. The
  WebView loads `build/index.html` from the app bundle. Requires iOS 16.4+ for
  the inspectable WebView.
- **Android:** open `android/` in Android Studio and run. A Gradle task
  (`copyReactBuild`, wired to `preBuild`) copies `../react/build` into
  `app/src/main/assets/embedded-web/` and **fails the build if it is missing**.

See [05_workflows](05_workflows.md) for full build/run sequences.

## Debug logging

Default log level is `warn`. Override with `?loglevel=debug|log|info|warn|error`
(see `react/src/utils/logger.js`).

## Related Deep Dives

- None
