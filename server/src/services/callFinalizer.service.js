const VAPI_API_BASE = "https://api.vapi.ai";

const RESOLUTION_STATUS_API_MAP = {
  Pending: "PENDING",
  Resolved: "RESOLVED",
  Unresolved: "UNRESOLVED",
  "Handed Off": "HANDED_OFF",
};

const ALLOWED_INTENTS = new Set([
  "ORDER_STATUS",
  "CANCEL_ORDER",
  "RETURN_REQUEST",
  "DAMAGED_PRODUCT",
  "HUMAN_AGENT",
  "PRODUCT_OR_POLICY",
  "OFF_TOPIC",
  "UNKNOWN",
]);

const ALLOWED_LANGUAGES = new Map([
  ["english", "English"],
  ["hindi", "Hindi"],
  ["hinglish", "Hinglish"],
]);

const ALLOWED_SENTIMENTS = new Set(["POSITIVE", "NEUTRAL", "NEGATIVE"]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeJsonParse(value) {
  if (value === null || value === undefined) {
    return {};
  }
  if (typeof value === "object") {
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      return typeof parsed === "object" && parsed !== null
        ? parsed
        : { value: parsed };
    } catch {
      return { raw: trimmed };
    }
  }
  return { value };
}

function resolveMessageTimestamp(msg, startedAtMs) {
  if (typeof msg?.time === "number" && Number.isFinite(msg.time)) {
    // Vapi `time` can be epoch ms (13 digits) or seconds (10 digits)
    const ms = msg.time > 1e12 ? msg.time : msg.time * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof msg?.time === "string" && !Number.isNaN(Date.parse(msg.time))) {
    return new Date(msg.time).toISOString();
  }
  if (
    typeof msg?.secondsFromStart === "number" &&
    Number.isFinite(msg.secondsFromStart) &&
    Number.isFinite(startedAtMs)
  ) {
    return new Date(startedAtMs + msg.secondsFromStart * 1000).toISOString();
  }
  return new Date().toISOString();
}

export function findCallAnalysisOutput(vapiCall) {
  const outputs = vapiCall?.artifact?.structuredOutputs;
  if (!outputs || typeof outputs !== "object") {
    return null;
  }

  const entries = Array.isArray(outputs) ? outputs : Object.values(outputs);
  const match = entries.find(
    (entry) =>
      entry &&
      typeof entry === "object" &&
      entry.name === "call_analysis" &&
      entry.result &&
      typeof entry.result === "object"
  );

  return match ? match.result : null;
}

export function describeArtifactFields(vapiCall) {
  const artifact = vapiCall?.artifact;
  if (!artifact || typeof artifact !== "object") {
    return { artifactKeys: [], structuredOutputNames: [] };
  }

  const outputs = artifact.structuredOutputs;
  const entries = Array.isArray(outputs)
    ? outputs
    : outputs && typeof outputs === "object"
      ? Object.values(outputs)
      : [];

  return {
    artifactKeys: Object.keys(artifact),
    structuredOutputNames: entries
      .map((entry) => entry?.name || "unnamed")
      .filter(Boolean),
  };
}

function isCallReady(vapiCall) {
  if (!vapiCall || vapiCall.status !== "ended") {
    return false;
  }
  const hasArtifactMessages =
    Array.isArray(vapiCall.artifact?.messages) ||
    Array.isArray(vapiCall.messages);
  const hasStructuredAnalysis = Boolean(findCallAnalysisOutput(vapiCall));
  return hasArtifactMessages && hasStructuredAnalysis;
}

/**
 * Fetches a call from Vapi GET /call/:id, retrying until the call is ended and artifacts/structuredOutputs are ready.
 */
export async function fetchVapiCallWithRetry(
  callId,
  vapiPrivateKey,
  { maxAttempts = 8, delayMs = 1500 } = {}
) {
  let latestCall = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetch(
      `${VAPI_API_BASE}/call/${encodeURIComponent(callId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${vapiPrivateKey}`,
        },
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(
        data?.message || `Vapi Get Call failed with status ${response.status}`
      );
      err.statusCode = response.status;
      throw err;
    }

    latestCall = data;
    if (isCallReady(latestCall)) {
      return latestCall;
    }

    if (attempt < maxAttempts) {
      await sleep(delayMs);
    }
  }

  return latestCall;
}

/**
 * Extracts normalized transcripts, tool call logs, and verified facts from Vapi call artifacts.
 * Never guesses facts from AI text; derives order_id, customer_verified, and handed_off_to_human
 * strictly from actual tool execution results.
 */
