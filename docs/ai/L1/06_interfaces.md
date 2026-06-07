# 06 Interfaces

> The contracts between web, native, and external services: bridge events,
> config inputs, and the agent endpoint.

## Native bridge events

### Web → native (event + payload)

Emitted from the web app; received by iOS (`webkit.messageHandlers[name]`) and
Android (`AndroidNativeHandler.onMessage(name, json)`).

| Event                  | Payload                          |
| ---------------------- | -------------------------------- |
| `trlAuthSuccess`       | auth success message             |
| `trlAuthFail`          | auth fail message                |
| `trlWebsocketConnect`  | websocket connect details        |
| `trlWebsocketClose`    | websocket disconnect details     |
| `trlWebsocketMessage`  | websocket message                |
| `trlLoadProgress`      | `{progress: number}`             |
| `trlMicUpdate`         | none                             |
| `trlMicAccess`         | none                             |
| `trlSpeakerUpdate`     | none                             |
| `trlChat`              | none                             |
| `agoraUserPublished`   | `{user, mediaType}`              |
| `agoraUserUnpublished` | `{user, mediaType}`              |
| `agoraUserJoined`      | none                             |
| `agoraUserLeft`        | none                             |

### Native → web (function on `window.NativeBridge`)

| Function                          | Payload / purpose                                   |
| --------------------------------- | --------------------------------------------------- |
| `agoraDetailsUpdated(...)`        | `{appId, channelName, uid, voiceId, prompt, greeting}` (+ `profile`, `name`, `endpoint`) — push Agora/agent config |
| `trulienceDetailsUpdated(...)`    | avatar id / Trulience config                         |
| `redraw()`                        | force a re-render (iOS)                               |
| `eventNativeSafeAreaBoundsUpdated(...)` | safe-area insets (iOS)                          |

Full protocol and per-platform wiring: [Native Bridge](L2/native_bridge.md).
The canonical event table also lives in the repo `README.md`.

## Environment variables (build-time)

See [01_setup](01_setup.md). All `REACT_APP_*`, baked into the bundle.

## URL query parameters (runtime)

Parsed by `getParamsFromUrl()` (`src/utils/agoraUtils.js`), merged in `useAppConfig`.

| Param | Effect |
| ----- | ------ |
| `channel` | Override channel (`random` → generated 8-char name) |
| `avatarId`, `trulienceSdkURL` | Override avatar / SDK iframe |
| `voice_id`, `prompt`, `greeting`, `profile`, `name` | Agent persona config |
| `endpoint` | Override agent endpoint URL |
| `continue`, `continueDelay` | Auto-send a message when the avatar goes idle (`-1` disables send but still filters) |
| `purechat` | `true` → RTM-only mode, no video/avatar |
| `skin` | `whatsapp` \| `dating` \| `teams-dark` \| `facetime` |
| `contentType`, `contentURL`, `contentALT`, `contentLayout` | Content overlay (`video`/`image`; layout `default`/`wide`/`wideOverlay`/`avatarOverlay`) |
| `avatarOverlayHeight/Width/Bottom/Right` | Avatar overlay positioning (px) |
| `ringtone` | `false` disables the ringing sound |
| `loglevel` | `debug` \| `log` \| `info` \| `warn` \| `error` |

## Agent endpoint

`callAgentEndpoint()` (`useAgoraConnection`) issues an HTTP GET to
`REACT_APP_AGENT_ENDPOINT` (or the `endpoint` override). It returns the Agora
token / uid (and video tokens) used to join, and manages the agent `agent_id`.
The endpoint is an external service, not part of this repo.

## External SDKs

| SDK                       | Role                                  |
| ------------------------- | ------------------------------------- |
| `agora-rtc-sdk-ng` 4.23.3 | Real-time audio/video                 |
| `agora-rtm` 2.2.2         | Real-time messaging + presence        |
| `@trulience/react-sdk` ^1.0.96 | Avatar rendering (loads SDK iframe) |

## Related Deep Dives

- [Native Bridge](L2/native_bridge.md) — exact handler names and call shims
- [RTM & Messaging](L2/rtm_messaging.md) — RTM message/presence schemas
