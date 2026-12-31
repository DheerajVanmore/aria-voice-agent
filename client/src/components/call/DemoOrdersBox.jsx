import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { fetchOrders, resetDemoOrders } from "../../services/api.js";

const ORDER_STATUS_CLASSES = {
  Processing: "bg-amber-50 text-amber-800 border-amber-200",
  Shipped: "bg-blue-50 text-blue-800 border-blue-200",
  "Out for Delivery": "bg-cyan-50 text-cyan-800 border-cyan-200",
  Delivered: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Cancelled: "bg-red-50 text-red-800 border-red-200",
};

export function DemoOrdersBox({ refreshTrigger }) {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isResetting, setIsResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState(null);

  const loadOrders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchOrders();
      setOrders(data);
    } catch (err) {
      setError(err.message || "Failed to load demo orders.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchOrders()
      .then((data) => {
        if (!active) return;
        setOrders(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load demo orders.");
      })
      .finally(() => {
        if (!active) return;
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  const handleConfirmReset = async () => {
    setIsResetting(true);
    setError(null);
    try {
      const resetData = await resetDemoOrders();
      setOrders(resetData);
      setConfirmReset(false);
    } catch (err) {
      setError(err.message || "Failed to reset demo orders.");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <section className="w-full max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
        <div className="flex items-center gap-2.5">
          <Package className="h-4 w-4 text-cyan-700" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Demo Test Orders
            </h2>
            <p className="text-xs text-slate-500">
              Use these order IDs &amp; phone digits while testing Aria
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOrders}
            disabled={isLoading || isResetting}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={isResetting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-medium text-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset demo data
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={isResetting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
              >
                {isResetting && (
                  <Loader2
                    className="h-3 w-3 animate-spin"
                    aria-hidden="true"
                  />
                )}
                Confirm reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                disabled={isResetting}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="p-4 sm:p-6">
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-2 p-3 rounded-xl border border-red-200 bg-red-50 text-red-900 text-xs"
          >
            <div className="flex items-center gap-2">
              <AlertCircle
                className="h-4 w-4 text-red-600 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadOrders}
              className="px-2.5 py-1 rounded border border-red-300 bg-white text-red-800 font-medium cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {isLoading && orders.length === 0 ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading demo orders...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Last 4</th>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.order_id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {order.order_id}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-cyan-800 whitespace-nowrap">
                      {order.phone_last4}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      {order.product_name}
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                          ORDER_STATUS_CLASSES[order.status] ||
                          "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {order.status}
                      </span>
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

export default DemoOrdersBox;
