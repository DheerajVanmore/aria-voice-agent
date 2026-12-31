import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  History,
  Loader2,
  MessageSquare,
  PhoneForwarded,
  RefreshCw,
  SlidersHorizontal,
  Wrench,
} from "lucide-react";
import { fetchCallById, fetchCalls } from "../../services/api.js";

const STATUS_BADGE_CLASSES = {
  RESOLVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  HANDED_OFF: "bg-amber-50 text-amber-800 border-amber-200",
  UNRESOLVED: "bg-red-50 text-red-800 border-red-200",
  PENDING: "bg-slate-100 text-slate-700 border-slate-200",
};

function formatDateTime(isoString) {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTimeOnly(isoString) {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function CallHistoryPanel({
  refreshTrigger,
  initialCallId = null,
  onClearInitialCallId,
}) {
  const [calls, setCalls] = useState([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState(null);

  const [selectedCallId, setSelectedCallId] = useState(initialCallId);
  const [selectedCall, setSelectedCall] = useState(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(
    Boolean(initialCallId)
  );
  const [detailError, setDetailError] = useState(null);

  const loadCalls = useCallback(async () => {
    setIsLoadingList(true);
    setListError(null);
    try {
      const data = await fetchCalls();
      setCalls(data);
    } catch (err) {
      setListError(err.message || "Failed to load call history.");
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    fetchCalls()
      .then((data) => {
        if (!active) return;
        setCalls(data);
        setListError(null);
      })
      .catch((err) => {
        if (!active) return;
        setListError(err.message || "Failed to load call history.");
      })
      .finally(() => {
        if (!active) return;
        setIsLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  useEffect(() => {
    if (!initialCallId) return undefined;
    let active = true;

    fetchCallById(initialCallId)
      .then((detail) => {
        if (!active) return;
        setSelectedCall(detail);
        setDetailError(null);
      })
      .catch((err) => {
        if (!active) return;
        setDetailError(err.message || "Failed to load call details.");
      })
      .finally(() => {
        if (!active) return;
        setIsLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [initialCallId]);

  const openCallDetail = async (callIdentifier) => {
    setSelectedCallId(callIdentifier);
    setSelectedCall(null);
    setIsLoadingDetail(true);
    setDetailError(null);

    try {
      const detail = await fetchCallById(callIdentifier);
      setSelectedCall(detail);
    } catch (err) {
      setDetailError(err.message || "Failed to load call details.");
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const closeCallDetail = () => {
    setSelectedCallId(null);
    setSelectedCall(null);
    setDetailError(null);
    if (onClearInitialCallId) {
      onClearInitialCallId();
    }
  };

  if (selectedCallId) {
    return (
      <section className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-slate-900">
        <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={closeCallDetail}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Call History
          </button>

          {selectedCall && (
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-semibold ${
                STATUS_BADGE_CLASSES[selectedCall.resolution_status] ||
                STATUS_BADGE_CLASSES.PENDING
              }`}
            >
              {selectedCall.resolution_status}
            </span>
          )}
        </header>

        <div className="p-6">
          {isLoadingDetail ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading call details...
            </div>
          ) : detailError ? (
            <div
              role="alert"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl border border-red-200 bg-red-50 text-red-900 text-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="h-5 w-5 text-red-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p>{detailError}</p>
              </div>
              <button
                type="button"
                onClick={() => openCallDetail(selectedCallId)}
                className="px-3 py-1.5 rounded-lg border border-red-300 bg-white text-xs font-medium text-red-800 hover:bg-red-100 cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : selectedCall ? (
            <div className="space-y-6">
              {/* Handoff Details */}
              {(selectedCall.handed_off_to_human || selectedCall.handoff) && (
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-950 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <PhoneForwarded
                      className="h-4 w-4 text-amber-700"
                      aria-hidden="true"
                    />
                    <span>Human Handoff Details</span>
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="font-medium text-amber-800">Customer</dt>
                      <dd>
                        {selectedCall.handoff?.customer_name ||
                          selectedCall.customer_name ||
                          "Unverified"}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-amber-800">Order</dt>
                      <dd>
                        {selectedCall.handoff?.order_display ||
                          selectedCall.handoff?.order_id ||
                          selectedCall.order_id ||
                          "None"}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="font-medium text-amber-800">Reason</dt>
                      <dd>{selectedCall.handoff?.reason || "—"}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="font-medium text-amber-800">Summary</dt>
                      <dd>{selectedCall.handoff?.summary || "—"}</dd>
                    </div>
                  </dl>
                </div>
              )}

              {/* Voice Settings & Structured Record */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Structured Call Record
                  </h3>
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Call ID</dt>
                      <dd className="font-semibold text-slate-900">
                        {selectedCall.call_id || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Intent</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedCall.customer_intent}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Order ID</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedCall.order_id || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Verified</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedCall.customer_verified ? "Yes" : "No"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Language</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedCall.language}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Sentiment</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedCall.customer_sentiment}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Started</dt>
                      <dd className="text-slate-800">
                        {formatDateTime(selectedCall.started_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Ended</dt>
                      <dd className="text-slate-800">
                        {formatDateTime(selectedCall.ended_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Handed Off</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedCall.handed_off_to_human ? "Yes" : "No"}
                      </dd>
                    </div>
                    <div className="col-span-2 sm:col-span-3">
                      <dt className="text-slate-500">Summary</dt>
                      <dd className="text-slate-800 mt-0.5 leading-relaxed">
                        {selectedCall.call_summary}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <SlidersHorizontal
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    />
                    <span>Voice Settings</span>
                  </div>
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Speed</dt>
                      <dd className="font-semibold text-slate-900">
                        {selectedCall.voice_settings?.speed ?? "—"}x
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Tone</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedCall.voice_settings?.tone || "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Response Length</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedCall.voice_settings?.reply_length || "—"}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Transcript */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Timestamped Transcript</span>
                </div>

                {!selectedCall.transcripts ||
                selectedCall.transcripts.length === 0 ? (
                  <p className="text-sm text-slate-500 p-4 rounded-xl border border-slate-200 bg-slate-50">
                    No transcript messages recorded for this call.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto p-4 rounded-xl border border-slate-200 bg-slate-50">
                    {selectedCall.transcripts.map((item) => {
                      const isUser = item.speaker === "user";
                      return (
                        <div
                          key={item.id}
                          className={`flex flex-col ${
                            isUser ? "items-end" : "items-start"
                          }`}
                        >
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1 px-1">
                            <span className="font-medium">
                              {isUser ? "Customer" : "Aria"}
                            </span>
                            <span>{formatTimeOnly(item.created_at)}</span>
                            {!isUser && item.response_time_ms !== null && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200">
                                <Clock
                                  className="h-2.5 w-2.5"
                                  aria-hidden="true"
                                />
                                {item.response_time_ms} ms
                              </span>
                            )}
                          </div>
                          <div
                            className={`max-w-[85%] rounded-xl px-3.5 py-2 text-sm ${
                              isUser
                                ? "bg-slate-900 text-white"
                                : "bg-white border border-slate-200 text-slate-800"
                            }`}
                          >
                            {item.message}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Tools Used */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tools Executed</span>
                </div>

                {!selectedCall.tool_logs ||
                selectedCall.tool_logs.length === 0 ? (
                  <p className="text-sm text-slate-500 p-4 rounded-xl border border-slate-200 bg-slate-50">
                    No backend tools were called during this conversation.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedCall.tool_logs.map((log) => (
                      <div
                        key={log.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {log.tool_name}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500">
                              {formatTimeOnly(log.executed_at)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border font-medium ${
                                log.success
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : "bg-red-50 text-red-800 border-red-200"
                              }`}
                            >
                              {log.success ? "Success" : "Failed"}
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <div>
                            <p className="text-slate-500 mb-1">Arguments</p>
                            <pre className="p-2 rounded-lg bg-white border border-slate-200 overflow-x-auto text-[11px] text-slate-800">
                              {JSON.stringify(log.arguments, null, 2)}
                            </pre>
                          </div>
                          <div>
                            <p className="text-slate-500 mb-1">Result</p>
                            <pre className="p-2 rounded-lg bg-white border border-slate-200 overflow-x-auto text-[11px] text-slate-800">
                              {JSON.stringify(log.result, null, 2)}
                            </pre>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-slate-900 text-cyan-400 flex items-center justify-center shrink-0">
            <History className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Call History
            </h2>
            <p className="text-xs text-slate-600">
              Completed Aura Skincare support calls, newest first
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadCalls}
          disabled={isLoadingList}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoadingList ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </header>

      <div className="p-6">
        {isLoadingList ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading call history...
          </div>
        ) : listError ? (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl border border-red-200 bg-red-50 text-red-900 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="h-5 w-5 text-red-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p>{listError}</p>
            </div>
            <button
              type="button"
              onClick={loadCalls}
              className="px-3 py-1.5 rounded-lg border border-red-300 bg-white text-xs font-medium text-red-800 hover:bg-red-100 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : calls.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <p className="text-sm font-medium text-slate-700">
              No call records yet
            </p>
            <p className="text-xs text-slate-500">
              Completed conversations with Aria will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Call ID</th>
                  <th className="py-3 pr-4">Time</th>
                  <th className="py-3 pr-4">Intent</th>
                  <th className="py-3 pr-4">Order</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Language</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {calls.map((call) => (
                  <tr
                    key={call.id}
                    onClick={() => openCallDetail(call.call_id || call.id)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 pr-4 font-semibold text-cyan-700 whitespace-nowrap">
                      {call.call_id || "—"}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">
                      {formatDateTime(call.started_at)}
                    </td>
                    <td className="py-3 pr-4 text-slate-800">
                      {call.customer_intent}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {call.order_id || "—"}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-medium ${
                          STATUS_BADGE_CLASSES[call.resolution_status] ||
                          STATUS_BADGE_CLASSES.PENDING
                        }`}
                      >
                        {call.resolution_status}
                      </span>
                    </td>
                    <td className="py-3 text-slate-700 whitespace-nowrap">
                      {call.language}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default CallHistoryPanel;
