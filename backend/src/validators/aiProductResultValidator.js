const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const createError = (message, statusCode = 502) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const boundedText = (value, maxLength) =>
    typeof value === "string" && value.length <= maxLength;

export const validateAiProductResult = (raw) => {
    if (!isObject(raw)) {
        throw createError("AI verification response was invalid.", 502);
    }

    const {
        overall_score,
        mandatory_checks,
        name_suggestion,
        description_suggestion,
        suggested_category_id,
        category_match,
        image_assessment,
        quantity_assessment,
        reasons,
        warnings,
        blocking_warnings,
        uncertainties,
        blocking_uncertainties,
        correction_issues,
        recommendation
    } = raw;

    if (
        typeof overall_score !== "number" ||
        !Number.isFinite(overall_score) ||
        overall_score < 0 ||
        overall_score > 1 ||
        !isObject(mandatory_checks)
    ) {
        throw createError("AI verification response was invalid.", 502);
    }

    const mandatoryFields = [
        "name",
        "description",
        "category",
        "image",
        "quantity",
        "price",
        "required_fields",
        "duplicate_risk",
        "restricted_content"
    ];

    for (const field of mandatoryFields) {
        if (typeof mandatory_checks[field] !== "boolean") {
            throw createError("AI verification response was incomplete.", 502);
        }
    }

    if (
        typeof category_match !== "boolean" ||
        !isObject(image_assessment) ||
        typeof image_assessment.relevant !== "boolean" ||
        typeof image_assessment.clear !== "boolean" ||
        typeof image_assessment.uncertain !== "boolean" ||
        !boundedText(image_assessment.details || "", 500) ||
        !isObject(quantity_assessment) ||
        typeof quantity_assessment.consistent !== "boolean" ||
        typeof quantity_assessment.uncertain !== "boolean" ||
        !boundedText(quantity_assessment.details || "", 500) ||
        !Array.isArray(reasons) ||
        !Array.isArray(warnings) ||
        !Array.isArray(blocking_warnings) ||
        !Array.isArray(uncertainties) ||
        !Array.isArray(blocking_uncertainties) ||
        !Array.isArray(correction_issues) ||
        ![
            "AUTO_APPROVE",
            "APPROVE",
            "NEEDS_REVIEW",
            "CORRECTION_REQUESTED",
            "AI_FAILED"
        ].includes(recommendation)
    ) {
        throw createError("AI verification response was incomplete.", 502);
    }

    if (
        !reasons.every((value) => boundedText(value, 300)) ||
        !warnings.every((value) => boundedText(value, 300)) ||
        !blocking_warnings.every((value) => boundedText(value, 300)) ||
        !uncertainties.every((value) => boundedText(value, 300)) ||
        !blocking_uncertainties.every((value) => boundedText(value, 300)) ||
        reasons.length > 20 ||
        warnings.length > 20 ||
        blocking_warnings.length > 20 ||
        uncertainties.length > 20 ||
        blocking_uncertainties.length > 20 ||
        correction_issues.length > 5
    ) {
        throw createError("AI verification response was invalid.", 502);
    }

    if (typeof name_suggestion !== "string" || name_suggestion.length > 150) {
        throw createError("AI name suggestion was invalid.", 502);
    }

    if (
        typeof description_suggestion !== "string" ||
        description_suggestion.length > 10000
    ) {
        throw createError("AI description suggestion was invalid.", 502);
    }

    if (
        !Number.isSafeInteger(suggested_category_id) ||
        suggested_category_id < 0
    ) {
        throw createError("AI category suggestion was invalid.", 502);
    }

    const supportedCorrectionTypes = [
        "WRONG_PRODUCT_IMAGE",
        "UNCLEAR_PRODUCT_IMAGE",
        "WRONG_CATEGORY",
        "MISSING_DESCRIPTION",
        "QUANTITY_MISMATCH"
    ];
    const seenCorrectionTypes = new Set();
    for (const correction of correction_issues) {
        if (
            !isObject(correction) ||
            !supportedCorrectionTypes.includes(correction.issue_type) ||
            typeof correction.confidence !== "number" ||
            !Number.isFinite(correction.confidence) ||
            correction.confidence < 0 ||
            correction.confidence > 1 ||
            !boundedText(correction.instruction, 240) ||
            !correction.instruction.trim() ||
            seenCorrectionTypes.has(correction.issue_type)
        ) {
            throw createError("AI correction instruction was invalid.", 502);
        }
        seenCorrectionTypes.add(correction.issue_type);
    }

    return {
        overall_score,
        mandatory_checks,
        name_suggestion,
        description_suggestion,
        suggested_category_id,
        category_match,
        image_assessment,
        quantity_assessment,
        reasons,
        warnings,
        blocking_warnings,
        uncertainties,
        blocking_uncertainties,
        correction_issues,
        recommendation
    };
};
