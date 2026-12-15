# Brightdesk Notes — OneNote export helper protocol v2

**Status:** Protocol-v2 manifest validation and notebook export are implemented in the PR #62 branch. The helper source includes the Brightdesk adapter and a vendored MS-ONESTORE/MS-ONE writer. Exact-head Rust/Node CI, independent fixtures and Microsoft OneNote desktop acceptance remain outstanding.

## Compatibility boundary

Protocol v1 remains unchanged and handles only `inspect-section` and `inspect-notebook` imports.

Protocol v2 has two distinct operations:

- `validate-export-manifest` — validates a staged manifest and returns a bounded summary.
- `export-notebook` — validates the same staged manifest, generates section files and the notebook index, performs an internal parser read-back, writes the files under the fixed output directory, and returns a bounded file/hash manifest.

The v2 dispatcher is separate from v1 import dispatch. It does not accept renderer-selected file paths or arbitrary output paths.

## Request envelope

Both v2 operations use the same exact three-field request:

```json
{
  "protocolVersion": 2,
  "operation": "export-notebook",
  "manifestPath": "__brightdesk_export/request.json"
}
```

The `operation` value may be `validate-export-manifest` or `export-notebook`. Unknown/missing fields, unsupported versions, unknown operations, malformed JSON, an empty request or a request exceeding 4 KiB are rejected. The manifest path must exactly match the fixed private staging path.

## Brightdesk manifest

The helper reads one UTF-8 JSON manifest at `__brightdesk_export/request.json`. The full manifest is parsed into Serde structs with unknown fields denied. Its top-level fields are:

- `schemaVersion` — currently 1.
- `formatProfile` — fixed to `microsoft-onenote-desktop`, MS-ONESTORE 13.3 and MS-ONE 3.4.
- `notebook` — source identity, generated export GUID, title and optional UTC timestamps.
- `sectionGroups` — generated GUIDs, parent group references, names and order.
- `sections` — source identity, generated GUID, title, group reference, order, timestamps and ordered pages.
- `attachments` — generated GUID, source attachment identity, owning source page, display name, MIME type, byte size, SHA-256 and a generated relative asset path.
- `warnings` — bounded compatibility notes about content not represented by the current writer subset.

Each page has source and generated identities, title, OneNote page level 1–3, parent export ID, order, timestamps, paragraph blocks and attachment references. Paragraphs use UTF-16 code-unit offsets for rich-text runs.

The native validator independently checks the schema, ID uniqueness, page parent/depth consistency, group graph, timestamps, text/run bounds, safe links, attachment metadata/path/hash format, attachment-to-page ownership and warning limits. The Node planner also checks the Brightdesk source model before generating the manifest.

Resource limits include: manifest 20 MiB; 500 sections; 500 section groups; 20,000 pages; 250,000 content blocks; 4 MiB total text; 100 attachments; 10 MiB per attachment; 20 MiB total attachment bytes; 16 section-group nesting levels; and 5,000 warnings. The writer separately limits output to 2,000 files, 32 MiB per output file and 64 MiB total.

## Private staging layout

The Node main process owns the staging root and creates:

```text
<private staging root>/
└── __brightdesk_export/
    ├── request.json       # bounded typed Brightdesk manifest
    ├── assets/            # verified attachment bytes with generated names
    └── output/            # writer-created .one files and root .onetoc2
```

The renderer sends the typed notebook data through the restricted preload IPC. The main process invokes the Brightdesk HTML sanitizer and planner, then asks the trusted local attachment store for each referenced attachment. It independently checks the returned base64, decoded byte length and SHA-256 before writing attachment bytes to the private asset directory. The renderer never supplies filesystem paths or binary OneNote data.

The Rust helper reads only the fixed manifest and staged asset folder. It validates relative paths, file types, sizes and SHA-256 again. It writes only inside `__brightdesk_export/output`; output files are created without overwrite.

## Native writer and result

The Brightdesk adapter maps the typed manifest into the vendored OneNote document model. The writer produces:

- one `.one` revision-store section file per Brightdesk section;
- one root `.onetoc2` notebook index containing the notebook's section/group structure.

The adapted format crates are from the separate Ideademic/NoteCraft project, pinned at commit `3889627fc14df0a5000196b0d495e3192af8da0a`, and licensed MIT OR Apache-2.0. This is **not** the AlienTechSoftware NoteCraft application used as Brightdesk's product feature reference. Source provenance, licence texts and notices are under `native/onenote-helper/vendor/ideademic-notecraft/`.

