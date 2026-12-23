import crypto from "crypto";
import transporter from "../config/email.js";

import {
    findUserByEmail,
    findUserForEmailVerification,
    createEmailVerificationToken,
    verifyEmailWithToken,
    invalidateEmailVerificationTokens
} from "../models/user.model.js";

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const escapeHtml = (value = "") => {
    const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    };

    return String(value).replace(
        /[&<>"']/g,
        (character) => entities[character]
    );
};

// ======================================
// SEND CUSTOMER VERIFICATION EMAIL
// ======================================
export const sendVerificationEmailService = async (userId) => {
    const user = await findUserForEmailVerification(userId);

    if (!user) {
        throw createError("User not found", 404);
    }

    if (user.email_verified) {
        throw createError("Email is already verified");
    }

    if (!process.env.FRONTEND_URL) {
        throw createError("Frontend URL is not configured", 500);
    }

    const frontendUrl = process.env.FRONTEND_URL.replace(/\/+$/, "");

    await invalidateEmailVerificationTokens(user.id);

    const verificationToken = crypto
        .randomBytes(32)
        .toString("hex");

    const tokenHash = crypto
        .createHash("sha256")
        .update(verificationToken)
        .digest("hex");

    const expiresAt = new Date(
        Date.now() + 15 * 60 * 1000
    );

    await createEmailVerificationToken(
        user.id,
        tokenHash,
        expiresAt
    );

    const verificationLink =
        `${frontendUrl}/verify-email/${verificationToken}`;

    const safeName = escapeHtml(user.full_name);

    await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: user.email,
        subject: "Verify Your QuickBazaar Email",

        html: `
            <!DOCTYPE html>
            <html>
            <body style="margin:0;padding:30px;background:#f7f8f5;font-family:Arial,sans-serif;">

                <div style="max-width:560px;margin:auto;padding:30px;background:#ffffff;border:1px solid #e8eae5;border-radius:12px;">

                    <h2 style="color:#252525;">
                        Welcome to QuickBazaar!
                    </h2>

                    <p>Hello ${safeName},</p>

                    <p>
                        Please verify your email address
                        by clicking the button below.
                    </p>

                    <a
                        href="${verificationLink}"
                        style="display:inline-block;padding:13px 24px;background:#168b45;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;"
                    >
                        Verify Email
                    </a>

                    <p style="margin-top:24px;color:#666;">
                        This verification link expires in 15 minutes.
                    </p>

                    <p style="color:#666;">
                        If you did not request this email,
                        you can safely ignore it.
                    </p>

                    <p>
                        Thanks,<br>
                        QuickBazaar Team
                    </p>

                </div>

            </body>
            </html>
        `
    });

    return {
        message: "Verification email sent successfully"
    };
};

// ======================================
// SEND DELIVERY PARTNER INVITATION EMAIL
// ======================================
export const sendDeliveryBoyInvitationEmailService = async ({
    userId,
    fullName,
    email,
    token
}) => {
    if (!userId || !fullName || !email || !token) {
        throw createError(
            "Delivery Partner invitation details are required."
        );
    }

    if (!/^[a-f0-9]{64}$/i.test(token)) {
        throw createError("Invalid invitation token.");
    }

    if (!process.env.FRONTEND_URL) {
        throw createError(
            "Frontend URL is not configured.",
            500
        );
    }

    const frontendUrl = process.env.FRONTEND_URL.replace(/\/+$/, "");

    const invitationLink =
        `${frontendUrl}/delivery-partner/setup-password/${token}`;

    const safeName = escapeHtml(fullName);

    await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: email,
        subject: "Your QuickBazaar Delivery Partner Invitation",

        html: `
            <!DOCTYPE html>
            <html>
            <body style="margin:0;padding:30px;background:#f7f8f5;font-family:Arial,sans-serif;">

                <div style="max-width:560px;margin:auto;padding:30px;background:#ffffff;border:1px solid #e8eae5;border-radius:12px;">

                    <h2 style="color:#252525;">
                        Welcome to QuickBazaar Delivery!
                    </h2>

                    <p>Hello ${safeName},</p>

                    <p>
                        You have been invited to join
                        QuickBazaar as a Delivery Partner.
                    </p>

                    <p>
                        To complete your registration,
                        verify your email address and create
                        your own secure password.
                    </p>

                    <a
                        href="${invitationLink}"
                        style="display:inline-block;padding:13px 24px;background:#168b45;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;"
                    >
                        Complete Registration
                    </a>

                    <p style="margin-top:24px;color:#666;">
                        This invitation link expires in 15 minutes.
                    </p>

                    <p style="color:#666;">
                        After completing registration, your account
                        will remain pending until an administrator
                        approves it.
                    </p>

                    <p style="color:#666;">
                        If you were not expecting this invitation,
                        you can safely ignore this email.
                    </p>

                    <p>
                        Thanks,<br>
                        QuickBazaar Team
                    </p>

                </div>

            </body>
            </html>
        `
    });

    return {
        message: "Delivery Partner invitation email sent successfully."
    };
};

