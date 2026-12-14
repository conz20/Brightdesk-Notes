
# Brightdesk Notes OneNote helper protocol v1

## Status

This is the v1 data contract used by the isolated Rust helper and Node-side client. The branch contains request validation, process isolation, timeout/cancellation, typed result validation and private attachment extraction. The helper and installer builds have not yet been compiler- or CI-verified. Do not treat this document as evidence that OneNote import is released or ready for customers.

## Process boundary

The Electron main process stages user-selected .one or .onetoc2 input into a private root, launches the fixed helper executable with that root as its working directory and shell disabled, writes one JSON request line to stdin, and reads one UTF-8 JSON response line from stdout. Stderr is bounded diagnostic text only. The main process owns and removes the staging/output directories after import completes or fails.

The helper must not use a shell, open network connections, modify original OneNote files, or read outside its current staging directory. It accepts only relative paths below the staging root.

## Request

The request is a single object with no unknown fields:

    {
      "protocolVersion": 1,
      "operation": "inspect-section",
      "inputPath": "Section.one"
    }

For a notebook, operation is inspect-notebook and inputPath is the selected .onetoc2 path relative to the staging root. Paths use forward slashes on all hosts. Absolute paths, drive prefixes, backslashes, empty components, dot/dotdot components, symlinks and non-regular files are rejected.

| Operation | Input | Result kind |
| --- | --- | --- |
| inspect-section | A staged .one file | section |
| inspect-notebook | A staged .onetoc2 file | notebook |

## Success response

    {
      "protocolVersion": 1,
      "status": "ok",
      "result": {
        "kind": "section",
        "title": "General",
        "entries": [
          {
            "kind": "section",
            "id": "3b0a4db5-6e70-46ce-bc06-1c01d2d2f7a1",
            "title": "General",
            "pages": [
              {
                "id": "page-guid",
                "title": "Welcome",
                "level": 0,
                "createdAt": "2026-12-01T10:00:00Z",
                "updatedAt": "2026-12-02T11:00:00Z",
                "author": null,
                "blocks": [
                  {
                    "kind": "paragraph",
                    "text": "A sample note.",
                    "alignment": "left",
                    "runs": [
                      {
                        "start": 0,
                        "end": 8,
                        "bold": true,
                        "italic": false,
                        "underline": false,
                        "strikethrough": false,
                        "superscript": false,
                        "subscript": false,
                        "link": null
                      }
                    ],
                    "tags": []
                  }
                ]
              }
            ]
          }
        ],
        "attachments": []
      },
      "warnings": []
    }

For inspect-notebook, result.kind is notebook; result.entries contains section and nested section-group entries in parser order. A section-group entry has kind sectionGroup, an id, a title and an entries array. A section entry has kind section, an id, a title and a pages array.

A direct section import returns the same section-entry representation in a top-level section result. The main process will place it into a newly created Brightdesk notebook after preview and confirmation.

## Page and block data

Page IDs are opaque source identifiers; they are not file paths. If an ID is absent or invalid, the main process generates a new Brightdesk ID and records the source identifier only as optional import metadata.

The level field preserves OneNote's page nesting level. The converter builds a parent tree in original parser order, rejects impossible jumps/cycles, and keeps out-of-range pages top-level with a warning rather than losing them.

Times are UTC RFC 3339 strings. Missing timestamps remain null; they must not be guessed.

Rich-text start/end offsets are UTF-16 code-unit offsets into text, because that is the index unit used by the parser's run metadata.

Links are untrusted strings exactly as stored in the source. The main-process converter allows only validated HTTPS, HTTP and mailto destinations, and never opens a link during import.

Table rows/cells retain reading order. Unsupported nested structures produce a warning and safe textual fallback. Tags carry their original visible label and action status where available. They do not create reminders or external tasks automatically.

Supported block kinds for the first converter pass:

| Block kind | Required fields | Notes |
| --- | --- | --- |
| paragraph | text, runs, tags | Rich text is converted into Brightdesk's safe rich-text markup. |
| table | rows | Each row is a list of cells; each cell contains bounded paragraph blocks. |
| image | attachmentId, altText | Bytes must also appear in attachments; otherwise create a visible missing-image warning. |
| embeddedFile | attachmentId, displayName | The source filename is untrusted metadata and is never used as a write path. |
| ink | bounded strokes with colour, width and absolute point pairs | Main-process validation applies page/stroke/point limits; the converter normalises the paths into the Notes ink canvas. Exact page positioning and some pen effects are approximate. |
| unknown | description | Must remain visible in the import report; never silently discard it. |

The helper never emits HTML. The main process builds an allow-listed markup tree from these typed records and passes it through the existing Notes sanitizer.

## Attachments

Attachment bytes are written lazily to the helper's fixed output folder __brightdesk_output/ inside the private staging root. The helper uses UUID-only disk names; it never writes using the original OneNote filename. Each manifest entry contains:

    {
      "id": "3b0a4db5-6e70-46ce-bc06-1c01d2d2f7a1",
      "kind": "image",
      "extension": "png",
      "fileName": "brightdesk-image-3b0a4db5-6e70-46ce-bc06-1c01d2d2f7a1.png",
      "displayName": "diagram.png",
      "sizeBytes": 12345,
      "relativePath": "__brightdesk_output/3b0a4db5-6e70-46ce-bc06-1c01d2d2f7a1.png"
    }

