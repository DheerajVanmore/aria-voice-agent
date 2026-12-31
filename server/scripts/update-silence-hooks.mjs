import "dotenv/config";

const VAPI_API_BASE = "https://api.vapi.ai";
const assistantId = process.env.VAPI_ASSISTANT_ID?.trim();
const vapiPrivateKey =
  process.env.VAPI_PRIVATE_KEY || process.env.VAPI_API_KEY;

if (!assistantId || !vapiPrivateKey) {
  throw new Error(
    "VAPI_ASSISTANT_ID and VAPI_PRIVATE_KEY (or VAPI_API_KEY) must be set in server/.env"
  );
}

const hooks = [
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

const patchRes = await fetch(
  `${VAPI_API_BASE}/assistant/${encodeURIComponent(assistantId)}`,
  {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${vapiPrivateKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      hooks,
      silenceTimeoutSeconds: 45,
    }),
  }
);

const patchBody = await patchRes.json().catch(() => ({}));
if (!patchRes.ok) {
  console.error("PATCH_FAILED:", patchRes.status, JSON.stringify(patchBody));
  process.exit(1);
}

console.log("PATCH_STATUS:", patchRes.status);

const getRes = await fetch(
  `${VAPI_API_BASE}/assistant/${encodeURIComponent(assistantId)}`,
  {
    method: "GET",
    headers: {
      Authorization: `Bearer ${vapiPrivateKey}`,
    },
  }
);

const getBody = await getRes.json().catch(() => ({}));
if (!getRes.ok) {
  console.error("GET_FAILED:", getRes.status, JSON.stringify(getBody));
  process.exit(1);
}

console.log("GET_STATUS:", getRes.status);
console.log("SILENCE_TIMEOUT_SECONDS:", getBody.silenceTimeoutSeconds);
console.log("HOOKS:", JSON.stringify(getBody.hooks, null, 2));
