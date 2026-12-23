import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";

import authRoutes from "./routes/authRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import ownerShopRoutes from "./routes/ownerShopRoutes.js";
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
import inventoryRoutes from "./routes/inventoryRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import paymentWebhookRoutes from "./routes/paymentWebhookRoutes.js";

const app = express();

app.disable("x-powered-by");
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// ======================================
// CORS CONFIGURATION
// ======================================

const allowedOrigins = (
    process.env.FRONTEND_URLS ||
    process.env.FRONTEND_URL ||
    ""
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }

            return callback(
                new Error("Origin not allowed by CORS")
            );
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

app.use(express.json());
app.use(cookieParser());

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
app.use("/api/customer/delivery-tracking", customerDeliveryTrackingRoutes);
app.use("/api/delivery-boy-earnings", deliveryBoyEarningRoutes);
app.use("/api/delivery-boy-payments", deliveryBoyPaymentRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/payments", paymentRoutes);

export default app;