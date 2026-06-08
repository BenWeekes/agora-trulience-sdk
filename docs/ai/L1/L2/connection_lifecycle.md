# Deep Dive — Connection Lifecycle

> **When to Read This:** You are tracing how the app connects/disconnects,
> changing the connection state machine, or debugging purechat / reconnect
> behaviour. For the high-level flow, [02_architecture](../02_architecture.md)
> is enough.

## State model — `react/src/utils/connectionState.js`

Connection state is a single object with five subsystem slices, updated by
`connectionReducer` via dispatched `ConnectionState` actions:

| Slice  | Tracks (examples)                                                |
| ------ | --------------------------------------------------------------- |
| app    | loading, loaded, readyToConnect, connectInitiated               |
| avatar | ready, loading, loaded, wsConnecting, wsConnected, avatarStreamReady |
| agent  | ready, connecting, connected, waitForAvatarToLoad              |
| agora  | connecting, connected, videoStreamReady                        |
| rtm    | connecting, connected                                          |

- `ConnectionState` is an enum of ~50 action constants (e.g. `APP_LOADED`,
  `AVATAR_WS_CONNECTED`, `AGORA_CONNECTED`, `RTM_CONNECTED`).
- `App.js` holds this via `useReducer` and passes `updateConnectionState(action)`
  down; each hook reports progress by dispatching, instead of owning duplicate
  status flags.
- `checkIfFullyConnected()` returns true only when
  `avatar.wsConnected && avatar.loaded && agora.connected && avatar.avatarStreamReady`.
  Content overlays and some actions gate on this.

## Normal-mode connect (orchestrated by `useAgoraConnection`)

1. App finishes loading → `APP_LOADED`; preloader hidden.
2. Once a channel + avatar are known, `preloadAvatarWithAgentToken()` fetches the
   agent token (`callAgentEndpoint(false)`). It **does not** hand an `AgoraConfig`
   to the avatar — the Trulience SDK drives its own VBA avatar video (see
   [07_gotchas](../07_gotchas.md#trulience-avatar-vba-video--speaker)).
3. User clicks connect → `connectToAgora()`.
4. `callAgentEndpoint(shouldConnectAgent, silentMode)` GETs the agent endpoint →
   token, uid (and video tokens); tracks `agent_id`.
5. Avatar `connectGateway()` (via `useTrulienceAvatarManager`).
6. RTC: `connectToAgoraRTC(appId, token, uid)` joins the channel, creates and
   publishes the microphone track (`useAgoraRTC`).
7. RTM: `connectToRtm(...)` logs in and subscribes with presence (`useAgoraRTM`).
8. As each subsystem reports in, the reducer advances; when fully connected,
   content can play.

## Hangup / disconnect

`disconnectFromAgora()` tears down all subsystems: close/unpublish the mic track
and leave the RTC channel, unsubscribe + log out of RTM, disconnect the avatar
gateway, and reset state toward the initial app-loaded state.

## PureChat mode (`?purechat=true`)

- RTM-only: no video, no avatar gateway.
- **Auto-connects silently** on load via `connectToPureChat()` with retries
  (~10 attempts at ~3 s intervals).
- Uses a `purechat` message channel until fully connected, then switches to the
  real `derivedChannelName` (`getMessageChannelName()` decides which).
- RTM is **kept alive across disconnects**, unlike normal mode.

## Avatar state sync

RTM presence carries `stateChanged.state` (idle/listening/thinking/speaking);
`mapAgoraStateToTrulience()` maps it to the Trulience enum and sets it on the
avatar so its animation matches agent state.

## Reconnect gotcha

The agent sends welcome/greeting messages immediately on connect. If the RTM
message listener isn't registered before connection completes, those first
messages are missed on reconnect. Register the handler early. Background and the
original fix plan are in `react/ai/feature_0001/`.

Back to [02_architecture](../02_architecture.md) · [07_gotchas](../07_gotchas.md)
