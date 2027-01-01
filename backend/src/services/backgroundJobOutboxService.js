import pool from "../config/database.js";
import {
    claimOutboxEventForProcessing,
    claimOutboxEventForPublishing,
    completeOutboxEvent,
    failOutboxEvent,
    getDispatchableOutboxEventIds,
    getPendingOutboxEventIdsForAggregate,
    hasActiveBackgroundJobEvent,
    insertBackgroundJobOutboxEvent,
    markOutboxEventPublished,
    markOutboxPublishFailed,
    registerQStashSignature,
    retryOutboxEvent
} from "../models/backgroundJobOutboxModel.js";
import {
    processNextProductVerification,
    recoverExpiredProductVerificationLeases
} from "../jobs/productVerificationJob.js";
import {
    autoAssignDeliveryBoyToOrder
} from "../models/deliveryAssignmentModel.js";
import {
    getQStashClient,
    getQStashEndpointUrl
} from "./qstashClient.js";

const RECONCILIATION_BATCH_SIZE = 25;
const RECONCILIATION_PUBLISH_CONCURRENCY = 5;
const MAX_RETRY_DELAY_SECONDS = 15 * 60;
const MAX_DELIVERY_ASSIGNMENT_ATTEMPTS = 20;
const DELIVERY_ASSIGNMENT_RECONSIDER_SECONDS = 15 * 60;

const getRetryDelaySeconds = (attemptCount) => Math.min(
    30 * (2 ** Math.max(Number(attemptCount) - 1, 0)),
    MAX_RETRY_DELAY_SECONDS
);

const sanitizeError = (error) => {
    let message = error instanceof Error ? error.message : String(error);
    if (process.env.QSTASH_TOKEN) {
        message = message.replaceAll(process.env.QSTASH_TOKEN, "[redacted]");
    }
    return message.slice(0, 500);
};

const getProductJobState = async (productId) => {
    const [rows] = await pool.execute(
        `SELECT id, revision_number, job_status, attempt_count,
                last_error_code, last_error_message,
                GREATEST(
                    TIMESTAMPDIFF(SECOND, CURRENT_TIMESTAMP, next_attempt_at),
                    0
                ) AS wait_seconds,
                GREATEST(
                    TIMESTAMPDIFF(SECOND, CURRENT_TIMESTAMP, lease_until),
                    0
                ) AS lease_wait_seconds
         FROM product_verification_jobs
         WHERE product_id = ?
         LIMIT 1`,
        [productId]
    );
    return rows[0] || null;
};

const getEligibleDeliveryOrder = async (shopOrderId) => {
    const [rows] = await pool.execute(
        `SELECT id
         FROM shop_orders
         WHERE id = ?
           AND order_status = 'ready_for_pickup'
           AND delivery_status IN ('pending', 'failed')
           AND delivery_boy_id IS NULL
         LIMIT 1`,
        [shopOrderId]
    );
    return rows.length > 0;
};

const retryProcessingEvent = async (
    event,
    lockToken,
    errorCode,
    errorMessage,
    delaySeconds = getRetryDelaySeconds(Number(event.attempt_count) + 1)
) => {
    const updated = await retryOutboxEvent(event.event_id, lockToken, {
        errorCode,
        errorMessage,
        delaySeconds: Math.max(Math.ceil(delaySeconds), 1)
    });
    if (!updated) {
        throw new Error("OUTBOX_RETRY_LEASE_LOST");
    }
};

const completeProcessingEvent = async (event, lockToken) => {
    const updated = await completeOutboxEvent(event.event_id, lockToken);
    if (!updated) {
        throw new Error("OUTBOX_COMPLETION_LEASE_LOST");
    }
};

