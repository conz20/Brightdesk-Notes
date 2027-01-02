# Brightdesk Notes — reference gaps and delivery checklist

**Reviewed:** 12 December 2026  
**Scope:** Brightdesk Notes only  
**Integrated baseline:** `main` (PR #62 merged 15 December 2026)  
**Platforms:** Windows, macOS and Linux desktop only  
**Status:** Accepted product scope and delivery checklist; unchecked items are not implemented or verified merely because they are listed here.

This checklist extends the Notes master issue (#61). It records the requirements gathered on 12 December 2026 and the useful, compatible ideas found in NoteCraft, onenote.rs and I-SUCCESS. It does not authorise changes to the other Brightdesk products or repositories.

## 1. Non-negotiable product boundaries

- [x] Keep this work inside Brightdesk Notes.
- [x] Support Windows, macOS and Linux desktop editions only.
- [x] Preserve Brightdesk's own name, source, assets, icons, fonts and design system. Use familiar interaction patterns as inspiration, not copied proprietary code or artwork.
- [x] Keep the current offline-first model and local files usable without a network connection.
- [ ] Do not integrate OneDrive, Dropbox, Google Drive, iCloud Drive, Nextcloud, Google Workspace or another third-party consumer file-sync service as Notes storage or sharing.
- [ ] Do not make a third-party cloud drive, paid provider, subscription, trial, tier, billing account or customer payment a requirement for any Notes feature.
- [ ] If online sharing is provided, build and operate a first-party Brightdesk Notes service. Any internal hosting cost is a Brightdesk operating concern, not a paid customer edition.
- [ ] If the Brightdesk service is unavailable or online mode is disabled, offline Notes must continue to work normally.
- [ ] Do not add telemetry, advertising, crash reporting, external AI processing or silent notebook uploads.

## 2. Two clearly separate operating modes

### Offline mode

- [x] Keep local notebook editing and storage independent from the internet.
- [x] Keep the existing local notebook, section, page and attachment model.
- [x] Allow a person to prepare Owner, Editor and Viewer access rules while offline.
- [ ] Add an obvious Offline mode state and make it clear that no cloud copy or remote sharing is active.
- [ ] Verify that editing, search, attachments, backups, restore, history and local permission settings all work with networking disabled.
- [ ] Keep local export and backup available even if the online service is unavailable.
- [ ] Explain that local permission metadata records intended access but cannot authenticate different people using the same desktop login.

### Online mode

- [ ] Add a separate, explicit Online mode. It must be optional and selectable per notebook; it must not silently turn on for every notebook.
- [ ] Let a person choose exactly which notebook to share or synchronise. Show what will be uploaded before the first transfer and require confirmation.
- [ ] Allow the same authorised notebook to be opened on the owner's other Windows, macOS or Linux computers.
- [ ] Let the owner invite another person to a notebook or an allowed section/page, then let that person access it on their own computer after identity verification.
- [ ] Show online/offline connectivity, last successful sync, pending changes, errors and conflicts in plain language.
- [ ] Queue offline edits locally and synchronise them when the person explicitly returns to Online mode and connectivity is available.
- [ ] Never require online mode, a Brightdesk-wide account or a network connection to create or use local notebooks.

## 3. Sharing and permissions

- [x] Retain the local Owner, Editor and Viewer role model and restrictive inheritance in the existing Notes foundation.
- [ ] Build a people-and-access panel showing each invited person, their role, scope, invitation state and last access/sync information where appropriate.
- [ ] Support inviting a specific verified person, accepting or declining an invitation, resending an invitation, expiry, cancellation and revocation.
- [ ] Support changing a person's role between Viewer and Editor, and removing their access without deleting the owner's notebook.
- [ ] Support access at notebook, section and page level. A child rule may reduce inherited rights but must never elevate them.
- [ ] Preserve at least one Owner. Require explicit acceptance for ownership transfer.
- [ ] Use verified, person-bound invitations and a reviewed passwordless/passkey or equivalent cryptographic identity design. Do not create a general Brightdesk customer profile or password account just to use offline Notes.
- [ ] Do not enable anonymous public links by default. Any future link-based invitation must be scoped, expiring, revocable and tied to an accepted identity before notebook content is disclosed.
- [ ] Enforce permissions in the service for every read, revision, attachment, write, invitation, key and deletion request. Renderer controls are not a security boundary.
- [ ] Explain honestly that revocation prevents future access but cannot erase a copy a recipient already downloaded.
- [ ] Bind the offline access rules to verified online identities only when a person chooses to share; never treat an offline alias or local role label as proof of identity.

## 4. First-party online service and protection

- [ ] Design and build a Brightdesk-operated Notes sharing/sync service; this is infrastructure for Notes, not another customer product.
- [ ] Keep the service independent from a developer's Mac and deployable/operable through controlled infrastructure and documented runbooks.
- [ ] Use reviewed, maintained cryptographic standards and libraries. Encrypt notebook content and attachments on the client before upload; do not invent a Brightdesk cipher.
- [ ] Protect transport, device registration, invitations, key envelopes, storage, backups, revocation and deletion.
- [ ] Store only the minimum routing and permission metadata needed alongside encrypted content. Do not log note bodies, attachments, invitation secrets or encryption keys.
- [ ] Include rate limits, abuse prevention, audit events that do not expose note content, retention rules, recovery and service incident procedures.
- [ ] No service outage, expiry, sign-in or sync error may delete or block access to the local copy.

## 5. Cross-device synchronisation and recovery

- [ ] Use a durable local outbox and immutable, uniquely identified changes with base-revision information.
- [ ] Preserve all concurrent edits. Never silently overwrite one device's changes using last-write-wins.
- [ ] Provide a conflict view and safe ways to compare, keep both or choose a merged result.
- [ ] Synchronise page content, hierarchy, tags, ink, revisions, permission changes and attachments consistently.
- [ ] Verify attachment size, checksum and encrypted blob integrity before committing references.
- [ ] Test airplane-mode editing, reconnect, interrupted uploads, retries, duplicate operations, app restarts and service outages.
- [ ] Include complete export, restore and account/identity closure procedures for all local and encrypted shared data.
- [ ] Treat asynchronous sync as the first secure release. Real-time simultaneous co-editing, cursor presence and live awareness require a separately reviewed later phase; do not imply that they exist in the first release.

## 6. Familiar Notes experience and editor completeness

- [ ] Refine the interface toward the familiar Microsoft OneNote workflow: quick-access commands, a clear ribbon with contextual tabs, notebook navigation, section tabs/groups, page/subpage navigation, a large page canvas, search, tags and contextual menus.
- [ ] Review the supplied ArtCraft visual direction alongside OneNote and NoteCraft, while preserving original Brightdesk branding and the shared Brightdesk Design-System.
- [ ] Keep the same product capabilities and visual language on Windows, macOS and Linux; adapt only genuine operating-system conventions.
- [ ] Verify keyboard navigation, shortcuts, focus, screen readers, high contrast, zoom, reduced motion, touch and stylus input.
- [ ] Complete and verify expected note-taking tools where missing: rich text, headings, lists, checklists, tables, links, tags, search, page history, pictures, file attachments, drawing/ink and safe erase/undo.
- [x] Add built-in offline page templates and six fixed, locally saved page background presets (tracked in sections 27 and 28).
- [x] Add basic offline equation insertion using linear notation, with superscript/subscript support, safe storage and accessible labels (tracked in section 29). This is not a full visual formula editor or symbolic calculator.
- [ ] Review advanced spell-check/proofing, local dictation and native print/send-to workflows; add only where they fit the Brightdesk offline/privacy rules.
- [x] Add sanitised rich-format clipboard paste for compatible HTML sources, preserving supported headings, lists, tables, links, text appearance and paragraph alignment; remove active embedded content and unsupported attributes before insertion. Plain-text paste remains available. (12 December 2026; regression checks added, full execution and desktop acceptance pending.)
- [ ] Extend paste coverage for additional real-world Word/OneNote/browser clipboard samples, including embedded image handling and unsupported-content reporting.
- [x] Add a Notes page Print command that saves the current page and opens the native system print dialog; keep navigation, editing controls and metadata panels out of the print layout. No PDF conversion service or external provider is added. (Regression coverage added; automated execution and native printer acceptance remain pending.)

## 7. Import and portability improvements

- [ ] Investigate an import-only OneNote path for `.one` section files and `.onetoc2` notebook indexes, including page hierarchy, text, tables, images, ink/handwriting, equations and attachments where the format supports them.
- [ ] Assess `.onepkg` package import and report unsupported content rather than silently dropping it.
- [x] Review `onenote.rs` as a read-only parser reference and inspect MPL-2.0 conditions. Do not copy or add it as a dependency until formal licence approval, source-availability and notice requirements are agreed. A OneNote writer is not part of this requirement.
- [x] Add a safe offline Joplin `.jex` archive importer with tar checksum/path validation, image-signature and page-size validation, notebook and section-group mapping, note Markdown (tables, headings, lists, quotes and code blocks), tags/to-do metadata, and referenced supported attachments stored locally. The original archive remains unchanged. (Implementation and regression coverage added; full test execution/native desktop acceptance pending.)
- [x] Provide a no-write import preview/confirmation, archive validation, per-notebook progress status, pre-import cancellation and warnings for missing/unsupported resources or attachments that fail local storage. (Full test execution pending.)
- [x] Allow cancellation during an import, yield between imported items so the cancel control remains responsive, and remove any temporary local attachments before returning.
- [x] Report example resource names/IDs for missing or unsupported items, and identify the notebook/page/attachment when local attachment storage fails. (Full test execution pending.)
- [ ] Complete real-world Joplin archive acceptance on Windows, macOS and Linux.
- [ ] Preserve the original source archive and never overwrite existing notebooks without explicit confirmation.
- [ ] Add regression fixtures for malformed archives, path traversal, oversized files, missing resources, duplicate IDs, corrupt data and interrupted imports.
- [ ] Keep Brightdesk project backup/restore and attachment integrity checks working across schema upgrades.

## 8. Reference review — what to use and what not to use

### NoteCraft

Useful concepts to evaluate and implement in Brightdesk's own design include its Office-style ribbon, notebook/page organisation, tags, drawing/ink, proofing, native desktop workflows, safer rich-format paste, Joplin archive import, documented limitations and cross-platform testing.

The supplied v0.0.33 release is explicitly described by its authors as an alpha/nightly build whose folder format may change; its authors advise keeping backups, and the listed desktop builds are unsigned. The comparison URLs require a direction correction: the supplied `v0.0.34...v0.0.33` link is backwards and returns no changed files because v0.0.33 is 34 commits behind v0.0.34. The forward comparison `v0.0.33...v0.0.34` contains 34 commits and 158 changed files. The supplied `v0.0.35...v0.0.33` comparison reports 57 commits and 300 changed files with v0.0.33 ahead of the v0.0.35 tag; a GitHub release lookup for v0.0.35 returns no published release, so it is an older comparison base, not a later published release. The v0.0.34 release was published on 12 December 2026, after v0.0.33 on 11 December 2026.

The review separates product features from translations, documentation, CI, packaging, platform-specific fixes and vendor changes. The v0.0.34 range includes dotted paper (small/medium/large square grids and a triangular dot lattice), RTL list editing fixes, touch/pen interaction corrections, locked-page preservation, archive symlink rejection, localisation and licence/advisory checks. The earlier range includes the Joplin importer, HTML paste fidelity, editor/caret fixes, File screen redesign, dictionary/localisation updates, installer work and third-party cloud-folder discovery. Brightdesk already has a local Joplin importer, sanitised rich-format paste, notebook navigation, local attachments, drawing, proofing and page templates in PR #62; these are not copied or duplicated. Dotted paper was the next confirmed gap and is now implemented natively in PR #62 (see section 35).

**Explicit exclusions:** NoteCraft's `crates/store/src/cloud.rs` detects folders used by OneDrive, Google Drive, Dropbox, kDrive, Nextcloud, ownCloud and iCloud Drive. It does not itself operate those cloud services, but adopting this third-party-folder storage model would conflict with the Brightdesk requirement for a Brightdesk-owned optional online service and no consumer-cloud dependency. Do not port it. Rust-only Android, FreeBSD or web targets and NoteCraft's runtime are outside the Brightdesk Notes desktop scope. NoteCraft's README identifies its source as MIT OR Apache-2.0; any future source reuse requires checking the exact file's licence, notices, dependencies and compatibility. The patterned-paper feature here is an independent Brightdesk CSS implementation of a workflow idea; no NoteCraft code, fonts, icons or artwork were copied.

**Explicit exclusion:** NoteCraft's `crates/store/src/cloud.rs` detects local folders belonging to OneDrive, Google Drive, Dropbox, kDrive, Nextcloud, ownCloud and iCloud Drive. Its own comments say NoteCraft does not talk to those cloud services. This is not the first-party online sharing system requested for Brightdesk and must not be adopted as Notes' sharing architecture.

### onenote.rs

This is a read-only Rust parser for OneNote `.one` and `.onetoc2` files, including documented structures and additional ink/equation content. Its useful contribution is a reference for the future import-only compatibility work, subject to the MPL-2.0 licence review above. It is not a sync service or a OneNote writer.

### I-SUCCESS

I-SUCCESS is an adaptive practice/learning product rather than a notebook editor. No direct Notes feature or code dependency is justified by this review. Keep its separate product scope separate.

## 9. Verification and release gates

- [x] PR #62 was merged to `main` at the owner's direction. This does not waive the outstanding exact-head test, CI, compatibility and native installer acceptance gates below.
- [ ] Check the private repository's GitHub Actions included-compute balance and any stop-usage budget before expecting hosted runners to start; run only within the remaining included allowance and do not enable paid overage.
- [ ] Keep all required checks on GitHub-hosted runners. Do not make the private Notes repository public or introduce a developer-owned/self-hosted Mac runner as a workaround.
- [ ] Run the repository's native `npm test` suite and focused Notes tests on the exact reviewed commit.
- [ ] Fix the current GitHub Actions runner/job-start blocker; an empty step list or missing log is not a test pass and is not proof of a source-code failure.
- [ ] Test offline mode with network access disabled, including app restart and backup/restore.
- [ ] Test online mode with at least two devices and two distinct people, covering Viewer/Editor/Owner permissions, invitation expiry, revocation, key access, conflicts and service failure.
- [ ] Run native application and installer acceptance on Windows, macOS and Linux. No platform is complete based only on source inspection or a configured build target.
- [ ] Complete accessibility and security review before enabling online sharing for customers.
- [ ] Do not merge to `main` or publish a release until exact-head checks and release gates pass.

## Source references

- [NoteCraft README](https://github.com/AlienTechSoftware/notecraft)
- [NoteCraft v0.0.33 release](https://github.com/AlienTechSoftware/notecraft/releases/tag/v0.0.33)
- [NoteCraft v0.0.34 comparison supplied for review](https://github.com/AlienTechSoftware/notecraft/compare/v0.0.34...v0.0.33)
- [NoteCraft v0.0.35 comparison supplied for review](https://github.com/AlienTechSoftware/notecraft/compare/v0.0.35...v0.0.33)
- [onenote.rs parser](https://github.com/msiemens/onenote.rs) (canonical upstream reviewed; MPL-2.0)
- [I-SUCCESS](https://github.com/AlienTechSoftware/i-success)
- [Brightdesk Notes master issue #61](https://github.com/conz20/Brightdesk-Notes/issues/61)
- [Brightdesk Notes implementation PR #62](https://github.com/conz20/Brightdesk-Notes/pull/62)


## 24. Local text-attachment search follow-up (12 December 2026)

- [x] Extend notebook-wide search to include supported local TXT, Markdown, CSV and JSON attachments.
- [x] Read attachment text only through the sender-checked main-process bridge; do not expose attachment filesystem paths to the renderer.
- [x] Enforce a 1 MB per-file text-search limit, a 20 MB aggregate per-query budget and a 1,000-file query cap; verify the stored file size and SHA-256 before decoding.
- [x] Reject unsupported extensions and invalid UTF-8; skip unreadable/corrupt files and show a summary to the user.
- [ ] Run the committed attachment-store and UI integration tests on the exact PR head.
- [ ] Verify search performance and accessibility with large notebooks and keyboard/screen-reader navigation.


## 25. Clear offline-only mode indicator (12 December 2026)

- [x] Show an always-visible **Offline mode** status in the Notes notebook navigation.
- [x] Explain in plain language that notebooks stay on this device and sync/sharing are not active in the current build.
- [x] Add accessible status semantics and translations for English (Australia), French, German and Spanish.
- [ ] Run the UI integration test and full language-pack validation on the exact PR head.
- [ ] Verify the state remains clear with networking disabled and at all supported desktop window sizes.


## 26. Local page reminders (12 December 2026)

- [x] Store one optional reminder date/time on each page and validate it as a canonical UTC timestamp.
- [x] Provide date/time and clear controls in the page header, plus an overdue status.
- [x] Deliver a native desktop notification when the reminder becomes due while Brightdesk Notes is running; keep the data local and offline.
- [x] Rebuild scheduled reminders when Notes starts, the Notes app is opened, or a Brightdesk project is opened.
- [x] Enforce page edit permission for setting and clearing reminders.
- [x] Add bounded reminder scheduling, duplicate/invalid input checks and scheduler/service/UI regression tests.
- [ ] Run the committed reminder tests and full npm test suite on the exact PR head.
- [ ] Verify Windows, macOS and Linux native notification behaviour and notification settings.
- [ ] Evaluate recurring reminders and background alerts while Notes is closed as separate future requirements.


## 27. Built-in offline page templates (12 December 2026)

- [x] Add Blank, Meeting notes, Project plan and Study notes page templates.
- [x] Keep template content as ordinary editable page HTML/text; templates are built into Brightdesk Notes and need no network access.
- [x] Keep new subpages blank even when another page template is selected.
- [x] Add accessible template selection and English (Australia), French, German and Spanish labels.
- [x] Add unit and UI regression coverage for template data, independent copies, invalid template IDs, page creation wiring and language-pack contracts.
- [ ] Run the template tests and full npm test suite on the exact PR head.
- [ ] Verify template picker accessibility and layout at supported desktop window sizes.
- [ ] Review page background/colour templates separately; no backgrounds are included in this change.


## 28. Safe page background presets (12 December 2026)

- [x] Save one page background colour with each page; default new and legacy pages to white.
- [x] Offer six fixed Brightdesk background presets and apply the selected colour to the page editing canvas.
- [x] Validate the palette in the Notes service and reject arbitrary CSS values in imported or updated notebook data.
- [x] Enforce page edit permission before changing a page background.
- [x] Add service/UI regression tests and translations in English (Australia), French, German and Spanish.
- [ ] Run the committed service/UI tests and full npm test suite on the exact PR head.
- [ ] Verify page background contrast, screen-reader naming and responsive layout on Windows, macOS and Linux.


## 29. Basic offline equation insertion (12 December 2026)

- [x] Add a Notes Insert-ribbon command that asks for a linear mathematical expression and inserts it at the current editor selection.
- [x] Support inline powers with `^` and subscripts with `_`; support braced groups such as `x^{n+1}` and `x_{i+1}`.
- [x] Limit formulas to 500 characters and reject empty, multiline, incomplete or malformed script notation.
- [x] Escape visible formula text and accessible labels; do not interpret formula input as HTML.
- [x] Store equations as ordinary local page markup with a non-editable atomic formula span and an accessible math role/label.
- [x] Preserve only the exact equation class/role/label/non-editable attributes through Notes HTML sanitisation; flatten unexpected nested active/unsupported markup.
- [x] Load the formatter locally before the Notes renderer; add no external script, network request or package dependency.
- [x] Add unit and UI regression tests and translated command/prompt/accessible labels in en-AU, fr-FR, de-DE and es-ES.
- [x] Update the product README and this delivery checklist.
- [ ] Execute the equation unit test, Notes UI integration test and full `npm test` suite on the exact PR head.
- [ ] Verify equation insertion, save/reopen, copy/paste, keyboard use, screen-reader announcements and zoom in native Windows, macOS and Linux desktop builds.
- [ ] Evaluate a full visual equation editor, fractions, matrices, calculus layouts, and equation editing as separate future work; this basic inserter does not provide them.


## 30. Native page printing (12 December 2026)

- [x] Add a translated **Print page** command to the Notes Home ribbon.
- [x] Save the active page locally before invoking the native desktop print dialog.
- [x] Apply a temporary Notes-only print layout and restore the normal screen layout after the print dialog closes or errors.
- [x] Keep the page title and page content; hide notebook navigation, editing controls, tags/reminders, version history, backlinks, attachment/access panels and drawing controls from the print output.
- [x] Keep embedded images within page width, preserve readable code wrapping, avoid splitting table rows where the print engine permits, and keep equation backgrounds transparent.
- [x] Translate the command in en-AU, fr-FR, de-DE and es-ES; require it in the shared Notes translation contract.
- [x] Add UI regression assertions for saving before print, system print invocation, selected-page layout and locale contract coverage.
- [x] Keep printing local and use the operating system's available printers; add no PDF conversion product, external service or network request.
- [ ] Execute the Notes UI integration test and full `npm test` suite on the exact PR head.
- [ ] Verify print preview, page breaks, margins, tables, images and colour/background behaviour with physical or OS-provided printers on Windows, macOS and Linux.
- [ ] Verify keyboard operation and screen-reader access to the Print page command in native desktop builds.


## 31. Notes Review tab and local proofing (12 December 2026)

- [x] Add a Notes **Review** ribbon tab.
- [x] Enable the operating-system spell checker in the editable Notes page by default, with a toggle to turn it on/off.
- [x] Expose the toggle state with an accessible pressed state and translated status message.
- [x] Apply the selected proofing language to the Notes editor through the existing document-language update.
- [x] Add a word-count command for the current Notes page.
- [x] Surface the existing protected local dictionary engine as **Check with dictionary** when a bundled dictionary is installed.
- [x] Route the local dictionary result/error status to the visible workspace status when Notes is active.
- [x] Keep dictionary processing on the device through the sender-checked desktop IPC and local DictionaryService. No page content is sent to a remote service. The dictionary engine caps each check at 200,000 characters and returns bounded misspelling results.
- [x] Add UI regression assertions and language contract/translation entries for en-AU, fr-FR, de-DE and es-ES.
- [x] Update README and the master issue.
- [ ] Execute the Notes UI integration test and full `npm test` suite on the exact PR head.
- [ ] Verify native OS underlining, custom dictionary results, language switching, keyboard use, screen-reader announcements and large-page responsiveness on Windows, macOS and Linux.
- [ ] Review dictionary catalogue delivery and actual installed dictionary coverage separately; this change does not add new dictionary files or enable online dictionary downloads.


## 32. Local OneNote import research (12 December 2026)

- [x] Confirm official MS-ONESTORE format coverage and Microsoft's current OneNote web export restrictions.
- [x] Identify the canonical parser repository as msiemens/onenote.rs; correct the earlier AlienTechSoftware/onenote.rs reference.
- [x] Review upstream parser revision ffa522cf6972d534266125b87b42262f1adea56e, crate version 2.1.1, Rust edition/MSRV, public API, read-only behaviour and security changelog.
- [x] Confirm the parser exposes useful typed content for notebook/section hierarchy, page text, styling, lists, tables, note tags, links, pictures, attachments, ink/recognition and inline equations.
- [x] Review MPL-2.0 obligations and record source/notice conditions; do not treat this technical review as final legal approval.
- [x] Inspect the upstream .onepkg CAB path and identify the in-memory entry buffering concern.
- [x] Record the pre-integration Electron/Node-only build baseline. The current `main` branch now includes the pinned Rust helper and its native installer resource integration.
- [x] Record the proposed safe first pass and implementation gates in docs/ONENOTE_IMPORT_RESEARCH.md.
- [x] Implement a cross-platform Rust helper and native installer resource integration; native platform acceptance remains outstanding.
- [x] Add the pinned OneNote parser and record the separately licensed vendored helper crates and notices; independent licence review and native build verification remain release gates.
- [x] Implement bounded `.one` section and `.onetoc2` notebook import plus local `.one`/`.onetoc2` export, typed conversion, preview, staged commit/rollback and compatibility reports.
- [ ] Defer .onepkg until a bounded CAB extraction layer has file-count, compressed/uncompressed byte, per-entry, path and cancellation limits with adversarial tests.
- [ ] Complete parser fuzz/sample acceptance, Windows/macOS/Linux native helper and installer tests.

**Decision:** OneNote local import and export code is implemented on `main`, including the Electron UI, IPC bridge, typed conversion, isolated Rust helper, staged filesystem handling and regression tests. The bundled `onenote_parser` remains read-only; Brightdesk's writer uses its separately reviewed vendored format crates. The committed tests have not yet been executed on an available CI runner, and independent Microsoft OneNote open/save/reopen acceptance is outstanding. `.onepkg` remains deferred until bounded CAB extraction and adversarial testing are complete.


## 33. Bounded plain-text attachment previews (12 December 2026)

- [x] Add on-demand previews for TXT, Markdown, CSV and JSON attachments.
- [x] Reuse the trusted local text reader, strict UTF-8 decoding, stored-size validation, SHA-256 verification and 1 MB file-read limit.
- [x] Limit the displayed preview to 20,000 characters and show a translated notice when the preview is truncated.
- [x] Render content only with a text node in a plain-text preformatted region; do not parse HTML, execute content or render Markdown links/images.
- [x] Keep the renderer free of file-system paths; use sender-checked desktop IPC and the limited preload bridge.
- [x] Add store tests for normal, truncated, binary, oversized, invalid UTF-8 and checksum-mismatch cases, plus UI integration assertions.
- [x] Add translated preview/truncation labels and shared language-contract requirements for en-AU, fr-FR, de-DE and es-ES.
- [x] Keep normal attachment opening available for the full file; do not replace the original attachment.
- [ ] Execute the attachment-store and Notes UI tests and full `npm test` suite on the exact PR head.
- [ ] Verify large previews, screen-reader announcement, keyboard open/collapse and long-line wrapping in native Windows, macOS and Linux desktop builds.

**Security boundary:** these are plain-text previews only. DOCX, XLSX, PPTX, PDF, HTML, SVG, archives and other formats are not parsed or previewed by this feature. The 20,000-character display cap is in addition to the existing 1 MB verified text-read limit.


## 34. Strict Joplin item metadata validation (12 December 2026)

- [x] Require each Joplin `type_` field to be a complete non-negative safe integer; reject numeric prefixes and decimal values rather than silently coercing them.
- [x] Preserve valid notes while recording malformed item records in the bounded skipped-item report.
- [x] Add regression coverage for `type_: 1junk`, `type_: 1.5`, duplicate metadata keys, duplicate item/resource IDs, and Unix/Windows absolute or traversal paths.
- [ ] Execute the focused Joplin importer tests and full `npm test` suite on the exact PR head.
- [ ] Complete representative archive acceptance on Windows, macOS and Linux.

## 35. Offline patterned paper backgrounds (12 December 2026)

- [x] Identify the gap against NoteCraft's v0.0.34 dotted-paper update: Brightdesk already offered six solid page colours but no paper grid.
- [x] Add a page-specific **Paper pattern** setting: Plain, Small dots, Medium dots, Large dots and Triangle dots.
- [x] Keep the setting separate from the six solid background colours, so users can combine any colour with any pattern.
- [x] Store only the fixed pattern ID on each page; older pages without this field continue to display Plain without a schema-version change.
- [x] Validate pattern IDs in the Notes service and imported notebook data; reject arbitrary CSS, URLs and unrecognised values.
- [x] Enforce page edit permission before changing the pattern.
- [x] Draw patterns with local CSS gradients, with no remote assets, third-party dependencies or network requests. The square grids use 16, 24 and 32 CSS-pixel spacing; the triangular lattice uses a 32-pixel horizontal step with alternating rows.
- [x] Add English (Australia), French, German and Spanish labels and translation-contract coverage.
- [x] Add service and UI regression tests for defaults, valid patterns, invalid patterns, permission checks, CSS hooks and language packs.
- [x] Update the Notes README and reference comparison record in this PR.
- [ ] Execute the new service/UI tests and full `npm test` suite on the exact PR head. GitHub-hosted Actions has previously failed before starting any steps; an empty step list is not a test result.
- [ ] Verify pattern appearance, colour contrast, zoom, keyboard selection, screen-reader labels, native printing and page persistence/reopen on Windows, macOS and Linux.

**Verification boundary:** implementation and regression tests are committed to PR #62. The committed tests have not been executed in a repository runtime, the full suite has not passed, and no native desktop acceptance is claimed.

## 36. Free-form page canvas and movable text containers (12 December 2026)

- [x] Allow a normal page to enter an optional canvas layout without losing its existing formatted content; the existing page becomes the first container.
- [x] Add independent rich-text containers to a canvas page.
- [x] Move containers with mouse/touch pointer dragging and retain their coordinates with the page.
- [x] Resize containers with pointer interaction and retain their dimensions with the page.
- [x] Support keyboard movement and resizing with arrow keys; Shift plus an arrow uses a one-pixel adjustment, while a normal arrow uses ten pixels.
- [x] Bound coordinates to 0–20,000 px, width to 160–2,400 px and height to 100–2,000 px; cap the page at 100 containers.
- [x] Keep the geometry as fixed numeric data attributes in saved page HTML; strip runtime Move/Resize controls before saving and on paste.
- [x] Keep legacy text and rich HTML pages unchanged until the owner chooses the canvas layout; provide a Return to text layout command that preserves all container content in page order.
- [x] Add keyboard focus styling and translated accessible names in English (Australia), French, German and Spanish.
- [x] Keep the implementation local/offline with no third-party runtime, cloud service, remote asset or new package.
- [x] Make the native print layout stack canvas containers in reading order and hide editing controls.
- [x] Add geometry unit tests and Notes UI integration regression coverage.
- [ ] Execute the geometry and UI tests plus full `npm test` on the exact PR head; the private GitHub-hosted runner issue remains unresolved.
- [ ] Verify save/close/reopen, multiple containers, move/resize with mouse/touch/stylus, keyboard operation, screen readers, zoom, page-background combinations and printing in native Windows, macOS and Linux builds.

**Verification boundary:** implementation, unit/UI regression tests and documentation are committed to PR #62. The tests have not been executed by the repository's Node.js test runner, and native platform acceptance is outstanding. Do not describe this as verified or released until those checks pass.

## 37. Offline geometric drawing tools (12 December 2026)

- [x] Add Rectangle, Ellipse, Triangle, Diamond, Line and Arrow to the Notes Insert drawing ribbon.
- [x] Generate each shape as normalised points and save it through the existing Notes ink service; use the current pen colour and thickness.
- [x] Enforce the same Owner/Editor page permission, valid colour/width/coordinate bounds and 500-stroke limit as freehand drawing.
- [x] Keep the shape geometry module dependency-free, deterministic and local/offline.
- [x] Add unit tests for supported shape IDs, normalised coordinates, closed outlines, line behaviour, independent returned point data and unknown shape rejection.
- [x] Add Notes UI integration coverage and translated labels in English (Australia), French, German and Spanish.
- [x] Correct the ellipse outline to reuse the first point for exact closure rather than depending on floating-point trigonometric equality.
- [ ] Execute the committed shape unit/UI regression tests and full `npm test` suite on the exact PR head. The focused isolated shape unit test passes 4/4; that is not a repository test-suite pass.
- [ ] Verify shape visibility, overlap with handwritten ink, undo/erase, selected pen settings, touch/stylus use, keyboard accessibility and page restore on Windows, macOS and Linux.

**Verification boundary:** implementation and regression tests are committed to PR #62. Four shape geometry tests passed in an isolated Node.js test run. The committed UI test/full test suite and native desktop acceptance have not run.


## 38. Independent Brightdesk versioning and desktop platform commitments (13 December 2026)

- [x] Brightdesk Notes uses its own independent version number and release cadence. NoteCraft version numbers (including 0.0.34) are comparison references only; Brightdesk does not need to match, follow or synchronise with them.
- [x] Keep Brightdesk package metadata, release tags, changelogs and compatibility decisions under Brightdesk's own version policy.
- [x] Required desktop operating systems are Windows, macOS and Linux. Android, iOS, web and FreeBSD are outside this product target.
- [ ] Maintain platform-specific build and acceptance coverage for Windows, macOS and Linux; a configured build command or source-level inspection is not proof that a package runs.
- [ ] Verify installation, launch, local notebook storage, attachments, printing, updates and clean uninstall on each supported operating system.
- [ ] Verify architecture-specific release artifacts and document any genuine OS limitation without silently reducing feature parity on another platform.
- [ ] Keep the Notes core and notebook format portable across the three desktop operating systems; isolate OS-specific behaviour behind the existing Electron/main-process boundary where appropriate.


## 39. Read-only page source inspection (13 December 2026)

- [x] Add a **View page source** action to the active Notes page.
- [x] Show a structured JSON snapshot of the saved page record, notebook/section location, page metadata, tags, reminder and appearance settings, drawing-stroke count, attachment metadata/checksums, and version summaries.
- [x] Keep the inspector read-only: opening it does not call the page save, persist, import or update paths.
- [x] Display source as a read-only text area; saved HTML is shown as text and is never rendered or executed by the inspector.
- [x] Cap the displayed page-content preview at 100,000 characters and show a visible notice when it is shortened; do not change or truncate the saved page.
- [x] Exclude attachment byte payloads, local filesystem paths, access-rule person identities and older revision content from the source snapshot.
- [x] Add a standalone page-source helper and unit tests for snapshot content, privacy exclusions, truncation, invalid input and JSON formatting.
- [x] Add an accessible dialog, narrow-window styling and translated labels in en-AU, fr-FR, de-DE and es-ES.
- [x] Update the Notes README and this checklist.
- [ ] Run the committed page-source unit/UI tests and full `npm test` suite on the exact PR head.
- [ ] Verify keyboard copy/selection, screen-reader labels, long content, dialog close/focus behaviour and read-only operation in native Windows, macOS and Linux builds.

**Verification boundary:** the five new page-source helper tests passed in an isolated Node.js run (5/5). This does not establish that the committed test file or full repository suite has run. Native desktop acceptance remains outstanding.


## 40. Remaining NoteCraft comparison gaps and adoption decisions (13 December 2026)

**Already covered or separately implemented in Brightdesk Notes:** notebook/section/page organisation, nested subpages, rich-text basics, page tags, search, attachments, version checkpoints, drawing and basic shapes, safe rich-format paste, Joplin import, local proofing controls, page templates, paper patterns, basic equations, native printing, page source inspection and optional-free offline mode. These are Brightdesk implementations; no NoteCraft code or artwork was copied for the page-source inspector.

**Remaining differences confirmed by the NoteCraft README feature matrix:**

- **Diagrams and charts:** NoteCraft renders Mermaid flowcharts, sequence/class/state/ER/Gantt/mind-map diagrams and pie/bar/line charts. Brightdesk Notes now has an independent offline subset: simple acyclic flowcharts, sequence diagrams, mind maps, simple class diagrams, ER diagrams, state-transition diagrams, Gantt timelines and bar/line/pie charts (section 41). It is not full Mermaid compatibility; subgraphs, dependencies, milestones, conditional labels and imported Mermaid blocks remain open gaps. The current implementation uses a small Brightdesk grammar and local SVG DOM rendering without a third-party runtime. Any future expansion still needs licence, dependency, CSP/sandbox, sanitisation and offline review.
- **Full mathematics:** NoteCraft offers a much broader TeX/KaTeX-style renderer. Brightdesk now has a bounded local formatter for powers, subscripts, nested fractions, square roots, common Greek letters and operators. It remains a limited single-line expression format, not a full TeX/KaTeX/MathML renderer or visual formula editor. Matrices, aligned environments, display math, equation numbering, custom commands and arbitrary macros remain open gaps.
- **Advanced ink:** NoteCraft describes lasso selection, moving/resizing/rotating/restyling ink, pressure-aware pens, highlighters, rulers, automatic shapes and ink-to-text/shape. Brightdesk now has bounded lasso selection, grouped movement, proportional resizing and 15-degree rotation in addition to freehand strokes, six geometric shapes and whole-stroke tap erasing. Ink restyling, pressure-aware tools, highlighters, rulers and ink-to-text/shape remain open gaps. Future transformations must go through permission-checked Notes service operations and retain bounded stroke/point limits.
- **Voice and recording:** NoteCraft describes local dictation plus audio/video recording, but its own gap notes say real recognition and Windows/macOS device acceptance remain unverified. Brightdesk has no equivalent voice pipeline yet. Do not copy a bundled recogniser/model blindly; review executable provenance, model and asset licences, package size, microphone permissions, local-only processing, failure handling and all three desktop targets first.
- **Page formats:** NoteCraft supports HTML and CommonMark/GFM as first-class page formats. Brightdesk Notes keeps its existing sanitised HTML notebook storage. Local Markdown `.md` page import/export is now implemented as a file interchange path with a defined, bounded syntax subset; it does not add a live Markdown editor or per-page Markdown storage format. See `docs/NOTES_MARKDOWN_INTEROPERABILITY.md`. Do not silently rewrite existing page content.
- **OCR:** NoteCraft's ATTRIBUTION.md records separate `ocrs` ONNX detection/recognition model files under CC BY-SA 4.0. Brightdesk has not adopted these model files. Any OCR adoption requires a separate review of model provenance, attribution, licence obligations, local processing, size and platform packaging; do not copy brand artwork or bundled assets as part of a code-port.

**Adoption rule:** use the NoteCraft feature matrix to identify capabilities, not as proof that every advertised feature is fully verified. Prefer a small, independently testable Brightdesk implementation over importing a Rust-only runtime or adding a large native/model dependency without a clear cross-platform need.

**Suggested next engineering order:** (1) expand the first limited offline diagram/chart increment toward additional safe diagram types, (2) advanced ink selection and manipulation, (3) fuller equation rendering, (4) Markdown interoperability, then (5) local voice/recording and OCR after their package/licence/device gates. This is a proposed order, not a claim that these features have been fully implemented.


## 41. Offline diagrams, mind maps and chart insertion (14 December 2026)

- [x] Add a dependency-free Notes diagram module, loaded locally before the Notes editor.
- [x] Add a simple acyclic flowchart syntax with left-to-right and top-to-bottom layouts, text labels and directed connections.
- [x] Add sequence diagrams with inferred participants, solid/dashed lines and arrow/no-arrow message directions.
- [x] Add indented mind maps with one root, nested children, readable tree layout and fixed node/depth limits.
- [x] Add class diagrams with named classes, plain-text members, simple association/dependency/link relationships and fixed class/member/relationship limits.
- [x] Add ER diagrams with declared entities, bounded attributes, one-to-one/optional/many cardinality markers and fixed entity/attribute/relationship limits.
- [x] Add state-transition diagrams with inferred or declared states, initial/final markers, labelled transitions and fixed state/transition limits.
- [x] Add Gantt timelines with section headings, strict ISO calendar dates, labelled task bars and fixed task/section/duration limits.
- [x] Add bar, line and pie chart syntax with bounded labels and non-negative numeric values.
- [x] Enforce source length, line length, node, edge, participant, message, point, state, transition, task, section, date, duration, label, title and numeric bounds; reject malformed input, duplicate chart labels, conflicting node labels and cyclic flowcharts.
- [x] Render previews with locally generated SVG DOM elements and text nodes; do not parse user labels as HTML, use SVG `innerHTML`, load external resources or execute scripts.
- [x] Store only the validated text source in the page. Rebuild the SVG preview on page render and remove the runtime preview before saving.
- [x] Keep page export HTML source-based: include validated diagram source, omit generated SVG preview and retain notebook page records in the notebook export.
- [x] Print rendered diagram graphics while hiding their source text and Edit source controls; avoid splitting diagram preview blocks across printed pages where the print engine permits.
- [x] Extend the Notes HTML sanitiser to preserve only the recognised diagram source element when its parsed source type matches its stored type.
- [x] Add Insert-ribbon insertion and an Edit source control; invalid edits leave the saved diagram source unchanged.
- [x] Add translated insertion, edit and status labels in en-AU, fr-FR, de-DE and es-ES.
- [x] Document the first-version syntax, limits, exclusions, storage and privacy boundaries in `docs/NOTES_DIAGRAMS.md`; update the README.
- [ ] Run diagram parser, Notes UI integration and full `npm test` suites through the repository's own Node test runner on the exact PR head.
- [ ] Verify save/reopen, edit, delete, clipboard/paste sanitisation, keyboard operation, accessible names, zoom and large-page performance on Windows, macOS and Linux.
- [ ] Consider full Mermaid syntax and additional diagram families only after the limited first version passes its security, accessibility and platform gates.

**Verification boundary:** all 35 diagram parser/renderer test bodies passed in an isolated JavaScript harness. The targeted Notes UI diagram insertion/save/edit, print and export test bodies also passed (3 tests). The full 55-test UI file and repository `node --test`/`npm test` run remain outstanding; native desktop acceptance and release are not claimed. No third-party diagram dependency or NoteCraft runtime/code/artwork was added.


## 42. Lasso selection and grouped ink movement (14 December 2026)

- [x] Add bounded lasso geometry that selects strokes wholly inside or crossing the lasso polygon.
- [x] Limit lasso input to 512 normalised points and reject invalid coordinates.
- [x] Highlight selected strokes and preview the complete group movement before saving.
- [x] Translate selected strokes as one group, clamp the movement to keep all points inside the page and round coordinates to six decimal places.
- [x] Scale the selected stroke group proportionally around its shared centre, limiting growth when page edges would otherwise be crossed.
- [x] Rotate the selected stroke group in 15° increments, applying a uniform fit factor where needed to keep every point inside the page.
- [x] Save moved points through a new Notes service operation with page edit permission checks, unique valid stroke indexes, unchanged point counts and coordinate validation.
- [x] Validate updates before applying any changes so an invalid member cannot partially move the selection.
- [x] Add Lasso select, Clear selection, Larger, Smaller and 15° rotation controls, page-specific selection state, arrow-key movement (Shift for larger nudges), Escape to clear selection, pointer-cancel rollback and translated labels/status in en-AU, fr-FR, de-DE and es-ES.
- [x] Add pure geometry, service permission/atomicity and UI integration tests.
- [ ] Run the Notes canvas, Notes service, Notes UI integration and full `npm test` suites through the repository's own Node test runner on the exact PR head.
- [ ] Verify lasso selection and moving with mouse, touch and stylus on Windows, macOS and Linux; test 500 strokes, dense point clouds, page changes, pointer cancellation and high-DPI displays.

**Verification boundary:** all 16 canvas geometry/transform test bodies and all 65 Notes service test bodies passed in isolated JavaScript harnesses against the fetched source. This is not the repository's `node --test` run. UI integration tests and native desktop acceptance remain outstanding.


## 43. Bounded offline equation formatter (14 December 2026)

- [x] Extend the local equation parser with nested braced groups, stacked fractions, square roots and nested powers/subscripts.
- [x] Add a fixed TeX-style command allow-list for common Greek letters, operators, set/logic symbols, infinity, sums, products and integrals; reject unknown commands.
- [x] Keep equation source bounded to 500 characters, script groups to 160 characters and nesting to eight levels.
- [x] Escape literal text and emit only fixed safe equation HTML structures.
- [x] Tighten the Notes HTML sanitiser to retain only allow-listed nested fraction/root/text spans and plain sup/sub elements under a valid accessible equation wrapper.
- [x] Add local fraction/root/text styles and update equation prompt translations in en-AU, fr-FR, de-DE and es-ES.
- [x] Add `docs/NOTES_EQUATIONS.md`, README coverage, unit tests and UI sanitizer integration checks.
- [ ] Run equation unit/UI tests and full `npm test` on the exact PR head.
- [ ] Verify formula editing, copy/paste, screen-reader output, print/export appearance and round-trip save/reopen on Windows, macOS and Linux.
- [ ] Evaluate a full TeX/MathML visual editor only after dependency, licence, accessibility, offline and native-platform gates are clear.

**Verification boundary:** 9 equation, 31 diagram, 16 canvas and 65 Notes service test bodies (121 total) were executed against the fetched repository sources in isolated JavaScript harnesses and all passed. The harness uses compatible assertion and browser-context shims; it is not the repository's `node --test` or full `npm test` run. UI integration tests and native Windows/macOS/Linux acceptance remain outstanding.


## 44. Automatic cross-platform test matrix (14 December 2026)

- [x] Add `.github/workflows/cross-platform-tests.yml` for pull requests and pushes to `main` that change executable source, tests, scripts, dependencies or workflow configuration.
- [x] Run the repository-required Node.js `24.22.2` runtime on `ubuntu-latest`, `windows-latest` and `macos-latest`.
- [x] Verify the exact Node runtime, dependency lock and third-party licence inventory before running `npm test`.
- [x] Pin the GitHub Actions checkout and setup-node actions to the same reviewed commit SHAs used by the existing installer workflow.
- [x] Keep this workflow test-only: it does not create installers, publish releases, upload source artifacts or change product release settings.
- [ ] Confirm all three matrix jobs complete successfully for the latest PR head; a workflow file or syntax check is not proof of a passing hosted run.
- [ ] Keep native installer builds and install/uninstall acceptance as a separate release workflow and platform-specific verification gate.

**Verification boundary:** the workflow has been committed, but no Actions run has yet been returned for the latest PR head. Cross-platform CI is configured, not yet verified as passing.


## 45. Local Markdown page import and export (14 December 2026)

- [x] Add a bounded local Markdown-to-HTML converter and HTML-to-Markdown exporter with no runtime package or network dependency.
- [x] Support headings, paragraphs, emphasis, inline/fenced code, safe links, ordered/unordered/task lists, blockquotes, horizontal rules and simple pipe tables.
- [x] Treat raw HTML as literal escaped text, remove unsafe link destinations, and convert Markdown images to a visible placeholder instead of fetching remote resources.
- [x] Add a 2 MB character limit to the converter and a 10 MB file-size limit to the page importer; use strict UTF-8 decoding.
- [x] Add a preview-confirmed import action that creates a new page in the active section without replacing existing notebook content.
- [x] Add a current-page Markdown/text export action through the existing native save dialog; retain diagram source as a fenced code block and exclude generated SVG previews.
- [x] Restore valid exported `brightdesk-diagram` fences as editable validated Notes diagram source during Markdown import; leave invalid or unsupported fences as ordinary code.
- [x] Keep the saved notebook schema and HTML page storage unchanged; no second page-format runtime is introduced.
- [x] Translate Markdown controls and status messages in en-AU, fr-FR, de-DE and es-ES.
- [x] Document supported syntax, limitations, security boundaries and the HTML-storage decision in `docs/NOTES_MARKDOWN_INTEROPERABILITY.md`.
- [ ] Run the Markdown converter, Notes UI integration and full `npm test` suites through the repository's Node test runner on the exact PR head.
- [ ] Verify Markdown import/export with representative Markdown files, links, tables, diagrams, equations, keyboard/screen-reader use and large files.
- [ ] Verify native open/save dialogs and the import/export workflow on Windows, macOS and Linux.

**Verification boundary:** all 13 committed Markdown converter test bodies passed in an isolated JavaScript harness. The two targeted Markdown UI integration tests (page import/export and Brightdesk diagram-fence restoration) passed in an isolated source harness; the changed renderer, converter and UI test file parsed successfully. This is not the repository's `node --test`/full `npm test` run or native desktop acceptance.


## 46. OneNote local-file staging boundary (14 December 2026)

- [x] Review the published `onenote_parser` 2.1.1 source, changelog, file support, parser reports, path checks, `.onepkg` implementation and MPL-2.0 licence.
- [x] Decide on an isolated Rust helper process instead of a Node-API/native addon; record the protocol, packaging, licence and security gates in `docs/adr/0001-onenote-import-rust-helper.md`.
- [x] Add a local staging module for a selected `.one` file or `.onetoc2` notebook folder; copy only regular `.one`/`.onetoc2` files, preserving nested group paths.
- [x] Reject symlinks, special files, non-portable components, case-insensitive path collisions and files that change while being copied.
- [x] Enforce initial staging limits: 128 MiB per file, 256 MiB total, 10,000 OneNote files, 20,000 directory entries and 32 directory levels.
- [x] Add regression tests for staging, nested folders, symlinks, size/count/depth limits, case collisions, non-portable names, empty notebooks and cleanup.
- [x] Add the Node-side helper client with fixed platform path resolution, strict relative input validation (including parent-directory symlinks), no-shell launch, minimal environment, operation-matched result validation, bounded title/warning metadata, stdout/stderr caps, timeout and cancellation.
- [x] Document the target request/result, typed page blocks, attachment manifest, warning records and resource controls in `docs/ONENOTE_HELPER_PROTOCOL_V1.md`.
- [x] Test mismatched result types, malformed warning metadata, traversal/symlink paths, non-zero process exits, timeouts, cancellation and packaged/development binary path selection.
- [x] Add the Rust helper crate and pin `onenote_parser = "=2.1.1"` in its Cargo manifest.
- [x] Implement the initial Rust request parser, local `.one` / `.onetoc2` parser path, section-group tree, page metadata, rich-text run metadata and simple table conversion in source.
- [x] Retain the upstream MPL-2.0 licence text and create a dedicated third-party notice for the parser dependency.
- [x] Add the shared Cargo lockfile-generation job and Rust format/test/Clippy/release-build matrix to the existing installer workflow so it can run for the open PR.
- [ ] Commit the generated Cargo.lock and confirm the actual workflow and three platform build results.
- [x] Add native desktop resource packaging configuration for the compiled Rust helper and make platform installers download the matching Rust matrix artifact.
- [x] Add bounded raster-image and embedded-file streaming, strict main-process attachment path/size/signature/SHA-256 validation and typed local attachment-store integration.
- [x] Add bounded editable OneNote ink-stroke conversion into the existing Notes model, with page-level limits and explicit approximate-placement warnings.
- [ ] Complete fixture-based/native verification of the full typed result.
- [x] Add the Notes import preview/confirm UI, warning report, atomic notebook commit/rollback and in-dialog cancel control; helper process timeout/cancellation is enforced.
- [ ] Verify real OneNote fixtures, malformed input, symlink/path traversal attempts, resource limits, and desktop acceptance on all three operating systems.

**Verification boundary:** staging/helper-client suites were previously run as focused tests. The current OneNote converter (15/15), selected helper-boundary checks (6/6) and targeted OneNote UI source-regression checks (3/3) passed in isolated harnesses. These do not replace the repository-required Node.js 24.22.2 full `npm test` run. Rust code and the three-platform matrix are present, but no Cargo.lock has been committed and no current Rust CI result has been returned; the Rust source, Windows/macOS filesystem handling and native packaging remain unverified. The helper resource is configured for installer packaging, but no helper binary has yet been verified in an installer.


## 47. Preview-first OneNote import path and helper packaging (14 December 2026)

- [x] Add a native main-process file picker for local .one and .onetoc2 inputs only.
- [x] Stage source files and notebook folders into a private temporary directory; reject symlinks, special files, path collisions, non-portable names and files that change while being copied.
- [x] Invoke the Rust helper through the absolute platform-specific executable path with shell=false, a minimal environment, protocol validation, output limits, timeout and cancellation support.
- [x] Clean the temporary staged copy in a finally path after success or failure.
- [x] Convert the helper's typed result into a separate Brightdesk Notes notebook, retaining section-group and page hierarchy, safe rich text, simple tables, page tags and valid timestamps.
- [x] Escape all imported text and construct only allow-listed Notes HTML; allow safe HTTP/HTTPS/mailto links and never auto-open them.
- [x] Convert supported OneNote ink paths to editable Notes strokes with bounds, relative-position normalisation and explicit warnings for approximate page placement/pen effects; leave invalid or unsupported objects as visible warnings rather than injecting parser HTML or silently dropping them.
- [x] Preview notebook, section, group, page and warning counts before confirmation; add the imported notebook only after user approval and validate the combined Notes workspace before persistence.
- [x] Add UI translation keys for en-AU, fr-FR, de-DE and es-ES.
- [x] Add per-platform helper artifact download to installer jobs and package the executable as an extra resource in Brightdesk Notes.
- [ ] Commit a generated Cargo.lock and verify cargo fmt --check, cargo test, cargo clippy and release builds on Ubuntu, Windows and macOS.
- [ ] Verify that the published installer contains the matching helper executable and that the helper launches correctly from the installed app on all three operating systems.
- [x] Add bounded image/file extraction, generated private staging paths, main-process byte/path/signature verification, SHA-256 and trusted local attachment storage with page links and rollback cleanup.
- [x] Convert bounded page-level and outline-level ink paths into editable Notes strokes; retain recognized text and warn that exact page placement and some pen effects are approximate.
- [ ] Run licensed real-world .one and .onetoc2 fixtures and compare hierarchy, formatting, tables, tags, page ordering and timestamps.
- [ ] Keep .onepkg deferred until bounded CAB extraction has independent adversarial limits and tests.

**Verification boundary:** all 15 OneNote converter tests, six selected helper attachment/ink boundary checks and three targeted UI source-regression checks passed in isolated JavaScript harnesses. The full helper and attachment-store test files remain unrun through the native repository runner. This is not the repository's required Node.js 24.22.2 npm test run. The native Rust crate has not been compiled and no current GitHub Actions result has been returned for this exact head. Native Windows/macOS/Linux installer acceptance is not claimed.

## 48. OneNote embedded image and file attachment extraction (14 December 2026)

- [x] Stream parser image and embedded-file readers in the Rust helper rather than materialising whole OneNote source files or embedding binary bytes in JSON stdout.
- [x] Write extracted payloads only to generated UUID paths beneath the private staging root; never use OneNote source filenames as output paths.
- [x] Enforce 10 MiB per attachment, 20 MiB total extracted bytes and 100 attachments per import in the helper and Node result boundary.
- [x] Support raster image formats PNG, JPEG, GIF and WebP; try the parser's browser-compatible web-picture fallback when the primary image representation is unavailable or unsupported.
- [x] Validate helper metadata/references, fixed relative paths, staging containment, symlink and regular-file status, declared size, actual byte count, image signatures and SHA-256 in the Node main process.
- [x] Convert image and embedded-file blocks to safe page labels and page-to-attachment assignments; keep binary payloads out of page HTML.
- [x] Copy extracted bytes through the existing trusted Notes attachment store, with a second imported-image signature check and links on the owning page.
- [x] Roll back attachment files already stored if a later attachment save or notebook validation fails; preserve the original Notes workspace.
- [x] Add 15 OneNote conversion test bodies, helper metadata/path/size/ink tests, attachment-store image signature coverage and targeted UI attachment/ink regressions.
- [ ] Run the OneNote helper and attachment-store test suites with the repository's Node.js 24.22.2 test runner on the exact PR head.
- [ ] Commit Cargo.lock and pass Rust formatting, cargo test, Clippy and Windows/Linux/macOS universal helper builds.
- [ ] Verify with licensed .one/.onetoc2 fixtures containing images/files, malicious filenames, missing/corrupt payloads, size-limit cases, cancellation and rollback.
- [ ] Verify editable ink conversion against real OneNote handwriting fixtures and complete native Windows/macOS/Linux import acceptance.

**Verification boundary:** all 15 OneNote converter test bodies passed in an isolated JavaScript harness; six selected helper-boundary checks and three targeted OneNote UI source-regression checks also passed. The full Node test runner, Rust compiler/test/Clippy matrix, Cargo.lock commit, real OneNote image/file/ink fixture import and native desktop acceptance remain outstanding. Do not describe the feature as released or fully verified.

## 49. OneNote editable handwriting import (14 December 2026)

- [x] Extract ink paths from page-level and outline-level OneNote ink containers, including nested child groups.
- [x] Convert delta-coded stroke paths to absolute point pairs and preserve their page-origin group offsets without double-applying nested offsets.
- [x] Enforce 500 strokes, 5,000 points per stroke and 100,000 total points per page in the Rust helper and Node response validator.
- [x] Reject malformed colours, widths, point arrays, non-finite coordinates and coordinates outside the defined safe magnitude.
- [x] Preserve supported RGB colour, bounded width and relative stroke geometry; normalise the combined page bounds into the existing Notes ink canvas while preserving aspect ratio.
- [x] Assign imported strokes to page.inkStrokes so the existing Notes canvas, selection, grouped move, resize, rotation and erase functions can use them.
- [x] Retain parser-recognised handwriting text where available and show a page-level warning that exact OneNote placement and some pen effects are approximate.
- [x] Add converter tests for editable path preservation, malformed coordinates and stroke-limit rejection; add helper-boundary tests for stroke metadata and page point budgets; add a Notes UI regression for the existing ink canvas render path.
- [ ] Run the updated OneNote converter/helper/UI suites with the repository's Node.js 24.22.2 test runner on the exact PR head.
- [ ] Verify with real OneNote handwriting fixtures, nested ink groups, multiple pages, pen colours/widths, malformed strokes and maximum-size pages.
- [ ] Complete Cargo lockfile, Rust format/test/Clippy, universal Windows/macOS/Linux helper builds and native handwriting acceptance.

**Verification boundary:** all 15 OneNote converter test bodies, six selected helper-boundary checks and three targeted UI source-regression checks passed in isolated JavaScript harnesses. This is not the repository's full Node.js 24.22.2 test run or a Rust build. Exact OneNote page placement, transparency and some pen effects remain approximate; real-fixture, Cargo and native platform acceptance remain outstanding. Do not claim pixel-perfect OneNote fidelity or released import support.


## 50. OneNote inline math fidelity boundary (14 December 2026)

- [x] Detect paragraphs containing parser-exposed OneNote math inline objects.
- [x] Preserve available rich-text paragraph content and add a page-scoped `inline_math_not_reconstructed` warning rather than silently dropping the structural tokens or inventing a formula.
- [x] Document the parser API limitation and the use of Brightdesk's existing local equation composer for manual reconstruction.
- [ ] Add a position-aware math token representation to the parser/helper protocol only when the source offsets and token ordering are demonstrably reliable.
- [ ] Add licensed .one fixtures covering fractions, radicals, scripts, delimiters, matrices and nested math structures before implementing a formula reconstruction layer.

**Verification boundary:** source implementation and documentation have been reviewed, but no real OneNote equation fixture has been parsed. Full math fidelity is not claimed.


## 51. Persistent OneNote import report page (14 December 2026)

- [x] Persist recoverable OneNote parser and conversion warnings as a dedicated page inside the imported notebook rather than leaving them only in a transient confirmation dialog.
- [x] Include warning scope, affected source page title/ID where available, warning code and message.
- [x] Escape every report field and construct only fixed Notes HTML markup; never trust parser-supplied HTML.
- [x] Keep the imported notebook's first content page selected after import.
- [x] Cap the report at 150 detailed warnings, show an omitted-count notice and enforce a 2 MiB report content limit.
- [x] Omit the report for clean imports; explicitly report when the 20,000-page ceiling prevents adding it.
- [x] Localise the report title, introduction, labels and truncation text in en-AU, fr-FR, de-DE and es-ES.
- [x] Include the report-page decision in the pre-import summary.
- [ ] Run the OneNote converter, full Notes UI and complete repository test suites through the repository's Node.js 24.22.2 runner on the exact PR head.
- [ ] Verify warning locations and readability with real licensed .one and .onetoc2 fixtures, including malformed and highly repetitive content.
- [ ] Complete Rust build/Clippy matrix, Cargo.lock commit and Windows/macOS/Linux installer/desktop acceptance.

**Verification boundary:** all 20 committed OneNote typed-conversion test bodies passed in an isolated JavaScript harness. The targeted UI regression for report preview and the four language-pack contracts passed in an isolated source harness; app, converter and UI test files parsed successfully. This is not the repository's native node --test/npm test run, a Rust build or real OneNote fixture/installer acceptance.


## 52. OneNote cancellation during attachment storage (14 December 2026)
 
- [x] Keep the translated OneNote Cancel control active after helper inspection while extracted attachments are copied into the trusted local store.
- [x] Track renderer-side cancellation after the staging/helper phase has completed, when the main-process inspection controller no longer exists.
- [x] Check cancellation before and immediately after every awaited attachment write. An in-flight file write completes, then cancellation is observed.
- [x] Record the just-written attachment before checking cancellation so rollback includes the most recently completed write.
- [x] Reuse the existing rollback path to remove every attachment already stored for the import; do not commit the staged notebook after cancellation.
- [x] Add a UI integration regression test that checks cancellation remains active during the attachment loop and cleanup occurs before workspace commit.
- [ ] Run cancellation and rollback scenarios with delayed native attachment writes and injected store failures through the repository's Node.js 24.22.2 test runner.
- [ ] Verify the same behaviour with real OneNote attachment fixtures on Windows, macOS and Linux.

**Verification boundary:** both source-level UI regression tests for helper-inspection cancellation and attachment-storage cancellation passed in an isolated harness. This is not the repository's native `npm test` run or native OS/file-store integration acceptance.


## 53. Microsoft-familiar Notes Draw ribbon (14 December 2026)

- [x] Add a dedicated **Draw** tab to the Notes ribbon, in the sequence Home, Insert, Draw, Layout, Review and View.
- [x] Move the existing Brightdesk drawing toggle, whole-stroke eraser, lasso selection, clear-selection, grouped ink scale/rotation, undo/clear ink and six geometric shape commands out of Insert and into Draw.
- [x] Keep Insert focused on adding content such as diagrams, dates, tables, dividers, checklist items, equations and page containers.
- [x] Add translated Draw-tab labels to the base translation contract and en-AU, fr-FR, de-DE and es-ES packs.
- [x] Add a Notes UI regression test that checks the tab order, command separation and all four translation contracts.
- [x] Update the root README in the same review branch.

- [ ] Run the focused Notes UI integration test and complete `npm test` using the repository's pinned Node.js 24.22.2 runtime on the exact branch head.
- [ ] Verify Draw ribbon navigation, keyboard focus, touch/pen interaction and accessible state in native Windows, macOS and Linux builds.

**Verification boundary:** the changed source and test locations, Draw-command separation, base translation key and four JSON language packs have been inspected on the branch. The exact-head GitHub Actions cross-platform run was retried after its three jobs failed without returning executable steps or logs; the retry also returned failures with `steps: null` and no logs. This does not establish a source-test failure or a passing test. Native desktop acceptance remains outstanding. No runtime NoteCraft dependency or NoteCraft artwork was added; this step organises Brightdesk's existing native drawing engine using the agreed Microsoft-familiar ribbon structure.

## 54. Brightdesk-native translucent drawing highlighter (14 December 2026)

- [x] Add a separate Highlighter tool to the Notes Draw ribbon, alongside the existing Pen tool.
- [x] Keep pen and highlighter colour/thickness settings independent; start the highlighter with a readable yellow marker colour and a wider 12 px stroke.
- [x] Persist the selected stroke tool (`pen` or `highlighter`) with each new Notes stroke.
- [x] Render highlighter strokes with reduced opacity and square/bevel marker edges; use the same renderer for saved strokes, active pointer previews and their final save.
- [x] Validate the tool identifier on new strokes and imported notebook data; reject unknown values.
- [x] Preserve legacy ink records with no tool identifier as ordinary pen strokes, including OneNote-imported strokes.
- [x] Keep existing page edit permission checks, stroke/point limits and local-only storage behaviour.
- [x] Add service and UI regression coverage, required translation keys and translated controls/help for en-AU, fr-FR, de-DE and es-ES.
- [x] Update the root README in the same review branch.

- [ ] Run the focused Notes service and UI integration tests through the repository's pinned Node.js 24.22.2 runner, followed by the full `npm test` suite on the exact branch head.
- [ ] Verify marker visibility, overlapping stroke opacity, selection/erase behaviour, save/reopen and keyboard/touch/stylus input in native Windows, macOS and Linux builds.

**Verification boundary:** source code, service validation, UI tool selection, pen/highlighter defaults, dynamic colour/thickness controls, README and all four translated packs have been inspected in the branch. The committed Node.js tests and native desktop acceptance have not been verified as passing. This is a Brightdesk-native implementation of a NoteCraft-inspired drawing capability; no NoteCraft runtime, external package, remote processing or cloud dependency was added.


## 55. Required bidirectional three-way Notes integration (14 December 2026)

- [x] Clarify the user requirement: Brightdesk Notes, Microsoft OneNote and NoteCraft must all connect and exchange information with one another in both directions.
- [x] Define the three pairwise pathways: Brightdesk Notes ↔ OneNote, Brightdesk Notes ↔ NoteCraft, and OneNote ↔ NoteCraft through the Brightdesk canonical model.
- [x] Specify Brightdesk Notes as the integration coordinator, shared document model, validation/preview boundary and fidelity-report owner.
- [x] Make local, versioned import/export adapters the required connection mechanism; do not require external apps to be open simultaneously or rely on cloud services.
- [x] Record the required NoteCraft native folder importer/exporter as work still outstanding; Markdown and Brightdesk backups do not substitute for it.
- [x] Record a native OneNote-compatible exporter as required work still outstanding; Markdown export must not be labelled OneNote export.
- [x] Add six source/destination acceptance routes and full round-trip/fidelity requirements to the integration blueprint.
- [x] Update the root README to distinguish the three-way target from the partial OneNote-import implementation currently in the draft branch.
- [ ] Implement and verify the NoteCraft folder adapter with versioned fixtures, safe import/export, original-data protection and fidelity reporting.
- [ ] Implement and verify a OneNote-compatible export path with independent-reader fixtures and safe round trips.
- [ ] Pass all three pairwise connections in both directions for notebooks containing text, rich formatting, hierarchy, attachments, images, tables, tags and handwriting.

**Verification boundary:** this change records the complete three-way interoperability requirement and its acceptance criteria. It does not implement the missing NoteCraft-native adapter or OneNote exporter. The OneNote import remains draft-branch work whose Rust builds, real-format fixtures and native desktop acceptance are not yet verified. No live runtime connection or successful round trip is claimed.


## 56. Opt-in Automatic Shapes (14 December 2026)

- [x] Add a Brightdesk-native geometric recogniser for clear hand-drawn lines, page-aligned rectangles, ellipses and triangles.
- [x] Keep recognition opt-in and persist the user's choice locally; do not change existing users' drawing behaviour by default.
- [x] Recognise pen strokes only; leave highlighter strokes, handwriting, open loops, waves, scribbles, pentagons and uncertain marks unchanged.
- [x] Preserve the exact original point list as a bounded undo snapshot and keep the pen colour, width, tool and stroke position.
- [x] Make the first Undo restore the original hand-drawn stroke; a subsequent Undo removes it normally.
- [x] Invalidate the original-shape snapshot when the recognised stroke is moved or transformed.
- [x] Validate recognition metadata on stroke creation and notebook import; reject unsupported shapes and out-of-range points.
- [x] Add focused geometry, malformed-input, service undo, import-validation, move-invalidation and UI/translation regression tests.
- [x] Translate the control, help, status and recognition announcement in en-AU, fr-FR, de-DE and es-ES.
- [x] Record the NoteCraft recogniser source provenance and selected MIT licence notice.
- [x] Update the root README in the same review branch.
- [ ] Run the notes-shapes, notes-service and notes-ui-integration test files and the full npm test suite through the pinned Node.js 24.22.2 runtime on the exact branch head.
- [ ] Check rendering, recognition thresholds, Undo/redo semantics, save/reopen, selection/movement and keyboard/touch/stylus behaviour in native Windows, macOS and Linux builds.

**Verification boundary:** implementation, persistence, service validation, translated labels, test source and source attribution have been added to the draft branch. The tests have not been executed through the repository's Node.js 24.22.2 runner, and no native desktop interaction is verified. Recognition is deliberately conservative and supports four shapes only; this is not a handwriting recogniser or a claim of perfect recognition.


## 57. NoteCraft folder-format read-only inspector and preview (14 December 2026)

- [x] Record the upstream NoteCraft folder specification as draft format version 0, reviewed 17 October 2026, explicitly unstable and without an embedded version marker.
- [x] Add a local-only inspector for a user-selected NoteCraft notebook folder; do not download source data or require NoteCraft to be running.
- [x] Recognise the root notebook and supported notebook/section-group/section/page folder hierarchy, including nested pages.
- [x] Read bounded \`_node.toml\`, HTML meta/title and Markdown front-matter metadata for IDs, titles, order and page format.
- [x] Preview visible page assets and file sizes; apply Brightdesk's current 10 MB attachment boundary and report oversized files.
- [x] Report the unstable source format, ambiguous dual page files, unknown files/metadata and hidden NoteCraft metadata not included in this preview.
- [x] Refuse symbolic links, invalid/duplicate IDs, invalid child-kind hierarchies, protected sections, unsafe cross-platform names and over-limit page/depth/node/entry/total-size inputs.
- [x] Keep the inspector read-only: no source files are changed, no content or attachment bytes are copied into the Notes workspace, and no new notebook is committed.
- [x] Wire a Notes sidebar command through a sender-checked main-process directory picker and the narrow preload bridge.
- [x] Present a translated preview summary and compatibility warning in en-AU, fr-FR, de-DE and es-ES.
- [x] Add regression tests for hierarchy, metadata, ordering, ambiguous page formats, attachments, hidden metadata, symlinks, protected sections, duplicate IDs, page limits, cancellation and UTF-8 preview boundaries.
- [ ] Run \`tests/notes-notecraft-runtime.test.js\`, the targeted UI test and full \`npm test\` under the repository's pinned Node.js 24.22.2 runtime on the exact PR head.
- [ ] Verify real user-selected NoteCraft format-0 notebooks and representative assets on Windows, macOS and Linux, including permission errors, locked/protected sections, symlinks and interrupted inspection.
- [ ] Build the actual NoteCraft importer: convert supported page bodies and hierarchy into the Brightdesk model; copy/verify attachment bytes; preserve unknown content safely; preview, confirm, rollback and report every lossy conversion.
- [ ] Build the actual NoteCraft exporter and prove round trips against supported NoteCraft readers using version-pinned fixtures; re-evaluate upstream format changes before any format-version bump.

**Verification boundary:** source and regression-test files, the local directory-picker IPC, the preload bridge, preview control and four locale packs have been added to the draft branch. The tests have not been executed by the repository's pinned Node.js runner, and no native desktop or real NoteCraft fixture acceptance has passed. This stage is a read-only inspection/preview only; it is not a NoteCraft importer/exporter and does not complete the three-way connection.


## 58. Preview-first NoteCraft folder-format 0 import (14 December 2026)

- [x] Add a pure conversion planner from the reviewed NoteCraft folder-format 0 preview into the Brightdesk Notes notebook model.
- [x] Map sections and nested pages; flatten nested NoteCraft section-group paths into readable Brightdesk section groups while retaining the original group chain in source metadata.
- [x] Key groups by their original NoteCraft IDs so same-named but distinct group folders are not merged; disambiguate their Brightdesk display titles and record a compatibility warning.
- [x] Use fresh Brightdesk identifiers, preserve source NoteCraft IDs/paths/dates/order/format/colour metadata, and avoid overwriting or reusing external source IDs.
- [x] Convert supported Markdown page bodies through the existing bounded local Markdown converter and extract HTML page bodies without copying document heads.
- [x] Apply Brightdesk's allow-listed HTML sanitizer before saving page content.
- [x] Map supported NoteCraft colour names to existing Brightdesk notebook/section colour values; preserve source colour names in import metadata.
- [x] Read page and attachment files locally after the user selects a folder; recheck path containment, regular-file status, file identity, size and modification time during reads.
- [x] Enforce the current import budgets: 2 MB per Markdown page, 10 MB per HTML/converted page, 50 MB visible page content per notebook, 10 MB per attachment, 20 attachments per page, and 25 MB supported attachments per notebook.
- [x] Allow-list supported attachment types, copy their bytes to Brightdesk's trusted local attachment store only after confirmation, and verify size/SHA-256 after local storage.
- [x] Preview counts, format instability, hidden/unsupported data and conversion-loss warnings before the user confirms.
- [x] Create a separate notebook only after confirmation; validate the staged workspace before committing it as active.
- [x] Roll back the staged notebook and remove newly imported attachment files after an import failure or cancellation; leave the original NoteCraft source folder unchanged.
- [x] Add import planner tests for hierarchy mapping, nested group flattening, HTML body extraction, source metadata, attachment handling, empty sections, unsupported format profiles and page limits.
- [x] Add runtime tests for local file reads, attachment checksums, source immutability and invalid UTF-8.
- [x] Wire the Notes sidebar preview/import control and cancellation flow through sender-checked local IPC and the narrow preload bridge.
- [x] Translate import/cancellation/progress/results/compatibility notices in en-AU, fr-FR, de-DE and es-ES.
- [x] Update the README and three-way integration blueprint to distinguish the initial importer from the unfinished exporter.
- [ ] Run \`tests/notes-notecraft-import.test.js\`, \`tests/notes-notecraft-runtime.test.js\`, the targeted UI integration test and full \`npm test\` under the pinned Node.js 24.22.2 runtime on the exact PR head.
- [ ] Verify real NoteCraft format-0 notebooks, attachments, nested pages, colour mapping, HTML/Markdown content, unsupported content warnings and cancellation on native Windows, macOS and Linux builds.
- [ ] Add versioned real-format fixtures with source provenance, hashes and licensing review; confirm the inspected format still matches the reviewed upstream specification before importing user data.
- [x] Add an initial NoteCraft folder exporter in the draft branch; see checklist item 59.

**Verification boundary:** the inspector, conversion planner, local content/attachment reader, preview-first Notes UI, confirmation, staged workspace validation, attachment integrity check, rollback/cancellation paths and four-language messages have been added to the open draft branch. The tests have not been executed through the repository's pinned Node.js 24.22.2 runner; no real user notebook fixture or native desktop interaction has passed. The format remains unstable version 0 with no embedded version marker. This is an initial local import implementation, not verified full-fidelity compatibility and not a completed three-way connection.

## 59. Initial Brightdesk Notes → NoteCraft folder-format 0 export (14 December 2026)

- [x] Add a Brightdesk-owned conversion planner for the reviewed NoteCraft folder-format 0 draft.
- [x] Export notebook, section-group, section, page and nested-subpage folder structure using _node.toml, index.html and the notecraft:* page metadata fields.
- [x] Restore the original NoteCraft group chain from import metadata instead of keeping Brightdesk's flattened display-only representation.
- [x] Reuse valid imported NoteCraft IDs where safe; generate unique format-compatible 20-hex IDs for Brightdesk-only, invalid or duplicate IDs.
- [x] Create portable, cross-platform folder and attachment filenames, including reserved-name and case-insensitive collision handling.
- [x] Export supported Notes attachment metadata and bytes to each page's assets directory; verify stored bytes against declared size and SHA-256 before writing.
- [x] Sanitize page HTML through the existing Notes allow-list before planning export; reject unsafe active markup at the trusted writer boundary.
- [x] Report unsupported Brightdesk metadata such as tags, handwriting, revisions, local permission rules, reminders and non-default page backgrounds; report unrewritten Brightdesk-internal page links and unknown NoteCraft source metadata.
- [x] Add an Export to NoteCraft sidebar command with a summary and compatibility-warning confirmation before any file is written.
- [x] Add a narrow preload bridge and sender-checked main-process destination-folder picker; keep the writer in the trusted main process.
- [x] Write into a private staging folder, enforce path/size/count budgets, verify attachment integrity, refuse an existing destination notebook folder and clean staging data after success/failure.
- [x] Add conversion-planner tests for hierarchy, metadata, collisions, unsupported content and required sanitisation.
- [x] Add filesystem-writer tests for folder output, attachment bytes, no-overwrite behaviour, traversal rejection, integrity failure and empty attachments.
- [x] Add Notes UI/main/preload/language-contract regression assertions and export command translations in en-AU, fr-FR, de-DE and es-ES.
- [ ] Run tests/notes-notecraft-export.test.js, tests/notes-notecraft-export-runtime.test.js, the Notes UI integration test and full npm test using the pinned Node.js 24.22.2 runtime on the exact PR head.
- [ ] Verify exported notebooks open in the supported NoteCraft reader/application with real fixtures covering nested groups/pages, HTML, attachments, colours, file naming and duplicate titles.
- [ ] Test Brightdesk → NoteCraft → Brightdesk and NoteCraft → Brightdesk → NoteCraft round trips, reporting every mismatch and unsupported item.
- [ ] Complete Windows, macOS and Linux native dialog, filesystem permission, folder replacement/race, cancellation/recovery and accessibility acceptance.
- [ ] Recheck the upstream NoteCraft format version/specification before supporting any later format release.

**Verification boundary:** the export planner, trusted local folder writer, attachment integrity bridge, Notes command, translations and regression-test source have been committed to PR #62. GitHub Actions attempts currently fail before returning executable job steps; no committed Node.js test pass is established. The real NoteCraft app/reader has not yet been used to accept the generated folder, and no three-way round trip or native platform acceptance is claimed. This is an initial Brightdesk Notes → NoteCraft export path, not a completed bidirectional integration.

## 60. Microsoft OneNote export writer research and architecture decision (14 December 2026)

- [x] Confirm the current published Microsoft MS-ONESTORE and MS-ONE specification baselines and link the official format references.
- [x] Verify that the current msiemens/onenote.rs parser is read-only and has no production OneNote writer.
- [x] Inspect the separate AlienTechSoftware/notecraft OneNote crate and confirm it is also read-only; note its synthetic .one builder is restricted to test/testing use.
- [x] Define Brightdesk-owned Rust serialization inside the isolated OneNote helper as the proposed production route.
- [x] Record .one section files plus the .onetoc2 notebook index as the required complete desktop notebook output.
- [x] Record the revision-store/transaction model, first-pass content subset, PageLevel 1–3 restriction, and explicit reporting requirements.
- [x] Record private staging, no-overwrite publishing, path/size/count limits, cancellation, rollback, integrity manifest and protocol versioning requirements.
- [x] Define real-format fixtures, independent parser checks and Microsoft OneNote desktop open/save/reopen as release gates.
- [ ] Design the typed export snapshot and versioned helper protocol without breaking existing import protocol v1.
- [ ] Implement the .one section serializer and .onetoc2 writer from the official specifications.
- [ ] Add licensed real-format fixtures, malformed-output tests and Brightdesk export/import round-trip tests.
- [ ] Verify Windows and macOS Microsoft OneNote desktop open/save/reopen behaviour; confirm generated notebook folders are accepted without recovery/repair.
- [ ] Complete native Windows, macOS and Linux helper builds, packaging, installer and filesystem acceptance.
- [ ] Complete NoteCraft ↔ Brightdesk ↔ OneNote round trips before claiming the third pairwise connection.

**Historical verification boundary:** this section records the research-only decision at that stage. It was superseded by sections 61 and 62, which add the typed manifest contract and a first local `.one`/`.onetoc2` writer. Microsoft OneNote desktop acceptance is still not verified. See [OneNote export research](ONENOTE_EXPORT_RESEARCH.md).

## 60. Opaque NoteCraft metadata round-trip preservation (14 December 2026)

- [x] Capture unrecognised Markdown front-matter values and HTML \`notecraft:*\` meta values, including tags, anchors, sources, linked references and custom keys.
- [x] Capture unknown scalar \`_node.toml\` keys for notebooks, section groups and sections, including original case-sensitive key names.
- [x] Keep the opaque values in Brightdesk notebook/section/page \`sourceMetadata\`; Brightdesk does not interpret fields it does not understand.
- [x] Write safe page metadata values back to \`notecraft:*\` HTML meta tags and unknown scalar node values back to their original \`_node.toml\` files.
- [x] Apply strict limits: 64 keys, 4 KB per value and 16 KB total per metadata record; reject unsafe source metadata on inspection and warn if an invalid Brightdesk-side metadata value is skipped on export.
- [x] Preserve known \`created\` and \`updated\` TOML fields as known fields rather than misclassifying them as unknown.
- [x] Preserve NoteCraft default page formats (`html` or `cmgfm`) at notebook, section-group and section levels and write them to the matching `_node.toml` records.
- [x] Warn when individual `index.md` pages are rendered as Brightdesk HTML on import and written as `index.html` on export; do not claim exact Markdown source round trips.
- [x] Keep existing warning behaviour for Brightdesk-only tags, ink, versions, permissions, reminders, unsupported layout, unsafe metadata, internal page links and unsupported attachments.
- [x] Add runtime, import-plan, export-plan and combined import-to-export round-trip regression cases.
- [x] Keep the visible Notes action labelled **Import NoteCraft notebook**, with preview and explicit confirmation before a separate local Brightdesk notebook is created.
- [ ] Run the NoteCraft runtime/import/export and Notes UI tests under the repository's pinned Node.js runner on the exact PR head.
- [ ] Validate round trips with real NoteCraft format-0 notebooks and the upstream application on Windows, macOS and Linux; no stable-format compatibility is claimed while the upstream format remains draft/unstable.

**Verification boundary:** source changes and regression tests for opaque metadata transfer have been committed to the draft branch but have not been evidenced as executed by the repository's pinned Node.js runner. The NoteCraft format remains unstable. A first OneNote exporter is now implemented in section 62, but full OneNote ↔ NoteCraft round-trip acceptance still requires external reader tests and native platform verification.

## 61. OneNote export contract and cross-language manifest parity (14 December 2026)

- [x] Add a Brightdesk-owned Node planner mapping the canonical notebook, section groups, sections, pages, paragraphs, rich-text runs, attachment references and compatibility warnings into schema version 1.
- [x] Enforce the initial export budgets in the planner, including notebook/section/page counts, content size, total text, blocks, groups, attachment counts and attachment size/checksum metadata.
- [x] Block pages deeper than OneNote's supported first-pass levels 1–3 and report their complete Brightdesk parent paths; never silently flatten or reparent.
- [x] Add a strict Rust ExportManifest schema and validator with unknown-field rejection, UUID uniqueness, page-parent validation, safe-link checks, asset-path checks and matching content/attachment budgets.
- [x] Add tests/fixtures/onenote-export-manifest-v1.json and load the same fixture from the Node exporter contract test and Rust protocol test using include_bytes!.
- [x] Keep protocol v2 separate from the live protocol-v1 OneNote import request; protocol v2 must not be interpreted as import.
- [x] Add an in-app Preview OneNote export action that runs the typed planner against the selected Brightdesk notebook, displays summary counts and warnings, and explicitly confirms that no .one/.onetoc2 file is written.
- [x] Dispatch protocol-v2 validate-export-manifest separately from protocol-v1 import; reject export-notebook until a real writer exists.
- [x] Stage a private manifest and validated local attachments, recheck size and SHA-256, invoke native validation, compare the native summary with the planner, and remove staging after completion or error.
- [x] Abort native validation when the Notes renderer is destroyed and reject unexpected helper response shapes.
- [ ] Run node --test tests/notes-onenote-export.test.js, the OneNote preview UI test and the native cargo test on the exact PR head; test source has been added but no passing result is verified.
- [ ] Implement the Brightdesk-owned .one section revision-store serializer and .onetoc2 notebook index writer from the Microsoft specifications.
- [ ] Validate every generated file, revision/transaction structure, object and attachment reference, and output hash before atomic no-overwrite publication.
- [ ] Test generated files with an independent parser and a supported Microsoft OneNote desktop application, including open/save/reopen and round trips.
- [ ] Complete Windows, macOS and Linux helper builds, Clippy, installer packaging and native file acceptance.

**Historical verification boundary:** this stage completed the manifest/validator contract but did not yet generate binary files. Section 62 supersedes that implementation boundary with a native `.one`/`.onetoc2` writer and integrity-checked publication. Exact-head test execution, external OneNote acceptance and full pairwise round trips remain outstanding.


## 62. Brightdesk Notes local OneNote writer implementation (14 December 2026)

- [x] Map canonical Brightdesk notebooks, groups, sections, nested pages, rich-text runs and trusted attachment references into schema-v1 export data.
- [x] Reject page trees deeper than OneNote's supported levels 1–3 and report every affected full Brightdesk parent path.
- [x] Add the strict Rust schema validator and protocol-v2 export-notebook operation without changing v1 import.
- [x] Adapt the separately licensed Ideademic/NoteCraft MS-ONESTORE and MS-ONE writer crates; preserve MIT/Apache licence texts, upstream NOTICE and pinned commit provenance. This is separate from AlienTechSoftware NoteCraft.
- [x] Map Brightdesk sections/pages into .one section files and a root .onetoc2 index, with an internal read-back and SHA-256 output manifest.
- [x] Stage attachments from the trusted local Notes store, verify size/SHA-256, validate generated output paths/files/hashes, refuse existing destinations, and roll back failed/cancelled publication.
- [x] Add the translated Export to OneNote and Cancel OneNote export controls and main-process-only folder selection.
- [x] Add Node/Rust regression tests for manifest mapping, depth, identity, output safety, integrity, cancellation and rollback.
- [ ] Obtain passing exact-head Node.js 24.22.2 and Rust format/test/Clippy runs.
- [ ] Open, save and reopen generated notebooks in Microsoft OneNote desktop on Windows and macOS; verify no recovery/repair.
- [ ] Compare independent OneNote-reader round trips for hierarchy, text, rich text, images, embedded files and attachment mapping.
- [ ] Complete three desktop platform helper packaging and installer acceptance.
- [ ] Complete the Brightdesk Notes ↔ Microsoft OneNote ↔ NoteCraft pairwise round trips.

**Verification boundary:** the source implementation and regression tests are committed to the draft branch. The writer's internal parser read-back is not Microsoft OneNote acceptance. Exact-head automated checks, Microsoft OneNote desktop compatibility and native installer acceptance remain outstanding. Do not merge, release or describe this as fully verified until those gates pass.


## 63. Three-way adapter hand-off and NoteCraft round-trip hardening (14 December 2026)

- [x] Add a filesystem integration test that builds a NoteCraft folder from a Brightdesk export plan, then opens it with Brightdesk's own read-only inspector and import pipeline.
- [x] Cover nested pages, local attachment bytes/checksums, source IDs, opaque page/node metadata and container default formats in the filesystem round-trip fixture.
- [x] Validate NoteCraft folder-format 0's unsigned 32-bit order boundary for section groups, sections and pages; normalise out-of-range values to stable fallback order and report `order_normalized`.
- [x] Add `tests/notes-three-way-interop.test.js` for NoteCraft → Brightdesk canonical model → OneNote export-manifest planning.
- [x] Add the reverse adapter hand-off test for OneNote import → Brightdesk canonical model → NoteCraft export planning.
- [x] Exercise nested-page parent relationships through the canonical Notes service rather than passing the pre-commit import plan directly to the destination adapter.
- [x] Update README and the three-way integration blueprint to describe the adapter hand-off test scope and its verification boundary.
- [ ] Run the two focused integration tests and the full Node.js 24.22.2 `npm test` suite on the exact PR head.
- [ ] Verify the exported folders with real NoteCraft format-0 application fixtures and generated OneNote files with an independent reader and Microsoft OneNote desktop open/save/reopen.
- [ ] Complete Windows, macOS and Linux native acceptance for both adapter paths.

**Verification boundary:** the source changes and regression tests are committed to the PR #62 draft branch. GitHub Actions on the current branch have continued to return failed jobs with `runner_id: 0`, an empty runner name and no executable steps or logs. Therefore neither the new tests nor the wider Node/Rust suite are evidenced as executed. The order conversion is source-reviewed but not runtime-verified. NoteCraft format 0 remains an unstable draft; OneNote internal parser read-back remains distinct from Microsoft OneNote desktop acceptance. Do not claim full three-way interoperability or release readiness until external-reader and platform gates pass.


## 64. OneNote writer internal read-back coverage (14 December 2026)

- [x] Compare the generated notebook identity and name against the typed Brightdesk export input after parsing generated files back.
- [x] Compare section and section-group identity, names, tree shape and ordering during internal read-back.
- [x] Compare page identity, title, level, plain text and parsed page elements after internal read-back.
- [x] Add a Rust regression case for section-group name/tree mismatch detection.
- [x] Extend the writer fixture test with a real staged text attachment payload, a page reference and a SHA-256 digest so the writer exercises attachment reading and embedding.
- [x] Add a separate pinned `onenote_parser` regression test that opens the generated `.onetoc2` and `.one` outputs, checks the `Projects` section group and section child, and verifies the two exported page titles.
- [ ] Run the focused Rust writer tests, the complete Cargo test suite and Clippy using the repository's pinned toolchain.
- [ ] Run the independent `onenote_parser` read-back regression; it is committed but not executed until Actions provides runners.
- [ ] Confirm Microsoft OneNote desktop open/save/reopen acceptance; passing the separate library parser would still not replace desktop application acceptance.

**Verification boundary:** the stronger checks and staged attachment fixture are committed in the draft branch. Their Rust tests have not run because the GitHub Actions lockfile/test jobs continue to fail before assigning runners or exposing steps. Source-level structure does not prove the generated files are accepted by Microsoft OneNote. External reader fixtures and Windows/macOS/Linux application acceptance remain outstanding.


## 65. OneNote import source provenance and section-group identity (14 December 2026)

- [x] Keep Brightdesk-generated notebook, group, section and page IDs as the canonical IDs after import.
- [x] Retain original OneNote section-group IDs and hierarchy paths in section-group source metadata.
- [x] Retain original OneNote section IDs, page IDs and source page levels in Brightdesk source metadata.
- [x] Key repeated section-group paths by source identity rather than display text, avoiding accidental merges of distinct same-named groups.
- [x] Disambiguate duplicate group display names in Brightdesk while retaining the original source names and IDs.
- [x] Reject reused source group IDs that refer to different hierarchy paths, and reject collisions between source IDs from different record types.
- [x] Add tests for original source-ID preservation, separate same-named groups, invalid duplicate source IDs and OneNote re-export planning from preserved group identities.
- [ ] Run `tests/notes-onenote-import.test.js`, the cross-adapter tests and full `npm test` on the exact PR head using the pinned Node.js runtime.
- [ ] Verify provenance and duplicate-group behaviour with real OneNote notebook fixtures on Windows, macOS and Linux.

**Verification boundary:** the OneNote import planner and regression tests are committed in the PR #62 draft branch. The JavaScript source and test files have only been syntax-parsed; no Node test execution is evidenced because GitHub Actions jobs have not received runners. The change keeps Brightdesk identities authoritative and stores original OneNote IDs as metadata; it does not claim lossless native OneNote round trips or external-reader acceptance.



## 66. Standard Microsoft OneNote notebook TOC properties (14 December 2026)

- [x] Use the MS-ONE root `TOCEntryIndex_OidIndex` to reference notebook child entries and `NotebookColor` for notebook colour.
- [x] Assert the root notebook TOC container and each referenced child entry use the documented JCID `0x00020001`.
- [x] Use `FileIdentityGuid`, `FolderChildFilename`, `NotebookElementOrderingID` and `NotebookColor` for each section/group TOC entry.
- [x] Replace private NoteCraft `NC_TOC_*` output fields with the standard MS-ONE root child-object list and section/group entry properties.
- [x] Pin the documented property IDs in Rust tests: `0x24001CF6`, `0x1C001D94`, `0x1C001D6B`, `0x14001CB9` and `0x14001CBE`.
- [x] Test that generated root/entry properties contain the standard fields, stable identities, order and colour values, and do not emit the legacy private `NC_TOC_*` fields.
- [x] Serialize the standard TOC through the revision-store writer, parse the emitted bytes again, and verify section/group identity, order, colour and history values.
- [x] Keep legacy private-field parsing only as a backwards-compatibility reader path; new Brightdesk TOC output uses the documented properties.
- [x] Reject partially supplied, oversized, duplicate or nil section/group identity lists before serialization; preserve the public standalone write_toc() contract that generates fresh unique IDs when the entire list is intentionally omitted.
- [x] Cross-check the property mapping against Microsoft's published TOC and TOC-entry structures and the required FolderChildFilename field.
- [ ] Run focused vendored `notecraft-one` TOC tests and the full native helper Cargo test/format/Clippy jobs on the exact PR head.
- [ ] Compare generated root and nested-group TOCs against licensed Microsoft-created `.onetoc2` fixtures using an independent reader.
- [ ] Open, save and reopen the generated notebook in supported Microsoft OneNote desktop versions on Windows and macOS; verify no recovery/repair and no hierarchy/order loss.

**Verification boundary:** new Brightdesk writer output now uses the standard TOC property IDs and child-reference structure at source level. Regression-test source checks this mapping, but tests have not yet executed. Microsoft Learn documents the root TOC child index and notebook colour, and the section/group entry identity, ordering, filename and colour fields. This establishes the documented property roles, not desktop acceptance. Independent real-format comparison and Microsoft OneNote desktop acceptance remain unverified. Legacy private TOC fields are retained only to read older experimental files.


## 67. Preserve foreign source provenance through NoteCraft hand-off (14 December 2026)

- [x] Define a bounded, allowlisted JSON provenance envelope for non-NoteCraft Brightdesk source metadata.
- [x] Store that envelope under the Brightdesk-specific `brightdesk_source_metadata` key in existing opaque NoteCraft node/page metadata; do not describe it as a standard NoteCraft field.
- [x] Document that the upstream NoteCraft application may ignore this extension; Brightdesk's own inspector/importer is the component that preserves it on re-import.
- [x] Write the envelope to the existing NoteCraft opaque scalar metadata locations on notebook, final group node, section and page records.
- [x] Keep NoteCraft's own provider/source IDs authoritative when the source metadata already belongs to NoteCraft; preserve existing opaque Brightdesk provenance values from earlier imports.
- [x] Keep the envelope within the 4 KB per-value and existing aggregate opaque-metadata limits; report fields that exceed the bounds.
- [x] Add planner-level assertions for OneNote provenance values in the NoteCraft TOML/page-meta export.
- [x] Cover a nested OneNote section-group path (`Research / Projects`) with parent and child source IDs, ordering and positional identity keys; verify the full path survives the NoteCraft filesystem re-import and re-export test.
- [x] Pass the re-imported Brightdesk canonical notebook into the OneNote export planner and assert the nested `Research → Projects` tree, section-to-child-group assignment and nested pages.
- [x] Add a filesystem test that exports a OneNote-imported canonical notebook to a temporary NoteCraft folder, reopens it through Brightdesk's inspector/importer, and checks retained notebook, group, section and page source IDs.
- [ ] Run the focused NoteCraft filesystem/provenance test, cross-adapter tests and full Node test suite on the exact PR head.
- [ ] Verify the opaque provenance fields with a real NoteCraft application build and confirm the folder remains usable after open/save/reopen.
- [ ] Verify OneNote source provenance after a subsequent OneNote export/import cycle, not only as opaque metadata in the NoteCraft round trip.

**Verification boundary:** the bounded envelope, planner assertions and filesystem regression test are committed in the PR #62 draft branch. Source and test files are syntax-parsed only; GitHub Actions has not executed the Node tests because jobs have failed before runner assignment. The test's intended round trip is not yet evidenced as passing. The metadata envelope preserves a selected source-identity subset; it does not imply lossless conversion of all OneNote content or acceptance by the NoteCraft application.


## 65. Stable OneNote source file identities in the import bridge (14 December 2026)

- [x] Return the parser's stable `.onetoc2` notebook file identity in the native helper response.
- [x] Return each parsed `.one` section file identity instead of generating a random UUID during inspection.
- [x] Return each parsed section-group identity from the OneNote table of contents instead of generating a random UUID.
- [x] Keep Brightdesk notebook/group/section IDs newly generated and store these stable OneNote IDs only as source metadata.
- [x] Preserve OneNote page link-target IDs separately from Brightdesk page IDs; the importer already carries them as page source metadata.
- [x] Add a UI/source regression guard that prevents the native helper from replacing notebook, section or group file identities with random IDs.
- [ ] Run the helper build and Rust tests against the pinned `onenote_parser = 2.1.1` dependency and verify real `.one`/`.onetoc2` fixtures on the exact PR head.
- [ ] Import a real notebook twice and confirm the source metadata IDs remain stable while the Brightdesk record IDs are new and collision-free.
- [ ] Verify Brightdesk → OneNote → Brightdesk and OneNote → Brightdesk → OneNote identity behaviour with external application fixtures.

**Verification boundary:** source changes and the UI regression assertion are committed to PR #62. The JavaScript tests passed syntax-only parsing, but GitHub Actions has not assigned runners; no Rust compile or test result is verified. The parser's FileIdentity API documents file identities as stable across renames/moves and persistable; actual real-notebook reimport stability and Microsoft OneNote desktop acceptance remain untested. Do not equate source metadata preservation with a proven full OneNote round trip.

## 68. Independent OneNote parser validation of generated exports (14 December 2026)

- [x] Use the existing pinned read-only `onenote_parser = 2.1.1` dependency; do not add a new runtime dependency.
- [x] Read the generated root `.onetoc2` with the independent parser after the Brightdesk writer has emitted and internally read back the notebook.
- [x] Verify the independent parser sees the expected `Projects` section group and its `Planning` section through the nested group TOC.
- [x] Compare the parsed `Planning` section name and stable section identity with the manifest.
- [x] Read the generated `.one` section directly with the independent parser.
- [x] Verify the independent parser sees both exported pages in order and their titles, `Overview` and `Design`.
- [x] Compare the parsed notebook, section-group and section file identities with the manifest's export IDs.
- [x] Drop independent parser/notebook/section/page views before removing the temporary output folder so the fixture is Windows-safe.
- [ ] Run the Rust writer test and the pinned parser integration test on Windows, macOS and Linux in the exact PR head CI.
- [ ] Compare independent parser warnings and parsed content against Microsoft-created section/notebook fixtures, including nested group ordering and attachments.
- [ ] Open, save and reopen the generated notebook with Microsoft OneNote desktop on Windows and macOS; verify no repair/recovery, missing sections, changed order or missing pages.

**Verification boundary:** the independent-parser assertions are committed as test source and use the pinned dependency already required by OneNote import. They have not yet executed successfully in CI. The independent parser is a separate implementation, but its acceptance does not replace Microsoft OneNote desktop open/save/reopen testing.


## 69. Local OneNote .onepkg package import via bounded CAB extraction (15 December 2026)

- [x] Review NoteCraft's read-only CAB package extraction module and its MIT licence/third-party notices.
- [x] Adapt its CAB reader and scratch-folder lifecycle into Brightdesk's local OneNote helper, with Brightdesk-owned code paths and UI.
- [x] Add strict path traversal, reserved-name, case-collision, file/directory collision, no-overwrite and exact-size checks.
- [x] Cap archive members at 10,000, extracted files at 128 MiB each, total extraction at 256 MiB and path depth at 32 levels.
- [x] Require exactly one .onetoc2 index and at least one .one section before parsing.
- [x] Add .onepkg to the local file picker, bounded staging path, Node helper request validator, Rust helper and regression tests.
- [x] Preserve the existing preview-first import, local-only processing, attachment integrity checks and rollback behavior.
- [x] Retain the upstream MIT notice and identify cab, lzxd and byteorder in the third-party notices.
- [ ] Run Rust package extraction tests, the native helper suite, Node staging/helper/runtime tests and installer packaging on the exact main commit.
- [ ] Verify representative real .onepkg notebooks created by supported OneNote desktop versions on Windows and macOS.

Verification boundary: this is a source-level implementation and test addition. GitHub Actions hosted runners remain unavailable while the account's private-repository included compute allowance is exhausted. Do not describe .onepkg import as tested or release-verified until the added tests and native desktop checks execute successfully.

## 70. NoteCraft comparison at commit d7eb160 (1 January 2027)

Compared with the source, not only its documents. No NoteCraft code, artwork or wording was copied.

- [x] Sums in text, Table tools, Find on page, six more tags and a tag summary page, headings 3 to 6, quote, coloured code, clear formatting, paste text only.
- [x] Symbols and emoji, month and year calendars, date styles, own page templates and a template per section.
- [x] Page lock, text direction, back and forward, recent edits, switch notebook, duplicate, page levels, links to pages.
- [x] Turning and describing pictures, accessibility check, ink replay, calendar files, folders of Markdown notes (Obsidian).
- [x] Thesaurus for English, from WordNet 3.1. Its licence allows use, changes and distribution and comes with the list.
- [x] Notes linked to a moment in a recording.
- [x] Live captions from the microphone, with the offline speech files of Dictate. Captions for the sound of other programs are not included.
- [x] A second note window for one page. Only the main window saves, so two windows cannot overwrite each other. Drawings and pages with text boxes stay in the main window.
- [x] Key tips on every tab, command and menu line.
- [x] Choosing the commands on the ribbon.
- [x] Saved pens, and cropping pictures.
- [x] A ruler, and seven window colours in light and dark.
- [x] Handwriting to equations. Measured on 120 drawn samples: 108 were right, and 59 of the 60 in the two plainer hands. Writing by real people is not measured yet.
- [x] Picking several pages at once, to move, duplicate or delete them. The Print page already offers the paper sizes.
- [x] Linked notes, to a web address or a page that the person names.
- [x] One, two or three columns on a page.
- Left out: find by author. Notes has no accounts and no sharing service, so every page has the same author.
- Left out on purpose: translation through an online service, folders of online storage services, usage reports, Android, FreeBSD, the browser edition and the command line. They go against the offline contract or the desktop scope.
