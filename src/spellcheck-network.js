"use strict";

// On Windows and Linux, Electron's built-in spell checker downloads dictionaries from a Google
// server as soon as a session starts. Brightdesk dictionaries may only come from Brightdesk's own
// channel, so the download address points at a folder that does not exist.
const LOCAL_DICTIONARY_URL = "file:///brightdesk-no-dictionary-downloads/";

function blockSpellCheckDownloads(app, platform = process.platform) {
  if (platform === "darwin") return; // macOS uses its own spell checker and downloads nothing.
  app.on("session-created", (session) =>
    session.setSpellCheckerDictionaryDownloadURL(LOCAL_DICTIONARY_URL),
  );
}

module.exports = { LOCAL_DICTIONARY_URL, blockSpellCheckDownloads };
