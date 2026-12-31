# ARIA — Aura Skincare AI Voice Customer Support

ARIA is a full-stack AI voice customer support web application built for **Aura Skincare**. Customers can speak with Aria in real time to check order status, request eligible order cancellations, or escalate issues to a human support agent, while support managers can configure Aria's voice/style, inspect call transcripts and tool logs, and monitor resolution metrics.

## Live Deployment

- **Frontend (Vercel):** `<your-vercel-app-url>` *(e.g. `https://aria-voice-agent.vercel.app`)*
- **Backend (Render):** `<your-render-service-url>` *(e.g. `https://aria-backend.onrender.com`, health check at `/health`)*

## Features

- **Real-Time Voice Support (`CallPanel` + `useVapi`)**
  - Connects to Vapi over WebRTC via `@vapi-ai/web` with `Ready`, `Connecting`, `Listening`, `Thinking`, `Speaking`, and `Ended` states.
  - Displays a live, auto-scrolling transcript with speaker labels, timestamps, and per-reply response times measured from customer speech end to Aria speech start.
  - Handles blocked/missing microphone errors, unreachable backend errors, and a 15-second connection timeout with retry support.
  - Includes two-stage `customer.speech.timeout` silence handling (10 s bilingual check-in, 20 s goodbye + `endCall`).
- **Verified Backend Order Tools (`/api/tools/vapi`)**
  - `get_order_details(order_id, phone_last4)`: Normalizes order IDs and spoken/spaced phone digits; returns details only when both match and marks the call verified in PostgreSQL.
  - `cancel_order(order_id, confirmation)`: Requires prior verification in the same call, `confirmation === true`, and `Processing` status via an atomic conditional `UPDATE`.
  - `transfer_to_human(reason, summary, customer_name?, order_id?)`: Records a `human_handoffs` entry (attaching verified customer/order info from server state, or normalized unverified order ID when unverified) and surfaces a live handoff banner on screen.
- **Voice & Persona Configuration (`SettingsPanel`)**
  - Persists speaking speed (`0.7`–`1.2`), tone (`Friendly`, `Formal`, `Empathetic`), ElevenLabs voice (`Sarah` / `Matilda` with `eleven_flash_v2_5` and local MP3 preview buttons), language (`Auto`, `English`, `Hindi`, `Hinglish`), response length (`Short`, `Detailed`), and optional custom instructions (`<= 1000` chars) to Supabase `agent_settings`.
  - Applies saved settings at call start via `assistantOverrides` (including language-specific `firstMessage` greetings) and mid-call via `add-message` (prompt/style changes) or Live Call Control `handoff` (voice/speed changes).
- **Demo Test Orders & Reset (`DemoOrdersBox`)**
  - Lists the six assessment orders (`ORD-101`–`ORD-106`) with last-4 phone digits and live status, refreshing after tool calls and offering a confirmed **Reset demo data** action (`POST /api/orders/reset`) without deleting call history.
- **Call History (`CallHistoryPanel`)**
  - Lists finalized calls (`CALL-0001` format, newest first) with intent, order ID, resolution status, and language, plus a detail view showing the structured record, voice settings, handoff details, timestamped transcript with Aria response times, and tool execution logs.
- **Manager Dashboard (`ManagerDashboardPanel`)**
  - Server-calculated metrics (`GET /api/calls/metrics`) showing calls handled, resolved share (`Resolved / finished calls`), handed-off count, top customer intents, and a follow-up queue for `Unresolved` and `Handed Off` calls.

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS 4, `@vapi-ai/web`, `axios`, `lucide-react`
- **Backend:** Node.js (ES Modules), Express 5, `zod`, `helmet`, `cors`, `morgan`, `dotenv`
- **Database:** Supabase PostgreSQL (`@supabase/supabase-js`)
- **Voice & Telephony:** Vapi Web SDK, Vapi Live Call Control, Vapi Function Tool Webhooks, ElevenLabs TTS (`eleven_flash_v2_5`)

## Architecture

```mermaid
flowchart LR
  User["Customer / Manager Browser"] -->|"React + Vite + Tailwind"| Client["Client App (Vercel)"]
  Client <-->|"WebRTC Audio & Events"| Vapi["Vapi Voice Platform"]
  Client -->|"REST /api/settings, /api/orders, /api/calls"| Server["Express API (Render)"]
  Vapi -->|"POST /api/tools/vapi (x-vapi-secret)"| Server
  Server -->|"GET /call/:id, /assistant/:id & controlUrl"| Vapi
  Server -->|"@supabase/supabase-js (HTTPS)"| DB["Supabase PostgreSQL"]
```

## Setup Steps

