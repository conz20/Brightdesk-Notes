// The menu of a right click in a text box: corrections for a wrong word, then Cut, Copy and Paste.
// The spelling checker marks the words itself. The names of the choices are translated by window-words.js.
(function attachSpellingMenu() {
  if (!window.brightdesk?.onSpellingMenu) return;
  let pressed = false;
  addEventListener(
    "pointerdown",
    () => {
      pressed = true;
    },
    true,
  );
  for (const type of ["pointerup", "pointercancel"])
    addEventListener(
      type,
      () => {
        pressed = false;
      },
      true,
    );

  function choice(caption, act) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = caption;
    // The text box keeps the cursor, so the choice works on the word that was clicked.
    button.addEventListener("pointerdown", (event) => event.preventDefault());
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      button.closest(".bd-menu").hidePopover();
      act();
    });
    return button;
  }

  function show({ x, y, fixes }) {
    document.querySelector(".bd-spelling-menu")?.remove();
    const menu = document.createElement("div");
    menu.className = "bd-menu bd-spelling-menu";
    menu.popover = "auto";
    for (const word of fixes) {
      const button = choice(word, () =>
        window.brightdesk.useSpellingMenu({ word }),
      );
      button.dataset.ownWords = "";
      button.style.fontWeight = "600";
      menu.append(button);
    }
    for (const [caption, action] of [
      ["Cut", "cut"],
      ["Copy", "copy"],
      ["Paste", "paste"],
    ])
      menu.append(
        choice(caption, () => window.brightdesk.useSpellingMenu({ action })),
      );
    menu.addEventListener("toggle", (event) => {
      if (event.newState === "closed") menu.remove();
    });
    // Nothing outside an open dialog can be clicked, so the menu goes inside it.
    (document.activeElement?.closest("dialog") || document.body).append(menu);
    menu.showPopover();
    menu.style.left = `${Math.max(6, Math.min(x, innerWidth - menu.offsetWidth - 6))}px`;
    menu.style.top = `${Math.max(6, Math.min(y + 4, innerHeight - menu.offsetHeight - 6))}px`;
    // The formatting bar of the page or slide shows above the menu, as Word, PowerPoint and OneNote show it.
    if (!menu.closest("dialog")) window.BrightdeskMiniToolbar?.showAt({ x, y });
  }

  // On macOS and Linux this comes while the button is still down. Letting go would close the menu again.
  window.brightdesk.onSpellingMenu((place) => {
    if (pressed)
      addEventListener("pointerup", () => setTimeout(() => show(place)), {
        once: true,
        capture: true,
      });
    else show(place);
  });
})();
