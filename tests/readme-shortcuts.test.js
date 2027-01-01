"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { matches } = require("../src/frame/shortcuts");
const {
  FOUND,
  forMac,
  forPc,
  readmePath,
  section,
} = require("../scripts/readme-shortcuts");

test("the README lists the shortcuts the product really uses, for Mac, Windows and Linux", () => {
  const written = fs
    .readFileSync(readmePath, "utf8")
    .replaceAll("\r\n", "\n")
    .match(FOUND)?.[0];
  assert.equal(
    written,
    `${section()}\n`,
    "Run: node scripts/readme-shortcuts.js",
  );
});

test("the keys are named as they are on each keyboard", () => {
  assert.equal(forMac("Mod+Alt+1"), "Cmd+Option+1");
  assert.equal(forPc("Mod+Alt+1"), "Ctrl+Alt+1");
  assert.equal(forMac("Mod+Home"), "Cmd+Fn+Left");
  assert.equal(forPc("Mod+Home"), "Ctrl+Home");
  assert.equal(forMac("Mod+Space"), "Cmd+Space \\*");
  assert.equal(forPc("Mod+Space"), "Ctrl+Space");
});

test("Command works on a Mac, and Ctrl on Windows and Linux", () => {
  const press = (held) => ({
    key: "s",
    code: "KeyS",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...held,
  });
  assert.equal(matches(press({ metaKey: true }), "Mod+S", true), true);
  assert.equal(matches(press({ ctrlKey: true }), "Mod+S", true), false);
  assert.equal(matches(press({ ctrlKey: true }), "Mod+S", false), true);
  assert.equal(matches(press({ metaKey: true }), "Mod+S", false), false);
});
