# Brightdesk Notes expansion plan

Status: approved product direction for implementation planning; features in this document are not claims of current availability.

Research reference: AlienTechSoftware/NoteCraft, reviewed 12 December 2026. The reference repository's latest release at review time was v0.0.34. This document records product ideas and capability requirements only. It does not copy NoteCraft source code, assets, interface artwork, naming, or implementation.

## Product decision

Brightdesk Notes should grow from its current quick-note editor into a complete, local-first notebook and knowledge workspace. Keep the existing Brightdesk Notes product identity, Electron desktop architecture, Brightdesk design system, and integration with the ten-product Brightdesk Office Suite.

The existing Notes editor currently stores one note's text in the `brightdesk-docs-v3` local document record. The current README correctly describes it as a quick-note editor and explicitly says notebook hierarchies, sections, linked pages, and attachments are not finished. Preserve that honesty until each feature is implemented and verified.

## Non-negotiable Brightdesk boundaries

- Keep Brightdesk Notes as one of the existing ten approved Brightdesk products. Do not add a product.
- Keep all customer content on the user's device. No Brightdesk account, subscription, cloud notebook service, telemetry, advertising, remote AI, or customer-document upload.
- No runtime network access for note-taking. The only permitted product network purpose remains official Brightdesk update delivery under the existing explicit customer approval flow.
- Do not add Microsoft services, Adobe dependencies, or a dependency on another vendor's hosted service.
- Use original Brightdesk names, icons, artwork, layouts, and implementation. Product comparisons may explain familiar workflows but must not reproduce proprietary branding or assets.
- Keep the product compatible with Windows, macOS, and Linux, and preserve the existing desktop installer and release requirements.
- Keep existing quick-note data readable. Migrate existing local data safely and non-destructively; never silently discard or overwrite customer notes.
- Keep the product usable offline. Any speech recognition, OCR, handwriting recognition, diagram rendering, and search processing selected for implementation must run locally.
- Respect Brightdesk licensing and third-party notice requirements. Do not introduce a dependency until its licence, distribution obligations, maintenance health, platform support, and offline behaviour have been reviewed.

## Feature decisions

### Build into the core product

| Capability | Decision and expected behaviour |
|---|---|
| Notebook navigation | Add notebooks, section groups, sections, pages, and nested subpages with expandable navigation and clear selection. |
| Page hierarchy | Allow pages to contain child pages without an arbitrary shallow nesting limit. Provide create, rename, move, reorder, duplicate, and safe delete/recovery flows. |
| Rich page editor | Replace the single plain-text field with a structured editor supporting headings, paragraphs, bold, italic, underline, links, quotes, numbered and bulleted lists, task lists, code blocks, and horizontal rules. |
| Content blocks and containers | Support movable and resizable content containers on a page, with predictable keyboard alternatives and a sensible reading order. Keep a linear page layout as the accessible default. |
| Tags | Provide useful built-in tags such as To Do, Important, Question, Remember, Definition, Highlight, Contact, Address, Phone, Website, Idea, and Critical. Tags must be searchable and editable. |
| Search | Search page titles and body content across all notebooks, show useful snippets, and open the matching page. Include filters for notebook, section, tag, and date when practical. |
| Page links | Link pages and subpages internally, and support ordinary external web links. Broken links must be detectable and recoverable. |
| Tables | Create and edit tables with row/column operations, cell formatting, and keyboard navigation. |
| Images and attachments | Insert, paste, and drag files into a page. Offer a clear choice between copying a file into the notebook and linking to an existing local file. Show previews where safe and support opening the original file. |
| Equations | Provide a native equation editor and readable rendering for common mathematical notation. Unsupported input must remain visible and editable as text. |
| Diagrams and charts | Support editable text-based diagrams and charts rendered locally. Keep the source accessible and preserve it if rendering fails. |
| Themes and colours | Provide light and dark themes, accessible accent choices, and optional notebook/section colours. Verify contrast in automated tests. |
| Autosave and recovery | Save safely using atomic writes or equivalent durable storage. Show save state, preserve recoverable versions, and protect against interrupted writes. |
| Import and export | Provide safe import/export of Brightdesk's documented notebook format. Plan OneNote import as a separate compatibility workflow with clear preview, conflict handling, and an import report. |
| Accessibility | Support keyboard-first operation, visible focus, screen readers, scalable text, high contrast, reduced motion, and logical navigation. |

### Add after the core is stable

| Capability | Decision and safeguards |
|---|---|
| Page history | Keep recoverable page versions with preview, restore, and clear retention controls. |
| Recycle bin | Allow recovery of deleted pages and sections before permanent removal. Make permanent deletion explicit. |
| Local backups | Let customers choose a local backup folder, interval, and retention count. Verify backups and offer restore as a copy by default. |
| Drawing and ink | Add pen, highlighter, eraser, lasso, shapes, and stylus pressure support where the platform provides it. Keep ink local and editable. |
| Handwriting conversion | Add local handwriting-to-text or handwriting-to-equation conversion only when quality, supported languages, accessibility, and model licensing are verified. Always allow review before insertion. |
| OCR | Offer local text recognition for images and scanned attachments, with explicit review and indexing controls. |
| Audio recording | Add local recording attached to a page, with clear recording state and explicit controls. Never record in the background. |
| Dictation | Add optional on-device dictation. Require explicit start/stop, show the transcript for review, and insert only after customer confirmation. |
| Language support | Expand interface and proofing languages, including right-to-left scripts. Test bidirectional cursor movement, selection, mixed-direction text, and mirrored layouts before claiming full RTL support. |
| Multiple note windows | Allow a second note window and quick-note capture without losing the current editing position. |
| Templates | Include practical page templates and let customers save their own. Preview templates before applying them. |

