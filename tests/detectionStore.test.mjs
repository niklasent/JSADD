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
    assert.equal(state.detections.length, 1);
    assert.equal(state.detections[0].observedAt, 100);
});

test("serializes concurrent records without losing evidence", async () => {
    const storage = createSessionStorage();
    const store = createDetectionStore(storage, () => 10);
    await store.beginDocument(4, "document-a", "https://example.test/");

    await Promise.all([
        store.record({tabId: 4, documentId: "document-a", evidence: {technique: "shortcut"}}),
        store.record({tabId: 4, documentId: "document-a", evidence: {technique: "conclear"}})
    ]);

    assert.equal((await store.get(4)).detections.length, 2);
});

test("new documents and closed tabs clear stale results", async () => {
    const storage = createSessionStorage();
    const store = createDetectionStore(storage);
    await store.record({tabId: 5, documentId: "document-a", evidence: {technique: "shortcut"}});

    const nextDocument = await store.beginDocument(5, "document-b", "https://example.test/next");
    assert.deepEqual(nextDocument.detections, []);

    await store.record({tabId: 5, documentId: "document-a", evidence: {technique: "conclear"}});
    assert.equal((await store.get(5)).documentId, "document-b");

    await store.clear(5);
    assert.equal(await store.get(5), undefined);
});
