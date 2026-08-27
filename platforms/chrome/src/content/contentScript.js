(() => {
    const protocol = globalThis.JSADD_PROTOCOL;
    const channelId = crypto.randomUUID();
    let enabled = false;
    let port;

    function configurePageBridge() {
        if (!enabled) return;
        window.postMessage(protocol.createControlMessage("configure", channelId), location.origin);
    }

    function recordDetection(evidence) {
        void chrome.runtime.sendMessage({type: "recordDetection", evidence});
    }

    window.addEventListener("message", (event) => {
        const message = event.data;
        if (
            event.source === window &&
            event.origin === location.origin &&
            message?.namespace === protocol.NAMESPACE &&
            message?.version === protocol.VERSION &&
            message?.type === "ready"
        ) {
            configurePageBridge();
            return;
        }

        if (!enabled) return;
        const evidence = protocol.validateBridgeEvent(event, channelId, location.origin);
        if (evidence) recordDetection(evidence);
    });

    void initialize();

    async function initialize() {
        enabled = (await chrome.storage.sync.get({active: true})).active;
        if (!enabled) return;

        await chrome.runtime.sendMessage({type: "initializeDocument"});
        port = chrome.runtime.connect({name: "adt_background_check"});
        configurePageBridge();

        const debuggerDisabled = (await chrome.storage.sync.get({noDebugger: false})).noDebugger;
        if (!debuggerDisabled) port.postMessage({req: "trigbreak"});
    }
})();
