const DEFAULT_SCAN_TIMEOUT_MS = 2000;
const DEBUGGER_PROTOCOL_VERSION = "1.3";

function isCandidatePause(params) {
    if (!params || !Array.isArray(params.callFrames) || params.callFrames.length === 0) return false;
    if (Array.isArray(params.hitBreakpoints) && params.hitBreakpoints.length > 0) return false;
    return params.reason === "other" || params.reason === "debugCommand";
}

function locationKey(callFrame) {
    const location = callFrame?.location;
    if (!location || typeof location.scriptId !== "string") return undefined;
    if (!Number.isInteger(location.lineNumber) || !Number.isInteger(location.columnNumber)) return undefined;
    return `${location.scriptId}:${location.lineNumber}:${location.columnNumber}`;
}

export function createTrigBreakScanner({
    debuggerApi,
    onDetection,
    timeoutMs = DEFAULT_SCAN_TIMEOUT_MS,
    setTimer = setTimeout,
    clearTimer = clearTimeout
}) {
    const scans = new Map();

    async function cleanup(tabId, {detach = true} = {}) {
        const scan = scans.get(tabId);
        if (!scan) return;
        scans.delete(tabId);
        scan.cancelled = true;
        if (scan.timer !== undefined) clearTimer(scan.timer);

        if (detach && scan.attached) {
            try {
                await debuggerApi.detach(scan.target);
            }
            catch (_error) {
                // The target may already be closed or detached by another client.
            }
        }
    }

    async function start(tabId, context = {}) {
        if (!Number.isInteger(tabId) || scans.has(tabId)) return false;

        const scan = {
            target: {tabId},
            attached: false,
            cancelled: false,
            locations: new Map(),
            reported: false,
            context,
            timer: undefined
        };
        scans.set(tabId, scan);

        try {
            await debuggerApi.attach(scan.target, DEBUGGER_PROTOCOL_VERSION);
            scan.attached = true;
            if (scan.cancelled || scans.get(tabId) !== scan) {
                await debuggerApi.detach(scan.target).catch(() => undefined);
                return false;
            }

            await debuggerApi.sendCommand(scan.target, "Debugger.enable");
            if (scan.cancelled || scans.get(tabId) !== scan) return false;
            scan.timer = setTimer(() => void cleanup(tabId), timeoutMs);
            return true;
        }
        catch (_error) {
            await cleanup(tabId);
            return false;
        }
    }

    async function handleEvent(source, method, params) {
        const tabId = source?.tabId;
        const scan = scans.get(tabId);
        if (!scan || method !== "Debugger.paused") return;

        if (!isCandidatePause(params)) {
            await cleanup(tabId);
            return;
        }

        const key = locationKey(params.callFrames[0]);
        if (!key) {
            await cleanup(tabId);
            return;
        }

        const count = (scan.locations.get(key) || 0) + 1;
        scan.locations.set(key, count);

        try {
            await debuggerApi.sendCommand(source, "Debugger.resume");
        }
        catch (_error) {
            await cleanup(tabId);
            return;
        }

        if (count >= 2 && !scan.reported) {
            scan.reported = true;
            await onDetection({
                tabId,
                ...scan.context,
                technique: "trigbreak",
                confidence: "high",
                details: {location: key, pauses: count}
            });
            await cleanup(tabId);
        }
    }

    async function handleDetach(source) {
        if (Number.isInteger(source?.tabId)) await cleanup(source.tabId, {detach: false});
    }

    async function stopAll() {
        await Promise.all([...scans.keys()].map((tabId) => cleanup(tabId)));
    }

    return Object.freeze({
        start,
        handleEvent,
        handleDetach,
        stop: cleanup,
        stopAll,
        hasActiveScan: (tabId) => scans.has(tabId)
    });
}
