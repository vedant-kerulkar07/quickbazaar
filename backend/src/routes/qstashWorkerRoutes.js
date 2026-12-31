import express from "express";
import {
    getBackendPublicOrigin,
    getQStashReceiver,
    getQStashRequestUrl
} from "../services/qstashClient.js";
import {
    processOutboxEvent,
    reconcileBackgroundJobs,
    registerVerifiedQStashSignature
} from "../services/backgroundJobOutboxService.js";

const qstashWorkerRoutes = express.Router();
const rawJsonBody = express.raw({
    type: "application/json",
    limit: "32kb"
});
const eventIdPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const verifyQStashRequest = async (req, res, next) => {
    if (!Buffer.isBuffer(req.body)) {
        return res.status(400).json({
            success: false,
            message: "QStash request body must be raw JSON."
        });
    }

    const signature = req.get("upstash-signature");
    if (!signature) {
        return res.status(401).json({
            success: false,
            message: "Missing QStash signature."
        });
    }

    let receiver;
    let url;
    try {
        getBackendPublicOrigin();
        receiver = getQStashReceiver();
        url = getQStashRequestUrl(req);
    } catch (error) {
        console.error("QStash receiver configuration error:", error.message);
        return res.status(503).json({
            success: false,
            message: "QStash verification is not configured."
        });
    }

    try {
        await receiver.verify({
            body: req.body.toString("utf8"),
            signature,
            url,
            clockTolerance: 30,
            upstashRegion: req.get("upstash-region") || undefined
        });
    } catch {
        return res.status(401).json({
            success: false,
            message: "Invalid QStash signature."
        });
    }

    let parsedBody;
    try {
        parsedBody = JSON.parse(req.body.toString("utf8"));
    } catch {
        return res.status(400).json({
            success: false,
            message: "QStash request body contains invalid JSON."
        });
    }

    try {
        req.qstashReplay = !(await registerVerifiedQStashSignature(signature));
    } catch (error) {
        console.error("Unable to record verified QStash signature:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to record QStash request."
        });
    }

    req.qstashBody = parsedBody;
    return next();
};

qstashWorkerRoutes.post(
    "/events",
    rawJsonBody,
    verifyQStashRequest,
    async (req, res) => {
        const eventId = req.qstashBody?.eventId;
        if (typeof eventId !== "string" || !eventIdPattern.test(eventId)) {
            return res.status(400).json({
                success: false,
                message: "A valid outbox event ID is required."
            });
        }

        try {
            const result = await processOutboxEvent(eventId);
            if (result.state === "missing") {
                console.error("QStash referenced a missing outbox event.", {
                    eventId
                });
                return res.status(404).json({
                    success: false,
                    message: "Outbox event was not found."
                });
            }
            return res.status(200).json({ success: true, data: result });
        } catch (error) {
            console.error("QStash event processing failed:", {
                eventId,
                message: error instanceof Error ? error.message : "Unknown error"
            });
            return res.status(500).json({
                success: false,
                message: "Background event processing failed."
            });
        }
    }
);

qstashWorkerRoutes.post(
    "/reconcile",
    rawJsonBody,
    verifyQStashRequest,
    async (req, res) => {
        if (req.qstashReplay) {
            return res.status(200).json({ success: true, duplicate: true });
        }
        if (
            !req.qstashBody ||
            typeof req.qstashBody !== "object" ||
            Array.isArray(req.qstashBody)
        ) {
            return res.status(400).json({
                success: false,
                message: "QStash reconciliation body must be a JSON object."
            });
        }

        try {
            const result = await reconcileBackgroundJobs();
            return res.status(200).json({ success: true, data: result });
        } catch (error) {
            console.error("QStash reconciliation failed:", {
                message: error instanceof Error ? error.message : "Unknown error"
            });
            return res.status(500).json({
                success: false,
                message: "Background job reconciliation failed."
            });
        }
    }
);

export default qstashWorkerRoutes;
