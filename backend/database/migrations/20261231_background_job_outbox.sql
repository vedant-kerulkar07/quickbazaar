CREATE TABLE IF NOT EXISTS background_job_outbox (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    event_id CHAR(36) NOT NULL,
    event_type VARCHAR(40) NOT NULL,
    aggregate_id BIGINT UNSIGNED NOT NULL,
    aggregate_version INT UNSIGNED NULL,
    event_status VARCHAR(24) NOT NULL DEFAULT 'pending',
    attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
    publish_attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lock_token CHAR(36) NULL,
    lease_until TIMESTAMP NULL,
    published_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    last_error_code VARCHAR(100) NULL,
    last_error_message TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_background_outbox_event_id (event_id),
    KEY idx_background_outbox_dispatch (
        event_status,
        next_attempt_at,
        lease_until,
        id
    ),
    KEY idx_background_outbox_aggregate (
        event_type,
        aggregate_id,
        aggregate_version,
        event_status
    ),
    CONSTRAINT chk_background_outbox_type CHECK (
        event_type IN ('product_verification', 'delivery_assignment')
    ),
    CONSTRAINT chk_background_outbox_status CHECK (
        event_status IN (
            'pending', 'publishing', 'published', 'processing',
            'retrying', 'completed', 'failed'
        )
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS background_job_qstash_signatures (
    signature_hash CHAR(64) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (signature_hash),
    KEY idx_qstash_signature_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
