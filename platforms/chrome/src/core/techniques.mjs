const referenceLinks = Object.freeze({
    musch: "https://www.usenix.org/conference/usenixsecurity21/presentation/musch",
    sorhus: "https://github.com/sindresorhus/devtools-detect"
});

export const TECHNIQUES = Object.freeze({
    shortcut: Object.freeze({
        name: "ShortCut",
        author: "Musch et al.",
        year: "2021",
        type: "impediment",
        description: "The website prevented a trusted developer-tools shortcut or context-menu action.",
        link: referenceLinks.musch
    }),
    trigbreak: Object.freeze({
        name: "TrigBreak",
        author: "Musch et al.",
        year: "2021",
        type: "impediment",
        description: "Repeated pauses at the same source location indicate recurring debugger statements.",
        link: referenceLinks.musch
    }),
    conclear: Object.freeze({
        name: "ConClear",
        author: "Musch et al.",
        year: "2021",
        type: "impediment",
        description: "The page repeatedly cleared the console within a short time window.",
        link: referenceLinks.musch
    }),
    modbuilt: Object.freeze({
        name: "ModBuilt",
        author: "Musch et al.",
        year: "2021",
        type: "alteration",
        description: "The page changed a monitored built-in function or object. This can also have legitimate causes.",
        link: referenceLinks.musch
    }),
    widthdiff: Object.freeze({
        name: "WidthDiff",
        author: "Musch et al.",
        year: "2021",
        type: "detection",
        description: "The page read all inner and outer window dimensions in a short interval. Layout code can do this legitimately.",
        link: referenceLinks.musch
    }),
    logget: Object.freeze({
        name: "LogGet",
        author: "Musch et al.",
        year: "2021",
        type: "detection",
        description: "A logged object exposed a custom getter or string conversion hook associated with console inspection.",
        link: referenceLinks.musch
    }),
    firebug: Object.freeze({
        name: "Firebug Lite (legacy)",
        author: "Sorhus",
        year: "2013",
        type: "detection",
        description: "The historical Firebug Lite global was present. This is retained as a legacy indicator.",
        link: referenceLinks.sorhus,
        legacy: true
    })
});

export const TECHNIQUE_IDS = Object.freeze(Object.keys(TECHNIQUES));
export const CONFIDENCE_LEVELS = Object.freeze(["low", "medium", "high"]);

export function isTechniqueId(value) {
    return typeof value === "string" && Object.hasOwn(TECHNIQUES, value);
}

export function strongestConfidence(first = "low", second = "low") {
    const firstIndex = CONFIDENCE_LEVELS.indexOf(first);
    const secondIndex = CONFIDENCE_LEVELS.indexOf(second);
    return CONFIDENCE_LEVELS[Math.max(0, firstIndex, secondIndex)];
}
