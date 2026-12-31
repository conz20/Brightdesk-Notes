"use strict";

// The ribbon can be collapsed to its tabs and shown again, as in a desktop office program.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { next, isCommand, attach } = require("../src/frame/ribbon-display");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("the button, Ctrl+F1 and a double-clicked tab collapse the ribbon and show it again", () => {
  const shown = { hidden: false, peek: false };
  const hidden = next(shown, "toggle");
  assert.deepEqual(hidden, { hidden: true, peek: false });
  assert.deepEqual(next(hidden, "toggle"), shown);
  assert.deepEqual(next(shown, "tabDouble"), { hidden: true, peek: false });
  assert.deepEqual(next({ hidden: true, peek: true }, "tabDouble"), shown);
});

test("with only the tabs showing, a tab opens its commands for a moment", () => {
  const hidden = { hidden: true, peek: false };
  const open = next(hidden, "tabClick");
  assert.deepEqual(open, { hidden: true, peek: true });
  for (const event of ["command", "outside", "escape"])
    assert.deepEqual(next(open, event), hidden, event);
});

test("a shown ribbon is not changed by clicking a tab or the page", () => {
  const shown = { hidden: false, peek: false };
  for (const event of ["tabClick", "command", "outside", "escape", "other"])
    assert.deepEqual(next(shown, event), shown, event);
  assert.deepEqual(next(undefined, "tabClick"), shown);
});

test("buttons that open a menu or a folded group keep the opened ribbon showing", () => {
  const button = (attributes, disabled = false) => {
    const self = {
      disabled,
      hasAttribute: (name) => attributes.includes(name),
      closest: () => self,
    };
    return self;
  };
  assert.equal(isCommand(button([])), true);
  assert.equal(isCommand(button(["aria-haspopup"])), false);
  assert.equal(isCommand(button(["aria-expanded"])), false);
  assert.equal(isCommand(button([], true)), false);
  assert.equal(isCommand({ closest: () => null }), false);
  assert.equal(isCommand(null), false);
});

test("a window without a tab row, or with one command bar instead of a ribbon, is left alone", () => {
  const html = {};
  const toolbar = {};
  const row = {
    contains: (part) => part === toolbar,
    querySelector: () => null,
  };
  const tabs = { closest: () => row };
  const parts = { "ribbon-tabs": tabs, toolbar };
  const doc = { documentElement: html, getElementById: (id) => parts[id] };
  assert.equal(attach(doc, null), null, "command bar inside the tab row");
  assert.equal(
    attach({ documentElement: html, getElementById: () => null }, null),
    null,
  );
});

test("the choice is remembered, and Ctrl+F1 from the shortcuts is followed", () => {
  const source = read("frame/ribbon-display.js");
  assert.match(source, /store\.setItem\(STORE, String\(state\.hidden\)\)/);
  assert.match(source, /store\.getItem\(STORE\) === "true"/);
  assert.match(source, /attributeFilter: \["class"\]/);
  assert.match(source, /button\.title = `\$\{words\} \(Ctrl\+F1\)`;/);
  assert.match(source, /BrightdeskWindowWords\.show\(button\)/);
  // The window's translator watches the button, as it does the Share button beside it.
  assert.match(read("window-words.js"), /^ {4}'\.bd-ribbon-display',$/m);
});

test("the button's words are translated in every language", () => {
  const folder = path.join(__dirname, "..", "src", "window-words");
  const files = fs.readdirSync(folder).filter((name) => name.endsWith(".json") && !name.startsWith("en-"));
  assert.ok(files.length > 10);
  for (const name of files) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"));
    for (const english of ["Collapse the ribbon", "Always show the ribbon"]) {
      assert.ok(words[english], `${name} lacks "${english}"`);
      assert.notEqual(
        words[english],
        english,
        `${name} leaves "${english}" in English`,
      );
    }
  }
});

test("the window loads ribbon showing and hiding after the ribbon fit", () => {
  const page = read("index.html");
  assert.ok(
    page.indexOf('src="frame/ribbon-display.js"') >
      page.indexOf('src="frame/ribbon-fit.js"'),
  );
  assert.ok(page.indexOf('src="frame/ribbon-fit.js"') > 0);
  assert.ok(
    page.indexOf('href="frame/ribbon-display.css"') >
      page.indexOf('href="frame/ribbon-fit.css"'),
  );
});

test("a collapsed ribbon hides its commands, and an opened one floats over the page", () => {
  // The window is a column, so the floating ribbon is placed under the tab row or it would cover the tabs.
  assert.match(
    read("frame/ribbon-display.js"),
    /toolbar\.style\.top = state\.peek\s*\?\s*`\$\{row\.offsetTop \+ row\.offsetHeight\}px`\s*:\s*""/,
  );
  const style = read("frame/ribbon-display.css");
  assert.match(style, /bd-ribbon-hidden #toolbar \{ display: none; \}/);
  assert.match(
    style,
    /bd-ribbon-hidden\.bd-ribbon-peek #toolbar \{\s*position: absolute;[^}]*display: flex;/,
  );
});
