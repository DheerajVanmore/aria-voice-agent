import { useCallback, useEffect, useState } from "react";
import {
  endVapiCall,
  getVapiClient,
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
    };

    const handleSpeechStart = () => {
      setIsSpeaking(true);
    };

    const handleSpeechEnd = () => {
      setIsSpeaking(false);
    };

    const handleMessage = (message) => {
      if (!message || message.type !== "transcript") {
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
    vapi.on("call-end", handleCallEnd);
    vapi.on("speech-start", handleSpeechStart);
    vapi.on("speech-end", handleSpeechEnd);
    vapi.on("message", handleMessage);
    vapi.on("error", handleError);

    return () => {
      vapi.removeListener("call-start", handleCallStart);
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
    setIsConnecting(true);

    try {
      await startVapiCall();
    } catch (err) {
      setError(extractErrorMessage(err));
      setIsConnecting(false);
    }
  }, [isConnected, isConnecting]);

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
    startCall,
    endCall,
  };
}

export default useVapi;