The helper reads generated files back through the bundled parser and compares section/page counts, page titles, hierarchy levels and plain text. It then writes the result files and returns a bounded manifest containing each relative path, byte size and SHA-256 digest. The result explicitly reports:

```json
{
  "kind": "notebook",
  "writer": "Brightdesk Notes",
  "internalReadBack": "passed",
  "microsoftOneNoteAcceptance": "not_verified"
}
```

An internal read-back is a structural self-check. It is **not** proof that Microsoft OneNote opens, saves or reopens the generated notebook.

## Notebook TOC serialization

The Rust writer emits the documented MS-ONE TOC hierarchy:
- the root `jcidPersistablePropertyContainerForTOC` contains
  `TOCEntryIndex_OidIndex`, an ordered list of child object references;
- each child uses `jcidPersistablePropertyContainerForTOCSection` and contains
  `FileIdentityGuid`, `FolderChildFilename`, `NotebookElementOrderingID` and
  `NotebookColor`;
- each child filename corresponds to either a generated `.one` section file or a
  generated section-group directory, whose own `.onetoc2` contains its children.

The implementation uses Microsoft TOC PropertyIDs `0x24001CF6`,
`0x1C001D6B` and `0x14001CB9` for the root child list, filename and order
fields. The regression tests inspect these emitted properties and round-trip their
values through the bundled parser. Legacy private `NC_TOC_*` properties are
read-only fallback for older experimental exports; new writer output must not use them.

## Node verification and publication

The Node helper validates the protocol envelope and expected response kind, rejects unsafe/duplicate output paths, requires both at least one `.one` and a root `.onetoc2`, bounds file counts/sizes and checks the result manifest.

The main process/runtime then independently:
1. confirms the output directory and every path component are regular files/directories (no symlinks or path traversal);
2. checks every output byte length and SHA-256;
3. creates a hidden sibling publication directory in the selected destination folder;
4. copies and re-hashes every output file there;
5. atomically renames the complete sibling directory into the final notebook folder only after all files pass;
6. refuses to overwrite an existing target and uses a lock file to prevent two Brightdesk exports with the same name racing;
7. removes staging/publication data on cancellation or failure.

The Brightdesk source notebook is never changed. The export remains local/offline. The Notes UI exposes **Export to OneNote**, a warning/confirmation preview and a Cancel action. Cancellation aborts the same native export operation and reports a cancelled state.

## Compatibility limits

- Any Brightdesk page deeper than OneNote levels 1–3 blocks the whole export and reports the full affected parent path. No silent flattening/reparenting.
- Basic paragraphs and selected rich-text styles are mapped. Unsupported structures and Notes-only features (including tags, reminders, handwriting, page versions, permissions and background styling) are warned rather than claimed as preserved.
- Image attachments are written as OneNote image objects using a default display position and size because the Brightdesk attachment model currently does not preserve enough inline layout geometry. This is explicitly reported.
- Non-raster/unknown image types are preserved as embedded file attachments.
- .onepkg/CAB handling and OneDrive/SharePoint FSSHTTP packaging remain out of scope.

## Tests and acceptance gates

The branch contains Node tests for manifest mapping, page/group hierarchy, identity, attachments, helper response validation, path safety, staging, SHA-256, cancellation and atomic publication. Rust tests cover v2 dispatch, manifest validation, page/attachment references, UTF-16 run boundaries, generated path safety, output manifests and a fixture-based .one/.onetoc2 internal read-back.

Still required before release or claiming Microsoft compatibility:

- [ ] Run the repository's exact Node.js 24.22.2 `npm test` suite successfully.
- [ ] Run Cargo formatting, native tests and Clippy with the pinned Rust toolchain on Linux, Windows and macOS.
- [ ] Add/verify independent real-format fixtures and an independent reader round trip (not only the same writer/parser).
- [ ] Open generated notebooks in supported Microsoft OneNote desktop versions on Windows and macOS; verify there is no repair/recovery, then save and reopen.
- [ ] Compare hierarchy, text/rich text, page ordering, images and embedded files after OneNote save/reopen.
- [ ] Complete helper/installer acceptance on Windows, universal macOS and Linux.

**Current verification boundary:** the source path is implemented on the PR #62 draft branch, but latest GitHub Actions runs have failed before exposing executable job steps. Therefore, Cargo/Node test success is not established. Microsoft OneNote desktop acceptance and native installer acceptance remain unverified. Do not merge, release or claim the feature fully verified until all gates above pass.
