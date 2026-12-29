-- Migration: add admin-managed shop delivery coverage.
--
-- Manual migration instructions:
-- 1. Back up the target database and test this migration against a fresh
--    database copy using the target MySQL version and the production `shops`
--    table definition.
-- 2. Run the UP statements below. This migration creates empty tables only;
--    it does not configure or backfill existing shops.
-- 3. To roll back, first disable coverage in the application, then run the
--    DOWN statements at the end of this file.
--
-- Application-service invariant for Commit 2:
-- `postal` and `combined` coverage modes require at least one active row in
-- `shop_delivery_postal_codes`. MySQL CHECK constraints cannot enforce this
-- cross-table requirement; the admin coverage service must validate it
-- transactionally. Do not add a trigger for this invariant.

-- UP
CREATE TABLE IF NOT EXISTS shop_delivery_coverage (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    shop_id BIGINT UNSIGNED NOT NULL,
    coverage_mode ENUM('postal', 'radius', 'combined') NOT NULL,
    delivery_radius_meters INT UNSIGNED NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_shop_delivery_coverage_shop (shop_id),
    KEY idx_shop_delivery_coverage_active_mode (
        is_active,
        coverage_mode,
        shop_id
    ),
    CONSTRAINT fk_shop_delivery_coverage_shop
        FOREIGN KEY (shop_id) REFERENCES shops(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_shop_delivery_radius
        CHECK (
            (
                coverage_mode = 'postal'
                AND delivery_radius_meters IS NULL
            )
            OR (
                coverage_mode IN ('radius', 'combined')
                AND delivery_radius_meters IS NOT NULL
                AND delivery_radius_meters BETWEEN 1 AND 1000000
            )
        )
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS shop_delivery_postal_codes (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    shop_id BIGINT UNSIGNED NOT NULL,
    postal_code VARCHAR(10) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_shop_delivery_postal_code (
        shop_id,
        postal_code
    ),
    KEY idx_shop_delivery_postal_lookup (
        postal_code,
        is_active,
        shop_id
    ),
    CONSTRAINT fk_shop_delivery_postal_shop
        FOREIGN KEY (shop_id) REFERENCES shops(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_shop_delivery_postal_code
        CHECK (CHAR_LENGTH(TRIM(postal_code)) BETWEEN 1 AND 10)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- DOWN (run manually only after coverage is disabled):
-- DROP TABLE IF EXISTS shop_delivery_postal_codes;
-- DROP TABLE IF EXISTS shop_delivery_coverage;
