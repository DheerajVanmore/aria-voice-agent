import CallPanel from "./components/call/CallPanel.jsx";
import SettingsPanel from "./components/settings/SettingsPanel.jsx";
import { useVapi } from "./hooks/useVapi.js";

function App() {
  const {
    isConnected,
    isConnecting,
    isSpeaking,
    transcript,
    error,
    applyLiveSettings,
    startCall,
    endCall,
  } = useVapi();

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <CallPanel
            isConnected={isConnected}
            isConnecting={isConnecting}
            isSpeaking={isSpeaking}
            transcript={transcript}
            error={error}
            startCall={startCall}
            endCall={endCall}
          />
        </div>
        <div className="lg:col-span-5">
          <SettingsPanel
            isCallActive={isConnected}
            applyLiveSettings={applyLiveSettings}
          />
        </div>
      </div>
    </main>
  );
}

export default App;
