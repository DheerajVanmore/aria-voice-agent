import "dotenv/config";

const VAPI_API_BASE = "https://api.vapi.ai";

const publicServerUrl = (
  process.env.PUBLIC_SERVER_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  ""
)
  .trim()
  .replace(/\/+$/, "");

const assistantId = process.env.VAPI_ASSISTANT_ID?.trim();
const vapiPrivateKey =
  process.env.VAPI_PRIVATE_KEY || process.env.VAPI_API_KEY;
const webhookSecret = process.env.VAPI_WEBHOOK_SECRET?.trim();

if (!publicServerUrl) {
  throw new Error(
    "PUBLIC_SERVER_URL (or RENDER_EXTERNAL_URL) is required, e.g. https://aria-backend.onrender.com"
  );
}

if (!assistantId || !vapiPrivateKey) {
  throw new Error(
    "VAPI_ASSISTANT_ID and VAPI_PRIVATE_KEY (or VAPI_API_KEY) must be set"
  );
}

const targetToolUrl = `${publicServerUrl}/api/tools/vapi`;

const assistantRes = await fetch(
  `${VAPI_API_BASE}/assistant/${encodeURIComponent(assistantId)}`,
  {
    method: "GET",
    headers: {
      Authorization: `Bearer ${vapiPrivateKey}`,
    },
  }
);

const assistant = await assistantRes.json().catch(() => ({}));
if (!assistantRes.ok) {
  throw new Error(
    `Failed to fetch assistant (${assistantRes.status}): ${assistant?.message || "Unknown error"}`
  );
}

const toolIds = assistant?.model?.toolIds;
if (!Array.isArray(toolIds) || toolIds.length === 0) {
  throw new Error("No model.toolIds found on the configured assistant");
}

for (const toolId of toolIds) {
  const getToolRes = await fetch(
    `${VAPI_API_BASE}/tool/${encodeURIComponent(toolId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${vapiPrivateKey}`,
      },
    }
  );
  const existingTool = await getToolRes.json().catch(() => ({}));
  if (!getToolRes.ok) {
    throw new Error(
      `Failed to fetch tool ${toolId} (${getToolRes.status}): ${existingTool?.message || "Unknown error"}`
    );
  }

  const nextServer = {
    ...(existingTool.server || {}),
    url: targetToolUrl,
    ...(webhookSecret ? { secret: webhookSecret } : {}),
  };

  const patchRes = await fetch(
    `${VAPI_API_BASE}/tool/${encodeURIComponent(toolId)}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${vapiPrivateKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ server: nextServer }),
    }
  );

  const patchData = await patchRes.json().catch(() => ({}));
  if (!patchRes.ok) {
    throw new Error(
      `Failed to update tool ${toolId} (${patchRes.status}): ${patchData?.message || "Unknown error"}`
    );
  }

  console.log(
    `UPDATED_TOOL ${toolId} (${patchData.function?.name || existingTool.function?.name || "tool"}) -> ${patchData.server?.url || targetToolUrl}`
  );
}
