import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyCallSettings,
  fetchCallById,
  fetchSettings,
  finalizeCall,
} from "../services/api.js";
import {
  buildAssistantOverrides,
  endVapiCall,
  getVapiClient,
  sendSystemMessage,
  startVapiCall,
} from "../services/vapi.js";

function extractErrorMessage(err) {
  if (!err) {
    return "An unexpected voice call error occurred.";
  }

  if (typeof err === "string") {
    return err;
  }

  if (err instanceof Error) {
    return err.message || "An unexpected voice call error occurred.";
  }

  if (typeof err === "object") {
    if (typeof err.message === "string" && err.message.trim()) {
      return err.message;
    }
    if (typeof err.errorMsg === "string" && err.errorMsg.trim()) {
      return err.errorMsg;
    }
    if (typeof err.error === "string" && err.error.trim()) {
      return err.error;
    }
    if (
      err.error &&
      typeof err.error === "object" &&
      typeof err.error.message === "string" &&
      err.error.message.trim()
    ) {
      return err.error.message;
    }
  }

  return "An unexpected voice call error occurred.";
}

export function useVapi() {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState([]);
  const [callId, setCallId] = useState(null);
  const [callSettings, setCallSettings] = useState(null);
  const [liveHandoff, setLiveHandoff] = useState(null);
  const [lastFinalizedAt, setLastFinalizedAt] = useState(null);
  const callIdRef = useRef(null);
  const [error, setError] = useState(() => {
    try {
      getVapiClient();
      return null;
    } catch (err) {
      return extractErrorMessage(err);
    }
  });

  useEffect(() => {
    let vapi;
    try {
      vapi = getVapiClient();
    } catch {
      return undefined;
    }

    const handleCallStart = () => {
      setIsConnected(true);
      setIsConnecting(false);
      setError(null);
    };

    const handleCallEnd = () => {
      setIsConnected(false);
      setIsConnecting(false);
      setIsSpeaking(false);

      const endedCallId = callIdRef.current;
      callIdRef.current = null;
      setCallId(null);

      if (endedCallId) {
        finalizeCall(endedCallId)
          .then(() => {
            setLastFinalizedAt(Date.now());
          })
          .catch((err) => {
            setError(extractErrorMessage(err));
          });
      }
    };

    const handleCallStartSuccess = (event) => {
      if (event?.callId) {
        callIdRef.current = event.callId;
        setCallId(event.callId);
      }
    };

    const handleSpeechStart = () => {
      setIsSpeaking(true);
    };

    const handleSpeechEnd = () => {
      setIsSpeaking(false);
    };

    const handleMessage = (message) => {
      if (!message) {
        return;
      }

      if (message.type === "tool-calls") {
        const list = Array.isArray(message.toolCallList)
          ? message.toolCallList
          : Array.isArray(message.toolWithToolCallList)
            ? message.toolWithToolCallList.map((item) => item?.toolCall || item)
            : [];

        const hasTransfer = list.some(
          (tc) => (tc?.function?.name || tc?.name) === "transfer_to_human"
        );

        if (hasTransfer && callIdRef.current) {
          const activeId = callIdRef.current;
          setTimeout(async () => {
            try {
              const callDetail = await fetchCallById(activeId);
              if (callDetail?.handoff) {
                setLiveHandoff(callDetail.handoff);
              }
            } catch {
              // Non-fatal during live call; finalizeCall will still persist it
            }
          }, 800);
        }
        return;
      }

      if (message.type !== "transcript") {
        return;
      }

      if (message.transcriptType && message.transcriptType !== "final") {
        return;
      }

      const text =
        typeof message.transcript === "string" ? message.transcript.trim() : "";
      if (!text) {
        return;
      }

      const role =
        typeof message.role === "string" && message.role.trim()
          ? message.role.trim()
          : "unknown";

      setTranscript((prev) => [...prev, { role, text }]);
    };

    const handleError = (err) => {
      setError(extractErrorMessage(err));
      setIsConnecting(false);
    };

    vapi.on("call-start", handleCallStart);
    vapi.on("call-start-success", handleCallStartSuccess);
    vapi.on("call-end", handleCallEnd);
    vapi.on("speech-start", handleSpeechStart);
    vapi.on("speech-end", handleSpeechEnd);
    vapi.on("message", handleMessage);
    vapi.on("error", handleError);

    return () => {
      vapi.removeListener("call-start", handleCallStart);
      vapi.removeListener("call-start-success", handleCallStartSuccess);
      vapi.removeListener("call-end", handleCallEnd);
      vapi.removeListener("speech-start", handleSpeechStart);
      vapi.removeListener("speech-end", handleSpeechEnd);
      vapi.removeListener("message", handleMessage);
      vapi.removeListener("error", handleError);
    };
  }, []);

  const startCall = useCallback(async () => {
    if (isConnected || isConnecting) {
      return;
    }

    setError(null);
    setLiveHandoff(null);
    setTranscript([]);
    setIsConnecting(true);

    let latestSettings;
    try {
      latestSettings = await fetchSettings();
    } catch (err) {
      setError(
        `Could not load saved settings before starting call: ${extractErrorMessage(err)}`
      );
      setIsConnecting(false);
      return;
    }

    const overrides = buildAssistantOverrides(latestSettings);
    setCallSettings({ ...latestSettings });

    try {
      const call = await startVapiCall(overrides);
      if (call?.id) {
        callIdRef.current = call.id;
        setCallId(call.id);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
      setIsConnecting(false);
    }
  }, [isConnected, isConnecting]);

  const applyLiveSettings = useCallback(
    async (nextSettings) => {
      if (!isConnected || !callSettings) {
        return { mode: "none" };
      }

      const voiceOrSpeedChanged =
        nextSettings.voice !== callSettings.voice ||
        Number(nextSettings.speed) !== Number(callSettings.speed);

      const promptChanged =
        nextSettings.tone !== callSettings.tone ||
        nextSettings.replyLength !== callSettings.replyLength ||
        nextSettings.language !== callSettings.language ||
        (nextSettings.customInstructions || "") !==
          (callSettings.customInstructions || "");

      if (!voiceOrSpeedChanged && !promptChanged) {
        return { mode: "noop" };
      }

      if (!voiceOrSpeedChanged) {
        const { variableValues } = buildAssistantOverrides(nextSettings);
        const content = [
          "UPDATED MANAGER SETTINGS: These settings replace earlier style, length, language, and custom instructions for the rest of this call, and NEVER override Aura Skincare brand policies.",
          `Tone: ${variableValues.tone_instruction}`,
          `Response length: ${variableValues.length_instruction}`,
          `Language: ${variableValues.language_instruction}`,
          `Custom instructions: ${variableValues.custom_instructions}`,
        ].join("\n");

        sendSystemMessage(content);
        setCallSettings({ ...nextSettings });
        return { mode: "add-message" };
      }

      if (!callId) {
        throw new Error("Active call ID is not available yet.");
      }

      await applyCallSettings(callId);
      setCallSettings({ ...nextSettings });
      return { mode: "handoff" };
    },
    [callId, callSettings, isConnected]
  );

  const endCall = useCallback(async () => {
    try {
      await endVapiCall();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, []);

  return {
    isConnected,
    isConnecting,
    isSpeaking,
    transcript,
    error,
    callId,
    callSettings,
    liveHandoff,
    lastFinalizedAt,
    applyLiveSettings,
    startCall,
    endCall,
  };
}

export default useVapi;