### Do not bring across

- NoteCraft branding, name, artwork, logos, screenshots, source code, or distinctive visual styling.
- Its Rust/egui architecture as a replacement for the established Brightdesk desktop architecture.
- Hosted playgrounds, community chat, Discord links, online notebook services, or third-party sync integrations.
- A network listener, loopback control port, or general-purpose remote command execution surface as a default feature.
- Automatic cloud sync or collaborative editing that would require customer content to leave the device.
- PDF printout conversion or Office-to-PDF conversion. This conflicts with Brightdesk's no-PDF-conversion requirement.
- Unreviewed dependencies, bundled executables, language models, fonts, or artwork.
- Password-protected sections in the first implementation. Reconsider only with a reviewed threat model, secure key handling, recovery design, and cross-platform tests.
- Features marked experimental, partial, or unsupported in the reference unless Brightdesk has its own verified implementation and acceptance tests.

## Storage and migration direction

Do not adopt another product's folder format blindly. First define and document a Brightdesk-owned notebook format with:

- Stable notebook, section, page, and block identifiers.
- Explicit schema and format versions.
- A documented representation for hierarchy, ordering, tags, timestamps, links, and page content.
- A clear asset/attachment directory and safe relative-path rules.
- Atomic save behaviour, conflict-copy behaviour, and recovery after interrupted writes.
- Validation that rejects path traversal, unsafe links, malformed metadata, oversized input, and duplicate identifiers.
- A migration from the existing `brightdesk-docs-v3` quick-note record that preserves the original text and title.
- Round-trip tests proving that import, edit, save, reload, and export preserve supported content.

A file-based format is preferred if it can be implemented safely and consistently across all three desktop platforms. A local database may be considered only if it materially improves reliability and remains entirely local; it must not become a cloud or server dependency.

## User experience direction

- Open directly into the last-used notebook and page, with a clear way to create a notebook or quick note.
- Use an original Brightdesk navigation pane for notebooks, section groups, sections, and nested pages.
- Use a contextual Brightdesk editing ribbon with Home, Insert, Draw, Review, and View groups as features become available.
- Keep the writing canvas calm, uncluttered, and readable.
- Make common actions discoverable without forcing customers to learn keyboard shortcuts.
- Provide undo and redo for editing actions.
- Make destructive actions recoverable wherever practical.
- Clearly label unavailable or unfinished controls; do not show fake or inert buttons.
- Use the shared Brightdesk visual and accessibility standards.

## Delivery order

1. **Foundation:** inspect current Notes code and tests; design the notebook data model, format, migration, validation, and persistence; add model and migration tests.
2. **Notebook structure:** notebooks, sections, pages, nested subpages, navigation, ordering, and safe deletion/recovery.
3. **Writing experience:** structured rich-text editor, blocks, lists, checklists, tables, tags, internal links, undo/redo, and autosave.
4. **Find and organise:** full-text search, tag summary, filters, notebook colours, themes, and page templates.
5. **Attachments and creation tools:** images, files, equations, diagrams, charts, and content containers.
6. **Protection and resilience:** page history, recycle bin, local backup/restore, integrity checker, and migration tooling.
7. **Advanced input:** drawing, stylus, OCR, handwriting conversion, audio recording, and local dictation.
8. **Compatibility and polish:** OneNote import, RTL and multilingual acceptance, keyboard/screen-reader verification, and cross-platform release checks.

Do not skip ahead by presenting later-phase capabilities as finished.

## Acceptance gates

Every implemented capability must have:

- Product-specific automated tests, including failure and malformed-input cases.
- Migration and backward-compatibility tests for existing customer data.
- Keyboard and accessibility coverage for the complete user workflow.
- Offline verification and a test proving customer content is not sent over the network.
- Windows, macOS, and Linux compatibility evidence.
- Dependency and licence review for any new third-party component.
- Updated customer documentation and genuine screenshots from a verified running build.
- A clear status: implemented and tested, partially implemented, planned, or not supported.

## Reference

- Research repository: https://github.com/AlienTechSoftware/notecraft
- Reference README: https://github.com/AlienTechSoftware/notecraft/blob/main/README.md
- Reference feature comparison: https://github.com/AlienTechSoftware/notecraft/blob/main/docs/feature-parity.md
- Reference folder format: https://github.com/AlienTechSoftware/notecraft/blob/main/docs/folder-format.md
- Reference gaps and roadmap: https://github.com/AlienTechSoftware/notecraft/blob/main/docs/gaps.md and https://github.com/AlienTechSoftware/notecraft/blob/main/ROADMAP.md

This is a Brightdesk product decision record, not a claim that these features have already been implemented.
