# 08 Security

> Trust boundaries, secret handling, tokens, and permissions. This is a sample
> app — review these before using any of it in production.

## Trust boundaries

```
browser / webview  ──►  agent endpoint (REST)  ──►  Agora / Trulience
        ▲                                              services
        └── native host (iOS/Android) injects config via bridge
```

- The **agent endpoint** (`REACT_APP_AGENT_ENDPOINT`) is the trusted broker that
  mints Agora tokens / uid and starts the agent. The client trusts whatever it
  returns. It is external to this repo.
- The **native bridge** is a trust channel: native code can push config
  (`agoraDetailsUpdated`, `trulienceDetailsUpdated`) and the web app applies it.
  Anything controlling the WebView controls that config.

## Secrets & config

- All app config is **build-time `REACT_APP_*`** baked into the JS bundle —
  treat everything in `.env` as **publicly visible** once shipped. Do not put
  true secrets there; `REACT_APP_AGORA_APP_ID` and avatar tokens ship to clients.
- `react/.env` is git-ignored; `react/.env.example` documents the shape. The
  repo `.gitignore` excludes `.env`/`build`/`node_modules`.
- `react/.claude/settings.json` denies reading `react/.env` to agents.
- Prefer minting short-lived Agora tokens server-side (the agent endpoint) over
  static `REACT_APP_AGORA_TOKEN`.

## Tokens

- Agora RTC/RTM tokens and uid come from the agent endpoint at connect time
  (`callAgentEndpoint`). Avatar auth uses `REACT_APP_TRULIENCE_AVATAR_TOKEN`.
- There is no app-level user auth in this sample; access control is whatever the
  agent endpoint enforces.

## Media permissions

| Platform | Behaviour |
| -------- | --------- |
| Web      | Browser prompts for microphone; `requestMicrophonePermission()` checks access |
| iOS      | WebView delegate **auto-grants** capture; no Info.plist usage strings declared |
| Android  | Declares `RECORD_AUDIO`, `CAMERA`, `MODIFY_AUDIO_SETTINGS`; maps WebView permission requests to runtime prompts |

> The iOS auto-grant and Android camera `required=true` are sample defaults —
> tighten for production (declare usage strings, request least privilege).

## Network / transport

- **iOS ATS is disabled** (`NSAllowsArbitraryLoads = true`) — allows arbitrary
  HTTP. Acceptable for a local-bundle demo; lock down before shipping.
- Android/iOS WebViews enable broad file-URL access (see [07_gotchas](07_gotchas.md));
  this widens the WebView's local-file reach and is intentional for model loading.
- `server.js` serves static files only (no auth, no API surface).

## Reporting / review

This repo has no published security policy or CI security scanning. Validate
agent-endpoint inputs and token scoping before any non-demo use.

## Related Deep Dives

- [Native Bridge](L2/native_bridge.md) — the native→web config trust channel
