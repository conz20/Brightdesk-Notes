"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { sheetPreview } = require("../src/template-preview");

test("a spreadsheet template is drawn as its first sheet with letters, numbers and colours", () => {
  const { html, importWarnings } = sheetPreview({
    worksheets: [
      {
        id: "sheet-1",
        cells: [
          ["Budget", "Amount"],
          ["Rent", { formula: "A1", result: 1200 }],
        ],
        styles: { A1: { bold: true, fill: "#1F4E79", color: "#FFFFFF" } },
      },
    ],
    activeWorksheetId: "sheet-1",
    warnings: ["1 picture was left out."],
  });
  assert.match(html, /<th>A<\/th><th>B<\/th>/);
  assert.match(
    html,
    /<th>1<\/th><td style="font-weight:700;background:#1F4E79;color:#FFFFFF">Budget<\/td>/,
  );
  assert.match(html, /<td>1200<\/td>/);
  assert.deepEqual(importWarnings, ["1 picture was left out."]);
});

test("words from the file are shown as words, never as markup, and bad colours are ignored", () => {
  const { html } = sheetPreview({
    cells: [["<img src=x onerror=alert(1)>", '"><script>x</script>']],
    styles: { A1: { fill: "red;background:url(https://x)" } },
  });
  assert.doesNotMatch(html, /<img|<script|onerror=alert\(1\)>|url\(/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});
