# Brightdesk Notes — reference gaps and delivery checklist

**Reviewed:** 12 December 2026  
**Scope:** Brightdesk Notes only  
**Working branch:** `feature/notes-notebook-foundation` (PR #62)  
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

- [ ] Keep PR #62 in draft while any required check is not running or is failing.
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
- [x] Inspect Brightdesk Notes build structure: JavaScript/Electron, Node.js 24.22.2 pin, no Rust workspace/helper, and no native helper package target.
- [x] Record the proposed safe first pass and implementation gates in docs/ONENOTE_IMPORT_RESEARCH.md.
- [ ] Select and approve a cross-platform Rust helper or Node-API design and native installer integration.
- [ ] Add the parser as a pinned dependency only after the licence, helper and build decisions are approved.
- [ ] Implement bounded .one section import and .onetoc2 notebook-folder import with typed conversion, preview, staged commit/rollback and reports.
- [ ] Defer .onepkg until a bounded CAB extraction layer has file-count, compressed/uncompressed byte, per-entry, path and cancellation limits with adversarial tests.
- [ ] Complete parser fuzz/sample acceptance, Windows/macOS/Linux native helper and installer tests.

**Decision:** research is complete; OneNote import itself is not implemented. No parser dependency, Rust runtime/helper, new network permission or OneNote writer has been added to Brightdesk Notes. The reviewed parser is read-only, version 2.1.1, MPL-2.0 and supports .one/.onetoc2; .onepkg must remain deferred until bounded CAB extraction is designed and verified.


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

## 53. Interactive local checklists (14 December 2026)

- [x] Add a Checklist command to the Notes Home ribbon.
- [x] Use native checkbox inputs so tasks work with mouse, touch and keyboard activation.
- [x] Save each checkbox's checked state in the existing page HTML; restore it when the page is reopened.
- [x] Restrict the HTML sanitizer so only checkbox inputs inside a marked Notes checklist are retained; other form controls remain removed.
- [x] Import Markdown task-list markers as the same native interactive Notes checkboxes.
- [x] Export the current checked state as Markdown [x] and unchecked state as [ ] task markers.
- [x] Keep checklist labels and checkbox accessible names in the four bundled language packs.
- [x] Keep checklist content in the local Notes page model; add no cloud service, account, network dependency or second storage schema.
- [ ] Execute the new checklist UI regression tests and full repository test suite with the pinned Node.js 24.22.2 runtime.
- [ ] Verify creation, editing, completion, reopening, clipboard paste, keyboard navigation and screen-reader names in native Windows, macOS and Linux builds.

**Focused source verification:** the six changed JavaScript source/test files parsed in an isolated JavaScript harness. The actual local Markdown converter completed a checked/unchecked task-list import/export smoke test, and all four bundled language packs passed `validateLanguagePack`. These checks do not execute the committed repository test files.

**Verification boundary:** the feature source, markup, sanitizer and translation contracts are recorded in the review branch. Full Node.js test execution and native desktop acceptance are still required; do not describe this checklist enhancement as released or fully verified.

**Latest PR #70 CI observation:** README freshness attempts `49200468055` and `49200700647` both completed as failures before returning executable steps. Their job step lists are empty and their log downloads returned `BlobNotFound`; the underlying cause is not available. The required cross-platform test workflow targets pull requests to `main`, so it does not run against this stacked review branch. No committed Node.js test has been confirmed as executed or passed.

 
## 54. Plain-text labels on offline flowchart connections (14 December 2026)

- [x] Allow a flowchart connection to carry an optional plain-text label using `A --> B : Yes` syntax.
- [x] Preserve the existing unlabeled connection model and existing source syntax.
- [x] Preserve colons inside square-bracket node labels; parse a connection label only after the complete destination node.
- [x] Bound connection labels to 1–60 characters and reject empty, overlong or control-character labels.
- [x] Deduplicate repeated connections, preserve an existing label when a duplicate is unlabeled, and reject conflicting labels for the same connection.
- [x] Render connection labels as SVG text nodes, never HTML, and include them in the SVG's accessible description.
- [x] Document simple Yes/No branches and the remaining Mermaid syntax limits.
- [x] Update the root README in the same change as the executable source.
- [ ] Execute the committed diagram tests and full `npm test` suite with the pinned Node.js 24.22.2 runtime on the exact PR head.
- [ ] Verify labelled flowcharts at different zoom levels, keyboard/screen-reader access, printed pages and save/reopen on native Windows, macOS and Linux builds.

**Verification boundary:** the current diagram test file contains 42 test bodies and all passed in an isolated JavaScript harness that executes the fetched source and tests with minimal Node test/assertion shims. This is not the repository's pinned Node.js test runner or full `npm test`; native desktop acceptance remains outstanding.


## 55. Diamond decision nodes in offline flowcharts (14 December 2026)

- [x] Add the `ID{Decision label}` syntax for a diamond-shaped decision node.
- [x] Preserve existing `ID`, `ID[Label]` and labelled/unlabelled connection syntax.
- [x] Keep ordinary box-node data unchanged; only decision nodes carry the additional `shape: decision` value.
- [x] Preserve a node's explicit shape when it is referenced later without another shape declaration.
- [x] Reject conflicting explicit box/diamond shape declarations for the same node.
- [x] Render decision nodes as SVG polygons with text created through safe SVG text nodes.
- [x] Adjust connector end points to meet the actual bounds of box and diamond nodes.
- [x] Include decision-node semantics in the accessible SVG description.
- [x] Document the new syntax and update the root README.
- [ ] Run the diagram test file and full `npm test` suite with the pinned Node.js 24.22.2 runtime on the exact PR head.
- [ ] Verify diamond labels, connector placement, zoom, printing, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Verification boundary:** all 42 test bodies in the current diagram test file passed in an isolated JavaScript harness after the decision-node implementation. This does not replace the repository's pinned Node.js 24.22.2 `node --test`/`npm test` run. The full repository test suite and native Windows, macOS and Linux acceptance remain outstanding.


## 56. Elliptical start/end nodes in offline flowcharts (14 December 2026)

- [x] Add `ID((Start/end label))` syntax for an elliptical start/end terminator node.
- [x] Preserve existing implicit nodes, `ID[Label]` rounded boxes, `ID{Decision label}` diamonds and labelled connections.
- [x] Retain the explicit terminator shape when a node is subsequently referenced without a shape declaration.
- [x] Reject conflicting explicit box, decision and terminator shapes for the same node.
- [x] Accept terminator nodes as both connection sources and destinations.
- [x] Render terminators with local SVG ellipse elements and safe SVG text nodes.
- [x] Adjust connector endpoints to the terminator's ellipse bounds.
- [x] Include start/end terminator semantics in the accessible SVG description.
- [x] Update the root README and diagram syntax guide.
- [ ] Run the diagram test file and full `npm test` suite with pinned Node.js 24.22.2 on the exact PR head.
- [ ] Verify ellipse sizing, connector placement, labels, zoom, print, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Verification boundary:** all 45 test bodies in the current diagram test file passed in an isolated JavaScript harness that executes the fetched source and test bodies with minimal Node test/assertion shims. This is not the repository's pinned Node.js 24.22.2 `node --test`/full `npm test` run. Native Windows, macOS and Linux acceptance remains outstanding.


## 57. Parallelogram input/output nodes in offline flowcharts (14 December 2026)

- [x] Add `ID[/Input/output label/]` syntax for an input/output parallelogram.
- [x] Preserve implicit nodes, rounded boxes, decision diamonds, start/end ellipses and labelled connections.
- [x] Retain explicit input/output shape declarations when a node is referenced without another shape declaration.
- [x] Reject conflicting explicit box, input/output, decision and terminator shapes.
- [x] Support parallelograms as both connection sources and destinations.
- [x] Render the input/output shape as an SVG polygon and keep labels in safe SVG text nodes.
- [x] Adjust horizontal connector endpoints for the parallelogram's slanted side.
- [x] Include input/output semantics in the accessible SVG description.
- [x] Update root README and diagram syntax guide.
- [ ] Run the diagram test file and full `npm test` suite with pinned Node.js 24.22.2 on the exact PR head.
- [ ] Verify node geometry, connector placement, zoom, printing, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Verification boundary:** all 48 test bodies in the current diagram test file passed in an isolated JavaScript harness that executes the fetched source and test bodies with minimal Node test/assertion shims. This is not the repository's pinned Node.js 24.22.2 `node --test`/full `npm test` run. Native Windows, macOS and Linux acceptance remains outstanding.


## 58. Document nodes in offline flowcharts (14 December 2026)

- [x] Add the Brightdesk flowchart syntax `ID[[Document label]]` for a document node with a wavy lower edge.
- [x] Keep existing implicit nodes, rounded boxes, input/output parallelograms, decision diamonds, start/end ellipses and labelled connections compatible.
- [x] Preserve document shape when a node is referenced later without another shape declaration.
- [x] Reject conflicting explicit document, box, input/output, decision and terminator shapes.
- [x] Support document nodes as both connection sources and destinations.
- [x] Render the document using a local SVG path and safe SVG text nodes.
- [x] Include document semantics in the SVG accessible description.
- [x] Update the root README and diagram syntax guide.
- [ ] Run the diagram test file and full `npm test` suite with pinned Node.js 24.22.2 on the exact PR head.
- [ ] Verify document geometry, connector placement, zoom, printing, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Verification boundary:** all 51 test bodies in the current diagram test file passed in an isolated JavaScript harness that executes the fetched source and test bodies with minimal Node test/assertion shims. This is not the repository's pinned Node.js 24.22.2 `node --test`/full `npm test` run. Native Windows, macOS and Linux acceptance remains outstanding.


## 59. Database/storage cylinders in offline flowcharts (14 December 2026)

- [x] Add `ID[(Database label)]` syntax for a database or storage cylinder.
- [x] Preserve existing implicit nodes, rounded boxes, input/output parallelograms, document nodes, decision diamonds, start/end ellipses and labelled connections.
- [x] Preserve explicit database shape when the node is later referenced without a shape declaration.
- [x] Reject conflicting explicit database, document, box, input/output, decision and terminator shapes.
- [x] Support database nodes as both connection sources and destinations.
- [x] Render the database using local SVG paths with a curved top and bottom.
- [x] Keep node labels in safe SVG text nodes and include database semantics in the accessible SVG description.
- [x] Adjust vertical connector endpoints to the cylinder height.
- [x] Update the root README and diagram syntax guide.
- [ ] Run the diagram test file and full `npm test` suite with pinned Node.js 24.22.2 on the exact PR head.
- [ ] Verify cylinder geometry, connector placement, zoom, printing, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Verification boundary:** all 54 test bodies in the current diagram test file passed in an isolated JavaScript harness that executes the fetched source and test bodies with minimal Node test/assertion shims. This is not the repository's pinned Node.js 24.22.2 `node --test`/full `npm test` run. Native Windows, macOS and Linux acceptance remains outstanding.


## 60. Predefined-process subroutine nodes in offline flowcharts (14 December 2026)

- [x] Add `ID[|Subroutine label|]` syntax for a predefined-process node.
- [x] Preserve implicit nodes, rounded boxes, input/output parallelograms, document nodes, database cylinders, decision diamonds, start/end ellipses and labelled connections.
- [x] Preserve the explicit subroutine shape when the node is referenced later without a shape declaration.
- [x] Reject conflicting explicit subroutine and existing node shapes.
- [x] Support subroutine nodes as both connection sources and destinations.
- [x] Render the node as a process box with double vertical bars.
- [x] Keep subroutine labels in safe SVG text nodes and include predefined-process semantics in the accessible description.
- [x] Update the root README and diagram syntax guide.
- [ ] Run the diagram test file and full `npm test` suite with pinned Node.js 24.22.2 on the exact PR head.
- [ ] Verify subroutine geometry, connectors, zoom, printing, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Verification boundary:** all 57 test bodies in the current diagram test file passed in an isolated JavaScript harness that executes the fetched source and test bodies with minimal Node test/assertion shims. This is not the repository's pinned Node.js 24.22.2 `node --test`/full `npm test` run. Native Windows, macOS and Linux acceptance remains outstanding.


## 61. D-shaped delay nodes in offline flowcharts (14 December 2026)

- [x] Add `ID{Delay: description}` syntax for a delay node with a straight left edge and curved right edge.
- [x] Preserve ordinary diamond decision syntax `ID{Decision label}` and all previously supported flowchart shapes.
- [x] Store delay nodes distinctly as `shape: delay` and remove the `Delay:` grammar prefix from their displayed label.
- [x] Preserve explicit delay shapes when nodes are referenced without a new shape declaration.
- [x] Reject conflicting delay, decision and other explicit node shapes.
- [x] Render the delay symbol as a local SVG path, with the visible label retained as safe SVG text.
- [x] Align horizontal connector endpoints with the flat and curved sides of the D-shaped node.
- [x] Include delay semantics in the SVG accessible description.
- [x] Update the root README and diagram syntax guide.
- [ ] Run the diagram test file and full `npm test` suite with pinned Node.js 24.22.2 on the exact PR head.
- [ ] Verify D-shape geometry, left/right connectors, vertical connectors, zoom, printing, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Verification boundary:** all 60 test bodies in the current diagram test file passed in an isolated JavaScript harness that executes the fetched source and test bodies with minimal Node test/assertion shims. This is not the repository's pinned Node.js 24.22.2 `node --test`/full `npm test` run. Native Windows, macOS and Linux acceptance remains outstanding.

## 62. Hexagonal preparation nodes in offline flowcharts (14 December 2026)

- [x] Add `ID{{Preparation label}}` syntax for a standard hexagonal preparation step.
- [x] Preserve the existing decision-brace syntax, delay-node prefix, and all prior flowchart node forms.
- [x] Retain explicit preparation shapes when nodes are referenced later without another shape declaration.
- [x] Reject conflicting explicit preparation, box, decision and other node shapes.
- [x] Support preparation nodes as both connection sources and destinations.
- [x] Render the preparation node as a local SVG polygon with the label written as safe SVG text.
- [x] Keep the horizontal and vertical connector attachment points aligned with the hexagon bounds.
- [x] Include preparation semantics in the SVG accessible description.
- [x] Update the diagram guide and root README in the same change.
- [ ] Run the diagram test file and full `npm test` suite with the pinned Node.js 24.22.2 runtime on the exact PR head.
- [ ] Verify hexagon geometry, connectors, labels, zoom, printing, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Focused verification:** the three preparation-node regression tests were added first and failed against the prior parser/renderer. After implementation, all 63 test bodies passed in an isolated JavaScript harness executing the fetched source and tests with minimal Node test/assertion shims. This is not the repository's pinned Node.js 24.22.2 runner or full `npm test`.

**Verification boundary:** native Windows, macOS and Linux acceptance, including visual rendering and connector placement, remains outstanding. Do not describe this as released or fully verified.

## 63. Shape-aware flowchart connector boundaries (14 December 2026)

- [x] Preserve each parsed flowchart node's shape in the renderer's position record.
- [x] Use the diamond's wider horizontal extent and the terminator ellipse's horizontal radius for connector endpoints.
- [x] Use the D-shaped delay symbol's flat and curved sides for left-to-right source and destination connectors.
- [x] Calculate input/output parallelogram side intersections at the centreline instead of using an undersized generic offset.
- [x] Use the database cylinder's full top/bottom curve extent for vertical connectors.
- [x] Attach vertical connectors to the document symbol's actual top edge or centreline wave depending on connection direction.
- [x] Keep the preparation hexagon, subroutine and ordinary box connector bounds aligned with their existing geometry.
- [x] Add renderer regressions for horizontal and vertical source/destination bounds; retain a sequence-diagram regression to ensure these adjustments remain flowchart-local.
- [x] Update the diagram guide and root README in the same change.
- [ ] Run the diagram test file and full `npm test` suite with the pinned Node.js 24.22.2 runtime on the exact PR head.
- [ ] Verify connector joins, arrowheads, visual zoom, printing, keyboard/screen-reader output and save/reopen in native Windows, macOS and Linux builds.

**Focused verification:** the two geometry regressions failed against the prior renderer because node shapes were discarded before endpoint calculations. After implementation, the current 66 diagram test bodies passed in an isolated JavaScript harness executing the fetched source and tests with minimal Node test/assertion shims. This is not the repository's pinned Node.js 24.22.2 runner or full `npm test`.

**Verification boundary:** native desktop rendering, printer and accessibility acceptance remains outstanding. Do not describe this connector correction as released or fully verified.

## 64. Complete local search across matching pages and their attachments (14 December 2026)

- [x] Extract the local search-candidate scan into a focused, testable helper.
- [x] Keep notebook, section, page-title, tag and page-content matching as page-level results.
- [x] Collect eligible TXT, Markdown, CSV and JSON attachments independently of page-level matches.
- [x] Allow a page result and one or more attachment-content matches to appear together under the same page result.
- [x] Preserve the existing trusted local attachment reader, SHA-256 verification, 1 MiB per-file bound, 5,000-candidate bound, 1,000-item read bound and 20 MiB combined read budget.
- [x] Continue to exclude unsupported binary/active-content attachment types from text search.
- [x] Report text attachments excluded by size or candidate limits without altering notebook content.
- [x] Load the helper locally before the Notes renderer; add no network request or external dependency.
- [x] Add unit coverage for simultaneous page and attachment matches, attachment-only matches, extension filtering and search bounds.
- [x] Update the root README in the same change.
- [ ] Run the Notes search helper and full `npm test` suite with the pinned Node.js 24.22.2 runtime on the exact PR head.
- [ ] Verify search-result navigation, snippets, multiple attachments, screen-reader announcements and large-workspace responsiveness in native Windows, macOS and Linux builds.

**Verification boundary:** the existing renderer previously returned from the page scan callback immediately after a page-level hit, which skipped every attachment on that page. The new helper's regression coverage explicitly checks that page and attachment matches are both collected. Focused isolated test verification and the full repository Node.js runner must be reported separately. Native desktop acceptance remains outstanding.

## 65. Local pinned-page quick access (14 December 2026)

- [x] Add local `pinnedAt` metadata to newly created Notes pages without changing the Notes schema version.
- [x] Accept older page records that do not yet contain pin metadata.
- [x] Validate pinned timestamps when present; reject malformed values.
- [x] Add a permission-checked service operation to pin and unpin pages; update the page, section and notebook timestamps.
- [x] Add a Pin/Unpin control with an accessible pressed state to the page toolbar.
- [x] Add a cross-notebook Pinned pages navigation group, ordered newest pin first.
- [x] Navigate directly to the correct notebook, section and original page when a pinned item is selected.
- [x] Limit the quick-access list to the 50 most recently pinned pages and explain when more exist.
- [x] Keep pin state inside the local notebook model; no account, network, cloud service or new package is introduced.
- [x] Translate pin controls, status messages and pinned navigation labels in en-AU, fr-FR, de-DE and es-ES.
- [ ] Run service/UI integration tests and full `npm test` using pinned Node.js 24.22.2 on the exact PR head.
- [ ] Verify pin/unpin, navigation across notebooks and sections, restore from Recently deleted, keyboard access, screen-reader names and 50-item overflow in native Windows, macOS and Linux builds.

**Verification boundary:** this branch contains service, validation, UI, translation and integration coverage. Formal test-runner and native desktop acceptance remain outstanding. Keep the feature in draft until both gates pass.
