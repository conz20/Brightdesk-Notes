# Brightdesk Notes

<p align="center"><img src="src/branding/mark.svg" alt="Brightdesk brand mark" width="82" height="82"><br><strong>Brightdesk</strong></p>
<p align="center"><img src="src/branding/icons/notes.svg" alt="Brightdesk Notes application icon" width="112" height="112"></p>

<p align="center"><strong>Capture notes, pages, sections, lists and ideas.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Notes/main/src/branding/previews/notes.svg"><img src="src/branding/previews/notes.svg" alt="Brightdesk Notes interface design" width="100%"></a></p>

<p align="center"><sub>Select the interface image to open the full-size design.</sub></p>

> **Interface design artwork — not a screenshot.** This image shows the intended Brightdesk interface. It is not a capture from the running desktop build. A genuine product screenshot will be added after the current desktop build has been launched and its primary workflow verified.

Brightdesk Notes is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Notes.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode uses the shared open/close overlay and closes immediately when reduced motion is requested.

## Shared motion foundation

Notes includes local Brightdesk motion primitives in `src/motion.css`, loaded after its local design styles. It also contains Notes/Suite-specific interaction and workspace animations. This file is an extended product copy, not a byte-for-byte copy of the canonical `Brightdesk-Design-System/css/motion.css`; upstream changes must be reviewed and merged without removing Notes-owned behaviour.

The stylesheet is packaged with Notes and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting must preserve the information conveyed by status and progress while reducing or removing animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Brightdesk Notes product-window shell

