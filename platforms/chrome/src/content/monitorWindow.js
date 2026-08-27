(() => {
    const INSTALL_MARKER = Symbol.for("jsadd.windowMonitor.installed");
    if (globalThis[INSTALL_MARKER]) return;

    Object.defineProperty(globalThis, INSTALL_MARKER, {
        value: true,
        configurable: false,
        enumerable: false
    });

    const ACCESS_WINDOW_MS = 1000;
    const monitoredProperties = ["innerWidth", "outerWidth", "innerHeight", "outerHeight"];
    const lastAccess = new Map();

    function reportAccess(property) {
        const now = performance.now();
        lastAccess.set(property, now);
        for (const [key, timestamp] of lastAccess) {
            if (now - timestamp > ACCESS_WINDOW_MS) lastAccess.delete(key);
        }

        if (monitoredProperties.every((key) => lastAccess.has(key))) {
            window.postMessage({req: "ADT", data: ["widthdiff"]});
            lastAccess.clear();
        }
    }

    function findAccessorOwner(property) {
        for (let owner = window; owner; owner = Object.getPrototypeOf(owner)) {
            const descriptor = Object.getOwnPropertyDescriptor(owner, property);
            if (descriptor) return {owner, descriptor};
        }
        return undefined;
    }

    for (const property of monitoredProperties) {
        const accessor = findAccessorOwner(property);
        if (!accessor || typeof accessor.descriptor.get !== "function" || !accessor.descriptor.configurable) continue;

        const {owner, descriptor} = accessor;
        Object.defineProperty(owner, property, {
            ...descriptor,
            get() {
                reportAccess(property);
                return Reflect.apply(descriptor.get, this, []);
            }
        });
    }
})();
