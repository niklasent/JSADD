(() => {
    const INSTALL_MARKER = Symbol.for("jsadd.shortcutObserver.installed");
    if (globalThis[INSTALL_MARKER]) return;

    Object.defineProperty(globalThis, INSTALL_MARKER, {
        value: true,
        configurable: false,
        enumerable: false
    });

    const nativeAddEventListener = EventTarget.prototype.addEventListener;
    const report = globalThis[Symbol.for("jsadd.pageBridge.report")];

    function reportShortcut() {
        report?.({technique: "shortcut", confidence: "high", details: {trigger: "trusted-event"}});
    }

    function isDeveloperShortcut(event) {
        const key = String(event.key || event.code || "").toLowerCase();
        const chromiumShortcut = event.ctrlKey && event.shiftKey && ["i", "j", "c", "keyi", "keyj", "keyc"].includes(key);
        const macShortcut = event.metaKey && event.altKey && ["i", "j", "c", "u", "keyi", "keyj", "keyc", "keyu"].includes(key);
        const sourceShortcut = event.ctrlKey && !event.shiftKey && ["u", "keyu"].includes(key);
        return key === "f12" || chromiumShortcut || macShortcut || sourceShortcut;
    }

    Reflect.apply(nativeAddEventListener, window, ["keydown", (event) => {
        if (!event.isTrusted || !isDeveloperShortcut(event)) return;
        queueMicrotask(() => {
            if (event.defaultPrevented) reportShortcut();
        });
    }, true]);

    Reflect.apply(nativeAddEventListener, window, ["contextmenu", (event) => {
        if (!event.isTrusted) return;
        queueMicrotask(() => {
            if (event.defaultPrevented) reportShortcut();
        });
    }, true]);
})();
