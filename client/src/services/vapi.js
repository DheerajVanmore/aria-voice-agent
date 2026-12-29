import VapiImport from "@vapi-ai/web";

const Vapi =
  typeof VapiImport === "function" ? VapiImport : VapiImport?.default;

const VAPI_PUBLIC_KEY = import.meta.env?.VITE_VAPI_PUBLIC_KEY?.trim() || "";
const VAPI_ASSISTANT_ID =
  import.meta.env?.VITE_VAPI_ASSISTANT_ID?.trim() || "";

// Initialize a single module-level Vapi instance when the public key is present.
const vapiClient =
  VAPI_PUBLIC_KEY && typeof Vapi === "function"
    ? new Vapi(VAPI_PUBLIC_KEY)
    : null;

const DEFAULT_VOICE_ID = "EXAVITQu4vr4xnSDxMaL";
const ALLOWED_VOICE_IDS = new Set([
  "EXAVITQu4vr4xnSDxMaL",
  "XrExE9yKIg1WjnnlVkGX",
]);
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

const FIRST_MESSAGES = {
  Auto: "Hello! Welcome to Aura Skincare. नमस्ते, मैं आर्या हूँ—how can I help you today?",
  English:
    "Hello! Welcome to Aura Skincare support. I'm Aria, how can I help you today?",
  Hindi:
    "नमस्ते! ऑरा स्किनकेयर सपोर्ट में आपका स्वागत है। मैं आर्या हूँ, आज मैं आपकी क्या मदद कर सकती हूँ?",
  Hinglish:
    "Hello! Aura Skincare support mein aapka swagat hai. Main Aria hoon, aaj main aapki kya help kar sakti hoon?",
};

/**
 * Pure function that transforms persisted settings into Vapi AssistantOverrides.
 * Preserves the saved assistant's model, tools, transcriber, and other voice options.
 */
export function buildAssistantOverrides(settings) {
  const voiceId = ALLOWED_VOICE_IDS.has(settings.voice)
    ? settings.voice
    : DEFAULT_VOICE_ID;
  const clampedSpeed = Number(
    Math.min(1.2, Math.max(0.7, Number(settings.speed) || 1.0)).toFixed(1)
  );
  const customInstructions =
    typeof settings.customInstructions === "string" &&
    settings.customInstructions.trim()
      ? settings.customInstructions.trim()
      : "None";

  return {
    firstMessage: FIRST_MESSAGES[settings.language] || FIRST_MESSAGES.Auto,
    voice: {
      provider: "11labs",
      voiceId,
      model: ELEVENLABS_MODEL,
      speed: clampedSpeed,
    },
    variableValues: {
      tone_instruction:
        TONE_INSTRUCTIONS[settings.tone] || TONE_INSTRUCTIONS.Friendly,
      length_instruction:
        LENGTH_INSTRUCTIONS[settings.replyLength] || LENGTH_INSTRUCTIONS.Short,
      language_instruction:
        LANGUAGE_INSTRUCTIONS[settings.language] || LANGUAGE_INSTRUCTIONS.Auto,
      custom_instructions: customInstructions,
    },
  };
}

/**
 * Returns the singleton Vapi client instance.
 * Throws a descriptive error if VITE_VAPI_PUBLIC_KEY is missing.
 */
export function getVapiClient() {
  if (!vapiClient) {
    throw new Error(
      "Vapi client is not initialized. Missing VITE_VAPI_PUBLIC_KEY environment variable."
    );
  }

  return vapiClient;
}

/**
 * Returns the configured Vapi assistant ID.
 * Throws a descriptive error if VITE_VAPI_ASSISTANT_ID is missing.
 */
export function getAssistantId() {
  if (!VAPI_ASSISTANT_ID) {
    throw new Error(
      "Vapi assistant ID is not configured. Missing VITE_VAPI_ASSISTANT_ID environment variable."
    );
  }

  return VAPI_ASSISTANT_ID;
}

/**
 * Validates that both the Vapi client and assistant ID are configured,
 * then starts a voice call with optional assistantOverrides.
 */
export async function startVapiCall(assistantOverrides) {
  const client = getVapiClient();
  const assistantId = getAssistantId();

  return assistantOverrides
    ? await client.start(assistantId, assistantOverrides)
    : await client.start(assistantId);
}

/**
 * Safely stops the active Vapi voice call if the client is initialized.
 */
export async function endVapiCall() {
  if (!vapiClient) {
    return;
  }

  return await vapiClient.stop();
}

/**
 * Sends a silent system message into an active call via Live Call Control.
 */
export function sendSystemMessage(content) {
  const client = getVapiClient();
  client.send({
    type: "add-message",
    message: {
      role: "system",
      content,
    },
    triggerResponseEnabled: false,
  });
}
