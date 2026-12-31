import supabase from "../config/supabase.js";

const UNVERIFIED_ORDER_ERROR =
  "We could not verify an order with that order ID and phone number.";
const INVALID_PHONE_DIGITS_ERROR =
  "Please repeat all four digits of your phone number.";

const NUMBER_WORDS = {
  zero: "0",
  oh: "0",
  o: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
};

function normalizeOrderId(rawOrderId) {
  if (typeof rawOrderId !== "string" && typeof rawOrderId !== "number") {
    return "";
  }
  const cleaned = String(rawOrderId).trim().toUpperCase();
  if (!cleaned) return "";
  if (/^\d+$/.test(cleaned)) {
    return `ORD-${cleaned}`;
  }
  const ordMatch = /^ORD[\s-]*(\d+)$/.exec(cleaned);
  if (ordMatch) {
    return `ORD-${ordMatch[1]}`;
  }
  return cleaned;
}

function normalizePhoneLast4(rawPhone) {
  if (typeof rawPhone !== "string" && typeof rawPhone !== "number") {
    return "";
  }
  const tokens = String(rawPhone)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let digits = "";
  for (const token of tokens) {
    if (NUMBER_WORDS[token] !== undefined) {
      digits += NUMBER_WORDS[token];
    } else if (/^\d+$/.test(token)) {
      digits += token;
    } else {
      return "";
    }
  }
  return digits;
}

/**
 * Ensures a row exists in `calls` for the given Vapi provider_call_id.
 * Allows tools to run and persist verification/logs before finalizeCall runs.
 */
