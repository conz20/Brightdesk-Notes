# Brightdesk Notes Markdown import and export

## Purpose

Brightdesk Notes can exchange an individual page with a local Markdown `.md` file. This is an import/export format, not a second live editing mode and not a change to the saved notebook schema. Pages continue to be stored locally as sanitised HTML in the existing versioned notebook model.

The feature requires no network connection, hosted service, external Markdown package or remote renderer.

## Import

Choose **Import Markdown page** in the notebook navigation and select a local `.md` file. Brightdesk Notes:

1. checks the file extension and enforces a 10 MB file-size limit;
2. decodes UTF-8 strictly and rejects malformed byte sequences;
3. parses a bounded Markdown subset locally (maximum 2,097,152 JavaScript characters);
4. converts raw HTML to visible escaped text and discards unsafe link destinations;
5. shows the filename and a short text preview before any new page is created;
6. checks edit permission for the active section, then creates a new page without replacing an existing page or notebook.

The importer does not fetch links, download images, execute HTML, or send file contents anywhere. Images in Markdown are represented as plain text such as `[image: description]`; the linked image file is not downloaded or attached.

## Export

Choose **Export Markdown** in the page actions to export the currently selected page. The native save dialog offers Markdown and plain-text extensions. Export includes the page's supported text structures, not the notebook tree, version history, attachments, access rules or other pages.

Validated Brightdesk diagram source is exported as a fenced `brightdesk-diagram` code block. The generated SVG preview is not exported. Equation content uses its accessible equation source label where available.

## Supported Markdown subset

| Content | Import | Export |
| --- | --- | --- |
| Headings (levels 1–6) and paragraphs | Yes | Yes |
| Bold, italic and strikethrough | Yes | Yes |
| Inline code and fenced code blocks | Yes | Yes |
| HTTP, HTTPS and mailto links | Safe destinations only | Safe destinations only |
| Ordered and unordered lists | Yes | Yes |
| Task list markers | Converted to visible ☐ / ☑ text | Visible task markers are retained as text |
| Blockquotes and horizontal rules | Yes | Yes |
| Simple pipe tables | Yes | Yes |
| Brightdesk diagram source | Valid `brightdesk-diagram` fences are parsed, validated and restored as editable diagram source; unsupported/invalid fences remain code | Exported as a fenced `brightdesk-diagram` code block; generated SVG is excluded |
| Raw HTML | Escaped and shown as text | Not generated |
| Images, embedded media and file attachments | Not downloaded or embedded | Not embedded; manage attachments separately |
| Footnotes, nested tables, complex list nesting and full GFM extensions | Not guaranteed | Not guaranteed |

## Security and data boundaries

- The importer creates only the fixed HTML structures produced by the local parser. The result is passed through the existing Notes HTML sanitiser before saving.
- Links are limited to HTTP, HTTPS and mailto. JavaScript, data, file and other schemes are not retained as active links.
- Markdown input is bounded by source length and file size. Oversized input is rejected before page creation.
- Valid `brightdesk-diagram` fences are converted to the Notes diagram source element only after the local diagram parser accepts the source. Unsupported or invalid diagram fences remain ordinary code blocks.
- Import is preview-first. Cancelling the confirmation does not create a page.
- Existing notebooks, pages, attachments and local permissions are not replaced by the imported page.
- Export reads the current saved page content and writes only the selected Markdown/text file through the existing native save dialog.

## Deliberate limitations

Brightdesk Notes does not yet offer a per-page Markdown storage format, live Markdown source editor, full CommonMark/GFM conformance, remote image embedding, Markdown attachment bundling, multi-page notebook-to-Markdown export or a Markdown-to-notebook package format. The internal notebook model remains HTML-based to avoid a risky storage migration and preserve existing customer notes.

The committed converter and Notes UI regression tests are focused checks. Full repository `npm test`, native Windows/macOS/Linux file-dialog acceptance, screen-reader review, and detailed round-trip acceptance on real-world Markdown files remain required before release.
