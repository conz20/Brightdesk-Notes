// The languages Dictate can type, and which one this person chose. Only the choice is remembered, never any sound or words.
(() => {
  "use strict";

  // English and Thai use their own speech files. The rest share the Whisper base files.
  // A language that shares them is listed only if those files got at most about 4 words in 10 wrong in Whisper's published FLEURS results.
  const LANGUAGES = Object.freeze(
    [
      ["en", "English"],
      ["id", "Bahasa Indonesia"],
      ["ms", "Bahasa Melayu"],
      ["de", "Deutsch"],
      ["es", "Español"],
      ["fr", "Français"],
      ["it", "Italiano"],
      ["nl", "Nederlands"],
      ["pl", "Polski"],
      ["pt", "Português"],
      ["sv", "Svenska"],
      ["vi", "Tiếng Việt"],
      ["tr", "Türkçe"],
      ["ru", "Русский"],
      ["uk", "Українська"],
      ["th", "ไทย"],
      ["zh", "中文"],
      ["ja", "日本語"],
      ["ko", "한국어"],
    ].map(([code, name]) => Object.freeze({ code, name })),
  );
  const STORAGE_KEY = "brightdesk-dictation-language";

  const isLanguage = (code) =>
    LANGUAGES.some((language) => language.code === code);

  // The person's own choice first, then the languages of this computer, then English.
  function pickLanguage(chosen, wanted = []) {
    if (isLanguage(chosen)) return chosen;
    return (
      wanted
        .map((tag) => String(tag).toLowerCase().split("-")[0])
        .find(isLanguage) || "en"
    );
  }

  function readChoice() {
    try {
      return pickLanguage(
        localStorage.getItem(STORAGE_KEY),
        navigator.languages,
      );
    } catch {
      return pickLanguage(null, navigator.languages);
    }
  }

  function createPicker(onChange) {
    const picker = document.createElement("select");
    picker.title = "Dictation language";
    picker.setAttribute("aria-label", "Dictation language");
    LANGUAGES.forEach(({ code, name }) => {
      const option = new Option(name, code);
      option.lang = code;
      picker.append(option);
    });
    picker.value = readChoice();
    picker.addEventListener("change", () => {
      try {
        localStorage.setItem(STORAGE_KEY, picker.value);
      } catch {
        // The choice still works until the window closes.
      }
      onChange(picker.value);
    });
    return picker;
  }

  const api = Object.freeze({
    LANGUAGES,
    isLanguage,
    pickLanguage,
    createPicker,
  });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.BrightdeskDictationLanguages = api;
})();
