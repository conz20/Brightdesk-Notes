// A window with one page. What is typed here goes to the main window straight away, which saves it.
(() => {
  "use strict";

  const bridge = window.brightdeskNotePage;
  const title = document.getElementById("note-page-title");
  const editor = document.getElementById("note-page-editor");
  const tools = document.querySelector(".note-page-tools");
  let state = null;

  // Pasted formatting: only these, and nothing of them except where a link goes. The main window cleans it once more.
  const KEPT = new Set(
    "P,DIV,H1,H2,H3,H4,H5,H6,STRONG,B,EM,I,U,S,DEL,CODE,PRE,SUB,SUP,UL,OL,LI,BLOCKQUOTE,BR,SPAN,TABLE,THEAD,TBODY,TFOOT,TR,TD,TH,HR,A".split(
      ",",
    ),
  );
  const DROPPED = new Set(
    "SCRIPT,STYLE,IFRAME,OBJECT,EMBED,SVG,MATH,TEMPLATE,NOSCRIPT,FORM,INPUT,BUTTON,VIDEO,AUDIO,SOURCE,META,LINK,TITLE,IMG".split(
      ",",
    ),
  );
  function clean(html) {
    const { body } = new DOMParser().parseFromString(html, "text/html");
    for (const element of [...body.querySelectorAll("*")].reverse()) {
      const name = element.tagName.toUpperCase();
      const address = name === "A" ? element.getAttribute("href") : null;
      if (DROPPED.has(name)) element.remove();
      else if (
        !KEPT.has(name) ||
        (name === "A" && !/^(?:https?|mailto):/i.test(address || ""))
      )
        element.replaceWith(...element.childNodes);
      else {
        [...element.attributes].forEach((attribute) =>
          element.removeAttribute(attribute.name),
        );
        if (address) element.setAttribute("href", address);
      }
    }
    return body.innerHTML;
  }

  function send() {
    if (!state || state.locked) return;
    const copy = editor.cloneNode(true);
    copy
      .querySelectorAll('[data-notes-diagram-render="1"]')
      .forEach((view) => view.remove());
    bridge.change({
      edition: state.edition,
      title: title.value,
      html: copy.innerHTML,
    });
  }

  const BUTTONS = [
    ["bold", "Bold", () => document.execCommand("bold"), "bold"],
    ["italic", "Italic", () => document.execCommand("italic"), "italic"],
    [
      "underline",
      "Underline",
      () => document.execCommand("underline"),
      "underline",
    ],
    null,
    [
      "bullets",
      "Bullets",
      () => document.execCommand("insertUnorderedList"),
      "insertUnorderedList",
    ],
    [
      'numbering',
      "Numbering",
      () => document.execCommand("insertOrderedList"),
      "insertOrderedList",
    ],
    null,
    ["undo", "Undo", () => document.execCommand("undo")],
    ["redo", "Redo", () => document.execCommand("redo")],
  ];

  function addButton(drawing, caption, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.caption = caption;
    // These three are letters, as in the main window.
    const letter = { bold: ['b', 'B'], italic: ['i', 'I'], underline: ['u', 'U'] }[drawing];
    if (letter) button.append(Object.assign(document.createElement(letter[0]), { textContent: letter[1] }));
    else button.append(window.BrightdeskFrameIcons.createIcon(drawing, 18));
    // The cursor stays in the page.
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", action);
    tools.append(button);
    return button;
  }

  const marks = [];
  for (const item of BUTTONS) {
    if (!item) {
      tools.append(document.createElement("i"));
      continue;
    }
    const [drawing, caption, action, command] = item;
    const button = addButton(drawing, caption, () => {
      editor.focus();
      action();
    });
    if (command) marks.push([button, command]);
  }
  const onTop = addButton("dock", "Keep on top", () => {
    const on = onTop.getAttribute("aria-pressed") !== "true";
    onTop.setAttribute("aria-pressed", String(on));
    bridge.keepOnTop(on);
  });
  onTop.setAttribute("aria-pressed", "false");

  function show(next) {
    const isNew = !state;
    state = next;
    document.documentElement.className = next.rootClass;
    document.documentElement.lang = next.lang;
    document.documentElement.dir = next.rootDirection;
    const name = (word) => next.words[word] || word;
    tools.querySelectorAll("button").forEach((button) => {
      button.title = name(button.dataset.caption);
      button.setAttribute("aria-label", button.title);
      button.disabled = next.locked && button !== onTop;
    });
    title.setAttribute("aria-label", name("Page title"));
    editor.setAttribute("aria-label", name("Notes editor"));
    if (title.value !== next.title) title.value = next.title;
    title.readOnly = next.locked;
    editor.className = next.editorClass;
    editor.style.cssText = next.editorStyle;
    editor.dir = next.direction;
    editor.dataset.backgroundPattern = next.pattern;
    editor.contentEditable = String(!next.locked);
    editor.innerHTML = next.html;
    if (isNew) {
      editor.focus();
      document.getSelection().selectAllChildren(editor);
      document.getSelection().collapseToEnd();
    }
  }

  editor.addEventListener("input", send);
  title.addEventListener("input", send);
  title.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    editor.focus();
  });
  editor.addEventListener("paste", (event) => {
    event.preventDefault();
    if (state?.locked) return;
    const html = clean(event.clipboardData.getData("text/html"));
    if (html.trim()) document.execCommand("insertHTML", false, html);
    else
      document.execCommand(
        "insertText",
        false,
        event.clipboardData.getData("text/plain"),
      );
  });
  // Files and pictures belong to a page through the main window.
  for (const type of ["dragover", "drop"])
    document.addEventListener(type, (event) => event.preventDefault());
  editor.addEventListener("click", (event) => {
    const link = event.target.closest?.("a[href]");
    if (!link) return;
    event.preventDefault();
    if (event.ctrlKey || event.metaKey || state?.locked)
      bridge.openLink(link.getAttribute("href"));
  });
  document.addEventListener("selectionchange", () => {
    for (const [button, command] of marks)
      button.setAttribute(
        "aria-pressed",
        String(document.queryCommandState(command)),
      );
  });

  bridge.onState(show);
  bridge.ready();
})();
