"use strict";

// The few things a window with one page can do. It cannot read or write notebooks, files or settings.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("brightdeskNotePage", {
  onState: (show) =>
    ipcRenderer.on("note-page:state", (_event, state) => show(state)),
  ready: () => ipcRenderer.send("note-page:ready"),
  change: (change) =>
    ipcRenderer.send("note-page:change", {
      edition: Number(change?.edition),
      title: String(change?.title ?? ""),
      html: String(change?.html ?? ""),
    }),
  openLink: (address) => ipcRenderer.send("note-page:link", String(address)),
  keepOnTop: (on) => ipcRenderer.send("note-page:on-top", on === true),
});
