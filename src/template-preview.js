"use strict";

/*
 * Turns what a product's opener read from an imported template into a small HTML picture for the gallery.
 * The HTML is shown in a frame that runs nothing and fetches nothing; every word from the file is escaped here.
 */

const MAX_ROWS = 40;
const MAX_COLUMNS = 14;
const COLOUR = /^#[0-9a-f]{6}$/i;

const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

function columnLabel(number) {
  let label = "";
  for (let n = number; n > 0; n = Math.floor((n - 1) / 26))
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
  return label;
}

function cellText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("result" in value) return cellText(value.result);
    if ("text" in value) return cellText(value.text);
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return "";
  }
  return String(value);
}

function cellStyle(style) {
  if (!style || typeof style !== "object") return "";
  const rules = [];
  if (style.bold) rules.push("font-weight:700");
  if (style.italic) rules.push("font-style:italic");
  if (style.underline) rules.push("text-decoration:underline");
  if (COLOUR.test(style.fill || "")) rules.push(`background:${style.fill}`);
  if (COLOUR.test(style.color || "")) rules.push(`color:${style.color}`);
  if (["left", "center", "right"].includes(style.align))
    rules.push(`text-align:${style.align}`);
  if (
    Number.isFinite(style.fontSize) &&
    style.fontSize >= 6 &&
    style.fontSize <= 72
  )
    rules.push(`font-size:${style.fontSize}px`);
  return rules.join(";");
}

// A spreadsheet's first sheet as a grid with column letters and row numbers, like the top of a workbook.
function sheetPreview(opened) {
  const sheet =
    opened?.worksheets?.find((item) => item.id === opened.activeWorksheetId) ||
    opened?.worksheets?.[0] ||
    opened;
  const rows = Array.isArray(sheet?.cells)
    ? sheet.cells.slice(0, MAX_ROWS)
    : [];
  const width = Math.min(
    MAX_COLUMNS,
    Math.max(6, ...rows.map((row) => (Array.isArray(row) ? row.length : 0))),
  );
  const styles = sheet?.styles || {};
  const head = `<tr><th></th>${Array.from({ length: width }, (_, c) => `<th>${columnLabel(c + 1)}</th>`).join("")}</tr>`;
  const body = Array.from({ length: Math.max(rows.length, 20) }, (_, r) => {
    const row = Array.isArray(rows[r]) ? rows[r] : [];
    const cells = Array.from({ length: width }, (_, c) => {
      const style = cellStyle(styles[`${columnLabel(c + 1)}${r + 1}`]);
      return `<td${style ? ` style="${style}"` : ""}>${escape(cellText(row[c]))}</td>`;
    }).join("");
    return `<tr><th>${r + 1}</th>${cells}</tr>`;
  }).join("");
  const html = `<style>body{margin:0!important}table{border-collapse:collapse;font:13px Calibri,Carlito,'Segoe UI',sans-serif;table-layout:fixed}th{background:#f3f3f3;color:#555;font-weight:400;border:1px solid #d4d4d4;padding:2px 6px;min-width:28px}td{border:1px solid #e1e1e1;padding:2px 6px;min-width:72px;max-width:180px;height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style><table>${head}${body}</table>`;
  return {
    html,
    importWarnings: (opened?.warnings || opened?.importWarnings || []).filter(
      (text) => typeof text === "string",
    ),
  };
}

module.exports = { sheetPreview, escape };
