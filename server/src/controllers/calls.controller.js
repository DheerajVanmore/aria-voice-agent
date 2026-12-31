import supabase from "../config/supabase.js";
import { loadSavedSettings } from "./settings.controller.js";
import {
  describeArtifactFields,
  determineResolutionStatus,
  extractCallArtifacts,
  extractValidatedAnalysis,
  fetchVapiCallWithRetry,
  findCallAnalysisOutput,
  formatCallRecord,
} from "../services/callFinalizer.service.js";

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
  "latestVersion",
]);

const SILENCE_TIMEOUT_SECONDS = 45;

const DEFAULT_SILENCE_HOOKS = [
  {
    on: "customer.speech.timeout",
    options: {
      timeoutSeconds: 10,
      triggerMaxCount: 1,
      triggerResetMode: "onUserSpeech",
    },
    do: [
      {
        type: "say",
        exact: "Are you still there? क्या आप मेरी बात सुन पा रहे हैं?",
      },
    ],
  },
  {
    on: "customer.speech.timeout",
    options: {
      timeoutSeconds: 20,
      triggerMaxCount: 1,
      triggerResetMode: "onUserSpeech",
    },
    do: [
      {
        type: "say",
        exact: "I'll end the call now. धन्यवाद, goodbye!",
      },
      {
        type: "tool",
        tool: {
          type: "endCall",
        },
      },
    ],
  },
];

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

  if (Array.isArray(assistant?.artifactPlan?.structuredOutputIds)) {
    inlineAssistant.artifactPlan = {
      ...assistant.artifactPlan,
      structuredOutputIds: [...assistant.artifactPlan.structuredOutputIds],
    };
  }

  inlineAssistant.hooks =
    Array.isArray(assistant?.hooks) && assistant.hooks.length > 0
      ? assistant.hooks
      : DEFAULT_SILENCE_HOOKS;

  inlineAssistant.silenceTimeoutSeconds = Math.max(
    SILENCE_TIMEOUT_SECONDS,
    Number(assistant?.silenceTimeoutSeconds) || 0
  );

  inlineAssistant.firstMessage = "";
  inlineAssistant.firstMessageMode = "assistant-waits-for-user";

  return {
    type: "handoff",
    destination: {
      type: "assistant",
      assistant: inlineAssistant,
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

    const assistantId =
      process.env.VAPI_ASSISTANT_ID?.trim() ||
      (typeof call.assistantId === "string" ? call.assistantId.trim() : "");

    if (!assistantId) {
      return res.status(502).json({
        success: false,
        message: "Assistant ID is not available for active call",
      });
    }

    const assistant = await fetchVapiJson(
      `${VAPI_API_BASE}/assistant/${encodeURIComponent(assistantId)}`,
      vapiPrivateKey
    );

    if (!assistant || typeof assistant !== "object") {
      return res.status(502).json({
        success: false,
        message: "Unable to load assistant configuration for active call",
      });
    }

    const handoffPayload = buildHandoffPayload(assistant, settings);
    console.log(
      `[Calls Apply Settings] Handoff payload for call ${callId}:`,
      JSON.stringify(handoffPayload)
    );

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

/**
 * POST /api/calls/:callId/finalize
 * Fetches the completed call from Vapi (retrying until ready), extracts transcript,
 * tool logs, verified facts, and analysis, then idempotently upserts into Supabase.
 */
export async function finalizeCall(req, res) {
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
    console.error("[Calls Finalize] Missing VAPI_PRIVATE_KEY");
    return res.status(500).json({
      success: false,
      message: "Server Vapi private key is not configured",
    });
  }

  try {
    const vapiCall = await fetchVapiCallWithRetry(callId, vapiPrivateKey);
    const { transcripts, toolCalls, facts } = extractCallArtifacts(vapiCall);

    if (!findCallAnalysisOutput(vapiCall)) {
      const artifactInfo = describeArtifactFields(vapiCall);
      console.warn(
        `[Calls Finalize] call_analysis structured output missing for call ${callId}. Artifact fields returned:`,
        artifactInfo
      );
    }

    let analysis;
    try {
      analysis = extractValidatedAnalysis(vapiCall);
    } catch {
      analysis = {
        customerIntent: "UNKNOWN",
        customerSentiment: "UNKNOWN",
        language: "UNKNOWN",
        callSummary: "UNKNOWN",
        successEvaluation: undefined,
      };
    }

    const savedSettings = await loadSavedSettings();
    const voiceSettings = {
      speed: savedSettings.speed,
      tone: savedSettings.tone,
      reply_length: savedSettings.reply_length,
    };

    const { data: existingCallRow } = await supabase
      .from("calls")
      .select("id, customer_name, order_id, customer_verified, handed_off_to_human")
      .eq("provider_call_id", callId)
      .maybeSingle();

    let existingToolLogs = [];
    if (existingCallRow?.id) {
      const { data: liveLogs, error: liveLogsErr } = await supabase
        .from("tool_logs")
        .select("*")
        .eq("call_id", existingCallRow.id)
        .order("executed_at", { ascending: true });

      if (liveLogsErr) {
        console.error("[Calls Finalize Live Tool Logs Error]", liveLogsErr);
        return res.status(500).json({
          success: false,
          message: "Failed to load existing tool logs",
        });
      }
      existingToolLogs = liveLogs || [];
    }

    const effectiveHandedOff = Boolean(
      facts.handedOffToHuman ||
        existingCallRow?.handed_off_to_human ||
        existingToolLogs.some(
          (l) => l.tool_name === "transfer_to_human" && l.success
        )
    );
    const effectiveVerified = Boolean(
      facts.customerVerified || existingCallRow?.customer_verified
    );
    const effectiveOrderId =
      facts.orderId || existingCallRow?.order_id || null;
    const effectiveCustomerName =
      facts.customerName || existingCallRow?.customer_name || null;

    const resolutionStatus = determineResolutionStatus({
      handedOffToHuman: effectiveHandedOff,
      successEvaluation: analysis.successEvaluation,
      transcripts,
      toolCalls: existingToolLogs.length > 0 ? existingToolLogs : toolCalls,
    });

    const callPayload = {
      provider_call_id: callId,
      customer_name: effectiveCustomerName,
      order_id: effectiveOrderId,
      intent: analysis.customerIntent,
      language: analysis.language,
      customer_verified: effectiveVerified,
      resolution_status: resolutionStatus,
      customer_sentiment: analysis.customerSentiment,
      handed_off_to_human: effectiveHandedOff,
      call_summary: analysis.callSummary,
      voice_settings: voiceSettings,
      started_at:
        vapiCall?.startedAt || vapiCall?.createdAt || new Date().toISOString(),
      ended_at: vapiCall?.endedAt || new Date().toISOString(),
    };

    const { data: callRow, error: upsertError } = await supabase
      .from("calls")
      .upsert(callPayload, { onConflict: "provider_call_id" })
      .select("*")
      .single();

    if (upsertError) {
      console.error("[Calls Finalize Upsert Error]", upsertError);
      return res.status(500).json({
        success: false,
        message: "Failed to save call record",
      });
    }

    // Replace transcripts and tool_logs idempotently so repeat finalize never duplicates
    const { error: deleteTranscriptsErr } = await supabase
      .from("transcripts")
      .delete()
      .eq("call_id", callRow.id);

    if (deleteTranscriptsErr) {
      console.error(
        "[Calls Finalize Delete Transcripts Error]",
        deleteTranscriptsErr
      );
      return res.status(500).json({
        success: false,
        message: "Failed to update call transcripts",
      });
    }

    let savedTranscripts = [];
    if (transcripts.length > 0) {
      const transcriptRows = transcripts.map((t) => ({
        call_id: callRow.id,
        speaker: t.speaker,
        message: t.message,
        response_time_ms: t.response_time_ms,
        created_at: t.created_at,
      }));

      const { data: insertedTranscripts, error: insertTranscriptsErr } =
        await supabase
          .from("transcripts")
          .insert(transcriptRows)
          .select("*")
          .order("created_at", { ascending: true });

      if (insertTranscriptsErr) {
        console.error(
          "[Calls Finalize Insert Transcripts Error]",
          insertTranscriptsErr
        );
        return res.status(500).json({
          success: false,
          message: "Failed to save call transcripts",
        });
      }
      savedTranscripts = insertedTranscripts || [];
    }

    let savedToolLogs = existingToolLogs;
    if (existingToolLogs.length === 0 && toolCalls.length > 0) {
      const toolRows = toolCalls.map((t) => ({
        call_id: callRow.id,
        tool_name: t.tool_name,
        arguments: t.arguments,
        result: t.result,
        success: t.success,
        error_message: t.error_message,
        executed_at: t.executed_at,
      }));

      const { data: insertedTools, error: insertToolsErr } = await supabase
        .from("tool_logs")
        .insert(toolRows)
        .select("*")
        .order("executed_at", { ascending: true });

      if (insertToolsErr) {
        console.error(
          "[Calls Finalize Insert Tool Logs Error]",
          insertToolsErr
        );
        return res.status(500).json({
          success: false,
          message: "Failed to save tool logs",
        });
      }
      savedToolLogs = insertedTools || [];
    }

    return res.status(200).json({
      success: true,
      call: formatCallRecord(callRow, savedToolLogs, savedTranscripts),
    });
  } catch (err) {
    console.error("[Calls Finalize Error]", err.message);
    return res.status(502).json({
      success: false,
      message: err.message || "Failed to finalize call",
    });
  }
}

/**
 * GET /api/calls
 * Lists finalized calls ordered by started_at DESC, with tools_used derived from tool_logs.
 */
export async function listCalls(req, res) {
  try {
    const { data: calls, error: callsError } = await supabase
      .from("calls")
      .select("*")
      .order("started_at", { ascending: false });

    if (callsError) {
      console.error("[Calls List Error]", callsError);
      return res.status(500).json({
        success: false,
        message: "Failed to load calls",
      });
    }

    const callIds = (calls || []).map((c) => c.id);
    const logsByCallId = new Map();

    if (callIds.length > 0) {
      const { data: logs, error: logsError } = await supabase
        .from("tool_logs")
        .select("call_id, tool_name, executed_at")
        .in("call_id", callIds)
        .order("executed_at", { ascending: true });

      if (logsError) {
        console.error("[Calls List Tool Logs Error]", logsError);
        return res.status(500).json({
          success: false,
          message: "Failed to load tool logs",
        });
      }

      for (const log of logs || []) {
        if (!logsByCallId.has(log.call_id)) {
          logsByCallId.set(log.call_id, []);
        }
        logsByCallId.get(log.call_id).push(log);
      }
    }

    const formattedCalls = (calls || []).map((row) =>
      formatCallRecord(row, logsByCallId.get(row.id) || [])
    );

    return res.status(200).json({
      success: true,
      calls: formattedCalls,
    });
  } catch (err) {
    console.error("[Calls List Exception]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load calls",
    });
  }
}

