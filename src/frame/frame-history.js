// Undo and Redo for the shared window. Each step is the whole work as text, so any change can be taken back.
(() => {
  'use strict';

  const LIMIT = 80;
  const SPACE = 60_000_000;
  const TYPING_PAUSE = 700;

  // read() returns the work as text, to see whether it changed; snapshot() may hold more, such as the open page.
  // restore(text) shows a snapshot again.
  function createHistory({ read, snapshot = read, restore, isTyping = () => false, now = () => Date.now() }) {
    let known = read();
    let shown = snapshot();
    let lastChange = 0;
    const past = [];
    const future = [];

    function note() {
      const next = read();
      if (next === known) {
        shown = snapshot();
        return;
      }
      // Quick typing counts as one step. Every other action is a step of its own.
      if (!isTyping() || now() - lastChange > TYPING_PAUSE || !past.length) past.push(shown);
      while (past.length > LIMIT || (past.length > 1 && past.reduce((total, step) => total + step.length, 0) > SPACE)) past.shift();
      lastChange = isTyping() ? now() : 0;
      known = next;
      shown = snapshot();
      future.length = 0;
    }

    function step(from, to) {
      note();
      if (!from.length) return false;
      to.push(shown);
      shown = from.pop();
      lastChange = 0;
      restore(shown);
      known = read();
      return true;
    }

    // Earlier steps can hold pages that were locked since then, so they can be thrown away.
    function forget() {
      past.length = 0;
      future.length = 0;
      known = read();
      shown = snapshot();
    }

    return Object.freeze({
      note,
      forget,
      undo: () => step(past, future),
      redo: () => step(future, past)
    });
  }

  const api = Object.freeze({ createHistory });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskFrameHistory = api;
})();
