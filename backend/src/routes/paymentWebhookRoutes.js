
import express from "express";

import {
    handleRazorpayWebhook
} from "../controllers/paymentWebhookController.js";

const paymentWebhookRoutes = express.Router();

// Razorpay webhook endpoint
paymentWebhookRoutes.post(
    "/razorpay",
    express.raw({ type: "application/json" }),
    handleRazorpayWebhook
);

export default paymentWebhookRoutes;