The helper enforces 10 MiB per item, 20 MiB total and 100 items per import. The Node main process independently validates UUIDs, kinds, extensions, generated relative paths, basenames, references and aggregate limits; it rejects symlinks/non-regular files and paths outside the private output folder, reads the bytes, checks raster-image signatures and computes SHA-256. The renderer rechecks byte counts/signatures and imports the bytes through the existing trusted local attachment store, then links the stored metadata to the corresponding page. The source filename is sanitised into a display/storage filename only after it has crossed the path boundary. No attachment bytes are placed in helper stdout or uploaded remotely.

The helper's JSON manifest does not include SHA-256 or raw bytes. After the Node main process reads each private output file, the in-memory IPC result is enriched with data and sha256 for typed conversion and local storage.

OneNote handwriting is returned as an `ink` block containing an array of strokes. Each stroke has a six-digit RGB `color`, a bounded numeric `width`, and 2–5,000 finite `points`, each represented as an `[x, y]` pair in parser ink coordinates. The helper caps a page at 500 strokes and 100,000 points, including nested ink groups. It adds each ink container's page-origin offset to the stroke's absolute path; nested offsets are not accumulated a second time. The Node boundary independently validates metadata, coordinate magnitudes and per-page budgets. The typed converter then normalises all strokes together into the existing Notes drawing area while preserving relative geometry and aspect ratio. Rich-text paragraphs with math inline objects add a page warning with code `inline_math_not_reconstructed`; the paragraph text is retained, but the helper does not guess a formula string or object positions that the parser does not expose.

If a payload is unavailable, invalid or over a limit, it is not added to the manifest. A detected size mismatch removes the partial file immediately; a fatal I/O/process failure causes the runtime cleanup path to remove the temporary staging root.

## Warnings

The warnings array preserves parser warnings and Brightdesk conversion warnings:

    {
      "scope": "page",
      "pageId": "page-guid",
      "pageTitle": "Welcome",
      "code": "unsupported_content",
      "message": "An embedded object could not be represented."
    }

Scope is notebook, section, page or attachment. Optional identifiers are metadata, never paths. Warning messages are limited to 2,000 characters and should not contain raw binary data or unbounded parser diagnostics. The Notes confirmation preview shows a bounded set of examples. After confirmation, recoverable warnings are also persisted as escaped text in an OneNote import report page within the imported notebook; each record includes scope, warning code and affected source page title/ID when available. The report displays at most 150 details, includes an omitted-count notice for additional warnings, and is capped at 2 MiB. The original content page remains selected. The report page is translated using the active bundled Notes language. If the 20,000-page notebook limit prevents adding the report, the import summary states that it was omitted.

## Error response

    {
      "protocolVersion": 1,
      "status": "error",
      "error": {
        "code": "invalid_one_file",
        "message": "The selected file is not a valid OneNote section."
      }
    }

Error messages are bounded and must not include absolute user filesystem paths or stack traces. The process exits non-zero for protocol failures, internal panics or fatal parse failures. Recoverable per-page or per-section problems should be returned as warnings where the parser allows it.

## Resource controls

- Node-side request validation and output caps remain authoritative at the process boundary.
- The helper rejects malformed/unknown JSON fields and enforces a bounded request size.
- Parsing runs in the child process with a fixed execution timeout. The main process can terminate the child.
- Notebook, section, page, outline, table, text-run, warning, attachment-count, per-attachment and total-output limits are enforced before serialisation or writing.
- If the total result exceeds the response cap, the helper returns a bounded error rather than a partial JSON response.
- .onepkg is not accepted by protocol v1.

## Implementation gates

1. [x] Define the process boundary and operation names.
2. [x] Implement Node-side request/response validation, operation-matched result types, no-shell launch, path checks, output limits, timeout and cancellation.
3. [x] Add the Rust helper request parser, .one/.onetoc2 parser calls and typed result serializer (source implementation; compilation pending).
4. [x] Pin onenote_parser = 2.1.1 and include MPL-2.0 licence text and parser-specific notices (Cargo.lock and distribution-source checks pending).
5. [x] Add typed notebook/section/page/block conversion and bounded image/embedded-file streaming into private staging output (Rust compilation and fixture coverage pending).
6. [x] Validate helper envelopes and typed attachment references in the Node process, verify staged paths/bytes/signatures, compute SHA-256 and import into the existing trusted local store (full native test run pending).
7. [ ] Add/execute real .one and .onetoc2 fixtures, malformed-input tests, and Windows/macOS/Linux packaging and acceptance.

**Current state:** the Rust source streams supported raster images and embedded files from the parser's lazy readers into generated files beneath the private staging root and emits bounded ink stroke arrays from OneNote's ink containers. The Node process validates attachment metadata/references, rejects unsafe paths and symlinks, checks sizes and raster signatures, computes SHA-256 and enriches the in-memory response with bytes; it also validates ink colours, widths, coordinates and page budgets. The typed converter maps file/image records to safe page attachments and normalises ink into the existing editable Notes stroke model. The Notes UI saves attachments into the trusted store with rollback and renders imported strokes through the existing ink canvas. Exact OneNote page placement and some pen effects are approximate. Table cells are plain text in reading order and nested structures are flattened with warnings. Cargo.lock, Rust compilation/format/Clippy, exact-head Actions results, real fixture coverage and native installer acceptance remain pending. No OneNote import is available to customers.