The review branch vendors the canonical Brightdesk Design-System `tokens.css` and `product-window.css` from commit [`4129955`](https://github.com/conz20/Brightdesk-Design-System/commit/412995548c6b641ff744bf784e55d3fad2825824). The full upstream commit and exact Git blob hashes are recorded in `src/vendor/brightdesk-design-system/UPSTREAM.json`. The vendored CSS is loaded locally before Notes-specific window styles; it does not require a network connection at runtime.

The shared `is-product-window` shell is activated only when Brightdesk Notes is launched as its own product window. Notes keeps its own notebook, section and page navigation inside the workspace. A Notes-specific CSS bridge adapts the canonical shell to the actual `.notes-notebook-workspace` layout without changing the shared Design-System files.

The outer product navigation has an accessible collapse/expand control. Its visual state, arrow, accessible name, tooltip and `aria-expanded` value stay in sync. The labels are included in the bundled English (Australia), French, German and Spanish language packs.

**Verification status:** `tests/notes-product-window.test.js` covers the vendored source hashes, local stylesheet order, Notes-only activation, navigation accessibility state, Notes workspace layout and language labels. Focused source-level review checks passed, but the committed test file and full `npm test` suite have not yet completed in GitHub Actions. The latest test and README workflow attempts stopped before returning executable job steps. Running desktop visual, keyboard/screen-reader and Windows/macOS/Linux acceptance remains outstanding. This is development-branch work, not a released or fully verified feature.
 
## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.

**Terms and first launch:** A valid acceptance of the current Brightdesk Terms and Conditions is required before the product opens. When no current acceptance record exists, a blocking agreement window is shown. Accept continues; declining or closing the window exits the product. This first-use gate is present in the product source for Windows, macOS and Linux. Follow any additional agreement shown by the native installer.

**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed. When official update delivery is configured, Brightdesk never downloads or installs updates in the background: customers choose **Download update** and then **Install update** themselves.

## Notes notebook development status

The current `main` branch baseline provides quick-note capture/editing, local saving and Markdown/plain-text export. The open development branch for the notebook expansion adds a first local notebook workspace and a versioned notebook data model.

**Integration architecture:** [Brightdesk Notes three-way integration blueprint](docs/NOTES_THREE_WAY_INTEGRATION_BLUEPRINT.md) — Brightdesk Notes remains the master application; NoteCraft is a selected feature/source reference; Microsoft OneNote is the local-file compatibility target. This is an architecture document, not a claim that the external applications are live runtime dependencies.

**Implemented in the review branch, pending verification and review:**
- Notebook, section-group, section and page navigation.
- Create notebooks, section groups and sections, create pages and nested subpages, and move sections between groups.
- Rename or remove section groups safely; removing a group keeps all of its sections and pages.
- Move a page and its complete nested subpage tree between sections, optionally placing it under a destination page; access, cycle, depth and empty-section checks apply.
- Reorder pages up or down within their own sibling group without separating their subpages.
- Rich-text formatting commands, including bold, italic, underline, seven text sizes, selectable text colour and highlight colour, paragraph alignment, indent/outdent, headings, lists, quotes, tables, links, undo and redo.
- Sanitised rich-format clipboard paste: supported headings, lists, tables, links, paragraph alignment, text size, colour and highlighting are retained from compatible HTML sources; active embedded content and unsupported attributes are removed before clipboard HTML is inserted. Plain-text paste remains available.
- A per-page drawing surface that accepts mouse, touch and stylus pointer input and stores validated ink strokes, with undo-last-stroke, clear-ink, a whole-stroke tap eraser, and adjustable pen colour and thickness (1–20 px). The eraser selects the nearest stroke, preserves written content and respects page edit permissions.
- Optional free-form page canvas: convert an existing page into its first movable/resizable text container, add more independent containers, drag them with a mouse/touch pointer, and adjust position/size with the keyboard. Container positions and dimensions are saved with the page, bounded to safe values, and limited to 100 per page. Return to the normal flowing-text layout without discarding container text. Canvas pages print in reading order. This implementation is in PR #62; automated test execution and native desktop accessibility/pointer acceptance remain pending.
- The offline drawing surface includes six built-in shape tools: rectangle, ellipse, triangle, diamond, line and arrow. Shapes use the existing permission-checked local ink stroke store, current pen colour and thickness, and work without a network service or additional drawing package. Regression tests are present; full repository test execution and native pointer/stylus acceptance remain pending.
- Per-page local version history with up to 10 saved checkpoints and restore.
- Per-page local file attachments with a 10 MB per-file limit, safe open/remove controls, attachment bytes for active pages and Recently deleted items included in Brightdesk project backups, and on-demand local previews for PNG, JPEG, GIF and WebP images after file-signature and SHA-256 verification. TXT, Markdown, CSV and JSON attachments also have an on-demand plain-text preview using strict UTF-8 decoding, SHA-256 verification and a 20,000-character display cap; previews are never rendered as HTML or Markdown.
- Import Markdown (`.md`/`.markdown`), plain-text (`.txt`) and HTML (`.html`/`.htm`) files into the active notebook section as separate new pages after a short no-write preview, and export the current page back to Markdown. The Markdown converter supports headings, paragraphs, emphasis, safe links, code blocks, lists, task markers, blockquotes, horizontal rules and simple tables. Valid exported `brightdesk-diagram` fences are checked and restored as editable Notes diagrams; unsupported fences remain code. Plain text remains plain text; HTML is passed through the local allow-list sanitizer, active embedded content is removed, and images become text placeholders. Raw HTML inside Markdown is treated as text, unsafe link destinations are removed, and existing pages are never replaced by a file import.
- Import Joplin `.jex` archives offline after a preview and confirmation. The importer checks the `.jex` extension, validates tar checksums and safe paths, checks raster-image signatures and Brightdesk page-size limits, then maps notebooks/folders into Brightdesk notebooks and section groups, brings across Markdown note content (including headings, lists, quotes, code blocks and tables), tags and to-do state, and imports referenced supported attachments into the trusted local file store. Missing or unsupported resources and malformed/unsupported item records are reported with example filenames or IDs; the original archive is never changed.
- Search across notebook names, section names, page titles, page tags, page contents and local TXT, Markdown, CSV and JSON attachments. Attachment text is read through the trusted local store, checked against its SHA-256 digest and searched within a bounded size budget.
- Internal page links and backlinks showing which other pages link to the current page.
- A visual offline equation composer with a live local preview and keyboard-accessible buttons for fractions, square roots, powers, subscripts, Greek letters and mathematical operators. Equations use a strict local command allow-list and accessible labels; this is not a full TeX/KaTeX/MathML or symbolic-calculation editor. See [Notes equations](docs/NOTES_EQUATIONS.md).
- Offline flowcharts and data charts: use Insert → Diagram or chart to add simple left-to-right/top-to-bottom acyclic flowcharts, sequence diagrams, indented mind maps, simple class diagrams, entity-relationship diagrams, state-transition diagrams, Gantt timelines, and bar, line and pie charts. Each diagram stores bounded text source; Brightdesk rebuilds an accessible SVG locally when a page opens, and its source can be edited later. This is a Brightdesk-native limited syntax, not full Mermaid compatibility, and it adds no runtime package or network service. See [Notes diagrams and charts](docs/NOTES_DIAGRAMS.md).
- Drawing now includes **lasso selection and grouped movement**: circle strokes, move selections with the mouse or arrow keys, resize them proportionally, rotate them in 15° steps and save transformed points through the permission-checked Notes service. The lasso is bounded to 512 points and movement keeps selected strokes within the page canvas.
- A read-only **View page source** inspector for the saved page record. It shows notebook/section location, page metadata, tags, dates, drawing-stroke count, attachment names/types/sizes/SHA-256 checksums, version summaries and saved page content as JSON text. The content preview is capped at 100,000 characters; attachment bytes, local file paths, permission identities and older revision content are excluded. Opening the inspector does not modify the note.
- Add and edit page tags with duplicate and length limits.
- Set and change Owner, Editor and Viewer permission rules at notebook, section and page levels, with restrictive inheritance.
- Rename sections and move pages (including nested subpage trees), sections and notebooks into the local Recently deleted area. Restoration preserves original IDs, hierarchy, versions, tags, ink, permissions and attachment references; attachment files are removed only after the permanent-deletion transaction is committed.
- Validate imported notebook IDs, section-group references, page relationships, nesting depth, roles, owners, tags, ink strokes, version history, attachments and content limits before a Brightdesk project is accepted.
- Preserve existing quick-note content by migrating it into a default notebook page without deleting the original legacy text field.
- Save notebook content and permission settings locally.
- Record Owner, Editor and Viewer access roles, with page-level access limited by the notebook-level grant.

Imports can be cancelled during local inspection and attachment storage. If a file write is already in progress, it finishes before cancellation is observed; Brightdesk Notes then removes every attachment already stored for that import and keeps the original notebook workspace unchanged.

**Recently deleted review status:** Recoverable deletion and permanent attachment cleanup are implemented on the separate draft recovery branch. This is not on `main` and is not a released feature; exact-head tests and native Windows, macOS and Linux acceptance remain outstanding.

**Still unfinished:** Full Mermaid compatibility and advanced diagram tools beyond the current offline flowchart/sequence/mind-map/class/ER/state/Gantt/bar/line/pie subset, richer document/media previews beyond supported image and plain-text previews, a full TeX/MathML visual formula editor beyond the current bounded powers/subscripts/fractions/roots/symbol formatter, full OneNote fidelity beyond the first .one/.onetoc2 import path (the feature branch now includes a preview-first UI, a cleanup-safe native helper bridge, typed conversion into a new Notes notebook and per-platform helper packaging configuration; actual Rust CI builds and native installer acceptance remain unverified; handwriting is imported into editable Notes strokes, while exact OneNote page placement and some pen effects remain approximate — see [OneNote import research](docs/ONENOTE_IMPORT_RESEARCH.md), [helper protocol](docs/ONENOTE_HELPER_PROTOCOL_V1.md), [implementation status](docs/NOTES_ONENOTE_IMPORT_IMPLEMENTATION.md) and [ADR 0001](docs/adr/0001-onenote-import-rust-helper.md)), advanced handwriting controls beyond the current lasso, grouped move, proportional resize and rotation tools, advanced tags/reminders and per-page Markdown storage/format switching beyond the new Markdown file import/export path, local dictation and audio/video recording, OCR, robust conflict resolution, online identity, hosted storage, sync, invitations, server-enforced sharing and multi-person collaboration. The current offline permission settings record intended access; they do not authenticate another person on the same computer or replace server-side authorisation. Do not describe any pending or unverified feature as released.






**Paragraph layout tools:** The review branch adds left, centre, right and justified alignment, plus indent/outdent commands in a dedicated Layout ribbon tab. Alignment is preserved as a restricted `text-align` style on approved block elements; other block styles and unsafe attributes are removed. Labels are translated in all four bundled language packs. Regression coverage is present; full test execution and native desktop acceptance remain outstanding.

**Rich-text appearance controls:** The review branch adds seven text sizes (10–48 px), a text-colour picker and a highlight-colour picker to the Notes Home ribbon. They act on selected text and preserve only approved inline size/colour/background styles when content is sanitised for local saving. Unapproved style declarations and other unsafe attributes are discarded. The labels are translated in all four bundled languages; tests have been added, while full test execution and desktop acceptance remain outstanding.

**Drawing pen controls:** The review branch adds a native colour picker and a 1–20 px pen thickness slider above the drawing canvas. New strokes use the selected settings; existing ink is not recoloured or resized. The controls and their labels are local, accessible and translated in all four bundled language packs. Regression coverage has been added; full test and native desktop verification remain outstanding.

**Drawing pen controls:** The review branch adds a native colour picker and a 1–20 px pen-thickness slider above the drawing canvas. New strokes use the selected settings; existing ink is not recoloured or resized. The controls and accessible names are local and translated in all four bundled language packs. Regression coverage has been added; the full test suite and native desktop verification remain outstanding.

**Ink eraser:** The review branch adds a tap-to-erase whole-stroke tool. It measures pointer distance to the rendered stroke paths, removes the nearest hit stroke through the permission-checked Notes service, and leaves other strokes and page text intact. The eraser state and canvas instructions are accessible and translated in all four bundled language packs. Automated regression tests have been added; execution and desktop pointer/touch/stylus acceptance remain pending.

**Image preview security:** Image previews are requested explicitly and read through the trusted local main process. Only PNG, JPEG, GIF and WebP files are supported. The service derives the returned MIME type from the filename extension, checks the file signature, enforces the existing 10 MB attachment limit and verifies the stored SHA-256 digest before returning bytes. SVG, HTML and other active-content formats are not rendered as previews. Preview bytes remain local and are never uploaded to a remote service. Regression tests cover valid previews, unsupported formats, mismatched file signatures and integrity failures; the new tests remain pending the exact-head GitHub Actions run.

## Desktop installers

| Platform | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) and archive (.zip) |
| Linux | x64 AppImage and Debian package (.deb) |