const finishProductVerificationEvent = async (
    event,
    lockToken,
    processProduct = processNextProductVerification
) => {
    const job = await getProductJobState(event.aggregate_id);
    if (!job || Number(job.revision_number) !== Number(event.aggregate_version)) {
        await completeProcessingEvent(event, lockToken);
        return { state: "completed", reason: "stale_or_removed_revision" };
    }

    if (["completed", "failed"].includes(job.job_status)) {
        await completeProcessingEvent(event, lockToken);
        return { state: "completed" };
    }

    if (job.job_status === "processing") {
        await retryProcessingEvent(
            event,
            lockToken,
            "PRODUCT_JOB_ALREADY_PROCESSING",
            "The product verification job has an active lease.",
            Number(job.lease_wait_seconds) || 30
        );
        return { state: "retrying", reason: "job_processing" };
    }

    if (
        ["pending", "retrying"].includes(job.job_status) &&
        Number(job.wait_seconds) > 0
    ) {
        await retryProcessingEvent(
            event,
            lockToken,
            "PRODUCT_JOB_BACKOFF",
            "The product verification job is waiting for its retry time.",
            Number(job.wait_seconds)
        );
        return { state: "retrying", reason: "job_backoff" };
    }

    if (!["pending", "retrying"].includes(job.job_status)) {
        await retryProcessingEvent(
            event,
            lockToken,
            "PRODUCT_JOB_NOT_READY",
            `Product verification job is in unexpected state ${job.job_status}.`
        );
        return { state: "retrying", reason: "job_not_ready" };
    }

    await processProduct(job.id);
    return finishProductVerificationEventState(event, lockToken);
};

const finishProductVerificationEventState = async (event, lockToken) => {
    const job = await getProductJobState(event.aggregate_id);
    if (!job || Number(job.revision_number) !== Number(event.aggregate_version)) {
        await completeProcessingEvent(event, lockToken);
        return { state: "completed", reason: "stale_or_removed_revision" };
    }

    if (["completed", "failed"].includes(job.job_status)) {
        await completeProcessingEvent(event, lockToken);
        return { state: "completed" };
    }

    if (job.job_status === "processing") {
        await retryProcessingEvent(
            event,
            lockToken,
            "PRODUCT_JOB_ALREADY_PROCESSING",
            "The product verification job has an active lease.",
            Number(job.lease_wait_seconds) || 30
        );
        return { state: "retrying", reason: "job_processing" };
    }

    await retryProcessingEvent(
        event,
        lockToken,
        job.last_error_code || "PRODUCT_JOB_RETRYING",
        job.last_error_message || "Product verification is scheduled to retry.",
        Number(job.wait_seconds) || 30
    );
    return { state: "retrying", reason: "job_retry" };
};

const processDeliveryAssignmentEvent = async (
    event,
    lockToken,
    assignDelivery = autoAssignDeliveryBoyToOrder
) => {
    const assignment = await assignDelivery(event.aggregate_id);
    if (assignment) {
        await completeProcessingEvent(event, lockToken);
        return { state: "completed", assigned: true };
    }

    if (!(await getEligibleDeliveryOrder(event.aggregate_id))) {
        await completeProcessingEvent(event, lockToken);
        return { state: "completed", assigned: false };
    }

    const currentAttemptCount =
        Number(event.attempt_count) + 1;
    if (currentAttemptCount >= MAX_DELIVERY_ASSIGNMENT_ATTEMPTS) {
        const failed = await failOutboxEvent(
            event.event_id,
            lockToken,
            {
                errorCode: "NO_AVAILABLE_DELIVERY_PARTNER",
                errorMessage:
                    "No suitable delivery partner is available after the bounded assignment attempt limit.",
                retryAfterSeconds: DELIVERY_ASSIGNMENT_RECONSIDER_SECONDS
            }
        );
        if (!failed) {
            throw new Error("OUTBOX_TERMINAL_LEASE_LOST");
        }
        return {
            state: "failed",
            reason: "attempt_limit_reached",
            assigned: false
        };
    }

    await retryProcessingEvent(
        event,
        lockToken,
        "NO_AVAILABLE_DELIVERY_PARTNER",
        "The order remains eligible but no suitable delivery partner is available."
    );
    return { state: "retrying", reason: "no_available_partner" };
};

