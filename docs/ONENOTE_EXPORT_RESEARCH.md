# Brightdesk Notes — Microsoft OneNote export research

**Reviewed:** 14 December 2026  
**Scope:** Brightdesk Notes → Microsoft OneNote local export  
**Status:** Local OneNote writer path is implemented on `main`; independent Microsoft OneNote acceptance remains unverified  
**Integration owner:** Brightdesk Notes  
**Companion documents:** [three-way integration blueprint](NOTES_THREE_WAY_INTEGRATION_BLUEPRINT.md), [OneNote import research](ONENOTE_IMPORT_RESEARCH.md), [helper protocol v1](ONENOTE_HELPER_PROTOCOL_V1.md), [export protocol v2 scaffold](ONENOTE_EXPORT_PROTOCOL_V2.md)

## Decision

Brightdesk Notes needs a local, offline-capable OneNote export path to complete the Brightdesk Notes ↔ Microsoft OneNote connection and the OneNote ↔ NoteCraft route through the Brightdesk canonical model.

**Do not treat the existing OneNote importer or parser as a writer.** The current Rust dependency, onenote_parser version 2.1.1, is read-only. The upstream msiemens/onenote.rs project explicitly describes its parser as having no OneNote writer. Its notecraft-onenote crate is read-only, has no file-system write dependency and contains a test-only synthetic .one builder behind test/testing configuration. That builder is useful as a fixture/reference tool after review; it is not a production serializer and is not evidence that a real OneNote application accepts its output.

The selected implementation is a **Brightdesk-owned typed adapter and isolated Rust helper path** using Microsoft's published MS-ONESTORE and MS-ONE specifications. The binary revision-store and MS-ONE mapping crates are adapted from the separately licensed Ideademic/NoteCraft project (MIT OR Apache-2.0), pinned to commit 3889627fc14df0a5000196b0d495e3192af8da0a; this is not the AlienTechSoftware NoteCraft app/library used as the Brightdesk feature reference. The exact source, licence texts, upstream notice and Brightdesk modifications are recorded under native/onenote-helper/vendor/ideademic-notecraft/. The upstream library says Microsoft OneNote application acceptance is experimental and unverified. Brightdesk owns the canonical manifest, hierarchy/attachment validation, helper protocol, main-process private staging, integrity checks, no-overwrite publication, rollback and compatibility warnings. Protocol v1 import remains unchanged; protocol v2 has separate validate-export-manifest and export-notebook operations.

`main` contains the first `.one` section and `.onetoc2` notebook writer path. The Notes UI exposes preview and export controls, and the Electron main process invokes the isolated Rust helper. Generated files receive internal read-back validation using the bundled parser. This is not Microsoft OneNote acceptance; independent open/save/reopen testing and native platform builds remain outstanding.

## Format baseline

The primary references reviewed are:

- [Microsoft MS-ONESTORE: OneNote Revision Store File Format](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-onestore/). Microsoft's published version table lists revision **13.3**, dated **20 May 2025**. It covers both .one and .onetoc2.
- [Microsoft MS-ONESTORE: File Structure](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-onestore/97edf715-5dec-47bd-8f8d-00e45d3a4862). The file is a revision store with a 1,024-byte header, a free-chunk list, transaction log, hashed-chunk list, root file-node list and additional file-node lists.
- [Microsoft MS-ONESTORE: FileNode](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-onestore/25a9b048-f91a-48d1-b803-137b7194e69e). File nodes encode typed structures and references to byte ranges and other file-node lists.
- [Microsoft MS-ONE: OneNote File Format](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-one/). Microsoft's published version table lists revision **3.4**, dated **15 November 2022**. It defines the semantic objects and properties stored in the revision store, including sections, pages, outlines, text, tables, images, embedded files and note tags.

A OneNote file is **not a ZIP archive or a simple XML/HTML document**. A valid writer must create a mutually consistent graph of object spaces, identities, properties, revisions, file-node lists and file-data references. The transaction log records the committed state of each list. The header's committed-transaction count must be advanced only after the transaction's required structures are complete. A partially written file must never be returned as a successful export.

The two file types have different responsibilities:

| Output | Purpose | First-pass scope |
|---|---|---|
| .one | One section's revision store, containing ordered page series and page object spaces | Create one file per exported Brightdesk section |
| .onetoc2 | Notebook table of contents, with notebook identity, direct section/group entries, names, colours and ordering | Create one notebook index at the export root and reference the generated section files |

A desktop notebook folder therefore needs the .onetoc2 file and its associated section files/folders. Exporting isolated .one files without a corresponding notebook index is a section export, not a complete notebook export.

