import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";

import pool from "../src/config/database.js";
import { productImageDirectory } from "../src/config/uploads.js";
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

test("Shop Owner image upload accepts supported image signatures and rejects invalid uploads", async () => {
    const originalSecret = process.env.JWT_SECRET;
    const originalExecute = pool.execute;
    const writtenFiles = [];
    process.env.JWT_SECRET = "owner-product-image-upload-test-secret";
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
            assert.ok(imageUrl.endsWith(storedExtension));
            if (filename.endsWith(".jfif")) {
                assert.equal(path.extname(imageUrl), ".jpg");
            }
            const storedName = path.basename(imageUrl);
            writtenFiles.push(path.join(productImageDirectory, storedName));
            assert.deepEqual(
                await readFile(path.join(productImageDirectory, storedName)),
                bytes
            );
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

        const oversized = await upload(
            "large.jpg",
            "image/jpeg",
            Buffer.concat([jpeg, Buffer.alloc(5 * 1024 * 1024)])
        );
        assert.equal(oversized.status, 413);
        assert.equal(
            (await oversized.json()).message,
            "Product images must be 5 MB or smaller."
        );
    } finally {
        await new Promise((resolve) => server.close(resolve));
        await Promise.all(writtenFiles.map((file) => unlink(file)));
        pool.execute = originalExecute;
        if (originalSecret === undefined) {
            delete process.env.JWT_SECRET;
        } else {
            process.env.JWT_SECRET = originalSecret;
        }
    }
});