### 1. Database Setup (Supabase PostgreSQL)
Run the SQL files in order inside the **Supabase SQL Editor**:
1. [`server/database/schema.sql`](server/database/schema.sql) — Creates `orders`, `agent_settings`, `calls`, `transcripts`, `tool_logs`, `human_handoffs`, indexes, and RLS settings.
2. [`server/database/migrations/001_add_call_number_and_voice_settings.sql`](server/database/migrations/001_add_call_number_and_voice_settings.sql) — Adds `call_number` sequence/column and `voice_settings` JSONB column to `calls`.
3. [`server/database/seed.sql`](server/database/seed.sql) — Inserts the default `agent_settings` row and the six sample orders (`ORD-101`–`ORD-106`).

### 2. Vapi Assistant & Tools Configuration
1. Create or open your Vapi Assistant (e.g. `Aria - Aura Skincare Support`) with system prompt placeholders `{{tone_instruction}}`, `{{length_instruction}}`, `{{language_instruction}}`, and `{{custom_instructions}}`.
2. Attach a Vapi Structured Output named **`call_analysis`** returning `customer_intent`, `language`, `customer_sentiment`, and `call_summary`.
3. Create the three Function Tools (`get_order_details`, `cancel_order`, `transfer_to_human`) and attach them to the assistant. Point their Server URL to `<PUBLIC_SERVER_URL>/api/tools/vapi` with header `x-vapi-secret: <VAPI_WEBHOOK_SECRET>` (you can automate updating the URLs after deployment using `server/scripts/update-vapi-tools-url.mjs`).
4. Optionally run `node scripts/update-silence-hooks.mjs` in `server/` to apply the `customer.speech.timeout` hooks and `silenceTimeoutSeconds: 45` to your saved assistant.

### 3. Local Development
1. Copy environment templates and fill in your credentials:
   - `server/.env.example` → `server/.env`
   - `client/.env.example` → `client/.env`
2. Start the backend:
   ```bash
   cd server
   npm install
   npm run dev
   ```
3. Start the frontend:
   ```bash
   cd client
   npm install
   npm run dev
   ```
4. Place voice preview audio files at `client/public/voice-previews/sarah.mp3` and `client/public/voice-previews/matilda.mp3` if you want in-browser voice previews.

## Environment Variables

### Backend (`server/.env.example`)
| Variable | Purpose |
| :--- | :--- |
| `PORT` | HTTP port (`5000` locally; provided by Render in production) |
| `NODE_ENV` | `development` or `production` |
| `CLIENT_URL` | Allowed CORS origin(s), comma-separated (e.g. `https://your-app.vercel.app`) |
| `PUBLIC_SERVER_URL` | Public backend URL used by `scripts/update-vapi-tools-url.mjs` |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Supabase service role key (server-only, never exposed to client) |
| `VAPI_API_KEY` | Vapi private API key (`VAPI_PRIVATE_KEY` is also accepted) |
| `VAPI_WEBHOOK_SECRET` | Shared secret verified in `x-vapi-secret` on `/api/tools/*` |
| `VAPI_ASSISTANT_ID` | Vapi Assistant UUID matching `VITE_VAPI_ASSISTANT_ID` |

### Frontend (`client/.env.example`)
| Variable | Purpose |
| :--- | :--- |
| `VITE_API_BASE_URL` | Backend API base URL (e.g. `https://your-backend.onrender.com/api`) |
| `VITE_VAPI_PUBLIC_KEY` | Vapi Public Key for `@vapi-ai/web` |
| `VITE_VAPI_ASSISTANT_ID` | Vapi Assistant UUID |

## Manager Dashboard

The Manager Dashboard helps support leads and operations managers monitor Aria's real-world effectiveness at a glance without manually reading every transcript. By surfacing resolved share, escalation volume, top customer intents, and a clickable follow-up queue of `Unresolved` and `Handed Off` calls, managers can quickly spot recurring customer issues and jump straight into the exact call record that needs human action.

## Known Limitations

- **No Manager Authentication / Login:** All views (`Live Support`, `Call History`, `Manager Dashboard`) and backend endpoints are open without user login or role-based access control.
- **Demo Order Data Only:** Order verification and cancellation operate on the six seeded Supabase records; there is no live e-commerce, payment gateway, or shipping carrier integration.
- **Public URL Required for Webhooks & Handoff:** Vapi tool webhooks (`/api/tools/vapi`) and mid-call voice/speed `handoff` require the backend to be reachable at a public HTTPS URL (e.g. Render), not `localhost`.
- **Vapi Public Key Override Permissions:** Starting calls with client-side `assistantOverrides.voice` requires a Vapi Public Key that permits overrides (otherwise `/call/web` returns `403`).
- **Voice Preview Audio Assets:** The Settings panel's Preview buttons expect static files at `/voice-previews/sarah.mp3` and `/voice-previews/matilda.mp3`, which are not bundled in the repository.
