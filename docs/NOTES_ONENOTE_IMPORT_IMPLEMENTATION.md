# Brightdesk Notes OneNote import — implementation status

## Supported source formats

The import path accepts a local OneNote .one section file, a .onetoc2 notebook table-of-contents file selected from its notebook folder, or a .onepkg Windows CAB notebook package. A .onepkg archive is extracted locally into a unique temporary folder and its single .onetoc2 index is passed through the same parser and preview-first import path as a notebook folder.

## Current import flow

1. The Notes UI invokes a native file picker in the Electron main process.
2. The user selects a .one section, .onetoc2 notebook index or .onepkg package.
3. A translated Cancel control remains available through inspection and local attachment storage. During inspection it sends a sender-checked cancellation request to the main process; the child helper is terminated and staging checks the abort signal while scanning/copying. During attachment storage it sets a renderer-side cancellation flag; an in-flight attachment write completes, the importer observes cancellation, and already-stored attachments are removed before the notebook is committed.
4. The main process stages a private copy of the selected input. For .onetoc2, only regular .one and .onetoc2 files under the selected notebook directory are copied. For .onepkg, the Rust helper unpacks the CAB archive into a unique private scratch directory, locates exactly one .onetoc2 index and confirms at least one .one section before parsing.
5. Staging rejects symbolic links, special files, unsafe/non-portable paths, case-insensitive path collisions, source changes during copy and files exceeding configured byte/file/depth budgets.
6. The main process launches the platform-specific Rust helper with shell=false, no user-controlled command arguments, a minimal environment, a bounded timeout and stdout/stderr limits.
7. The helper parses the file locally and returns a versioned JSON result. The staging directory is cleaned in a finally path after the helper call, including when the user cancels.
8. The renderer builds a new Notes notebook in memory, previews counts and warnings, then asks the user to confirm.
9. After confirmation, each verified image/file payload is imported into the trusted local attachment store and linked to its page in the staged notebook. If any attachment save or final notebook validation fails, already-written attachment files are removed and the original workspace remains unchanged. The combined workspace is validated before persistence. Existing notebooks are preserved.
10. When recoverable warnings exist, the typed conversion adds a persistent OneNote import report page in the first imported content section. The report is part of the new notebook, not a temporary dialog. It records warning scope, affected source page title/ID where available, warning code and an escaped description. The original first content page remains selected.

## Converted in the first pass

- Notebook title and flat section-group display paths.
- Section order and page order.
- Page hierarchy levels converted to Brightdesk page/subpage relationships, with impossible jumps clamped safely and reported.
- Page titles, valid creation/update timestamps and paragraph content.
- Rich-text bold, italic, underline, strikethrough, superscript and subscript runs.
- Safe HTTP, HTTPS and mailto hyperlinks; links are not opened automatically.
- Simple text tables in reading order.
- Visible page tags within Brightdesk Notes limits.
- Supported raster images (PNG/JPEG/GIF/WebP) and embedded files are streamed to UUID-named private staging files, independently checked by the Node process, SHA-256 hashed and copied into the existing trusted Notes attachment store. Each stored file is linked to the page that references it; the body retains a safe text label and the file appears in that page's Attachments list.
- Parser warnings and unsupported-content warnings; the confirmation preview includes the affected page title when the warning carries one.
- A persistent import report page is created whenever recoverable warnings exist. The report is sanitised text inside fixed Notes markup; it never embeds helper HTML. It shows up to 150 warning details and reports how many additional warnings were omitted. Its content is capped at 2 MiB. All report labels and explanatory text use the active Notes language (English Australia, French, German or Spanish). If the notebook already contains 20,000 imported pages, the report page is omitted and that reason is added to the import warning summary.
- Paragraph tabs and line breaks are retained. Other C0 control bytes in source text are replaced with spaces before the typed result reaches the renderer.

All HTML is constructed from typed data using escaped text and a fixed tag/style allow-list. The helper does not generate HTML.

## Handwriting conversion scope and limitations

