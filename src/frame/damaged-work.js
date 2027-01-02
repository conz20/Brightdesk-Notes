// Runs before everything else in the window. Saved work that cannot be read is put somewhere safe
// before anything is written over it, and the person is told.
(() => {
  "use strict";

  const PLACES = [
    "brightdesk-docs-v3",
    "brightdesk-planner-v1",
    "brightdesk-forms-v1",
    "brightdesk-workspaces-v1",
  ];

  function setAside(storage) {
    const found = [];
    for (const place of PLACES) {
      const text = storage.getItem(place);
      if (!text) continue;
      try {
        JSON.parse(text);
        continue;
      } catch (error) {
        console.error(`The work saved in ${place} is damaged.`, error);
      }
      // Taken out first, so there is room for the copy.
      storage.removeItem(place);
      try {
        storage.setItem(`${place}-damaged`, text);
      } catch (error) {
        console.error("The damaged copy could not be kept.", error);
        storage.setItem(place, text);
      }
      found.push(text);
    }
    return found;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { setAside };
    return;
  }
  const found = setAside(window.localStorage);
  if (found.length)
    window.addEventListener("load", () => {
      window.brightdesk
        .tellDamagedWork(
          found,
          window.localStorage.getItem("brightdesk-display-language") || "en-AU",
        )
        .catch((error) =>
          console.error("The damaged work message could not be shown.", error),
        );
    });
})();
