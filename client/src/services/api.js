import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:5000/api";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

function toClientSettings(serverSettings) {
  return {
    speed: Number(serverSettings.speed),
    tone: serverSettings.tone,
    voice: serverSettings.voice,
    language: serverSettings.language,
    replyLength: serverSettings.reply_length,
    customInstructions: serverSettings.custom_instructions ?? "",
  };
}

function toServerSettings(clientSettings) {
  return {
    speed: Number(clientSettings.speed),
    tone: clientSettings.tone,
    voice: clientSettings.voice,
    language: clientSettings.language,
    reply_length: clientSettings.replyLength,
    custom_instructions: clientSettings.customInstructions ?? "",
  };
}

function extractApiError(err, fallbackMessage) {
  const serverMessage = err?.response?.data?.message;
  if (typeof serverMessage === "string" && serverMessage.trim()) {
    return serverMessage;
  }
  if (
    err?.code === "ERR_NETWORK" ||
    err?.message === "Network Error" ||
    !err?.response
  ) {
    return "Backend server is unreachable. Please ensure the ARIA server is running and try again.";
  }
  if (err?.message) {
    return err.message;
  }
  return fallbackMessage;
}

export async function fetchSettings() {
  try {
    const response = await apiClient.get("/settings");
    return toClientSettings(response.data.settings);
  } catch (err) {
    throw new Error(extractApiError(err, "Failed to load voice settings."), {
      cause: err,
    });
  }
}

export async function updateSettings(clientSettings) {
  try {
    const payload = toServerSettings(clientSettings);
    const response = await apiClient.put("/settings", payload);
    return toClientSettings(response.data.settings);
  } catch (err) {
    throw new Error(extractApiError(err, "Failed to save voice settings."), {
      cause: err,
    });
  }
}

export async function resetSettings() {
  try {
    const response = await apiClient.post("/settings/reset");
    return toClientSettings(response.data.settings);
  } catch (err) {
    throw new Error(extractApiError(err, "Failed to reset voice settings."), {
      cause: err,
    });
  }
}

export async function applyCallSettings(callId) {
  try {
    const response = await apiClient.post(
      `/calls/${encodeURIComponent(callId)}/apply-settings`
    );
    return response.data;
  } catch (err) {
    throw new Error(
      extractApiError(err, "Failed to apply settings to active call."),
      { cause: err }
    );
  }
}

export async function finalizeCall(callId) {
  try {
    const response = await apiClient.post(
      `/calls/${encodeURIComponent(callId)}/finalize`
    );
    return response.data;
  } catch (err) {
    throw new Error(extractApiError(err, "Failed to save call record."), {
      cause: err,
    });
  }
}

export async function fetchCalls() {
  try {
    const response = await apiClient.get("/calls");
    return response.data.calls || [];
  } catch (err) {
    throw new Error(extractApiError(err, "Failed to load call history."), {
      cause: err,
    });
  }
}

export async function fetchCallById(id) {
  try {
    const response = await apiClient.get(`/calls/${encodeURIComponent(id)}`);
    return response.data.call;
  } catch (err) {
    throw new Error(extractApiError(err, "Failed to load call details."), {
      cause: err,
    });
  }
}

export async function fetchCallMetrics() {
  try {
    const response = await apiClient.get("/calls/metrics");
    return response.data.metrics;
  } catch (err) {
    throw new Error(
      extractApiError(err, "Failed to load manager dashboard metrics."),
      { cause: err }
    );
  }
}

export async function fetchOrders() {
  try {
    const response = await apiClient.get("/orders");
    return response.data.orders || [];
  } catch (err) {
    throw new Error(extractApiError(err, "Failed to load demo orders."), {
      cause: err,
    });
  }
}

export async function resetDemoOrders() {
  try {
    const response = await apiClient.post("/orders/reset");
    return response.data.orders || [];
  } catch (err) {
    throw new Error(extractApiError(err, "Failed to reset demo orders."), {
      cause: err,
    });
  }
}
