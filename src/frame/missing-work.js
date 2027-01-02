// Runs before anything can be written. When this product has opened saved work before and the window
// now finds none, the window stops here, so nothing new is written over the work.
(() => {
  "use strict";

  const PLACES = [
    "brightdesk-docs-v3",
    "brightdesk-planner-v1",
    "brightdesk-forms-v1",
    "brightdesk-workspaces-v1",
    "brightdesk-database-v1",
  ];
  const LOOK_AGAIN_MS = 5000;

  // Damaged work that was put aside also counts: it was found.
  const hasWork = (storage) =>
    PLACES.some(
      (place) =>
        storage.getItem(place) !== null ||
        storage.getItem(`${place}-damaged`) !== null,
    );

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { hasWork };
    return;
  }

  const report = (error) =>
    console.error("The saved work could not be checked.", error);
  if (!hasWork(window.localStorage) && window.brightdesk.expectsSavedWork()) {
    window.stop();
    window.brightdesk.tellMissingWork().catch(report);
    return;
  }
  // Remembered only after the work has had time to reach the disk.
  // Noted again when the language changes, so the message can be in the chosen one.
  window.addEventListener("load", () => {
    let noted = null;
    setInterval(() => {
      const language =
        window.localStorage.getItem("brightdesk-display-language") || "en-AU";
      if (language === noted) return;
      if (noted === null && !hasWork(window.localStorage)) return;
      noted = language;
      window.brightdesk.foundSavedWork(language).catch(report);
    }, LOOK_AGAIN_MS);
  });
})();
