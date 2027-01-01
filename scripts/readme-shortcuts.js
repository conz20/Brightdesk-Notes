"use strict";

// Writes the keyboard shortcuts in the README from the list the product itself uses.
// After changing a shortcut, run: node scripts/readme-shortcuts.js

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const source = path.join(root, "src");
const readmePath = path.join(root, "README.md");
const { COMMON, parse } = require("../src/frame/shortcuts");

const listFile = fs
  .readdirSync(source)
  .find((name) => name.endsWith("-shortcuts.js"));
const { groups } = require(path.join(source, listFile));
// Every window has File; only some have ribbon tabs beside it.
const hasTabs = /\bopenTab\b/.test(
  fs.readFileSync(path.join(source, listFile), "utf8"),
);

const ARROWS = {
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
};
const PC_KEYS = {
  ...ARROWS,
  PageUp: "Page Up",
  PageDown: "Page Down",
  Escape: "Esc",
};
// Apple keyboards have no keys with these names, so they are typed with Fn.
const MAC_KEYS = {
  ...ARROWS,
  PageUp: "Fn+Up",
  PageDown: "Fn+Down",
  Home: "Fn+Left",
  End: "Fn+Right",
  Delete: "Fn+Delete",
  Backspace: "Delete",
  Enter: "Return",
  Escape: "Esc",
};
// macOS uses these itself: Spotlight, Finder search, the Dock, screenshots, the next window, the desktop and the next keyboard language.
const MAC_TAKEN = new Set([
  "Mod+Space",
  "Mod+Alt+Space",
  "Mod+Alt+D",
  "Mod+Shift+3",
  "Mod+Shift+4",
  "Mod+Shift+5",
  "Mod+`",
  "Mod+Shift+`",
  "F11",
  "Ctrl+Space",
]);

const plain = (text) => text.replace(/[\\`*_|<>#[\]]/g, "\\$&");
const isKey = (keys) => !/^(?:\[\]|---|```|1\.)$/.test(keys);

function forPc(keys) {
  if (!isKey(keys)) return plain(keys);
  const { mod, ctrl, shift, alt, key } = parse(keys);
  return plain(
    [
      (mod || ctrl) && "Ctrl",
      alt && "Alt",
      shift && "Shift",
      PC_KEYS[key] || key,
    ]
      .filter(Boolean)
      .join("+"),
  );
}

function forMac(keys) {
  if (!isKey(keys)) return plain(keys);
  const { mod, ctrl, shift, alt, key } = parse(keys);
  const name = MAC_KEYS[key] || (/^F\d+$/.test(key) ? `Fn+${key}` : key);
  return (
    plain(
      [ctrl && "Ctrl", mod && "Cmd", alt && "Option", shift && "Shift", name]
        .filter(Boolean)
        .join("+"),
    ) + (MAC_TAKEN.has(keys) ? " \\*" : "")
  );
}

function section() {
  const line = (does, mac, pc) => `| ${does} | ${mac} | ${pc} | ${pc} |`;
  const lines = [...groups, { name: "Everywhere", entries: COMMON }].flatMap(
    ({ name, entries }) => [
      line(`**${plain(name)}**`, "", ""),
      ...entries.map(({ keys, does }) =>
        line(
          plain(does),
          [keys].flat().map(forMac).join(" or "),
          [keys].flat().map(forPc).join(" or "),
        ),
      ),
    ],
  );
  lines.push(
    hasTabs
      ? line("Open a tab", "No shortcut", "Alt and the letter of the tab")
      : line("Open File", "No shortcut", "Alt+F"),
  );
  return [
    "## Keyboard shortcuts",
    "",
    "Press F1 (Fn+F1 on a Mac) to see this list while you work.",
    "",
    "| What it does | Mac | Windows | Linux |",
    "| --- | --- | --- | --- |",
    ...lines,
    "",
    ...(lines.some((text) => text.includes("\\* |") || text.includes("\\* or"))
      ? [
          "\\* macOS normally uses these keys itself. To use them here, turn off the macOS one in System Settings > Keyboard > Keyboard Shortcuts.",
          "",
        ]
      : []),
    "Some Linux desktops also keep a few Alt and Ctrl+Alt keys for themselves. You can change those in the settings of the desktop.",
    "",
  ].join("\n");
}

// The section ends where the next heading starts.
const FOUND = /^## Keyboard shortcuts\n[\s\S]*?(?=^## )/m;

if (require.main === module) {
  const readme = fs.readFileSync(readmePath, "utf8");
  const made = `${section()}\n`;
  const next = FOUND.test(readme)
    ? readme.replace(FOUND, () => made)
    : readme.replace(
        /^## (?:Current first-use workflows|Notes workspace and interoperability)$/m,
        (heading) => `${made}${heading}`,
      );
  if (!next.includes(made))
    throw new Error(
      "There is no place in the README for the keyboard shortcuts.",
    );
  fs.writeFileSync(readmePath, next);
}

module.exports = { FOUND, forMac, forPc, readmePath, section };
