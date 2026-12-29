"use strict";

// Says what a product's saved files hold, for the message shown when an installer check cannot find the work it made.
// It tells "the work is gone from the disk" apart from "the work is on the disk but the window did not load it".

const fs = require("node:fs");
const path = require("node:path");

// Chromium keeps local storage here. Newer entries are plain text in the .log file. Older ones in .ldb files can be
// compressed, so text that is not seen there may still be present.
const STORE = path.join("Local Storage", "leveldb");

function savedFiles(profile, text) {
  const folder = path.join(profile, STORE);
  let names;
  try {
    names = fs.readdirSync(folder).sort();
  } catch (error) {
    return [`${folder} could not be read: ${error.code || error.message}`];
  }
  if (!names.length) return [`${folder} is empty`];
  const forms = [Buffer.from(text, "latin1"), Buffer.from(text, "utf16le")];
  return names.map((name) => {
    try {
      const data = fs.readFileSync(path.join(folder, name));
      const changed = fs.statSync(path.join(folder, name)).mtime.toISOString();
      return `${name}: ${data.length} bytes, changed ${changed}, work ${forms.some((form) => data.includes(form)) ? "seen" : "not seen"}`;
    } catch (error) {
      return `${name}: could not be read (${error.code || error.message})`;
    }
  });
}

module.exports = { savedFiles };
