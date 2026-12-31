import { useEffect, useState } from "react";
import { BarChart3, History, Phone } from "lucide-react";
import CallPanel from "./components/call/CallPanel.jsx";
import DemoOrdersBox from "./components/call/DemoOrdersBox.jsx";
import CallHistoryPanel from "./components/dashboard/CallHistoryPanel.jsx";
import ManagerDashboardPanel from "./components/dashboard/ManagerDashboardPanel.jsx";
import SettingsPanel from "./components/settings/SettingsPanel.jsx";
import { useVapi } from "./hooks/useVapi.js";

function getInitialTab() {
  if (window.location.hash === "#history") return "history";
  if (window.location.hash === "#dashboard") return "dashboard";
  return "call";
}

function App() {
  const [activeTab, setActiveTab] = useState(getInitialTab);
  const [historyCallId, setHistoryCallId] = useState(null);

  const {
    isConnected,
    isConnecting,
    isSpeaking,
    isThinking,
    hasEnded,
    transcript,
    error,
    liveHandoff,
    lastFinalizedAt,
    ordersRefreshTrigger,
    applyLiveSettings,
    startCall,
    endCall,
  } = useVapi();

  useEffect(() => {
    const hashMap = {
      call: "#call",
      history: "#history",
      dashboard: "#dashboard",
    };
    window.location.hash = hashMap[activeTab] || "#call";
  }, [activeTab]);

  const handleOpenCallDetail = (callId) => {
    setHistoryCallId(callId);
    setActiveTab("history");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-700">
              Aura Skincare
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-sm font-semibold text-slate-900">ARIA</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("call")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "call"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              Live Support
              {isConnected && (
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "history"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Call History
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "dashboard"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Manager Dashboard
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div
          className={
            activeTab === "call"
              ? "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
              : "hidden"
          }
        >
          <div className="lg:col-span-7 space-y-6">
            <CallPanel
              isConnected={isConnected}
              isConnecting={isConnecting}
              isSpeaking={isSpeaking}
              isThinking={isThinking}
              hasEnded={hasEnded}
              transcript={transcript}
              error={error}
              liveHandoff={liveHandoff}
              startCall={startCall}
              endCall={endCall}
            />
            <DemoOrdersBox refreshTrigger={ordersRefreshTrigger} />
          </div>
          <div className="lg:col-span-5">
            <SettingsPanel
              isCallActive={isConnected}
              applyLiveSettings={applyLiveSettings}
            />
          </div>
        </div>

        {activeTab === "history" && (
          <CallHistoryPanel
            key={historyCallId || "list"}
            refreshTrigger={lastFinalizedAt}
            initialCallId={historyCallId}
            onClearInitialCallId={() => setHistoryCallId(null)}
          />
        )}

        {activeTab === "dashboard" && (
          <ManagerDashboardPanel
            refreshTrigger={lastFinalizedAt}
            onOpenCallDetail={handleOpenCallDetail}
          />
        )}
      </main>
    </div>
  );
}

export default App;
