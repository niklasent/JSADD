(() => {
    // Firebug Lite is a legacy signal. Merely report its presence without
    // redefining application-owned properties or changing their descriptors.
    if (globalThis.Firebug?.chrome?.isInitialized !== undefined) {
        globalThis[Symbol.for("jsadd.pageBridge.report")]?.({
            technique: "firebug",
            confidence: "low",
            details: {signal: "legacy-global"}
        });
    }
})();
