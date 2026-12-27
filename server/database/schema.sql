-- =========================================
-- ARIA VOICE AGENT - DATABASE SCHEMA
-- =========================================

-- 1. ORDERS
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id VARCHAR(30) UNIQUE NOT NULL,
    customer_name VARCHAR(100) NOT NULL,
    phone_last4 VARCHAR(4) NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    order_value NUMERIC(10,2) NOT NULL,
    payment_method VARCHAR(20) NOT NULL,
    status VARCHAR(30) NOT NULL,
    carrier VARCHAR(50),
    tracking_number VARCHAR(100),
    delivery_notes TEXT,
    delivered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT valid_payment_method
      CHECK (payment_method IN ('Prepaid', 'COD')),

    CONSTRAINT valid_order_status
      CHECK (status IN (
        'Processing',
        'Shipped',
        'Out for Delivery',
        'Delivered',
        'Cancelled'
      ))
);

-- 2. AGENT SETTINGS
CREATE TABLE IF NOT EXISTS agent_settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    speed NUMERIC(2,1) DEFAULT 1.0,
    tone VARCHAR(30) DEFAULT 'Friendly',
    voice VARCHAR(100) DEFAULT 'voice_1',
    language VARCHAR(30) DEFAULT 'Auto',
    reply_length VARCHAR(20) DEFAULT 'Short',
    custom_instructions TEXT DEFAULT '',
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT valid_speed
      CHECK (speed BETWEEN 0.7 AND 1.3),

    CONSTRAINT valid_tone
      CHECK (tone IN ('Friendly', 'Formal', 'Empathetic')),

    CONSTRAINT valid_language
      CHECK (language IN ('Auto', 'English', 'Hindi', 'Hinglish')),

    CONSTRAINT valid_reply_length
      CHECK (reply_length IN ('Short', 'Detailed'))
);

-- 3. CALL RECORDS
CREATE TABLE IF NOT EXISTS calls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_call_id VARCHAR(150) UNIQUE,
    customer_name VARCHAR(100),
    order_id VARCHAR(30),
    intent VARCHAR(100),
    language VARCHAR(30),
    customer_verified BOOLEAN DEFAULT FALSE,
    resolution_status VARCHAR(30) DEFAULT 'Pending',
    customer_sentiment VARCHAR(30),
    handed_off_to_human BOOLEAN DEFAULT FALSE,
    call_summary TEXT,
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ,

    CONSTRAINT valid_resolution_status
      CHECK (resolution_status IN (
        'Pending',
        'Resolved',
        'Unresolved',
        'Handed Off'
      ))
);

-- 4. TRANSCRIPTS
CREATE TABLE IF NOT EXISTS transcripts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id UUID NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    speaker VARCHAR(20) NOT NULL,
    message TEXT NOT NULL,
    response_time_ms INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT valid_speaker
      CHECK (speaker IN ('user', 'assistant', 'system'))
);

-- 5. TOOL EXECUTION LOGS
CREATE TABLE IF NOT EXISTS tool_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id UUID REFERENCES calls(id) ON DELETE SET NULL,
    tool_name VARCHAR(100) NOT NULL,
    arguments JSONB DEFAULT '{}'::jsonb,
    result JSONB DEFAULT '{}'::jsonb,
    success BOOLEAN DEFAULT FALSE,
    error_message TEXT,
    executed_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. HUMAN HANDOFF RECORDS
CREATE TABLE IF NOT EXISTS human_handoffs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id UUID NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    customer_name VARCHAR(100),
    order_id VARCHAR(30),
    reason TEXT NOT NULL,
    summary TEXT,
    status VARCHAR(30) DEFAULT 'Pending',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_orders_order_id
ON orders(order_id);

CREATE INDEX IF NOT EXISTS idx_calls_started_at
ON calls(started_at DESC);

CREATE INDEX IF NOT EXISTS idx_transcripts_call_id
ON transcripts(call_id);

CREATE INDEX IF NOT EXISTS idx_tool_logs_call_id
ON tool_logs(call_id);

CREATE INDEX IF NOT EXISTS idx_handoffs_call_id
ON human_handoffs(call_id);

-- ROW LEVEL SECURITY
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tool_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE human_handoffs ENABLE ROW LEVEL SECURITY;

-- DEFAULT PRIVILEGES FOR SERVICE ROLE
ALTER DEFAULT PRIVILEGES IN SCHEMA public
GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
GRANT USAGE, SELECT
ON SEQUENCES TO service_role;

