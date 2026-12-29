export const isDiscoveryCoverageEnabled = () =>
    String(process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED || "")
        .trim()
        .toLowerCase() === "true";
