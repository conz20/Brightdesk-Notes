'use strict';

// The update library adds a lasting random number for each computer to every check. Brightdesk sends no identifiers,
// so every computer sends the same word instead.
function getUpdaterPreferences() {
  return Object.freeze({
    autoDownload: false,
    autoInstallOnAppQuit: false,
    requestHeaders: Object.freeze({ 'x-user-staging-id': 'none' })
  });
}

module.exports = { getUpdaterPreferences };
