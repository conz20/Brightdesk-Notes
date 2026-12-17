"use strict";

// Runs beside the page and looks at the saved work in this program's own storage. When a person has
// changed something, it reports the title. Only titles and ids leave this file.
const CHECK_INTERVAL_MS = 1500;
const DOCUMENTS = "brightdesk-docs-v3";

const one = (id, title, value) => [{ id, title, value }];
const many = (items, title) =>
  (Array.isArray(items) ? items : [])
    .filter((item) => typeof item?.id === "string")
    .map((item) => ({ id: item.id, title: title(item), value: item }));

// Where each program keeps its work, and which pieces of work it holds.
const SOURCES = {
  pages: [DOCUMENTS, ({ pages }) => pages && one("pages", pages.title, pages)],
  sheets: [
    DOCUMENTS,
    ({ sheets }) => sheets && one("sheets", sheets.title, sheets),
  ],
  // Which slide is selected is not a change to the work.
  slides: [
    DOCUMENTS,
    ({ slides }) =>
      slides && one("slides", slides.title, { ...slides, current: null }),
  ],
  notes: [
    DOCUMENTS,
    ({ notes }) =>
      notes &&
      many(
        (notes.workspace?.notebooks || notes.notebooks || []).flatMap(
          (notebook) =>
            (notebook.sections || []).flatMap((section) => section.pages || []),
        ),
        (page) => page.title,
      ),
  ],
  todo: [DOCUMENTS, ({ todo }) => todo && one("todo", todo.title, todo)],
  lists: [
    DOCUMENTS,
    ({ lists }) =>
      lists && many(lists.lists, (list) => list.name || list.title),
  ],
  forms: ["brightdesk-forms-v1", (forms) => many(forms, (form) => form.title)],
  planner: [
    "brightdesk-planner-v1",
    (plans) => many(plans, (plan) => plan.title),
  ],
  database: [
    "brightdesk-database-v1",
    (database) => one("database", database.name, database),
  ],
  loop: [
    "brightdesk-workspaces-v1",
    (workspaces) =>
      Array.isArray(workspaces)
        ? many(
            workspaces.flatMap((workspace) => workspace.pages || []),
            (page) => page.title,
          )
        : null,
  ],
};

// Returns null while there is nothing readable, so that a list is never emptied by mistake.
function readWork(appId, saved) {
  if (!saved) return null;
  const items = SOURCES[appId][1](JSON.parse(saved));
  return (
    items &&
    items.map(({ id, title, value }) => ({
      id,
      title: String(title || "Untitled"),
      content: JSON.stringify(value),
    }))
  );
}

function createWorkWatcher({ appId, readSaved, report }) {
  let saved = null;
  let known = null;
  const ids = () => [...known.keys()];
  const remember = (items) => {
    known = new Map(items.map((item) => [item.id, item.content]));
  };
  return {
    // What exists when the person starts is not new work.
    begin() {
      if (known) return;
      saved = readSaved();
      remember(readWork(appId, saved) || []);
      if (known.size) report({ changed: [], ids: ids() });
    },
    check() {
      if (!known) return;
      const current = readSaved();
      if (current === saved) return;
      saved = current;
      const items = readWork(appId, current);
      if (!items) return;
      const changed = items.filter(
        (item) => known.get(item.id) !== item.content,
      );
      const removed =
        known.size + changed.length > 0 &&
        ids().some((id) => !items.some((item) => item.id === id));
      remember(items);
      if (changed.length || removed)
        report({
          changed: changed.map(({ id, title }) => ({ id, title })),
          ids: ids(),
        });
    },
  };
}

if (typeof process === "object" && process.type === "renderer") {
  const { ipcRenderer } = require("electron");
  const prefix = "--brightdesk-app=";
  const appId = process.argv
    .find((argument) => argument.startsWith(prefix))
    ?.slice(prefix.length);
  if (Object.hasOwn(SOURCES, appId || "")) {
    const watcher = createWorkWatcher({
      appId,
      readSaved: () => localStorage.getItem(SOURCES[appId][0]),
      report: (message) => ipcRenderer.send("recent-work:changed", message),
    });
    const quietly = (run) => () => {
      try {
        run();
      } catch (error) {
        console.warn("Recent work could not be noted.", error);
      }
    };
    for (const type of ["pointerdown", "keydown", "drop"]) {
      window.addEventListener(type, quietly(watcher.begin), { capture: true });
    }
    setInterval(quietly(watcher.check), CHECK_INTERVAL_MS);
    window.addEventListener("pagehide", quietly(watcher.check));
  }
} else {
  module.exports = { createWorkWatcher, readWork };
}
