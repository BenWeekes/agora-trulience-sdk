# Deep Dive — Audio & Media Pipeline

> **When to Read This:** You are touching WebRTC audio processing (insertable
> streams / passthrough) or the inlined avatar model file. Routine mic
> mute/unmute lives in `useAgoraRTC` and needs none of this.

This app processes audio at the WebRTC transport layer and loads a large model
file by inlining it into the bundle. Both are easy to break with a "cleanup".

## Insertable streams — `react/src/utils/encodedInsertableStreams.js`

- Proxies `window.RTCPeerConnection` so every connection is constructed (and
  `setConfiguration()`-ed) with `encodedInsertableStreams: true`.
- Imported for its side effect **at the top of `index.js`**, before any Agora
  client is created, so all peer connections inherit it.
- Chromium-only feature; on browsers without it, the passthrough path below can't
  attach.

## Audio passthrough — `react/src/utils/setupAudioPassthrough.js`

- `setupPassthroughTransform(rtpEntity, direction)` calls
  `rtpEntity.createEncodedStreams()` and pipes `readable` → identity
  `TransformStream` → `writable`. This is the hook point where real audio
  processing (effects, encryption, analysis) would be inserted.
- `findRtpEntity(pc, direction, track)` locates the matching `RTCRtpSender` /
  `RTCRtpReceiver` by track id.
- `setupAudioPassthrough(client, audioTrack, direction)` reaches the peer
  connection via **`client._p2pChannel.connection.peerConnection`** — a private
  Agora SDK field. **An Agora SDK upgrade can change this path and break
  passthrough**; verify after bumping `agora-rtc-sdk-ng`.

## Inlined model file

The avatar SDK needs a binary model that is shipped inside the JS bundle rather
than fetched separately:

- `react/craco.config.js` adds a webpack rule matching the file hash
  `a74adcb06c3b1b07c36a90271b98305857ec3be1`, typed `asset/inline`, emitting a
  `data:application/octet-stream;base64,...` URL. The rule is `unshift`-ed to the
  front of the `oneOf` array so it wins.
- `react/src/overrideFetch.js` wraps `window.fetch`: for known URLs it returns a
  synthetic `200` `Response` with the base64-decoded bytes
  (`application/octet-stream`), so the SDK's `fetch` for the model resolves to the
  inlined data.
- `react/fetch-bundled-files.mjs` (`npm run fetch-bundled-files`) downloads
  `REACT_BUNDLED_URLS` (a JSON array from `.env`) into `src/BUNDLED/`, generating
  a `getBase64Data(url)` lookup used by the fetch shim.

Do not remove the craco rule or the fetch override independently — they are two
halves of the same mechanism.

## iOS specifics (host)

- The WebView enables `allowFileAccessFromFileURLs` /
  `allowUniversalAccessFromFileURLs` so the AudioWorklet path works for mouth
  rendering.
- A global `AVAudioSession` is configured `.playAndRecord` with
  `.defaultToSpeaker`.

Back to [02_architecture](../02_architecture.md) · [07_gotchas](../07_gotchas.md)
