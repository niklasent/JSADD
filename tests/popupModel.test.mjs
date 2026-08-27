import assert from "node:assert/strict";
import test from "node:test";

import {buildPopupModel} from "../platforms/chrome/src/core/popupModel.mjs";

test("builds empty category totals from the centralized registry", () => {
    const model = buildPopupModel();
    assert.equal(model.findingCount, 0);
    assert.equal(model.categories.impediment.total, 3);
    assert.equal(model.categories.alteration.total, 1);
    assert.equal(model.categories.detection.total, 3);
});

test("normalizes findings and reports the strongest category confidence", () => {
    const model = buildPopupModel([
        {technique: "shortcut", confidence: "low", count: 2},
        {technique: "trigbreak", confidence: "high", count: 1},
        {technique: "unknown", confidence: "high"}
    ]);
    assert.equal(model.findingCount, 2);
    assert.equal(model.categories.impediment.confidence, "high");
    assert.equal(model.categories.impediment.findings[0].count, 2);
});

test("excludes TrigBreak when debugger-based detection is disabled", () => {
    const model = buildPopupModel([{technique: "trigbreak", confidence: "high"}], {debuggerDisabled: true});
    assert.equal(model.findingCount, 0);
    assert.equal(model.categories.impediment.total, 2);
});
