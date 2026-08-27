import {isTechniqueId, strongestConfidence} from "./techniques.mjs";

const KEY_PREFIX = "jsadd:tab:";

function storageKey(tabId) {
    return `${KEY_PREFIX}${tabId}`;
}

function emptyState(tabId, documentId, url) {
    return {tabId, documentId, url: url || "", findings: []};
}

export function createDetectionStore(storage, now = Date.now) {
    const queues = new Map();

    function serialized(tabId, operation) {
        const previous = queues.get(tabId) || Promise.resolve();
        const next = previous.catch(() => undefined).then(operation);
        queues.set(tabId, next);
        const release = () => {
            if (queues.get(tabId) === next) queues.delete(tabId);
        };
        void next.then(release, release);
        return next;
    }

    async function get(tabId) {
        if (!Number.isInteger(tabId)) return undefined;
        const key = storageKey(tabId);
        return (await storage.get(key))[key];
    }

    function beginDocument(tabId, documentId, url) {
        return serialized(tabId, async () => {
            const current = await get(tabId);
            if (current?.documentId === documentId) return current;
            const state = emptyState(tabId, documentId, url);
            await storage.set({[storageKey(tabId)]: state});
            return state;
        });
    }

    function record({tabId, documentId, url, evidence}) {
        return serialized(tabId, async () => {
            let state = await get(tabId);
            if (state && state.documentId !== documentId) return state;
            if (!state) {
                state = emptyState(tabId, documentId, url);
            }

            if (!evidence || !isTechniqueId(evidence.technique)) return state;

            const observedAt = now();
            const existing = state.findings.find(({technique}) => technique === evidence.technique);
            if (existing) {
                existing.count += 1;
                existing.lastObservedAt = observedAt;
                existing.confidence = strongestConfidence(existing.confidence, evidence.confidence);
                existing.details = evidence.details || existing.details;
                if (Number.isInteger(evidence.frameId) && !existing.frameIds.includes(evidence.frameId)) {
                    existing.frameIds.push(evidence.frameId);
                }
                if (evidence.source && !existing.sources.includes(evidence.source) && existing.sources.length < 10) {
                    existing.sources.push(evidence.source);
                }
            }
            else {
                state.findings.push({
                    technique: evidence.technique,
                    confidence: strongestConfidence("low", evidence.confidence),
                    count: 1,
                    firstObservedAt: observedAt,
                    lastObservedAt: observedAt,
                    details: evidence.details || {},
                    frameIds: Number.isInteger(evidence.frameId) ? [evidence.frameId] : [],
                    sources: evidence.source ? [evidence.source] : []
                });
            }

            await storage.set({[storageKey(tabId)]: state});
            return state;
        });
    }

    async function clear(tabId) {
        if (!Number.isInteger(tabId)) return;
        queues.delete(tabId);
        await storage.remove(storageKey(tabId));
    }

    return Object.freeze({beginDocument, record, get, clear});
}
