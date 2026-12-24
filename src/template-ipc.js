"use strict";

/*
 * The window asks for these through the preload bridge. The window never names a file path: it can only ask
 * to choose a file, and then refer to imported templates by their id.
 */

const path = require("node:path");
const { createTemplateLibrary } = require("./template-library");
const { acceptedExtensions } = require("./template-import-safety");

// Template websites opened in the person's own web browser. Brightdesk itself downloads nothing from them.
const TEMPLATE_SITES = Object.freeze({
  word: "https://create.microsoft.com/en-us/word-templates",
  sheet: "https://create.microsoft.com/en-us/excel-templates",
  slides: "https://create.microsoft.com/en-us/powerpoint-templates",
});

// What the window may see about a template: no file paths.
function shown(info) {
  return {
    id: info.id,
    name: info.name,
    family: info.family,
    originalFileName: info.originalFileName,
    importedAt: info.importedAt,
    checks: { ...info.checks },
    notes: (info.notes || []).map((item) => ({
      code: item.code,
      message: item.message,
    })),
  };
}

function registerTemplateHandlers({
  ipcMain,
  dialog,
  shell,
  userData,
  families,
  isMainSender,
  getWindow,
  open,
  preview,
  library,
}) {
  // The folder is found when first needed, after the product has chosen its user-data folder.
  let made = library || null;
  const keep = () =>
    (made ||= createTemplateLibrary({
      root: path.join(typeof userData === "function" ? userData() : userData, "Templates"),
      families,
    }));
  const guard = (event) => {
    if (!isMainSender(event)) throw new Error("Invalid sender.");
  };
  const idOf = (value) => {
    if (typeof value !== "string" || value.length > 64)
      throw new Error("This template could not be found.");
    return value;
  };

  ipcMain.handle("templates:list", async (event) => {
    guard(event);
    return (await keep().list()).map(shown);
  });

  ipcMain.handle("templates:import", async (event) => {
    guard(event);
    const extensions = acceptedExtensions(families);
    const result = await dialog.showOpenDialog(getWindow(), {
      title: "Import a template",
      properties: ["openFile"],
      filters: [{ name: "Templates", extensions }],
    });
    if (result.canceled || !result.filePaths[0]) return { canceled: true };
    const imported = await keep().importFile(result.filePaths[0]);
    return imported.ok
      ? { ok: true, template: shown(imported.template) }
      : {
          ok: false,
          reason: imported.reason,
          message: imported.message,
          quarantined: Boolean(imported.quarantined),
        };
  });

  ipcMain.handle("templates:open", async (event, id) => {
    guard(event);
    const { info, file } = await keep().find(idOf(id));
    const opened = await open(file);
    // It opens as new, unsaved work named after the template; the kept copy is never written to.
    return opened && typeof opened === "object"
      ? { ...opened, title: info.name, fromTemplate: info.id }
      : opened;
  });

  ipcMain.handle("templates:preview", async (event, id) => {
    guard(event);
    const { file } = await keep().find(idOf(id));
    return preview(file);
  });

  ipcMain.handle("templates:rename", async (event, id, name) => {
    guard(event);
    if (typeof name !== "string") throw new Error("Give the template a name.");
    return shown(await keep().rename(idOf(id), name));
  });

  ipcMain.handle("templates:remove", async (event, id) => {
    guard(event);
    return keep().remove(idOf(id));
  });

  ipcMain.handle("templates:find-online", async (event) => {
    guard(event);
    await shell.openExternal(TEMPLATE_SITES[families[0]]);
    return true;
  });

  return { library: keep };
}

module.exports = { registerTemplateHandlers, TEMPLATE_SITES };
