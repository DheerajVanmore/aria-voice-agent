import "dotenv/config";
import http from "node:http";
import { PassThrough } from "node:stream";
import app from "../src/app.js";
import supabase from "../src/config/supabase.js";

function invokeApp({ method = "POST", url, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { ...headers };

    const rawBody = body ? JSON.stringify(body) : "";
    if (body) {
      req.headers["content-type"] = "application/json";
      req.headers["content-length"] = String(Buffer.byteLength(rawBody));
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      const text = Buffer.concat(chunks).toString("utf8");
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = text;
      }
      resolve({ status: res.statusCode, body: json });
      return origEnd(chunk, encoding, cb);
    };

    res.on("error", reject);
    app(req, res);

    if (rawBody) {
      req.push(rawBody);
    }
    req.push(null);
  });
}

async function runTests() {
  const secret = process.env.VAPI_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("VAPI_WEBHOOK_SECRET is not set in server/.env");
  }

  const runTag = Date.now();
  const fakeCallIds = [
    `test-call-unknown-${runTag}`,
    `test-call-wrong-digits-${runTag}`,
    `test-call-unverified-${runTag}`,
    `test-call-ord101-${runTag}`,
    `test-call-ord103-${runTag}`,
  ];

  const { data: ord103Before } = await supabase
    .from("orders")
    .select("status")
    .eq("order_id", "ORD-103")
    .single();

  try {
    const authHeaders = { "x-vapi-secret": secret };

    // 1. Wrong secret
    const r1 = await invokeApp({
      url: "/api/tools/vapi",
      headers: { "x-vapi-secret": "wrong-secret-value" },
      body: {
        message: {
          type: "tool-calls",
          call: { id: fakeCallIds[0] },
          toolCallList: [],
        },
      },
    });
    console.log("1. WRONG SECRET:", r1.status, JSON.stringify(r1.body));

    // 2. Unknown order ID
    const r2 = await invokeApp({
      url: "/api/tools/vapi",
      headers: authHeaders,
      body: {
        message: {
          type: "tool-calls",
          call: { id: fakeCallIds[0] },
          toolCallList: [
            {
              id: "tc-unknown",
              function: {
                name: "get_order_details",
                arguments: { order_id: "ORD-999", phone_last4: "1234" },
              },
            },
          ],
        },
      },
    });
    console.log("2. UNKNOWN ORDER ID:", r2.status, JSON.stringify(r2.body));

    // 3. Wrong phone digits
    const r3 = await invokeApp({
      url: "/api/tools/vapi",
      headers: authHeaders,
      body: {
        message: {
          type: "tool-calls",
          call: { id: fakeCallIds[1] },
          toolCallList: [
            {
              id: "tc-wrong-digits",
              function: {
                name: "get_order_details",
                arguments: { order_id: "ORD-101", phone_last4: "0000" },
              },
            },
          ],
        },
      },
    });
    console.log("3. WRONG PHONE DIGITS:", r3.status, JSON.stringify(r3.body));

    // 4. Cancel without verification
    const r4 = await invokeApp({
      url: "/api/tools/vapi",
      headers: authHeaders,
      body: {
        message: {
          type: "tool-calls",
          call: { id: fakeCallIds[2] },
          toolCallList: [
            {
              id: "tc-cancel-unverified",
              function: {
                name: "cancel_order",
                arguments: { order_id: "ORD-103", confirmation: true },
              },
            },
          ],
        },
      },
    });
    console.log("4. CANCEL WITHOUT VERIFICATION:", r4.status, JSON.stringify(r4.body));

    // 5. Verify ORD-101 then attempt cancel ORD-101 (refused: Out for Delivery)
    const r5 = await invokeApp({
      url: "/api/tools/vapi",
      headers: authHeaders,
      body: {
        message: {
          type: "tool-calls",
          call: { id: fakeCallIds[3] },
          toolCallList: [
            {
              id: "tc-verify-101",
              function: {
                name: "get_order_details",
                arguments: { order_id: "ORD-101", phone_last4: "4321" },
              },
            },
            {
              id: "tc-cancel-101",
              function: {
                name: "cancel_order",
                arguments: { order_id: "ORD-101", confirmation: true },
              },
            },
          ],
        },
      },
    });
    console.log("5. CANCEL ORD-101:", r5.status, JSON.stringify(r5.body));

    // 6. Verify ORD-103, cancel it, then attempt to cancel the already-cancelled order
    const r6a = await invokeApp({
      url: "/api/tools/vapi",
      headers: authHeaders,
      body: {
        message: {
          type: "tool-calls",
          call: { id: fakeCallIds[4] },
          toolCallList: [
            {
              id: "tc-verify-103",
              function: {
                name: "get_order_details",
                arguments: { order_id: "ORD-103", phone_last4: "1177" },
              },
            },
            {
              id: "tc-cancel-103-first",
              function: {
                name: "cancel_order",
                arguments: { order_id: "ORD-103", confirmation: true },
              },
            },
          ],
        },
      },
    });
    console.log("6a. CANCEL ORD-103 (SETUP):", r6a.status, JSON.stringify(r6a.body));

    const r6b = await invokeApp({
      url: "/api/tools/vapi",
      headers: authHeaders,
      body: {
        message: {
          type: "tool-calls",
          call: { id: fakeCallIds[4] },
          toolCallList: [
            {
              id: "tc-cancel-103-repeat",
              function: {
                name: "cancel_order",
                arguments: { order_id: "ORD-103", confirmation: true },
              },
            },
          ],
        },
      },
    });
    console.log("6b. CANCEL ALREADY CANCELLED ORDER:", r6b.status, JSON.stringify(r6b.body));
  } finally {
    // Restore ORD-103 to its original status
    if (ord103Before?.status) {
      await supabase
        .from("orders")
        .update({ status: ord103Before.status })
        .eq("order_id", "ORD-103");
    }

    // Delete only the test tool_logs and fake test calls
    const { data: testCalls } = await supabase
      .from("calls")
      .select("id")
      .in("provider_call_id", fakeCallIds);

    const testCallUuids = (testCalls || []).map((c) => c.id);
    if (testCallUuids.length > 0) {
      await supabase.from("tool_logs").delete().in("call_id", testCallUuids);
      await supabase.from("calls").delete().in("id", testCallUuids);
    }
    console.log("CLEANUP_COMPLETE");
  }
}

runTests().catch((err) => {
  console.error("TEST_SCRIPT_ERROR:", err);
  process.exit(1);
});
