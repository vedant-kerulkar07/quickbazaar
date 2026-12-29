import { isDiscoveryCoverageEnabled } from "../config/featureFlags.js";
import { protect } from "./authMiddleware.js";
import { authorizeRoles } from "./roleMiddleware.js";

export const requireCustomerForAddressDiscovery = (req, res, next) => {
    if (
        !isDiscoveryCoverageEnabled() ||
        req.query.addressId === undefined
    ) {
        return next();
    }

    return protect(
        req,
        res,
        () => authorizeRoles("customer")(req, res, next)
    );
};
