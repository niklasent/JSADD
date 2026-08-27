import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import test from "node:test";
import puppeteer from "puppeteer-core";

const EXTENSION_PATH = new URL("../../platforms/chrome/", import.meta.url).pathname;
const FIXTURE_ROOT = new URL("../fixtures/", import.meta.url).pathname;
const CHROME_PATH = process.env.JSADD_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

async function fixtureServer() {
    const server = createServer(async (request, response) => {
        const path = request.url === "/benign" ? "benign/no-indicators.html" : "positive/all-page-detectors.html";
        response.setHeader("content-type", "text/html; charset=utf-8");
        response.end(await readFile(join(FIXTURE_ROOT, path)));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    return {server, origin: `http://127.0.0.1:${server.address().port}`};
}

async function extensionTarget(browser, previousTarget) {
    return browser.waitForTarget(
        (candidate) => candidate !== previousTarget && candidate.type() === "service_worker" && candidate.url().startsWith("chrome-extension://"),
        {timeout: 10000}
    );
}

async function stateForActiveTab(worker) {
    return worker.evaluate(async () => {
        const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
        const stored = await chrome.storage.session.get(`jsadd:tab:${tab.id}`);
        return stored[`jsadd:tab:${tab.id}`];
    });
}

async function waitFor(check, timeoutMs = 5000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
        const value = await check();
        if (value) return value;
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error("Timed out waiting for extension state");
}

test("loads the unpacked extension, detects fixtures, and follows its active state", {timeout: 30000}, async (t) => {
    const {server, origin} = await fixtureServer();

    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: false,
        pipe: true,
        enableExtensions: [EXTENSION_PATH],
        args: ["--no-first-run", "--no-default-browser-check"]
    });
    t.after(async () => {
        await browser.close();
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
    });

    let workerTarget = await extensionTarget(browser);
    let worker = await workerTarget.worker();
    await worker.evaluate(() => chrome.storage.sync.set({active: true, noDebugger: true}));
    const page = await browser.newPage();
    await page.goto(`${origin}/positive`, {waitUntil: "load"});
    await page.click("h1", {button: "right"});
    await new Promise((resolve) => setTimeout(resolve, 700));

    let state = await stateForActiveTab(worker);
    assert.deepEqual(new Set(state.findings.map(({technique}) => technique)),
        new Set(["shortcut", "conclear", "modbuilt", "widthdiff", "logget", "firebug"]));

    await worker.evaluate(() => chrome.storage.sync.set({active: false}));
    await waitFor(() => worker.evaluate(async () =>
        (await chrome.scripting.getRegisteredContentScripts()).every(({id}) => !id.startsWith("jsadd-main-"))
    ));
    const registrations = await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts());
    assert.equal(registrations.filter(({id}) => id.startsWith("jsadd-main-")).length, 0);

    await worker.evaluate(() => chrome.storage.sync.set({active: true, noDebugger: true}));
    await waitFor(() => worker.evaluate(async () =>
        (await chrome.scripting.getRegisteredContentScripts()).filter(({id}) => id.startsWith("jsadd-main-")).length === 2
    ));

    await page.goto(`${origin}/benign`, {waitUntil: "load"});
    assert.equal((await worker.evaluate(() => chrome.storage.sync.get("active"))).active, true);
    await page.click("h1", {button: "right"});
    await new Promise((resolve) => setTimeout(resolve, 500));
    state = await stateForActiveTab(worker);
    assert.equal(state.findings.length, 0);
});