Installers are built and verified by this repository's release workflow. Publishing a GitHub Release is a separate manual choice and is disabled by default.

The complete ten-product desktop suite remains available from [Brightdesk-suite](https://github.com/conz20/Brightdesk-suite).

## Quality and security

Pull requests and pushes use GitHub-hosted Ubuntu runners to run the product and shared-engine test suite, verify the dependency lock and third-party licences, check release preflight and block high-severity dependency vulnerabilities. The same checks repeat daily. Dependabot checks npm packages and GitHub Actions weekly.

## Run from source

Use Node.js **24.22.2**.

This update uses Electron **45.6.1**, which embeds Node.js **24.23.0**. Electron's bundled runtime is separate from the development runtime. The coordinated Node.js **26.14.0 LTS** toolchain update is tracked separately in [Brightdesk Notes PR #51](https://github.com/conz20/Brightdesk-Notes/pull/51) and must be reconciled before these changes are integrated together.

    npm ci
    npm start

To build and verify an installer on its native operating system:

    npm run dist:product:mac
    npm run verify:product:mac

Use win on Windows or linux on Linux instead of mac.

## Project structure

- src/ — Brightdesk desktop renderer and product modules.
- `src/branding/icons/notes.svg` — original Brightdesk Notes application icon.
- `src/branding/previews/notes.svg` — workspace interface design.
- scripts/ — build and release verification tools.
- tests/ — automated product and shared-engine tests.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings all ten approved Brightdesk products together in one desktop installer.

## Licence and project identity

Brightdesk Notes source code is licensed under the standard MIT License in [LICENSE](LICENSE). MIT permits use, modification and redistribution of covered code, including commercial use and sale, provided the required notices are retained. Official Brightdesk downloads remain free of charge; that distribution policy does not narrow the MIT rights already granted.

MIT does not grant a general right to present a modified build as an official Brightdesk release or to use Brightdesk branding misleadingly. Third-party dependencies, fonts and other bundled resources retain their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The portfolio-wide [licensing and brand standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/LICENSING_AND_BRAND_STANDARD.md) and [official release identity policy](https://github.com/conz20/Brightdesk-suite/blob/main/BRAND-AND-RELEASE-IDENTITY.md) explain those boundaries.

## CI and installer build cadence

Pull requests and pushes to `main` run the product validation job. Markdown-only changes are excluded from this test workflow because they do not change executable product code; the README freshness check remains responsible for documentation changes. A separate **Cross-platform tests** workflow runs the exact Node.js `24.22.2` runtime, lock verification, licence verification and `npm test` on Ubuntu, Windows and macOS for executable changes. It verifies tests only; it does not build installers or publish releases.

A scheduled maintenance validation runs every **Wednesday at 04:41 UTC**. The scheduled run performs the Ubuntu-based test, release-preflight and dependency-audit job only; it does not create desktop installers.

The required test and README checks use GitHub-hosted Ubuntu runners; no private Mac runner or personal computer is needed. Windows, macOS and Linux installer builds remain manual, separate GitHub-hosted jobs. Publishing remains a separate opt-in action after all platform builds pass. No installer matrix runs on ordinary pull requests or pushes.

## Documentation freshness

The root README is maintained alongside the product, not as an end-of-project task. Every pull request that changes application code, tests, UI, design assets, screenshots, icons, configuration, dependencies, packaging, or build/release workflows must also update this README in the same pull request. Keep feature status, screenshots and visual references, application icons, setup/build instructions, platform compatibility, and repository links aligned with the latest verified implementation. Describe planned or untested functionality as planned, never as completed. The **README freshness** GitHub Actions check requires a root `README.md` update whenever a pull request or direct push to `main` changes a non-Markdown file; a passing check confirms inclusion, while reviewers remain responsible for checking factual accuracy and current visuals.


## Shared local storage foundation

This product vendors the browser-compatible JSON storage helper from [Brightdesk Common Libraries](https://github.com/conz20/Brightdesk-Common-Libs/blob/5adecbc4d1e4236a1587bd295addeb706f1aab86/src/browser/json-storage.js). The upstream commit is `5adecbc4d1e4236a1587bd295addeb706f1aab86`; the source Git blob is pinned to `c32eed522d283bcf24aeda25729c79f655b37497`.

The checked-in copy is loaded locally before the renderer. It is not fetched from a package registry or any remote service at runtime. Existing document keys are preserved: current documents continue to save under `brightdesk-docs-v3`, legacy `brightdesk-docs-v2` data remains readable, and setup preferences remain under `brightdesk-app-setup-v1`. Document content and settings remain on this device.

## Shared local JSON storage

Notes uses the Brightdesk Common-Libs JSON storage helper from a checked-in local copy at `src/vendor/brightdesk-common-libs/json-storage.js`. The exact upstream revision, source path, API version and Git blob SHA are recorded in `src/vendor/brightdesk-common-libs/UPSTREAM.json`. The consumer tests verify the pin, load order and existing storage-key compatibility.

The checked-in copy is loaded locally before the renderer. No package registry, GitHub access or runtime network request is required. Current documents continue to save under `brightdesk-docs-v3`, legacy `brightdesk-docs-v2` data remains readable, and setup preferences remain under `brightdesk-app-setup-v1`. Document content and settings remain on this device.

## Customer network policy

**Offline mode:** Notes must remain fully usable without an internet connection. Notebook content remains on the device unless the owner explicitly chooses to use the future online mode. Local editing, saving, export and search must not depend on a network service. The notebook sidebar shows the current offline-only state and explains that sync and sharing are not active in this build.

**Notes-only online mode:** The owner has authorised an optional online mode for synchronising notebooks between the owner's computers and sharing selected notebooks/pages with other people. This is a specific Brightdesk Notes exception; it does not change the network policy of the other Brightdesk products. Online identity, hosted storage, invitations, encryption/key management, server-side permissions, data deletion and account/identity lifecycle still require a reviewed security and service design. No online service, account sign-in, notebook upload, invitation or sync is implemented or enabled by this review branch. Do not send customer notebook content to a service until that design is approved and the customer explicitly enables sharing/sync.

The product may also check for, download and install official Brightdesk updates. Initial installer distribution takes place outside the running product. Spelling checks run locally; already-installed, integrity-verified dictionaries remain available offline. Entries not included in this build are catalogue information only and cannot be downloaded in-product. Future dictionary pack discovery, download and updates must use verified official Brightdesk resources; automatic hybrid fallback and the complete pack catalogue are still pending for this product.

No advertising, tracking, telemetry, crash reporting or external AI processing is permitted in either mode.


## Application identity

The Electron main process validates the configured product ID against the shared ten-product catalogue exported by `src/standalone-downloads.js`. The startup import is covered by `tests/main-product-catalog.test.js`, which guards the approved product list so unsupported IDs cannot enter the product launch path.

## Test discovery

`npm test` uses Node.js 24's built-in automatic test discovery (`node --test`). It runs discovered test files under `tests/`, including newly added regression tests, without maintaining a manually curated file list. Platform-specific installer acceptance must still be run on the relevant native operating system; a macOS test run does not verify Windows or Linux installer behaviour.


## Dependency security

ExcelJS's nested `unzipper` dependency is pinned to the patched `0.12.5` release. The lockfile and regression test guard the resolved version, and GitHub Actions runs the high-severity npm audit.

## Imported Microsoft source code

The Microsoft Fluent UI Web Components source snapshot is committed on this repository's `main` branch under `src/vendor/microsoft/fluentui-web-components/` for engineering review. It is not yet loaded by the Brightdesk Notes runtime. Before use, the complete FAST dependency set must be bundled locally, Brightdesk styling and accessibility reviewed, and product tests passed. See [the Microsoft source import map](docs/MICROSOFT_SOURCE_IMPORT_MAP.md).

Brightdesk is an independent product; these source imports do not imply Microsoft affiliation.


**Local page reminders:** Set one reminder date and time on a notebook page. Brightdesk Notes stores it with the notebook and shows a native desktop notification when it becomes due while the app is running. If the app is closed at the reminder time, the page shows the reminder as overdue the next time Notes is opened. Reminders are local-only; they do not use an account or online service. Recurring reminders and background alerts while Notes is closed are not included.


**Offline page templates:** New Notes pages can start as Blank, Meeting notes, Project plan or Study notes. Templates are built into Brightdesk Notes, saved as ordinary editable local pages, and never require a network connection. New subpages continue to start blank.


**Page backgrounds and paper patterns:** Each Notes page can use one of six built-in colours (White, Mist, Cream, Sky, Mint and Lilac) and one paper pattern: Plain, Small dots, Medium dots, Large dots or Triangle dots. The colour and pattern are saved separately with each page and apply only to its editing canvas. Patterns use local Brightdesk CSS, not downloaded images; the service accepts only fixed pattern names and colours, never arbitrary CSS or external image URLs. The labels are translated in the four bundled languages.


**Interactive checklists (review branch):** The Notes Home ribbon includes a **Checklist** command. It turns the current list into task items with native keyboard-accessible checkboxes; each checked state is saved with the page and restored when the page is reopened. Checklist content stays in the existing local Notes page format and works offline. Markdown task-list import creates the same interactive checkboxes, and Markdown export preserves completion as [x] and [ ] markers. The regression tests and native Windows/macOS/Linux acceptance remain pending.


**Offline equations:** Insert a mathematical expression into a Notes page with the Insert ribbon's **Insert equation** command. Type linear notation such as `E = mc^2`, `x_1` or `a^{n+1}`; use `^` for superscripts and `_` for subscripts, with braces to group a power or subscript. Equations are stored in the local page, rendered as safe text with superscript/subscript formatting, and exposed with an accessible mathematical label. This is a lightweight equation inserter, not a full visual formula editor or a symbolic calculator.


**Native page printing:** The Notes Home ribbon includes **Print page**. It saves the current page before opening the operating-system print dialog. The print layout keeps the page title and note content while hiding notebook navigation, editing controls, reminders, version history, backlinks and attachment/access panels. The print command uses the normal desktop printing workflow; it does not add a PDF conversion service or require an online provider. Automated test execution and Windows/macOS/Linux printer acceptance remain pending.


**Notes Review and offline proofing:** A **Review** ribbon tab provides word count and a toggle for the operating-system spell checker in the page editor. The selected proofing language is applied to the Notes editor. When a protected Brightdesk dictionary is installed, **Check with dictionary** runs a local Hunspell-based check through the trusted desktop process; it does not upload note text. The check is bounded to 200,000 characters and reports possible misspellings and suggestions without changing the page. Automated test execution and native platform proofing acceptance remain pending.


**OneNote import status:** PR #62 now contains a preview-first local .one/.onetoc2 import flow, bounded staging, a no-shell Rust helper process bridge, typed conversion into a new local Notes notebook, and Windows/macOS/Linux helper build and packaging wiring. It preserves the existing notebook and adds a separate imported notebook after confirmation. Recoverable warnings are also saved in a bounded, escaped and translated OneNote import report page inside the imported notebook, with source page names/IDs and warning codes; the report keeps the original page selected and indicates when details were omitted; the confirmation preview identifies the affected page when known, preserves ordinary paragraph tabs/line breaks, and neutralises other control bytes; inspection and local attachment storage can be cancelled through the translated Notes control; the current attachment write finishes, then all attachments already stored for that import are removed before any new notebook is committed; staging/helper temporary files are also cleaned; supported raster images and embedded files are streamed to private staging files, verified and copied into the trusted local attachment store with links to their pages; bounded handwriting paths are converted to editable Notes strokes and shown in the existing ink canvas, with relative placement preserved and exact page positioning/some pen effects documented as approximate. The helper binary has not yet been produced by a verified CI run or accepted in native installers, so this is branch implementation, not a released or verified feature. .onepkg import remains deferred until bounded CAB extraction is implemented and tested. There is no OneNote writer or export-to-OneNote feature.


**Plain-text attachment previews:** TXT, Markdown, CSV and JSON files can be previewed directly in the attachment list. Brightdesk Notes reuses the trusted local text reader, which verifies the stored SHA-256, enforces strict UTF-8 and a 1 MB read limit, then displays at most 20,000 characters in a plain-text region. Markdown and HTML-like strings remain literal text; they are not rendered or executed. Longer files show a translated truncation notice and can still be opened normally. Preview content is not sent to a remote service.

The Markdown interchange support is documented in [Notes Markdown import and export](docs/NOTES_MARKDOWN_INTEROPERABILITY.md).


**OneNote engineering status:** the branch now connects the staging module, Node helper client, main-process native inspect handler, Notes preview/confirm UI, typed notebook conversion, source-level image/file attachment extraction and trusted-store rollback, bounded editable handwriting conversion and the Rust parser source. The helper manifest pins onenote_parser 2.1.1. The installer workflow now makes each platform build depend on its matching Rust helper artifact. The macOS helper is cross-compiled for arm64 and x86_64 and combined into a universal binary; a pre-package check verifies both slices before the Notes installer includes the executable as a resource. The Cargo lockfile and successful native CI results are still outstanding, so no verified installers contain the helper yet. See [OneNote import implementation status](docs/NOTES_ONENOTE_IMPORT_IMPLEMENTATION.md).
