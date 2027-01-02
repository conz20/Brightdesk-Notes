// Runs Brightdesk Notes with a notebook in it and opens files through its real Open command.
// Started by tests/open-keeps-notebooks.e2e.test.js; it writes what it saw to BRIGHTDESK_OPEN_RESULT.
"use strict";

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_OPEN_PROFILE;
const files = process.env.BRIGHTDESK_OPEN_FILES;
const resultFile = process.env.BRIGHTDESK_OPEN_RESULT;
app.setPath("userData", profile);
app.setAppPath(root);
const terms = fs.readFileSync(
  path.join(root, "TERMS_AND_CONDITIONS.txt"),
  "utf8",
);
fs.writeFileSync(
  path.join(profile, "terms-acceptance.json"),
  JSON.stringify({
    accepted: true,
    termsSha256: crypto.createHash("sha256").update(terms).digest("hex"),
  }),
);
let chosen = "";
dialog.showMessageBox = async () => ({ response: 1 });
dialog.showOpenDialog = async () => ({
  canceled: false,
  filePaths: [path.join(files, chosen)],
});
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

const LOOK = `(() => {
  const kept = localStorage.getItem('brightdesk-docs-v3') || '';
  const pages = state.docs.notes.notebooks.flatMap(book => book.sections.flatMap(section => section.pages.map(page => page.title)));
  return { books: state.docs.notes.notebooks.map(book => book.title), pages, kept: kept.includes('My notebook 7731'), said: window.said.splice(0), backups: document.querySelectorAll('#notes-backup-list .notes-backup').length };
})()`;

async function work(window) {
  const run = (code) => window.webContents.executeJavaScript(code, true);
  const backups = path.join(profile, "notes-backups");
  const inBackups = () =>
    fs.existsSync(backups) && fs.statSync(backups).isDirectory()
      ? fs
          .readdirSync(backups)
          .filter((name) =>
            fs.existsSync(path.join(backups, name, "notebooks.json")),
          )
          .filter((name) =>
            fs
              .readFileSync(path.join(backups, name, "notebooks.json"), "utf8")
              .includes("Written a minute ago 5512"),
          ).length
      : 0;
  const open = async (name) => {
    chosen = name;
    await run("document.getElementById('open-button').click(); 1");
    await wait(2500);
    return { ...(await run(LOOK)), rescued: inBackups() };
  };

  const end = Date.now() + 30000;
  while (
    !(await run(
      "Boolean(window.BrightdeskFrame?.isStarted() && document.getElementById('notes-backup-list') && localStorage.length > 2)",
    )) &&
    Date.now() < end
  )
    await wait(300);
  // The backup of the day is made first, so it cannot hold the words written after it.
  await wait(10000);
  await run(`(() => {
    window.said = [];
    window.alert = words => void window.said.push(words);
    const book = state.docs.notes.notebooks[0];
    book.title = 'My notebook 7731';
    book.sections[0].pages[0].title = 'Written a minute ago 5512';
    storeDocuments();
    renderNotesWorkspace();
    return 1;
  })()`);
  const result = { before: { ...(await run(LOOK)), rescued: inBackups() } };
  result.text = await open("shopping.txt");
  result.markdown = await open("plans.md");
  result.otherProduct = await open("plan.bdesk");
  result.broken = await open("broken.bdesk");

  // A file stands where the backups go, so no backup can be made.
  fs.renameSync(backups, `${backups}-aside`);
  fs.writeFileSync(backups, "in the way");
  result.noBackup = await open("project.bdesk");
  fs.rmSync(backups);
  fs.renameSync(`${backups}-aside`, backups);

  result.project = await open("project.bdesk");
  fs.writeFileSync(resultFile, JSON.stringify(result));
}

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () =>
    work(window)
      .catch((error) =>
        fs.writeFileSync(
          resultFile,
          JSON.stringify({ error: String(error?.stack || error) }),
        ),
      )
      .finally(() => app.exit(0)),
  );
});
require(path.join(root, "src", "main.js"));
