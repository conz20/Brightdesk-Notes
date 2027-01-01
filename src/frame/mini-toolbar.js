"use strict";

// A small formatting bar that appears just above text selected with the mouse, as in Word, PowerPoint and
// OneNote. Each product fills it with its own ribbon commands (made with the frame's tool, so the
// selection is kept), so the bar and the ribbon always do the same thing. It never covers the ribbon,
// stays inside the window, and goes away with the selection, on typing, scrolling, Escape, a click
// elsewhere, resizing or leaving the window.
(function attachMiniToolbar(root, factory) {
  const mini = factory();
  if (typeof module === "object" && module.exports) module.exports = mini;
  if (root) root.BrightdeskMiniToolbar = mini;
})(
  typeof globalThis === "object" ? globalThis : this,
  function createMiniToolbar() {
    const GAP = 8;
    const MARGIN = 8;
    const LABEL = "Formatting for the selected text";

    /**
     * Where the bar goes: centred above the selection, or below it when there is no room above, always
     * inside the window. Pure, so it is tested without a window. Boxes are { left, top, width, height }
     * in window pixels; ceiling is the bottom of the ribbon, which the bar never covers.
     */
    function placeBar(selection, bar, screen, ceiling = 0) {
      const centre = selection.left + selection.width / 2;
      const widest = Math.max(MARGIN, screen.width - bar.width - MARGIN);
      const left = Math.round(
        Math.min(Math.max(centre - bar.width / 2, MARGIN), widest),
      );
      const above = selection.top - bar.height - GAP;
      if (above >= Math.max(ceiling, 0) + MARGIN)
        return { left, top: Math.round(above), below: false };
      const below = selection.top + selection.height + GAP;
      const lowest = screen.height - bar.height - MARGIN;
      return {
        left,
        top: Math.round(Math.max(Math.min(below, lowest), MARGIN)),
        below: true,
      };
    }

    // The bottom of the tabs and the ribbon, whichever is lower and showing.
    function ribbonBottom(doc) {
      return Math.max(
        0,
        ...["ribbon-tabs", "toolbar"].map((id) => {
          const box = doc.getElementById(id)?.getBoundingClientRect();
          return box && box.height ? box.bottom : 0;
        }),
      );
    }

    /**
     * Starts the bar for one editing area. fill(bar) adds the product's buttons with the frame's tool.
     * Menus opened from the bar (class bd-menu) keep it showing while they are open.
     * chosenBox(point) may answer where the chosen words are, or null when none are: a product whose words
     * are chosen in a text field, where the page has no selection to measure, places the bar at the mouse.
     */
    function start({ editor, fill, menus = ".bd-menu", chosenBox = null }) {
      if (!editor || typeof fill !== "function") return null;
      const doc = editor.ownerDocument;
      const view = doc.defaultView;
      let bar = null;
      const menuOpen = () => Boolean(doc.querySelector(menus));
      const hide = () => {
        bar?.remove();
        bar = null;
      };
      const selectedRange = () => {
        const selection = view.getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount)
          return null;
        const range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) return null;
        if (!selection.toString().trim()) return null;
        return range;
      };
      // Where the mouse button was let go, for products that place the bar at the mouse.
      let point = null;
      const chosen = () => {
        if (chosenBox) return chosenBox(point);
        const range = selectedRange();
        return range ? range.getBoundingClientRect() : null;
      };
      const show = (box) => {
        hide();
        bar = doc.createElement("div");
        bar.className = "bd-mini-toolbar";
        bar.setAttribute("role", "toolbar");
        const words = view.BrightdeskWindowWords;
        bar.setAttribute("aria-label", words?.say ? words.say(LABEL) : LABEL);
        fill(bar);
        doc.body.append(bar);
        words?.show?.(bar);
        const size = bar.getBoundingClientRect();
        const place = placeBar(
          {
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
          },
          { width: size.width, height: size.height },
          { width: view.innerWidth, height: view.innerHeight },
          ribbonBottom(doc),
        );
        bar.style.left = `${place.left}px`;
        bar.style.top = `${place.top}px`;
        bar.classList.toggle("is-below", place.below);
      };

      editor.addEventListener("mouseup", (event) => {
        if (event.button !== 0) return;
        // The selection is final once the mouse button is up and the browser has finished with it.
        point = { x: event.clientX, y: event.clientY };
        view.setTimeout(() => {
          const box = chosen();
          if (box) show(box);
          else hide();
        });
      });
      doc.addEventListener("selectionchange", () => {
        if (bar && !chosen() && !menuOpen()) hide();
      });
      doc.addEventListener(
        "pointerdown",
        (event) => {
          if (
            !bar ||
            bar.contains(event.target) ||
            event.target.closest?.(menus)
          )
            return;
          hide();
        },
        true,
      );
      doc.addEventListener("keydown", (event) => {
        if (!bar || ["Shift", "Control", "Alt", "Meta"].includes(event.key))
          return;
        // Keys used inside a menu opened from the bar belong to that menu.
        if (menuOpen()) return;
        hide();
      });
      // Any scroll in the window moves the text away from the bar, except inside the bar or one of its menus.
      doc.addEventListener(
        "scroll",
        (event) => {
          const place = event.target;
          if (
            !bar ||
            (place?.nodeType === 1 &&
              (bar.contains(place) || place.closest?.(menus)))
          )
            return;
          hide();
        },
        { capture: true, passive: true },
      );
      view.addEventListener("resize", hide);
      view.addEventListener("blur", hide);
      const handle = {
        editor,
        hide,
        isShowing: () => Boolean(bar),
        // Above a point, for the right-click menu.
        showAt: (at) => show({ left: at.x, top: at.y, width: 0, height: 0 }),
      };
      started.push(handle);
      return handle;
    }

    // Every bar started in this window, so a right-click can find the one under the mouse.
    const started = [];
    function showAt(at, doc = globalThis.document) {
      const place = doc?.elementFromPoint?.(at.x, at.y);
      const handle = place && started.find((one) => one.editor.contains(place));
      if (!handle) return false;
      handle.showAt(at);
      return true;
    }

    return Object.freeze({ placeBar, ribbonBottom, start, showAt, LABEL });
  },
);
