import crypto from "node:crypto";
import pool from "../config/database.js";

const OUTBOX_EVENT_TYPES = new Set([
    "product_verification",
    "delivery_assignment"
]);
const OUTBOX_PUBLISHING_LEASE_SECONDS = 360;
const OUTBOX_PROCESSING_LEASE_SECONDS = 360;

export const insertBackgroundJobOutboxEvent = async (
    connection,
    { eventType, aggregateId, aggregateVersion = null }
) => {
    if (!OUTBOX_EVENT_TYPES.has(eventType)) {
        throw new Error("INVALID_BACKGROUND_EVENT_TYPE");
    }

    const numericAggregateId = Number(aggregateId);
    if (!Number.isSafeInteger(numericAggregateId) || numericAggregateId < 1) {
        throw new Error("INVALID_BACKGROUND_EVENT_AGGREGATE");
    }

    const eventId = crypto.randomUUID();
    const [result] = await connection.execute(
        `INSERT INTO background_job_outbox (
            event_id, event_type, aggregate_id, aggregate_version,
            event_status, next_attempt_at
         ) VALUES (?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)`,
        [eventId, eventType, numericAggregateId, aggregateVersion]
    );

    return {
        id: result.insertId,
        eventId
    };
};

export const getPendingOutboxEventIdsForAggregate = async (
    eventType,
    aggregateId,
    aggregateVersion
) => {
    const versionFilter = aggregateVersion === undefined
        ? ""
        : "AND aggregate_version <=> ?";
    const parameters = aggregateVersion === undefined
        ? [eventType, aggregateId]
        : [eventType, aggregateId, aggregateVersion];
    const [rows] = await pool.execute(
        `SELECT event_id
         FROM background_job_outbox
         WHERE event_type = ?
           AND aggregate_id = ?
           ${versionFilter}
           AND event_status IN ('pending', 'retrying')
           AND next_attempt_at <= CURRENT_TIMESTAMP
         ORDER BY id ASC`,
        parameters
    );
    return rows.map((row) => row.event_id);
};

export const hasActiveBackgroundJobEvent = async (
    connection,
    { eventType, aggregateId, aggregateVersion = null }
) => {
    const [rows] = await connection.execute(
        `SELECT id
         FROM background_job_outbox
         WHERE event_type = ?
           AND aggregate_id = ?
           AND aggregate_version <=> ?
           AND event_status IN (
                'pending', 'publishing', 'published', 'processing', 'retrying'
           )
         LIMIT 1
         FOR UPDATE`,
        [eventType, aggregateId, aggregateVersion]
    );
    return rows.length > 0;
};

