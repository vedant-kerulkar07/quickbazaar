export const getGroqConfig = () => ({
    apiKey: process.env.GROQ_API_KEY || "",
    model: process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b",
    timeoutMs: Math.min(
        Math.max(Number.parseInt(process.env.GROQ_TIMEOUT_MS || "30000", 10) || 30000, 5000),
        120000
    ),
    maxRetries: Math.min(
        Math.max(Number.parseInt(process.env.GROQ_MAX_RETRIES || "3", 10) || 3, 1),
        5
    ),
    approvalThreshold: (() => {
        const configured = Number.parseFloat(
            process.env.AI_AUTO_APPROVAL_THRESHOLD || "0.85"
        );
        return Math.min(
            Math.max(Number.isFinite(configured) ? configured : 0.85, 0),
            1
        );
    })(),
    correctionConfidenceThreshold: (() => {
        const configured = Number.parseFloat(
            process.env.AI_CORRECTION_CONFIDENCE_THRESHOLD || "0.85"
        );
        return Math.min(
            Math.max(Number.isFinite(configured) ? configured : 0.85, 0),
            1
        );
    })()
});
