import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(
    new URL("../platforms/chrome/src/content/protocol.js", import.meta.url),
    "utf8"
);

function createProtocol() {
    const windowObject = {};
    const sandbox = vm.createContext({window: windowObject});
    sandbox.globalThis = sandbox;
    new vm.Script(source, {filename: "protocol.js"}).runInContext(sandbox);
    return {protocol: sandbox.JSADD_PROTOCOL, windowObject};
}

function detectionEvent(windowObject, channelId, overrides = {}) {
    return {
        source: windowObject,
        origin: "https://example.test",
        data: {
            namespace: "JSADD",
            version: 1,
            type: "detection",
            channelId,
            evidence: {
                technique: "shortcut",
                confidence: "high",
                details: {trigger: "trusted-event"}
            },
            ...overrides
        }
    };
}

test("accepts a valid message for the current document channel", () => {
    const {protocol, windowObject} = createProtocol();
    const channelId = "12345678-1234-1234-1234-123456789abc";

    const evidence = protocol.validateBridgeEvent(
        detectionEvent(windowObject, channelId),
        channelId,
        "https://example.test"
    );

    assert.equal(evidence.technique, "shortcut");
    assert.equal(evidence.confidence, "high");
});

test("rejects unrelated sources, channels, techniques, and message types", () => {
    const {protocol, windowObject} = createProtocol();
    const channelId = "12345678-1234-1234-1234-123456789abc";
    const base = detectionEvent(windowObject, channelId);

    assert.equal(protocol.validateBridgeEvent({...base, source: {}}, channelId, base.origin), undefined);
    assert.equal(protocol.validateBridgeEvent(base, "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", base.origin), undefined);
    assert.equal(protocol.validateBridgeEvent(detectionEvent(windowObject, channelId, {
        evidence: {technique: "unknown", confidence: "high", details: {}}
    }), channelId, base.origin), undefined);
    assert.equal(protocol.validateBridgeEvent(detectionEvent(windowObject, channelId, {
        type: "trigbreak"
    }), channelId, base.origin), undefined);
});

test("rejects oversized and unsafe details", () => {
    const {protocol, windowObject} = createProtocol();
    const channelId = "12345678-1234-1234-1234-123456789abc";

    const oversized = detectionEvent(windowObject, channelId, {
        evidence: {technique: "shortcut", confidence: "high", details: {value: "x".repeat(5000)}}
    });
    const nested = detectionEvent(windowObject, channelId, {
        evidence: {technique: "shortcut", confidence: "high", details: {nested: {value: true}}}
    });

    assert.equal(protocol.validateBridgeEvent(oversized, channelId, oversized.origin), undefined);
    assert.equal(protocol.validateBridgeEvent(nested, channelId, nested.origin), undefined);
});