export async function ensureCallRow(providerCallId) {
  const { data, error } = await supabase
    .from("calls")
    .upsert(
      { provider_call_id: providerCallId },
      { onConflict: "provider_call_id" }
    )
    .select("id, provider_call_id, order_id, customer_verified, customer_name")
    .single();

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Logs a single tool execution to `tool_logs` linked to `calls.id`.
 */
export async function logToolExecution({
  callUuid,
  toolName,
  args,
  result,
  success,
  errorMessage = null,
}) {
  const { error } = await supabase.from("tool_logs").insert({
    call_id: callUuid,
    tool_name: toolName,
    arguments: args ?? {},
    result: result ?? {},
    success: Boolean(success),
    error_message: errorMessage,
    executed_at: new Date().toISOString(),
  });

  if (error) {
    console.error("[Tool Log Insert Error]", error);
  }
}

/**
 * Tool: get_order_details(order_id, phone_last4)
 * Returns order details only when both order_id and phone_last4 match.
 * Uses the exact same error for wrong order_id and wrong phone_last4.
 */
export async function getOrderDetailsTool({ callRow, args }) {
  const orderId = normalizeOrderId(args?.order_id);
  const phoneLast4 = normalizePhoneLast4(args?.phone_last4);

  if (!/^\d{4}$/.test(phoneLast4)) {
    return {
      success: false,
      verified: false,
      error: INVALID_PHONE_DIGITS_ERROR,
    };
  }

  if (!orderId) {
    return {
      success: false,
      verified: false,
      error: UNVERIFIED_ORDER_ERROR,
    };
  }

  const { data: order, error } = await supabase
    .from("orders")
    .select(
      "order_id, customer_name, phone_last4, product_name, order_value, payment_method, status, carrier, tracking_number, delivery_notes, delivered_at"
    )
    .eq("order_id", orderId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!order || order.phone_last4 !== phoneLast4) {
    return {
      success: false,
      verified: false,
      error: UNVERIFIED_ORDER_ERROR,
    };
  }

  const { error: updateErr } = await supabase
    .from("calls")
    .update({
      customer_verified: true,
      order_id: order.order_id,
      customer_name: order.customer_name,
    })
    .eq("id", callRow.id);

  if (updateErr) {
    throw updateErr;
  }

  return {
    success: true,
    verified: true,
    order: {
      order_id: order.order_id,
      customer_name: order.customer_name,
      product_name: order.product_name,
      order_value: Number(order.order_value),
      payment_method: order.payment_method,
      status: order.status,
      carrier: order.carrier,
      tracking_number: order.tracking_number,
      delivery_notes: order.delivery_notes,
      delivered_at: order.delivered_at,
    },
  };
}

/**
 * Tool: cancel_order(order_id, confirmation)
 * Requires:
 *  1. That order_id is already verified in this call.
 *  2. confirmation === true.
 *  3. Order status is 'Processing' (enforced via single conditional UPDATE).
 */
export async function cancelOrderTool({ callRow, args }) {
  const orderId = normalizeOrderId(args?.order_id);
  const confirmation = args?.confirmation === true;

  if (!orderId) {
    return {
      success: false,
      error: "order_id is required.",
    };
  }

  if (!callRow.customer_verified || callRow.order_id !== orderId) {
    return {
      success: false,
      error:
        "Order must be verified with the customer's last 4 phone digits in this call before cancellation.",
    };
  }

  if (!confirmation) {
    return {
      success: false,
      error:
        "Explicit customer confirmation (confirmation=true) is required to cancel an order.",
    };
  }

  const { data: updatedOrder, error: updateErr } = await supabase
    .from("orders")
    .update({ status: "Cancelled" })
    .eq("order_id", orderId)
    .eq("status", "Processing")
    .select("order_id, status, product_name, order_value, payment_method")
    .maybeSingle();

  if (updateErr) {
    throw updateErr;
  }

  if (!updatedOrder) {
    const { data: existingOrder, error: fetchErr } = await supabase
      .from("orders")
      .select("order_id, status")
      .eq("order_id", orderId)
      .maybeSingle();

    if (fetchErr) {
      throw fetchErr;
    }

    if (!existingOrder) {
      return {
        success: false,
        error: `Order ${orderId} was not found.`,
      };
    }

    return {
      success: false,
      error: `Order ${orderId} cannot be cancelled because its current status is ${existingOrder.status}. Only orders in Processing status can be cancelled.`,
    };
  }

  return {
    success: true,
    cancelled: true,
    order: {
      ...updatedOrder,
      order_value: Number(updatedOrder.order_value),
    },
  };
}

/**
 * Tool: transfer_to_human(reason, summary, customer_name?, order_id?)
 * Saves a human_handoffs record.
 * - If verified in this call: attaches verified order_id and customer_name from server state.
 * - If not verified: attaches normalised order_id if provided, without looking up customer_name.
 */
export async function transferToHumanTool({ callRow, args }) {
  const reason =
    typeof args?.reason === "string" ? args.reason.trim() : "";
  const summary =
    typeof args?.summary === "string" ? args.summary.trim() : "";

  if (!reason) {
    return {
      success: false,
      error: "reason is required for transfer_to_human.",
    };
  }

  const isVerified = Boolean(callRow.customer_verified && callRow.order_id);
  const statedOrderId = normalizeOrderId(args?.order_id) || null;
  const handoffOrderId = isVerified ? callRow.order_id : statedOrderId;
  const providedName =
    typeof args?.customer_name === "string" && args.customer_name.trim()
      ? args.customer_name.trim()
      : null;
  const customerName = isVerified
    ? callRow.customer_name || providedName
    : providedName;

  const { data: handoffRow, error: insertErr } = await supabase
    .from("human_handoffs")
    .insert({
      call_id: callRow.id,
      customer_name: customerName,
      order_id: handoffOrderId,
      reason,
      summary: summary || reason,
      status: "Pending",
    })
    .select("id, order_id, customer_name, reason, summary, status, created_at")
    .single();

  if (insertErr) {
    throw insertErr;
  }

  const { error: callUpdateErr } = await supabase
    .from("calls")
    .update({
      handed_off_to_human: true,
      resolution_status: "Handed Off",
      ...(customerName && !callRow.customer_name
        ? { customer_name: customerName }
        : {}),
    })
    .eq("id", callRow.id);

  if (callUpdateErr) {
    throw callUpdateErr;
  }

  return {
    success: true,
    handed_off: true,
    handoff_id: handoffRow.id,
    order_id: handoffRow.order_id,
    order_verified: isVerified,
    customer_name: handoffRow.customer_name,
    status: handoffRow.status,
  };
}
