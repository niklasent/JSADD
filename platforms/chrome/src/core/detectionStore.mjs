const KEY_PREFIX = "jsadd:tab:";
const MAX_DETECTIONS_PER_DOCUMENT = 500;

function storageKey(tabId) {
    return `${KEY_PREFIX}${tabId}`;
}

function emptyState(tabId, documentId, url) {
    return {tabId, documentId, url: url || "", detections: []};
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

            if (evidence && typeof evidence.technique === "string" && state.detections.length < MAX_DETECTIONS_PER_DOCUMENT) {
                state.detections.push({
                    technique: evidence.technique,
                    confidence: evidence.confidence || "low",
                    details: evidence.details || {},
                    observedAt: now()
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
