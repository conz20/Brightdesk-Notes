'use strict';

// Asks before a Brightdesk window closes with changes that have not been saved.
const SAVE = 0;
const CANCEL = 2;

// finish(choice) asks the page to save or discard, and resolves true when the window may close.
function guardUnsavedClose({ window, productName, showMessageBox, finish, words = () => ({}), onCancelled = () => {}, onFinished = () => {} }) {
  let unsaved = false;
  let failed = false;
  let asking = false;

  window.on('close', event => {
    if (!unsaved) return;
    event.preventDefault();
    if (!asking) void ask();
  });

  async function ask() {
    asking = true;
    try {
      const chosen = words();
      const say = text => (chosen[text] || text).replaceAll('{name}', productName);
      const { response } = await showMessageBox({
        type: 'question',
        buttons: [say('Save'), say("Don't save"), say('Cancel')],
        defaultId: SAVE,
        cancelId: CANCEL,
        noLink: true,
        title: productName,
        message: say('Do you want to save your changes?'),
        detail: say(
          failed
            ? "{name} could not save your latest changes. Choose Save to try again. If you don't save, they will be lost."
            : "AutoSave is off. If you don't save, your latest changes will be lost."
        )
      });
      if (response === CANCEL) {
        onCancelled();
        return;
      }
      const ready = await finish(response === SAVE ? 'save' : 'discard');
      // A failed save keeps the window open so nothing is lost.
      if (ready !== true && response === SAVE) {
        onCancelled();
        return;
      }
      unsaved = false;
      if (!window.isDestroyed()) window.close();
      onFinished();
    } finally {
      asking = false;
    }
  }

  return Object.freeze({
    setUnsaved(value, saveFailed) {
      unsaved = value === true;
      failed = saveFailed === true;
    }
  });
}

module.exports = { guardUnsavedClose };
