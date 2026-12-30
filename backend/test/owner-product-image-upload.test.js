import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Writable } from "node:stream";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";

import { v2 as cloudinary } from "cloudinary";
import pool from "../src/config/database.js";
import ownerProductRoutes from "../src/routes/ownerProductRoutes.js";

const jpegJfif = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
    0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xd9
]);
const jpeg = Buffer.from([
    0xff, 0xd8, 0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0xff, 0xd9
]);
const png = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x00
]);
const webp = Buffer.from("RIFF0000WEBP", "ascii");

test("Shop Owner image upload streams validated images to Cloudinary and handles failures safely", async () => {
    const originalEnvironment = {
        JWT_SECRET: process.env.JWT_SECRET,
        CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
        CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
        CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET
    };
    const originalExecute = pool.execute;
    const originalUploadStream = cloudinary.uploader.upload_stream;
    const uploadCalls = [];
    let uploadFailure = false;
    cloudinary.uploader.upload_stream = (options, callback) => {
        const chunks = [];
        const stream = new Writable({
            write(chunk, _encoding, done) {
                chunks.push(Buffer.from(chunk));
                done();
            }
        });
        stream.on("finish", () => {
            uploadCalls.push({ options, buffer: Buffer.concat(chunks) });
            if (uploadFailure) {
                callback(new Error("mock Cloudinary failure"));
                return;
            }
            callback(null, {
                secure_url: `https://res.cloudinary.com/test-cloud/image/upload/v1234567890/${options.folder}/${options.public_id}.${options.format}`
            });
        });
        return stream;
    };
    process.env.JWT_SECRET = "owner-product-image-upload-test-secret";
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    process.env.CLOUDINARY_API_KEY = "test-api-key";
    process.env.CLOUDINARY_API_SECRET = "test-api-secret";
    pool.execute = async (sql) => {
        if (sql.includes("FROM users")) {
            return [[{
                id: 4,
                role: "shop_owner",
                status: "active",
                email_verified: 1
            }], []];
        }
        if (sql.includes("FROM shops")) {
            return [[{ id: 8, shop_owner_id: 4 }], []];
        }
        throw new Error(`Unexpected SQL in image upload test: ${sql}`);
    };

    const app = express();
    const token = jwt.sign(
        { user_id: 4, role: "shop_owner" },
        process.env.JWT_SECRET,
        { algorithm: "HS256" }
    );
    app.use((req, _res, next) => {
        req.cookies = { qb_token: token };
        next();
    });
    app.use("/products", ownerProductRoutes);

    const server = createServer(app);
    try {
        await new Promise((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });
        const address = server.address();
        assert.ok(address && typeof address === "object");
        const endpoint = `http://127.0.0.1:${address.port}/products/upload-image`;

        const upload = async (filename, mimeType, bytes) => {
            const form = new FormData();
            form.append("shop_id", "8");
            form.append("image", new Blob([bytes], { type: mimeType }), filename);
            return fetch(endpoint, { method: "POST", body: form });
        };

        for (const [filename, mimeType, bytes, storedExtension] of [
            ["product.jfif", "image/jpeg", jpegJfif, ".jpg"],
            ["product.jpg", "image/jpeg", jpeg, ".jpg"],
            ["product.jpeg", "image/jpeg", jpeg, ".jpg"],
            ["product.png", "image/png", png, ".png"],
            ["product.webp", "image/webp", webp, ".webp"]
        ]) {
            const response = await upload(filename, mimeType, bytes);
            assert.equal(response.status, 201, `${filename} should upload`);
            const body = await response.json();
            const imageUrl = body.data.image_url;
            assert.deepEqual(Object.keys(body), ["success", "data"]);
            assert.match(
                imageUrl,
                /^https:\/\/res\.cloudinary\.com\/test-cloud\/image\/upload\/v1234567890\/quickbazaar\/products\/[a-f0-9-]{36}\.(jpg|png|webp)$/
            );
            assert.equal(uploadCalls.at(-1).options.folder, "quickbazaar/products");
            assert.equal(
                uploadCalls.at(-1).buffer.compare(bytes),
                0
            );
            if (filename.endsWith(".jfif")) {
                assert.ok(imageUrl.endsWith(storedExtension));
            }
        }

        const unsupported = await upload("product.gif", "image/gif", Buffer.from("GIF89a"));
        assert.equal(unsupported.status, 400);
        assert.match((await unsupported.json()).message, /JPEG\/JFIF, PNG or WebP/);

        const renamedText = await upload(
            "renamed.jfif",
            "image/jpeg",
            Buffer.from("not an image")
        );
        assert.equal(renamedText.status, 400);
        assert.match((await renamedText.json()).message, /valid JPEG, PNG or WebP/);

        const wrongMime = await upload("wrong-mime.png", "image/png", jpeg);
        assert.equal(wrongMime.status, 400);
        assert.match((await wrongMime.json()).message, /does not match/);

        const oversized = await upload(
            "large.jpg",
            "image/jpeg",
            Buffer.concat([jpeg, Buffer.alloc(4 * 1024 * 1024)])
        );
        assert.equal(oversized.status, 413);
        assert.equal(
            (await oversized.json()).message,
            "Product images must be 4 MB or smaller."
        );

        uploadFailure = true;
        const failed = await upload("failed.jpg", "image/jpeg", jpeg);
        assert.equal(failed.status, 502);
        assert.deepEqual(await failed.json(), {
            success: false,
            message: "Unable to upload product image."
        });
        uploadFailure = false;

        const originalSecret = process.env.CLOUDINARY_API_SECRET;
        delete process.env.CLOUDINARY_API_SECRET;
        const unconfigured = await upload("unconfigured.jpg", "image/jpeg", jpeg);
        assert.equal(unconfigured.status, 503);
        assert.deepEqual(await unconfigured.json(), {
            success: false,
            message: "Image uploads are temporarily unavailable."
        });
        process.env.CLOUDINARY_API_SECRET = originalSecret;
    } finally {
        await new Promise((resolve) => server.close(resolve));
        cloudinary.uploader.upload_stream = originalUploadStream;
        pool.execute = originalExecute;
        for (const [key, value] of Object.entries(originalEnvironment)) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    }
});
