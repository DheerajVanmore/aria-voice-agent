import { loadSavedSettings } from "./settings.controller.js";

const VAPI_API_BASE = "https://api.vapi.ai";
const ELEVENLABS_MODEL = "eleven_flash_v2_5";

const TONE_INSTRUCTIONS = {
  Friendly: "Use a casual, warm, and cheerful tone.",
  Formal: "Use a polite, professional tone with no slang or casual expressions.",
  Empathetic:
    "Acknowledge the customer's concern empathetically before answering their question.",
};

const LENGTH_INSTRUCTIONS = {
  Short: "Keep your response concise in 1-2 sentences.",
  Detailed:
    "Provide a detailed response that includes the relevant policy and clear next step.",
};

const LANGUAGE_INSTRUCTIONS = {
  Auto: "Automatically match the customer's language.",
  English: "Reply in English.",
  Hindi: "Reply in Hindi.",
  Hinglish: "Reply in Hinglish (a natural mix of Hindi and English).",
};

const ASSISTANT_METADATA_KEYS = new Set([
  "id",
  "orgId",
  "createdAt",
  "updatedAt",
  "isServerUrlSecretSet",
]);

function resolvePromptPlaceholders(text, variables) {
  if (typeof text !== "string") {
    return text;
  }

  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    const value = variables[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
    return "None";
  });
}

export function buildHandoffPayload(assistant, settings) {
  const variables = {
    tone_instruction:
      TONE_INSTRUCTIONS[settings.tone] || TONE_INSTRUCTIONS.Friendly,
    length_instruction:
      LENGTH_INSTRUCTIONS[settings.reply_length] || LENGTH_INSTRUCTIONS.Short,
    language_instruction:
      LANGUAGE_INSTRUCTIONS[settings.language] || LANGUAGE_INSTRUCTIONS.Auto,
    custom_instructions:
      typeof settings.custom_instructions === "string" &&
      settings.custom_instructions.trim()
        ? settings.custom_instructions.trim()
        : "None",
  };

  const inlineAssistant = {};
  for (const [key, value] of Object.entries(assistant || {})) {
    if (!ASSISTANT_METADATA_KEYS.has(key) && value !== undefined) {
      inlineAssistant[key] = value;
    }
  }

  if (inlineAssistant.model && Array.isArray(inlineAssistant.model.messages)) {
    inlineAssistant.model = {
      ...inlineAssistant.model,
      messages: inlineAssistant.model.messages.map((msg) => ({
        ...msg,
        content: resolvePromptPlaceholders(msg.content, variables),
      })),
    };
  }

  inlineAssistant.voice = {
    provider: "11labs",
    voiceId: settings.voice,
    model: ELEVENLABS_MODEL,
    speed: Number(settings.speed),
  };

  inlineAssistant.firstMessage = "";
  inlineAssistant.firstMessageMode = "assistant-waits-for-user";

  return {
    type: "handoff",
    destination: {
      type: "assistant",
      inline: inlineAssistant,
      contextEngineeringPlan: {
        type: "all",
      },
    },
  };
}

async function fetchVapiJson(url, vapiPrivateKey) {
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${vapiPrivateKey}`,
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(
      data?.message || `Vapi request failed with status ${response.status}`
    );
    err.statusCode = response.status;
    throw err;
  }

  return data;
}

/**
 * POST /api/calls/:callId/apply-settings
 * Fetches the active call and assistant from Vapi, loads saved settings from Supabase,
 * and issues a Live Call Control handoff to apply new voice/speed mid-call.
 */
export async function applySettingsToCall(req, res) {
  const { callId } = req.params;
  if (!callId || !/^[a-zA-Z0-9_-]+$/.test(callId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid callId",
    });
  }

  const vapiPrivateKey =
    process.env.VAPI_PRIVATE_KEY || process.env.VAPI_API_KEY;
  if (!vapiPrivateKey) {
    console.error("[Calls Apply Settings] Missing VAPI_PRIVATE_KEY");
    return res.status(500).json({
      success: false,
      message: "Server Vapi private key is not configured",
    });
  }

  try {
    const call = await fetchVapiJson(
      `${VAPI_API_BASE}/call/${encodeURIComponent(callId)}`,
      vapiPrivateKey
    );

    const controlUrl = call?.monitor?.controlUrl;
    if (call?.status !== "in-progress" || typeof controlUrl !== "string") {
      return res.status(409).json({
        success: false,
        message: "Call is not in progress or controlUrl is unavailable",
      });
    }

    let parsedControlUrl;
    try {
      parsedControlUrl = new URL(controlUrl);
    } catch {
      return res.status(502).json({
        success: false,
        message: "Invalid controlUrl returned by Vapi",
      });
    }

    if (parsedControlUrl.protocol !== "https:") {
      return res.status(502).json({
        success: false,
        message: "Unsupported controlUrl protocol",
      });
    }

    const settings = await loadSavedSettings();

    const assistant = call.assistantId
      ? await fetchVapiJson(
          `${VAPI_API_BASE}/assistant/${encodeURIComponent(call.assistantId)}`,
          vapiPrivateKey
        )
      : call.assistant;

    if (!assistant || typeof assistant !== "object") {
      return res.status(502).json({
        success: false,
        message: "Unable to load assistant configuration for active call",
      });
    }

    const handoffPayload = buildHandoffPayload(assistant, settings);

    const controlResponse = await fetch(parsedControlUrl.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(handoffPayload),
    });

    const controlBody = await controlResponse.text();
    if (!controlResponse.ok) {
      console.error(
        `[Calls Apply Settings] Vapi handoff failed (${controlResponse.status}):`,
        controlBody
      );
      return res.status(502).json({
        success: false,
        message: controlBody || `Vapi handoff failed (${controlResponse.status})`,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Applied settings to active call",
    });
  } catch (err) {
    console.error("[Calls Apply Settings Error]", err.message);
    return res.status(502).json({
      success: false,
      message: err.message || "Failed to apply settings to active call",
    });
  }
}
