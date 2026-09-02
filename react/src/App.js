import React, {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import "./App.css";
import "./skins/WhatsApp.css";
import "./skins/Dating.css";
import "./skins/TeamsDark.css";
import "./skins/FaceTime.css";
import { AvatarView } from "./components/AvatarView";
import ContentViewer from "./components/ContentView";
import { ControlButtons } from "./components/ControlButtons";
import { RtmChatPanel } from "./components/RtmChatPanel";
import { PlayerBar } from "./components/PlayerBar";
import "./casino.css";
import { Toast, useToast } from "./components/Toast";
import { useAgoraConnection } from "./hooks/useAgoraConnection";
import { useAppConfig } from "./hooks/useAppConfig";
import { useContentManager } from "./hooks/useContentManager";
import useOrientationListener from "./hooks/useOrientationListener";
import useTrulienceAvatarManager from "./hooks/useTrulienceAvatarManager";
import { connectionReducer, ConnectionState, initialConnectionState, checkIfFullyConnected } from "./utils/connectionState";
import ConnectScreen from "./components/ConnectScreen";
import useLayoutState from "./hooks/useLayoutState";
import useKeyboardAwareAvatarPosition from "./hooks/useKeyboardAwareAvatarPosition";
import logger from "./utils/logger";


// Diagnostics beacon — POST reveal/content-changed events to the MCP server so they
// can be read server-side (the browser console is too noisy to copy). Fire-and-forget.
const BACCARAT_BEACON = "https://convoai-demo.agora.io/baccarat-mcp/clientlog";
function bbeacon(obj) {
  try {
    fetch(BACCARAT_BEACON, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(obj),
      keepalive: true,
    }).catch(() => {});
  } catch (e) { /* ignore */ }
}

