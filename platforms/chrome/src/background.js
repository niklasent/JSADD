import {createDetectionStore} from "./core/detectionStore.mjs";
import {reconcileDetectorScripts} from "./core/scriptRegistration.mjs";
import {createTrigBreakScanner} from "./core/trigBreakScanner.mjs";

const DEFAULT_SETTINGS = Object.freeze({
    active: true,
    showBadge: true,
    noDebugger: false,
    darkMode: false
});

const detectionStore = createDetectionStore(chrome.storage.session);
let registrationQueue = Promise.resolve();
const trigBreakScanner = createTrigBreakScanner({
    debuggerApi: chrome.debugger,
    onDetection: async ({tabId, documentId, url, frameId, technique, confidence, details}) => {
        await detectionStore.record({
            tabId,
            documentId,
            url,
            evidence: {technique, confidence, details, source: url, frameId}
        });
        await updateBadge(tabId);
    }
});

scheduleDetectorReconciliation();

chrome.runtime.onInstalled.addListener(() => {
    void initializeSettings().then(scheduleDetectorReconciliation);
});

chrome.runtime.onStartup.addListener(() => {
    scheduleDetectorReconciliation();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync" || !changes.active) return;
    if (changes.active.newValue === false) void trigBreakScanner.stopAll();
    scheduleDetectorReconciliation();
});

chrome.tabs.onActivated.addListener(({tabId}) => {
    void updateBadge(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === "loading") void detectionStore.clear(tabId);
    if (changeInfo.status === "complete") void updateBadge(tabId);
});

chrome.tabs.onRemoved.addListener((tabId) => {
    void detectionStore.clear(tabId);
    void trigBreakScanner.stop(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    void handleRuntimeMessage(message, sender)
        .then(sendResponse)
        .catch((error) => {
            console.error("JSADD message handling failed", error);
            sendResponse({ok: false});
        });
    return true;
});

chrome.debugger.onEvent.addListener((source, method, params) => {
    void trigBreakScanner.handleEvent(source, method, params);
});

chrome.debugger.onDetach.addListener((source) => {
    void trigBreakScanner.handleDetach(source);
});

chrome.runtime.onConnect.addListener((port) => {
    if (port.name === "adt_background_check") {
        const context = contextFromSender(port.sender);
        if (!context) return;

        port.onMessage.addListener(async (message) => {
            if (message.req !== "trigbreak") return;
            const {noDebugger} = await chrome.storage.sync.get({noDebugger: false});
            if (!noDebugger) void trigBreakScanner.start(context.tabId, context);
        });
    }
});

async function initializeSettings() {
    const current = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
    const missing = Object.fromEntries(
        Object.entries(DEFAULT_SETTINGS).filter(([key]) => current[key] === undefined)
    );
    if (Object.keys(missing).length > 0) await chrome.storage.sync.set(missing);
}

function contextFromSender(sender) {
    if (sender?.documentLifecycle && sender.documentLifecycle !== "active") return undefined;
    const tabId = sender?.tab?.id;
    if (!Number.isInteger(tabId)) return undefined;
    return {
        tabId,
        frameId: sender.frameId ?? 0,
        documentId: sender.documentId || `frame:${sender.frameId ?? 0}:${sender.url || "unknown"}`,
        url: sender.url || sender.tab.url || ""
    };
}

async function handleRuntimeMessage(message, sender) {
    if (message?.type === "initializeDocument") {
        const context = contextFromSender(sender);
        if (!context) return {ok: false};
        await detectionStore.beginDocument(context.tabId, context.documentId, context.url);
        await updateBadge(context.tabId);
        return {ok: true};
    }

    if (message?.type === "recordDetection") {
        const context = contextFromSender(sender);
        if (!context) return {ok: false};
        await detectionStore.record({
            ...context,
            evidence: {...message.evidence, source: context.url, frameId: context.frameId}
        });
        await updateBadge(context.tabId);
        return {ok: true};
    }

    if (message?.type === "getResults" && Number.isInteger(message.tabId)) {
        return {ok: true, state: await detectionStore.get(message.tabId)};
    }

    if (message?.type === "setActive" && Number.isInteger(message.tabId) && typeof message.active === "boolean") {
        await chrome.storage.sync.set({active: message.active});
        if (!message.active) await trigBreakScanner.stopAll();
        await scheduleDetectorReconciliation();
        await updateBadge(message.tabId);
        await chrome.tabs.reload(message.tabId).catch(() => undefined);
        return {ok: true};
    }

    if (message?.req === "badgeUpdate") {
        if (Number.isInteger(sender?.tab?.id)) await updateBadge(sender.tab.id);
        else await updateActiveTabBadge();
        return {ok: true};
    }

    return {ok: false};
}

function scheduleDetectorReconciliation() {
    registrationQueue = registrationQueue
        .catch(() => undefined)
        .then(async () => {
            const {active} = await chrome.storage.sync.get({active: true});
            await reconcileDetectorScripts(chrome.scripting, active);
        })
        .catch((error) => console.error("Failed to reconcile detector scripts", error));
    return registrationQueue;
}

async function updateActiveTabBadge() {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    if (Number.isInteger(tab?.id)) await updateBadge(tab.id);
}

async function updateBadge(tabId) {
    if (!Number.isInteger(tabId)) return;
    const {active, showBadge} = await chrome.storage.sync.get({active: true, showBadge: true});

    if (!active) {
        await chrome.action.setBadgeText({text: "", tabId});
        await chrome.action.setIcon({path: "assets/icons/jsadd_16.png", tabId});
        return;
    }

    const state = await detectionStore.get(tabId);
    const count = state?.findings?.length || 0;
    await chrome.action.setBadgeText({text: showBadge ? String(count) : "", tabId});
    await chrome.action.setBadgeBackgroundColor({color: count === 0 ? "green" : count === 1 ? "yellow" : "red", tabId});
    await chrome.action.setIcon({
        path: count === 0 ? "assets/icons/benign_16.png" : "assets/icons/malicious_16.png",
        tabId
    });
}