export function extractCallArtifacts(vapiCall) {
  const rawMessages = Array.isArray(vapiCall?.artifact?.messages)
    ? vapiCall.artifact.messages
    : Array.isArray(vapiCall?.messages)
      ? vapiCall.messages
      : [];

  const startedAtIso =
    vapiCall?.startedAt || vapiCall?.createdAt || new Date().toISOString();
  const startedAtMs = Date.parse(startedAtIso);

  const transcripts = [];
  const toolCallsById = new Map();
  const orderedToolCalls = [];

  let lastUserTimestampMs = null;

  for (const msg of rawMessages) {
    if (!msg || typeof msg !== "object") continue;

    const timestampIso = resolveMessageTimestamp(msg, startedAtMs);
    const timestampMs = Date.parse(timestampIso);

    // 1. Transcript messages (user / assistant / bot)
    const role = msg.role === "bot" ? "assistant" : msg.role;
    const text =
      typeof msg.message === "string"
        ? msg.message.trim()
        : typeof msg.content === "string"
          ? msg.content.trim()
          : "";

    if ((role === "user" || role === "assistant") && text) {
      let responseTimeMs = null;
      if (role === "user") {
        lastUserTimestampMs = timestampMs;
      } else if (role === "assistant" && lastUserTimestampMs !== null) {
        const diff = timestampMs - lastUserTimestampMs;
        if (diff >= 0 && diff < 120000) {
          responseTimeMs = Math.round(diff);
        }
        lastUserTimestampMs = null;
      }

      transcripts.push({
        speaker: role,
        message: text,
        response_time_ms: responseTimeMs,
        created_at: timestampIso,
      });
    }

    // 2. Tool invocations (Vapi `toolCalls` or OpenAI `tool_calls`)
    const calls = Array.isArray(msg.toolCalls)
      ? msg.toolCalls
      : Array.isArray(msg.tool_calls)
        ? msg.tool_calls
        : [];

    for (const tc of calls) {
      const id = tc.id || `${orderedToolCalls.length}`;
      const name = tc.function?.name || tc.name || "unknown_tool";
      const args = safeJsonParse(
        tc.function?.arguments ?? tc.arguments ?? {}
      );
      const entry = {
        toolCallId: id,
        tool_name: name,
        arguments: args,
        result: {},
        success: false,
        error_message: null,
        executed_at: timestampIso,
      };
      toolCallsById.set(id, entry);
      orderedToolCalls.push(entry);
    }

    // 3. Tool results (`tool_call_result` or OpenAI `tool`)
    if (msg.role === "tool_call_result" || msg.role === "tool") {
      const tcId = msg.toolCallId || msg.tool_call_id;
      const parsedResult = safeJsonParse(msg.result ?? msg.content);
      const explicitError =
        typeof msg.error === "string" && msg.error.trim()
          ? msg.error.trim()
          : typeof parsedResult?.error === "string" && parsedResult.error.trim()
            ? parsedResult.error.trim()
            : null;
      const isSuccess =
        !explicitError &&
        parsedResult?.success !== false &&
        parsedResult?.ok !== false;

      if (tcId && toolCallsById.has(tcId)) {
        const target = toolCallsById.get(tcId);
        target.result = parsedResult;
        target.success = isSuccess;
        target.error_message = explicitError;
        target.executed_at = timestampIso;
      } else {
        orderedToolCalls.push({
          toolCallId: tcId || `${orderedToolCalls.length}`,
          tool_name: msg.name || "unknown_tool",
          arguments: {},
          result: parsedResult,
          success: isSuccess,
          error_message: explicitError,
          executed_at: timestampIso,
        });
      }
    }
  }

  // Derive verified facts strictly from actual tool execution results
  let orderId = null;
  let customerVerified = false;
  let handedOffToHuman = false;
  let customerName = null;

  for (const tool of orderedToolCalls) {
    if (!tool.success) continue;

    const resObj = tool.result || {};
    const orderObj = resObj.order && typeof resObj.order === "object"
      ? resObj.order
      : null;

    if (!orderId) {
      const candidateOrderId =
        resObj.order_id ||
        orderObj?.order_id ||
        resObj.orderId ||
        orderObj?.orderId;
      if (typeof candidateOrderId === "string" && candidateOrderId.trim()) {
        orderId = candidateOrderId.trim();
      }
    }

    if (
      resObj.verified === true ||
      resObj.customer_verified === true ||
      resObj.customerVerified === true
    ) {
      customerVerified = true;
    }

    if (!customerName) {
      const candidateName =
        resObj.customer_name ||
        orderObj?.customer_name ||
        resObj.customerName;
      if (typeof candidateName === "string" && candidateName.trim()) {
        customerName = candidateName.trim();
      }
    }

    if (tool.tool_name === "transfer_to_human") {
      handedOffToHuman = true;
    }
  }

  return {
    transcripts,
    toolCalls: orderedToolCalls,
    facts: {
      orderId,
      customerVerified,
      handedOffToHuman,
      customerName,
    },
  };
}

/**
 * Validates Vapi call_analysis structured output (or fallback analysis); uses "UNKNOWN" when missing.
 */
