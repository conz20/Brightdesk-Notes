// Whether a product opens on its Home page, the way Word shows its start screen. Used by the File area.
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BrightdeskStartOnHome = api;
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";

  const keyFor = (name) => `brightdesk.start-on-home.${name}`;

  // On unless the person turned it off. If the choice cannot be read, Home still opens.
  function isOn(storage, name) {
    try {
      return storage.getItem(keyFor(name)) !== "off";
    } catch {
      return true;
    }
  }

  function set(storage, name, on) {
    try {
      storage.setItem(keyFor(name), on ? "on" : "off");
      return true;
    } catch {
      return false;
    }
  }

  return Object.freeze({ keyFor, isOn, set });
});
