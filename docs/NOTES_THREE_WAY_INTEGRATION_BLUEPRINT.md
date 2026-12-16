# Brightdesk Notes — three-way integration blueprint

**Reviewed:** 14 December 2026  
**Scope:** Brightdesk Notes only  
**Status:** Implemented source integration on `main`; independent format acceptance and release verification remain outstanding  
**Master application:** Brightdesk Notes  
**Reference systems:** NoteCraft and Microsoft OneNote

## Decision

**All three applications must connect and exchange information with one another in both directions.** Brightdesk Notes is the main application, master codebase, shared document model and integration coordinator. Microsoft OneNote is the primary design/workflow reference and a notebook-file compatibility partner. NoteCraft is the third participant: a feature, engineering and native notebook-format partner, subject to exact-file licence review.

The three pairwise pathways are explicit: **Brightdesk Notes ↔ Microsoft OneNote**, **Brightdesk Notes ↔ NoteCraft**, and **Microsoft OneNote ↔ NoteCraft**. The OneNote-to-NoteCraft pathway is translated through Brightdesk Notes: import the source into the canonical Brightdesk model, then export it through the destination adapter. The reverse direction follows the same route. This is a connected three-way integration, not a collection of unrelated feature inspirations.

Brightdesk Notes owns the translation, previews, validation, fidelity reporting and commits. The adapters operate on user-selected local files/folders; they do not require the external applications to run beside Brightdesk, and they do not require cloud accounts or remote services. Neither external application becomes a Brightdesk runtime dependency or replaces Brightdesk's interface, branding, storage, local-first behaviour, product decisions or customer experience.

## Microsoft-familiar experience — explicit product design requirement

**Brightdesk Notes must feel immediately familiar to people who use Microsoft OneNote.** This is a first-class product and UX requirement for the Brightdesk Notes interface, not merely a visual inspiration note. Match the useful interaction patterns, information architecture and level of polish closely while retaining Brightdesk's own identity, original assets and implementation.

The intended desktop experience is:

- A familiar **top ribbon** with clearly grouped commands and contextual tools, organised into tabs such as Home, Insert, Draw, View and Help where the feature exists.
- A **left notebook navigation area** with expandable notebooks, section groups and sections, plus a clear page list and nested-page hierarchy.
- **Section tabs** that make moving between sections quick and predictable.
- A spacious **page-editing canvas** that feels natural for free-form note taking, typing, drawing and arranging supported content.
- Familiar menus, right-click/context menus, keyboard shortcuts, selection behaviour, undo/redo and contextual formatting controls.
- Consistent typography, spacing, icon sizing, focus states, tooltips, accessibility and responsive window behaviour across Windows, macOS and Linux.
- Familiar workflows for creating notebooks, adding sections/pages, moving content, inserting files and images, drawing, searching and organising notes.

The target is **Microsoft-like in usability and visual organisation, but unmistakably Brightdesk in branding**. Use Brightdesk names, logo, colour system, icons, fonts and original assets. Do not copy Microsoft's proprietary source code, artwork, logos or protected assets, and do not imply that Brightdesk is a Microsoft product.

This experience must be built on the single canonical Brightdesk notebook model described below. The ribbon, navigation and page canvas are presentation layers over Brightdesk-owned data and services; they must not introduce a separate storage model or make Microsoft services a runtime dependency. Preserve offline-first operation and the existing no-account/no-subscription/no-telemetry product constraints.

### UX acceptance checks

Before calling the experience complete, verify that a OneNote user can comfortably:

1. Identify the current notebook, section and page from the navigation layout.
2. Create, rename, reorder and move notebooks, sections and pages using predictable controls.
3. Find common formatting, insertion and drawing commands in familiar ribbon groups.
4. Work on a spacious page canvas with keyboard, mouse, touch and supported stylus input.
5. Use context menus, shortcuts, undo/redo, search and navigation without confusing or destructive surprises.
6. Complete core workflows offline and retain their work after closing and reopening the app.
7. Use the same coherent Brightdesk Notes experience on supported desktop platforms.

