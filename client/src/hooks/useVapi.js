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

const CALL_START_TIMEOUT_MS = 15000;

function extractErrorMessage(err) {
  if (!err) {
    return "An unexpected voice call error occurred.";
  }

  const raw =
    typeof err === "string"
      ? err
      : err instanceof Error
        ? err.message
        : typeof err === "object"
          ? err.message ||
            err.errorMsg ||
            (typeof err.error === "string"
              ? err.error
              : err.error?.message) ||
            ""
          : "";

  const name = typeof err === "object" && err !== null ? err.name || "" : "";
  const combined = `${name} ${raw}`.toLowerCase();

  if (
    combined.includes("notallowederror") ||
    combined.includes("permissiondeniederror") ||
    combined.includes("permission denied") ||
    combined.includes("microphone permission")
  ) {
    return "Microphone access was blocked. Please allow microphone permission in your browser settings and try again.";
  }

  if (
    combined.includes("notfounderror") ||
    combined.includes("devicesnotfounderror") ||
    combined.includes("requested device not found") ||
    combined.includes("no microphone")
  ) {
    return "No microphone was detected. Please connect a microphone and try again.";
  }

  if (
    combined.includes("network error") ||
    combined.includes("err_network") ||
    combined.includes("backend server is unreachable")
  ) {
    return "Backend server is unreachable. Please ensure the ARIA server is running and try again.";
  }

  if (typeof raw === "string" && raw.trim()) {
    return raw.trim();
  }

  return "An unexpected voice call error occurred.";
}

export function useVapi() {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [transcript, setTranscript] = useState([]);
  const [callId, setCallId] = useState(null);
  const [callSettings, setCallSettings] = useState(null);
  const [liveHandoff, setLiveHandoff] = useState(null);
  const [lastFinalizedAt, setLastFinalizedAt] = useState(null);
  const [ordersRefreshTrigger, setOrdersRefreshTrigger] = useState(0);
  const callIdRef = useRef(null);
  const startTimeoutRef = useRef(null);
  const lastUserSpeechEndAtRef = useRef(null);
  const pendingResponseTimeMsRef = useRef(null);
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

    const clearStartTimeout = () => {
      if (startTimeoutRef.current) {
        clearTimeout(startTimeoutRef.current);
        startTimeoutRef.current = null;
      }
    };

    const handleCallStart = () => {
      clearStartTimeout();
      setIsConnected(true);
      setIsConnecting(false);
      setIsThinking(false);
      setHasEnded(false);
      setError(null);
      lastUserSpeechEndAtRef.current = null;
      pendingResponseTimeMsRef.current = null;
    };

    const handleCallEnd = () => {
      clearStartTimeout();
      setIsConnected(false);
      setIsConnecting(false);
      setIsSpeaking(false);
      setIsThinking(false);
      setHasEnded(true);
      lastUserSpeechEndAtRef.current = null;
      pendingResponseTimeMsRef.current = null;

      const endedCallId = callIdRef.current;
      callIdRef.current = null;
      setCallId(null);

      setOrdersRefreshTrigger((prev) => prev + 1);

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
      setIsThinking(false);
      if (lastUserSpeechEndAtRef.current !== null) {
        const diff = Date.now() - lastUserSpeechEndAtRef.current;
        if (diff >= 0 && diff < 120000) {
          pendingResponseTimeMsRef.current = diff;
        }
        lastUserSpeechEndAtRef.current = null;
      }
    };

    const handleSpeechEnd = () => {
      setIsSpeaking(false);
    };

    const handleMessage = (message) => {
      if (!message) {
        return;
      }

      if (message.type === "speech-update") {
        if (message.role === "user" && message.status === "stopped") {
          lastUserSpeechEndAtRef.current = Date.now();
          setIsThinking(true);
        }
        return;
      }

      if (message.type === "tool-calls") {
        setIsThinking(true);
        setTimeout(() => {
          setOrdersRefreshTrigger((prev) => prev + 1);
        }, 800);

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

      const now = Date.now();
      const timestamp = new Date(now).toISOString();
      const eventKey =
        message.id ||
        (message.timestamp ? `${role}:${message.timestamp}:${text}` : null);
      let responseTimeMs = null;

      if (role === "user") {
        if (lastUserSpeechEndAtRef.current === null) {
          lastUserSpeechEndAtRef.current = now;
        }
        setIsThinking(true);
      } else if (role === "assistant") {
        setIsThinking(false);
        if (pendingResponseTimeMsRef.current !== null) {
          responseTimeMs = pendingResponseTimeMsRef.current;
          pendingResponseTimeMsRef.current = null;
        } else if (lastUserSpeechEndAtRef.current !== null) {
          const diff = now - lastUserSpeechEndAtRef.current;
          if (diff >= 0 && diff < 120000) {
            responseTimeMs = diff;
          }
          lastUserSpeechEndAtRef.current = null;
        }
      }

      setTranscript((prev) => {
        const last = prev[prev.length - 1];
        if (last) {
          if (eventKey && last.eventKey === eventKey) {
            return prev;
          }
          if (
            !eventKey &&
            last.role === role &&
            last.text === text &&
            now - last.receivedAt < 250
          ) {
            return prev;
          }
        }
        return [
          ...prev,
          {
            role,
            text,
            timestamp,
            responseTimeMs,
            eventKey,
            receivedAt: now,
          },
        ];
      });
    };

    const handleError = (err) => {
      clearStartTimeout();
      setError(extractErrorMessage(err));
      setIsConnecting(false);
      setIsThinking(false);
    };

    vapi.on("call-start", handleCallStart);
    vapi.on("call-start-success", handleCallStartSuccess);
    vapi.on("call-end", handleCallEnd);
    vapi.on("speech-start", handleSpeechStart);
    vapi.on("speech-end", handleSpeechEnd);
    vapi.on("message", handleMessage);
    vapi.on("error", handleError);

    return () => {
      clearStartTimeout();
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
    setHasEnded(false);
    setIsThinking(false);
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

    if (startTimeoutRef.current) {
      clearTimeout(startTimeoutRef.current);
    }
    startTimeoutRef.current = setTimeout(() => {
      startTimeoutRef.current = null;
      setIsConnecting(false);
      setError(
        "Call start timed out while connecting to Aria. Please check your connection and try again."
      );
      endVapiCall().catch(() => {});
    }, CALL_START_TIMEOUT_MS);

    try {
      const call = await startVapiCall(overrides);
      if (call?.id) {
        callIdRef.current = call.id;
        setCallId(call.id);
      }
    } catch (err) {
      if (startTimeoutRef.current) {
        clearTimeout(startTimeoutRef.current);
        startTimeoutRef.current = null;
      }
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
    isThinking,
    hasEnded,
    transcript,
    error,
    callId,
    callSettings,
    liveHandoff,
    lastFinalizedAt,
    ordersRefreshTrigger,
    applyLiveSettings,
    startCall,
    endCall,
  };
}

export default useVapi;
