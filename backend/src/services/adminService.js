import bcrypt from "bcrypt";
import crypto from "crypto";
import validator from "validator";

import {
    getAdminDashboardStats,
    getAllUsers,
    getUserById,
    getUserByEmail,
    updateUserStatus,
    createShopOwner,
    getAdminShopOwners,
    getAdminShopOwnerById,
    getEligibleAdminShopOwners,
    resendShopOwnerInvitation,
    getAdminOrders,
    getAdminOrderById,
    cancelAdminOrder,
    getAdminReports,
    getAdminProductVerificationQueue,
    getAdminProductVerificationDetails,
    decideAdminProductVerification,
    retryAdminProductVerification
} from "../models/adminModel.js";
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
// ALLOWED VALUES
// ======================================
const allowedRoles = [
    "customer",
    "shop_owner",
    "delivery_boy",
    "admin"
];

const allowedStatuses = [
    "active",
    "inactive",
    "blocked",
    "pending"
];

// ======================================
// ADMIN DASHBOARD
// ======================================
export const getAdminDashboardService = async () => {
    return await getAdminDashboardStats();
};

// ======================================
// GET ALL USERS
// ======================================
export const getUsersService = async (filters) => {
    const {
        search = "",
        role = "",
        status = "",
        page = 1,
        limit = 10
    } = filters;

    if (
        typeof search !== "string" ||
        typeof role !== "string" ||
        typeof status !== "string"
    ) {
        throw createError("Invalid filter values.");
    }

    if (role && !allowedRoles.includes(role)) {
        throw createError("Invalid user role.");
    }

    if (status && !allowedStatuses.includes(status)) {
        throw createError("Invalid user status.");
    }

    const currentPage = Number(page);
    const pageLimit = Number(limit);

    if (
        !Number.isInteger(currentPage) ||
        currentPage < 1 ||
        !Number.isInteger(pageLimit) ||
        pageLimit < 1 ||
        pageLimit > 100
    ) {
        throw createError("Invalid pagination values.");
    }

    return await getAllUsers({
        search: search.trim(),
        role,
        status,
        page: currentPage,
        limit: pageLimit
    });
};

// ======================================
// GET USER DETAILS
// ======================================
export const getUserDetailsService = async (userId) => {
    const id = Number(userId);

    if (!Number.isInteger(id) || id < 1) {
        throw createError("Invalid user ID.");
    }

    const user = await getUserById(id);

    if (!user) {
        throw createError("User not found.", 404);
    }

    return user;
};

// ======================================
// CHANGE USER STATUS
// ======================================
export const changeUserStatusService = async (
    userId,
    status,
    adminId
) => {
    const id = Number(userId);

    if (!Number.isInteger(id) || id < 1) {
        throw createError("Invalid user ID.");
    }

    if (!allowedStatuses.includes(status)) {
        throw createError("Invalid user status.");
    }

    if (id === Number(adminId)) {
        throw createError(
            "You cannot change your own account status."
        );
    }

    const user = await getUserById(id);

    if (!user) {
        throw createError("User not found.", 404);
    }

    await updateUserStatus(id, status);

    return {
        user_id: id,
        status
    };
};

// ======================================
// CREATE SHOP OWNER ACCOUNT
// ======================================
export const createShopOwnerService = async (data) => {
    const { full_name, email, phone } = data || {};

    if (!full_name || !email || !phone) {
        throw createError(
            "Full name, email and phone are required."
        );
    }

    if (
        typeof full_name !== "string" ||
        typeof email !== "string" ||
        typeof phone !== "string"
    ) {
        throw createError("Invalid input data.");
    }

    const cleanName = full_name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
        throw createError(
            "Full name must contain 2 to 100 characters."
        );
    }

    if (!validator.isEmail(cleanEmail)) {
        throw createError("Please provide a valid email address.");
    }

    if (!/^[0-9]{10,15}$/.test(cleanPhone)) {
        throw createError(
            "Phone number must contain 10 to 15 digits."
        );
    }

    const existing = await getUserByEmail(cleanEmail, cleanPhone);

    if (existing) {
        throw createError(
            "Email or phone number already exists.",
            409
        );
    }

    // Generate a secure, unusable initial password.
    const initialPassword = crypto.randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(initialPassword, 12);

    // Generate a secure, one-time invitation token.
    const invitationToken = crypto.randomBytes(32).toString("hex");

    const tokenHash = crypto
        .createHash("sha256")
        .update(invitationToken)
        .digest("hex");

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const userId = await createShopOwner(
        cleanName,
        cleanEmail,
        cleanPhone,
        passwordHash,
        tokenHash,
        expiresAt
    );

    try {
        const {
            sendShopOwnerInvitationEmailService
        } = await import("./emailVerificationService.js");

        await sendShopOwnerInvitationEmailService({
            userId,
            fullName: cleanName,
            email: cleanEmail,
            token: invitationToken
        });
    } catch (error) {
        console.error(
            "Shop Owner invitation email error:",
            error.message
        );

        throw createError(
            "Shop Owner account was created, but the invitation email could not be sent. Please resend the invitation.",
            503
        );
    }

    return {
        shop_owner: {
            user_id: userId,
            full_name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            role: "shop_owner",
            status: "pending",
            email_verified: 0
        }
    };
};