These are design and acceptance requirements; they are not a claim that every listed control or workflow is already implemented or has passed platform testing.

## The connection design

~~~~mermaid
flowchart TD
    UI["BRIGHTDESK NOTES<br/>1 · Master application, main codebase and sole customer interface"]
    ON["Microsoft OneNote<br/>2 · Primary design, workflow and notebook-format partner"]
    NC["NoteCraft<br/>3 · Feature reference and native notebook-format partner"]
    NA["Brightdesk NoteCraft adapter<br/>Versioned local folder import/export · provenance · licence review"]
    OA["Brightdesk OneNote adapter<br/>Local OneNote import/export compatibility layer"]
    MODEL["One shared Brightdesk notebook model<br/>Notebooks · groups · sections · pages · tags · ink · attachments · versions · round-trip metadata"]
    STORE["Brightdesk local storage<br/>Local workspace · verified attachments · backups"]
    EXPORT["Brightdesk-owned interchange<br/>Versioned NoteCraft folder · OneNote-compatible output · Markdown · project backup"]
    SYNC["Optional first-party Brightdesk Notes sync<br/>Future · explicit opt-in only"]

    ON <--> |"Local import and export"| OA
    NC <--> |"Versioned local folder import and export"| NA
    OA <--> |"Preview · validate · convert · fidelity report"| MODEL
    NA <--> |"Preview · validate · convert · fidelity report"| MODEL
    MODEL <--> UI
    MODEL <--> STORE
    MODEL <--> EXPORT
    ON <-. "OneNote ↔ NoteCraft exchange translated through Brightdesk Notes" .-> NC
    MODEL -. "Future, separately approved" .-> SYNC
    SYNC -. "Future, separately approved" .-> MODEL
~~~~

Both external partners have dedicated local import/export adapters. The Microsoft OneNote ↔ NoteCraft pathway is mediated through the shared Brightdesk model; it is not a direct RPC connection between the two external applications. A complete integration must pass all three pairwise round-trip workflows, retain source data where safe, show conversion gaps and never silently discard unsupported content. All adapters stay offline-capable and under Brightdesk control.

## Who owns what

| Part | Responsibility | What it does not control |
|---|---|---|
| **Brightdesk Notes** | The interface, menus/ribbon, page editor, notebook navigation, data model, local storage, permissions, backups, search, accessibility, updates and customer experience. | It does not depend on NoteCraft or Microsoft OneNote being installed or online. |
| **Microsoft OneNote (second)** | The primary design and workflow reference, plus compatibility source for supported local OneNote files. Its familiar ribbon, navigation, page canvas and notebook workflows guide Brightdesk's UX. | OneNote does not own Brightdesk's UI, identity, storage, cloud service or output format. Microsoft Graph, OneDrive and SharePoint are not required; proprietary Microsoft code and assets are not copied. |
| **NoteCraft (third)** | A feature and engineering reference; selected reusable source may be adapted into the main Brightdesk Notes codebase after exact-file licence, dependency, attribution, security and test review. | Its Rust/egui application, identity, folder format, sync choices, cloud-folder detection, branding, assets and release process are not adopted as Brightdesk's application or runtime. |

## One shared Brightdesk notebook model

All accepted content is converted into the existing Brightdesk-owned model before it is displayed or saved. The adapter layer must not introduce a second competing notebook database.

The existing model provides a versioned Notes workspace containing notebooks, section groups, sections, pages and nested subpages. Stable Brightdesk IDs keep page links, hierarchy, versions and attachments associated with the right records. Page tags and other supported metadata remain Brightdesk data. Local attachment bytes remain in the trusted attachment store and are checked using the existing size, type and SHA-256 controls. The interop envelope must also retain source format/version, original identifiers, unsupported structured fragments and attachment relationships where safe, so an import/export round trip does not discard information merely because the current editor cannot render it.

The existing **brightdesk-docs-v3** storage contract and legacy **brightdesk-docs-v2** read path must be preserved. An importer must create a separate new notebook or an explicitly selected destination; it must never silently replace an existing notebook.

### Proposed adapter contract

Every source and destination adapter must follow a common controlled contract:

1. **Inspect** user-selected local files/folders and identify format, version and contents.
2. **Preview** the proposed notebook/page structure, attachments and known conversion gaps without changing the current workspace or destination.
3. **Validate** IDs, hierarchy, text, metadata, paths, file types, byte limits, nesting, checksums and permissions.
4. **Confirm** before any import commit or export overwrite.
5. **Convert** through the canonical Brightdesk model, preserving supported content and opaque/source metadata needed for round trips.
6. **Commit** to a new Brightdesk notebook or an explicitly selected export folder/file, with rollback and cleanup on failure.
7. **Report** what was preserved, approximated, skipped or rejected, with source-page references and a fidelity summary.
8. **Round-trip test** representative documents in both directions for every adapter pair.

This is the required contract; implementation presence does not equal verified interoperability. `main` contains preview/confirm OneNote import and a first local `.one`/`.onetoc2` export writer, plus NoteCraft format-0 import/export. `tests/notes-three-way-interop.test.js` now covers two cross-adapter hand-offs: NoteCraft import is materialised through the Brightdesk canonical Notes service and passed to the OneNote export planner, and OneNote import is passed through the canonical model into the NoteCraft export planner. The first case covers NoteCraft section-group and nested-page relationships; the second covers nested OneNote pages. Separate NoteCraft filesystem tests write an export and reopen it through Brightdesk's inspector/importer, including metadata and attachment checks. These are planner/inspector-level regression cases, not independent external-reader acceptance, and they are committed but unexecuted because the GitHub jobs have not received runners. The six directional pairwise acceptance flows, real-format reader round trips, exact-head automated checks and native platform acceptance remain unverified.

## How information moves

### Brightdesk Notes ↔ Microsoft OneNote

Microsoft OneNote is the primary product-design and workflow reference, and it must also be a bidirectional notebook-compatibility partner. Brightdesk Notes should feel familiar to OneNote users while retaining Brightdesk's original interface, assets and branding.

**OneNote → Brightdesk Notes:** use the local, preview-first importer for supported **.one** section files and **.onetoc2** notebook indexes. `main` contains this importer, but Rust builds, a committed Cargo lockfile, independent real-format fixtures and native platform acceptance remain outstanding. The import flow stages a private local copy, inspects it, presents a preview, asks for confirmation and creates a separate Brightdesk notebook. Brightdesk generates fresh native IDs for imported records but retains the original OneNote notebook, section-group, section and page file identities as source metadata. The Rust helper reads notebook/group identities from the `.onetoc2` file and section identities from each `.one` file; it must not substitute random UUIDs for those stable source identities. Section-group paths are keyed by source identity, not just their displayed names, so identically named groups stay separate; colliding display names are disambiguated in Brightdesk without changing the stored source names. Nested parent/child group identities and their complete source path are also preserved through the NoteCraft opaque provenance envelope. The current conversion covers notebook/section groups, sections, pages, titles, timestamps, rich-text runs, safe links, simple tables, supported raster images and embedded files. Some handwriting is converted to editable Brightdesk strokes, but exact page placement and some pen effects remain approximate; parser warnings must remain visible in the preview/report. The original OneNote files must remain untouched.

**Brightdesk Notes → OneNote:** a local export writer is implemented on `main`, behind protocol v2 and the existing isolated Rust helper. The Node planner maps the canonical Brightdesk notebook into a bounded typed manifest; the native validator checks the schema, identities, timestamps, page tree and attachment references; the writer creates .one section files and a root .onetoc2 notebook index using the standard MS-ONE TOCEntryIndex_OidIndex root list and FileIdentityGuid, FolderChildFilename, NotebookElementOrderingID and NotebookColor entry properties (legacy private NC_TOC_* fields are read-only compatibility); it reads the generated files back through the bundled parser, and emits a bounded file/hash manifest. The Rust writer test also sends the generated `.onetoc2` and `.one` files through the separately pinned `onenote_parser` implementation and checks the nested section-group tree and page titles; that regression is committed but not executed because CI jobs have not received runners. The Electron main process stages the manifest and trusted attachment bytes privately, rechecks SHA-256 and sizes, verifies every generated path/file/hash, then creates a new destination folder and rolls it back on failure. The Notes UI has an Export to OneNote command, a compatibility preview/confirmation and cancellation. The binary writer is adapted from the separate MIT/Apache-2.0 Ideademic/NoteCraft format crates; this is not the AlienTechSoftware NoteCraft application that supplies Brightdesk's feature reference. Its internal read-back is not Microsoft OneNote acceptance. Microsoft OneNote desktop open/save/reopen, independent fixture round trips, exact-head CI, Clippy and native Windows/macOS/Linux installer acceptance remain outstanding. Page nesting beyond levels 1–3 blocks export, inline image placement is approximate, and unsupported content is reported. Keep .onepkg deferred until separate archive/container safety work has passed.

