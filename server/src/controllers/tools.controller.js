import {
  cancelOrderTool,
  ensureCallRow,
  getOrderDetailsTool,
  logToolExecution,
  transferToHumanTool,
} from "../tools/orderTools.js";

const TOOL_HANDLERS = {
  get_order_details: getOrderDetailsTool,
  cancel_order: cancelOrderTool,
  transfer_to_human: transferToHumanTool,
};

function parseArguments(rawArgs) {
  if (!rawArgs) return {};
  if (typeof rawArgs === "object" && !Array.isArray(rawArgs)) {
    return rawArgs;
  }
  if (typeof rawArgs === "string") {
    try {
      const parsed = JSON.parse(rawArgs);
      return typeof parsed === "object" && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function extractToolCalls(body) {
  const message = body?.message;
  if (!message || typeof message !== "object") {
    return [];
  }

  if (Array.isArray(message.toolCallList)) {
    return message.toolCallList;
  }

  if (Array.isArray(message.toolWithToolCallList)) {
    return message.toolWithToolCallList.map((item) => item?.toolCall || item);
  }

  return [];
}

/**
 * POST /api/tools/vapi (and /api/tools/:toolName)
 * Handles Vapi `tool-calls` server webhook requests and returns `{ results: [{ toolCallId, result }] }`.
 */
export async function handleVapiToolCalls(req, res) {
  const message = req.body?.message;
  if (!message || typeof message !== "object") {
    return res.status(400).json({
      success: false,
      message: "Malformed Vapi payload: missing message object",
    });
  }

  if (message.type !== "tool-calls") {
    return res.status(200).json({ results: [] });
  }

  const providerCallId =
    typeof message.call?.id === "string" && message.call.id.trim()
      ? message.call.id.trim()
      : typeof req.body?.call?.id === "string" && req.body.call.id.trim()
        ? req.body.call.id.trim()
        : null;

  const toolCalls = extractToolCalls(req.body);
  if (!providerCallId) {
    const errorResults = toolCalls
      .filter((tc) => tc?.id)
      .map((tc) => ({
        toolCallId: tc.id,
        result: JSON.stringify({
          success: false,
          error: "Missing call.id in Vapi request.",
        }),
      }));
    return res.status(200).json({ results: errorResults });
  }

  let callRow;
  try {
    callRow = await ensureCallRow(providerCallId);
  } catch (err) {
    console.error("[Tools Ensure Call Error]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to initialize call record for tool execution",
    });
  }

  const results = [];

  for (const tc of toolCalls) {
    const toolCallId = tc?.id;
    const toolName = tc?.function?.name || tc?.name || req.params?.toolName;
    const args = parseArguments(tc?.function?.arguments ?? tc?.arguments);

    if (!toolCallId || !toolName) {
      if (toolCallId) {
        results.push({
          toolCallId,
          result: JSON.stringify({
            success: false,
            error: "Malformed tool call payload.",
          }),
        });
      }
      continue;
    }

    const handler = TOOL_HANDLERS[toolName];
    if (!handler) {
      const unknownResult = {
        success: false,
        error: `Unknown tool: ${toolName}`,
      };
      await logToolExecution({
        callUuid: callRow.id,
        toolName,
        args,
        result: unknownResult,
        success: false,
        errorMessage: unknownResult.error,
      });
      results.push({
        toolCallId,
        result: JSON.stringify(unknownResult),
      });
      continue;
    }

    try {
      // Refresh callRow before each tool in case an earlier tool in the same batch verified the order
      const freshCallRow = await ensureCallRow(providerCallId);
      const resultObj = await handler({ callRow: freshCallRow, args });

      await logToolExecution({
        callUuid: freshCallRow.id,
        toolName,
        args,
        result: resultObj,
        success: Boolean(resultObj?.success),
        errorMessage: resultObj?.error || null,
      });

      results.push({
        toolCallId,
        result: JSON.stringify(resultObj),
      });
    } catch (err) {
      console.error(`[Tool Execution Error: ${toolName}]`, err);
      const safeError = {
        success: false,
        error: "Unable to complete request right now. Please try again.",
      };

      await logToolExecution({
        callUuid: callRow.id,
        toolName,
        args,
        result: safeError,
        success: false,
        errorMessage: err.message,
      });

      results.push({
        toolCallId,
        result: JSON.stringify(safeError),
      });
    }
  }

  return res.status(200).json({ results });
}
