import assert from "node:assert/strict";
import test from "node:test";

import {
    DETECTOR_SCRIPT_IDS,
    reconcileDetectorScripts
} from "../platforms/chrome/src/core/scriptRegistration.mjs";

function createScriptingMock(initialIds = []) {
    const scripts = new Map(initialIds.map((id) => [id, {id}]));
    const calls = {register: [], unregister: []};

    return {
        calls,
        async getRegisteredContentScripts() {
            return [...scripts.values()];
        },
        async registerContentScripts(entries) {
            calls.register.push(entries.map(({id}) => id));
            entries.forEach((entry) => scripts.set(entry.id, entry));
        },
        async unregisterContentScripts({ids}) {
            calls.unregister.push(ids);
            ids.forEach((id) => scripts.delete(id));
        }
    };
}

test("registers each detector phase exactly once", async () => {
    const scripting = createScriptingMock();

    await reconcileDetectorScripts(scripting, true);
    await reconcileDetectorScripts(scripting, true);

    assert.deepEqual(scripting.calls.register, [DETECTOR_SCRIPT_IDS]);
});

test("removes legacy registrations before registering stable IDs", async () => {
    const scripting = createScriptingMock(["0_modifyConsole", "1_scanTechniques"]);

    await reconcileDetectorScripts(scripting, true);

    assert.deepEqual(scripting.calls.unregister, [["0_modifyConsole", "1_scanTechniques"]]);
    assert.deepEqual(scripting.calls.register, [DETECTOR_SCRIPT_IDS]);
});

test("unregisters active detector phases when disabled", async () => {
    const scripting = createScriptingMock(DETECTOR_SCRIPT_IDS);

    await reconcileDetectorScripts(scripting, false);

    assert.deepEqual(scripting.calls.unregister, [DETECTOR_SCRIPT_IDS]);
    assert.deepEqual(scripting.calls.register, []);
});
