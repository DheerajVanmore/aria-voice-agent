import VapiImport from "@vapi-ai/web";

const Vapi =
  typeof VapiImport === "function" ? VapiImport : VapiImport?.default;

const VAPI_PUBLIC_KEY = import.meta.env.VITE_VAPI_PUBLIC_KEY?.trim() || "";
const VAPI_ASSISTANT_ID = import.meta.env.VITE_VAPI_ASSISTANT_ID?.trim() || "";

// Initialize a single module-level Vapi instance when the public key is present.
const vapiClient =
  VAPI_PUBLIC_KEY && typeof Vapi === "function"
    ? new Vapi(VAPI_PUBLIC_KEY)
    : null;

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
 * then starts a voice call with the assistant.
 */
export async function startVapiCall() {
  const client = getVapiClient();
  const assistantId = getAssistantId();

  return await client.start(assistantId);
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
