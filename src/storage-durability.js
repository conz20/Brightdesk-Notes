"use strict";

// Electron keeps saved work in memory and writes it to disk later. If the program or the computer
// stopped in between, work already shown as saved was lost. Asking for the write every second keeps
// that gap short. When nothing has changed, there is nothing to write.
const FLUSH_INTERVAL_MS = 1000;

function keepSavedWorkOnDisk(app, every = setInterval) {
  app.on("session-created", (session) => {
    every(() => session.flushStorageData(), FLUSH_INTERVAL_MS);
  });
}

module.exports = { FLUSH_INTERVAL_MS, keepSavedWorkOnDisk };
