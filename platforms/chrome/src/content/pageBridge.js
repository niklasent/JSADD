(() => {
    const INSTALL_MARKER = Symbol.for("jsadd.pageBridge.installed");
    const REPORTER = Symbol.for("jsadd.pageBridge.report");
    if (globalThis[INSTALL_MARKER]) return;

    Object.defineProperty(globalThis, INSTALL_MARKER, {
        value: true,
        configurable: false,
        enumerable: false
    });

    const NAMESPACE = "JSADD";
    const VERSION = 1;
    const TECHNIQUES = new Set([
        "shortcut", "conclear", "modbuilt", "widthdiff", "logget", "firebug"
    ]);
    const CONFIDENCE_LEVELS = new Set(["low", "medium", "high"]);
    const pendingEvidence = [];
    let channelId;

    function postEvidence(evidence) {
        if (!channelId) {
            if (pendingEvidence.length < 100) pendingEvidence.push(evidence);
            return;
        }

        window.postMessage({
            namespace: NAMESPACE,
            version: VERSION,
            type: "detection",
            channelId,
            evidence
        }, location.origin);
    }

    function report(evidence) {
        if (!evidence || typeof evidence !== "object") return;
        if (!TECHNIQUES.has(evidence.technique)) return;
        if (!CONFIDENCE_LEVELS.has(evidence.confidence)) return;
        postEvidence({
            technique: evidence.technique,
            confidence: evidence.confidence,
            details: evidence.details && typeof evidence.details === "object" ? evidence.details : {}
        });
    }

    Object.defineProperty(globalThis, REPORTER, {
        value: report,
        configurable: false,
        enumerable: false
    });

    window.addEventListener("message", (event) => {
        if (channelId || event.source !== window || event.origin !== location.origin) return;
        const message = event.data;
        if (message?.namespace !== NAMESPACE || message?.version !== VERSION || message?.type !== "configure") return;
        if (!/^[a-f0-9-]{16,64}$/i.test(message.channelId)) return;

        channelId = message.channelId;
        while (pendingEvidence.length > 0) postEvidence(pendingEvidence.shift());
    });

    window.postMessage({namespace: NAMESPACE, version: VERSION, type: "ready"}, location.origin);
})();
