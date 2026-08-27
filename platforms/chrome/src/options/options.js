// Saves options to chrome.storage
function saveOptions() {
  const showBadge = document.getElementById('showBadge').checked;
  const noDebugger = document.getElementById('noDebugger').checked;
  const darkMode = document.getElementById('darkMode').checked;
  chrome.storage.sync.set({
    showBadge: showBadge,
    noDebugger: noDebugger,
    darkMode: darkMode
  }, function() {
    // Call update procedures.
    chrome.runtime.sendMessage({ req: "badgeUpdate" });
    // Update status to let user know options were saved.
    const status = document.getElementById('status');
    status.textContent = "Saved! ✓";
    setTimeout(function() {
      status.textContent = '';
    }, 3000);
  });
}
  
// Restores select box and checkbox state using the preferences stored in chrome.storage.
function restoreOptions() {
  chrome.storage.sync.get({
    showBadge: true,
    noDebugger: false,
    darkMode: false
  }, function(options) {
    document.getElementById('showBadge').checked = options.showBadge;
    document.getElementById('noDebugger').checked = options.noDebugger;
    document.getElementById('darkMode').checked = options.darkMode;
  });
}
document.addEventListener('DOMContentLoaded', restoreOptions);
document.getElementById('save').addEventListener('click', saveOptions);