- Supported OneNote ink containers are converted into the existing page-level editable Notes stroke model. The conversion preserves stroke paths, colour values and relative geometry across the page, with point and stroke limits enforced before the page record is saved.
- The importer normalises the combined strokes into the Notes drawing area while preserving their relative shape and layout. This is an approximation: exact OneNote canvas position/scale, page width, transparency/opacity, pen-tip effects and some source width semantics are not fully represented by the reviewed parser API.
- Recognised text remains as ordinary page text when the parser supplies it. Invalid, unsupported or over-limit strokes are reported rather than inserted.
- Embedded documents/objects and unsupported OneNote structures remain visible warning blocks.
- Source authors and OneNote-specific properties without a corresponding Brightdesk Notes field are not claimed as preserved.
- .onepkg extraction is local and read-only. CAB members are capped at 10,000 files, 128 MiB per file, 256 MiB total and 32 path levels. Absolute/traversal paths, Windows device names, case-insensitive collisions, file/directory collisions, overwrites, symlinks and incomplete or oversized extraction are rejected.

## Limits and security boundaries

The staging module currently enforces 128 MiB per source file, 256 MiB total copied bytes, 10,000 OneNote files, 20,000 directory entries and 32 directory levels. The CAB package adapter enforces matching 128 MiB per extracted file and 256 MiB total extracted data, with 10,000 archive members, 20,000 extracted directory entries and 32 path levels. The Rust helper applies parser-side page, block, text, run, table, warning, recursion and response caps; extracted attachments are capped at 10 MiB each, 20 MiB total and 100 items. The section-group depth is capped at 32 levels in both the Rust serializer and Node response validator. The Node helper independently checks its protocol response, staged relative path, process timeout/cancellation and stream sizes, then checks attachment path containment, regular-file status, exact byte count, raster signatures and SHA-256.

The parser runs in a separate local process. No OneNote content is uploaded or sent to a remote service. The original OneNote files are read and copied into a temporary staging area; they are not modified.

## Packaging and platform status

- The helper path resolver supports Windows, macOS and Linux.
- The Cancel control, accessible name, live cancellation status and cancel-failure message are translated in en-AU, fr-FR, de-DE and es-ES. Inspection cancellation propagates through the main-process IPC bridge, staging scans/copies and the helper process. Attachment-storage cancellation is checked before and after every trusted-store write; the active write is allowed to finish, then all stored attachments from the import are rolled back before notebook commit. The staging directory is cleaned in a `finally` path.
- The Rust workflow builds a native helper for Windows x64 and Linux x64.
- On macOS, the workflow cross-compiles both `aarch64-apple-darwin` and `x86_64-apple-darwin`, combines them with `lipo`, and uploads one universal helper binary for the universal app installer.
- The installer job depends on the Rust helper matrix and downloads the matching platform binary.
- The standalone Brightdesk Notes electron-builder config packages the helper outside ASAR under `resources/onenote-helper/`.
- A pre-package verifier checks that the helper exists, is executable on macOS/Linux, and contains both macOS architecture slices before the installer is built.
- The Rust source has not yet produced a verified build in this work session. Cargo.lock has not been committed, no current three-platform Actions result has been confirmed, and no installed app has yet been accepted on Windows/macOS/Linux.

## Focused test coverage

The current feature branch includes focused tests for staging, process-client protocol/cancellation, the new runtime's cleanup behavior, typed-result conversion, helper resource path mapping, and preview-first UI integration. The current isolated harness results for the new work are:

| Suite | Result |
| --- | ---: |
| Typed OneNote result conversion, including image/file attachments and editable ink strokes | 15/15 (isolated source/test harness) |
| OneNote runtime cleanup and cancellation propagation | 7/7 (isolated source/test harness) |
| Helper packaging paths | 3/3 |
| Helper resource verification | 4/4 |
| OneNote UI integration, attachments and editable ink | 3 targeted source-regression checks passed in an isolated harness |

Safe rich-text link and text-content checks (HTTP/HTTPS/mailto allowlisting, dropping unsafe URLs, preserving tabs/line breaks and neutralising other control bytes) passed 10/10 in a focused helper harness. The universal helper resource verifier passed 4/4 tests, including macOS arm64+x86_64 slice requirements. The four bundled language packs validate with the translated Cancel label. The latest focused OneNote import pass also validated 6 helper metadata/attachment/ink boundary tests and 3 targeted UI regressions (preview-first bridge, attachment persistence/rollback and editable ink canvas). A staging-cancellation regression test and helper AbortError regression test have been added; they have not yet been run with the repository's native Node test runner. These focused harness checks are not a replacement for the required Node.js 24.22.2 npm test run, Rust cargo test, Rust formatting/Clippy, real OneNote fixtures or native desktop acceptance.


