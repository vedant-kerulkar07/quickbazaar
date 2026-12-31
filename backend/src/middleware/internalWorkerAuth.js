import crypto from "node:crypto";

const constantTimeEqual = (left, right) => {
    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);
    return leftBuffer.length === rightBuffer.length &&
        crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

export const authorizeInternalWorker = (req, res, next) => {
    const secret = process.env.CRON_SECRET;

    if (!secret) {
        return res.status(503).json({
            success: false,
            message: "Internal worker authentication is not configured."
        });
    }

    const authorization = req.get("authorization") || "";
    if (!constantTimeEqual(authorization, `Bearer ${secret}`)) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized internal worker request."
        });
    }

    return next();
};
