-- Migration: require customer queries to match approval to the current product revision.
-- Apply after 20261225_product_verification.sql, against a backup/test database first.

ALTER TABLE products
    ADD COLUMN verification_revision_number INT UNSIGNED NULL
        AFTER product_image,
    ADD COLUMN verification_revision_hash CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NULL
        AFTER verification_revision_number;

UPDATE products p
INNER JOIN product_verifications pv
    ON pv.product_id = p.id
SET p.verification_revision_number = pv.revision_number,
    p.verification_revision_hash = pv.revision_hash;
