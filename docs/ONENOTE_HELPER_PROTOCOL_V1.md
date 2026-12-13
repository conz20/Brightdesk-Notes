
# Brightdesk Notes OneNote helper protocol v1

## Status

This is the target data contract for the isolated Rust helper and Node-side client. The Node-side client currently implements request validation, process isolation, timeout/cancellation and bounded JSON-envelope checks. The Rust executable and full result-data validation are not implemented yet. Do not treat this document as evidence that OneNote import works.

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
| ink | attachmentId or recognizedText | If vector conversion is unsupported, retain safe recognized text and report skipped ink. |
| unknown | description | Must remain visible in the import report; never silently discard it. |

The helper never emits HTML. The main process builds an allow-listed markup tree from these typed records and passes it through the existing Notes sanitizer.

## Attachments

Attachment bytes are written under the helper's fixed output folder __brightdesk_output/ inside the private staging root. Names are generated UUID-based identifiers with a validated extension, not names taken from OneNote metadata. The helper response lists:

    {
      "id": "generated-opaque-id",
      "relativePath": "__brightdesk_output/3b0a4db5-6e70-46ce-bc06-1c01d2d2f7a1.bin",
      "displayName": "original-file-name-from-onenote",
      "sizeBytes": 12345,
      "sha256": "lowercase-hex-digest",
      "mediaType": "application/octet-stream"
    }

Initial attachment limits are 10 MiB per item, 100 MiB total and 500 items per import. The main process independently verifies path containment, file size, actual bytes and SHA-256. It uses generated Brightdesk attachment IDs and safe filenames in the existing trusted attachment store. Parser-provided names, MIME hints and extensions are not trusted. Image signatures are checked against supported image formats; unknown or unsafe payloads are not previewed.

If a payload is unavailable, invalid or over a limit, no output file is created for it. The page/block remains with a warning so the user can see what was not imported.

## Warnings

The warnings array preserves parser warnings and Brightdesk conversion warnings:

    {
      "scope": "page",
      "pageId": "page-guid",
      "pageTitle": "Welcome",
      "code": "unsupported_content",
      "message": "An embedded object could not be represented."
    }

Scope is notebook, section, page or attachment. Optional identifiers are metadata, never paths. Warning messages are limited to 2,000 characters and should not contain raw binary data or unbounded parser diagnostics. The user sees a summary and can inspect page-level examples in the preview.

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
3. [ ] Implement the Rust helper request parser and result serializer.
4. [ ] Pin and build onenote_parser = 2.1.1, with its MPL-2.0 source and notices.
5. [ ] Implement typed notebook/section/page/block conversion and bounded attachment output.
6. [ ] Validate all response data again in the Electron main process before creating Brightdesk notebook records.
7. [ ] Add fixture-based parser and converter tests, malformed-input tests, and Windows/macOS/Linux packaging and acceptance.

**Current state:** the request parser, Rust helper process, `.one`/`.onetoc2` parser calls, notebook/section groups, page titles/levels/timestamps, paragraph text/rich-text runs and simple text tables have initial source implementations, but they are not compiler-verified yet. Table cells are plain-text strings in reading order; nested content is flattened with warnings. Images, embedded files and ink are currently represented by warnings/placeholders; the `attachments` array remains empty. Cargo.lock, actual Rust CI results, Electron main-process result validation, installer packaging and the user-facing import flow remain pending. No OneNote import is available to customers.
