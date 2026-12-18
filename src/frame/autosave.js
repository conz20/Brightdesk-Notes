// AutoSave: decides when changes are written, and whether any are still waiting.
(() => {
  'use strict';

  // read() returns the current documents as text; write() stores them and reports success.
  function createAutosave({ enabled = true, read, write, onChange = () => {} }) {
    let on = enabled !== false;
    let stored = read();
    let unsaved = false;

    function save() {
      const ok = write() === true;
      if (ok) stored = read();
      unsaved = !ok;
      onChange({ enabled: on, unsaved, failed: !ok });
      return ok;
    }

    function change() {
      if (on) return save();
      unsaved = read() !== stored;
      onChange({ enabled: on, unsaved, failed: false });
      return true;
    }

    function setEnabled(value) {
      on = value === true;
      if (on) return save();
      onChange({ enabled: on, unsaved, failed: false });
      return true;
    }

    // Use after loading, so the opened documents count as saved.
    function markStored() {
      stored = read();
      unsaved = false;
      onChange({ enabled: on, unsaved, failed: false });
    }

    return Object.freeze({
      save,
      change,
      setEnabled,
      markStored,
      isEnabled: () => on,
      hasUnsavedChanges: () => unsaved
    });
  }

  const api = Object.freeze({ createAutosave });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskAutosave = api;
})();
