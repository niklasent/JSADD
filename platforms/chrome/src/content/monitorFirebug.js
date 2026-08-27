(() => {
    // Firebug Lite is a legacy signal. Merely report its presence without
    // redefining application-owned properties or changing their descriptors.
    if (globalThis.Firebug?.chrome?.isInitialized !== undefined) {
        window.postMessage({req: "ADT", data: ["firebug"]});
    }
})();
