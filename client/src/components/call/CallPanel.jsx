import { useEffect, useRef } from "react";
import {
  AlertCircle,
  Clock,
  Headset,
  Loader2,
  Mic,
  Phone,
  PhoneForwarded,
  PhoneOff,
  RotateCcw,
  Volume2,
} from "lucide-react";

function getCallStatus({
  isConnected,
  isConnecting,
  isSpeaking,
  isThinking,
  hasEnded,
}) {
  if (isConnecting) {
    return {
      text: "Connecting to Aria...",
      badgeLabel: "Connecting",
      dotClass: "bg-amber-500",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
      Icon: Loader2,
      iconClass: "text-amber-600 animate-spin",
    };
  }

  if (isConnected && isSpeaking) {
    return {
      text: "Aria is speaking",
      badgeLabel: "Speaking",
      dotClass: "bg-cyan-600",
      badgeClass: "bg-cyan-50 text-cyan-800 border-cyan-200",
      Icon: Volume2,
      iconClass: "text-cyan-700",
    };
  }

  if (isConnected && isThinking) {
    return {
      text: "Aria is thinking...",
      badgeLabel: "Thinking",
      dotClass: "bg-indigo-500",
      badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
      Icon: Loader2,
      iconClass: "text-indigo-600 animate-spin",
    };
  }

  if (isConnected) {
    return {
      text: "Listening to you",
      badgeLabel: "Listening",
      dotClass: "bg-emerald-500",
      badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
      Icon: Mic,
      iconClass: "text-emerald-700",
    };
  }

  if (hasEnded) {
    return {
      text: "Call ended",
      badgeLabel: "Ended",
      dotClass: "bg-slate-400",
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
      Icon: PhoneOff,
      iconClass: "text-slate-600",
    };
  }

  return {
    text: "Ready to assist you",
    badgeLabel: "Ready",
    dotClass: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    Icon: Headset,
    iconClass: "text-slate-600",
  };
}

function formatTranscriptTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function CallPanel({
  isConnected,
  isConnecting,
  isSpeaking,
  isThinking,
  hasEnded,
  transcript,
  error,
  liveHandoff,
  startCall,
  endCall,
}) {

  const transcriptContainerRef = useRef(null);

  useEffect(() => {
    const container = transcriptContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [transcript]);

  const status = getCallStatus({
    isConnected,
    isConnecting,
    isSpeaking,
    isThinking,
    hasEnded,
  });
  const StatusIcon = status.Icon;

  return (
    <section className="w-full max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-slate-900">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-700">
            Aura Skincare
          </p>
          <h1 className="text-lg font-semibold text-slate-900">
            AI Customer Support
          </h1>
        </div>

        <div
          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium ${status.badgeClass}`}
          aria-live="polite"
        >
          <span className={`h-2 w-2 rounded-full ${status.dotClass}`} />
          <span>Aria · {status.badgeLabel}</span>
        </div>
      </header>

      {/* Main Call Area */}
      <div className="p-6 space-y-6">
        {/* Assistant Identity & Status */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-slate-900 text-cyan-400 flex items-center justify-center shrink-0">
              <Headset className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Aria</h2>
              <p className="text-sm text-slate-600">
                Your personal skincare support assistant
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 sm:text-right">
            <StatusIcon
              className={`h-4 w-4 shrink-0 ${status.iconClass}`}
              aria-hidden="true"
            />
            <span>{status.text}</span>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl border border-red-200 bg-red-50 text-red-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="h-5 w-5 text-red-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-sm">
                <p className="font-medium">Unable to complete voice request</p>
                <p className="text-red-700 mt-0.5">{error}</p>
              </div>
            </div>

            {!isConnected && (
              <button
                type="button"
                onClick={startCall}
                disabled={isConnecting}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-white text-xs font-medium text-red-800 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed shrink-0 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            )}
          </div>
        )}

        {/* Live Human Handoff Banner */}
        {liveHandoff && (
          <div
            role="status"
            className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-950 space-y-2"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <PhoneForwarded
                className="h-4 w-4 text-amber-700 shrink-0"
                aria-hidden="true"
              />
              <span>Human Handoff Recorded</span>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <div>
                <dt className="text-amber-700 font-medium">Customer</dt>
                <dd className="text-amber-950">
                  {liveHandoff.customer_name || "Unverified"}
                </dd>
              </div>
              <div>
                <dt className="text-amber-700 font-medium">Order</dt>
                <dd className="text-amber-950">
                  {liveHandoff.order_display || liveHandoff.order_id || "None"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-amber-700 font-medium">Reason</dt>
                <dd className="text-amber-950">{liveHandoff.reason}</dd>
              </div>
              {liveHandoff.summary && (
                <div className="sm:col-span-2">
                  <dt className="text-amber-700 font-medium">Summary</dt>
                  <dd className="text-amber-950">{liveHandoff.summary}</dd>
                </div>
              )}
            </dl>
          </div>
        )}

        {/* Primary Call Action */}
        <div className="flex justify-center">
          {isConnected ? (
            <button
              type="button"
              onClick={endCall}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              End Conversation
            </button>
          ) : (
            <button
              type="button"
              onClick={startCall}
              disabled={isConnecting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:bg-cyan-600/60 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {isConnecting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Connecting...
                </>
              ) : (
                <>
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  Start Conversation
                </>
              )}
            </button>
          )}
        </div>

        {/* Live Transcript Preview */}
        <div className="border-t border-slate-200 pt-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Live Transcript
            </h3>
            {transcript.length > 0 && (
              <span className="text-xs text-slate-500">
                {transcript.length}{" "}
                {transcript.length === 1 ? "message" : "messages"}
              </span>
            )}
          </div>

          <div
            ref={transcriptContainerRef}
            className="h-56 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
          >
            {transcript.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center px-4">
                <p className="text-sm text-slate-500">
                  Your conversation transcript will appear here once the call
                  begins.
                </p>
              </div>
            ) : (
              transcript.map((entry, index) => {
                const isCustomer = entry.role === "user";
                const timeStr = formatTranscriptTime(entry.timestamp);
                return (
                  <div
                    key={`${entry.role}-${index}`}
                    className={`flex flex-col ${
                      isCustomer ? "items-end" : "items-start"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1 px-1">
                      <span className="font-medium">
                        {isCustomer ? "You" : "Aria"}
                      </span>
                      {timeStr && <span>{timeStr}</span>}
                      {!isCustomer && entry.responseTimeMs !== null && entry.responseTimeMs !== undefined && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200">
                          <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                          {entry.responseTimeMs} ms
                        </span>
                      )}
                    </div>
                    <div
                      className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        isCustomer
                          ? "bg-slate-900 text-white"
                          : "bg-white border border-slate-200 text-slate-800"
                      }`}
                    >
                      {entry.text}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default CallPanel;