export function extractValidatedAnalysis(vapiCall) {
  const analysis = vapiCall?.analysis || {};
  const callAnalysisResult = findCallAnalysisOutput(vapiCall);
  const structured =
    callAnalysisResult ||
    (analysis.structuredData && typeof analysis.structuredData === "object"
      ? analysis.structuredData
      : {});

  const rawIntent =
    structured.customer_intent ||
    structured.intent ||
    structured.customerIntent;
  const normalizedIntent =
    typeof rawIntent === "string" ? rawIntent.trim().toUpperCase() : "";
  const customerIntent = ALLOWED_INTENTS.has(normalizedIntent)
    ? normalizedIntent
    : "UNKNOWN";

  const rawSentiment =
    structured.customer_sentiment ||
    structured.sentiment ||
    structured.customerSentiment;
  const normalizedSentiment =
    typeof rawSentiment === "string" ? rawSentiment.trim().toUpperCase() : "";
  const customerSentiment = ALLOWED_SENTIMENTS.has(normalizedSentiment)
    ? normalizedSentiment
    : "UNKNOWN";

  const rawLanguage = structured.language || structured.detected_language;
  const normalizedLangKey =
    typeof rawLanguage === "string" ? rawLanguage.trim().toLowerCase() : "";
  const language = ALLOWED_LANGUAGES.get(normalizedLangKey) || "UNKNOWN";

  const rawSummary = structured.call_summary || analysis.summary;
  const callSummary =
    typeof rawSummary === "string" && rawSummary.trim()
      ? rawSummary.trim()
      : "UNKNOWN";

  return {
    customerIntent,
    customerSentiment,
    language,
    callSummary,
    successEvaluation: analysis.successEvaluation,
  };
}

/**
 * Simple deterministic rules for DB resolution_status:
 *   1. 'Handed Off' if transfer_to_human tool succeeded.
 *   2. 'Resolved' if Vapi successEvaluation is explicitly true/"true"/"pass".
 *   3. 'Unresolved' if Vapi successEvaluation is explicitly false/"false"/"fail".
 *   4. 'Resolved' if assistant replied and at least one non-handoff tool succeeded (or no tool failed).
 *   5. 'Unresolved' if any tool failed or assistant never replied.
 *   6. 'Pending' otherwise.
 */
export function determineResolutionStatus({
  handedOffToHuman,
  successEvaluation,
  transcripts,
  toolCalls,
}) {
  if (handedOffToHuman) {
    return "Handed Off";
  }

  if (
    successEvaluation === true ||
    successEvaluation === "true" ||
    successEvaluation === "pass"
  ) {
    return "Resolved";
  }

  if (
    successEvaluation === false ||
    successEvaluation === "false" ||
    successEvaluation === "fail"
  ) {
    return "Unresolved";
  }

  const hasAssistantReply = transcripts.some((t) => t.speaker === "assistant");
  const hasFailedTool = toolCalls.some((t) => !t.success);

  if (hasAssistantReply && !hasFailedTool) {
    return "Resolved";
  }

  if (hasFailedTool || !hasAssistantReply) {
    return "Unresolved";
  }

  return "Pending";
}

export function formatCallRecord(
  callRow,
  toolLogs = [],
  transcripts = undefined,
  handoff = undefined
) {
  const callIdFormatted =
    typeof callRow.call_number === "number"
      ? `CALL-${String(callRow.call_number).padStart(4, "0")}`
      : null;

  const toolsUsed = [];
  const seenTools = new Set();
  for (const log of toolLogs) {
    if (log?.tool_name && !seenTools.has(log.tool_name)) {
      seenTools.add(log.tool_name);
      toolsUsed.push(log.tool_name);
    }
  }

  const formatted = {
    id: callRow.id,
    call_id: callIdFormatted,
    provider_call_id: callRow.provider_call_id,
    customer_name: callRow.customer_name || null,
    customer_intent: callRow.intent || "UNKNOWN",
    order_id: callRow.order_id || null,
    customer_verified: Boolean(callRow.customer_verified),
    resolution_status:
      RESOLUTION_STATUS_API_MAP[callRow.resolution_status] || "PENDING",
    tools_used: toolsUsed,
    handed_off_to_human: Boolean(callRow.handed_off_to_human),
    language: callRow.language || "UNKNOWN",
    customer_sentiment: callRow.customer_sentiment || "UNKNOWN",
    voice_settings: callRow.voice_settings || {},
    call_summary: callRow.call_summary || "UNKNOWN",
    started_at: callRow.started_at,
    ended_at: callRow.ended_at,
  };

  if (transcripts !== undefined) {
    formatted.transcripts = transcripts;
    formatted.tool_logs = toolLogs;
  }

  if (handoff !== undefined) {
    formatted.handoff = handoff;
  }

  return formatted;
}
