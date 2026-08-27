import {buildPopupModel} from "../core/popupModel.mjs";
import {getActiveTab} from "./utils.js";

const CATEGORY_LABELS = Object.freeze({
    impediment: "Impediment",
    alteration: "Alteration",
    detection: "Detection"
});

document.addEventListener("DOMContentLoaded", () => void loadPopup());

async function loadPopup() {
    const [settings, activeTab] = await Promise.all([
        chrome.storage.sync.get({active: true, darkMode: false, noDebugger: false}),
        getActiveTab()
    ]);

    applyTheme(settings.darkMode);
    configureControls(settings.active, activeTab);

    if (!settings.active) {
        renderStatus("JSADD is inactive. Use the power button to enable detection.");
        renderCategories(buildPopupModel([], {debuggerDisabled: settings.noDebugger}));
        return;
    }

    if (!Number.isInteger(activeTab?.id)) {
        renderStatus("No active browser tab is available.");
        renderCategories(buildPopupModel([], {debuggerDisabled: settings.noDebugger}));
        return;
    }

    try {
        const response = await chrome.runtime.sendMessage({type: "getResults", tabId: activeTab.id});
        const model = buildPopupModel(response?.state?.findings || [], {debuggerDisabled: settings.noDebugger});
        renderStatus(model.findingCount === 0
            ? "No anti-debugging indicators have been observed on this page."
            : `${model.findingCount} anti-debugging indicator${model.findingCount === 1 ? "" : "s"} observed.`);
        renderCategories(model);
    }
    catch (error) {
        console.error("Could not load JSADD findings", error);
        renderStatus("Results are temporarily unavailable. Reload the page and try again.", true);
        renderCategories(buildPopupModel([], {debuggerDisabled: settings.noDebugger}));
    }
}

function applyTheme(darkMode) {
    document.documentElement.classList.toggle("dark", darkMode);
    document.getElementById("img-options").src = darkMode ? "./img/gear-white.png" : "./img/gear.png";
}

function configureControls(active, activeTab) {
    const switchImage = document.getElementById("img-switch");
    switchImage.src = active ? "./img/switch-active.png" :
        (document.documentElement.classList.contains("dark") ? "./img/switch-white.png" : "./img/switch.png");
    switchImage.alt = active ? "Disable JSADD" : "Enable JSADD";

    document.getElementById("button-options").onclick = () => chrome.runtime.openOptionsPage();
    document.getElementById("button-switch").onclick = async () => {
        if (!Number.isInteger(activeTab?.id)) return;
        document.getElementById("button-switch").disabled = true;
        const response = await chrome.runtime.sendMessage({type: "setActive", active: !active, tabId: activeTab.id});
        if (!response?.ok) renderStatus("JSADD could not change its active state.", true);
        else await loadPopup();
    };
}

function renderStatus(message, error = false) {
    const element = document.getElementById("status-message");
    element.textContent = message;
    element.classList.toggle("error", error);
}

function renderCategories(model) {
    for (const [categoryId, category] of Object.entries(model.categories)) {
        const summary = document.getElementById(`${categoryId}-sum`);
        summary.className = category.findings.length > 0 ? `confidence-${category.confidence}` : "confidence-none";
        summary.querySelector(".category-description").textContent = CATEGORY_LABELS[categoryId];
        summary.querySelector(".category-count").textContent = `${category.findings.length}/${category.total}`;

        const list = document.getElementById(`${categoryId}-list`);
        list.replaceChildren(...category.findings.map(createFindingElement));
    }
}

function createFindingElement(finding) {
    const item = document.createElement("li");
    item.className = `finding confidence-${finding.confidence}`;

    const heading = document.createElement("h2");
    heading.textContent = finding.technique.name;

    const metadata = document.createElement("p");
    metadata.className = "finding-metadata";
    metadata.textContent = `${finding.confidence} confidence · observed ${finding.count} time${finding.count === 1 ? "" : "s"}`;

    const description = document.createElement("p");
    description.textContent = finding.technique.description;

    const reference = document.createElement("a");
    reference.href = finding.technique.link;
    reference.target = "_blank";
    reference.rel = "noreferrer";
    reference.textContent = `${finding.technique.author}, ${finding.technique.year}`;

    item.append(heading, metadata, description, reference);
    if (finding.sources?.length) {
        const source = document.createElement("p");
        source.className = "finding-source";
        source.textContent = `Source: ${finding.sources[0]}`;
        item.append(source);
    }
    return item;
}
