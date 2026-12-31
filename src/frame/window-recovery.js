"use strict";

// Tells the person when the window stops working, and starts it again. Without this it stays blank.
const fs = require("node:fs");
const path = require("node:path");

const RESTART = 0;
const CLOSE = 1;
const OFTEN = 3;
const OFTEN_WITHIN_MS = 2 * 60 * 1000;

// The words of the chosen language. English is what the program is written in, and what is left
// when the words cannot be read, so the message is always shown.
function readWords(folder, code) {
  if (!/^[a-z]{2,3}-[A-Z]{2}$/.test(code) || code === "en-AU") return {};
  try {
    return JSON.parse(
      fs.readFileSync(path.join(folder, `${code}.json`), "utf8"),
    );
  } catch (error) {
    console.warn("The restart message is in English.", error.message);
    return {};
  }
}

function recoverStoppedWindow({
  window,
  productName,
  showMessageBox,
  hadUnsavedChanges = () => false,
  words = () => ({}),
  now = Date.now,
}) {
  let stops = [];
  let asking = false;

  window.webContents.on("render-process-gone", (event, details) => {
    // A window that closes in the ordinary way ends cleanly.
    if (details?.reason === "clean-exit" || asking || window.isDestroyed())
      return;
    console.error(
      `The ${productName} window stopped.`,
      details?.reason,
      details?.exitCode,
    );
    void ask(hadUnsavedChanges());
  });

  function chosenWords() {
    try {
      return words() || {};
    } catch (error) {
      console.warn("The restart message is in English.", error.message);
      return {};
    }
  }

  async function ask(unsaved) {
    asking = true;
    const time = now();
    stops = [...stops.filter((stop) => time - stop < OFTEN_WITHIN_MS), time];
    const often = stops.length >= OFTEN;
    const chosen = chosenWords();
    const say = (text) =>
      (chosen[text] || text).replaceAll("{name}", productName);
    const detail = [say("Work you have saved is safe.")];
    if (unsaved) detail.push(say("Changes you had not saved may be lost."));
    if (often)
      detail.push(
        say(
          "If it stops again, close {name}, restart your computer and open it again.",
        ),
      );
    let response = CLOSE;
    try {
      ({ response } = await showMessageBox({
        type: often ? "error" : "warning",
        buttons: [say("Restart"), say("Close")],
        defaultId: RESTART,
        cancelId: CLOSE,
        noLink: true,
        title: productName,
        message: say(
          often
            ? "{name} keeps stopping"
            : "{name} stopped and needs to restart",
        ),
        detail: detail.join(" "),
      }));
    } catch (error) {
      console.error(
        `The ${productName} restart message could not be shown.`,
        error,
      );
      response = RESTART;
    } finally {
      asking = false;
    }
    if (window.isDestroyed()) return;
    if (response === RESTART) window.webContents.reload();
    else window.close();
  }
}

module.exports = { recoverStoppedWindow, readWords };
