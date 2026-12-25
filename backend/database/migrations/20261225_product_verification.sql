-- Migration: Add AI product verification state, history and durable queue.
-- Run manually against a backup/test database before deployment.

CREATE TABLE IF NOT EXISTS product_verifications (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    product_id BIGINT UNSIGNED NOT NULL,
    shop_id BIGINT UNSIGNED NOT NULL,
    shop_owner_id BIGINT UNSIGNED NOT NULL,
    verification_status VARCHAR(32) NOT NULL,
    revision_number INT UNSIGNED NOT NULL DEFAULT 1,
    revision_hash CHAR(64) NOT NULL,
    ai_score DECIMAL(5,4) NULL,
    model_name VARCHAR(150) NULL,
    attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
    mandatory_checks_passed BOOLEAN NOT NULL DEFAULT FALSE,
    ai_result_json JSON NULL,
    reasons_json JSON NULL,
    warnings_json JSON NULL,
    suggestions_json JSON NULL,
    admin_decision VARCHAR(32) NULL,
    admin_id BIGINT UNSIGNED NULL,
    admin_note TEXT NULL,
    decided_at TIMESTAMP NULL,
    last_error_code VARCHAR(100) NULL,
    last_error_message TEXT NULL,
    submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_product_verifications_product (product_id),
    KEY idx_product_verifications_status (verification_status),
    KEY idx_product_verifications_owner_status (shop_owner_id, verification_status),
    KEY idx_product_verifications_shop (shop_id),
    KEY idx_product_verifications_admin (admin_id),
    KEY idx_product_verifications_revision (product_id, revision_hash),
    CONSTRAINT fk_product_verifications_product
        FOREIGN KEY (product_id) REFERENCES products(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_product_verifications_shop
        FOREIGN KEY (shop_id) REFERENCES shops(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_product_verifications_owner
        FOREIGN KEY (shop_owner_id) REFERENCES users(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_product_verifications_admin
        FOREIGN KEY (admin_id) REFERENCES users(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_product_verification_status CHECK (
        verification_status IN (
            'PENDING_AI',
            'AI_PROCESSING',
            'AUTO_APPROVED',
            'NEEDS_ADMIN_REVIEW',
            'ADMIN_APPROVED',
            'ADMIN_REJECTED',
            'CORRECTION_REQUESTED',
            'AI_FAILED'
        )
    ),
    CONSTRAINT chk_product_verification_score CHECK (
        ai_score IS NULL OR ai_score BETWEEN 0 AND 1
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS product_verification_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    product_id BIGINT UNSIGNED NOT NULL,
    verification_id BIGINT UNSIGNED NOT NULL,
    revision_number INT UNSIGNED NOT NULL,
    revision_hash CHAR(64) NOT NULL,
    event_type VARCHAR(32) NOT NULL,
    event_status VARCHAR(32) NOT NULL,
    attempt_number INT UNSIGNED NULL,
    ai_score DECIMAL(5,4) NULL,
    model_name VARCHAR(150) NULL,
    original_snapshot_json JSON NOT NULL,
    ai_result_json JSON NULL,
    reasons_json JSON NULL,
    warnings_json JSON NULL,
    suggestions_json JSON NULL,
    admin_id BIGINT UNSIGNED NULL,
    admin_decision VARCHAR(32) NULL,
    admin_note TEXT NULL,
    error_code VARCHAR(100) NULL,
    error_message TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    decided_at TIMESTAMP NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_verification_history_attempt (verification_id, revision_number, attempt_number),
    KEY idx_verification_history_product_created (product_id, created_at),
    KEY idx_verification_history_status (event_status),
    KEY idx_verification_history_admin (admin_id),
    CONSTRAINT fk_verification_history_product
        FOREIGN KEY (product_id) REFERENCES products(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_verification_history_verification
        FOREIGN KEY (verification_id) REFERENCES product_verifications(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_verification_history_admin
        FOREIGN KEY (admin_id) REFERENCES users(id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS product_verification_jobs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    product_id BIGINT UNSIGNED NOT NULL,
    verification_id BIGINT UNSIGNED NOT NULL,
    revision_number INT UNSIGNED NOT NULL,
    revision_hash CHAR(64) NOT NULL,
    job_status VARCHAR(32) NOT NULL,
    priority INT UNSIGNED NOT NULL DEFAULT 100,
    attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
    max_attempts INT UNSIGNED NOT NULL DEFAULT 5,
    next_attempt_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    locked_by VARCHAR(100) NULL,
    lock_token CHAR(36) NULL,
    locked_at TIMESTAMP NULL,
    lease_until TIMESTAMP NULL,
    last_error_code VARCHAR(100) NULL,
    last_error_message TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_verification_jobs_product (product_id),
    KEY idx_verification_jobs_claim (
        job_status,
        next_attempt_at,
        priority,
        lease_until
    ),
    KEY idx_verification_jobs_verification (verification_id),
    KEY idx_verification_jobs_revision (product_id, revision_hash),
    CONSTRAINT fk_verification_jobs_product
        FOREIGN KEY (product_id) REFERENCES products(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_verification_jobs_verification
        FOREIGN KEY (verification_id) REFERENCES product_verifications(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_verification_jobs_status CHECK (
        job_status IN ('pending', 'processing', 'retrying', 'failed', 'completed')
    ),
    CONSTRAINT chk_verification_jobs_attempt_limit CHECK (
        max_attempts > 0 AND attempt_count <= max_attempts
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
