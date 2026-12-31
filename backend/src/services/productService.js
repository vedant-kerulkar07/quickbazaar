
import {
    createProduct,
    getProductsByOwner,
    getProductByOwner,
    updateProduct,
    updateProductStock,
    updateProductStatus,
    deleteProduct
} from "../models/productModel.js";
import { createProductRevisionHash } from "../utils/productRevision.js";
import { isAllowedProductImage } from "../utils/productImage.js";
import {
    publishCommittedOutboxEvents
} from "./backgroundJobOutboxService.js";

// ======================================
// SERVICE ERROR HELPER
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATION HELPERS
// ======================================
const validatePositiveId = (value, fieldName) => {
    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0) {
        throw createError(`${fieldName} must be a valid ID.`);
    }

    return id;
};

const validatePrice = (value, fieldName) => {
    const price = Number(value);

    if (
        value === "" ||
        value === null ||
        value === undefined ||
        !Number.isFinite(price) ||
        price <= 0 ||
        !/^\d+(\.\d{1,2})?$/.test(String(value))
    ) {
        throw createError(`${fieldName} must be a valid positive amount with up to 2 decimal places.`);
    }

    return price;
};

const validateProductData = (data, existingProduct = null) => {
    const category_id = validatePositiveId(
        data.category_id,
        "Category ID"
    );

    const product_name = String(data.product_name ?? "").trim();

    if (product_name.length < 2 || product_name.length > 150) {
        throw createError("Product name must contain 2 to 150 characters.");
    }

    const slug = String(data.slug ?? "")
        .trim()
        .toLowerCase();

    if (
        !slug ||
        slug.length > 180 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ) {
        throw createError("Please provide a valid product slug.");
    }

    const price = validatePrice(data.price, "Price");

    let discount_price = null;

    if (
        data.discount_price !== undefined &&
        data.discount_price !== null &&
        data.discount_price !== ""
    ) {
        discount_price = validatePrice(
            data.discount_price,
            "Discount price"
        );

        if (discount_price >= price) {
            throw createError("Discount price must be less than the regular price.");
        }
    }

    let stock_quantity = existingProduct
        ? Number(existingProduct.stock_quantity)
        : 0;

    if (data.stock_quantity !== undefined) {
        stock_quantity = Number(data.stock_quantity);
    }

    if (
        !Number.isInteger(stock_quantity) ||
        stock_quantity < 0
    ) {
        throw createError("Stock quantity must be a non-negative whole number.");
    }

    const unit = String(data.unit ?? existingProduct?.unit ?? "piece").trim();

    if (!unit || unit.length > 30) {
        throw createError("Unit must contain 1 to 30 characters.");
    }

    const description = data.description ?? null;
    const product_image = data.product_image ?? existingProduct?.product_image ?? null;

    if (
        description !== null &&
        typeof description !== "string"
    ) {
        throw createError("Description must be text.");
    }

    if (
        product_image !== null &&
        (
            typeof product_image !== "string" ||
            product_image.length > 255 ||
            !isAllowedProductImage(product_image)
        )
    ) {
        throw createError("Product image must be uploaded through the product image endpoint.");
    }

    return {
        category_id,
        product_name,
        slug,
        description,
        price,
        discount_price,
        stock_quantity,
        unit,
        product_image
    };
};

// ======================================
// CREATE PRODUCT
// ======================================
export const createOwnerProductService = async (ownerId, data) => {
    const shop_id = validatePositiveId(data.shop_id, "Shop ID");

    const productData = validateProductData(data);

    const productId = await createProduct(ownerId, {
        ...productData,
        shop_id
    });
    await publishCommittedOutboxEvents(
        "product_verification",
        productId
    );
    return productId;
};

