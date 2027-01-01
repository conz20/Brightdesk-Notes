"use strict";

// A small formatting bar appears just above text selected with the mouse, as in Word, PowerPoint and OneNote.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mini = require("../src/frame/mini-toolbar");

const src = path.join(__dirname, "..", "src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8");
const screen = { width: 1440, height: 900 };
const bar = { width: 300, height: 38 };

test("the bar sits centred just above the selection", () => {
  assert.deepEqual(
    mini.placeBar(
      { left: 600, top: 400, width: 80, height: 20 },
      bar,
      screen,
      170,
    ),
    { left: 490, top: 354, below: false },
  );
});

test("the bar never covers the ribbon: without room above it goes below the selection", () => {
  assert.deepEqual(
    mini.placeBar(
      { left: 600, top: 190, width: 80, height: 20 },
      bar,
      screen,
      170,
    ),
    { left: 490, top: 218, below: true },
  );
});

test("the bar stays inside the window at every edge", () => {
  assert.equal(
    mini.placeBar({ left: 2, top: 400, width: 20, height: 20 }, bar, screen, 0)
      .left,
    8,
  );
  assert.equal(
    mini.placeBar(
      { left: 1420, top: 400, width: 18, height: 20 },
      bar,
      screen,
      0,
    ).left,
    1440 - 300 - 8,
  );
  const low = mini.placeBar(
    { left: 600, top: 880, width: 40, height: 18 },
    bar,
    screen,
    870,
  );
  assert.ok(
    low.top + bar.height <= screen.height - 8,
    `bottom ${low.top + bar.height}`,
  );
});

test("it goes away with the selection, on typing, scrolling, a click elsewhere, resizing or leaving the window", () => {
  const source = read("frame/mini-toolbar.js").replace(/"/g, "'");
  for (const happening of [
    "selectionchange",
    "pointerdown",
    "keydown",
    "scroll",
  ])
    assert.match(
      source,
      new RegExp(`addEventListener\\(\\s*'${happening}'`),
      happening,
    );
  assert.match(source, /addEventListener\('resize', hide\)/);
  assert.match(source, /addEventListener\('blur', hide\)/);
  // A menu opened from the bar keeps it showing.
  assert.match(source, /if \(menuOpen\(\)\) return;/);
});

test("the window loads the bar after the frame, and a product fills it with its ribbon commands", () => {
  const page = read("index.html");
  assert.ok(
    page.indexOf('src="frame/mini-toolbar.js"') >
      page.indexOf('src="frame/frame-window.js"'),
  );
  assert.ok(
    page.indexOf('href="frame/mini-toolbar.css"') >
      page.indexOf('href="frame/frame-window.css"'),
  );
  const users = fs.readdirSync(src).filter(
    (file) =>
      // The files that start a bar; the right-click menu only shows one already started.
      file.endsWith(".js") &&
      /BrightdeskMiniToolbar[\s\S]*\.start\(/.test(read(file)),
  );
  assert.ok(users.length > 0, "a product window starts the bar");
  for (const file of users)
    assert.match(
      read(file),
      /BrightdeskMiniToolbar[\s\S]*\.start\(\{[\s\S]*fill:/,
      file,
    );
});

test("the bar has a translated name in every language", () => {
  const folder = path.join(src, "window-words");
  for (const name of fs
    .readdirSync(folder)
    .filter((file) => file.endsWith(".json") && !file.startsWith("en-"))) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"));
    assert.ok(
      words[mini.LABEL] && words[mini.LABEL] !== mini.LABEL,
      `${name} lacks the bar's name`,
    );
  }
  assert.match(read("frame/mini-toolbar.js"), /words\?\.show\?\.\(bar\)/);
});

test("the bar uses the window colours, fades in gently, and keeps still for people who prefer less motion", () => {
  const look = read("frame/mini-toolbar.css");
  assert.match(
    look,
    /html\.bd-window \.bd-mini-toolbar \{[^}]*background: var\(--bd-ribbon\)/,
  );
  assert.match(
    look,
    /@starting-style \{\s*html\.bd-window \.bd-mini-toolbar \{ opacity: 0;/,
  );
  assert.match(
    look,
    /prefers-reduced-motion: reduce\) \{ html\.bd-window \.bd-mini-toolbar \{ transition: none; \}/,
  );
});
