(() => {
    // TrigBreak needs the privileged debugger API and is evaluated by the
    // extension service worker. Other techniques are observed passively by
    // the document_start monitors.
    window.postMessage({req: "trigbreak"});
})();