/**
 * GET /api/calls/:id
 * Fetches a single call (by UUID id, CALL-XXXX, or provider_call_id) with transcripts and tool_logs.
 */
export async function getCallById(req, res) {
  const { id } = req.params;
  if (!id || typeof id !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid call identifier",
    });
  }

  try {
    let query = supabase.from("calls").select("*");

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const callCodeMatch = /^CALL-(\d+)$/i.exec(id.trim());

    if (uuidRegex.test(id)) {
      query = query.or(`id.eq.${id},provider_call_id.eq.${id}`);
    } else if (callCodeMatch) {
      query = query.eq("call_number", Number(callCodeMatch[1]));
    } else {
      query = query.eq("provider_call_id", id);
    }

    const { data: callRow, error: callError } = await query.maybeSingle();

    if (callError) {
      console.error("[Calls Get By Id Error]", callError);
      return res.status(500).json({
        success: false,
        message: "Failed to load call",
      });
    }

    if (!callRow) {
      return res.status(404).json({
        success: false,
        message: "Call not found",
      });
    }

    const [
      { data: transcripts, error: tErr },
      { data: toolLogs, error: lErr },
      { data: handoffRow, error: hErr },
    ] = await Promise.all([
      supabase
        .from("transcripts")
        .select("*")
        .eq("call_id", callRow.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("tool_logs")
        .select("*")
        .eq("call_id", callRow.id)
        .order("executed_at", { ascending: true }),
      supabase
        .from("human_handoffs")
        .select("id, customer_name, order_id, reason, summary, status, created_at")
        .eq("call_id", callRow.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (tErr || lErr || hErr) {
      console.error("[Calls Get Details Error]", tErr || lErr || hErr);
      return res.status(500).json({
        success: false,
        message: "Failed to load call details",
      });
    }

    const formattedHandoff = handoffRow
      ? {
          ...handoffRow,
          order_verified: Boolean(callRow.customer_verified),
          order_display: handoffRow.order_id
            ? callRow.customer_verified
              ? handoffRow.order_id
              : `${handoffRow.order_id} (unverified)`
            : null,
        }
      : null;

    return res.status(200).json({
      success: true,
      call: formatCallRecord(
        callRow,
        toolLogs || [],
        transcripts || [],
        formattedHandoff
      ),
    });
  } catch (err) {
    console.error("[Calls Get By Id Exception]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load call",
    });
  }
}

/**
 * GET /api/calls/metrics
 * Computes manager dashboard metrics from saved (ended) calls only.
 */
export async function getCallMetrics(req, res) {
  try {
    const { data: savedCalls, error: callsError } = await supabase
      .from("calls")
      .select(
        "id, call_number, provider_call_id, customer_name, order_id, intent, resolution_status, handed_off_to_human, call_summary, started_at, ended_at"
      )
      .not("ended_at", "is", null)
      .order("started_at", { ascending: false });

    if (callsError) {
      console.error("[Calls Metrics Error]", callsError);
      return res.status(500).json({
        success: false,
        message: "Failed to load manager metrics",
      });
    }

    const calls = savedCalls || [];
    const callsHandled = calls.length;

    let resolvedCount = 0;
    let handedOffCount = 0;
    let unresolvedCount = 0;
    let pendingCount = 0;

    const intentCounts = new Map();
    const followUpRaw = [];

    for (const row of calls) {
      const status = row.resolution_status || "Pending";
      if (status === "Resolved") resolvedCount += 1;
      else if (status === "Handed Off") handedOffCount += 1;
      else if (status === "Unresolved") unresolvedCount += 1;
      else pendingCount += 1;

      const intent = row.intent || "UNKNOWN";
      intentCounts.set(intent, (intentCounts.get(intent) || 0) + 1);

      if (status === "Unresolved" || status === "Handed Off") {
        followUpRaw.push(row);
      }
    }

    const finishedCalls = resolvedCount + handedOffCount + unresolvedCount;
    const resolvedShare =
      finishedCalls > 0
        ? Math.round((resolvedCount / finishedCalls) * 1000) / 10
        : 0;

    const topReasons = Array.from(intentCounts.entries())
      .map(([intent, count]) => ({ intent, count }))
      .sort((a, b) => b.count - a.count);

    const followUpIds = followUpRaw.map((c) => c.id);
    const handoffByCallId = new Map();

    if (followUpIds.length > 0) {
      const { data: handoffs, error: hErr } = await supabase
        .from("human_handoffs")
        .select("call_id, reason, summary, created_at")
        .in("call_id", followUpIds)
        .order("created_at", { ascending: false });

      if (hErr) {
        console.error("[Calls Metrics Handoffs Error]", hErr);
        return res.status(500).json({
          success: false,
          message: "Failed to load follow-up handoff details",
        });
      }

      for (const h of handoffs || []) {
        if (!handoffByCallId.has(h.call_id)) {
          handoffByCallId.set(h.call_id, h);
        }
      }
    }

    const statusApiMap = {
      Resolved: "RESOLVED",
      Unresolved: "UNRESOLVED",
      "Handed Off": "HANDED_OFF",
      Pending: "PENDING",
    };

    const followUpCalls = followUpRaw.map((row) => {
      const handoff = handoffByCallId.get(row.id);
      const callIdFormatted =
        typeof row.call_number === "number"
          ? `CALL-${String(row.call_number).padStart(4, "0")}`
          : null;

      return {
        id: row.id,
        call_id: callIdFormatted,
        resolution_status: statusApiMap[row.resolution_status] || "PENDING",
        customer_intent: row.intent || "UNKNOWN",
        customer_name: row.customer_name || null,
        order_id: row.order_id || null,
        reason:
          handoff?.reason ||
          (row.resolution_status === "Unresolved"
            ? "Call marked unresolved"
            : "Escalated to human agent"),
        summary: handoff?.summary || row.call_summary || "UNKNOWN",
        started_at: row.started_at,
      };
    });

    return res.status(200).json({
      success: true,
      metrics: {
        calls_handled: callsHandled,
        finished_calls: finishedCalls,
        resolved_count: resolvedCount,
        handed_off_count: handedOffCount,
        unresolved_count: unresolvedCount,
        pending_count: pendingCount,
        resolved_share: resolvedShare,
        top_reasons: topReasons,
        follow_up_calls: followUpCalls,
      },
    });
  } catch (err) {
    console.error("[Calls Metrics Exception]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load manager metrics",
    });
  }
}