export const claimOutboxEventForPublishing = async (eventId) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.execute(
            `SELECT *
             FROM background_job_outbox
             WHERE event_id = ?
               AND (
                    (
                        event_status IN ('pending', 'retrying')
                        AND next_attempt_at <= CURRENT_TIMESTAMP
                    )
                    OR (
                        event_status IN ('publishing', 'published', 'processing')
                        AND lease_until < CURRENT_TIMESTAMP
                    )
               )
             FOR UPDATE`,
            [eventId]
        );

        if (!rows.length) {
            await connection.commit();
            return null;
        }

        const event = rows[0];
        const lockToken = crypto.randomUUID();
        await connection.execute(
            `UPDATE background_job_outbox
             SET event_status = 'publishing',
                 publish_attempt_count = publish_attempt_count + 1,
                 lock_token = ?,
                 lease_until = DATE_ADD(
                    CURRENT_TIMESTAMP,
                    INTERVAL ${OUTBOX_PUBLISHING_LEASE_SECONDS} SECOND
                 ),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [lockToken, event.id]
        );
        await connection.commit();
        return { ...event, lock_token: lockToken };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const markOutboxEventPublished = async (eventId, lockToken) => {
    const [result] = await pool.execute(
        `UPDATE background_job_outbox
         SET event_status = 'published',
             published_at = CURRENT_TIMESTAMP,
             lease_until = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 5 MINUTE),
             lock_token = NULL,
             last_error_code = NULL,
             last_error_message = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE event_id = ?
           AND event_status = 'publishing'
           AND lock_token = ?`,
        [eventId, lockToken]
    );
    return result.affectedRows === 1;
};

export const markOutboxPublishFailed = async (
    eventId,
    lockToken,
    { errorCode, errorMessage, delaySeconds }
) => {
    const [result] = await pool.execute(
        `UPDATE background_job_outbox
         SET event_status = 'retrying',
             next_attempt_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND),
             lock_token = NULL,
             lease_until = NULL,
             last_error_code = ?,
             last_error_message = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE event_id = ?
           AND event_status = 'publishing'
           AND lock_token = ?`,
        [delaySeconds, errorCode, errorMessage, eventId, lockToken]
    );
    return result.affectedRows === 1;
};

export const claimOutboxEventForProcessing = async (eventId) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.execute(
            `SELECT *,
                    TIMESTAMPDIFF(SECOND, CURRENT_TIMESTAMP, next_attempt_at)
                        AS wait_seconds,
                    TIMESTAMPDIFF(SECOND, CURRENT_TIMESTAMP, lease_until)
                        AS lease_wait_seconds
             FROM background_job_outbox
             WHERE event_id = ?
             FOR UPDATE`,
            [eventId]
        );

        if (!rows.length) {
            await connection.commit();
            return { state: "missing" };
        }

        const event = rows[0];
        if (["completed", "failed"].includes(event.event_status)) {
            await connection.commit();
            return { state: "duplicate" };
        }
        if (
            event.event_status === "processing" &&
            Number(event.lease_wait_seconds) > 0
        ) {
            await connection.commit();
            return { state: "in_progress" };
        }
        if (
            event.event_status === "retrying" &&
            Number(event.wait_seconds) > 0
        ) {
            await connection.commit();
            return { state: "deferred" };
        }
        if (
            !["pending", "publishing", "published", "processing", "retrying"]
                .includes(event.event_status)
        ) {
            await connection.commit();
            return { state: "unpublished" };
        }

        const lockToken = crypto.randomUUID();
        await connection.execute(
            `UPDATE background_job_outbox
             SET event_status = 'processing',
                 attempt_count = attempt_count + 1,
                 lock_token = ?,
                 lease_until = DATE_ADD(
                    CURRENT_TIMESTAMP,
                    INTERVAL ${OUTBOX_PROCESSING_LEASE_SECONDS} SECOND
                 ),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [lockToken, event.id]
        );
        await connection.commit();
        return {
            state: "claimed",
            event: { ...event, lock_token: lockToken }
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const completeOutboxEvent = async (eventId, lockToken) => {
    const [result] = await pool.execute(
        `UPDATE background_job_outbox
         SET event_status = 'completed',
             completed_at = CURRENT_TIMESTAMP,
             lock_token = NULL,
             lease_until = NULL,
             last_error_code = NULL,
             last_error_message = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE event_id = ?
           AND event_status = 'processing'
           AND lock_token = ?`,
        [eventId, lockToken]
    );
    return result.affectedRows === 1;
};

export const retryOutboxEvent = async (
    eventId,
    lockToken,
    { errorCode, errorMessage, delaySeconds }
) => {
    const [result] = await pool.execute(
        `UPDATE background_job_outbox
         SET event_status = 'retrying',
             next_attempt_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND),
             lock_token = NULL,
             lease_until = NULL,
             last_error_code = ?,
             last_error_message = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE event_id = ?
           AND event_status = 'processing'
           AND lock_token = ?`,
        [delaySeconds, errorCode, errorMessage, eventId, lockToken]
    );
    return result.affectedRows === 1;
};

export const failOutboxEvent = async (
    eventId,
    lockToken,
    { errorCode, errorMessage, retryAfterSeconds }
) => {
    const [result] = await pool.execute(
        `UPDATE background_job_outbox
         SET event_status = 'failed',
             next_attempt_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND),
             lock_token = NULL,
             lease_until = NULL,
             last_error_code = ?,
             last_error_message = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE event_id = ?
           AND event_status = 'processing'
           AND lock_token = ?`,
        [
            retryAfterSeconds,
            errorCode,
            errorMessage,
            eventId,
            lockToken
        ]
    );
    return result.affectedRows === 1;
};

export const getDispatchableOutboxEventIds = async (limit) => {
    const [rows] = await pool.execute(
        `SELECT event_id
         FROM background_job_outbox
         WHERE (
                event_status IN ('pending', 'retrying')
                AND next_attempt_at <= CURRENT_TIMESTAMP
            )
            OR (
                event_status IN ('publishing', 'published', 'processing')
                AND lease_until < CURRENT_TIMESTAMP
            )
         ORDER BY id ASC
         LIMIT ?`,
        [limit]
    );
    return rows.map((row) => row.event_id);
};

export const registerQStashSignature = async (signature) => {
    const signatureHash = crypto
        .createHash("sha256")
        .update(signature)
        .digest("hex");
    const [result] = await pool.execute(
        `INSERT IGNORE INTO background_job_qstash_signatures (
            signature_hash,
            expires_at
         ) VALUES (?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 6 MINUTE))`,
        [signatureHash]
    );
    return result.affectedRows === 1;
};
