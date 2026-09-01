import { useState, useCallback, useRef, useEffect } from 'react';
import { ConnectionState } from "../utils/connectionState";
import { useAgoraRTC } from './useAgoraRTC';
import { useAgoraRTM } from './useAgoraRTM';
import logger from '../utils/logger';

/**
 * Build an agent request URL that works for both root Lambda Function URLs
 * (host only → needs `/?`) and path endpoints such as
 * `…/simple-backend/start-agent` (→ needs `?`, not `start-agent/?`).
 * Query is a plain object of string values.
 */
function buildAgentUrl(endpointBase, query) {
  const url = new URL(endpointBase);
  // Strip a trailing slash from real path segments so we don't emit
  // `…/start-agent/?…`; leave root ("/") alone so it stays `host/?…`.
  if (url.pathname !== "/" && url.pathname !== "") {
    url.pathname = url.pathname.replace(/\/+$/, "");
  }
  const sp = new URLSearchParams(url.search);
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null) sp.set(k, v);
  });
  url.search = sp.toString();
  return url.toString();
}

/**
 * Hook that combines Agora RTC and RTM functionality for a complete connection management
 */
export function useAgoraConnection({
  agoraConfig,
  setAgoraConfig,
  derivedChannelName,
  agentEndpoint,
  updateConnectionState,
  processAndSendMessageToAvatar,
  showToast,
  agoraClientRef,
  trulienceAvatarRef,
  urlParams,
  isFullyConnected, // Add this parameter,
  connectionState,
  hangup
}) {
  const [agentId, setAgentId] = useState(null);
  const abortControllerRef = useRef(null);
  const isEndpointConnectedRef = useRef(false);
  // Use ref to store agentEndpoint to avoid re-creation on every render
  const agentEndpointRef = useRef(agentEndpoint);
  agentEndpointRef.current = agentEndpoint;
  
  // Initialize Agora RTC hook
  const agoraRTC = useAgoraRTC({
    agoraConfig,
    derivedChannelName,
    updateConnectionState,
    showToast,
    agoraClientRef,
    trulienceAvatarRef,
    hangup
  });
  
  // Initialize Agora RTM hook
  const agoraRTM = useAgoraRTM({
    agoraConfig,
    derivedChannelName,
    updateConnectionState,
    urlParams,
    processAndSendMessageToAvatar,
    isFullyConnected,
    trulienceAvatarRef
  });

  // Connecting agora audio agent after avatar loaded
  useEffect(() => {
    if (
      connectionState.avatar.avatarStreamReady &&
      connectionState.app.connectInitiated &&
      connectionState.agent.waitForAvatarToLoad &&
      connectionState.rtm.connected
    ) {
      callAgentEndpoint();
    }
  }, [
    connectionState.agent.waitForAvatarToLoad,
    connectionState.app.connectInitiated,
    connectionState.avatar.avatarStreamReady,
     connectionState.rtm.connected
  ]);

   // Create and set abort controller for connection cancellation
   const createAbortController = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();
    return abortControllerRef.current;
  }, []);

  const disconnectAbortController = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  /**
   * Function to communicate with the agent endpoint and get connection tokens
   *
   * @param {boolean} shouldConnectAgent - Whether to connect the agent to RTC channel
   * @param {boolean} silentMode - Whether to suppress toast messages
   * @returns {Promise<Object>} - Token, UID and success status
   */
  const callAgentEndpoint = useCallback(async (shouldConnectAgent = true, silentMode = false) => {
    try {
      // Default values from config
      let result = {
        token: agoraConfig.token,
        appId: agoraConfig.appId,
        uid: agoraConfig.uid,
        success: true
      };
      
      // Use the ref value to get the current agentEndpoint
      const currentAgentEndpoint = agentEndpointRef.current;
      
      // Early return if no agent endpoint provided
      if (!currentAgentEndpoint) {
        return result;
      }
      isEndpointConnectedRef.current = false

      // Create an abort controller for this connection attempt
      const abortController = createAbortController();
      
      // Prepare the agent endpoint URL with parameters
      const searchParams = new URLSearchParams({
        channel: derivedChannelName,
      });
      
      // Add connect=false for purechat mode
      if (!shouldConnectAgent) {
        searchParams.append("connect", "false");
      }
      
      // Add optional parameters if they exist
      if (agoraConfig.voice_id) {
        searchParams.append("voice_id", agoraConfig.voice_id);
      }
      
      if (agoraConfig.prompt) {
        searchParams.append("prompt", agoraConfig.prompt);
      }
      
      if (agoraConfig.greeting) {
        searchParams.append("greeting", agoraConfig.greeting);
      }
      
      if (agoraConfig.profile) {
        searchParams.append("profile", agoraConfig.profile);
      }

      // Add name parameter if it exists
      if (agoraConfig.name) {
        searchParams.append("name", agoraConfig.name);
      }

      // Use the current endpoint from config if available, otherwise use the passed one
      let endpointToUse = currentAgentEndpoint;
      if (agoraConfig.endpoint) {        
        endpointToUse = agoraConfig.endpoint;
        logger.log(endpointToUse, "Agent endpoint from config");
      }     

      const endpoint = buildAgentUrl(endpointToUse, Object.fromEntries(searchParams.entries()));
      logger.log("Calling agent endpoint:", endpoint);
      
      const response = await fetch(endpoint, {
        signal: abortController.signal,
        method: "GET",
        mode: "cors",
        headers: {
          Accept: "application/json",
        },
      });
      
      isEndpointConnectedRef.current = true;
      const data = await response.json();
      logger.log("Agent response:", data);
      
      // Extract and save agent_id from response regardless of status code
      try {
        if (data.agent_response && data.agent_response.response) {
          const responseObj = (typeof data.agent_response.response === "string" ? JSON.parse(data.agent_response.response) : data.agent_response.response);
          if (responseObj.agent_id) {
            setAgentId(responseObj.agent_id);
            logger.log("Agent ID:", responseObj.agent_id);
          }
        }
      } catch (e) {
        logger.error("Error parsing agent_id:", e);
      }
      
      if (data.agent_response && 
          (data.agent_response.status_code === 200 || data.agent_response.status_code === 409)) {
        // For 200 success or 409 conflict, we can proceed with connection
        // Set token and uid from response if available
        if (data.user_token) {
          result.token = data.user_token.token || result.token;
          result.uid = data.user_token.uid || result.uid;
        }
        
        if (!silentMode) {
          if (shouldConnectAgent) {
            updateConnectionState(ConnectionState.AGENT_CONNECTED);
          } else {
            updateConnectionState(ConnectionState.AGENT_WAITING_FOR_AVATAR);
          }
        }
        // In purechat mode (silentMode), we don't show toast or mark agent as connected
      } else {
        // Extract error reason if available
        let errorReason = "Unknown error";
        try {
          if (data.agent_response && data.agent_response.response) {
            const responseObj = (typeof data.agent_response.response === "string" ? JSON.parse(data.agent_response.response) : data.agent_response.response);
            errorReason = responseObj.reason || responseObj.detail || "Unknown error";
          }
        } catch (e) {
          logger.error("Error parsing agent response:", e);
        }
        
        logger.error("Error from agent:", data);
        if (!silentMode) {
          showToast("Failed to Connect", errorReason, true);
        }
        result.success = false;
      }
      
      // Set user token and uid if provided
      if (data.user_token) {
        result.token = data.user_token.token || result.token;
        result.uid = data.user_token.uid || result.uid;
        result.uid = (data.enable_string_uid ?? true ) ? String(result.uid) : Number(result.uid)
        // result.channel = 
        result.agentVideo = {
          token: data.agent_video_token.token,
          uid: data.agent_video_token.uid
        }
        result.controllerEndpoint = data.controller_endpoint
      }

      result.agent = data.agent ?? { uid: "agent" }
      result.appId = data.appid ?? result.appId
      
      logger.log("Agent Endpoint Result: ", result)
      return result;
    } catch (error) {
      if (error.name === "AbortError") {
        logger.error("Connection attempt cancelled by hangup or new connection request");
        return { success: false };
      }
      
      logger.error("Error calling agent endpoint:", error);
      if (!silentMode) {
        showToast("Failed to Connect", error.message, true);
      }
      return { success: false };
    }
  }, [agoraConfig, derivedChannelName, updateConnectionState, showToast, createAbortController]);

  const disconnectAgentEndpoint = useCallback(async () => {
    // Abort active api call
    disconnectAbortController()

    // Reset agent ID
    setAgentId(null);
    
    // Send hangup request to agent endpoint if needed
    const currentAgentEndpoint = agentEndpointRef.current;
    if (currentAgentEndpoint && agentId && isEndpointConnectedRef.current) {
      try {
        const endpoint = buildAgentUrl(currentAgentEndpoint, { hangup: "true", agent_id: agentId });
        logger.log("Calling hangup endpoint:", endpoint);
        
        const response = await fetch(endpoint, {
          method: "GET",
          mode: "cors",
          headers: {
            Accept: "application/json",
          },
        });
        
        isEndpointConnectedRef.current = false
        const data = await response.json();
        logger.log("Hangup response:", data);
        
        if (!(data.agent_response && data.agent_response.success)) {
          // Extract error reason if available
          let errorReason = "Unknown error";
          try {
            if (data.agent_response && data.agent_response.response) {
              const responseObj = (typeof data.agent_response.response === "string" ? JSON.parse(data.agent_response.response) : data.agent_response.response);
              errorReason = responseObj.reason || responseObj.detail || "Unknown error";
            }
          } catch (e) {
            logger.error("Error parsing hangup response:", e);
          }
          
          // Don't show toast for hangup failures as this is normal in group calls
          logger.log("Hangup response (normal in group calls):", errorReason);
        }
      } catch (error) {
        logger.error("Error during hangup:", error);
        // Don't show toast for hangup errors as this is normal in group calls
        logger.log("Hangup error (normal in group calls):", error.message);
      }
    }
    
  }, [agentId, disconnectAbortController])

  // Connect to both Agora services
  const connectToAgora = useCallback(async () => {
    
    // Set all systems to connecting state
    updateConnectionState(ConnectionState.AGORA_CONNECTING);
    updateConnectionState(ConnectionState.AGENT_CONNECTING);
    
    try {
      // Don't disconnect RTM in purechat mode - keep it alive
      // Only disconnect if we're not in purechat mode and have an RTM connection
      if (!urlParams.purechat && agoraRTM.rtmClient) {
        logger.log("Disconnecting existing RTM connection before full mode connection");
        await agoraRTM.disconnectFromRtm();
      }

      agoraRTC.requestMicrophonePermission()

      // Call agent endpoint to get token and uid (with connect=true for full mode)
      const agentResult = await callAgentEndpoint(false);
      if (!agentResult.success) return false;
      
      const { appId, token, uid, agentVideo, agent } = agentResult;
      
      // Update Agora config with token and uid
      setAgoraConfig(prev => ({
        ...prev,
        appId: appId,
        token: token,
        uid: uid,
        agentVideo,
        agent
      }));
      
      // In purechat mode, we might already have RTM connected - don't reconnect
      let rtmClient = agoraRTM.rtmClient;
      if (!rtmClient) {
        rtmClient = await agoraRTM.connectToRtm(appId, token, uid);
      }
      
      // ALWAYS connect to Agora RTC when connecting to agent, even in purechat mode
      // This is needed for stream messages to work
      logger.log("Connecting to Agora RTC for stream messages, purechat mode:", urlParams.purechat);
      const rtcSuccess = await agoraRTC.connectToAgoraRTC(appId, token, uid);
    
      if (!rtcSuccess || !rtmClient) {
        showToast("Connection Error", "Failed to connect to Agora", true);    
        return false;
      }
    
      return true;
    } catch (error) {
      logger.error("General connection error:", error);
      showToast("Connection Error", error.message, true);

      updateConnectionState(ConnectionState.AGORA_DISCONNECT);
      updateConnectionState(ConnectionState.AGENT_DISCONNECT);
      return false;
    }
  }, [
    agoraRTC, 
    agoraRTM, 
    callAgentEndpoint, 
    setAgoraConfig, 
    updateConnectionState, 
    showToast,
    urlParams.purechat
  ]);

  // Connect to RTM only for purechat mode (silent with retry)
  const connectToPureChat = useCallback(async () => {
    const maxRetries = 10;
    let retryCount = 0;
    
    const attemptConnection = async () => {
      try {
        // Call agent endpoint with connect=false to get token and uid (no toast messages)
        const agentResult = await callAgentEndpoint(false, true); // true = silent mode
        if (!agentResult.success) {
          throw new Error("Failed to get token");
        }
        
        const { token, uid, appId } = agentResult;
        
        // Update Agora config with token and uid
        setAgoraConfig(prev => ({
          ...prev,
          appId: appId,
          token: token,
          uid: uid,
        }));
        
        // Connect to Agora RTM only (silently) - DO NOT change app connection state
        const rtmClient = await agoraRTM.connectToRtm(appId, token, uid, true); // true = silent mode
      
        if (!rtmClient) {
          throw new Error("Failed to connect to RTM");
        }
        
        logger.log("Purechat RTM connected silently");
        return true;
      } catch (error) {
        // Don't retry if it was an abort error (user cancelled)
        if (error.name === "AbortError") {
          logger.log("Purechat connection attempt was cancelled");
          return false;
        }

        logger.warn(`Pure chat connection attempt ${retryCount + 1} failed:`, error.message);
        retryCount++;
        
        if (retryCount < maxRetries) {
          logger.log(`Retrying pure chat connection in 3 seconds... (${retryCount}/${maxRetries})`);
          
          // Wait 3 seconds before retrying
          await new Promise(resolve => setTimeout(resolve, 3000));
          return attemptConnection(); // Retry
        } else {
          logger.error("Max retries reached for pure chat connection");
          showToast("Connection Error", "Failed to connect to chat after multiple attempts", true);
          return false;
        }
      }
    };
    
    return attemptConnection();
  }, [
    agoraRTM, 
    callAgentEndpoint, 
    setAgoraConfig, 
    showToast
  ]);
  
  // Disconnect from Agora services
  const disconnectFromAgora = useCallback(async () => {

    // Disconnect from Agora RTC
    await agoraRTC.disconnectFromAgoraRTC();
    
    // Only disconnect RTM if not in purechat mode
    // In purechat mode, keep RTM connected for continued chat
    if (!urlParams.purechat) {
      await agoraRTM.disconnectFromRtm();
    }
    
    // Always disconnect from agent endpoint
    await disconnectAgentEndpoint()
    
  }, [agoraRTC, agoraRTM, disconnectAgentEndpoint, urlParams.purechat]);


  const apiToSwitchVBAStreamRef = useRef();

  apiToSwitchVBAStreamRef.current = useCallback(async (eventData) => {
    try {
      const postData = {
        avatarId: eventData.avatarId,
        state: eventData.state,
        expression:  eventData.expression,
        channel: derivedChannelName,
        token:  agoraConfig.videoAgent.token,
        uid: agoraConfig.videoAgent.uid
      }

      logger.info("Switch endpoint post data", postData)
      const response = fetch('http://localhost:3000/api/streaming/switch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(postData)
      })

      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }

      const data = await response.json();
      logger.log('Success:', data);
    } catch (error) {
      logger.error('Error:', error);
    }
  }, [derivedChannelName, agoraConfig])

  return {
    // Combine and expose states and functions from both hooks
    ...agoraRTC,
    ...agoraRTM,
    agentId,
    callAgentEndpoint,
    connectToAgora,
    connectToPureChat,
    disconnectFromAgora,
    apiToSwitchVBAStreamRef : apiToSwitchVBAStreamRef
  };
}