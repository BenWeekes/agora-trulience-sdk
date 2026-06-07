# 02 Architecture

> A React web app drives Agora + Trulience; native iOS/Android hosts embed it in
> a WebView and exchange events over a JS bridge.

## Three tiers

```
┌─────────────────────────────────────────────────────────────┐
│  Native host (optional)                                       │
│  iOS WKWebView (ios/) │ Android WebView (android/)            │
│      ▲  window.NativeBridge.*()   │  AndroidNativeHandler /   │
│      │  (native → web)            │  webkit.messageHandlers   │
│      │                            ▼  (web → native)           │
├─────────────────────────────────────────────────────────────┤
│  React web app (react/src) — the actual integration          │
│   App.js orchestrates via useReducer(connectionReducer)       │
│   hooks: useAgoraConnection ─ useAgoraRTC / useAgoraRTM       │
│          useTrulienceAvatarManager / useAppConfig / ...       │
├─────────────────────────────────────────────────────────────┤
│  External services                                            │
│   Agora RTC (audio/video) · Agora RTM (chat/presence)         │
│   Trulience Avatar SDK (iframe) · agent endpoint (token/start) │
└─────────────────────────────────────────────────────────────┘
```

## The web app is the core

The native apps are thin hosts: they collect connection params on a form, load
the web `build/`, and forward events. All Agora/Trulience logic lives in
`react/src`. Running the web app standalone in a browser is fully functional.

## State orchestration

`App.js` is the hub. It holds connection state in a `useReducer` over
`connectionReducer` (`src/utils/connectionState.js`), tracking five subsystems:
**app, avatar, agent, agora, rtm**. Each subsystem is driven by a dedicated hook;
hooks report progress back through `updateConnectionState(...)` actions
(`ConnectionState` enum). `checkIfFullyConnected()` gates "content" actions until
avatar ws + avatar loaded + agora connected + avatar stream ready.

## Connection flow (normal mode)

1. App loads → preloader hidden → `APP_LOADED`.
2. Avatar preloads with the agent token once a channel + avatar are known.
3. User clicks connect → `connectToAgora()` in `useAgoraConnection`.
4. Agent endpoint called (`callAgentEndpoint`) → returns token / uid.
5. Avatar `connectGateway()`, then RTC `join`/publish mic + RTM login/subscribe.
6. When fully connected, content overlays can play; hangup tears everything down.

**PureChat mode** (`?purechat=true`): RTM-only, no video/avatar; auto-connects
silently with retries and keeps RTM alive across disconnects. See
[Connection Lifecycle](L2/connection_lifecycle.md).

## Cross-webview bridge

Web→native uses per-event message handlers (iOS `webkit.messageHandlers[name]`,
Android `AndroidNativeHandler.onMessage(name, json)`); native→web calls
`window.NativeBridge.<fn>(...)`. The same event vocabulary is implemented on all
three sides. See [Native Bridge](L2/native_bridge.md) and the event tables in
[06_interfaces](06_interfaces.md).

## Messaging & transcription

RTM carries chat plus avatar presence/state sync. RTC stream-messages feed a
`MessageEngine` (`src/utils/messageService.js`) that reconstructs live subtitles
(word- or text-mode) by turn. `<trl-*>` commands embedded in agent messages are
extracted and forwarded to the avatar, then stripped before display. See
[RTM & Messaging](L2/rtm_messaging.md).

## Media pipeline

Audio is processed at the WebRTC layer: `encodedInsertableStreams.js` forces
insertable streams on every `RTCPeerConnection`, and `setupAudioPassthrough.js`
installs identity transforms on the RTP sender/receiver. A model file is inlined
as base64 (craco rule + `overrideFetch.js`). See [Audio & Media Pipeline](L2/audio_pipeline.md).

## Related Deep Dives

- [Connection Lifecycle](L2/connection_lifecycle.md) — state machine, modes, teardown
- [Native Bridge](L2/native_bridge.md) — web ↔ native event protocol
- [RTM & Messaging](L2/rtm_messaging.md) — chat, subtitles, trl-commands
- [Audio & Media Pipeline](L2/audio_pipeline.md) — insertable streams, passthrough, model inlining
