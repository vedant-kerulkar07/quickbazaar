import cron from "node-cron";
import crypto from "node:crypto";
import pool from "../config/database.js";
import { analyzeProductWithGroq } from "../services/groqProductAnalysisService.js";
import { getGroqConfig } from "../config/groqConfig.js";
import { evaluateProductVerificationPolicy } from "../utils/productVerificationRules.js";
import {
    getProductForVerification,
    getActiveCategoriesForVerification,
    getDuplicateRisk
} from "../models/aiProductVerificationModel.js";
import { createProductRevisionHash } from "../utils/productRevision.js";

const getIntervalSeconds = () => Math.min(
    Math.max(Number.parseInt(process.env.AI_PRODUCT_JOB_INTERVAL_SECONDS || "20", 10) || 20, 5),
    59
);

const getLeaseSeconds = () => Math.min(
    Math.max(Number.parseInt(process.env.AI_PRODUCT_JOB_LEASE_SECONDS || "180", 10) || 180, 30),
    900
);
const EXPIRED_LEASE_RECOVERY_BATCH_SIZE = 25;

export const getProductVerificationLeaseSeconds = () => Math.max(
    getLeaseSeconds(),
    Math.ceil(getGroqConfig().timeoutMs / 1000) + 40
);

const getBackoffMs = (attemptCount) =>
    Math.min(1000 * (2 ** Math.max(attemptCount - 1, 0)), 16 * 60 * 1000);

const sanitizeError = (error) => {
    const message = error instanceof Error ? error.message : String(error);
    return message.slice(0, 500);
};

export const getProductVerificationErrorCode = (error) => {
    const message = sanitizeError(error);
    if (
        error?.name === "APIConnectionTimeoutError" ||
        error?.name === "AbortError" ||
        error?.code === "ETIMEDOUT"
    ) {
        return "GROQ_TIMEOUT";
    }
    if (error?.status === 429) return "GROQ_RATE_LIMIT";
    if (error?.status >= 500) return "GROQ_SERVER_ERROR";
    if (message.includes("429")) return "GROQ_RATE_LIMIT";
    if (message === "GROQ_TIMEOUT") return "GROQ_TIMEOUT";
    if (message.includes("GROQ_API_KEY_MISSING")) return "GROQ_NOT_CONFIGURED";
    if (message.startsWith("GROQ_")) return message;
    if (message.startsWith("IMAGE_")) return message;
    return "GROQ_REQUEST_FAILED";
};

const getRetryAfterSeconds = (error) => {
    const headers = error?.headers || error?.response?.headers;
    const rawValue = typeof headers?.get === "function"
        ? headers.get("retry-after")
        : headers?.["retry-after"] || headers?.["Retry-After"];
    if (!rawValue) return null;

    const seconds = Number(rawValue);
    if (Number.isFinite(seconds)) {
        return Math.min(Math.max(Math.ceil(seconds), 1), 3600);
    }

    const timestamp = Date.parse(rawValue);
    if (!Number.isFinite(timestamp)) return null;
    return Math.min(
        Math.max(Math.ceil((timestamp - Date.now()) / 1000), 1),
        3600
    );
};

const getNextHistoryAttemptNumber = async (
    connection,
    verificationId,
    revisionNumber
) => {
    const [rows] = await connection.execute(
        `SELECT COALESCE(MAX(attempt_number), 0) + 1 AS next_attempt_number
         FROM product_verification_history
         WHERE verification_id = ?
           AND revision_number = ?`,
        [verificationId, revisionNumber]
    );
    return Number(rows[0].next_attempt_number);
};