### Attachment extraction follow-up

The current PR source now includes bounded Rust streaming for parser image and embedded-file payloads. Image extraction prefers the primary raster representation and can fall back to OneNote's browser-compatible web picture. Embedded-file metadata is treated as untrusted; its original name is reduced to a display basename and is never used as an output path. The helper writes UUID-only filenames in __brightdesk_output/, and the Node side verifies the output directory, file type, exact declared size, path containment and image signature before computing SHA-256. The local Notes attachment store performs its own image-signature check again when bytes are imported.

The import plan maps image/file references onto their owning Brightdesk pages. The UI copies the validated bytes into the trusted local attachment store, links stored metadata to the correct page, and removes all files already saved if a later copy or notebook validation fails. Page content contains a safe textual attachment label; the attachment remains accessible from that page's Attachments panel.

**Verification boundary:** the 13 OneNote converter test bodies passed in an isolated JavaScript harness. The new OneNote attachment persistence/rollback UI regression passed in an isolated source harness, and the modified JavaScript files passed syntax parsing. The helper metadata and attachment-store signature tests have been added but have not yet run in the repository's native test runner. The Rust code has not been compiled because Cargo is unavailable in this environment. No Cargo.lock, successful exact-head Rust workflow run, real OneNote attachment fixture acceptance or native Windows/macOS/Linux installer acceptance is claimed.


### Editable handwriting conversion

The Rust helper emits bounded ink blocks containing per-stroke colour, width and absolute path points. It traverses nested ink containers without accumulating their page-origin offsets, converts the parser's delta-coded stroke path to absolute coordinates, and enforces 500 strokes, 5,000 points per stroke and 100,000 points per page. The Node helper independently validates every colour, width, point pair, finite coordinate and page budget. The typed converter then finds the combined page bounds, preserves aspect ratio, and normalises the stroke points into the existing 0.04–0.96 Notes drawing area. These strokes are assigned to `page.inkStrokes` and are displayed by the existing Notes ink canvas, where the ordinary lasso, move, resize, rotate, erase and undo tools continue to operate.

The conversion is intentionally labelled approximate. The parser documents ink offsets from the OneNote page origin in half-inch increments and exposes stroke paths/width/colour, but it does not provide a complete rendered page-width/layout model or all pen effects. Consequently, import preserves the strokes' relative shape and grouping, not pixel-identical page placement or every source pen rendering effect.

**Verification boundary:** the OneNote conversion test file now includes handwriting success, malformed-coordinate and stroke/point-limit cases; the Node helper validator has matching ink-boundary tests; and the UI integration file verifies that imported strokes are assigned to the page and rendered by the existing Notes ink canvas. Focused harness execution is recorded below as soon as rerun. Rust compilation, native fixture runs, Cargo.lock and Windows/macOS/Linux acceptance remain outstanding.


### Editable ink follow-up

The helper now converts both page-level and outline-contained OneNote ink. It traverses nested ink containers, uses each parser-provided page-origin offset once, converts delta-coded paths to absolute coordinates, and emits bounded stroke records. The main-process result validator independently checks RGB colours, widths, point pairs, finite coordinates and per-page limits before the typed converter normalises the combined strokes into the Notes drawing area. The imported strokes are assigned to page.inkStrokes and the existing Notes workspace renderer redraws them on its handwriting canvas. Page-level warnings explain that exact OneNote page positioning, transparency and some pen effects are approximate.

The current isolated harness ran 20/20 OneNote converter tests, six selected helper-boundary tests (image/file metadata and path/size checks plus ink validation), and three targeted UI source-regression tests. The complete helper test file (42 cases), attachment-store test file, full UI file (66 cases), repository npm test, Cargo tests/format/Clippy and native desktop acceptance remain outstanding.


### Inline OneNote math limitation

The reviewed parser exposes OneNote math as a list of typed inline-object tokens (for example, fractions, radicals, matrices, superscripts and delimiters), but not a complete linear formula string or reliable character-range positions for reconstructing those objects in the original paragraph. The helper now emits a page-scoped `inline_math_not_reconstructed` warning whenever these tokens are present, while preserving the paragraph text it can read. Brightdesk does not invent a formula by concatenating out-of-position tokens. A future improvement requires a parser representation that preserves the inline-object order and source positions, plus real OneNote equation fixtures.


