(() => {
    const INSTALL_MARKER = Symbol.for("jsadd.builtinMonitor.installed");
    if (globalThis[INSTALL_MARKER]) return;

    Object.defineProperty(globalThis, INSTALL_MARKER, {
        value: true,
        configurable: false,
        enumerable: false
    });
    const report = globalThis[Symbol.for("jsadd.pageBridge.report")];

    function reportModification(operation, property) {
        report?.({
            technique: "modbuilt",
            confidence: "low",
            details: {operation, property: String(property).slice(0, 256)}
        });
    }

    function monitor(target) {
        let forwardingSet = false;
        return new Proxy(target, {
            set(currentTarget, property, value, receiver) {
                if (Reflect.has(currentTarget, property) && Reflect.get(currentTarget, property, receiver) !== value) {
                    reportModification("set", property);
                }

                forwardingSet = true;
                try {
                    return Reflect.set(currentTarget, property, value, receiver);
                }
                finally {
                    forwardingSet = false;
                }
            },
            defineProperty(currentTarget, property, descriptor) {
                if (!forwardingSet && Reflect.has(currentTarget, property)) reportModification("define", property);
                return Reflect.defineProperty(currentTarget, property, descriptor);
            },
            deleteProperty(currentTarget, property) {
                if (Reflect.has(currentTarget, property)) reportModification("delete", property);
                return Reflect.deleteProperty(currentTarget, property);
            }
        });
    }

    globalThis.console = monitor(globalThis.console);
    globalThis.String = monitor(globalThis.String);
    globalThis.JSON = monitor(globalThis.JSON);
})();
