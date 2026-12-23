
 // ==============================
// ROLE AUTHORIZATION MIDDLEWARE
// ==============================

export const authorizeRoles = (...allowedRoles) => {
    return (req, res, next) => {

        // Check whether user is authenticated
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Please login first"
            });
        }

        // Check whether role is allowed
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to access this resource"
            });
        }

        // User is authorized
        next();
    };
};