// ======================================
// APPROVE SHOP OWNER ACCOUNT
// ======================================
export const approveShopOwnerAccountService = async (shopOwnerId) => {
    const id = Number(shopOwnerId);

    if (!Number.isSafeInteger(id) || id < 1) {
        throw createError("Invalid Shop Owner ID.");
    }

    const { approveShopOwnerAccount } = await import(
        "../models/user.model.js"
    );

    try {
        return await approveShopOwnerAccount(id);
    } catch (error) {
        if (error.message === "SHOP_OWNER_NOT_READY_FOR_APPROVAL") {
            throw createError(
                "This Shop Owner has not completed email verification and password setup, or is not awaiting approval.",
                400
            );
        }

        throw error;
    }
};

// ======================================
// RESEND SHOP OWNER INVITATION
// ======================================
export const resendShopOwnerInvitationService = async (shopOwnerId) => {
    const id = Number(shopOwnerId);

    if (!Number.isSafeInteger(id) || id < 1) {
        throw createError("Invalid Shop Owner ID.");
    }

    const invitationToken = crypto.randomBytes(32).toString("hex");

    const tokenHash = crypto
        .createHash("sha256")
        .update(invitationToken)
        .digest("hex");

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    let user;

    try {
        user = await resendShopOwnerInvitation({
            shopOwnerId: id,
            tokenHash,
            expiresAt
        });
    } catch (error) {
        if (error.message === "SHOP_OWNER_NOT_FOUND") {
            throw createError("Shop Owner not found.", 404);
        }

        if (error.message === "SHOP_OWNER_NOT_ELIGIBLE_FOR_RESEND") {
            throw createError(
                "Invitation can only be resent for a pending, unverified account.",
                400
            );
        }

        if (error.message === "INVITATION_RESEND_COOLDOWN") {
            throw createError(
                "Please wait 60 seconds before resending the invitation.",
                429
            );
        }

        throw error;
    }

    const {
        sendShopOwnerInvitationEmailService
    } = await import("./emailVerificationService.js");

    await sendShopOwnerInvitationEmailService({
        userId: user.id,
        fullName: user.full_name,
        email: user.email,
        token: invitationToken
    });

    return {
        shop_owner_id: user.id,
        status: "pending",
        email_verified: 0,
        message: "A new Shop Owner invitation email has been sent."
    };
};

export const getAdminShopOwnersService = async (filters = {}) => {
    const {
        search = "",
        status = "",
        verification = "",
        assignment = "",
        page = 1,
        limit = 10
    } = filters;

    if (
        typeof search !== "string" ||
        typeof status !== "string" ||
        typeof verification !== "string" ||
        typeof assignment !== "string"
    ) {
        throw createError("Invalid Shop Owner filters.");
    }
    if (search.length > 100) {
        throw createError("Search cannot exceed 100 characters.");
    }
    if (status && !allowedStatuses.includes(status)) {
        throw createError("Invalid Shop Owner status.");
    }
    if (!["", "verified", "unverified"].includes(verification)) {
        throw createError("Invalid verification filter.");
    }
    if (!["", "assigned", "unassigned"].includes(assignment)) {
        throw createError("Invalid assignment filter.");
    }

    const currentPage = Number(page);
    const pageLimit = Number(limit);
    if (
        !Number.isInteger(currentPage) ||
        currentPage < 1 ||
        !Number.isInteger(pageLimit) ||
        pageLimit < 1 ||
        pageLimit > 100
    ) {
        throw createError("Invalid pagination values.");
    }

    const result = await getAdminShopOwners({
        search: search.trim(),
        status,
        verification,
        assignment,
        page: currentPage,
        limit: pageLimit
    });
    return {
        ...result,
        page: currentPage,
        limit: pageLimit
    };
};

