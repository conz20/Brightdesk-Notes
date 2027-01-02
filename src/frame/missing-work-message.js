"use strict";

// Remembers that this product has opened saved work. When the window later finds none, it is loaded
// once more, and after that the person is told. Until they choose, nothing is written.
const fs = require("node:fs");
const path = require("node:path");

const RESTART = 0;
const OPEN_WITHOUT = 1;
const CLOSE = 2;

function createWorkMemory({
  folder,
  productName,
  showMessageBox,
  words = () => ({}),
  reload,
  restart,
  close,
}) {
  const file = path.join(folder, "saved-work.json");
  let tries = 0;

  function read() {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return null;
      // The note is there, so there was work, even when its language cannot be read.
      console.warn("The note about saved work could not be read.", error);
      return {};
    }
  }

  function found(language) {
    tries = 0;
    if (typeof language !== "string") throw new Error("A language is needed.");
    if (read()?.language === language) return;
    fs.writeFileSync(`${file}.tmp`, `${JSON.stringify({ language })}\n`);
    fs.renameSync(`${file}.tmp`, file);
  }

  // A copy of everything on the disk is kept first, in case the work is still in there.
  function openWithout() {
    const from = path.join(folder, "Local Storage");
    let to = path.join(folder, "Local Storage kept");
    for (let n = 2; fs.existsSync(to); n += 1)
      to = path.join(folder, `Local Storage kept ${n}`);
    // LOCK holds no work, and Windows does not let it be read while the product is open.
    if (fs.existsSync(from))
      fs.cpSync(from, to, {
        recursive: true,
        filter: (name) => path.basename(name) !== "LOCK",
      });
    fs.rmSync(file, { force: true });
    tries = 0;
    reload();
  }

  async function missing() {
    tries += 1;
    console.error(`${productName} found no saved work. Try ${tries}.`);
    if (tries === 1) {
      reload();
      return;
    }
    let chosen = {};
    try {
      chosen = (await words(read()?.language ?? "en-AU")) || {};
    } catch (error) {
      console.warn("The missing work message is in English.", error.message);
    }
    const say = (text) =>
      (chosen[text] || text).replaceAll("{name}", productName);
    let problem = "";
    for (;;) {
      const response = await ask(say, problem);
      if (response === RESTART) return restart();
      if (response !== OPEN_WITHOUT) return close();
      try {
        return openWithout();
      } catch (error) {
        // Asked again, so nothing is opened over work that has no copy.
        console.error("The copy of the saved work could not be made.", error);
        problem = `\n\n${error.message}`;
      }
    }
  }

  async function ask(say, problem) {
    const { response } = await showMessageBox({
      type: "warning",
      buttons: [say("Restart"), say("Open without it"), say("Close")],
      defaultId: RESTART,
      cancelId: CLOSE,
      noLink: true,
      title: productName,
      message: say("{name} could not open your saved work"),
      detail: `${say("Nothing new has been saved over it. Restart {name} to try again.")}${problem}`,
    });
    return response;
  }

  return { expected: () => read() !== null, found, missing };
}

module.exports = { createWorkMemory };