// ======================================
// SEND SHOP OWNER INVITATION EMAIL
// ======================================
export const sendShopOwnerInvitationEmailService = async ({
    userId,
    fullName,
    email,
    token
}) => {
    if (!userId || !fullName || !email || !token) {
        throw createError("Shop Owner invitation details are required.");
    }
    if (!/^[a-f0-9]{64}$/i.test(token)) {
        throw createError("Invalid invitation token.");
    }
    if (!process.env.FRONTEND_URL) {
        throw createError("Frontend URL is not configured.", 500);
    }

    const frontendUrl = process.env.FRONTEND_URL.replace(/\/+$/, "");
    const invitationLink = `${frontendUrl}/shop-owner/setup-password/${token}`;
    const safeName = escapeHtml(fullName);

    await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: email,
        subject: "Set Up Your QuickBazaar Shop Owner Account",
        html: `
            <!DOCTYPE html>
            <html>
            <body style="margin:0;padding:30px;background:#f7f8f5;font-family:Arial,sans-serif;">
              <div style="max-width:560px;margin:auto;padding:30px;background:#ffffff;border:1px solid #e8eae5;border-radius:12px;">
                <h2 style="color:#252525;">Welcome to QuickBazaar!</h2>
                <p>Hello ${safeName},</p>
                <p>You have been invited to join QuickBazaar as a Shop Owner.</p>
                <p>Use the secure link below to verify your email and create your own password.</p>
                <a href="${invitationLink}" style="display:inline-block;padding:13px 24px;background:#168b45;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">Set Up Password</a>
                <p style="margin-top:24px;color:#666;">This invitation expires in 15 minutes.</p>
                <p style="color:#666;">After setup, your account will remain pending until an administrator approves it.</p>
                <p style="color:#666;">If you did not expect this invitation, you can ignore this email.</p>
                <p>Thanks,<br>QuickBazaar Team</p>
              </div>
            </body>
            </html>
        `
    });

    return { message: "Shop Owner invitation email sent successfully." };
};

// ======================================
// VERIFY CUSTOMER EMAIL
// ======================================
export const verifyEmailService = async (token) => {
    if (
        !token ||
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/i.test(token)
    ) {
        throw createError("Invalid verification token");
    }

    const tokenHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

    const verified = await verifyEmailWithToken(tokenHash);

    if (!verified) {
        throw createError(
            "Verification link is invalid, expired, or already used"
        );
    }

    return {
        message: "Email verified successfully"
    };
};

// ======================================
// RESEND VERIFICATION BY USER ID
// ======================================
export const resendVerificationEmailService = async (userId) => {
    return sendVerificationEmailService(userId);
};

// ======================================
// PUBLIC RESEND BY EMAIL
// ======================================
export const resendVerificationEmailByEmailService = async (email) => {
    if (!email || typeof email !== "string") {
        throw createError("A valid email address is required");
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        throw createError("A valid email address is required");
    }

    const user = await findUserByEmail(normalizedEmail);

    if (!user || user.email_verified) {
        return {
            message:
                "If an account exists and needs verification, a verification email will be sent."
        };
    }

    await sendVerificationEmailService(user.user_id);

    return {
        message:
            "If an account exists and needs verification, a verification email will be sent."
    };
};