### Standard TOC properties implemented in the draft branch

The Brightdesk writer now emits the Microsoft-named TOC properties rather than the
older NoteCraft-private TOC fields:

- Root `TOCEntryIndex_OidIndex` is an object-ID list of the direct section/group entries.
- Each child is a `jcidPersistablePropertyContainerForTOCSection` and carries
  `FileIdentityGuid`, `FolderChildFilename`, `NotebookElementOrderingID` and
  `NotebookColor`.
- The local identifiers used by the writer are `TOCEntryIndex_OidIndex =
  0x24001CF6`, `FolderChildFilename = 0x1C001D6B` and
  `NotebookElementOrderingID = 0x14001CB9`.
- Legacy `NC_TOC_*` fields are still accepted by the reader for older experimental
  Brightdesk/NoteCraft folders, but are no longer emitted.

These structures are described by Microsoft's
[jcidPersistablePropertyContainerForTOC](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-one/4a323cf6-fdf9-4538-ba8e-eb039a6bc28a),
[jcidPersistablePropertyContainerForTOCSection](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-one/6c1dd264-850b-4e46-af62-50b4dba49b62),
and [FolderChildFilename](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-one/92337e93-d808-4b25-b841-b4b934a555a5)
definitions. Microsoft's TOC root definition specifies that the root contains
`TOCEntryIndex_OidIndex` children【turn687318view0】; the TOC-entry
definition specifies the section GUID, order, filename and colour fields
【turn864709view1】, and the filename field is required【turn864709view2】.

This removes the previous private-field dependency from newly generated TOCs. It
does **not** establish Microsoft OneNote application acceptance: exact-head tests,
independent real-format comparison and Windows/macOS OneNote open/save/reopen
validation remain required.

## Existing Brightdesk implementation to reuse

The merged `main` branch has the security/process boundary for import and export:

- Electron main-process file selection and path ownership.
- A fixed Rust helper executable launched without a shell.
- A bounded, private staging root; path traversal, symlink, special-file, size, count, cancellation and cleanup checks.
- A versioned JSON request/response contract with independent Node-side validation.
- A typed conversion boundary between helper output and the Brightdesk notebook model.
- A trusted local attachment store with size and SHA-256 checks.
- Preview, confirmation, cancellation and rollback behaviour.

The helper supports bounded inspection and writing operations. The export path accepts a validated Brightdesk-owned manifest and trusted attachment bytes, creates `.one` and `.onetoc2` output in private staging, then returns bounded file/hash metadata for main-process verification. Keep this writer separate from the read-only `onenote_parser` dependency; the generated files still require independent Microsoft OneNote acceptance.

Keep import and export responsibilities independent:

1. The renderer supplies a bounded, typed snapshot of the selected Brightdesk notebook to the main process.
2. The main process validates the snapshot and reads required attachment bytes from the trusted local attachment store. No arbitrary file-system path is accepted from the renderer.
3. The main process sends a versioned export request to the isolated Rust helper.
4. The Rust writer builds the .one section files and .onetoc2 notebook index in a private staging area, validates its own output and returns only a bounded manifest/result.
5. The main process validates generated filenames, paths, sizes and hashes, then moves the complete export folder into a new destination name. It must refuse to overwrite an existing notebook.
6. The UI presents an export preview and compatibility report before the write. If the user cancels or any stage fails, temporary output is removed and no partial notebook is exposed.

Do not pass binary .one files through renderer HTML, data URLs or an unbounded JSON string. The native helper owns binary serialization and the filesystem writes.

## First supported export subset

The first writer should optimise for a small, honest subset that Microsoft OneNote itself can reopen. Start with:

- Notebook identity and a single notebook index.
- Section groups and sections in the correct hierarchy and order.
- Page titles, creation/update timestamps where available, and the supported OneNote page-level hierarchy.
- Plain text and basic rich-text runs: bold, italic, underline, strikethrough, superscript/subscript only where the writer can encode them from verified MS-ONE properties.
- Paragraph/list structure and simple tables with ordinary text cells.
- Supported raster images and embedded files, with safe generated file-data identities and correct page references.
- Notebook and section colours only after the exact MS-ONE/MS-ONESTORE property identifiers and encoding are verified against real fixtures.
- Source IDs only where the OneNote identity type and uniqueness rules are satisfied; otherwise create fresh IDs and record the mapping in the Brightdesk export report.

The current Brightdesk model and importer do not preserve every OneNote concept exactly. Do not promise free-form page placement, unsupported note tags, audio/video recordings, embedded printouts, conflicts, revisions, protected sections or handwriting fidelity in the first export. The current published MS-ONE material does not provide a complete documented ink model; the existing reader has some ink support based on implementation research, not a complete official writing contract. Any such content must be reported as omitted or approximated unless an independently verified representation is available.