// ======================================
// GET OWNER PRODUCTS
// ======================================
export const listOwnerProductsService = async (ownerId, filters) => {
    const page = Number(filters.page ?? 1);
    const limit = Number(filters.limit ?? 10);

    if (!Number.isInteger(page) || page < 1) {
        throw createError("Page must be a positive whole number.");
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw createError("Limit must be between 1 and 100.");
    }

    const normalizedFilters = {
        page,
        limit,
        search: String(filters.search ?? "").trim(),
        shop_id: filters.shop_id
            ? validatePositiveId(filters.shop_id, "Shop ID")
            : null,
        category_id: filters.category_id
            ? validatePositiveId(filters.category_id, "Category ID")
            : null,
        status: filters.status ?? null
    };

    const allowedStatuses = ["active", "inactive", "out_of_stock"];

    if (
        normalizedFilters.status &&
        !allowedStatuses.includes(normalizedFilters.status)
    ) {
        throw createError("Invalid product status.");
    }

    return await getProductsByOwner(ownerId, normalizedFilters);
};

// ======================================
// GET SINGLE PRODUCT
// ======================================
export const getOwnerProductDetailsService = async (
    productId,
    ownerId
) => {
    const id = validatePositiveId(productId, "Product ID");

    const product = await getProductByOwner(id, ownerId);

    if (!product) {
        throw createError("Product not found.", 404);
    }

    return product;
};

// ======================================
// UPDATE PRODUCT
// ======================================
export const updateOwnerProductService = async (
    productId,
    ownerId,
    data
) => {
    const id = validatePositiveId(productId, "Product ID");

    const existingProduct = await getProductByOwner(id, ownerId);

    if (!existingProduct) {
        throw createError("Product not found.", 404);
    }

    const productData = validateProductData(data, existingProduct);
    const verificationRestarted =
        createProductRevisionHash(existingProduct) !==
        createProductRevisionHash(productData);

    if (
        existingProduct.verification_status === "ADMIN_REJECTED" &&
        verificationRestarted
    ) {
        throw createError(
            "This product was rejected and cannot be resubmitted. Contact support for assistance.",
            409
        );
    }

    const result = await updateProduct(id, ownerId, productData);
    if (verificationRestarted) {
        await publishCommittedOutboxEvents(
            "product_verification",
            id
        );
    }
    return {
        ...result,
        verification_restarted: verificationRestarted,
        correction_resubmitted:
            existingProduct.verification_status === "CORRECTION_REQUESTED" &&
            verificationRestarted
    };
};

// ======================================
// UPDATE PRODUCT STOCK
// ======================================
export const updateOwnerProductStockService = async (
    productId,
    ownerId,
    stockQuantity
) => {
    const id = validatePositiveId(productId, "Product ID");

    const quantity = Number(stockQuantity);

    if (
        stockQuantity === undefined ||
        stockQuantity === null ||
        stockQuantity === "" ||
        !Number.isInteger(quantity) ||
        quantity < 0
    ) {
        throw createError("Stock quantity must be a non-negative whole number.");
    }

    const product = await getProductByOwner(id, ownerId);

    if (!product) {
        throw createError("Product not found.", 404);
    }

    return await updateProductStock(id, ownerId, quantity);
};

// ======================================
// CHANGE PRODUCT STATUS
// ======================================
export const changeOwnerProductStatusService = async (
    productId,
    ownerId,
    status
) => {
    const id = validatePositiveId(productId, "Product ID");

    if (!["active", "inactive"].includes(status)) {
        throw createError("Status must be active or inactive.");
    }

    const product = await getProductByOwner(id, ownerId);

    if (!product) {
        throw createError("Product not found.", 404);
    }

    if (status === "active" && Number(product.stock_quantity) === 0) {
        throw createError("You cannot activate a product with zero stock.");
    }

    return await updateProductStatus(id, ownerId, status);
};

// ======================================
// DELETE PRODUCT
// ======================================
export const deleteOwnerProductService = async (
    productId,
    ownerId
) => {
    const id = validatePositiveId(productId, "Product ID");

    const product = await getProductByOwner(id, ownerId);

    if (!product) {
        throw createError("Product not found.", 404);
    }

    return await deleteProduct(id, ownerId);
};
