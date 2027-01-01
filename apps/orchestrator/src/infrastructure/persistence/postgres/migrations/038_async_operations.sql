-- 038_async_operations.sql
-- Persists request-scoped async HTTP operation envelopes (AsyncOperationRegistry)
-- with TTL expiry for restart durability and multi-replica polling (#239).

CREATE TABLE IF NOT EXISTS async_operations (
    operation_id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL,
    kind VARCHAR(128) NOT NULL,
    status VARCHAR(32) NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
    started_at TIMESTAMPTZ NOT NULL,
    finished_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    error_message TEXT,
    result_json JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_async_operations_product_started
    ON async_operations(product_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_async_operations_expires_at
    ON async_operations(expires_at);
