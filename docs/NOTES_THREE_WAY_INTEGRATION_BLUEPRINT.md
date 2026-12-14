# Brightdesk Notes — three-way integration blueprint

**Reviewed:** 14 December 2026  
**Scope:** Brightdesk Notes only  
**Status:** Proposed integration architecture; documentation update only  
**Master application:** Brightdesk Notes  
**Reference systems:** NoteCraft and Microsoft OneNote

## Decision

**Brightdesk Notes remains the one and only customer application and the centre of this integration.** NoteCraft contributes selected, licence-reviewed ideas and reusable source material. Microsoft OneNote is the user-workflow and notebook-file compatibility target. Both connect through Brightdesk-owned adapters and the canonical Brightdesk notebook model.

Neither external application becomes a Brightdesk runtime dependency. Neither can replace Brightdesk's interface, branding, storage, local-first behaviour, product decisions or customer experience. There is no direct NoteCraft-to-OneNote connection: information and accepted features pass through Brightdesk-controlled boundaries.

This is a hub-and-spoke design, not three applications stitched together.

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
    NC["NoteCraft<br/>Feature reference and selected source"]
    ON["Microsoft OneNote<br/>Workflow and file-compatibility reference"]
    NA["Brightdesk-controlled NoteCraft intake<br/>Feature review, provenance, licence and tests"]
    OA["Brightdesk OneNote adapter<br/>Local, read-only .one / .onetoc2 importer"]
    MODEL["One shared Brightdesk notebook model<br/>Notebooks · groups · sections · pages · tags · ink · attachments · versions"]
    UI["BRIGHTDESK NOTES<br/>Master application · sole customer interface"]
    STORE["Brightdesk local storage<br/>Local workspace · verified attachments · backups"]
    EXPORT["Brightdesk-owned export<br/>Markdown · plain text · Brightdesk project backup"]
    SYNC["Optional first-party Brightdesk Notes sync<br/>Future · explicit opt-in only"]

    NC -->|"Selected ideas / reviewed source"| NA
    ON -->|"User-selected local files"| OA
    NA -->|"Brightdesk-owned adaptation"| MODEL
    OA -->|"Preview · validate · convert"| MODEL
    MODEL <--> UI
    MODEL <--> STORE
    UI --> EXPORT
    MODEL -. "Future, separately approved" .-> SYNC
    SYNC -. "Future, separately approved" .-> MODEL
~~~~

The NoteCraft intake is primarily an engineering/source-review boundary, not a live connection to the NoteCraft application. The OneNote adapter is a local-file importer, not a connection to Microsoft's cloud. The shared model and Brightdesk Notes UI stay under Brightdesk control.

## Who owns what

| Part | Responsibility | What it does not control |
|---|---|---|
| **Brightdesk Notes** | The interface, menus/ribbon, page editor, notebook navigation, data model, local storage, permissions, backups, search, accessibility, updates and customer experience. | It does not depend on NoteCraft or Microsoft OneNote being installed or online. |
| **NoteCraft** | A feature and engineering reference; selected reusable source may be adapted after source-level licence, dependency, attribution and test review. | Its Rust/egui application, identity, folder format, sync choices, cloud-folder detection, branding, assets and release process are not adopted as Brightdesk's application or runtime. |
| **Microsoft OneNote** | A workflow reference and a compatibility source for supported local OneNote files. Published format documentation and the reviewed read-only parser inform import behaviour. | OneNote does not own Brightdesk's UI, identity, storage, cloud service or output format. Microsoft Graph, OneDrive and SharePoint are not required. |

## One shared Brightdesk notebook model

All accepted content is converted into the existing Brightdesk-owned model before it is displayed or saved. The adapter layer must not introduce a second competing notebook database.

The existing model provides a versioned Notes workspace containing notebooks, section groups, sections, pages and nested subpages. Stable Brightdesk IDs keep page links, hierarchy, versions and attachments associated with the right records. Page tags and other supported metadata remain Brightdesk data. Local attachment bytes remain in the trusted attachment store and are checked using the existing size, type and SHA-256 controls.