### Page hierarchy limit

The MS-ONE PageLevel field is constrained to levels **1 through 3**. Brightdesk Notes supports deeper nested pages than OneNote's native page-level representation. The exporter must not silently pretend that a 4th-level Brightdesk subpage is preserved as a native OneNote subpage.

**Decision for the first writer: block and report.** If any Brightdesk page is nested more than three levels deep, the complete notebook export is blocked before any OneNote output is published. The preview/report must identify every affected page using its full Brightdesk parent path. Do not flatten, reparent or silently omit those pages. The original Brightdesk notebook remains unchanged. A future explicit flattening option would require a separate product decision and a previewed mapping; it is not part of the first writer.

## Output compatibility and safety rules

- **Desktop revision store only:** generate ordinary desktop .one and .onetoc2 files. Do not attempt OneDrive/SharePoint FSSHTTP packaged files in the first version.
- **No .onepkg:** package/CAB handling is a separate archive-safety feature. It remains deferred for both import and export.
- **No source modification:** exporting creates a new destination folder and never edits Brightdesk data or any selected source notebook.
- **No overwrite:** reserve a new output name atomically. If a target folder/file already exists, ask the user to choose another name; never merge into or replace it.
- **Bounded writes:** enforce per-file, per-page, total-content, attachment, file-count, object-count, object-space, file-node, nesting and total-time budgets.
- **Path safety:** generate safe Windows/macOS/Linux names, reject traversal, symlinks and special files, and contain every output under the staging root.
- **Crash safety:** write to staging, flush/close completed files, validate references, then publish the whole folder. Remove staging on cancellation or failure.
- **Integrity:** calculate SHA-256 for all generated output files and return a manifest so the main process can verify the final files.
- **Schema compatibility:** make a clear writer-version and supported-schema decision. Do not emit a version field or property combination whose semantics have not been checked against the published spec.
- **Unknown content:** preserve it in the Brightdesk source notebook; add a bounded export warning that names the affected notebook/section/page and states what was omitted or approximated.
- **Offline-only:** no Microsoft account, Graph, OneDrive, SharePoint, API, remote conversion service or third-party cloud is involved.

## Test strategy and go/no-go gates

Do not start building the production serializer from guessed field identifiers or from test-only builder code alone. First prepare a small, versioned reference corpus:

1. Review the Microsoft structure examples and the normative field/property definitions for every structure the first subset will create.
2. Create synthetic minimal fixtures with the existing upstream onenote.rs testing builder, only as a test/reading aid after licence and provenance review. The fixture builder must not be copied into the production writer or represented as a third-party production writer.
3. Add independently sourced, appropriately licensed real .one/.onetoc2 sample fixtures, including a notebook created by a supported Microsoft OneNote desktop version. Keep personal notebook data out of the repository.
4. Generate minimal sections and notebooks with Brightdesk's writer and open them with an independent parser for structural validation.
5. Open the generated notebook with supported Microsoft OneNote desktop applications on Windows and macOS, confirm recovery/repair does not occur, and save/reopen the notebook.
6. Export the same test notebook again from OneNote and compare hierarchy, text, formatting, table contents, images, attachments, page order and warnings.
7. Test malformed inputs, truncated writes, duplicate identities, invalid references, path traversal, over-limit content, cancellation, filesystem-full conditions and rollback.
8. Run the native Rust formatting/tests and exact-head Windows, universal macOS and Linux helper workflows. The Rust helper must be included in the matching desktop installers and verified after packaging.

**Go/no-go:** do not enable a customer-facing .one export command until the writer creates a valid .one plus .onetoc2 notebook that opens and round-trips in an independently supported OneNote reader, all loss is previewed and documented, and native cross-platform security/build checks pass. Parser-only validation or an isolated synthetic fixture is not enough.

## Upstream and licence findings

