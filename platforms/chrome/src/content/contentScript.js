(() => {
    const protocol = globalThis.JSADD_PROTOCOL;
    const channelId = crypto.randomUUID();
    const siteADTs = [];
    let enabled = false;
    let port;

    function configurePageBridge() {
        if (!enabled) return;
        window.postMessage(protocol.createControlMessage("configure", channelId), location.origin);
    }

    function storeDetection(technique) {
        if (!siteADTs.includes(technique)) siteADTs.push(technique);
        updateStorage(siteADTs);
        chrome.runtime.sendMessage({req: "badgeUpdate"});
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
        if (evidence) storeDetection(evidence.technique);
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message.req === "badge") sendResponse({count: siteADTs.length});
    });

    void initialize();

    async function initialize() {
        enabled = (await chrome.storage.sync.get({active: true})).active;
        if (!enabled) return;

        port = chrome.runtime.connect({name: "adt_background_check"});
        port.onMessage.addListener((message) => {
            if (protocol.TECHNIQUES.has(message.adt)) storeDetection(message.adt);
        });

        configurePageBridge();

        const debuggerDisabled = (await chrome.storage.sync.get({noDebugger: false})).noDebugger;
        if (!debuggerDisabled) port.postMessage({req: "trigbreak"});
    }
})();

function updateStorage(data) {
    const key = `${location.href}_ADT`;
    chrome.storage.local.set({[key]: data});
}
