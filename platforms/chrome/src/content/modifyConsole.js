(() => {
    const INSTALL_MARKER = Symbol.for("jsadd.consoleMonitor.installed");
    if (console[INSTALL_MARKER]) return;

    Object.defineProperty(console, INSTALL_MARKER, {
        value: true,
        configurable: false,
        enumerable: false
    });

    const CLEAR_WINDOW_MS = 2000;
    const CLEAR_THRESHOLD = 3;
    const excludedFunctions = new Set([
        "clear", "count", "countReset", "group", "groupCollapsed",
        "groupEnd", "time", "timeEnd"
    ]);
    let clearCallTimes = [];
    const reportEvidence = globalThis[Symbol.for("jsadd.pageBridge.report")];

    function report(technique, confidence, details = {}) {
        reportEvidence?.({technique, confidence, details});
    }

    function replaceDataMethod(target, key, createWrapper) {
        const descriptor = Object.getOwnPropertyDescriptor(target, key);
        if (!descriptor || typeof descriptor.value !== "function" || !descriptor.configurable) return;

        const wrapper = createWrapper(descriptor.value);
        Object.defineProperty(target, key, {...descriptor, value: wrapper});
    }

    function hasInspectionHook(argument) {
        if ((typeof argument !== "object" && typeof argument !== "function") || argument === null) return false;

        try {
            const idDescriptor = Object.getOwnPropertyDescriptor(argument, "id");
            const toStringDescriptor = Object.getOwnPropertyDescriptor(argument, "toString");
            return typeof idDescriptor?.get === "function" ||
                typeof toStringDescriptor?.get === "function" ||
                typeof toStringDescriptor?.value === "function";
        }
        catch (_error) {
            return false;
        }
    }

    replaceDataMethod(console, "clear", (originalClear) => function(...args) {
        const now = performance.now();
        clearCallTimes = clearCallTimes.filter((timestamp) => now - timestamp <= CLEAR_WINDOW_MS);
        clearCallTimes.push(now);
        if (clearCallTimes.length === CLEAR_THRESHOLD) {
            report("conclear", "high", {calls: CLEAR_THRESHOLD, windowMs: CLEAR_WINDOW_MS});
        }
        return Reflect.apply(originalClear, this, args);
    });

    for (const key of Reflect.ownKeys(console)) {
        if (typeof key !== "string" || excludedFunctions.has(key)) continue;
        replaceDataMethod(console, key, (originalFunction) => function(...args) {
            if (args.some(hasInspectionHook)) report("logget", "medium", {consoleMethod: key});
            return Reflect.apply(originalFunction, this, args);
        });
    }
})();
