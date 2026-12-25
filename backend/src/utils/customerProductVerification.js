export const CUSTOMER_PRODUCT_VERIFICATION_SQL = `
    pv.verification_status IN ('AUTO_APPROVED', 'ADMIN_APPROVED')
    AND pv.revision_number = p.verification_revision_number
    AND pv.revision_hash = p.verification_revision_hash
`;

const customerVisibleStatuses = new Set([
    "AUTO_APPROVED",
    "ADMIN_APPROVED"
]);

export const isCustomerProductRevisionApproved = (
    status,
    verificationRevisionNumber,
    productRevisionNumber,
    verificationRevisionHash,
    productRevisionHash
) => {
    const verificationRevision = Number(verificationRevisionNumber);
    const productRevision = Number(productRevisionNumber);
    return customerVisibleStatuses.has(status) &&
        Number.isSafeInteger(verificationRevision) &&
        verificationRevision > 0 &&
        verificationRevision === productRevision &&
        typeof verificationRevisionHash === "string" &&
        verificationRevisionHash === productRevisionHash;
};
