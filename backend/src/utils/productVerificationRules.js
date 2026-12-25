import { getGroqConfig } from "../config/groqConfig.js";

const correctionFieldLabels = {
    WRONG_PRODUCT_IMAGE: "Product image",
    UNCLEAR_PRODUCT_IMAGE: "Product image",
    WRONG_CATEGORY: "Category",
    MISSING_DESCRIPTION: "Description",
    QUANTITY_MISMATCH: "Quantity"
};

const isCorrectionSupportedByFinding = (issueType, aiResult) => {
    switch (issueType) {
        case "WRONG_PRODUCT_IMAGE":
            return !aiResult.image_assessment.uncertain &&
                !aiResult.image_assessment.relevant;
        case "UNCLEAR_PRODUCT_IMAGE":
            return !aiResult.image_assessment.uncertain &&
                aiResult.image_assessment.relevant &&
                !aiResult.image_assessment.clear;
        case "WRONG_CATEGORY":
            return !aiResult.category_match ||
                !aiResult.mandatory_checks.category;
        case "MISSING_DESCRIPTION":
            return !aiResult.mandatory_checks.description;
        case "QUANTITY_MISMATCH":
            return !aiResult.quantity_assessment.uncertain &&
                !aiResult.quantity_assessment.consistent;
        default:
            return false;
    }
};

const issueCoversMandatoryCheck = (checkName, correctionIssues) => {
    switch (checkName) {
        case "description":
            return correctionIssues.some(({ field }) => field === "Description");
        case "category":
            return correctionIssues.some(({ field }) => field === "Category");
        case "image":
            return correctionIssues.some(({ field }) => field === "Product image");
        case "quantity":
            return correctionIssues.some(({ field }) => field === "Quantity");
        case "required_fields":
            return correctionIssues.length > 0;
        default:
            return false;
    }
};

export const evaluateProductVerificationPolicy = ({
    aiResult,
    categoryId,
    activeCategoryIds,
    duplicateRisk
}) => {
    const config = getGroqConfig();
    const checks = aiResult.mandatory_checks;
    const failedMandatoryChecks = Object.entries(checks)
        .filter(([, passed]) => !passed)
        .map(([name]) => name);
    const mandatoryPass = failedMandatoryChecks.length === 0;
    const categoryAllowed = activeCategoryIds.includes(categoryId);
    const suggestedCategoryAllowed =
        aiResult.suggested_category_id === 0 ||
        activeCategoryIds.includes(aiResult.suggested_category_id);
    const imageSafe =
        aiResult.image_assessment.relevant &&
        aiResult.image_assessment.clear &&
        !aiResult.image_assessment.uncertain;
    const quantitySafe =
        aiResult.quantity_assessment.consistent &&
        !aiResult.quantity_assessment.uncertain;
    const blockers = [];
    const correctionIssues = aiResult.correction_issues
        .filter((issue) =>
            issue.confidence >= config.correctionConfidenceThreshold &&
            isCorrectionSupportedByFinding(issue.issue_type, aiResult)
        )
        .map((issue) => ({
            field: correctionFieldLabels[issue.issue_type],
            instruction: issue.instruction.trim()
        }));

    const uncorrectableMandatoryChecks = failedMandatoryChecks.filter(
        (checkName) => !issueCoversMandatoryCheck(checkName, correctionIssues)
    );
    if (uncorrectableMandatoryChecks.length) {
        blockers.push(
            `mandatory checks failed: ${uncorrectableMandatoryChecks.join(", ")}`
        );
    }
    if (!categoryAllowed) blockers.push("product category is inactive or invalid");
    if (!suggestedCategoryAllowed) blockers.push("suggested category is inactive or invalid");
    if (!aiResult.category_match &&
        !correctionIssues.some(({ field }) => field === "Category")) {
        blockers.push("AI detected an uncertain or unaddressed category mismatch");
    }
    if (!imageSafe &&
        (aiResult.image_assessment.uncertain ||
            !correctionIssues.some(({ field }) => field === "Product image"))) {
        blockers.push("image is suspicious, unclear, irrelevant, or uncertain");
    }
    if (!quantitySafe &&
        (aiResult.quantity_assessment.uncertain ||
            !correctionIssues.some(({ field }) => field === "Quantity"))) {
        blockers.push("quantity information is inconsistent or uncertain");
    }
    if (duplicateRisk) blockers.push("possible duplicate product detected");
    if (!aiResult.mandatory_checks.duplicate_risk) {
        blockers.push("AI detected a possible duplicate product");
    }
    if (!aiResult.mandatory_checks.restricted_content) {
        blockers.push("AI detected restricted or suspicious content");
    }
    if (aiResult.blocking_warnings.length) {
        blockers.push(`serious warning: ${aiResult.blocking_warnings.join("; ")}`);
    }
    if (aiResult.blocking_uncertainties.length) {
        blockers.push(
            `serious uncertainty: ${aiResult.blocking_uncertainties.join("; ")}`
        );
    }
    if (aiResult.overall_score < config.approvalThreshold) {
        blockers.push(
            `AI score ${aiResult.overall_score} is below the configured threshold ${config.approvalThreshold}`
        );
    }

    if (!blockers.length && !failedMandatoryChecks.length &&
        aiResult.category_match && imageSafe && quantitySafe) {
        return {
            status: "AUTO_APPROVED",
            mandatoryChecksPassed: true,
            corrections: [],
            reason: `Automatic approval: mandatory checks passed, category and image/quantity checks are clear, no blocking warnings or serious uncertainties were found, and AI score met the configured threshold (${config.approvalThreshold}).`
        };
    }

    if (!blockers.length && correctionIssues.length) {
        return {
            status: "CORRECTION_REQUESTED",
            mandatoryChecksPassed: mandatoryPass,
            corrections: correctionIssues,
            reason: `Correction requested: clearly fixable issue${correctionIssues.length === 1 ? "" : "s"} found in ${correctionIssues.map(({ field }) => field).join(", ")}.`
        };
    }

    return {
        status: "NEEDS_ADMIN_REVIEW",
        mandatoryChecksPassed: mandatoryPass,
        corrections: [],
        reason: `Admin review required: ${blockers.join("; ")}.`
    };
};