export const getAdminShopOwnerDetailsService = async (shopOwnerId) => {
    const id = Number(shopOwnerId);
    if (!Number.isSafeInteger(id) || id < 1) {
        throw createError("Invalid Shop Owner ID.");
    }

    const owner = await getAdminShopOwnerById(id);
    if (!owner) {
        throw createError("Shop Owner not found.", 404);
    }
    return owner;
};

export const getEligibleAdminShopOwnersService = async (filters = {}) => {
    const search = filters.search ?? "";
    const page = Number(filters.page ?? 1);
    const limit = Number(filters.limit ?? 50);

    if (typeof search !== "string" || search.length > 100) {
        throw createError("Invalid Shop Owner search.");
    }
    if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw createError("Invalid pagination values.");
    }

    return {
        ...(await getEligibleAdminShopOwners({
            search: search.trim(),
            page,
            limit
        })),
        page,
        limit
    };
};

// ======================================
// DATE VALIDATION
// ======================================
const validateDate = (value) => {
    if (!value) return "";

    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        throw createError("Invalid date filter.");
    }

    return value;
};

// ======================================
// GET ADMIN ORDERS
// ======================================
export const getAdminOrdersService = async (filters) => {
    const page = Number(filters.page ?? 1);
    const limit = Number(filters.limit ?? 10);

    if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw createError("Invalid pagination values.");
    }

    const dateFrom = validateDate(
        filters.dateFrom ?? filters.date_from
    );

    const dateTo = validateDate(
        filters.dateTo ?? filters.date_to
    );

    return getAdminOrders({
        search: typeof filters.search === "string"
            ? filters.search.trim().slice(0, 100)
            : "",

        orderStatus: typeof filters.orderStatus === "string"
            ? filters.orderStatus
            : (filters.status || ""),

        paymentStatus: typeof filters.paymentStatus === "string"
            ? filters.paymentStatus
            : (filters.payment_status || ""),

        dateFrom,
        dateTo,

        sort: typeof filters.sort === "string"
            ? filters.sort
            : "created_desc",

        page,
        limit
    });
};

// ======================================
// GET ADMIN ORDER DETAILS
// ======================================
export const getAdminOrderDetailsService = async (orderId) => {
    const id = Number(orderId);

    if (!Number.isInteger(id) || id < 1) {
        throw createError("Invalid order ID.");
    }

    const order = await getAdminOrderById(id);

    if (!order) {
        throw createError("Order not found.", 404);
    }

    return order;
};

// ======================================
// CANCEL ADMIN ORDER
// ======================================
export const cancelAdminOrderService = async (
    orderId,
    reason,
    adminId
) => {
    const id = Number(orderId);

    if (!Number.isInteger(id) || id < 1) {
        throw createError("Invalid order ID.");
    }

    if (
        reason !== undefined &&
        (typeof reason !== "string" || reason.length > 500)
    ) {
        throw createError("Invalid cancellation reason.");
    }

    return cancelAdminOrder(
        id,
        reason?.trim() || null,
        adminId
    );
};

// ======================================
// GET ADMIN REPORTS
// ======================================
export const getAdminReportsService = async (filters) => {
    return getAdminReports({
        dateFrom: validateDate(
            filters.dateFrom ?? filters.date_from
        ),

        dateTo: validateDate(
            filters.dateTo ?? filters.date_to
        )
    });
};

const verificationHistoryStatuses = new Set([
    "AUTO_APPROVED",
    "ADMIN_APPROVED",
    "ADMIN_REJECTED",
    "CORRECTION_REQUESTED"
]);

const validateProductVerificationId = (value) => {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id < 1) {
        throw createError("Invalid product ID.");
    }
    return id;
};

const validateVerificationAdminId = (value) => {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id < 1) {
        throw createError("Authenticated Admin identity is invalid.", 401);
    }
    return id;
};

const validateAdminVerificationNote = (value, { required = false } = {}) => {
    if (value === undefined || value === null) {
        if (required) throw createError("A decision reason or instruction is required.");
        return null;
    }
    if (typeof value !== "string") {
        throw createError("Decision note must be text.");
    }
    const note = value.trim();
    if (required && !note) {
        throw createError("A decision reason or instruction is required.");
    }
    if (note.length > 2000) {
        throw createError("Decision notes cannot exceed 2000 characters.");
    }
    return note || null;
};

