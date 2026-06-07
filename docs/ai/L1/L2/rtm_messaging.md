# Deep Dive — RTM & Messaging

> **When to Read This:** You are working on chat, live subtitles, the
> `<trl-*>` command pipeline, or the `continue` auto-message param. For the chat
> UI surface alone, see `RtmChatPanel.js` and [03_code_map](../03_code_map.md).

Two message streams feed the chat experience:

1. **Agora RTM** — text chat + presence/state, handled in `useAgoraRTM` +
   `src/utils/rtmUtils.js`.
2. **RTC stream-messages** — live transcription/subtitles, reconstructed by the
   `MessageEngine` in `src/utils/messageService.js`.

## RTM path

- `initRtmClient(appId, uid, token, loginChannelName, messageHandler, presenceHandler)`
  creates the client, logs in, subscribes to the channel **with presence**, and
  wires listeners.
- `handleRtmMessage(event, currentUserId, setRtmMessages, messageProcessor, setTypingUsers)`
  parses string/binary/JSON messages, handles typing indicators and images, and
  extracts `turn_id` / `text`.
- `handleRtmPresence(event)` logs join/leave/timeout/snapshot and forwards avatar
  state changes (see [Connection Lifecycle](connection_lifecycle.md)).
- Channel selection: `getMessageChannelName()` returns `purechat` while in
  purechat mode and not yet fully connected, otherwise the real channel;
  `getLoginChannelName()` is always the real channel.

## Subtitle path — `MessageEngine`

- Subscribes to RTC `stream-message` and audio-metadata events.
- Decodes base64 chunks into JSON, keyed by `turn_id` + `uid`.
- Supports **WORD mode** (word-by-word, timed via PTS) and **TEXT mode**.
- Exposes a `messageList` of `{turn_id, uid, text, status, metadata, user_id}`
  that `RtmChatPanel.js` merges with RTM messages into a single ordered view.

## `<trl-*>` command pipeline — `src/utils/trulienceUtils.js`

Agent text can embed Trulience commands as XML tags (self-closing or paired).

- `findTrulienceCommands(text)` — extract all `<trl-*>` tags.
- `processMessageCommands(message, handler, contextId)` — run each command
  through `handler` (forwarded to the avatar) and return cleaned display text.
- `sanitizeCommandMessage(message)` — strip all `<trl-*>` tags and `{}`
  placeholders.

**Rule:** apply `sanitizeCommandMessage()` in the render path as a final guard,
not only during processing — otherwise raw tags leak into the DOM
(see [07_gotchas](../07_gotchas.md)). In the avatar manager,
`processAndSendMessageToAvatar()` extracts commands, sends them, and cleans the
text before display.

## `continue` auto-message

- `?continue=TEXT` auto-sends `TEXT` when the avatar transitions to idle
  (TALKING → IDLE), implemented via `handleContinueParamOnAvatarStatus`.
- Timing: first send ~200 ms, later sends ~3 s, overridable with `continueDelay`;
  `continueDelay=-1` disables sending but still filters the continue text from
  both RTM and subtitle display.
- Continue messages are sent to the real channel, never the `purechat` channel.

## Known UX issues (history)

`react/ai/feature_0001/` documents three chat issues and their fix plan:
inconsistent welcome message on reconnect, raw `<trl-` tags slipping through, and
chat history lost on disconnect (session-level persistence, cleared on refresh).

Back to [02_architecture](../02_architecture.md) · [06_interfaces](../06_interfaces.md)
