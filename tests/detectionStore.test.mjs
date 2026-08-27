import assert from "node:assert/strict";
import test from "node:test";

import {createDetectionStore} from "../platforms/chrome/src/core/detectionStore.mjs";

function createSessionStorage() {
    const data = new Map();
    return {
        async get(key) {
            return {[key]: data.has(key) ? structuredClone(data.get(key)) : undefined};
        },
        async set(items) {
            for (const [key, value] of Object.entries(items)) data.set(key, structuredClone(value));
        },
        async remove(key) { data.delete(key); }
    };
}

test("persists document results across store reinitialization", async () => {
    const storage = createSessionStorage();
    let timestamp = 100;
    const firstWorker = createDetectionStore(storage, () => timestamp);
    await firstWorker.beginDocument(3, "document-a", "https://example.test/");
    await firstWorker.record({
        tabId: 3,
        documentId: "document-a",
        url: "https://example.test/",
        evidence: {technique: "shortcut", confidence: "high", details: {trigger: "trusted-event"}}
    });

    timestamp = 200;
    const restartedWorker = createDetectionStore(storage, () => timestamp);
    const state = await restartedWorker.get(3);

    assert.equal(state.documentId, "document-a");
    assert.equal(state.findings.length, 1);
    assert.equal(state.findings[0].firstObservedAt, 100);
});

test("serializes concurrent records without losing evidence", async () => {
    const storage = createSessionStorage();
    const store = createDetectionStore(storage, () => 10);
    await store.beginDocument(4, "document-a", "https://example.test/");

    await Promise.all([
        store.record({tabId: 4, documentId: "document-a", evidence: {technique: "shortcut"}}),
        store.record({tabId: 4, documentId: "document-a", evidence: {technique: "conclear"}})
    ]);

    assert.equal((await store.get(4)).findings.length, 2);
});

test("new documents and closed tabs clear stale results", async () => {
    const storage = createSessionStorage();
    const store = createDetectionStore(storage);
    await store.record({tabId: 5, documentId: "document-a", evidence: {technique: "shortcut"}});

    const nextDocument = await store.beginDocument(5, "document-b", "https://example.test/next");
    assert.deepEqual(nextDocument.findings, []);

    await store.record({tabId: 5, documentId: "document-a", evidence: {technique: "conclear"}});
    assert.equal((await store.get(5)).documentId, "document-b");

    await store.clear(5);
    assert.equal(await store.get(5), undefined);
});

test("aggregates repeated evidence and retains the strongest confidence", async () => {
    const storage = createSessionStorage();
    let timestamp = 10;
    const store = createDetectionStore(storage, () => timestamp++);
    await store.record({tabId: 6, documentId: "document-a", evidence: {
        technique: "shortcut", confidence: "low", source: "https://example.test/", frameId: 0
    }});
    await store.record({tabId: 6, documentId: "document-a", evidence: {
        technique: "shortcut", confidence: "high", source: "https://example.test/frame", frameId: 2
    }});

    const [finding] = (await store.get(6)).findings;
    assert.equal(finding.count, 2);
    assert.equal(finding.confidence, "high");
    assert.equal(finding.firstObservedAt, 10);
    assert.equal(finding.lastObservedAt, 11);
    assert.deepEqual(finding.frameIds, [0, 2]);
    assert.deepEqual(finding.sources, ["https://example.test/", "https://example.test/frame"]);
});

test("ignores evidence for unknown techniques", async () => {
    const storage = createSessionStorage();
    const store = createDetectionStore(storage);
    const state = await store.record({tabId: 7, documentId: "document-a", evidence: {technique: "unknown"}});
    assert.deepEqual(state.findings, []);
});