**Current state:** Brightdesk Notes now contains the first local .one/.onetoc2 export path in source, alongside the preview-first importer. The export action asks the user to choose a parent folder, uses only local files, refuses an existing destination, preserves the Brightdesk source notebook unchanged, and removes staged data on cancellation/failure. This is a draft implementation; Microsoft OneNote compatibility and release readiness are not claimed until real desktop acceptance and current CI pass.

### Brightdesk Notes ↔ NoteCraft

NoteCraft must be a real file-interoperability partner, not only a source of features. Build a version-aware local folder adapter that can inspect, preview, import and export NoteCraft notebooks through the shared Brightdesk model. It must map notebook/section/page hierarchy, page formats, attachments, tags and supported ink; preserve unknown data in safe round-trip metadata where practical; and report any lossy conversion. It must identify the NoteCraft format version and refuse unsafe or unsupported versions rather than guessing. Because the upstream format is alpha and may change, maintain version-specific fixtures and never silently overwrite the source notebook.

Separately, selected NoteCraft source code may be adapted into Brightdesk after exact-file licence, notices, dependency, security and regression-test review. Code reuse and notebook interoperability are distinct workstreams: neither proves the other is complete. Brightdesk keeps its own JavaScript/Electron application, model, interface and brand; the NoteCraft Rust/egui application is not a runtime dependency.

**Current state:** `main` contains a preview-first, local NoteCraft format-0 importer and staged exporter. The main process selects and inspects a local notebook folder, reads supported page bodies and attachments under explicit size limits, prepares a conversion plan, and returns a preview to Brightdesk Notes. Only after confirmation does the renderer create a separate notebook in the canonical Brightdesk model, validate it, import approved attachment bytes into local storage, verify their SHA-256 digests, and commit the new notebook. Failures/cancellation remove newly imported attachment files and discard the uncommitted notebook. The source NoteCraft folder is never modified.

