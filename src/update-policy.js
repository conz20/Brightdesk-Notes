'use strict';

function getUpdaterPreferences() {
  return Object.freeze({
    autoDownload: false,
    autoInstallOnAppQuit: false
  });
}

module.exports = { getUpdaterPreferences };