function App() {
  const [connectionState, updateConnectionState] = useReducer(connectionReducer, initialConnectionState)
  const isConnectInitiated = connectionState.app.connectInitiated;
  const connectionStateRef = useRef()
  connectionStateRef.current = connectionState

  const isAppConnected = checkIfFullyConnected(connectionState)

  const [loadProgress, setLoadProgress] = useState(0);

  // Utils
  const { toast, showToast } = useToast();
  const orientation = useOrientationListener()
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Always show RTM by default
  const [isRtmVisible, setIsRtmVisible] = useState(true);

  // Agent endpoint configuration
  const agentEndpoint = process.env.REACT_APP_AGENT_ENDPOINT;

  // Refs for Agora client and Trulience avatar
  const agoraClient = useRef(null);


  // App-level config and derived values for initializing Trulience and Agora
  const {
    urlParams,
    agoraConfig,
    setAgoraConfig,
    trulienceConfig,
    derivedChannelName,
    setControllerEndpoint
  } = useAppConfig();

  // Check if we're in purechat mode
  const isPureChatMode = urlParams.purechat === true;

  // Baccarat player-bar state, fed by the dealer bot's baccarat.balance RTM messages.
  const [balanceInfo, setBalanceInfo] = useState(null);

  // Reveal coordination. A deal (baccarat.balance) ARMS a pending reveal; the
  // avatar:content-changed event fires it the moment the deal clip finishes turning
  // the cards (content leaves 'deal' -> back to idle 'speech'), with a timer as a
  // safety net if the event never arrives. sendCueRef is wired once the agora
  // connection exists (below).
  const sendCueRef = useRef(null);
  const contentAttachedRef = useRef(false);
  // One reveal per deal. Each non-duplicate baccarat.balance ARMS a seq; whichever
  // fires first — the avatar:content-changed event (deal clip -> idle) or the timer
  // fallback — consumes it. Duplicate RTM deliveries (seen in the console) are
  // ignored by signature+time so they can't arm extra reveals.
  const revealRef = useRef({ seq: 0, armedSeq: -1, clipSeen: false, lastSig: "", lastAt: 0, timer: null });
  const maybeReveal = useCallback((seq, source) => {
    const st = revealRef.current;
    if (seq !== st.armedSeq) return;                  // stale / already consumed
    st.armedSeq = -1;
    if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    logger.warn("[baccarat] firing reveal via", source);
    bbeacon({ kind: "reveal", source });
    try { sendCueRef.current && sendCueRef.current("[reveal]"); } catch (e) { logger.warn("[baccarat] reveal err", e); }
    // Update the bar to the RESULT (winner glow + new balance) only AFTER the deciding
    // card turns over — measured at ~3s after the reveal cue — so the board never
    // shows the outcome early.
    const pb = st.pendingBalance; st.pendingBalance = null;
    if (pb) setTimeout(() => setBalanceInfo(pb), 3500);
  }, []);
  const onContentChanged = useCallback((evt) => {
    const content = evt && evt.content !== undefined ? evt.content : evt;
    const c = Array.isArray(content) ? content.join(",") : content;
    const cl = typeof c === "string" ? c.toLowerCase() : "";
    const st = revealRef.current;
    logger.warn("[baccarat] content-changed:", c, "armed:", st.armedSeq !== -1, "clipSeen:", st.clipSeen);
    bbeacon({ kind: "content-changed", content: c, armed: st.armedSeq !== -1, clipSeen: st.clipSeen });
    // The deal clip fires content="deal" at its START and then HOLDS it for ~30s
    // (it deals+reveals+lingers), so we don't wait for the return to idle — that is
    // too late. Instead anchor to the deal-start and reveal after a calibrated offset
    // (cards are turned up ~20s into the clip).
    if ((cl.includes("deal") || cl.includes("card")) && st.armedSeq !== -1 && !st.clipSeen) {
      st.clipSeen = true;
      if (st.timer) clearTimeout(st.timer);
      const seq = st.armedSeq;
      // Single one-go call, anchored to the deal-clip start. Fired early enough that
      // TTS start + speech land while the cards are on the table (they turn up over
      // ~12.6s-18.3s). Tunable via ?revealOffsetMs=.
      const resultOff = Number(urlParams?.revealOffsetMs) || 13000;
      st.timer = setTimeout(() => maybeReveal(seq, "deal+offset"), resultOff);
    }
  }, [maybeReveal, urlParams]);
  const handleBaccaratBalance = useCallback((b) => {
    if (!b) return;
    if (b.reset) { setBalanceInfo(b); return; }
    const st = revealRef.current;
    const sig = `${b.balance}|${b.delta}|${b.winner}|${b.bet_side}|${b.bet_amount}`;
    const now = Date.now();
    if (sig === st.lastSig && now - st.lastAt < 4000) return; // duplicate delivery
    st.lastSig = sig; st.lastAt = now;
    st.pendingBalance = b;   // full result — applied to the bar after the cards turn over
    // Show the player's chosen side on the bar IMMEDIATELY (keep the current balance;
    // no winner glow yet — the result lands after the deciding card).
    setBalanceInfo((prev) => ({
      balance: (prev && prev.balance != null) ? prev.balance : 100,
      currency: b.currency || (prev && prev.currency) || "USD",
      bet_side: b.bet_side, bet_amount: b.bet_amount, winner: null, delta: null,
    }));
    const seq = ++st.seq;
    st.armedSeq = seq; st.clipSeen = false;
    bbeacon({ kind: "deal-armed", seq, winner: b.winner, delta: b.delta, balance: b.balance });
    if (st.timer) clearTimeout(st.timer);
    // Ultimate fallback if the "deal" content event never arrives (deal-start anchor
    // in onContentChanged normally supersedes this).
    const ms = Number(urlParams?.revealMs) || 30000;
    st.timer = setTimeout(() => maybeReveal(seq, "timer"), ms);
  }, [maybeReveal, urlParams]);
  const attachContentListeners = useCallback((obj) => {
    if (!obj || contentAttachedRef.current || typeof obj.on !== "function") return;
    contentAttachedRef.current = true;
    ["avatar:content-changed"].forEach((evt) => {
      try {
        obj.on(evt, (payload) => { logger.warn(`[baccarat] SDK event ${evt}:`, payload); onContentChanged(payload); });
      } catch (e) { logger.warn(`[baccarat] attach ${evt} failed`, e); }
    });
    logger.warn("[baccarat] attached content-changed listeners on Trulience object");
    bbeacon({ kind: "attached" });
  }, [onContentChanged]);

  // Get the skin type (default to whatsapp)
  const skinType = urlParams.skin || "whatsapp";

  logger.log("Connection state:", {
    isPureChatMode,
    isAppConnected,
    derivedChannelName,
    skinType,
    connectionState: {
      avatar: connectionState.avatar.wsConnected,
      agent: connectionState.agent.connected,
      agora: connectionState.agora.connected
    }
  });

    // Handle hangup
  const handleHangup = async () => {
    if(!connectionStateRef.current.app.connectInitiated) {
      return
    }

    updateConnectionState(ConnectionState.DISCONNECTING);
    
    contentManager.hideContent()

    // Send commands to reset the avatar (only in normal mode)
    if (!isPureChatMode) {
      resetAvatarToDefault()
    }

    // Disconnect from all Agora services
    disconnectAvatar()
    await agoraConnection.disconnectFromAgora();

    updateConnectionState(ConnectionState.DISCONNECT);
    
    // TODO: This is work around due to the limitation trulience avatar - does emit event after media server disconnect
    setTimeout(() => {
      updateConnectionState(ConnectionState.APP_READY_TO_CONNECT)
    }, 2000)

    // Exit fullscreen mode if active
    if (isFullscreen) {
      setIsFullscreen(false);
      setIsRtmVisible(true);
    }
    
  };
  const handleHangupRef = useRef(null)
  handleHangupRef.current = handleHangup

  /** Prevent avatar from disappearing off the top of the screen when the keyboard is opened  */
  useKeyboardAwareAvatarPosition("main-video-container", (visibleHeight) => {
    const element = document.getElementById("main-section")
    if (element) {
      element.style.height = `${visibleHeight}px`
      element.style.minHeight = `${visibleHeight}px`
    }
  })
  
  // Manage Trulience avatar lifecycle and messaging
  const {
    avatarEventHandlers,
    processAndSendMessageToAvatar,
    resetAvatarToDefault,
    trulienceAvatarRef,
    connectAvatar,
    disconnectAvatar,
    isSpeakerMuted,
    toggleSpeaker
  } = useTrulienceAvatarManager({
    showToast,
    setLoadProgress,
    updateConnectionState,
    eventHandler: {
      "auth-success": (data) => {
        setControllerEndpoint(data.agoraDetails?.controllerEndpoint)
      },
      // (content-changed is attached directly on the Trulience object via .on(),
      // not through eventCallbacks — the wrapper prop did not deliver it.)
      "avatar-status-update": (data) => {
        agoraConnection.handleContinueParamOnAvatarStatus(data)
      },
      "media-disconnected" : () => {
        handleHangupRef.current()
      },
      "vba-switch" : (eventData) => {
        logger.info("vba-switch event", eventData) 
        agoraConnection.apiToSwitchVBAStreamRef.current(eventData)
      },
      "avatar-streaming": (eventData) => {
        if(eventData.ready) {
          updateConnectionState(ConnectionState.AVATAR_STREAM_READY)

          // The Trulience SDK mutes the speaker on load as a blanket autoplay
          // guard. But the avatar only streams after the user pressed Connect
          // (a user gesture), so autoplay-with-sound is normally allowed here.
          // Un-mute only when autoplay is actually available; otherwise leave it
          // muted and let the user's speaker tap (a fresh gesture) unlock it.
          const avatarObj = trulienceAvatarRef.current?.getTrulienceObject();
          if (avatarObj) {
            const policy = navigator.getAutoplayPolicy?.("mediaelement");
            const audioCtx = avatarObj.getAudioContext?.();
            const autoplayAllowed = policy
              ? policy !== "disallowed"
              : audioCtx?.state === "running";
            if (autoplayAllowed) {
              logger.log("🔊 Autoplay allowed — enabling avatar speaker");
              avatarObj.setSpeakerEnabled(true);
            } else {
              logger.log("🔇 Autoplay blocked — leaving speaker muted until user gesture");
            }

            // Attach the reveal trigger DIRECTLY on the Trulience object (the
            // documented `trulience.on('avatar:content-changed')` path). The
            // eventCallbacks prop did not deliver it, so do it here. We also log the
            // full event so the console tells us the exact name/payload the staging
            // SDK actually emits, in case it differs.
            attachContentListeners(avatarObj);
          }
        }
      }
    }
  })

  // Initialize Agora connection hook
  const agoraConnection = useAgoraConnection({
    agoraConfig,
    setAgoraConfig,
    derivedChannelName,
    agentEndpoint,
    updateConnectionState,
    processAndSendMessageToAvatar,
    showToast,
    agoraClientRef: agoraClient,
    urlParams,
    trulienceAvatarRef,
    isFullyConnected: isAppConnected,
    connectionState,
    hangup: handleHangup
  });

  // Wire the reveal sender now that the RTM connection exists. Sends "[reveal]" to
  // the agent (skipHistory) so the dealer announces the result. Kept in a ref so the
  // Trulience event handler and the safety-net timer can both call it.
  sendCueRef.current = (text) => {
    const st = revealRef.current;
    const now = Date.now();
    st.lastSent = st.lastSent || {};
    if (st.lastSent[text] && now - st.lastSent[text] < 8000) { logger.warn("[baccarat] cue deduped", text); return; }
    st.lastSent[text] = now;
    const send = agoraConnection.getDirectSendRtmMessage && agoraConnection.getDirectSendRtmMessage();
    if (send) { logger.warn("[baccarat] sending", text); bbeacon({ kind: "send", text }); send(text, true); }
    else logger.warn("[baccarat] send skipped — no direct RTM send", text);
  };

  // Play the deal clip when the MCP publishes baccarat.deal. This is deterministic —
  // the client drives the avatar's deal scene directly instead of depending on the
  // LLM echoing the {<trl-scene .../>} tag (which grok did unreliably). Deduped
  // against the double RTM delivery.
  const onBaccaratDeal = useCallback((param) => {
    if (!param) return;
    const st = revealRef.current;
    const now = Date.now();
    if (st.lastDealParam === param && now - (st.lastDealAt || 0) < 5000) return; // dup
    st.lastDealParam = param; st.lastDealAt = now;
    const obj = trulienceAvatarRef.current?.getTrulienceObject?.();
    if (obj && typeof obj.sendMessageToAvatar === "function") {
      const tag = `<trl-scene content="deal" param="${param}"/>`;
      logger.warn("[baccarat] playing deal clip:", tag);
      bbeacon({ kind: "play-deal", param });
      obj.sendMessageToAvatar(tag);
    } else {
      logger.warn("[baccarat] cannot play deal — no avatar object");
      bbeacon({ kind: "play-deal-failed", param });
    }
  }, [trulienceAvatarRef]);

  // Robust attach: poll for the Trulience runtime object once connected and attach
  // the content-changed listener (the avatar-streaming event alone proved unreliable).
  useEffect(() => {
    if (!isAppConnected) return;
    let n = 0;
    const iv = setInterval(() => {
      n++;
      const obj = trulienceAvatarRef.current?.getTrulienceObject?.();
      if (obj) attachContentListeners(obj);
      if (contentAttachedRef.current || n > 40) clearInterval(iv);
    }, 500);
    return () => clearInterval(iv);
  }, [isAppConnected, attachContentListeners, trulienceAvatarRef]);

  
  // Manage content display state and related data
  const contentManager = useContentManager(isConnectInitiated);


  // remove preload screen
  useEffect(() => {
    let timer = null;
    updateConnectionState(ConnectionState.APP_LOADED)
    const loader = document.getElementById('preloader');
    if (loader) {
      loader.style.display = 'none'
      timer = setTimeout(() => loader.remove(), 300);
    }
    return () => clearTimeout(timer);
  }, []);

  // Auto-connect for purechat mode (silent, no loading indicators)
  const pureChatConnectionAttempted = useRef(false);
  
  useEffect(() => {
    const shouldConnect = connectionState.app.loaded && 
                         isPureChatMode && 
                         !isConnectInitiated && 
                         !pureChatConnectionAttempted.current;

    if (shouldConnect) {
      logger.log("Auto-connecting purechat mode (silent) - RTM only, no UI change");
      pureChatConnectionAttempted.current = true;
      
      agoraConnection.connectToPureChat().catch((error) => {
        logger.error("Purechat connection failed:", error);
        // Reset the flag on failure so it can be retried later
        pureChatConnectionAttempted.current = false;
      });
    }

    // Reset the flag when not in purechat mode or when disconnected
    if (!isPureChatMode || !connectionState.app.loaded) {
      pureChatConnectionAttempted.current = false;
    }
  }, [connectionState.app.loaded, isPureChatMode, isConnectInitiated, agoraConnection]);


  // Play the video after app is connected
  useEffect(() => {
    if (urlParams.contentType && urlParams.contentURL) {
      contentManager.setContentData({
        type: urlParams.contentType,
        url: urlParams.contentURL,
        alt: urlParams.contentALT || "Content"
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlParams, ]);

  useEffect(() => {
    if (isAppConnected && urlParams.contentType && urlParams.contentURL) {
      contentManager.showContentAndPlayVideo()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlParams, isAppConnected, contentManager.playVideo]);


  // Use Effect for sending video token to the Trulience for Video switch
  useEffect(() => {
    // connect only after avatar is ready to preload
    if(derivedChannelName && connectionState.avatar.ready) {
      preloadAvatarWithAgentToken()
    }
  }, [derivedChannelName, connectionState.avatar.ready])


  const preloadAvatarWithAgentToken = async () => {
    try {
      // Call agent endpoint with connect=false to get token and uid
      const agentResult = await agoraConnection?.callAgentEndpoint(false, true); // true = silent mode
      if (!agentResult.success) {
        throw new Error("Failed to get token");
      }
      logger.log("connect Agent Endpoint with connect=false", agentResult)
      updateConnectionState(ConnectionState.AGENT_READY)
      // NOTE: We intentionally do NOT pass an `AgoraConfig` to the avatar here.
      // Passing `AgoraConfig.Enable` makes the Trulience SDK's `initAgoraAuth`
      // early-return, so it never fetches its own VBA video credentials nor
      // joins Trulience's VBA media server (wvc-*.trulience.com) — the avatar
      // then stalls at ~94% load and the session times out. Letting the SDK
      // drive its own Agora video (the reference-client behaviour) is what the
      // new SDK expects. The agent audio is still fed to the avatar via
      // setMediaStream (see useAgoraRTC) for lip-sync.
      updateConnectionState(ConnectionState.APP_READY_TO_CONNECT)
      
    } catch (error) {
      logger.error("Error while connecting to agent", error)
    }
  }

  // Toggle fullscreen mode
  const toggleFullscreen = () => {
    // If we're entering fullscreen mode, hide the RTM panel
    if (!isFullscreen) {
      setIsRtmVisible(false);
    } else {
      // When exiting fullscreen, show the RTM panel again
      setIsRtmVisible(true);
    }
    setIsFullscreen(!isFullscreen);
  };

  // Connect Function for normal mode
  const connectAgoraTrulience = useCallback(async () => {
    // Fresh session: clear any balance/reveal state left over from a previous game in
    // the same page load (otherwise the bar shows the old balance while the new MCP
    // session starts fresh at 100).
    setBalanceInfo(null);
    if (revealRef.current.timer) clearTimeout(revealRef.current.timer);
    revealRef.current = { seq: 0, armedSeq: -1, clipSeen: false, lastSig: "", lastAt: 0, timer: null };
    // Set app connected state immediately to show the avatar UI
    updateConnectionState(ConnectionState.APP_CONNECT_INITIATED);
    
    if (urlParams.contentType && urlParams.contentURL) {
      contentManager.unlockVideo(); // To fix auto play on iOS
    }

    // connect trulience avatar
    connectAvatar()

    // connect Agora
    const result = await agoraConnection.connectToAgora()
    if(!result) {
      handleHangup()
    }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agoraConnection, urlParams.contentType, connectionState.agent.ready]);

  // Auto-connect normal mode when ?autoconnect=true (mirrors the purechat
  // auto-connect). NOTE: with no user gesture the browser blocks autoplay, so
  // the avatar audio stays muted until the first interaction (mic publish may
  // also need a gesture); the speaker un-mutes once autoplay is allowed.
  const autoConnectAttempted = useRef(false);
  useEffect(() => {
    // Gate on app.readyToConnect (set after the avatar is ready and the agent
    // token is fetched) — the same point a user could click Connect. Firing on
    // app.loaded is too early: the avatar object isn't ready, so connectGateway
    // would be skipped.
    const shouldAutoConnect =
      connectionState.app.readyToConnect &&
      urlParams.autoconnect &&
      !isPureChatMode &&
      !isConnectInitiated &&
      !autoConnectAttempted.current;

    if (shouldAutoConnect) {
      logger.log("Auto-connecting (autoconnect=true)");
      autoConnectAttempted.current = true;
      connectAgoraTrulience();
    }
  }, [connectionState.app.readyToConnect, urlParams.autoconnect, isPureChatMode, isConnectInitiated, connectAgoraTrulience]);

  // Connect Function for purechat mode
  // eslint-disable-next-line no-unused-vars
  const connectPureChat = useCallback(async () => {
    // Set app connected state immediately to show the chat UI
    updateConnectionState(ConnectionState.APP_CONNECT_INITIATED);
    
    // Connect to RTM only
    const result = await agoraConnection.connectToPureChat()
    
    if(!result) {
      handleHangup()
    }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agoraConnection]);

  
  const layoutState = useLayoutState(contentManager, urlParams, orientation);
  const { isMobileView, isContentLayoutWide, isContentLayoutDefault, isAvatarOverlay, isContentLayoutWideOverlay } = layoutState;

  // Loading screen will be shown till we set loading true
  if (connectionState.app.loading) {
    return null;
  }


  const appContainerClasses = [
    "app-container",
    `${skinType}-skin`,
    !isConnectInitiated && "initial-screen",
    isRtmVisible && !isFullscreen && "rtm-visible",
    orientation,
    isAvatarOverlay && "avatar-over-content",
  ].filter(Boolean).join(" ");

  const leftSectionStyle = {
    width:
      isContentLayoutWideOverlay || isMobileView
        ? "100%"
        : isContentLayoutWide
        ? "50%"
        : undefined,
    height: isContentLayoutWideOverlay ? "50%" : undefined,
    position: "relative",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    
  };

  const avatarWrapperStyle = {
    position: isAvatarOverlay
      ? "relative"
      : isMobileView ? "unset" : "relative",
    width:
      (isContentLayoutWideOverlay && isAvatarOverlay) || (isAvatarOverlay && isMobileView)
        ? "fit-content"
        : "100%",
    height:
      !isContentLayoutWideOverlay && isAvatarOverlay && !isMobileView
        ? "fit-content"
        : "100%",
    };

  return (
    <div className={appContainerClasses} >
      {/* This content view will be display when contentLayout is wide */}
      {isContentLayoutWide && (
        <ContentViewer
          contentData={contentManager.contentData}
          style={{ height: "50vh", width: "100vw", position: "relative" }}
        />
      )}

      {/* Content wrapper - always in split view unless fullscreen */}
      <div
        className={
          `content-wrapper ${!isFullscreen ? "split-view" : ""} ${orientation}`
        }
        style={{
          flexDirection:
            isContentLayoutWideOverlay || isMobileView ? "column" : "row",
        }}
      >
        <div
          id="main-section"
          className={`left-section`}
          style={{ ...leftSectionStyle, flexDirection: "column", alignItems: "stretch" }}
        >
          <div
            id="main-video-container"
            style={{
              flex: "1 1 auto",
              minHeight: 0,
              width: "100%",
              display: "flex",
              justifyContent: "center",
              alignItems: "center"
            }}
          >

          {!isAppConnected && (
            <ConnectScreen
              avatarId={trulienceConfig.avatarId}
              isPureChatMode={isPureChatMode}
              connectionState={connectionState}
              onConnect={connectAgoraTrulience}
              onHangUp={handleHangup}
              ringtone={urlParams.ringtone ?? true}
            />
          )}

          {/* Toast notification - placed inside avatar container */}
          <Toast {...toast} />

          <div style={avatarWrapperStyle} >
            {/* Content container - shown when content mode is active */}
            <ContentViewer
              contentData={contentManager.contentData}
              style={{
                height: isAvatarOverlay && "100%",
                display: isContentLayoutDefault && isAppConnected ? "flex" : "none"
              }}
            />

            {/* Avatar container wrapper */}
            <div
              className={`avatar-container-wrapper ${
                isAvatarOverlay || (isContentLayoutDefault && isMobileView)
                  ? "floating"
                  : ""
              }`}
              style={{
                height:
                  isContentLayoutDefault && !isAvatarOverlay && !isMobileView
                    ? "50%"
                    : isAvatarOverlay && urlParams.avatarOverlayHeight ? `${urlParams.avatarOverlayHeight}px` : undefined,
                width: isAvatarOverlay && urlParams.avatarOverlayWidth ? `${urlParams.avatarOverlayWidth}px` : undefined,
                bottom: isAvatarOverlay && urlParams.avatarOverlayBottom !== undefined ? `${urlParams.avatarOverlayBottom}px` : undefined,
                right: isAvatarOverlay && urlParams.avatarOverlayRight !== undefined ? `${urlParams.avatarOverlayRight}px` : undefined
              }}
            >
              <AvatarView
                isAppConnected={isAppConnected}
                isConnectInitiated={isConnectInitiated}
                isAvatarLoaded={connectionState.avatar.loaded}
                loadProgress={loadProgress}
                trulienceConfig={trulienceConfig}
                trulienceAvatarRef={trulienceAvatarRef}
                eventCallbacks={avatarEventHandlers}
                isFullscreen={isFullscreen}
                toggleFullscreen={toggleFullscreen}
                isKiosk={urlParams.kiosk}
                toast={toast.visible ? toast : null}
                isPureChatMode={isPureChatMode}
              >
                {/* Direct connect button rendering when not connected */}
                {isAppConnected && (
                  // Always show control buttons when connected, regardless of purechat mode
                  <ControlButtons
                    isConnectInitiated={isConnectInitiated}
                    isMuted={agoraConnection.isMuted}
                    toggleMute={agoraConnection.toggleMute}
                    isSpeakerMuted={isSpeakerMuted}
                    toggleSpeaker={toggleSpeaker}
                    handleHangup={handleHangup}
                  />
                )}
              </AvatarView>
            </div>
            </div>
          </div>

          {/* Casino player bar — stacked BELOW the video (never overlapping it) */}
          {isAppConnected && !isPureChatMode && <PlayerBar info={balanceInfo} />}
        </div>

        {/* RTM Chat Panel - always visible unless in fullscreen mode */}
        <RtmChatPanel
          onBaccaratBalance={handleBaccaratBalance}
          onBaccaratDeal={onBaccaratDeal}
          rtmClient={agoraConnection.rtmClient}
          rtmMessages={agoraConnection.rtmMessages}
          rtmJoined={connectionState.rtm.connected}
          agoraConfig={agoraConfig}
          agoraClient={agoraClient.current}
          isConnectInitiated={isConnectInitiated}
          processMessage={processAndSendMessageToAvatar}
          isFullscreen={isFullscreen}
          registerDirectSend={agoraConnection.registerDirectRtmSend}
          urlParams={urlParams}
          getMessageChannelName={agoraConnection.getMessageChannelName}
        />

      </div>
    </div>
  );
}
    
export default App;