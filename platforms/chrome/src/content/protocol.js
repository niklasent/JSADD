(() => {
    const NAMESPACE = "JSADD";
    const VERSION = 1;
    const MAX_MESSAGE_SIZE = 4096;
    const CHANNEL_PATTERN = /^[a-f0-9-]{16,64}$/i;
    const TECHNIQUES = new Set([
        "shortcut", "trigbreak", "conclear", "modbuilt",
        "widthdiff", "logget", "firebug"
    ]);
    const CONFIDENCE_LEVELS = new Set(["low", "medium", "high"]);

    function isPlainObject(value) {
        return value !== null && typeof value === "object" && !Array.isArray(value) &&
            Object.prototype.toString.call(value) === "[object Object]";
    }

    function hasSafeDetails(details) {
        if (details === undefined) return true;
        if (!isPlainObject(details) || Object.keys(details).length > 10) return false;
        return Object.values(details).every((value) =>
            typeof value === "boolean" ||
            (typeof value === "number" && Number.isFinite(value)) ||
            (typeof value === "string" && value.length <= 256)
        );
    }

    function hasValidSize(value) {
        try {
            return JSON.stringify(value).length <= MAX_MESSAGE_SIZE;
        }
        catch (_error) {
            return false;
        }
    }

    function validateBridgeEvent(event, channelId, expectedOrigin) {
        if (event.source !== window || event.origin !== expectedOrigin) return undefined;
        const message = event.data;
        if (!isPlainObject(message) || !hasValidSize(message)) return undefined;
        if (message.namespace !== NAMESPACE || message.version !== VERSION || message.type !== "detection") return undefined;
        if (message.channelId !== channelId || !CHANNEL_PATTERN.test(message.channelId)) return undefined;

        const evidence = message.evidence;
        if (!isPlainObject(evidence) || !TECHNIQUES.has(evidence.technique)) return undefined;
        if (!CONFIDENCE_LEVELS.has(evidence.confidence) || !hasSafeDetails(evidence.details)) return undefined;

        return {
            technique: evidence.technique,
            confidence: evidence.confidence,
            details: evidence.details || {}
        };
    }

    function createControlMessage(type, channelId) {
        return {namespace: NAMESPACE, version: VERSION, type, channelId};
    }

    Object.defineProperty(globalThis, "JSADD_PROTOCOL", {
        value: Object.freeze({
            NAMESPACE,
            VERSION,
            TECHNIQUES,
            createControlMessage,
            validateBridgeEvent
        }),
        configurable: false,
        enumerable: false
    });
})();