The existing **brightdesk-docs-v3** storage contract and legacy **brightdesk-docs-v2** read path must be preserved. An importer must create a separate new notebook or an explicitly selected destination; it must never silently replace an existing notebook.

### Proposed adapter contract

Every future source adapter should follow the same controlled flow:

1. **Inspect** the user-selected local source and identify its format, version and contents.
2. **Preview** the proposed notebook/page structure, attachments and known conversion gaps without changing the current workspace.
3. **Validate** IDs, hierarchy, text, metadata, file paths, file types, byte limits, nesting, checksums and permissions.
4. **Confirm** with the user before writing anything.
5. **Convert** into an explicit Brightdesk import plan, using only supported content types.
6. **Commit** the plan as a new Brightdesk notebook or confirmed destination, with rollback and cleanup on failure.
7. **Report** what was imported, approximated, skipped or rejected, with useful source-page references.

This is the proposed common contract; it is not a claim that a general-purpose adapter API has already been implemented. The current OneNote helper has its own versioned protocol and preview/confirm path. Any shared abstraction must preserve that security boundary.

## How information moves

### NoteCraft → Brightdesk Notes

Use NoteCraft to identify useful notebook features, test cases, editor behaviours and carefully selected source modules. Any code reuse must be checked at the exact file and dependency level, with its original licence and notices retained. Adapt the code to Brightdesk's JavaScript/Electron application and data model; do not transplant the NoteCraft application or assume its Rust modules are drop-in replacements.

Brightdesk already has work in review for several ideas that also appear in NoteCraft: notebook/section/page navigation, rich text, local attachments and previews, ink and shapes, page templates, paper patterns, checklists, Markdown handling, Joplin import, search, proofing and local page tools. These are Brightdesk implementations and must be tested as Brightdesk features; their similarity to a reference is not evidence of code reuse or complete compatibility.

**NoteCraft file-format support is not yet a committed connector.** Its project describes ordinary folders and files, but its latest published release warns that its folder format may still change. Do not promise a stable native NoteCraft folder importer/exporter until the format is documented, versioned, tested with representative notebooks and approved for the Brightdesk data model.

### Brightdesk Notes → NoteCraft

The current safe interchange route is through Brightdesk's documented, tested neutral formats, such as individual Markdown pages and Brightdesk project backups. This does not create a NoteCraft-native notebook writer or guarantee that every Brightdesk feature will round-trip through Markdown.

A future NoteCraft-folder export can be considered after the upstream format stabilises and Brightdesk has a full mapping, fidelity report, backup and round-trip test suite. It is not part of the current implementation.

### Microsoft OneNote → Brightdesk Notes

The preferred compatibility route is local, read-only import:

- **.one** section files and **.onetoc2** notebook indexes are the first supported source formats in the PR #62 review branch.
- The reviewed **onenote.rs** parser is pinned to version **2.1.1** and isolated behind a native helper process and a versioned protocol.
- The import path stages a private local copy, inspects it, presents a preview, asks for confirmation and converts supported content into a separate Brightdesk notebook.
- The current conversion covers notebook/section groups, sections, pages, titles, timestamps, rich-text runs, safe links, simple tables, supported raster images and embedded files. Some handwriting is converted into editable Brightdesk strokes, but exact page placement and some pen effects are approximate. Parser warnings must remain visible in the preview/report.
- **.onepkg** remains deferred until a separately reviewed CAB extraction path has strict compressed/uncompressed size, entry-count, path, collision, cancellation and cleanup limits.

The importer must leave the original OneNote files untouched. Rust compilation, a committed Cargo lockfile, exact-head automated checks and native Windows/macOS/Linux acceptance remain release gates for the branch implementation.

### Brightdesk Notes → Microsoft OneNote

**A native OneNote writer is not proposed.** Brightdesk can provide its supported Markdown/plain-text and Brightdesk project export paths, but these do not create a full-fidelity **.one** notebook. Do not describe a Markdown export as a native OneNote export.

### NoteCraft ↔ Microsoft OneNote

