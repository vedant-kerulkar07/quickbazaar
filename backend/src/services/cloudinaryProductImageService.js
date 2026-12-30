import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import {
    detectProductImageType,
    isCloudinaryProductImageUrl
} from "../utils/productImage.js";

const getCloudinaryCredentials = () => ({
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET
});

export const isCloudinaryConfigured = () => {
    const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
    return Boolean(cloudName && apiKey && apiSecret);
};

export const uploadProductImageToCloudinary = (buffer) => {
    const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
    if (!cloudName || !apiKey || !apiSecret) {
        throw new Error("CLOUDINARY_CONFIG_MISSING");
    }

    const imageType = detectProductImageType(buffer);
    if (!imageType) {
        throw new Error("PRODUCT_IMAGE_SIGNATURE_INVALID");
    }

    cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret
    });

    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder: "quickbazaar/products",
                public_id: randomUUID(),
                resource_type: "image",
                format: imageType.extension.slice(1),
                overwrite: false,
                unique_filename: false
            },
            (error, result) => {
                if (error || !result?.secure_url) {
                    reject(new Error("CLOUDINARY_UPLOAD_FAILED"));
                    return;
                }

                if (!isCloudinaryProductImageUrl(result.secure_url, cloudName)) {
                    reject(new Error("CLOUDINARY_UPLOAD_URL_INVALID"));
                    return;
                }

                resolve(result.secure_url);
            }
        );
        uploadStream.on("error", () => {
            reject(new Error("CLOUDINARY_UPLOAD_FAILED"));
        });
        uploadStream.end(buffer);
    });
};
