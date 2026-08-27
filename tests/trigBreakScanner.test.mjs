import assert from "node:assert/strict";
import test from "node:test";

import {createTrigBreakScanner} from "../platforms/chrome/src/core/trigBreakScanner.mjs";

function createHarness({attachError} = {}) {
    const calls = [];
    const detections = [];
    const timers = new Map();
    let timerId = 0;
    const debuggerApi = {
        async attach(target, version) {
            calls.push(["attach", target.tabId, version]);
            if (attachError) throw attachError;
        },
        async sendCommand(target, method) {
            calls.push(["command", target.tabId, method]);
        },
        async detach(target) {
            calls.push(["detach", target.tabId]);
        }
    };
    const scanner = createTrigBreakScanner({
        debuggerApi,
        onDetection: async (finding) => detections.push(finding),
        setTimer(callback) {
            timerId += 1;
            timers.set(timerId, callback);
            return timerId;
        },
        clearTimer(id) { timers.delete(id); }
    });
    return {calls, detections, timers, scanner};
}

function pause({scriptId = "7", lineNumber = 4, columnNumber = 2, reason = "other", hitBreakpoints = []} = {}) {
    return {
        reason,
        hitBreakpoints,
        callFrames: [{
            callFrameId: crypto.randomUUID(),
            location: {scriptId, lineNumber, columnNumber}
        }]
    };
}

test("detects repeated source locations without comparing call-frame IDs", async () => {
    const harness = createHarness();
    await harness.scanner.start(12);

    await harness.scanner.handleEvent({tabId: 12}, "Debugger.paused", pause());
    await harness.scanner.handleEvent({tabId: 12}, "Debugger.paused", pause());

    assert.equal(harness.detections.length, 1);
    assert.deepEqual(harness.detections[0].details, {location: "7:4:2", pauses: 2});
    assert.equal(harness.calls.filter((call) => call[2] === "Debugger.resume").length, 2);
    assert.equal(harness.scanner.hasActiveScan(12), false);
});

test("does not resume an explicit analyst breakpoint", async () => {
    const harness = createHarness();
    await harness.scanner.start(13);

    await harness.scanner.handleEvent({tabId: 13}, "Debugger.paused", pause({hitBreakpoints: ["breakpoint:1"]}));

    assert.equal(harness.calls.some((call) => call[2] === "Debugger.resume"), false);
    assert.equal(harness.detections.length, 0);
    assert.equal(harness.scanner.hasActiveScan(13), false);
});

test("does not resume exception pauses", async () => {
    const harness = createHarness();
    await harness.scanner.start(14);

    await harness.scanner.handleEvent({tabId: 14}, "Debugger.paused", pause({reason: "exception"}));

    assert.equal(harness.calls.some((call) => call[2] === "Debugger.resume"), false);
    assert.equal(harness.scanner.hasActiveScan(14), false);
});

test("serializes scans per tab and cleans up failed attachments", async () => {
    const harness = createHarness();
    assert.equal(await harness.scanner.start(15), true);
    assert.equal(await harness.scanner.start(15), false);
    assert.equal(harness.calls.filter(([name]) => name === "attach").length, 1);

    const failed = createHarness({attachError: new Error("denied")});
    assert.equal(await failed.scanner.start(16), false);
    assert.equal(failed.scanner.hasActiveScan(16), false);
    assert.equal(failed.timers.size, 0);
});

test("an external detach clears scan state without detaching again", async () => {
    const harness = createHarness();
    await harness.scanner.start(17);

    await harness.scanner.handleDetach({tabId: 17});

    assert.equal(harness.scanner.hasActiveScan(17), false);
    assert.equal(harness.calls.filter(([name]) => name === "detach").length, 0);
    assert.equal(harness.timers.size, 0);
});

test("stops all active scans when the extension is disabled", async () => {
    const harness = createHarness();
    await harness.scanner.start(18);
    await harness.scanner.start(19);

    await harness.scanner.stopAll();

    assert.equal(harness.scanner.hasActiveScan(18), false);
    assert.equal(harness.scanner.hasActiveScan(19), false);
    assert.equal(harness.calls.filter(([name]) => name === "detach").length, 2);
});
