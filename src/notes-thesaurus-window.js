// Thesaurus: a pane with English words that mean the same as the chosen word. Choosing one puts it on the page.
// The words come from a list inside the program (src/thesaurus.js).
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const editor = () => $("notes-editor");
  // The place on the page that the chosen word goes to. It is kept while the person is in the pane.
  let place = null;
  let asking = 0;

  const isLetter = (sign) => /[\p{L}\p{M}'’-]/u.test(sign || "");

  // The selected words, or the word the cursor is in.
  function wordOnPage() {
    const selection = document.getSelection();
    if (
      !selection.rangeCount ||
      !editor().contains(selection.anchorNode) ||
      !editor().contains(selection.focusNode)
    )
      return null;
    const range = selection.getRangeAt(0).cloneRange();
    if (range.collapsed && range.startContainer.nodeType === Node.TEXT_NODE) {
      const text = range.startContainer.data;
      let from = range.startOffset;
      let to = from;
      while (isLetter(text[from - 1])) from -= 1;
      while (isLetter(text[to])) to += 1;
      range.setStart(range.startContainer, from);
      range.setEnd(range.startContainer, to);
    }
    // A double click on Windows also takes the space after the word.
    const spare = range.toString().length - range.toString().trimEnd().length;
    if (
      spare &&
      range.endContainer.nodeType === Node.TEXT_NODE &&
      range.endOffset >= spare
    )
      range.setEnd(range.endContainer, range.endOffset - spare);
    return range;
  }

  // "Happy" becomes "Glad", and "HAPPY" becomes "GLAD".
  function likeBefore(word, before) {
    if (
      before.length > 1 &&
      before === before.toUpperCase() &&
      before !== before.toLowerCase()
    )
      return word.toUpperCase();
    const first = before[0] || "";
    return first !== first.toLowerCase()
      ? word[0].toUpperCase() + word.slice(1)
      : word;
  }

  function use(word) {
    if (window.BrightdeskNotesPage.refuse()) return;
    const page = activeNotesPage();
    const text = editor();
    // The page can have changed since the word was looked up. Then the cursor decides.
    const isThere =
      place &&
      place.page === page?.id &&
      text.contains(place.range.commonAncestorContainer) &&
      place.range.toString() === place.words;
    text.focus();
    const selection = document.getSelection();
    if (isThere) {
      selection.removeAllRanges();
      selection.addRange(place.range);
    } else if (!text.contains(selection.anchorNode)) {
      selection.selectAllChildren(text);
      selection.collapseToEnd();
    }
    const before = isThere ? place.words : "";
    const shown = likeBefore(word, before);
    document.execCommand("insertText", false, shown);
    // Another word can be tried straight away in the same place.
    const end = document.getSelection().getRangeAt(0);
    place = null;
    if (
      end.startContainer.nodeType === Node.TEXT_NODE &&
      end.startOffset >= shown.length
    ) {
      const range = document.createRange();
      range.setStart(end.startContainer, end.startOffset - shown.length);
      range.setEnd(end.startContainer, end.startOffset);
      if (range.toString() === shown)
        place = { page: page?.id, range, words: shown };
    }
    saveActiveNotesPage();
  }

  function wordLine(word) {
    const { make } = window.BrightdeskFrame;
    const choose = make("button", {
      type: "button",
      className: "notes-thesaurus-word",
      text: word,
    });
    choose.lang = "en";
    choose.dataset.ownWords = "";
    choose.addEventListener("click", () => use(word));
    const more = make(
      "button",
      { type: "button", className: "notes-thesaurus-more", title: "Find" },
      [window.BrightdeskFrame.icon("find")],
    );
    more.setAttribute("aria-label", "Find");
    more.addEventListener("click", () => void lookUp(word));
    return make("div", { className: "notes-thesaurus-line" }, [choose, more]);
  }

  function meaningPart({ kind, explanation, words, opposites }) {
    const { make } = window.BrightdeskFrame;
    const about = make("p", { className: "notes-thesaurus-meaning" }, [
      make("em", { text: kind }),
      ` ${explanation}`,
    ]);
    about.lang = "en";
    about.dataset.ownWords = "";
    const parts = [about, ...words.map(wordLine)];
    if (opposites.length)
      parts.push(make("h4", { text: "Opposites" }), ...opposites.map(wordLine));
    return make("section", { className: "notes-thesaurus-part" }, parts);
  }

  async function lookUp(word) {
    const box = $("notes-thesaurus-box");
    const state = $("notes-thesaurus-state");
    const list = $("notes-thesaurus-list");
    asking += 1;
    const mine = asking;
    if (word !== undefined) box.value = word;
    if (!box.value.trim()) {
      state.textContent = "";
      list.replaceChildren();
      return;
    }
    let found = { meanings: [] };
    try {
      found = await window.brightdesk.lookUpWord(box.value);
    } catch (error) {
      window.BrightdeskFrame.showMessage(error.message);
    }
    // A later question was asked while this one was being answered.
    if (mine !== asking) return;
    state.textContent = found.meanings.length ? "" : "No matches";
    list.replaceChildren(...found.meanings.map(meaningPart));
    list.closest(".notes-pane-part").parentElement.scrollTop = 0;
  }

  function show() {
    const range = wordOnPage();
    const words = range?.toString() || "";
    const isWord =
      Boolean(words.trim()) && words.length <= 60 && !words.includes("\n");
    place =
      range && (isWord || range.collapsed)
        ? { page: activeNotesPage()?.id, range, words }
        : null;
    window.BrightdeskProductWindow.showPane("thesaurus", "Thesaurus");
    if (isWord) void lookUp(words);
    else {
      $("notes-thesaurus-box").focus();
      $("notes-thesaurus-box").select();
    }
  }

  function start(addPane) {
    const { make } = window.BrightdeskFrame;
    const box = make("input", {
      type: "search",
      id: "notes-thesaurus-box",
      spellcheck: false,
    });
    box.setAttribute("aria-label", "Thesaurus");
    box.lang = "en";
    const find = make("button", {
      type: "button",
      id: "notes-thesaurus-find",
      className: "bd-button is-main",
      text: "Find",
    });
    const state = make("p", {
      id: "notes-thesaurus-state",
      className: "notes-tags-none",
    });
    state.setAttribute("role", "status");
    const list = make("div", { id: "notes-thesaurus-list" });
    addPane(
      "thesaurus",
      make("div", { className: "notes-pane-part" }, [
        make("div", { className: "notes-thesaurus-ask" }, [box, find]),
        state,
        list,
      ]),
    );
    find.addEventListener("click", () => void lookUp());
    box.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      void lookUp();
    });
  }

  window.BrightdeskNotesThesaurus = Object.freeze({ start, show, likeBefore });
})();
