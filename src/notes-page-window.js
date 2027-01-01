// The main window's side of a page in its own window. This window stays the only one that saves the notebooks.
(() => {
  "use strict";

  const LOOK_EVERY_MS = 400;
  const LABELS = [
    "Bold",
    "Italic",
    "Underline",
    "Bullets",
    "Numbering",
    "Undo",
    "Redo",
    "Keep on top",
    "Page title",
    "Notes editor",
    "Cut",
    "Copy",
    "Paste",
  ];
  // What each window shows: a number that grows with every change made here, and how the page looked then.
  const open = new Map();
  let watching = null;
  let drawing = null;

  const editor = () => document.getElementById("notes-editor");
  const say = (words) => window.BrightdeskFrame.showMessage(words);

  // A page in a section that is locked with a password cannot be seen, so it counts as gone.
  function find(pageId) {
    for (const notebook of getNotesWorkspace().notebooks)
      for (const section of notebook.sections) {
        if (window.BrightdeskNotesProtection.isLocked(section)) continue;
        const page = section.pages.find((item) => item.id === pageId);
        if (page) return page;
      }
    return null;
  }

  // The open page is copied with its pictures and sheets as they are drawn. Buttons and films stay behind.
  function drawn(page) {
    if (activeNotesPage()?.id !== page.id) return safeHtml(page.content, true);
    const copy = editor().cloneNode(true);
    copy
      .querySelectorAll('[data-notes-canvas-ui="1"], .notes-part-tools, button')
      .forEach((item) => item.remove());
    copy
      .querySelectorAll(".notes-part-view [contenteditable]")
      .forEach((item) => item.removeAttribute("contenteditable"));
    copy.querySelectorAll("video, audio").forEach((film) => {
      const note = document.createElement("p");
      note.className = "note-page-hidden";
      note.textContent = "▶";
      film.replaceWith(note);
    });
    return copy.innerHTML;
  }

  const signOf = (page) =>
    JSON.stringify([
      page.title,
      page.content,
      Boolean(page.locked),
      page.backgroundColor,
      page.backgroundPattern,
      page.direction,
      document.documentElement.className,
    ]);

  function stateOf(page, edition) {
    const isShown = activeNotesPage()?.id === page.id;
    const isPlain = (page.backgroundColor || "#ffffff") === "#ffffff";
    const root = document.documentElement;
    return {
      pageId: page.id,
      edition,
      title: page.title,
      html: drawn(page),
      locked: Boolean(page.locked),
      direction: page.direction || (isShown && editor().dir) || "auto",
      pattern: page.backgroundPattern || "none",
      editorClass: `notes-rich-editor${isPlain ? " is-plain" : ""}`,
      editorStyle: isPlain ? "" : `background-color: ${page.backgroundColor}`,
      rootClass: [...root.classList]
        .filter(
          (name) =>
            name === "bd-notes" ||
            name === "bd-window" ||
            name === "bd-dark" ||
            name.startsWith("bd-colour-"),
        )
        .join(" "),
      rootDirection: root.dir || "ltr",
      isDark: root.classList.contains("bd-dark"),
      lang: root.lang || "en-AU",
      words: Object.fromEntries(
        LABELS.map((label) => [label, window.BrightdeskWindowWords.say(label)]),
      ),
    };
  }

  function forget(pageId) {
    open.delete(pageId);
    if (open.size) return;
    clearInterval(watching);
    watching = null;
  }

  // Sends what changed here. It is looked at a few times a second, and always when this window loses the focus.
  function look() {
    for (const [pageId, known] of open) {
      const page = find(pageId);
      if (!page || isCanvas(page)) {
        forget(pageId);
        void window.brightdesk.closeNotePageWindow(pageId);
        continue;
      }
      const sign = signOf(page);
      if (sign === known.sign) continue;
      known.sign = sign;
      known.edition += 1;
      window.brightdesk
        .updateNotePageWindow(stateOf(page, known.edition))
        .catch((error) =>
          console.warn(
            "The page window could not be brought up to date.",
            error,
          ),
        );
    }
  }

  const isCanvas = (page) =>
    /data-notes-canvas-block="1"/.test(page.content || "");

  async function show() {
    const page = activeNotesPage();
    if (!page || window.BrightdeskNotesLock.refuse()) return;
    if (isCanvas(page))
      return say("A page with text boxes opens only in the main window");
    const known = open.get(page.id) || { edition: 0, sign: "" };
    known.edition += 1;
    known.sign = signOf(page);
    open.set(page.id, known);
    watching ||= setInterval(look, LOOK_EVERY_MS);
    try {
      const isOpen = await window.brightdesk.openNotePageWindow(
        stateOf(page, known.edition),
      );
      if (!isOpen) {
        forget(page.id);
        say("Close another page window first");
      } else if ((page.inkStrokes || []).length)
        say("Drawings are shown only in the main window");
    } catch (error) {
      forget(page.id);
      say(error.message);
    }
    return undefined;
  }

  // Drawing the page again would move the cursor, so it waits until the person pauses, or comes back to this window.
  function drawSoon() {
    clearTimeout(drawing);
    drawing = setTimeout(drawNow, 250);
  }
  function drawNow() {
    if (!drawing) return;
    clearTimeout(drawing);
    drawing = null;
    renderNotesWorkspace();
  }

  function take({ pageId, edition, title, html }) {
    const known = open.get(pageId);
    const page = find(pageId);
    if (!known || !page || page.locked) return;
    if (edition !== known.edition) {
      // It was typed into an older version of the page. The newer one is shown there instead.
      known.sign = "";
      look();
      return;
    }
    const content = safeHtml(html, true);
    const name = title.trim() || "Untitled page";
    if (content === page.content && name === page.title) return;
    page.content = content;
    page.format = "html";
    page.title = name;
    page.updatedAt = new Date().toISOString();
    known.sign = signOf(page);
    if (activeNotesPage()?.id === pageId) {
      const words = document.createElement("div");
      words.innerHTML = content;
      activeDoc().text = words.textContent;
    }
    persist();
    drawSoon();
  }

  function openLink(pageId, address) {
    if (address.startsWith("brightdesk-notes:")) {
      window.brightdesk.focusNotesWindow();
      openNotesInternalPage(address.slice("brightdesk-notes:".length));
    } else
      window.brightdesk
        .openExternal(address)
        .catch((error) => say(error.message));
  }

  function start() {
    window.brightdesk.onNotePageMessage((message) => {
      if (message.kind === "change") take(message);
      else if (message.kind === "link")
        openLink(message.pageId, message.address);
      else if (message.kind === "closed") forget(message.pageId);
    });
    window.addEventListener("blur", () => open.size && look());
    window.addEventListener("focus", drawNow);
  }

  window.BrightdeskNotesPageWindow = Object.freeze({ start, show });
})();
