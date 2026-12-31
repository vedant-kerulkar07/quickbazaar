import pool from "../config/database.js";
import {
    createProductRevisionSnapshot,
    createProductRevisionHash
} from "../utils/productRevision.js";
import { insertBackgroundJobOutboxEvent } from "./backgroundJobOutboxModel.js";

export const getProductForVerification = async (productId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT p.*,
                c.category_name,
                s.shop_owner_id
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         INNER JOIN shops s ON s.id = p.shop_id
         WHERE p.id = ?
         LIMIT 1`,
        [productId]
    );
    return rows[0] || null;
};

export const getActiveCategoriesForVerification = async () => {
    const [rows] = await pool.execute(
        `SELECT id, category_name, slug
         FROM categories
         WHERE status = 'active'
         ORDER BY category_name`
    );
    return rows;
};

export const getDuplicateRisk = async (product) => {
    const normalizedName = String(product.product_name || "")
        .trim()
        .toLowerCase();
    if (!normalizedName) return true;

    const [rows] = await pool.execute(
        `SELECT id
         FROM products
         WHERE shop_id = ?
           AND id <> ?
           AND LOWER(TRIM(product_name)) = ?
         LIMIT 1`,
        [product.shop_id, product.id, normalizedName]
    );
    return rows.length > 0;
};

export const initializeProductVerification = async (
    connection,
    productId,
    shopId,
    shopOwnerId,
    product
) => {
    const snapshot = createProductRevisionSnapshot(product);
    const revisionHash = createProductRevisionHash({
        ...snapshot,
        category_id: snapshot.category_id
    });

    await connection.execute(
        `INSERT INTO product_verifications (
            product_id, shop_id, shop_owner_id,
            verification_status, revision_number, revision_hash,
            attempt_count, mandatory_checks_passed
         ) VALUES (?, ?, ?, 'PENDING_AI', 1, ?, 0, FALSE)
         ON DUPLICATE KEY UPDATE
            verification_status = 'PENDING_AI',
            revision_number = revision_number + 1,
            revision_hash = VALUES(revision_hash),
            ai_score = NULL,
            model_name = NULL,
            attempt_count = 0,
            mandatory_checks_passed = FALSE,
            ai_result_json = NULL,
            reasons_json = NULL,
            warnings_json = NULL,
            suggestions_json = NULL,
            admin_decision = NULL,
            admin_id = NULL,
            admin_note = NULL,
            decided_at = NULL,
            last_error_code = NULL,
            last_error_message = NULL,
            updated_at = CURRENT_TIMESTAMP`,
        [productId, shopId, shopOwnerId, revisionHash]
    );

    const [verificationRows] = await connection.execute(
        `SELECT id, revision_number
         FROM product_verifications
         WHERE product_id = ?
         LIMIT 1
         FOR UPDATE`,
        [productId]
    );
    const verification = verificationRows[0];

    await connection.execute(
        `INSERT INTO product_verification_history (
            product_id, verification_id, revision_number, revision_hash,
            event_type, event_status, attempt_number,
            original_snapshot_json
         ) VALUES (?, ?, ?, ?, 'SUBMITTED', 'PENDING_AI', NULL, ?)`,
        [
            productId,
            verification.id,
            verification.revision_number,
            revisionHash,
            JSON.stringify(snapshot)
        ]
    );

    await connection.execute(
        `INSERT INTO product_verification_jobs (
            product_id, verification_id, revision_number, revision_hash,
            job_status, priority, attempt_count, max_attempts,
            next_attempt_at
         ) VALUES (?, ?, ?, ?, 'pending', 100, 0, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE
            verification_id = VALUES(verification_id),
            revision_number = VALUES(revision_number),
            revision_hash = VALUES(revision_hash),
            job_status = 'pending',
            priority = 100,
            attempt_count = 0,
            next_attempt_at = CURRENT_TIMESTAMP,
            locked_by = NULL,
            lock_token = NULL,
            locked_at = NULL,
            lease_until = NULL,
            last_error_code = NULL,
            last_error_message = NULL,
            updated_at = CURRENT_TIMESTAMP`,
        [
            productId,
            verification.id,
            verification.revision_number,
            revisionHash,
            Math.min(
                Math.max(Number.parseInt(process.env.AI_PRODUCT_JOB_MAX_ATTEMPTS || "5", 10) || 5, 1),
                10
            )
        ]
    );

    await insertBackgroundJobOutboxEvent(connection, {
        eventType: "product_verification",
        aggregateId: productId,
        aggregateVersion: verification.revision_number
    });

    return {
        verificationId: verification.id,
        revisionNumber: verification.revision_number,
        revisionHash
    };
};

export const resetProductVerificationForRevision = async (
    connection,
    productId,
    shopId,
    shopOwnerId,
    product
) => {
    const snapshot = createProductRevisionSnapshot(product);
    const revisionHash = createProductRevisionHash(snapshot);

    const [jobRows] = await connection.execute(
        `SELECT id
         FROM product_verification_jobs
         WHERE product_id = ?
         FOR UPDATE`,
        [productId]
    );

    const [verificationRows] = await connection.execute(
        `SELECT id, revision_number, verification_status
         FROM product_verifications
         WHERE product_id = ?
         FOR UPDATE`,
        [productId]
    );

    if (!verificationRows.length) {
        return initializeProductVerification(
            connection,
            productId,
            shopId,
            shopOwnerId,
            product
        );
    }

    const verification = verificationRows[0];
    if (verification.verification_status === "ADMIN_REJECTED") {
        const error = new Error("This product was rejected and cannot be resubmitted.");
        error.statusCode = 409;
        throw error;
    }

    const revisionNumber = Number(verification.revision_number) + 1;

    await connection.execute(
        `UPDATE product_verifications
         SET verification_status = 'PENDING_AI',
             revision_number = ?,
             revision_hash = ?,
             ai_score = NULL,
             model_name = NULL,
             attempt_count = 0,
             mandatory_checks_passed = FALSE,
             ai_result_json = NULL,
             reasons_json = NULL,
             warnings_json = NULL,
             suggestions_json = NULL,
             admin_decision = NULL,
             admin_id = NULL,
             admin_note = NULL,
             decided_at = NULL,
             last_error_code = NULL,
             last_error_message = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [revisionNumber, revisionHash, verification.id]
    );

    await connection.execute(
        `INSERT INTO product_verification_history (
            product_id, verification_id, revision_number, revision_hash,
            event_type, event_status, attempt_number,
            original_snapshot_json
         ) VALUES (?, ?, ?, ?, 'SUBMITTED', 'PENDING_AI', NULL, ?)`,
        [
            productId,
            verification.id,
            revisionNumber,
            revisionHash,
            JSON.stringify(snapshot)
        ]
    );

    if (jobRows.length) {
        await connection.execute(
            `UPDATE product_verification_jobs
             SET verification_id = ?,
                 revision_number = ?,
                 revision_hash = ?,
                 job_status = 'pending',
                 priority = 100,
                 attempt_count = 0,
                 next_attempt_at = CURRENT_TIMESTAMP,
                 locked_by = NULL,
                 lock_token = NULL,
                 locked_at = NULL,
                 lease_until = NULL,
                 last_error_code = NULL,
                 last_error_message = NULL,
                 updated_at = CURRENT_TIMESTAMP
             WHERE product_id = ?`,
            [verification.id, revisionNumber, revisionHash, productId]
        );
    } else {
        await connection.execute(
            `INSERT INTO product_verification_jobs (
                product_id, verification_id, revision_number, revision_hash,
                job_status, priority, attempt_count, max_attempts,
                next_attempt_at
             ) VALUES (?, ?, ?, ?, 'pending', 100, 0, ?, CURRENT_TIMESTAMP)`,
            [
                productId,
                verification.id,
                revisionNumber,
                revisionHash,
                Math.min(
                    Math.max(Number.parseInt(process.env.AI_PRODUCT_JOB_MAX_ATTEMPTS || "5", 10) || 5, 1),
                    10
                )
            ]
        );
    }

    await insertBackgroundJobOutboxEvent(connection, {
        eventType: "product_verification",
        aggregateId: productId,
        aggregateVersion: revisionNumber
    });

    return {
        verificationId: verification.id,
        revisionNumber,
        revisionHash
    };
};
