"use strict";

// Tells the person that saved work was damaged, and saves the damaged copy as a file if they want it.
const fs = require("node:fs/promises");

const SAVE = 0;
const CLOSE = 1;

async function tellDamagedWork({
  texts,
  productName,
  showMessageBox,
  showSaveDialog,
  words = {},
  writeFile = fs.writeFile,
}) {
  if (!Array.isArray(texts) || texts.some((text) => typeof text !== "string"))
    throw new Error("The damaged work must be text.");
  const say = (text) => (words[text] || text).replaceAll("{name}", productName);
  for (const text of texts) {
    let problem = "";
    for (;;) {
      const { response } = await showMessageBox({
        type: "warning",
        buttons: [say("Save the damaged copy as a file"), say("Close")],
        defaultId: SAVE,
        cancelId: CLOSE,
        noLink: true,
        title: productName,
        message: say("Some saved work in {name} was damaged"),
        detail:
          say(
            "{name} could not open it, so it has started without it. A copy of the damaged work is kept on this computer.",
          ) + problem,
      });
      if (response !== SAVE) break;
      const { canceled, filePath } = await showSaveDialog({
        title: productName,
        defaultPath: `${productName} damaged copy.txt`,
      });
      if (canceled || !filePath) continue;
      try {
        await writeFile(filePath, text, "utf8");
        break;
      } catch (error) {
        // Asked again, so another place can be chosen.
        problem = `\n\n${error.message}`;
      }
    }
  }
}

module.exports = { tellDamagedWork };
