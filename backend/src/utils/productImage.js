const legacyProductImagePattern =
    /^\/uploads\/products\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp)$/i;

const imageSignatures = [
    {
        extension: ".jpg",
        mimeType: "image/jpeg",
        matches: (buffer) =>
            buffer.length >= 3 &&
            buffer[0] === 0xff &&
            buffer[1] === 0xd8 &&
            buffer[2] === 0xff
    },
    {
        extension: ".png",
        mimeType: "image/png",
        matches: (buffer) =>
            buffer.length >= 8 &&
            buffer.subarray(0, 8).equals(
                Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
            )
    },
    {
        extension: ".webp",
        mimeType: "image/webp",
        matches: (buffer) =>
            buffer.length >= 12 &&
            buffer.toString("ascii", 0, 4) === "RIFF" &&
            buffer.toString("ascii", 8, 12) === "WEBP"
    }
];

export const isLegacyProductImagePath = (productImage) =>
    typeof productImage === "string" &&
    legacyProductImagePattern.test(productImage);

export const detectProductImageType = (buffer) =>
    imageSignatures.find((signature) => signature.matches(buffer)) ?? null;

export const isCloudinaryProductImageUrl = (
    productImage,
    cloudName = process.env.CLOUDINARY_CLOUD_NAME
) => {
    if (
        typeof productImage !== "string" ||
        typeof cloudName !== "string" ||
        !/^[a-z0-9][a-z0-9_-]*$/i.test(cloudName)
    ) {
        return false;
    }

    let url;
    try {
        url = new URL(productImage);
    } catch {
        return false;
    }

    if (
        url.protocol !== "https:" ||
        url.host !== "res.cloudinary.com" ||
        url.username ||
        url.password ||
        url.port ||
        productImage.includes("?") ||
        productImage.includes("#") ||
        url.search ||
        url.hash ||
        url.href !== productImage
    ) {
        return false;
    }

    const cloudNamePath = cloudName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const secureUrlPath = new RegExp(
        `^/${cloudNamePath}/image/upload/v[0-9]+/quickbazaar/products/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\\.(jpg|png|webp)$`
    );
    return secureUrlPath.test(url.pathname);
};

export const isAllowedProductImage = (productImage) =>
    isLegacyProductImagePath(productImage) ||
    isCloudinaryProductImageUrl(productImage);
