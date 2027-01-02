"use strict";

// Keeps the ribbon inside the window, the way a desktop office program does: when the commands of the
// open tab are wider than the window, the ribbon gets smaller one step at a time instead of scrolling
// sideways. First small buttons keep only their icons (their names stay as tooltips and for screen
// readers), then whole groups fold, from the right, into one button that opens the group below it.
// Widening the window undoes the steps. It watches #toolbar by itself: whenever the ribbon is drawn
// again or changes size, it fits it again.
(function attachRibbonFit(root, factory) {
  const fit = factory();
  if (typeof module === "object" && module.exports) module.exports = fit;
  if (root) root.BrightdeskRibbonFit = fit;
  const doc = root && root.document;
  if (!doc || typeof doc.getElementById !== "function") return;
  const start = () => fit.watch(doc.getElementById("toolbar"));
  if (doc.readyState === "loading")
    doc.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})(
  typeof globalThis === "object" ? globalThis : this,
  function createRibbonFit() {
    const GROUP = ".bd-group";
    const TOOLS = ".bd-group-tools";
    const LABEL = ".bd-group-label";

    /**
     * Applies steps in order until nothing overflows. Pure, so it is tested without a window.
     * @param {() => boolean} overflows
     * @param {Array<() => void>} steps
     * @returns {number} how many steps were applied
     */
    function applyUntilFits(overflows, steps) {
      let used = 0;
      while (used < steps.length && overflows()) {
        steps[used]();
        used += 1;
      }
      return used;
    }

    const groupsOf = (toolbar) =>
      [...toolbar.children].filter((child) => child.matches(GROUP));

    function closeOpen(toolbar) {
      for (const group of toolbar.querySelectorAll(`${GROUP}.is-open`)) {
        group.classList.remove("is-open");
        group
          .querySelector(".bd-ribbon-fold")
          ?.setAttribute("aria-expanded", "false");
      }
    }

    function reset(toolbar) {
      closeOpen(toolbar);
      toolbar.classList.remove("bd-ribbon-fit-icons");
      for (const button of toolbar.querySelectorAll(".bd-ribbon-fold"))
        button.remove();
      for (const group of toolbar.querySelectorAll(`${GROUP}.is-folded`))
        group.classList.remove("is-folded");
    }

    function fold(group) {
      const tools = group.querySelector(`:scope > ${TOOLS}`);
      if (!tools) return;
      const doc = group.ownerDocument;
      const name =
        group.querySelector(`:scope > ${LABEL}`)?.textContent.trim() ||
        group.getAttribute("aria-label") ||
        "";
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "bd-tool bd-tool-large bd-ribbon-fold";
      button.title = name;
      button.setAttribute("aria-haspopup", "true");
      button.setAttribute("aria-expanded", "false");
      const caption = doc.createElement("span");
      caption.className = "bd-caption";
      caption.textContent = name;
      const mark = doc.createElement("span");
      mark.className = "bd-ribbon-fold-mark";
      mark.setAttribute("aria-hidden", "true");
      button.append(caption, mark);
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", () => {
        const opening = !group.classList.contains("is-open");
        closeOpen(group.parentElement);
        if (!opening) return;
        const place = button.getBoundingClientRect();
        tools.style.left = `${Math.round(place.left)}px`;
        tools.style.top = `${Math.round(place.bottom + 2)}px`;
        group.classList.add("is-open");
        button.setAttribute("aria-expanded", "true");
        // Keep the opened group inside the window when its button is near the right edge.
        const roomRight = (doc.defaultView?.innerWidth || 0) - 8;
        const right = tools.getBoundingClientRect().right;
        if (roomRight > 0 && right > roomRight)
          tools.style.left = `${Math.max(8, Math.round(place.left - (right - roomRight)))}px`;
      });
      group.classList.add("is-folded");
      group.insertBefore(button, tools);
    }

  function unfold(group) {
    group.querySelector(":scope > .bd-ribbon-fold")?.remove();
    group.classList.remove("is-folded");
  }

  // After folding until it fits, open again any folded group that now fits, from the left.
  function refill(toolbar, overflows) {
    for (const group of [...toolbar.querySelectorAll(`${GROUP}.is-folded`)]) {
      unfold(group);
      if (overflows()) fold(group);
    }
  }


    function stepsFor(toolbar) {
      const steps = [];
      if (toolbar.querySelector(".bd-tool-small"))
        steps.push(() => toolbar.classList.add("bd-ribbon-fit-icons"));
      const groups = groupsOf(toolbar);
      for (let index = groups.length - 1; index >= 1; index -= 1)
        steps.push(() => fold(groups[index]));
      return steps;
    }

    const isTooWide = (toolbar) => toolbar.scrollWidth > toolbar.clientWidth + 1;

    /** Fits the ribbon to its current width. Returns how many steps it took. */
    function fitToWidth(toolbar) {
      if (!toolbar || toolbar.hidden) return 0;
      reset(toolbar);
      const overflows = () => isTooWide(toolbar);
    const used = applyUntilFits(overflows, stepsFor(toolbar));
    refill(toolbar, overflows);
    return used;
    }

    /** Fits now, and again when the ribbon is drawn again or changes size; closes an open group on outside clicks or Escape. */
    function watch(toolbar) {
      if (!toolbar || toolbar.dataset.ribbonFitWatched) return;
      toolbar.dataset.ribbonFitWatched = "true";
      const doc = toolbar.ownerDocument;
      const view = doc.defaultView;
      let queued = false;
      const later = () => {
        if (queued) return;
        queued = true;
        (view?.requestAnimationFrame || setTimeout)(() => {
          queued = false;
          fitToWidth(toolbar);
        });
      };
      let lastWidth = -1;
      if (view?.ResizeObserver) {
        new view.ResizeObserver(() => {
          if (toolbar.clientWidth === lastWidth) return;
          lastWidth = toolbar.clientWidth;
          later();
        }).observe(toolbar);
      }
      // It fits at once, not in the next frame. Until it fits, the ribbon is taller and pushes the page down,
      // and a click in between would land on the wrong place. A button that is changed later, such as a font list
      // that gets its own picker, can make the ribbon too wide again.
      if (view?.MutationObserver) {
        const drawn = new view.MutationObserver((changes) => {
          const isNew = changes.some(({ target }) => target === toolbar);
          if (!isNew && (!isTooWide(toolbar) || toolbar.querySelector(`${GROUP}.is-open`))) return;
          fitToWidth(toolbar);
          // The fold buttons that this adds do not wake it again.
          drawn.takeRecords();
        });
        drawn.observe(toolbar, { childList: true, subtree: true });
      }
      doc.addEventListener(
        "pointerdown",
        (event) => {
          if (!event.target.closest?.(`${GROUP}.is-open`)) closeOpen(toolbar);
        },
        true,
      );
      doc.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeOpen(toolbar);
      });
      toolbar.addEventListener("click", (event) => {
        if (event.target.closest?.(`${GROUP}.is-open ${TOOLS} button`))
          closeOpen(toolbar);
      });
      later();
    }

    return Object.freeze({ applyUntilFits, fitToWidth, watch });
  },
);