const adminVerificationModelError = (error) => {
    const errorResponses = {
        PRODUCT_VERIFICATION_NOT_FOUND: ["Product verification not found.", 404],
        STALE_PRODUCT_REVISION: ["This product has changed. Refresh before deciding or retrying.", 409],
        INVALID_VERIFICATION_STATE: ["This product is no longer awaiting an Admin decision.", 409],
        ADMIN_DECISION_CONFLICT: ["The product verification changed during this action. Refresh and try again.", 409],
        RETRY_NOT_ALLOWED: ["Only terminal AI_FAILED verifications can be retried.", 409],
        ACTIVE_VERIFICATION_JOB: ["A verification job is already active for this product.", 409]
    };
    const response = errorResponses[error.message];
    return response ? createError(response[0], response[1]) : error;
};

const runAdminVerificationModelAction = async (action) => {
    try {
        return await action();
    } catch (error) {
        throw adminVerificationModelError(error);
    }
};

export const getAdminProductVerificationQueueService = async (filters = {}) => {
    const {
        queue = "review",
        status = "",
        search = "",
        page = 1,
        limit = 20
    } = filters;

    if (!["review", "failed", "history"].includes(queue)) {
        throw createError("Invalid product verification queue.");
    }
    if (typeof search !== "string" || search.length > 100) {
        throw createError("Search must be text and cannot exceed 100 characters.");
    }
    if (typeof status !== "string") {
        throw createError("Invalid product verification status filter.");
    }
    if (status && (queue !== "history" || !verificationHistoryStatuses.has(status))) {
        throw createError("Invalid product verification status filter.");
    }

    const currentPage = Number(page);
    const pageLimit = Number(limit);
    if (
        !Number.isInteger(currentPage) ||
        currentPage < 1 ||
        !Number.isInteger(pageLimit) ||
        pageLimit < 1 ||
        pageLimit > 100
    ) {
        throw createError("Invalid pagination values.");
    }

    const result = await getAdminProductVerificationQueue({
        queue,
        status,
        search: search.trim(),
        page: currentPage,
        limit: pageLimit
    });
    return { ...result, queue };
};

export const getAdminProductVerificationDetailsService = async (productId) => {
    const id = validateProductVerificationId(productId);
    const details = await getAdminProductVerificationDetails(id);
    if (!details) {
        throw createError("Product verification not found.", 404);
    }
    return details;
};

export const approveAdminProductVerificationService = async (
    productId,
    adminId,
    note
) => {
    const id = validateProductVerificationId(productId);
    const authenticatedAdminId = validateVerificationAdminId(adminId);
    const decisionNote = validateAdminVerificationNote(note);

    return runAdminVerificationModelAction(() =>
        decideAdminProductVerification({
            productId: id,
            adminId: authenticatedAdminId,
            decision: "ADMIN_APPROVED",
            status: "ADMIN_APPROVED",
            note: decisionNote
        })
    );
};

export const rejectAdminProductVerificationService = async (
    productId,
    adminId,
    reason
) => {
    const id = validateProductVerificationId(productId);
    const authenticatedAdminId = validateVerificationAdminId(adminId);
    const decisionReason = validateAdminVerificationNote(reason, { required: true });

    return runAdminVerificationModelAction(() =>
        decideAdminProductVerification({
            productId: id,
            adminId: authenticatedAdminId,
            decision: "ADMIN_REJECTED",
            status: "ADMIN_REJECTED",
            note: decisionReason
        })
    );
};

export const requestAdminProductCorrectionService = async (
    productId,
    adminId,
    instructions
) => {
    const id = validateProductVerificationId(productId);
    const authenticatedAdminId = validateVerificationAdminId(adminId);
    const correctionInstructions = validateAdminVerificationNote(
        instructions,
        { required: true }
    );

    return runAdminVerificationModelAction(() =>
        decideAdminProductVerification({
            productId: id,
            adminId: authenticatedAdminId,
            decision: "CORRECTION_REQUESTED",
            status: "CORRECTION_REQUESTED",
            note: correctionInstructions
        })
    );
};

export const retryAdminProductVerificationService = async (
    productId,
    adminId,
    note
) => {
    const id = validateProductVerificationId(productId);
    const authenticatedAdminId = validateVerificationAdminId(adminId);
    const retryNote = validateAdminVerificationNote(note);

    const result = await runAdminVerificationModelAction(() =>
        retryAdminProductVerification({
            productId: id,
            adminId: authenticatedAdminId,
            note: retryNote
        })
    );
    await publishCommittedOutboxEvents(
        "product_verification",
        id
    );
    return result;
};