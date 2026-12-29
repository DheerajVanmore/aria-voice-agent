import { z } from "zod";
import supabase from "../config/supabase.js";

const SETTINGS_COLUMNS =
  "speed, tone, voice, language, reply_length, custom_instructions, updated_at";

export const DEFAULT_AGENT_SETTINGS = Object.freeze({
  speed: 1.0,
  tone: "Friendly",
  voice: "EXAVITQu4vr4xnSDxMaL",
  language: "Auto",
  reply_length: "Short",
  custom_instructions: "",
});

const LEGACY_VOICE_MAP = {
  voice_1: "EXAVITQu4vr4xnSDxMaL",
  voice_2: "XrExE9yKIg1WjnnlVkGX",
};

const settingsPayloadSchema = z.strictObject({
  speed: z
    .number({ error: "speed must be a number between 0.7 and 1.2" })
    .min(0.7, "speed must be at least 0.7")
    .max(1.2, "speed must be at most 1.2"),
  tone: z.enum(["Friendly", "Formal", "Empathetic"], {
    error: "tone must be one of: Friendly, Formal, Empathetic",
  }),
  voice: z.enum(["EXAVITQu4vr4xnSDxMaL", "XrExE9yKIg1WjnnlVkGX"], {
    error:
      "voice must be a verified ElevenLabs voiceId (EXAVITQu4vr4xnSDxMaL or XrExE9yKIg1WjnnlVkGX)",
  }),
  language: z.enum(["Auto", "English", "Hindi", "Hinglish"], {
    error: "language must be one of: Auto, English, Hindi, Hinglish",
  }),
  reply_length: z.enum(["Short", "Detailed"], {
    error: "reply_length must be one of: Short, Detailed",
  }),
  custom_instructions: z
    .string({ error: "custom_instructions must be a string" })
    .max(1000, "custom_instructions must be at most 1000 characters"),
});

export function formatSettingsRow(row) {
  const clampedSpeed = Math.min(1.2, Math.max(0.7, Number(row.speed) || 1.0));
  const normalizedVoice = LEGACY_VOICE_MAP[row.voice] || row.voice;

  return {
    speed: Number(clampedSpeed.toFixed(1)),
    tone: row.tone,
    voice: normalizedVoice,
    language: row.language,
    reply_length: row.reply_length,
    custom_instructions: row.custom_instructions ?? "",
    ...(row.updated_at ? { updated_at: row.updated_at } : {}),
  };
}

export async function loadSavedSettings() {
  const { data, error } = await supabase
    .from("agent_settings")
    .select(SETTINGS_COLUMNS)
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? formatSettingsRow(data) : { ...DEFAULT_AGENT_SETTINGS };
}

function formatZodError(zodError) {
  return zodError.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    })
    .join("; ");
}

/**
 * GET /api/settings
 * Returns the single global settings row (id = 1), or defaults if none exists.
 */
export async function getSettings(req, res) {
  try {
    const { data, error } = await supabase
      .from("agent_settings")
      .select(SETTINGS_COLUMNS)
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("[Settings GET Error]", error);
      return res.status(500).json({
        success: false,
        message: "Failed to load settings",
      });
    }

    return res.status(200).json({
      success: true,
      settings: data
        ? formatSettingsRow(data)
        : { ...DEFAULT_AGENT_SETTINGS },
    });
  } catch (err) {
    console.error("[Settings GET Exception]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load settings",
    });
  }
}

/**
 * PUT /api/settings
 * Validates input and updates (or inserts) the global settings row (id = 1).
 */
export async function updateSettings(req, res) {
  const parsed = settingsPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: formatZodError(parsed.error),
    });
  }

  const payload = {
    id: 1,
    ...parsed.data,
    speed: Number(parsed.data.speed.toFixed(1)),
    updated_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from("agent_settings")
      .upsert(payload, { onConflict: "id" })
      .select(SETTINGS_COLUMNS)
      .single();

    if (error) {
      console.error("[Settings PUT Error]", error);
      return res.status(500).json({
        success: false,
        message: "Failed to save settings",
      });
    }

    return res.status(200).json({
      success: true,
      settings: formatSettingsRow(data),
    });
  } catch (err) {
    console.error("[Settings PUT Exception]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to save settings",
    });
  }
}

/**
 * POST /api/settings/reset
 * Resets the global settings row (id = 1) to server defaults and returns it.
 */
export async function resetSettings(req, res) {
  const payload = {
    id: 1,
    ...DEFAULT_AGENT_SETTINGS,
    updated_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from("agent_settings")
      .upsert(payload, { onConflict: "id" })
      .select(SETTINGS_COLUMNS)
      .single();

    if (error) {
      console.error("[Settings RESET Error]", error);
      return res.status(500).json({
        success: false,
        message: "Failed to reset settings",
      });
    }

    return res.status(200).json({
      success: true,
      settings: formatSettingsRow(data),
    });
  } catch (err) {
    console.error("[Settings RESET Exception]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to reset settings",
    });
  }
}
