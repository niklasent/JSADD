import {CONFIDENCE_LEVELS, TECHNIQUES, isTechniqueId, strongestConfidence} from "./techniques.mjs";

const CATEGORY_IDS = Object.freeze(["impediment", "alteration", "detection"]);

export function buildPopupModel(findings = [], {debuggerDisabled = false} = {}) {
    const supportedIds = Object.keys(TECHNIQUES).filter((id) => !(debuggerDisabled && id === "trigbreak"));
    const categories = Object.fromEntries(CATEGORY_IDS.map((id) => [id, {
        id,
        total: supportedIds.filter((techniqueId) => TECHNIQUES[techniqueId].type === id).length,
        findings: [],
        confidence: "low"
    }]));

    for (const finding of findings) {
        if (!finding || !isTechniqueId(finding.technique)) continue;
        if (debuggerDisabled && finding.technique === "trigbreak") continue;
        const technique = TECHNIQUES[finding.technique];
        const confidence = CONFIDENCE_LEVELS.includes(finding.confidence) ? finding.confidence : "low";
        const normalized = {
            ...finding,
            confidence,
            count: Number.isInteger(finding.count) && finding.count > 0 ? finding.count : 1,
            technique
        };
        categories[technique.type].findings.push(normalized);
        categories[technique.type].confidence = strongestConfidence(categories[technique.type].confidence, confidence);
    }

    return {categories, findingCount: Object.values(categories).reduce((total, category) => total + category.findings.length, 0)};
}