const recoverExpiredLeases = async (connection) => {
    const [expiredJobs] = await connection.execute(
        `SELECT *
         FROM product_verification_jobs
         WHERE job_status = 'processing'
           AND lease_until IS NOT NULL
           AND lease_until < CURRENT_TIMESTAMP
         ORDER BY lease_until ASC, id ASC
         LIMIT ${EXPIRED_LEASE_RECOVERY_BATCH_SIZE}
         FOR UPDATE`
    );

    for (const job of expiredJobs) {
        const [verificationRows] = await connection.execute(
            `SELECT id
             FROM product_verifications
             WHERE id = ?
               AND revision_number = ?
               AND revision_hash = ?
             FOR UPDATE`,
            [job.verification_id, job.revision_number, job.revision_hash]
        );
        const historyAttemptNumber = verificationRows.length
            ? await getNextHistoryAttemptNumber(
                connection,
                job.verification_id,
                job.revision_number
            )
            : null;
        const terminal = Number(job.attempt_count) >= Number(job.max_attempts);
        const nextStatus = terminal ? "failed" : "retrying";
        const errorCode = "WORKER_LEASE_EXPIRED";
        const errorMessage = "The worker lease expired before completing verification.";

        await connection.execute(
            `UPDATE product_verification_jobs
             SET job_status = ?,
                 next_attempt_at = CASE
                    WHEN ? = 'retrying'
                        THEN DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 1 MINUTE)
                    ELSE next_attempt_at
                 END,
                 last_error_code = ?,
                 last_error_message = ?,
                 locked_by = NULL,
                 lock_token = NULL,
                 locked_at = NULL,
                 lease_until = NULL,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [nextStatus, nextStatus, errorCode, errorMessage, job.id]
        );

        await connection.execute(
            `UPDATE product_verifications
             SET verification_status = ?,
                 last_error_code = ?,
                 last_error_message = ?,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?
               AND revision_number = ?
               AND revision_hash = ?`,
            [
                terminal ? "AI_FAILED" : "PENDING_AI",
                errorCode,
                errorMessage,
                job.verification_id,
                job.revision_number,
                job.revision_hash
            ]
        );

        await connection.execute(
            `INSERT INTO product_verification_history (
                product_id, verification_id, revision_number, revision_hash,
                event_type, event_status, attempt_number,
                original_snapshot_json, error_code, error_message
             ) VALUES (?, ?, ?, ?, 'WORKER_LEASE', ?, ?, ?, ?, ?)`,
            [
                job.product_id,
                job.verification_id,
                job.revision_number,
                job.revision_hash,
                terminal ? "AI_FAILED" : "PENDING_AI",
                historyAttemptNumber,
                JSON.stringify({ revision_hash: job.revision_hash }),
                errorCode,
                errorMessage
            ]
        );
    }

    return expiredJobs.length;
};

export const recoverExpiredProductVerificationLeases = async () => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const recovered = await recoverExpiredLeases(connection);
        await connection.commit();
        return recovered;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const claimNextProductVerificationJob = async (jobId = null) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await recoverExpiredLeases(connection);

        const normalizedJobId = jobId === null ? null : Number(jobId);
        if (
            normalizedJobId !== null &&
            (!Number.isSafeInteger(normalizedJobId) || normalizedJobId < 1)
        ) {
            throw new Error("INVALID_PRODUCT_VERIFICATION_JOB_ID");
        }
        const jobFilter = normalizedJobId === null ? "" : "AND id = ?";
        const [rows] = await connection.execute(
            `SELECT *
             FROM product_verification_jobs
             WHERE job_status IN ('pending', 'retrying')
               AND next_attempt_at <= CURRENT_TIMESTAMP
               AND attempt_count < max_attempts
               ${jobFilter}
             ORDER BY priority ASC, next_attempt_at ASC, id ASC
             LIMIT 1
             FOR UPDATE`,
            normalizedJobId === null ? [] : [normalizedJobId]
        );

        if (!rows.length) {
            await connection.commit();
            return null;
        }

        const job = rows[0];
        const lockToken = crypto.randomUUID();
        const instanceId =
            process.env.HOSTNAME ||
            `quickbazaar-${process.pid}-${crypto.randomBytes(6).toString("hex")}`;

        await connection.execute(
            `UPDATE product_verification_jobs
             SET job_status = 'processing',
                 attempt_count = attempt_count + 1,
                 locked_by = ?,
                 lock_token = ?,
                 locked_at = CURRENT_TIMESTAMP,
                 lease_until = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [instanceId, lockToken, getProductVerificationLeaseSeconds(), job.id]
        );
        await connection.execute(
            `UPDATE product_verifications
             SET verification_status = 'AI_PROCESSING',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?
               AND revision_number = ?
               AND revision_hash = ?
               AND verification_status = 'PENDING_AI'`,
            [job.verification_id, job.revision_number, job.revision_hash]
        );

        await connection.commit();
        return {
            ...job,
            attempt_count: Number(job.attempt_count) + 1,
            locked_by: instanceId,
            lock_token: lockToken
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const completeProductVerificationJob = async (job, outcome) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [jobRows] = await connection.execute(
            `SELECT *
             FROM product_verification_jobs
             WHERE id = ?
             FOR UPDATE`,
            [job.id]
        );
        if (
            !jobRows.length ||
            jobRows[0].job_status !== "processing" ||
            jobRows[0].lock_token !== job.lock_token
        ) {
            await connection.commit();
            return false;
        }

        const currentJob = jobRows[0];
        const [verificationRows] = await connection.execute(
            `SELECT *
             FROM product_verifications
             WHERE id = ?
             FOR UPDATE`,
            [currentJob.verification_id]
        );
        if (!verificationRows.length) {
            await connection.commit();
            return false;
        }

        const verification = verificationRows[0];
        const historyAttemptNumber = await getNextHistoryAttemptNumber(
            connection,
            currentJob.verification_id,
            currentJob.revision_number
        );
        const currentProduct = await getProductForVerification(
            currentJob.product_id,
            connection
        );
        const currentProductHash = currentProduct
            ? createProductRevisionHash(currentProduct)
            : null;
        if (
            verification.revision_hash !== currentJob.revision_hash ||
            Number(verification.revision_number) !== Number(currentJob.revision_number) ||
            currentProductHash !== currentJob.revision_hash
        ) {
            await connection.execute(
                `UPDATE product_verification_jobs
                 SET job_status = 'completed',
                     locked_by = NULL,
                     lock_token = NULL,
                     locked_at = NULL,
                     lease_until = NULL,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [currentJob.id]
            );
            await connection.execute(
                `INSERT INTO product_verification_history (
                    product_id, verification_id, revision_number, revision_hash,
                    event_type, event_status, attempt_number,
                    original_snapshot_json,
                    reasons_json,
                    error_code,
                    error_message
                 ) VALUES (?, ?, ?, ?, 'STALE_RESULT', 'PENDING_AI', ?, ?, ?, 'STALE_REVISION', 'Result ignored because product revision changed.')`,
                [
                    currentJob.product_id,
                    currentJob.verification_id,
                    currentJob.revision_number,
                    currentJob.revision_hash,
                    historyAttemptNumber,
                    JSON.stringify({ revision_hash: currentJob.revision_hash }),
                    JSON.stringify(["Obsolete verification result"])
                ]
            );
            await connection.commit();
            return false;
        }

        if (outcome.type === "success") {
            const status = outcome.status;
            const suggestions = {
                name_suggestion: outcome.result.name_suggestion,
                description_suggestion: outcome.result.description_suggestion,
                suggested_category_id: outcome.result.suggested_category_id,
                correction_instructions: outcome.corrections || []
            };
            const reasons = outcome.decisionReason
                ? [...outcome.result.reasons, `Decision: ${outcome.decisionReason}`]
                : outcome.result.reasons;
            await connection.execute(
                `UPDATE product_verifications
                 SET verification_status = ?,
                     ai_score = ?,
                     model_name = ?,
                     attempt_count = ?,
                     mandatory_checks_passed = ?,
                     ai_result_json = ?,
                     reasons_json = ?,
                     warnings_json = ?,
                     suggestions_json = ?,
                     last_error_code = NULL,
                     last_error_message = NULL,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [
                    status,
                    outcome.score,
                    outcome.model,
                    currentJob.attempt_count,
                    outcome.mandatoryChecksPassed,
                    JSON.stringify(outcome.result),
                    JSON.stringify(reasons),
                    JSON.stringify(outcome.result.warnings),
                    JSON.stringify(suggestions),
                    currentJob.verification_id
                ]
            );

            await connection.execute(
                `INSERT INTO product_verification_history (
                    product_id, verification_id, revision_number, revision_hash,
                    event_type, event_status, attempt_number, ai_score, model_name,
                    original_snapshot_json, ai_result_json, reasons_json,
                    warnings_json, suggestions_json
                 ) VALUES (?, ?, ?, ?, 'AI_ATTEMPT', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    currentJob.product_id,
                    currentJob.verification_id,
                    currentJob.revision_number,
                    currentJob.revision_hash,
                    status,
                    historyAttemptNumber,
                    outcome.score,
                    outcome.model,
                    JSON.stringify(outcome.snapshot),
                    JSON.stringify(outcome.result),
                    JSON.stringify(reasons),
                    JSON.stringify(outcome.result.warnings),
                    JSON.stringify(suggestions)
                ]
            );
        } else {
            const errorCode = outcome.errorCode;
            const terminal = !outcome.temporary ||
                Number(currentJob.attempt_count) >= Number(currentJob.max_attempts);

            if (terminal) {
                await connection.execute(
                    `UPDATE product_verifications
                     SET verification_status = 'AI_FAILED',
                         attempt_count = ?,
                         last_error_code = ?,
                         last_error_message = ?,
                         updated_at = CURRENT_TIMESTAMP
                     WHERE id = ?`,
                    [
                        currentJob.attempt_count,
                        errorCode,
                        outcome.errorMessage,
                        currentJob.verification_id
                    ]
                );
            } else {
                await connection.execute(
                    `UPDATE product_verifications
                     SET verification_status = 'PENDING_AI',
                         attempt_count = ?,
                         last_error_code = ?,
                         last_error_message = ?,
                         updated_at = CURRENT_TIMESTAMP
                     WHERE id = ?`,
                    [
                        currentJob.attempt_count,
                        errorCode,
                        outcome.errorMessage,
                        currentJob.verification_id
                    ]
                );
            }

            await connection.execute(
                `INSERT INTO product_verification_history (
                    product_id, verification_id, revision_number, revision_hash,
                    event_type, event_status, attempt_number,
                    original_snapshot_json, error_code, error_message
                 ) VALUES (?, ?, ?, ?, 'AI_ATTEMPT', ?, ?, ?, ?, ?)`,
                [
                    currentJob.product_id,
                    currentJob.verification_id,
                    currentJob.revision_number,
                    currentJob.revision_hash,
                    terminal ? "AI_FAILED" : "PENDING_AI",
                    historyAttemptNumber,
                    JSON.stringify(outcome.snapshot),
                    errorCode,
                    outcome.errorMessage
                ]
            );
        }

        if (outcome.type === "success") {
            await connection.execute(
                `UPDATE product_verification_jobs
                 SET job_status = 'completed',
                     locked_by = NULL,
                     lock_token = NULL,
                     locked_at = NULL,
                     lease_until = NULL,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [currentJob.id]
            );
        } else {
            const terminal = !outcome.temporary ||
                Number(currentJob.attempt_count) >= Number(currentJob.max_attempts);
            if (terminal) {
                await connection.execute(
                    `UPDATE product_verification_jobs
                     SET job_status = 'failed',
                         last_error_code = ?,
                         last_error_message = ?,
                         locked_by = NULL,
                         lock_token = NULL,
                         locked_at = NULL,
                         lease_until = NULL,
                         updated_at = CURRENT_TIMESTAMP
                     WHERE id = ?`,
                    [outcome.errorCode, outcome.errorMessage, currentJob.id]
                );
            } else {
                const delaySeconds = outcome.retryAfterSeconds || Math.ceil(
                    getBackoffMs(Number(currentJob.attempt_count)) / 1000
                );
                await connection.execute(
                    `UPDATE product_verification_jobs
                     SET job_status = 'retrying',
                         next_attempt_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND),
                         last_error_code = ?,
                         last_error_message = ?,
                         locked_by = NULL,
                         lock_token = NULL,
                         locked_at = NULL,
                         lease_until = NULL,
                         updated_at = CURRENT_TIMESTAMP
                     WHERE id = ?`,
                    [
                        delaySeconds,
                        outcome.errorCode,
                        outcome.errorMessage,
                        currentJob.id
                    ]
                );
            }
        }

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const processNextProductVerification = async (jobId = null) => {
    const job = await claimNextProductVerificationJob(jobId);
    if (!job) return { processed: false };

    const product = await getProductForVerification(job.product_id);
    if (!product) {
        await completeProductVerificationJob(job, {
            type: "failure",
            temporary: false,
            errorCode: "PRODUCT_NOT_FOUND",
            errorMessage: "Product no longer exists.",
            snapshot: {}
        });
        return { processed: true };
    }

    try {
        if (!product.product_image) {
            const syntheticResult = {
                overall_score: 0,
                mandatory_checks: {
                    name: true,
                    description: true,
                    category: true,
                    image: false,
                    quantity: true,
                    price: true,
                    required_fields: false,
                    duplicate_risk: true,
                    restricted_content: true
                },
                name_suggestion: "",
                description_suggestion: "",
                suggested_category_id: 0,
                category_match: true,
                image_assessment: {
                    relevant: false,
                    clear: false,
                    uncertain: true,
                    details: "Product image is missing."
                },
                quantity_assessment: {
                    consistent: true,
                    uncertain: false,
                    details: "Quantity will be verified by backend data."
                },
                reasons: ["Product image is missing."],
                warnings: ["No image was available for verification."],
                blocking_warnings: ["Product image is missing."],
                uncertainties: ["Human review is required."],
                blocking_uncertainties: ["Product image is missing."],
                correction_issues: [],
                recommendation: "NEEDS_REVIEW"
            };
            await completeProductVerificationJob(job, {
                type: "success",
                status: "NEEDS_ADMIN_REVIEW",
                score: 0,
                model: "deterministic-image-check",
                mandatoryChecksPassed: false,
                decisionReason: "Admin review required: product image is missing.",
                result: syntheticResult,
                snapshot: product
            });
            return { processed: true };
        }

        const activeCategories = await getActiveCategoriesForVerification();
        const analysis = await analyzeProductWithGroq({
            product,
            categoryName: activeCategories.find(
                (category) => Number(category.id) === Number(product.category_id)
            )?.category_name || "",
            activeCategories: activeCategories.map((category) => ({
                id: Number(category.id),
                name: category.category_name
            }))
        });

        const duplicateRisk = await getDuplicateRisk(product);
        const decision = evaluateProductVerificationPolicy({
            aiResult: analysis.result,
            categoryId: Number(product.category_id),
            activeCategoryIds: activeCategories.map((category) => Number(category.id)),
            duplicateRisk
        });

        await completeProductVerificationJob(job, {
            type: "success",
            status: decision.status,
            score: analysis.result.overall_score,
            model: analysis.model,
            mandatoryChecksPassed: decision.mandatoryChecksPassed,
            decisionReason: decision.reason,
            corrections: decision.corrections,
            result: analysis.result,
            snapshot: product
        });
    } catch (error) {
        const errorCode = getProductVerificationErrorCode(error);
        if (errorCode.startsWith("IMAGE_")) {
            const syntheticResult = {
                overall_score: 0,
                mandatory_checks: {
                    name: true,
                    description: true,
                    category: true,
                    image: false,
                    quantity: true,
                    price: true,
                    required_fields: false,
                    duplicate_risk: true,
                    restricted_content: true
                },
                name_suggestion: "",
                description_suggestion: "",
                suggested_category_id: 0,
                category_match: true,
                image_assessment: {
                    relevant: false,
                    clear: false,
                    uncertain: true,
                    details: "Product image is missing, unreadable or invalid."
                },
                quantity_assessment: {
                    consistent: true,
                    uncertain: false,
                    details: "Quantity will be verified by backend data."
                },
                reasons: ["Product image could not be validated."],
                warnings: ["The submitted image requires human review."],
                blocking_warnings: ["The submitted image could not be validated."],
                uncertainties: ["Human review is required."],
                blocking_uncertainties: ["The submitted image could not be validated."],
                correction_issues: [],
                recommendation: "NEEDS_REVIEW"
            };
            await completeProductVerificationJob(job, {
                type: "success",
                status: "NEEDS_ADMIN_REVIEW",
                score: 0,
                model: "deterministic-image-check",
                mandatoryChecksPassed: false,
                decisionReason: "Admin review required: the submitted image could not be validated.",
                result: syntheticResult,
                snapshot: product
            });
        } else {
        await completeProductVerificationJob(job, {
            type: "failure",
            temporary:
                errorCode.startsWith("GROQ") &&
                errorCode !== "GROQ_API_KEY_MISSING",
            errorCode,
            errorMessage: sanitizeError(error),
            retryAfterSeconds: getRetryAfterSeconds(error),
            snapshot: product
        });
        }
    }

    return { processed: true };
};

export const processProductVerificationBatch = async (maxJobs = 1) => {
    const limit = Math.min(
        Math.max(Number.parseInt(maxJobs, 10) || 1, 1),
        20
    );
    let processed = 0;

    for (let index = 0; index < limit; index += 1) {
        const result = await processNextProductVerification();
        if (!result.processed) break;
        processed += 1;
    }

    return {
        processed,
        remaining: processed === limit
    };
};

export const startProductVerificationJob = () => {
    const intervalSeconds = getIntervalSeconds();
    cron.schedule(`*/${intervalSeconds} * * * * *`, async () => {
        try {
            await processNextProductVerification();
        } catch (error) {
            console.error("Product verification job error:", sanitizeError(error));
        }
    });
    console.log(`Product verification job started (${intervalSeconds}s interval).`);
};
