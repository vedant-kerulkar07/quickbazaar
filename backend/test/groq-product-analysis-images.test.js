import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { productImageDirectory } from "../src/config/uploads.js";
import {
    analyzeProductWithGroq,
    readControlledProductImage
} from "../src/services/groqProductAnalysisService.js";

const jpeg = Buffer.from([
    0xff, 0xd8, 0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0xff, 0xd9
]);

const validAiResult = {
    overall_score: 0.92,
    mandatory_checks: {
        name: true,
        description: true,
        category: true,
        image: true,
        quantity: true,
        price: true,
        required_fields: true,
        duplicate_risk: true,
        restricted_content: true
    },
    name_suggestion: "",
    description_suggestion: "",
    suggested_category_id: 0,
    category_match: true,
    image_assessment: {
        relevant: true,
        clear: true,
        uncertain: false,
        details: "The image clearly matches the submitted product."
    },
    quantity_assessment: {
        consistent: true,
        uncertain: false,
        details: "The unit and submitted quantity are consistent."
    },
    reasons: ["Product information is complete and consistent."],
    warnings: [],
    blocking_warnings: [],
    uncertainties: [],
    blocking_uncertainties: [],
    correction_issues: [],
    recommendation: "AUTO_APPROVE"
};

test("Groq analysis reads legacy files and fetches validated Cloudinary images", async () => {
    const originalFetch = globalThis.fetch;
    const originalGroqKey = process.env.GROQ_API_KEY;
    const originalCloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const filename = `${randomUUID()}.jpg`;
    const legacyPath = `/uploads/products/${filename}`;
    const cloudinaryUrl =
        `https://res.cloudinary.com/groq-test/image/upload/v1234567890/quickbazaar/products/${randomUUID()}.jpg`;
    const imageRequests = [];
    const groqRequests = [];

    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.CLOUDINARY_CLOUD_NAME = "groq-test";
    await mkdir(productImageDirectory, { recursive: true });
    await writeFile(path.join(productImageDirectory, filename), jpeg);

    globalThis.fetch = async (input, options = {}) => {
        const requestUrl = typeof input === "string" ? input : input.url;
        if (requestUrl === cloudinaryUrl) {
            imageRequests.push(options);
            return new Response(jpeg, { status: 200 });
        }
        if (requestUrl === "https://api.groq.com/openai/v1/chat/completions") {
            const body = JSON.parse(options.body);
            const imageContent = body.messages[1].content.find(
                (item) => item.type === "image_url"
            ).image_url.url;
            groqRequests.push(imageContent);
            return Response.json({
                choices: [{ message: { content: JSON.stringify(validAiResult) } }]
            });
        }
        throw new Error(`Unexpected mocked fetch URL: ${requestUrl}`);
    };

    try {
        for (const productImage of [legacyPath, cloudinaryUrl]) {
            const analysis = await analyzeProductWithGroq({
                product: {
                    product_name: "Basmati Rice",
                    product_image: productImage
                },
                categoryName: "Pantry",
                activeCategories: [{ id: 9, category_name: "Pantry" }]
            });
            assert.equal(analysis.result.recommendation, "AUTO_APPROVE");
        }

        assert.deepEqual(groqRequests, [
            `data:image/jpeg;base64,${jpeg.toString("base64")}`,
            `data:image/jpeg;base64,${jpeg.toString("base64")}`
        ]);
        assert.equal(imageRequests.length, 1);
        assert.equal(imageRequests[0].redirect, "error");
        assert.ok(imageRequests[0].signal instanceof AbortSignal);
    } finally {
        globalThis.fetch = originalFetch;
        await unlink(path.join(productImageDirectory, filename));
        if (originalGroqKey === undefined) {
            delete process.env.GROQ_API_KEY;
        } else {
            process.env.GROQ_API_KEY = originalGroqKey;
        }
        if (originalCloudName === undefined) {
            delete process.env.CLOUDINARY_CLOUD_NAME;
        } else {
            process.env.CLOUDINARY_CLOUD_NAME = originalCloudName;
        }
    }
});

test("Groq image fetch enforces the response size cap and signature", async () => {
    const originalFetch = globalThis.fetch;
    const originalCloudName = process.env.CLOUDINARY_CLOUD_NAME;
    process.env.CLOUDINARY_CLOUD_NAME = "groq-test";
    const imageUrl =
        "https://res.cloudinary.com/groq-test/image/upload/v1234567890/quickbazaar/products/00000000-0000-4000-8000-000000000001.jpg";

    try {
        globalThis.fetch = async () =>
            new Response(new Uint8Array(5 * 1024 * 1024 + 1), { status: 200 });
        await assert.rejects(readControlledProductImage(imageUrl), {
            message: "IMAGE_TOO_LARGE"
        });

        globalThis.fetch = async () => new Response(Buffer.from("not an image"), {
            status: 200
        });
        await assert.rejects(readControlledProductImage(imageUrl), {
            message: "IMAGE_SIGNATURE_INVALID"
        });
    } finally {
        globalThis.fetch = originalFetch;
        if (originalCloudName === undefined) {
            delete process.env.CLOUDINARY_CLOUD_NAME;
        } else {
            process.env.CLOUDINARY_CLOUD_NAME = originalCloudName;
        }
    }
});
