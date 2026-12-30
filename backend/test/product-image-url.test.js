import assert from "node:assert/strict";
import test from "node:test";

import {
    isAllowedProductImage,
    isCloudinaryProductImageUrl,
    isLegacyProductImagePath
} from "../src/utils/productImage.js";

const cloudinaryImage =
    "https://res.cloudinary.com/my-cloud/image/upload/v1234567890/quickbazaar/products/00000000-0000-4000-8000-000000000001.jpg";

test("product image validation accepts only legacy paths and canonical URLs from this Cloudinary folder", () => {
    const originalCloudName = process.env.CLOUDINARY_CLOUD_NAME;
    process.env.CLOUDINARY_CLOUD_NAME = "my-cloud";

    try {
        assert.equal(
            isLegacyProductImagePath(
                "/uploads/products/00000000-0000-4000-8000-000000000001.webp"
            ),
            true
        );
        assert.equal(isAllowedProductImage(cloudinaryImage), true);
        assert.equal(isCloudinaryProductImageUrl(cloudinaryImage), true);

        for (const invalidUrl of [
            cloudinaryImage.replace("my-cloud", "another-cloud"),
            cloudinaryImage.replace("quickbazaar/products", "other/products"),
            cloudinaryImage.replace("res.cloudinary.com", "example.com"),
            cloudinaryImage.replace("https://", "http://"),
            `${cloudinaryImage}?width=100`,
            `${cloudinaryImage}?`,
            `${cloudinaryImage}#image`,
            `${cloudinaryImage}#`,
            cloudinaryImage.replace("my-cloud", "MY-CLOUD"),
            cloudinaryImage.replace(
                "quickbazaar/products/",
                "quickbazaar/products/../"
            ),
            cloudinaryImage.replace(
                "/image/upload/v",
                "/image/upload/c_fill/v"
            ),
            cloudinaryImage.replace("/v1234567890/", "/upload/"),
            cloudinaryImage.replace(".jpg", ".gif")
        ]) {
            assert.equal(isAllowedProductImage(invalidUrl), false, invalidUrl);
        }

        assert.equal(
            isAllowedProductImage("/uploads/products/legacy.jpg"),
            false
        );
    } finally {
        if (originalCloudName === undefined) {
            delete process.env.CLOUDINARY_CLOUD_NAME;
        } else {
            process.env.CLOUDINARY_CLOUD_NAME = originalCloudName;
        }
    }
});
