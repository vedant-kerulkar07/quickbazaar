import Groq from "groq-sdk";
import fs from "node:fs/promises";
import path from "node:path";
import { productImageDirectory } from "../config/uploads.js";
import { getGroqConfig } from "../config/groqConfig.js";
import { buildProductVerificationPrompt } from "./productVerificationPrompt.js";
import { validateAiProductResult } from "../validators/aiProductResultValidator.js";

let groqClient = null;
let groqClientApiKey = null;

const getGroqClient = (apiKey, timeoutMs) => {
    if (!groqClient || groqClientApiKey !== apiKey) {
        groqClient = new Groq({
            apiKey,
            timeout: timeoutMs,
            maxRetries: 0
        });
        groqClientApiKey = apiKey;
    }
    return groqClient;
};

const aiSchema = {
    type: "object",
    properties: {
        overall_score: { type: "number", minimum: 0, maximum: 1 },
        mandatory_checks: {
            type: "object",
            properties: {
                name: { type: "boolean" },
                description: { type: "boolean" },
                category: { type: "boolean" },
                image: { type: "boolean" },
                quantity: { type: "boolean" },
                price: { type: "boolean" },
                required_fields: { type: "boolean" },
                duplicate_risk: { type: "boolean" },
                restricted_content: { type: "boolean" }
            },
            required: [
                "name", "description", "category", "image", "quantity",
                "price", "required_fields", "duplicate_risk", "restricted_content"
            ],
            additionalProperties: false
        },
        name_suggestion: { type: "string" },
        description_suggestion: { type: "string" },
        suggested_category_id: { type: "integer", minimum: 0 },
        category_match: { type: "boolean" },
        image_assessment: {
            type: "object",
            properties: {
                relevant: { type: "boolean" },
                clear: { type: "boolean" },
                uncertain: { type: "boolean" },
                details: { type: "string" }
            },
            required: ["relevant", "clear", "uncertain", "details"],
            additionalProperties: false
        },
        quantity_assessment: {
            type: "object",
            properties: {
                consistent: { type: "boolean" },
                uncertain: { type: "boolean" },
                details: { type: "string" }
            },
            required: ["consistent", "uncertain", "details"],
            additionalProperties: false
        },
        reasons: { type: "array", items: { type: "string" } },
        warnings: { type: "array", items: { type: "string" } },
        blocking_warnings: { type: "array", items: { type: "string" } },
        uncertainties: { type: "array", items: { type: "string" } },
        blocking_uncertainties: { type: "array", items: { type: "string" } },
        correction_issues: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    issue_type: {
                        type: "string",
                        enum: [
                            "WRONG_PRODUCT_IMAGE",
                            "UNCLEAR_PRODUCT_IMAGE",
                            "WRONG_CATEGORY",
                            "MISSING_DESCRIPTION",
                            "QUANTITY_MISMATCH"
                        ]
                    },
                    confidence: { type: "number", minimum: 0, maximum: 1 },
                    instruction: { type: "string" }
                },
                required: ["issue_type", "confidence", "instruction"],
                additionalProperties: false
            }
        },
        recommendation: {
            type: "string",
            enum: [
                "AUTO_APPROVE",
                "APPROVE",
                "NEEDS_REVIEW",
                "CORRECTION_REQUESTED",
                "AI_FAILED"
            ]
        }
    },
    required: [
        "overall_score", "mandatory_checks", "name_suggestion",
        "description_suggestion", "suggested_category_id", "category_match",
        "image_assessment", "quantity_assessment", "reasons", "warnings",
        "blocking_warnings", "uncertainties", "blocking_uncertainties",
        "correction_issues", "recommendation"
    ],
    additionalProperties: false
};

export const readControlledProductImage = async (productImage) => {
    if (!productImage || !/^\/uploads\/products\/[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(productImage)) {
        throw new Error("IMAGE_MISSING_OR_INVALID");
    }

    const filename = path.basename(productImage);
    const imagePath = path.resolve(productImageDirectory, filename);
    if (path.dirname(imagePath) !== path.resolve(productImageDirectory)) {
        throw new Error("IMAGE_OUTSIDE_CONTROLLED_DIRECTORY");
    }

    const buffer = await fs.readFile(imagePath);
    if (buffer.length > 5 * 1024 * 1024) {
        throw new Error("IMAGE_TOO_LARGE");
    }

    const extension = path.extname(filename).toLowerCase();
    let mimeType;
    if (extension === ".jpg" && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        mimeType = "image/jpeg";
    } else if (extension === ".png" &&
        buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        mimeType = "image/png";
    } else if (extension === ".webp" &&
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP") {
        mimeType = "image/webp";
    } else {
        throw new Error("IMAGE_SIGNATURE_INVALID");
    }

    return {
        mimeType,
        dataUrl: `data:${mimeType};base64,${buffer.toString("base64")}`
    };
};

export const analyzeProductWithGroq = async ({
    product,
    categoryName,
    activeCategories
}) => {
    const config = getGroqConfig();
    if (!config.apiKey) throw new Error("GROQ_API_KEY_MISSING");

    const image = await readControlledProductImage(product.product_image);
    const prompt = buildProductVerificationPrompt({
        product,
        categoryName,
        activeCategories
    });

    const request = getGroqClient(config.apiKey, config.timeoutMs).chat.completions.create({
        model: config.model,
        temperature: 0,
        max_completion_tokens: 1200,
        response_format: {
            type: "json_schema",
            json_schema: {
                name: "quickbazaar_product_verification",
                strict: true,
                schema: aiSchema
            }
        },
        messages: [
            { role: "system", content: prompt.system },
            {
                role: "user",
                content: [
                    { type: "text", text: JSON.stringify(prompt.user) },
                    { type: "image_url", image_url: { url: image.dataUrl } }
                ]
            }
        ]
    });

    const completion = await request;

    const content = completion?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
        throw new Error("GROQ_EMPTY_RESPONSE");
    }

    let parsed;
    try {
        parsed = JSON.parse(content);
    } catch {
        throw new Error("GROQ_INVALID_JSON");
    }

    return {
        model: config.model,
        result: validateAiProductResult(parsed)
    };
};
