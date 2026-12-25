import crypto from "node:crypto";

const normalizeSnapshotValue = (value) => {
    if (value === undefined || value === null) return null;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    return String(value).trim();
};

export const createProductRevisionSnapshot = (product) => ({
    product_name: normalizeSnapshotValue(product.product_name),
    slug: normalizeSnapshotValue(product.slug),
    description: normalizeSnapshotValue(product.description),
    category_id: Number(product.category_id),
    price: Number.isFinite(Number(product.price))
        ? Number(product.price).toFixed(2)
        : null,
    discount_price: product.discount_price === null ||
        product.discount_price === undefined ||
        product.discount_price === ""
        ? null
        : Number.isFinite(Number(product.discount_price))
            ? Number(product.discount_price).toFixed(2)
            : null,
    unit: normalizeSnapshotValue(product.unit),
    product_image: normalizeSnapshotValue(product.product_image)
});

export const createProductRevisionHash = (product) => {
    const snapshot = createProductRevisionSnapshot(product);
    return crypto
        .createHash("sha256")
        .update(JSON.stringify(snapshot))
        .digest("hex");
};