There is no direct connector between these two external projects. Brightdesk Notes remains the hub. A source file from either project must pass through the relevant Brightdesk inspection, validation and conversion boundary before it can become Brightdesk content.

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

## Boundaries and exclusions

- No Microsoft account sign-in, Microsoft Graph calls, OneDrive, SharePoint or third-party consumer-cloud storage.
- No NoteCraft account, NoteCraft cloud, Git/WebDAV sync, cloud-folder discovery or automatic sync-provider integration.
- No customer-facing NoteCraft or OneNote application launch requirement.
- No runtime dependency on the NoteCraft Rust/egui application.
- No OneNote writer and no **.onepkg** support until the separate archive-safety work passes.
- No silent data loss: unsupported content must be reported, preserved as safe text/attachments where practical, or clearly identified as omitted.
- No remote AI processing, telemetry, advertising, tracking or crash-report uploads.
- Offline notebooks remain usable when the network is disconnected. Optional online sync/sharing is a separate Brightdesk Notes-only feature and may never block local work.

## Engineering order

1. **Stabilise the Brightdesk Notes foundation.** Reconcile the open notebook-foundation PR with current **main**; run the pinned Node test suite and address the runner/job-start blocker. Keep platform and test evidence exact.
2. **Lock the Brightdesk model and adapter rules.** Preserve existing schema/storage keys, stable IDs, local attachment integrity and safe migration. Document the import preview, validation, conversion, rollback and reporting contract.
3. **Finish OneNote import acceptance.** Complete the Rust helper lock/build path, run parser and conversion regression tests, and validate **.one** and **.onetoc2** imports on Windows, macOS and Linux. Keep **.onepkg** deferred until its separate bounded extraction design is proven.
4. **Build the NoteCraft gap matrix.** Compare the latest upstream release with Brightdesk's real current behaviour. Mark each concept as already present, useful to adapt, unsuitable or awaiting evidence. Do not duplicate existing work.
5. **Adapt one NoteCraft capability at a time.** Start with a missing capability that fits the current Notes data model. Check licence, notices and dependency impact; add focused Brightdesk tests and preserve original Brightdesk branding and interaction design.
6. **Improve neutral file exchange.** Strengthen Markdown and Brightdesk project backup/restore mapping, show fidelity warnings and test round trips. Revisit native NoteCraft-folder interchange only after its format is stable.
7. **Complete the local-first Notes experience.** Search, tags, links/backlinks, ink, reminders, attachments, page history, templates, accessibility and cross-platform behaviour should all use the same canonical model.
8. **Design optional online mode separately.** Only a Brightdesk-operated Notes service may provide future sync/sharing. Complete threat modelling, identity, encryption, server-side permissions, conflict handling, deletion and recovery review before uploading customer data.
9. **Release only after evidence.** Run full Node tests, security/licence checks, and native Windows/macOS/Linux install, upgrade, data-preservation and uninstall acceptance. A mergeable PR or a configured CI workflow is not a test pass.

## Current GitHub status and verification

This document is being added to the open draft [Brightdesk Notes foundation PR #62](https://github.com/conz20/Brightdesk-Notes/pull/62). The branch contains the notebook model and much of the local feature foundation, plus the initial OneNote import implementation and packaging configuration. PR #62 remains unmerged and in draft; CI records described in the branch show jobs that failed before executable steps/logs were available. The full suite, parser build and native platform acceptance are not verified.

The separate [PR #66 Noteriv source intake](https://github.com/conz20/Brightdesk-Notes/pull/66) is **not NoteCraft** and is not a third peer in this design. It preserves selected MIT-licensed Markdown/link utility source as reference material; its TypeScript modules are not wired into the Notes runtime. Any future use must go through the same Brightdesk adapter and test gates.

The more recent [PR #87 pinned-page quick access](https://github.com/conz20/Brightdesk-Notes/pull/87) and [PR #88 page-tag filter](https://github.com/conz20/Brightdesk-Notes/pull/88) are separate draft follow-ups. They remain review work, not released functionality.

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