export const publishOutboxEvent = async (
    eventId,
    client
) => {
    const event = await claimOutboxEventForPublishing(eventId);
    if (!event) return { published: false, reason: "not_due" };

    try {
        const qstashClient = client || getQStashClient();
        await qstashClient.publishJSON({
            url: getQStashEndpointUrl("/api/internal/qstash/events"),
            body: { eventId: event.event_id },
            retries: 3,
            deduplicationId:
                `qb-${event.event_id.replaceAll("-", "")}-${Number(event.publish_attempt_count) + 1}`
        });
        const markedPublished = await markOutboxEventPublished(
            event.event_id,
            event.lock_token
        );
        if (!markedPublished) {
            throw new Error("OUTBOX_PUBLISH_LEASE_LOST");
        }
        return { published: true };
    } catch (error) {
        const delaySeconds = getRetryDelaySeconds(
            Number(event.publish_attempt_count) + 1
        );
        const updated = await markOutboxPublishFailed(
            event.event_id,
            event.lock_token,
            {
                errorCode: "QSTASH_PUBLISH_FAILED",
                errorMessage: sanitizeError(error),
                delaySeconds
            }
        );
        if (!updated) {
            throw new Error("OUTBOX_PUBLISH_LEASE_LOST");
        }
        console.error("QStash publish failed; event retained for retry.", {
            eventId: event.event_id,
            message: sanitizeError(error)
        });
        return { published: false, reason: "publish_failed" };
    }
};

export const publishCommittedOutboxEvents = async (
    eventType,
    aggregateId,
    aggregateVersion
) => {
    try {
        const eventIds = await getPendingOutboxEventIdsForAggregate(
            eventType,
            aggregateId,
            aggregateVersion
        );
        for (const eventId of eventIds) {
            await publishOutboxEvent(eventId);
        }
    } catch (error) {
        console.error("Committed outbox event will be recovered by reconciliation.", {
            eventType,
            aggregateId,
            message: sanitizeError(error)
        });
    }
};

export const processOutboxEvent = async (
    eventId,
    {
        processProduct = processNextProductVerification,
        assignDelivery = autoAssignDeliveryBoyToOrder
    } = {}
) => {
    const claim = await claimOutboxEventForProcessing(eventId);
    if (claim.state !== "claimed") {
        return { state: claim.state };
    }

    const event = claim.event;
    const lockToken = event.lock_token;
    try {
        if (event.event_type === "product_verification") {
            return await finishProductVerificationEvent(
                event,
                lockToken,
                processProduct
            );
        }
        if (event.event_type === "delivery_assignment") {
            return await processDeliveryAssignmentEvent(
                event,
                lockToken,
                assignDelivery
            );
        }

        throw new Error("UNSUPPORTED_BACKGROUND_EVENT");
    } catch (error) {
        const message = sanitizeError(error);
        if (
            event.event_type === "delivery_assignment" &&
            Number(event.attempt_count) + 1 >= MAX_DELIVERY_ASSIGNMENT_ATTEMPTS
        ) {
            const failed = await failOutboxEvent(
                event.event_id,
                lockToken,
                {
                    errorCode: "DELIVERY_ASSIGNMENT_PROCESSING_FAILED",
                    errorMessage: message,
                    retryAfterSeconds: DELIVERY_ASSIGNMENT_RECONSIDER_SECONDS
                }
            );
            if (!failed) {
                throw new Error("OUTBOX_TERMINAL_LEASE_LOST");
            }
            console.error("Delivery assignment reached the retry attempt limit.", {
                eventId: event.event_id,
                message
            });
            return {
                state: "failed",
                reason: "attempt_limit_reached",
                assigned: false
            };
        }
        await retryProcessingEvent(
            event,
            lockToken,
            "BACKGROUND_EVENT_PROCESSING_FAILED",
            message
        );
        console.error("Background event processing failed; event retained.", {
            eventId: event.event_id,
            eventType: event.event_type,
            message
        });
        return { state: "retrying" };
    }
};

