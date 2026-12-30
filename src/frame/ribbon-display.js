"use strict";

// Shows or hides the ribbon the way a desktop office program does. A button at the end of the tab row
// collapses the ribbon to its tabs, and shows it again. Ctrl+F1 does the same, and so does
// double-clicking a tab. While only the tabs show, clicking a tab opens its commands over the page for
// a moment: they close again after a command is used, a click outside them, or Escape. The choice is
// remembered for the next time the window opens.
(function attachRibbonDisplay(root, factory) {
  const display = factory();
  if (typeof module === "object" && module.exports) module.exports = display;
  if (root) root.BrightdeskRibbonDisplay = display;
  const doc = root && root.document;
  if (!doc || typeof doc.getElementById !== "function") return;
  // The frame builds the tab row when the window starts, so this waits for that before adding its button.
  const start = () =>
    root.setTimeout(() => display.attach(doc, root.localStorage), 0);
  if (doc.readyState === "loading")
    doc.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})(
  typeof globalThis === "object" ? globalThis : this,
  function createRibbonDisplay() {
    const HIDDEN = "bd-ribbon-hidden";
    const PEEK = "bd-ribbon-peek";
    const STORE = "brightdesk-ribbon-hidden";

    /**
     * What the ribbon does next. Pure, so it is tested without a window.
     * state: { hidden, peek }. event: toggle | tabDouble | tabClick | command | outside | escape.
     */
    function next(state, event) {
      const hidden = Boolean(state && state.hidden);
      const peek = hidden && Boolean(state && state.peek);
      if (event === "toggle" || event === "tabDouble")
        return { hidden: !hidden, peek: false };
      if (event === "tabClick") return { hidden, peek: hidden };
      if (event === "command" || event === "outside" || event === "escape")
        return { hidden, peek: false };
      return { hidden, peek };
    }

    // A button that opens a menu or a folded group is not a command: the ribbon stays open for it.
    function isCommand(target) {
      const button = target && target.closest && target.closest("button");
      if (!button || button.disabled) return false;
      return (
        !button.hasAttribute("aria-haspopup") &&
        !button.hasAttribute("aria-expanded")
      );
    }

    function attach(doc, store) {
      const html = doc.documentElement;
      const tabs = doc.getElementById("ribbon-tabs");
      const toolbar = doc.getElementById("toolbar");
      const row = tabs && tabs.closest(".bd-tabs-row");
      // Windows with one command bar instead of a ribbon keep it showing, as their Microsoft matches do.
      if (!html || !tabs || !toolbar || !row || row.contains(toolbar))
        return null;
      if (row.querySelector(".bd-ribbon-display")) return null;

      const button = doc.createElement("button");
      button.type = "button";
      button.className = "bd-ribbon-display";
      button.append(doc.createElement("span"));
      button.firstChild.className = "bd-ribbon-display-mark";
      button.firstChild.setAttribute("aria-hidden", "true");
      tabs.after(button);
      // Shown in the window's language straight away, even if the language was chosen before it was made.
      const view = doc.defaultView;
      if (view && view.BrightdeskWindowWords)
        view.BrightdeskWindowWords.show(button);

      let state = { hidden: false, peek: false };
      const save = () => {
        try {
          if (store) store.setItem(STORE, String(state.hidden));
        } catch (error) {
          // A full or blocked store only means the choice is not remembered; the ribbon still works.
        }
      };
      const show = () => {
        html.classList.toggle(HIDDEN, state.hidden);
        html.classList.toggle(PEEK, state.peek);
        // The opened ribbon floats just under the tab row, never over the tabs.
        toolbar.style.top = state.peek
          ? `${row.offsetTop + row.offsetHeight}px`
          : "";
        const words = state.hidden
          ? "Always show the ribbon"
          : "Collapse the ribbon";
        // The window's translator keeps a shortcut like " (Ctrl+F1)" and translates the words before it.
        button.title = `${words} (Ctrl+F1)`;
        button.setAttribute("aria-label", words);
        button.setAttribute("aria-pressed", String(state.hidden));
      };
      const go = (event) => {
        const was = state.hidden;
        state = next(state, event);
        show();
        if (state.hidden !== was) save();
      };

      try {
        state.hidden = Boolean(store) && store.getItem(STORE) === "true";
      } catch (error) {
        state.hidden = false;
      }
      show();

      // Ctrl+F1 in the shared shortcuts switches the class on the page; follow it and remember it.
      new doc.defaultView.MutationObserver(() => {
        const hidden = html.classList.contains(HIDDEN);
        if (hidden === state.hidden) return;
        state = { hidden, peek: false };
        show();
        save();
      }).observe(html, { attributes: true, attributeFilter: ["class"] });

      button.addEventListener("click", () => go("toggle"));
      tabs.addEventListener("click", (event) => {
        if (event.target.closest("button")) go("tabClick");
      });
      tabs.addEventListener("dblclick", (event) => {
        if (event.target.closest("button")) go("tabDouble");
      });
      toolbar.addEventListener("click", (event) => {
        if (state.peek && isCommand(event.target)) go("command");
      });
      doc.addEventListener(
        "pointerdown",
        (event) => {
          if (!state.peek) return;
          if (row.contains(event.target) || toolbar.contains(event.target))
            return;
          go("outside");
        },
        true,
      );
      doc.addEventListener("keydown", (event) => {
        if (state.peek && event.key === "Escape") go("escape");
      });
      return { state: () => ({ ...state }), button };
    }

    return Object.freeze({ next, isCommand, attach, STORE });
  },
);
