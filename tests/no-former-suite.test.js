"use strict";

// Brightdesk Notes is a product of its own. The former Suite's welcome page, product list and product centre are gone.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("the page of Brightdesk Notes holds nothing of the former Suite", () => {
  const page = read("index.html");
  for (const part of [
    "Make room for your ideas",
    "YOUR PRODUCTS",
    "BRIGHTDESK PRODUCT CENTRE",
    'id="welcome"',
    'id="app-manager"',
    'id="manage-apps"',
    "data-app=",
  ])
    assert.ok(!page.includes(part), `the page still has ${part}`);
});

test("saved settings that cannot be read open the product, never a product centre", () => {
  const app = read("app.js");
  assert.ok(!app.includes("'manager'"));
  assert.match(
    app,
    /settings could not be read\.', error\);[^\n]*state\.app = launchAppId; state\.view = 'workspace';/,
  );
});

test("every part of the page that the program asks for by name is there", () => {
  const page = read("index.html");
  const missing = [...read("app.js").matchAll(/^\$\('([\w-]+)'\)/gm)]
    .map((found) => found[1])
    .filter((id) => !page.includes(`id="${id}"`));
  assert.deepEqual(missing, []);
});
