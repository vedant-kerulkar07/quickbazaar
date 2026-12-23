import jwt from "jsonwebtoken";
import pool from "../config/database.js";

// ==============================
// AUTHENTICATION MIDDLEWARE
// ==============================

const COOKIE_NAME = "qb_token";

export const protect = async (req, res, next) => {
    try {
        // Check JWT secret configuration
        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing in .env");

            return res.status(500).json({
                success: false,
                message: "Server authentication configuration error"
            });
        }

        // Get token from HTTP-only cookie
        const token = req.cookies?.[COOKIE_NAME];

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Access denied. Please login first."
            });
        }

        // Verify JWT token
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            { algorithms: ["HS256"] }
        );

        // Validate decoded user data
        if (!decoded.user_id || !decoded.role) {
            return res.status(401).json({
                success: false,
                message: "Invalid token payload"
            });
        }

        // Attach authenticated user details
        const [users] = await pool.execute(
            `SELECT id, role, status, email_verified
             FROM users
             WHERE id = ?
             LIMIT 1`,
            [decoded.user_id]
        );

        const user = users[0];
        if (
            !user ||
            user.role !== decoded.role ||
            user.status !== "active" ||
            Number(user.email_verified) !== 1
        ) {
            return res.status(403).json({
                success: false,
                message: "Your account is not active or has not completed verification."
            });
        }

        req.user = {
            user_id: user.id,
            role: user.role
        };

        next();

    } catch (error) {
        if (error.name === "TokenExpiredError") {
            return res.status(401).json({
                success: false,
                message: "Token has expired. Please login again."
            });
        }

        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }
};