# Implementation status update — 14 December 2026

The original research below preceded implementation. PR #62 now contains an initial preview-first .one/.onetoc2 import path: bounded local staging, a no-shell Rust helper runtime, a native main-process file picker, typed conversion into a separate Notes notebook, explicit confirmation and Windows/macOS/Linux installer resource wiring.

The implementation currently maps notebook section groups, section/page hierarchy, page titles and timestamps, rich-text run styles, safe links, simple text tables and visible parser warnings. It does not yet extract embedded image/file bytes or convert vector ink; recognized text may be retained when available. These items are reported rather than represented as successfully imported attachments or ink. .onepkg remains deferred.

This feature is in a draft pull request. A Cargo.lock has not been committed, the Rust crate has not been compiled in this work session, and no successful three-platform Actions run or native installer acceptance has been verified. The architecture and UI wiring must not be described as a released or fully verified OneNote import feature until those gates pass.

See [Notes OneNote import implementation status](NOTES_ONENOTE_IMPORT_IMPLEMENTATION.md) for current component responsibilities and verification boundaries.

---

# OneNote import research and implementation decision

**Review date:** 12 December 2026  
**Scope:** Import existing OneNote content into Brightdesk Notes. Import only; never write or modify OneNote files.

## Decision

A local, read-only importer for OneNote desktop files is technically feasible, using the maintained Rust parser at [msiemens/onenote.rs](https://github.com/msiemens/onenote.rs). However, **do not add the parser as a dependency or enable import in this change**. Brightdesk Notes currently has no Rust build target, native helper packaging, or Node-API bridge. Those boundaries need a dedicated design and Windows/macOS/Linux build checks first.

Recommended order:

1. Plan a protected native Rust helper and its cross-platform packaging.
2. Add .one section import and .onetoc2 notebook-folder import as the first supported formats.
3. Convert parser output into the existing local Notes data model using an allowlisted content converter.
4. Consider .onepkg only after bounded CAB extraction and resource-limit tests exist.

No OneNote writer is required or proposed. Existing Brightdesk Notes pages remain the editable destination; the importer must not change the source files.

## Microsoft formats and cloud export limitations

Microsoft documents .one and .onetoc2 in the [MS-ONESTORE specification](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-onestore/). These are structured revision-store files, not ordinary ZIP archives. The data contains linked objects, revisions and references, so import must use a format-aware parser rather than unpacking or scraping binary files.

Microsoft's current [Export and import OneNote notebooks guidance](https://support.microsoft.com/en-gb/onenote/export-and-import-onenote-notebooks) limits notebook export through OneNote for the web to personal OneDrive notebooks; work/school and SharePoint notebooks are not supported by that route. Microsoft's older notebook import feature is deprecated. Therefore, Brightdesk Notes should not rely on a Microsoft cloud export/import service. Local file import is the compatible direction.

## Parser review

### Upstream identity and reviewed revision

- Repository: https://github.com/msiemens/onenote.rs
- Reviewed upstream release tag: [v2.1.1](https://github.com/msiemens/onenote.rs/tree/v2.1.1) (5 December 2026)
- Parser crate: onenote_parser, exact planned dependency pin `=2.1.1`
- Cargo workspace edition: Rust 2024
- Declared minimum Rust version: 1.85
- Licence: Mozilla Public License 2.0 (MPL-2.0)
- Parser supports .one section files and .onetoc2 notebook table-of-contents files, including desktop OneNote formats and OneDrive-downloaded notebook folders.
- The parser is read-only. It explicitly has no OneNote writer.
- Public data access includes notebook section/group entries, page series/pages, page titles and timestamps, outlines, rich text and paragraph formatting, hyperlinks, lists, note tags, tables, images, embedded files, ink/handwriting recognition, and inline math objects. This offers a credible conversion surface for the Notes data model.
- The parser exposes warnings/reports for recoverable problems; Brightdesk should show these to users rather than silently dropping content.

The upstream changelog identifies version 2.1.1, dated 5 December 2026, and records security fixes for cyclic/repeated outline references, deeply nested structures, chained revision data, malformed input and panics. It also adds fuzz targets for whole notebook/section files and object graphs. This is useful evidence of active parser hardening, not proof that all hostile files are safe. The reviewed `master` workspace still declares version 2.1.1, edition 2024 and Rust 1.85 MSRV. Brightdesk must still apply its own limits, run untrusted parsing outside the Notes UI process, stage a private copy of the selected files, and test malformed inputs.

Useful upstream source files:
- [Parser API and supported formats](https://github.com/msiemens/onenote.rs/blob/master/crates/parser/src/onenote/mod.rs)
- [Parser crate features and dependencies](https://github.com/msiemens/onenote.rs/blob/master/crates/parser/Cargo.toml)
- [Notebook and section API](https://github.com/msiemens/onenote.rs/tree/master/crates/parser/src/onenote)
- [.onepkg implementation](https://github.com/msiemens/onenote.rs/blob/master/crates/parser/src/onepkg.rs)
- [MPL-2.0 licence](https://github.com/msiemens/onenote.rs/blob/master/LICENSE)
- [Security policy](https://github.com/msiemens/onenote.rs/blob/master/SECURITY.md)

### Format coverage

| Source format | Parser capability | Recommendation |
|---|---|---|
| .one | Parses a OneNote section. The public API exposes parse_section and parse_section_buffer. | Include in first implementation. Import as a section into a new or selected Brightdesk notebook. |
| .onetoc2 plus sibling section files/folders | parse_notebook follows the notebook table of contents and returns section/group hierarchy. | Include in first implementation. Let the user select the notebook's .onetoc2 file; resolve only its referenced files under the selected notebook folder. |
| .onepkg | Optional onepkg feature; Parser::parse_package reads a CAB package containing a .onetoc2 plus sections. | Defer. Do not enable the upstream package API until bounded extraction and adversarial archive tests are added. |

### Important .onepkg memory and archive concern

The upstream .onepkg module describes its package store as an in-memory snapshot. Its implementation reads each CAB entry completely into a Vec<u8> and stores all entry contents in a map before parsing. The inspected code does not show a Brightdesk-configurable aggregate uncompressed-size limit, file-count limit or per-entry limit at that boundary.

Consequently, a small compressed package could expand into substantial memory use. Do not expose this path to customer files in the first implementation. A future .onepkg path needs an independently reviewed CAB extraction layer that enforces:
- maximum compressed input size;
- maximum entry count and nesting depth;
- maximum per-entry and total uncompressed bytes;
- duplicate/path-collision and traversal rejection;
- cancellation and time/resource budgets;
- cleanup of temporary files on every failure path.

Only after bounded extraction has produced a validated local folder should the ordinary .onetoc2 folder parser be used.

## Brightdesk Notes integration gap

The reviewed Notes branch is a JavaScript/Electron product with Node.js 24.22.2 pinned by `AGENTS.md`. The parser is a Rust library and does not declare a Node-API binding dependency. It cannot be treated as an ordinary JavaScript package.

**Architecture decision:** use a small Rust command-line helper launched by the Electron main process. Keep the renderer unaware of parser paths and binaries. A versioned JSON protocol, no-shell process launch, timeout/cancellation, bounded output and typed response validation form the boundary. The decision is recorded in [ADR 0001](adr/0001-onenote-import-rust-helper.md). The target JSON request, typed result, attachment and warning schema is documented in [OneNote helper protocol v1](ONENOTE_HELPER_PROTOCOL_V1.md).

The current preparatory implementation is `src/notes-onenote-staging.js`. It copies only `.one` and `.onetoc2` files from the user-selected input into a private temporary root, keeps nested section-group paths, rejects symlinks/special files/non-portable names/case-insensitive collisions, checks for source-file changes and enforces 128 MiB per file, 256 MiB total, 10,000 OneNote files, 20,000 directory entries and 32 directory levels. The staging tests cover these checks. The module is not yet connected to a customer-facing import action.

The branch now contains `native/onenote-helper/Cargo.toml`, the initial `src/main.rs` parser/serializer, the pinned `onenote_parser = "=2.1.1"` dependency, and a helper-specific MPL-2.0 licence/notice. The existing installer workflow now includes a shared lockfile-generation job and Windows/macOS/Linux format/test/Clippy/build matrix. The package config still includes only `src/**/*` and does not bundle the helper binary. Cargo.lock has not yet been generated/committed and no compiler/CI result has been returned; the helper remains source-only.

The renderer must never parse binary notebook files. The Electron main process should own the selected file/folder paths and communicate only with the helper. Keep import offline; the parser does not need network access.

## Proposed first-pass conversion

Map only data that can be represented safely by the current Notes model:
- notebook, section-group, section and page hierarchy, preserving parser order;
- page title, timestamps, plain/rich text, paragraph formatting, lists, note tags and tables;
- hyperlinks only after URL scheme validation; do not auto-open links during import;
- inline math as escaped editable text or the existing safe equation representation;
- images and embedded files through bounded streaming, generated local filenames, content-signature checks, SHA-256 and the existing trusted attachment store;
- ink only after the destination's coordinate/scale mapping and stroke-volume limits are tested.

Do not insert parser-produced HTML directly. Build Brightdesk markup from typed parser objects with an allowlist. Sanitize all labels, file names, links, colours and attachment metadata. Unsupported content should be recorded in an import report with the affected page and reason. Preserve original unsupported attachments only where their bytes pass validation and the user can still access them locally.

The import interaction should follow the existing Joplin pattern: choose local files, inspect a no-write preview, show counts and warnings, require confirmation, import into a staged notebook, and commit the Notes model only after the complete selected operation validates. Cancellation or failure must remove staged model data and temporary attachments.

## Security and acceptance gates

Before enabling customer import:
- parse only user-selected local files/folders; never fetch a notebook from OneDrive, SharePoint or another service;
- run parsing in a helper process, not in the renderer or long-lived Notes UI process;
- enforce configurable input, file-count, aggregate-size, attachment-size, memory and time limits;
- validate selected folder boundaries, path encodings, symlinks, duplicate paths and all referenced files;
- preserve the upstream parser's warnings and add Brightdesk page-level import warnings;
- handle cancellation and clean up partial output and temporary attachments;
- add real .one/.onetoc2 fixtures with licensing checks, malformed-file fixtures, path traversal, duplicate entry, resource exhaustion and cancellation tests;
- verify imports, attachment opening, hierarchy, formatting and screen-reader warnings on Windows, macOS and Linux;
- verify package inclusion, native process permissions, checksums and legal notices before installer acceptance.

Do not claim full OneNote fidelity. The first pass should publish a tested support matrix for text, basic formatting, tables, tags, images, files, ink and math, and clearly list unsupported OneNote features.

## Licence and attribution requirements

The reviewed parser is MPL-2.0, not MIT. This is not a blocker by itself, but it is a real distribution condition:
- retain the MPL-2.0 licence and upstream notices;
- make the corresponding source for MPL-covered parser code and any modifications available to recipients when distributing the executable, in the way required by the licence;
- distribute modifications to covered parser source files under MPL-2.0;
- keep Brightdesk's independent source files separate and do not imply that the entire Brightdesk product must become MPL solely because it is a larger work;
- add the parser, its source revision, copyright and licence details to THIRD_PARTY_NOTICES.md and the licence verification allowlist only after legal review and actual dependency adoption.

Read MPL-2.0 sections 2 and 3, especially source-form distribution, executable-form source availability, larger works and notice retention. This is an engineering licence review, not legal advice; obtain a final licence review before bundling.

## Implementation status

- [x] Confirm the official OneNote file specifications and Microsoft cloud-export limitations.
- [x] Locate and review the canonical parser repository, version metadata, parser API, security changelog, .onepkg code and MPL-2.0 licence.
- [x] Confirm the current Notes repository has no Rust build/helper or native helper packaging path.
- [x] Approve the Rust helper-process architecture instead of Node-API; record its JSON protocol and packaging requirements in ADR 0001.
- [x] Add bounded local staging for selected `.one` files and `.onetoc2` notebook folders, preserving nested section-group paths.
- [x] Add a Node-side helper client with fixed executable path resolution, path-component symlink checks, no-shell launch, minimal environment, operation-matched typed result validation, bounded title/warning metadata, output caps, timeout and cancellation.
- [x] Add a native helper crate with exact `onenote_parser = "=2.1.1"` and typed-path dependencies; retain the upstream MPL-2.0 licence text and parser-specific notices.
- [x] Implement the version 1 Rust request parser, local `.one` and `.onetoc2` parser path, notebook/section-group tree, page metadata, rich-text run metadata, simple tables and bounded parser/conversion warnings in source.
- [x] Add a Windows/macOS/Linux Rust CI workflow that creates one shared Cargo.lock, runs formatting and unit tests, builds Windows/Linux helpers, and cross-compiles plus combines universal arm64/x86_64 macOS helper slices.
- [x] Add a translated inspection Cancel control and propagate abort signals through the main-process bridge, bounded staging scans/copies, and the helper process.
- [ ] Obtain and commit the generated Cargo.lock and verify the actual Windows, universal macOS and Linux workflow results before relying on this native code.
- [ ] Complete image and embedded-file payload extraction, ink/vector conversion, and main-process validation of every nested result field.
- [ ] Implement the Notes import preview/confirm, staged commit/rollback and page-level import reports.
- [ ] Defer .onepkg until bounded CAB extraction is independently implemented and tested.
- [ ] Complete native Windows, macOS and Linux acceptance.

**Current decision:** the parser is reviewed and pinned in the Rust helper manifest. The staging layer, Node process client, initial Rust request/parser source and protocol documentation are now present. The 14 staging tests and 21 helper-client tests passed in isolated Linux runs on Node.js 22.16.0. The standalone helper-resource verifier has 4/4 focused tests passing, including the universal macOS architecture check. Rust compilation, Cargo.lock generation/commit and the three-platform CI results remain unverified; no native helper binary is bundled. Text/rich-text/table conversion is only an initial source implementation, while attachment extraction, ink conversion, preview/confirm and customer-facing import remain unfinished. Import is not available until the unchecked build, security, conversion and native-platform gates pass.