- The reviewed OneNote parser is [msiemens/onenote.rs](https://github.com/msiemens/onenote.rs). The reviewed parser release used by PR #62 is v2.1.1 (5 December 2026) and is licensed MPL-2.0. Its README/project description explicitly states that writing OneNote files is a non-goal. Brightdesk has already recorded its MPL-2.0 obligations in the import research and dependency notices.
- The separate AlienTechSoftware/notecraft project is licensed MIT OR Apache-2.0. Its current crates/onenote crate is explicitly read-only and contains a synthetic builder only behind test/testing configuration. That builder creates fixture files; it is not a supported production writer and does not establish Microsoft OneNote compatibility.
- Brightdesk now also vendors the read-only parser modules from AlienTechSoftware/notecraft revision `930c6b3326ac4c809aac272b7b4426acacdc661f` under `native/onenote-helper/vendor/brightdesk-onenote-reader/`. The local crate name and top-level description are adapted; it is wired as a secondary `.one`/`.onetoc2` import path when the primary parser cannot read a file. It does not supply a production OneNote writer. Its use is limited by file, path, page, text, block and attachment guards; it may not preserve exact layout, tags, author/timestamp metadata or nested section-group hierarchy. The original MIT notice is retained at `native/onenote-helper/LICENSES/NOTECRAFT-ONENOTE-MIT.txt` and its provenance is recorded in both third-party notices.
- `main` now vendors the `notecraft-geom`, `notecraft-doc`, `notecraft-onestore` and `notecraft-one` source crates from [Ideademic/NoteCraft](https://github.com/Ideademic/NoteCraft), pinned at `3889627fc14df0a5000196b0d495e3192af8da0a), under the upstream MIT OR Apache-2.0 licence declaration. The exact licence texts, upstream NOTICE and local modifications are recorded in `native/onenote-helper/vendor/ideademic-notecraft/`. The Electron/Node adapter, typed manifest validation, staging, UI and compatibility policy remain Brightdesk-owned. The vendor's own documentation still classifies Microsoft OneNote acceptance as experimental and unverified; this adoption does not prove compatibility.
- [EvotecIT/OfficeIMO](https://github.com/EvotecIT/OfficeIMO) was separately inspected as an MIT-licensed OneNote reader/writer reference. Its documented TOC fields and source mapping were used only as an additional cross-check for the standard MS-ONE property identifiers; its implementation source was not copied or added as a dependency.

## Current implementation status

- [x] Confirm Microsoft's current published MS-ONESTORE/MS-ONE specification revisions and the basic revision-store architecture.
- [x] Inspect the exact upstream parser used by PR #62 and confirm it is read-only.
- [x] Review the separate AlienTechSoftware NoteCraft parser reference and confirm its OneNote crate is read-only/test-fixture-only.
- [x] Vendor the read-only OneNote parser as a bounded secondary import path, with source revision and MIT notice recorded.
- [x] Add the Brightdesk-owned canonical Node manifest planner, level-1–3 page policy, compatibility warnings, and strict Rust manifest schema/validator.
- [x] Add protocol-v2 validate-export-manifest and export-notebook operations without changing protocol-v1 imports.
- [x] Adapt the separately licensed Ideademic/NoteCraft MS-ONESTORE and MS-ONE writer crates, pin provenance/licences, and keep its external app/UI/cloud code out of Brightdesk.
- [x] Add a Brightdesk Rust adapter that maps the manifest to section/page objects, .one files and a root .onetoc2 index; emit standard Microsoft TOC root/child properties, with legacy private TOC fields read-only.
- [x] Add internal parser read-back, bounded output paths/sizes, SHA-256 manifests and create-new output writes within the private helper staging directory.
- [x] Wire the Node helper bridge, main-process destination picker, trusted attachment reader, cancellation, output-file/hash verification, no-overwrite folder creation and rollback.
- [x] Add a translated Notes Export to OneNote command with preview/confirmation and explicit unsupported-content warnings.
- [x] Block and report any Brightdesk page deeper than OneNote levels 1–3; do not silently flatten.
- [ ] Run the exact PR-head Node.js 26.14.0 test suite and Rust format/test/Clippy jobs; GitHub Actions has not assigned runners while the private compute allowance is exhausted.
- [ ] Add or verify independent real-format .one/.onetoc2 fixtures and round-trip tests that are not limited to the same writer/parser library.
- [ ] Prove files open, save and reopen in supported Microsoft OneNote desktop versions without recovery/repair; standard TOC property emission is a source-level improvement, not application acceptance.
- [ ] Complete Windows/macOS/Linux helper builds, installer packaging and native filesystem acceptance.
- [ ] Complete NoteCraft ↔ Brightdesk ↔ OneNote round trips before claiming all three pairwise connections are finished.

**Verification boundary:** a first local export implementation is now present in PR #62, including the typed manifest, Rust writer adapter, protocol-v2 dispatch, private attachment staging, output SHA-256 verification, no-overwrite publication, rollback, and Notes UI action. The vendored writer reads generated files back through its own parser; this is internal consistency only, not proof of Microsoft OneNote acceptance. Exact-head compilation/tests, native desktop builds, and Microsoft OneNote open/save/reopen remain unverified.