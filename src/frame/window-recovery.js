"use strict";

// Tells the person when the window stops working, and starts it again. Without this it stays blank.
const RESTART = 0;
const CLOSE = 1;
const OFTEN = 3;
const OFTEN_WITHIN_MS = 2 * 60 * 1000;

function recoverStoppedWindow({
  window,
  productName,
  showMessageBox,
  hadUnsavedChanges = () => false,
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

  async function ask(unsaved) {
    asking = true;
    const time = now();
    stops = [...stops.filter((stop) => time - stop < OFTEN_WITHIN_MS), time];
    const often = stops.length >= OFTEN;
    const work = unsaved
      ? "Work you have saved is safe. Changes you had not saved may be lost."
      : "Work you have saved is safe.";
    let response = CLOSE;
    try {
      ({ response } = await showMessageBox({
        type: often ? "error" : "warning",
        buttons: ["Restart", "Close"],
        defaultId: RESTART,
        cancelId: CLOSE,
        noLink: true,
        title: productName,
        message: often
          ? `${productName} keeps stopping`
          : `${productName} stopped and needs to restart`,
        detail: often
          ? `${work} If it stops again, close ${productName}, restart your computer and open it again.`
          : work,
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

module.exports = { recoverStoppedWindow };