The adapter maps supported notebook/section/page hierarchy, nested subpages, basic HTML and the existing bounded Markdown subset, selected colour names, per-container html/cmgfm default page formats, page/section ordering and source IDs/timestamps as Brightdesk import metadata. NoteCraft section groups are flattened into named Brightdesk section groups because Brightdesk's current group model is flat. Unsupported/oversized attachments are skipped with warnings; opaque page metadata values (including tags, anchors, sources, linked references and custom keys) and unknown simple scalar _node.toml fields are retained as bounded source metadata and written back to their original page-meta/TOML locations on NoteCraft export; Brightdesk does not interpret these values. Names or values outside the safe preservation limits are omitted with explicit warnings. Individual NoteCraft Markdown page bodies are converted to Brightdesk HTML for editing and exported as index.html; their original Markdown source syntax is not retained, and both import and export display explicit conversion warnings. Remaining compatibility gaps also include relative and NoteCraft-specific page links, inline media placement, page boxes/equations and Mermaid diagram rendering. Hidden NoteCraft version history, recycle-bin records, templates, saved pens and protected sections are not imported. The importer targets only the reviewed unstable format-0 draft, which has no embedded version marker. Its automated tests and native Windows/macOS/Linux acceptance have not yet been verified. A first NoteCraft folder exporter is now present in the draft branch. It creates a conversion plan for the reviewed folder-format 0 structure, preserves valid NoteCraft notebook/group/section/page IDs from imported metadata, maps Brightdesk hierarchy back into nested folders, and writes page HTML plus _node.toml metadata. Supported local attachments are read from the trusted Notes store, checked for size and SHA-256, then written under each page's assets folder. The Notes sidebar now has an Export to NoteCraft command with a compatibility-warning confirmation; the main process uses private staging and refuses to overwrite an existing notebook folder. Brightdesk-only tags, ink, version history, permissions, reminders and page backgrounds are not part of the reviewed NoteCraft format and are reported rather than silently presented as preserved. Unknown NoteCraft page metadata and simple scalar node metadata are preserved and written back when they pass the strict bounds; invalid or oversized fields are reported. Internal Brightdesk page links still require destination-aware conversion and are reported. When a Brightdesk record retains foreign source provenance (for example, from OneNote import), the exporter also serializes an allowlisted, bounded provenance envelope under the Brightdesk-specific `brightdesk_source_metadata` key in NoteCraft's existing opaque `_node.toml` or `notecraft:` page-meta extension points. The NoteCraft inspector/importer retains this value as opaque raw metadata on re-import; this preserves source identity information without claiming that OneNote-only formatting or features have a native NoteCraft equivalent. The writer targets only the reviewed unstable format 0, which has no embedded version marker. Planner/writer tests are present but have not been run by the repository's native Node test runner; no real NoteCraft-reader compatibility, export-to-reimport round trip or Windows/macOS/Linux acceptance is verified. Markdown and Brightdesk project backups do not substitute for the native adapter.

### Microsoft OneNote ↔ NoteCraft (through Brightdesk Notes)

This is the third side of the integration and must work in both directions. To move a notebook from OneNote to NoteCraft, Brightdesk imports and validates the local OneNote source, converts it to the shared model, then exports through the NoteCraft adapter. To move it from NoteCraft to OneNote, Brightdesk imports the versioned NoteCraft folder, validates it, converts it through the same model, then exports through the OneNote adapter. The same workflow supports content created in Brightdesk Notes moving to either partner.

These paths must be tested as full source-to-destination round trips, including all three pairwise combinations. The apps do not need to be running together and no remote service is involved; the user selects local files/folders and Brightdesk coordinates safe exchange. The native OneNote exporter is now present, but this third connection remains incomplete until independent OneNote acceptance, real NoteCraft fixtures and all pairwise loss/fidelity tests pass. A planner/filesystem regression now exercises a nested OneNote source through NoteCraft folder export, Brightdesk re-import, then OneNote export planning, checking the reconstructed parent/child group chain and section/page links. This is a Brightdesk-controlled conversion test, not an independent NoteCraft or OneNote application acceptance test.

## Latest reference research — 14 December 2026

### NoteCraft

