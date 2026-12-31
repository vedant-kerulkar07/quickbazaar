import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { productImageDirectory } from "./config/uploads.js";

import authRoutes from "./routes/authRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import ownerShopRoutes from "./routes/ownerShopRoutes.js";
import ownerDashboardRoutes from "./routes/ownerDashboardRoutes.js";
import ownerReportRoutes from "./routes/ownerReportRoutes.js";
import ownerNotificationRoutes from "./routes/ownerNotificationRoutes.js";
import shopRoutes from "./routes/shopRoutes.js";
import ownerProductRoutes from "./routes/ownerProductRoutes.js";
import customerProductRoutes from "./routes/customerProductRoutes.js";
import customerCategoryRoutes from "./routes/customerCategoryRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import customerAddressRoutes from "./routes/customerAddressRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import customerOrderRoutes from "./routes/customerOrderRoutes.js";
import ownerOrderRoutes from "./routes/ownerOrderRoutes.js";
import deliveryBoyRoutes from "./routes/deliveryBoyRoutes.js";
import deliveryAssignmentRoutes from "./routes/deliveryAssignmentRoutes.js";
import deliveryBoyOrderRoutes from "./routes/deliveryBoyOrderRoutes.js";
import deliveryBoyLocationRoutes from "./routes/deliveryBoyLocationRoutes.js";
import customerDeliveryTrackingRoutes from "./routes/customerDeliveryTrackingRoutes.js";
import deliveryBoyEarningRoutes from "./routes/deliveryBoyEarningRoutes.js";
import deliveryBoyPaymentRoutes from "./routes/deliveryBoyPaymentRoutes.js";
import deliveryBoyProfileRoutes from "./routes/deliveryBoyProfileRoutes.js";
import deliveryBoyHistoryRoutes from "./routes/deliveryBoyHistoryRoutes.js";
import deliveryBoyNotificationRoutes from "./routes/deliveryBoyNotificationRoutes.js";
import inventoryRoutes from "./routes/inventoryRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import paymentWebhookRoutes from "./routes/paymentWebhookRoutes.js";
import customerRefundRoutes from "./routes/customerRefundRoutes.js";
import customerNotificationRoutes from "./routes/customerNotificationRoutes.js";
import internalWorkerRoutes from "./routes/internalWorkerRoutes.js";
import qstashWorkerRoutes from "./routes/qstashWorkerRoutes.js";

const app = express();

app.disable("x-powered-by");
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// ======================================
// CORS CONFIGURATION
// ======================================

const allowedOrigins = [
    process.env.FRONTEND_URL,
    ...(process.env.FRONTEND_URLS || "").split(",")
]
    .map((origin) => origin?.trim())
    .filter(Boolean);

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }

            return callback(null, false);
        },
        credentials: true
    })
);

// Reject cross-origin unsafe requests even if a browser omitted CORS preflight
// or a future route accidentally loosened CORS behavior.
app.use((req, res, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
        return next();
    }

    const origin = req.get("origin");
    if (origin && !allowedOrigins.includes(origin)) {
        return res.status(403).json({
            success: false,
            message: "Cross-origin request rejected"
        });
    }

    return next();
});

// ======================================
// RAZORPAY WEBHOOK
// Must be registered before express.json()
// ======================================

app.use("/api/webhooks", paymentWebhookRoutes);

// ======================================
// GLOBAL MIDDLEWARE
// ======================================

app.use("/api/internal/qstash", qstashWorkerRoutes);

app.use(express.json({ limit: "256kb" }));
app.use(cookieParser());

app.use((req, res, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
        return next();
    }

    if (req.get("sec-fetch-site") === "cross-site") {
        return res.status(403).json({
            success: false,
            message: "Cross-site request rejected"
        });
    }

    if (req.get("x-requested-with") !== "XMLHttpRequest") {
        return res.status(403).json({
            success: false,
            message: "CSRF validation failed"
        });
    }

    return next();
});

app.use(
    "/uploads/products",
    express.static(productImageDirectory, {
        dotfiles: "deny",
        index: false,
        immutable: true,
        maxAge: "7d",
        setHeaders: (res) => {
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.setHeader("Content-Disposition", "inline");
        }
    })
);

// ======================================
// WELCOME API
// ======================================

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to QuickBazaar API"
    });
});

// ======================================
// API ROUTES
// ======================================

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin/categories", categoryRoutes);
app.use("/api/owner/shops", ownerShopRoutes);
app.use("/api/owner/dashboard", ownerDashboardRoutes);
app.use("/api/owner/reports", ownerReportRoutes);
app.use("/api/owner/notifications", ownerNotificationRoutes);
app.use("/api/shops", shopRoutes);
app.use("/api/owner/products", ownerProductRoutes);
app.use("/api/products", customerProductRoutes);
app.use("/api/categories", customerCategoryRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/addresses", customerAddressRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/customer/orders", customerOrderRoutes);
app.use("/api/owner/orders", ownerOrderRoutes);
app.use("/api/admin/delivery-boys", deliveryBoyRoutes);
app.use("/api/admin/delivery-assignments", deliveryAssignmentRoutes);
app.use("/api/delivery-boy/orders", deliveryBoyOrderRoutes);
app.use("/api/delivery-boy/location", deliveryBoyLocationRoutes);
app.use("/api/delivery-boy/profile", deliveryBoyProfileRoutes);
app.use("/api/delivery-boy/history", deliveryBoyHistoryRoutes);
app.use("/api/delivery-boy/notifications", deliveryBoyNotificationRoutes);
app.use("/api/customer/delivery-tracking", customerDeliveryTrackingRoutes);
app.use("/api/delivery-boy-earnings", deliveryBoyEarningRoutes);
app.use("/api/delivery-boy-payments", deliveryBoyPaymentRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/customer/refunds", customerRefundRoutes);
app.use("/api/customer/notifications", customerNotificationRoutes);
app.use("/api/internal", internalWorkerRoutes);

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    if (error.type === "entity.too.large" || error.status === 413) {
        return res.status(413).json({
            success: false,
            message: "Request body is too large."
        });
    }

    if (error.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "Request body contains invalid JSON."
        });
    }

    console.error("Unhandled API error:", error);
    return res.status(500).json({
        success: false,
        message: "An unexpected server error occurred."
    });
});

export default app;