import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const CONTENT_ROOT = new URL("../platforms/chrome/src/content/", import.meta.url);

async function runContentScript(name, context) {
    const source = await readFile(new URL(name, CONTENT_ROOT), "utf8");
    const sandbox = vm.createContext(context);
    sandbox.globalThis = sandbox;
    if (!sandbox.window) sandbox.window = sandbox;
    new vm.Script(source, {filename: name}).runInContext(sandbox);
    return sandbox;
}

test("console wrappers call the matching original method and preserve failures", async () => {
    const calls = [];
    const messages = [];
    const consoleObject = {
        clear() { calls.push("clear"); },
        log(value) { calls.push(["log", value]); return "logged"; },
        warn(value) { calls.push(["warn", value]); throw new Error("warning failure"); }
    };
    let now = 0;
    const context = {
        console: consoleObject,
        performance: {now: () => now},
        window: {postMessage: (message) => messages.push(message)}
    };
    context[Symbol.for("jsadd.pageBridge.report")] = (evidence) => messages.push(evidence);

    await runContentScript("modifyConsole.js", context);

    assert.equal(consoleObject.log("value"), "logged");
    assert.throws(() => consoleObject.warn("value"), /warning failure/);
    assert.deepEqual(calls.slice(0, 2), [["log", "value"], ["warn", "value"]]);

    consoleObject.clear();
    now = 500;
    consoleObject.clear();
    now = 1000;
    consoleObject.clear();
    assert.equal(messages.filter(({technique}) => technique === "conclear").length, 1);
});

test("builtin monitor reports writes without blocking them", async () => {
    const messages = [];
    const originalLog = () => "original";
    const context = {
        console: {log: originalLog},
        window: {postMessage: (message) => messages.push(message)},
        String,
        JSON
    };
    context[Symbol.for("jsadd.pageBridge.report")] = (evidence) => messages.push(evidence);
    const sandbox = await runContentScript("builtinWrapper.js", context);
    const replacement = () => "replacement";

    sandbox.console.log = replacement;

    assert.equal(sandbox.console.log, replacement);
    assert.equal(sandbox.console.log(), "replacement");
    assert.equal(messages.filter(({technique}) => technique === "modbuilt").length, 1);
});

test("window monitor returns live values from original accessors", async () => {
    const messages = [];
    const dimensions = {innerWidth: 100, outerWidth: 120, innerHeight: 80, outerHeight: 100};
    const windowPrototype = {};
    for (const property of Object.keys(dimensions)) {
        Object.defineProperty(windowPrototype, property, {
            configurable: true,
            enumerable: true,
            get() { return dimensions[property]; }
        });
    }
    const windowObject = Object.create(windowPrototype);
    windowObject.postMessage = (message) => messages.push(message);

    const context = {
        window: windowObject,
        performance: {now: () => 100}
    };
    context[Symbol.for("jsadd.pageBridge.report")] = (evidence) => messages.push(evidence);
    await runContentScript("monitorWindow.js", context);

    assert.equal(windowObject.innerWidth, 100);
    dimensions.innerWidth = 640;
    assert.equal(windowObject.innerWidth, 640);
    void windowObject.outerWidth;
    void windowObject.innerHeight;
    void windowObject.outerHeight;
    assert.equal(messages.filter(({technique}) => technique === "widthdiff").length, 1);
});

test("shortcut observer is passive and reports a trusted prevented shortcut", async () => {
    const messages = [];
    let dispatchCount = 0;

    class MockEventTarget {
        constructor() { this.listeners = new Map(); }
        addEventListener(type, listener) {
            const listeners = this.listeners.get(type) || [];
            listeners.push(listener);
            this.listeners.set(type, listeners);
        }
        dispatchEvent(event) {
            dispatchCount += 1;
            for (const listener of this.listeners.get(event.type) || []) listener.call(this, event);
        }
    }

    const windowObject = new MockEventTarget();
    windowObject.postMessage = (message) => messages.push(message);
    const context = {
        EventTarget: MockEventTarget,
        window: windowObject,
        setTimeout
    };
    context[Symbol.for("jsadd.pageBridge.report")] = (evidence) => messages.push(evidence);
    await runContentScript("modifyEventTargets.js", context);

    assert.equal(dispatchCount, 0);
    windowObject.addEventListener("keydown", (event) => event.defaultPrevented = true);
    windowObject.dispatchEvent({
        type: "keydown",
        isTrusted: true,
        key: "I",
        ctrlKey: true,
        shiftKey: true,
        altKey: false,
        metaKey: false,
        defaultPrevented: false
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(messages.filter(({technique}) => technique === "shortcut").length, 1);
});
