"use strict";

// To Do, Lists, Forms, Planner, Database and Workspace are products of their own. Brightdesk Notes used to carry
// hidden copies of their screens. They are gone, and this keeps them out.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = path.join(__dirname, "..", "src");
const page = fs.readFileSync(path.join(src, "index.html"), "utf8");
const app = fs.readFileSync(path.join(src, "app.js"), "utf8");
const others = ["todo", "lists", "forms", "planner", "database", "workspace-app"];

test("the page has no screen of another product", () => {
  for (const other of others)
    assert.ok(!page.includes(`id="${other}-wrap"`), `the page has ${other}`);
});

test("every script the page asks for is there", () => {
  for (const [, file] of page.matchAll(/<script[^>]* src="([^"]+)"/g))
    assert.ok(fs.existsSync(path.join(src, file)), `${file} is missing`);
});

test("the program does not reach for a screen that is gone", () => {
  for (const other of others)
    assert.ok(!app.includes(`$('${other}-`), `app.js still uses ${other}`);
  assert.doesNotMatch(
    app,
    /Brightdesk(?:TodoService|ListsService|FormsUI|PlannerUI|DatabaseUI|WorkspaceUI)\b/,
  );
});
