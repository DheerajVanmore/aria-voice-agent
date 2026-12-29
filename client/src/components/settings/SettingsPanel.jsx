import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Square,
} from "lucide-react";
import {
  fetchSettings,
  resetSettings,
  updateSettings,
} from "../../services/api.js";

const INITIAL_FORM_VALUES = {
  speed: 1.0,
  tone: "Friendly",
  voice: "EXAVITQu4vr4xnSDxMaL",
  language: "Auto",
  replyLength: "Short",
  customInstructions: "",
};

const TONE_OPTIONS = ["Friendly", "Formal", "Empathetic"];
const VOICE_OPTIONS = [
  {
    value: "EXAVITQu4vr4xnSDxMaL",
    label: "Sarah",
    previewUrl: "/voice-previews/sarah.mp3",
  },
  {
    value: "XrExE9yKIg1WjnnlVkGX",
    label: "Matilda",
    previewUrl: "/voice-previews/matilda.mp3",
  },
];
const LANGUAGE_OPTIONS = ["Auto", "English", "Hindi", "Hinglish"];
const REPLY_LENGTH_OPTIONS = ["Short", "Detailed"];
const MAX_CUSTOM_INSTRUCTIONS_LENGTH = 1000;

export function SettingsPanel({ isCallActive = false, applyLiveSettings }) {
  const [formValues, setFormValues] = useState(INITIAL_FORM_VALUES);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [previewingVoice, setPreviewingVoice] = useState(null);
  const previewAudioRef = useRef(null);

  const stopPreview = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPreviewingVoice(null);
  }, []);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const handleTogglePreview = (voiceOption) => {
    if (previewingVoice === voiceOption.value) {
      stopPreview();
      return;
    }

    stopPreview();
    setActionError(null);

    const audio = new Audio(voiceOption.previewUrl);
    previewAudioRef.current = audio;
    setPreviewingVoice(voiceOption.value);

    audio.addEventListener("ended", () => {
      setPreviewingVoice(null);
      previewAudioRef.current = null;
    });

    audio.addEventListener("error", () => {
      setPreviewingVoice(null);
      previewAudioRef.current = null;
      setActionError(`Voice preview unavailable for ${voiceOption.label}.`);
    });

    audio.play().catch(() => {
      setPreviewingVoice(null);
      previewAudioRef.current = null;
      setActionError(`Unable to play preview for ${voiceOption.label}.`);
    });
  };

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    setActionError(null);

    try {
      const loaded = await fetchSettings();
      setFormValues(loaded);
    } catch (err) {
      setLoadError(err.message || "Failed to load voice settings.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    fetchSettings()
      .then((loaded) => {
        if (!active) return;
        setFormValues(loaded);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err.message || "Failed to load voice settings.");
      })
      .finally(() => {
        if (!active) return;
        setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleFieldChange = (field, value) => {
    setFormValues((prev) => ({
      ...prev,
      [field]: value,
    }));
    if (successMessage) {
      setSuccessMessage(null);
    }
    if (actionError) {
      setActionError(null);
    }
  };

  const applyAfterSaveOrReset = async (savedValues, defaultMessage) => {
    if (!isCallActive || !applyLiveSettings) {
      setSuccessMessage(defaultMessage);
      return;
    }

    setSuccessMessage("Applying...");
    try {
      await applyLiveSettings(savedValues);
      setSuccessMessage("Applies from Aria's next reply");
    } catch {
      setSuccessMessage("Saved. Applies from next call.");
    }
  };

  const handleReset = async () => {
    if (isLoading || isSaving) {
      return;
    }

    setIsSaving(true);
    setActionError(null);
    setSuccessMessage(null);

    try {
      const resetValues = await resetSettings();
      setFormValues(resetValues);
      setLoadError(null);
      await applyAfterSaveOrReset(
        resetValues,
        "Settings reset to defaults. Applies from next call."
      );
    } catch (err) {
      setActionError(err.message || "Failed to reset voice settings.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isLoading || isSaving || loadError) {
      return;
    }

    setIsSaving(true);
    setActionError(null);
    setSuccessMessage(null);

    try {
      const saved = await updateSettings(formValues);
      setFormValues(saved);
      await applyAfterSaveOrReset(
        saved,
        "Settings saved. Applies from next call."
      );
    } catch (err) {
      setActionError(err.message || "Failed to save voice settings.");
    } finally {
      setIsSaving(false);
    }
  };

  const isBusy = isLoading || isSaving;

  return (
    <section className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-slate-900">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-slate-900 text-cyan-400 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Voice Configuration
            </h2>
            <p className="text-xs text-slate-600">
              Customize Aria&apos;s delivery and response preferences
            </p>
          </div>
        </div>

        {isLoading ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Loading...
          </span>
        ) : (
          <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200">
            {isCallActive
              ? "Live call · Changes apply mid-call"
              : "Applies from next call"}
          </span>
        )}
      </header>

      <form onSubmit={handleSubmit} className="p-6 space-y-5">
        {/* Load Error Banner */}
        {loadError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-900 text-xs"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="h-4 w-4 text-red-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Unable to load saved settings</p>
                <p className="text-red-700 mt-0.5">{loadError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadSettings}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-white text-xs font-medium text-red-800 hover:bg-red-100 disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {/* Speaking Speed */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="setting-speed"
              className="text-sm font-medium text-slate-800"
            >
              Speaking speed
            </label>
            <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-800 border border-cyan-200">
              {Number(formValues.speed).toFixed(1)}x
            </span>
          </div>
          <input
            id="setting-speed"
            type="range"
            min="0.7"
            max="1.2"
            step="0.1"
            disabled={isBusy}
            value={formValues.speed}
            onChange={(e) =>
              handleFieldChange("speed", parseFloat(e.target.value))
            }
            className="w-full accent-cyan-600 cursor-pointer disabled:opacity-60"
          />
          <div className="flex justify-between text-[11px] text-slate-500 mt-1">
            <span>0.7x (Slower)</span>
            <span>1.0x (Default)</span>
            <span>1.2x (Faster)</span>
          </div>
        </div>

        {/* Tone & Voice */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="setting-tone"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Tone
            </label>
            <select
              id="setting-tone"
              disabled={isBusy}
              value={formValues.tone}
              onChange={(e) => handleFieldChange("tone", e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {TONE_OPTIONS.map((tone) => (
                <option key={tone} value={tone}>
                  {tone}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Sets Aria&apos;s conversational style.
            </p>
          </div>

          <div>
            <label
              htmlFor="setting-voice"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Voice
            </label>
            <select
              id="setting-voice"
              disabled={isBusy}
              value={formValues.voice}
              onChange={(e) => handleFieldChange("voice", e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {VOICE_OPTIONS.map((voiceOption) => (
                <option key={voiceOption.value} value={voiceOption.value}>
                  {voiceOption.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Select Aria&apos;s Vapi voice.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {VOICE_OPTIONS.map((voiceOption) => {
                const isPlaying = previewingVoice === voiceOption.value;
                return (
                  <button
                    key={voiceOption.value}
                    type="button"
                    onClick={() => handleTogglePreview(voiceOption)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                  >
                    {isPlaying ? (
                      <Square className="h-3 w-3 text-cyan-700" aria-hidden="true" />
                    ) : (
                      <Play className="h-3 w-3 text-cyan-700" aria-hidden="true" />
                    )}
                    <span>
                      {isPlaying ? "Stop" : "Preview"} {voiceOption.label.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Language & Response Length */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="setting-language"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Language
            </label>
            <select
              id="setting-language"
              disabled={isBusy}
              value={formValues.language}
              onChange={(e) => handleFieldChange("language", e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {LANGUAGE_OPTIONS.map((language) => (
                <option key={language} value={language}>
                  {language}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Preferred language for customer replies.
            </p>
          </div>

          <div>
            <label
              htmlFor="setting-reply-length"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Response length
            </label>
            <select
              id="setting-reply-length"
              disabled={isBusy}
              value={formValues.replyLength}
              onChange={(e) => handleFieldChange("replyLength", e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {REPLY_LENGTH_OPTIONS.map((lengthOption) => (
                <option key={lengthOption} value={lengthOption}>
                  {lengthOption}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Controls conciseness of spoken answers.
            </p>
          </div>
        </div>

        {/* Custom Instructions */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="setting-custom-instructions"
              className="block text-sm font-medium text-slate-800"
            >
              Custom instructions{" "}
              <span className="text-xs font-normal text-slate-500">
                (Optional)
              </span>
            </label>
            <span className="text-xs tabular-nums text-slate-500">
              {formValues.customInstructions.length}/
              {MAX_CUSTOM_INSTRUCTIONS_LENGTH}
            </span>
          </div>
          <textarea
            id="setting-custom-instructions"
            rows={3}
            maxLength={MAX_CUSTOM_INSTRUCTIONS_LENGTH}
            disabled={isBusy}
            value={formValues.customInstructions}
            onChange={(e) =>
              handleFieldChange("customInstructions", e.target.value)
            }
            placeholder="Customize Aria's response behaviour, e.g. skincare policy reminders or escalation notes..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 resize-y disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>

        {/* Action Error */}
        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-xl border border-red-200 bg-red-50 text-red-900 text-xs"
          >
            <AlertCircle
              className="h-4 w-4 text-red-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p>{actionError}</p>
          </div>
        )}

        {/* Success Banner */}
        {successMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs"
          >
            <CheckCircle2
              className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="font-medium">{successMessage}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={handleReset}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 text-sm font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset to Defaults
          </button>

          <button
            type="submit"
            disabled={isBusy || Boolean(loadError)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-900/50 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                Save Settings
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}

export default SettingsPanel;