const enqueueRecoveryEvents = async () => {
    const connection = await pool.getConnection();
    let productEventsCreated = 0;
    let deliveryEventsCreated = 0;
    try {
        await connection.beginTransaction();
        const [productJobs] = await connection.execute(
            `SELECT id, product_id, revision_number
             FROM product_verification_jobs
             WHERE job_status IN ('pending', 'retrying')
               AND next_attempt_at <= CURRENT_TIMESTAMP
               AND attempt_count < max_attempts
             ORDER BY priority ASC, next_attempt_at ASC, id ASC
             LIMIT ?
             FOR UPDATE`,
            [RECONCILIATION_BATCH_SIZE]
        );

        for (const job of productJobs) {
            const active = await hasActiveBackgroundJobEvent(connection, {
                eventType: "product_verification",
                aggregateId: job.product_id,
                aggregateVersion: job.revision_number
            });
            if (!active) {
                await insertBackgroundJobOutboxEvent(connection, {
                    eventType: "product_verification",
                    aggregateId: job.product_id,
                    aggregateVersion: job.revision_number
                });
                productEventsCreated += 1;
            }
        }

        const [orders] = await connection.execute(
            `SELECT so.id
             FROM shop_orders so
             WHERE so.order_status = 'ready_for_pickup'
               AND so.delivery_status IN ('pending', 'failed')
               AND so.delivery_boy_id IS NULL
               AND NOT EXISTS (
                    SELECT 1
                    FROM background_job_outbox bo
                    WHERE bo.event_type = 'delivery_assignment'
                      AND bo.aggregate_id = so.id
                      AND (
                        bo.event_status IN (
                            'pending', 'publishing', 'published',
                            'processing', 'retrying'
                        )
                        OR (
                            bo.event_status = 'failed'
                            AND bo.next_attempt_at > CURRENT_TIMESTAMP
                        )
                      )
               )
             ORDER BY so.created_at ASC, so.id ASC
             LIMIT ?
             FOR UPDATE`,
            [RECONCILIATION_BATCH_SIZE]
        );

        for (const order of orders) {
            await insertBackgroundJobOutboxEvent(connection, {
                eventType: "delivery_assignment",
                aggregateId: order.id
            });
            deliveryEventsCreated += 1;
        }

        await connection.commit();
        return { productEventsCreated, deliveryEventsCreated };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const reconcileBackgroundJobs = async () => {
    const recoveredProductLeases =
        await recoverExpiredProductVerificationLeases();
    const enqueued = await enqueueRecoveryEvents();
    const [signatureCleanup] = await pool.execute(
        `DELETE FROM background_job_qstash_signatures
         WHERE expires_at < CURRENT_TIMESTAMP
         LIMIT 1000`
    );
    const [outboxCleanup] = await pool.execute(
        `DELETE FROM background_job_outbox
         WHERE event_status IN ('completed', 'failed')
           AND updated_at < DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 90 DAY)
         LIMIT 1000`
    );

    const eventIds = await getDispatchableOutboxEventIds(
        RECONCILIATION_BATCH_SIZE
    );
    let published = 0;
    let deferred = 0;
    const publishErrors = [];
    for (
        let index = 0;
        index < eventIds.length;
        index += RECONCILIATION_PUBLISH_CONCURRENCY
    ) {
        const batch = eventIds.slice(
            index,
            index + RECONCILIATION_PUBLISH_CONCURRENCY
        );
        const results = await Promise.allSettled(
            batch.map((eventId) => publishOutboxEvent(eventId))
        );
        for (const result of results) {
            if (result.status === "rejected") {
                publishErrors.push(result.reason);
            } else if (result.value.published) {
                published += 1;
            } else {
                deferred += 1;
            }
        }
    }

    if (publishErrors.length) {
        console.error("One or more outbox publications failed during reconciliation.", {
            failedCount: publishErrors.length,
            messages: publishErrors.map(sanitizeError)
        });
        throw new Error("OUTBOX_RECONCILIATION_PUBLISH_FAILED");
    }

    return {
        recoveredProductLeases,
        ...enqueued,
        consideredOutboxEvents: eventIds.length,
        published,
        deferred,
        expiredSignaturesRemoved: signatureCleanup.affectedRows,
        oldOutboxEventsRemoved: outboxCleanup.affectedRows
    };
};

export const registerVerifiedQStashSignature = registerQStashSignature;
