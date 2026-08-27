export const DETECTOR_SCRIPT_IDS = Object.freeze([
    "jsadd-main-start",
    "jsadd-main-end"
]);

const MATCHES = Object.freeze(["http://*/*", "https://*/*"]);

const DETECTOR_SCRIPTS = Object.freeze([
    {
        id: DETECTOR_SCRIPT_IDS[0],
        matches: MATCHES,
        js: [
            "src/content/pageBridge.js",
            "src/content/modifyEventTargets.js",
            "src/content/modifyConsole.js",
            "src/content/builtinWrapper.js",
            "src/content/monitorWindow.js"
        ],
        world: "MAIN",
        runAt: "document_start",
        persistAcrossSessions: true
    },
    {
        id: DETECTOR_SCRIPT_IDS[1],
        matches: MATCHES,
        js: ["src/content/monitorFirebug.js"],
        world: "MAIN",
        runAt: "document_end",
        persistAcrossSessions: true
    }
]);

const LEGACY_SCRIPT_ID = /^\d+_(?:modifyEventTargets|modifyConsole|builtinWrapper|monitorWindow|monitorFirebug|scanTechniques)$/;

export async function reconcileDetectorScripts(scripting, active) {
    const registeredScripts = await scripting.getRegisteredContentScripts();
    const registeredIds = new Set(registeredScripts.map(({id}) => id));
    const obsoleteIds = registeredScripts
        .map(({id}) => id)
        .filter((id) => LEGACY_SCRIPT_ID.test(id) ||
            (id.startsWith("jsadd-main-") && !DETECTOR_SCRIPT_IDS.includes(id)));

    if (obsoleteIds.length > 0) {
        await scripting.unregisterContentScripts({ids: obsoleteIds});
        obsoleteIds.forEach((id) => registeredIds.delete(id));
    }

    if (!active) {
        const activeDetectorIds = DETECTOR_SCRIPT_IDS.filter((id) => registeredIds.has(id));
        if (activeDetectorIds.length > 0) {
            await scripting.unregisterContentScripts({ids: activeDetectorIds});
        }
        return;
    }

    const missingScripts = DETECTOR_SCRIPTS.filter(({id}) => !registeredIds.has(id));
    const existingScripts = DETECTOR_SCRIPTS.filter(({id}) => registeredIds.has(id));
    if (existingScripts.length > 0) {
        await scripting.updateContentScripts(existingScripts);
    }
    if (missingScripts.length > 0) {
        await scripting.registerContentScripts(missingScripts);
    }
}