### Persistent OneNote import report page

The conversion plan adds a separate page titled OneNote import report (translated with the active Notes language) only when recoverable warnings exist. It is placed in the first imported content section, after the source pages. The workspace continues to open on the first real imported content page rather than the report.

Each displayed warning includes its scope, page title and opaque source page ID when available, warning code and message. All fields are escaped as text. The report contains no parser-generated HTML, raw paths or binary payloads. It displays at most 150 warning records; if more warnings exist, a final entry states the number omitted. The report page has a 2 MiB content cap. The pre-import confirmation lists whether the report page will be included, omitted due to the 20,000-page ceiling, or not needed for a clean import.

**Focused verification:** all 20 OneNote typed-conversion test bodies passed in an isolated JavaScript harness, including page-specific warnings, escaped content, 150-entry report truncation, no-report clean imports and translated report content. The targeted UI regression verifies the import preview and all nine report strings in the four bundled language packs. These checks are not the repository's native npm test run. Rust compilation, Cargo.lock, real OneNote fixture acceptance and native platform/installer verification remain outstanding.


### Cancellation during attachment storage

Cancellation is no longer limited to the helper inspection phase. The Notes renderer keeps the Cancel control enabled while it imports verified attachment payloads into the trusted local store. A cancellation sets a local flag and is checked before and immediately after each awaited attachment write. The current single-file write is not interrupted; after it returns, its metadata is recorded for cleanup and the cancellation check raises an AbortError. The existing catch/rollback path removes every attachment already written and does not append the staged notebook to the user's Notes workspace. The original notebook data remains unchanged.

**Focused verification:** the two source-level UI regression checks for inspection cancellation and cancellation during attachment storage both passed in an isolated harness. The full Notes UI test file currently contains 66 tests; the repository's native Node.js 24.22.2 test runner, real delayed-file-write/cancellation integration, attachment-store failure injection, Rust matrix and native desktop acceptance remain outstanding.


## Stable OneNote source file identities

The native helper returns the parser-provided file identity for each notebook and section group from the selected `.onetoc2` file, and for each section from its `.one` file. It also returns the page link-target identifier from the parsed page. The Brightdesk import planner generates new Brightdesk record IDs and stores the original OneNote identities in `sourceMetadata`; source IDs are never reused as Brightdesk primary IDs. The helper must not replace notebook, group or section source identities with random UUIDs. This keeps provenance stable when a OneNote file is renamed or moved, while still allowing a source file to be replaced with a new identity.

**Verification boundary:** the source and a UI regression assertion are committed. The repository's JavaScript source-test parse was checked, but the native Rust helper build and fixture test remain unverified because GitHub Actions has not assigned runners. A real OneNote notebook should be imported twice to confirm stable source metadata and fresh, collision-free Brightdesk primary IDs.


### OneNote .onepkg archive extraction

The package adapter is adapted from AlienTechSoftware/NoteCraft crates/import/src/package.rs (MIT), with its Brightdesk implementation stored at `vendor-notecraft/onepkg-package-adapter.rs` and loaded by the native OneNote helper. It uses the pure-Rust CAB reader to unpack OneNote cabinet files locally. Brightdesk's adaptation lowers the upstream 4 GiB expansion ceiling to the existing Notes staging budget (128 MiB per file and 256 MiB total), rejects cross-platform path collisions and reserved Windows device names, creates files without overwriting, verifies each extracted size against the CAB directory, requires one notebook TOC plus at least one section, and removes its unique scratch folder when inspection finishes. The source licence text and upstream/dependency attribution are retained at `vendor-notecraft/LICENSES/NOTECRAFT-IMPORT-MIT.txt`. No NoteCraft UI, brand assets, cloud-folder logic, OCR models or bundled fonts are included.

The package extractor and path/limit tests have been added to the native Rust helper. Node staging, helper request validation, runtime routing and the Notes file-picker assertions also include the new format. GitHub Actions is currently unable to allocate private-repository hosted runners because the included monthly compute allowance is exhausted; these new tests and builds have not yet been executed in GitHub Actions.