The latest published GitHub release found for this review is [NoteCraft v0.0.34](https://github.com/AlienTechSoftware/notecraft/releases/tag/v0.0.34), published on 12 December 2026. Its release notes identify it as an **alpha nightly build**, say the folder format can still change and advise users to keep backups. The release includes refinements to pen/touch behaviour and RTL list editing, refusal of ZIP symbolic-link entries, and dotted paper with multiple square-dot sizes and a triangular pattern. These are useful comparison and regression-test inputs, not automatic adoption instructions.

The current default-branch **Cargo.toml** reports workspace version **0.0.35**; that is source metadata, not proof that a **v0.0.35** release has been published. Use the published release page, not an unreleased manifest version, when recording the upstream release baseline.

The workspace declares **MIT OR Apache-2.0**. This is a useful permissive starting point for evaluating individual source files, not blanket permission to copy every dependency, font, asset, submodule or bundled component. Keep a per-file provenance record, the selected licence, required notice text and dependency review for every adopted item.

**Adoption rule:** compare NoteCraft's current source and release notes against Brightdesk's existing implementation, choose one missing or demonstrably better capability at a time, adapt it to Brightdesk's model and user interface, add Brightdesk-owned tests, and retain attribution. Do not import its complete Rust/egui application, use its cloud or file-sync model, or make its application a runtime dependency.

### Microsoft OneNote

Microsoft publishes OneNote workflows and format/API documentation, but those materials do not make OneNote a local Brightdesk runtime component.

- The Microsoft Graph OneNote API can address notebooks, sections and pages, but Microsoft states that app-only authentication is not supported; its guidance directs developers to delegated access. The API is therefore a cloud/account route, not the offline local-file connector used here.
- Microsoft's current sharing guidance says single-page sharing has been removed. It also warns that sharing a section link can expose the entire notebook. Notebook sharing requires the notebook to be stored in OneDrive or SharePoint. Brightdesk should not copy that limitation or make those storage services a dependency.
- Brightdesk's future optional sharing should follow the separate Brightdesk-owned service/security design: explicit per-notebook opt-in, authenticated people, server-enforced permissions, encrypted content, revocation and conflict-safe sync. A saved local role label is not authentication.

## Three-way integration acceptance criteria

The connection is not complete until all of these routes are demonstrated with real, versioned fixtures:

| Source | Destination | Required route |
|---|---|---|
| Microsoft OneNote | Brightdesk Notes | OneNote adapter → canonical model |
| Brightdesk Notes | Microsoft OneNote | canonical model → OneNote exporter |
| NoteCraft | Brightdesk Notes | NoteCraft adapter → canonical model |
| Brightdesk Notes | NoteCraft | canonical model → NoteCraft exporter |
| Microsoft OneNote | NoteCraft | OneNote adapter → canonical model → NoteCraft exporter |
| NoteCraft | Microsoft OneNote | NoteCraft adapter → canonical model → OneNote exporter |

Each route must include preview, confirmation, safe local writes, rollback, a source/destination version report and a fidelity summary. Test representative text, formatting, notebook/section/page hierarchy, attachments, images, tables, tags and handwriting. Unsupported content must be retained as safe opaque source data where practical or reported clearly; never claim lossless conversion from a test of only the visible text.

The external applications need not call each other directly or run simultaneously. Brightdesk Notes is the bridge that makes the three-way exchange work. This design keeps the integration offline-capable and prevents a third-party account, cloud service or external runtime from becoming a Brightdesk dependency.

## Boundaries and exclusions

- No Microsoft account sign-in, Microsoft Graph calls, OneDrive, SharePoint or third-party consumer-cloud storage.
- No NoteCraft account, NoteCraft cloud, Git/WebDAV sync, cloud-folder discovery or automatic sync-provider integration.
- No requirement for the OneNote or NoteCraft application to remain open while Brightdesk performs a local file exchange.
- No runtime dependency on the NoteCraft Rust/egui application; native folder interoperability is through Brightdesk-owned, versioned adapters.
- A first OneNote writer/exporter and NoteCraft folder importer/exporter are now present in the draft branch; exact-head tests, real-reader compatibility and all-platform acceptance remain outstanding. **.onepkg** remains deferred until its separate archive-safety work passes.
- No silent data loss: unsupported content must be reported, preserved as safe text/attachments where practical, or clearly identified as omitted.
- No remote AI processing, telemetry, advertising, tracking or crash-report uploads.
- Offline notebooks remain usable when the network is disconnected. Optional online sync/sharing is a separate Brightdesk Notes-only feature and may never block local work.

## Engineering order

1. **Stabilise the Brightdesk Notes foundation.** Reconcile the open notebook-foundation PR with current **main**; run the pinned Node test suite and address the runner/job-start blocker. Keep platform and test evidence exact.
2. **Lock the Brightdesk model and adapter rules.** Preserve existing schema/storage keys, stable IDs, local attachment integrity and safe migration. Document the import preview, validation, conversion, rollback and reporting contract.
3. **Verify OneNote import/export acceptance.** Complete the Rust helper lock/build path and test `.one`/`.onetoc2` imports and exports on supported desktop platforms. `main` contains the Brightdesk typed manifest planner, protocol-v2 native writer, private staging, integrity-checked publication and standard Microsoft TOC property output. Next gates are exact-head Node/Rust/Clippy runs (including execution of the committed independent `onenote_parser` regression), Microsoft OneNote desktop open/save/reopen acceptance and round-trip tests. Keep **.onepkg** deferred until its separate bounded extraction design is proven.
4. **Verify and complete the versioned NoteCraft folder adapter.** `main` contains format-0 import and a staged local exporter. Run the committed tests, add version-pinned real-format fixtures, independently open exported notebooks in supported NoteCraft readers, complete missing metadata/link/attachment fidelity work and prove round trips without overwriting sources.
5. **Prove all three connections.** Pass Brightdesk↔OneNote, Brightdesk↔NoteCraft and OneNote↔NoteCraft through Brightdesk in both directions; report fidelity and verify round trips for text, hierarchy, attachments, tags and handwriting.
6. **Adapt one NoteCraft capability at a time.** Check exact-file licence, notices and dependency impact; add focused Brightdesk tests while retaining the original Brightdesk interface and brand.
7. **Improve neutral file exchange.** Strengthen Markdown and Brightdesk project backup/restore mapping as complementary, non-native interchange paths.
7. **Complete the local-first Notes experience.** Search, tags, links/backlinks, ink, reminders, attachments, page history, templates, accessibility and cross-platform behaviour should all use the same canonical model.
8. **Design optional online mode separately.** Only a Brightdesk-operated Notes service may provide future sync/sharing. Complete threat modelling, identity, encryption, server-side permissions, conflict handling, deletion and recovery review before uploading customer data.
9. **Release only after evidence.** Run full Node tests, security/licence checks, and native Windows/macOS/Linux install, upgrade, data-preservation and uninstall acceptance. A mergeable PR or a configured CI workflow is not a test pass.

## Current GitHub status and verification

The Brightdesk Notes foundation was merged into `main` by [PR #62](https://github.com/conz20/Brightdesk-Notes/pull/62) (merge commit `456d7717a3d7cf48f4be2ba31aaf691a233c8337`). Subsequent merged work added the separate read-only OneNote compatibility-reader fallback, source provenance and safety limits, unsupported-image handling, and test-only Clippy allowances ([PRs #93–#96](https://github.com/conz20/Brightdesk-Notes/pulls?q=is%3Apr+93..96)). [PR #98](https://github.com/conz20/Brightdesk-Notes/pull/98) corrected an outdated security test so it still forbids installer-download APIs while requiring external note links to pass through Brightdesk URL validation. [PR #100](https://github.com/conz20/Brightdesk-Notes/pull/100) changed the README's customer-facing feature wording to the generic portable notebook-folder description. Required upstream copyright and licence notices remain in the third-party notices.

The separate [PR #66 Noteriv source intake](https://github.com/conz20/Brightdesk-Notes/pull/66) is **not NoteCraft** and is not a third peer in this design. It preserves selected MIT-licensed Markdown/link utility source as reference material; its TypeScript modules are not wired into the Notes runtime. Any future use must go through the same Brightdesk adapter and test gates.

[PR #87 pinned-page quick access](https://github.com/conz20/Brightdesk-Notes/pull/87) and [PR #88 page-tag filtering](https://github.com/conz20/Brightdesk-Notes/pull/88) remain draft follow-ups on older feature branches. Their branches have substantially diverged from current `main`; do not merge them wholesale. Reassess and port only the needed changes onto current `main` with focused tests before treating those features as delivered.

The read-only automatic verification workflow is committed at `.github/workflows/onenote-helper-ci.yml` ([PR #99](https://github.com/conz20/Brightdesk-Notes/pull/99), with shared-lockfile improvement in [PR #103](https://github.com/conz20/Brightdesk-Notes/pull/103) and lower-cost runner change in [PR #106](https://github.com/conz20/Brightdesk-Notes/pull/106)). The Notes Node.js regression and shared Cargo-lockfile generation jobs use GitHub's `ubuntu-slim` runner with a 15-minute limit. The lockfile job installs the pinned Rust toolchain explicitly and generates the helper and standalone-reader Cargo.lock files once, then shares them as a short-lived artifact; the Windows, macOS and Linux jobs use those same lockfiles for formatting, locked metadata, unit tests, Clippy with warnings denied, and release builds of both crates. The workflow triggers on relevant `src/**`, `tests/**`, `native/onenote-helper/**`, package and script changes, and can also be manually dispatched.

**Runner blocker:** the latest completed [workflow run #49788557260](https://github.com/conz20/Brightdesk-Notes/actions/runs/49788557260), for commit `2bbe005b7a57c0173a4c92fcfc230c1c3191bb06`, failed before execution after switching the two lightweight Linux jobs to `ubuntu-slim`. GitHub's job records show `runner_id: 0`, no runner name and zero steps for both the shared-lockfile and Notes regression jobs; the Windows/macOS/Linux matrix was skipped because the lockfile prerequisite did not run. GitHub's run-usage endpoint reports 0 billable milliseconds for both jobs. Previous standard `ubuntu-latest`, Windows and macOS attempts also failed with zero runner assignment and zero steps. No job logs are available. This is evidence that no runner was assigned, not evidence that a Node or Rust command failed. The remaining diagnostic is the GitHub job annotation shown in the failed job page; it distinguishes billing/spending-limit blocks from repository Actions policy or a GitHub service fault. Exact-head automated verification remains pending until GitHub assigns runners and records step results.

Brightdesk-controlled planner, inspector and source-level regression tests cover parts of the OneNote and NoteCraft hand-offs through the canonical Notes model. They are not independent external-application acceptance. The six directional routes in the acceptance table above still require real, versioned fixtures, external reader round trips, preview/fidelity checks, and successful platform builds. Microsoft OneNote desktop open/save/reopen and independent NoteCraft reader acceptance remain outstanding. A merge, a configured workflow or a test file is not a test pass.

## Reference links

- [NoteCraft repository](https://github.com/AlienTechSoftware/notecraft)
- [NoteCraft latest published release reviewed: v0.0.34](https://github.com/AlienTechSoftware/notecraft/releases/tag/v0.0.34)
- [NoteCraft workspace licence declaration](https://github.com/AlienTechSoftware/notecraft/blob/main/Cargo.toml)
- [NoteCraft MIT licence](https://github.com/AlienTechSoftware/notecraft/blob/main/LICENSE-MIT)
- [NoteCraft Apache-2.0 licence](https://github.com/AlienTechSoftware/notecraft/blob/main/LICENSE-APACHE)
- [Microsoft Graph OneNote API overview](https://learn.microsoft.com/graph/integrate-with-onenote)
- [Microsoft: How to share a OneNote notebook](https://support.microsoft.com/en-au/onenote/onenote-help-and-learning/how-to-share-a-onenote-notebook)
- [Microsoft OneNote file-format specification (MS-ONESTORE)](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-onestore/)
- [OneNote parser source, onenote.rs](https://github.com/msiemens/onenote.rs)
- [Brightdesk Notes notebook model](NOTES_NOTEBOOK_MODEL.md)
- [Brightdesk Notes OneNote import research](ONENOTE_IMPORT_RESEARCH.md)
- [Brightdesk Notes OneNote implementation status](NOTES_ONENOTE_IMPORT_IMPLEMENTATION.md)
- [Brightdesk Notes optional online sharing design](NOTES_ONLINE_SHARING_DESIGN.md)
- [Brightdesk Notes reference gap and delivery checklist](NOTES_REFERENCE_GAP_AND_DELIVERY_CHECKLIST.md)


## Markdown source-preserving folder round-trip

Brightdesk renders imported `index.md` pages into its normal HTML editing model. The adapter retains the original Markdown body under a bounded 10 MB per-notebook source-preservation budget. At import commit it records a fingerprint of the exact sanitised HTML Brightdesk saved. During portable-folder export, the original Markdown body is reused only when the saved page content still matches that fingerprint; page title, ID, order and timestamps are written afresh into front matter. If a page was edited, source was not retained due to the budget, or an attachment filename cannot be kept safely, export falls back to Brightdesk's normal `index.html` output and emits a compatibility warning. This is source-preserving round-trip support, not a live Markdown editing mode.
