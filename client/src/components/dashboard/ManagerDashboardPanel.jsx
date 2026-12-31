import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Loader2,
  PhoneCall,
  PhoneForwarded,
  RefreshCw,
} from "lucide-react";
import { fetchCallMetrics } from "../../services/api.js";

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

export function ManagerDashboardPanel({ refreshTrigger, onOpenCallDetail }) {
  const [metrics, setMetrics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadMetrics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchCallMetrics();
      setMetrics(data);
    } catch (err) {
      setError(err.message || "Failed to load manager dashboard.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchCallMetrics()
      .then((data) => {
        if (!active) return;
        setMetrics(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load manager dashboard.");
      })
      .finally(() => {
        if (!active) return;
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  return (
    <section className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-slate-900 text-cyan-400 flex items-center justify-center shrink-0">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Manager Dashboard
            </h2>
            <p className="text-xs text-slate-600">
              Call outcomes, top customer intents, and follow-up queue from saved calls
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadMetrics}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </header>

      <div className="p-6">
        {isLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading manager metrics...
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl border border-red-200 bg-red-50 text-red-900 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="h-5 w-5 text-red-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p>{error}</p>
            </div>
            <button
              type="button"
              onClick={loadMetrics}
              className="px-3 py-1.5 rounded-lg border border-red-300 bg-white text-xs font-medium text-red-800 hover:bg-red-100 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !metrics || metrics.calls_handled === 0 ? (
          <div className="py-12 text-center space-y-1">
            <p className="text-sm font-medium text-slate-700">
              No saved calls yet
            </p>
            <p className="text-xs text-slate-500">
              Metrics will appear here after your first completed support call.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Calls Handled</span>
                  <PhoneCall className="h-4 w-4 text-cyan-700" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {metrics.calls_handled}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {metrics.finished_calls} finished calls
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Resolved Share</span>
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {metrics.resolved_share}%
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {metrics.resolved_count} of {metrics.finished_calls} finished
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Handed Off</span>
                  <PhoneForwarded
                    className="h-4 w-4 text-amber-600"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {metrics.handed_off_count}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {metrics.unresolved_count} unresolved
                </p>
              </div>
            </div>

            {/* Top Reasons & Follow-up Queue */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Top Reasons (Intent Counts)
                </h3>
                <ul className="divide-y divide-slate-200 text-sm">
                  {metrics.top_reasons.map((item) => (
                    <li
                      key={item.intent}
                      className="py-2 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-slate-800">
                        {item.intent}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700">
                        {item.count}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Calls Needing Follow-Up ({metrics.follow_up_calls.length})
                  </h3>
                </div>

                {metrics.follow_up_calls.length === 0 ? (
                  <p className="text-sm text-slate-500 p-4 rounded-xl border border-slate-200 bg-slate-50">
                    No unresolved or handed-off calls require follow-up.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {metrics.follow_up_calls.map((call) => (
                      <button
                        key={call.id}
                        type="button"
                        onClick={() =>
                          onOpenCallDetail?.(call.call_id || call.id)
                        }
                        className="w-full text-left p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-cyan-700">
                              {call.call_id || "—"}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                                call.resolution_status === "HANDED_OFF"
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : "bg-red-50 text-red-800 border-red-200"
                              }`}
                            >
                              {call.resolution_status}
                            </span>
                            {call.order_id && (
                              <span className="font-mono text-xs text-slate-600">
                                {call.order_id}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-xs text-slate-500">
                            <span>{formatDateTime(call.started_at)}</span>
                            <ChevronRight
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          </div>
                        </div>

                        <p className="text-xs text-slate-800">
                          <span className="font-medium text-slate-600">
                            Reason:{" "}
                          </span>
                          {call.reason}
                        </p>
                        <p className="text-xs text-slate-700 line-clamp-2">
                          <span className="font-medium text-slate-600">
                            Summary:{" "}
                          </span>
                          {call.summary}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default ManagerDashboardPanel;
