# Brightdesk Notes workspace roadmap

This document records the useful ideas identified while reviewing the public NoteCraft project and separates features that are now implemented from work that still needs its own design, tests and approval.

Brightdesk Notes is an independent Brightdesk product. NoteCraft is a reference for product capabilities only; Brightdesk uses its own implementation, interface, names, artwork and code.

## Implemented in this change

- Multiple local notebooks, each with sections and pages.
- Nested pages with no product-imposed depth limit.
- Page titles and tags.
- Search across notebook page titles, content and tags.
- Blank, meeting, project, daily and research page templates.
- Automatic migration of the previous single quick note into My Notebook > General, preserving its title and text.
- Continued local-device autosave using Brightdesk's existing storage flow.

## Useful follow-on work

These are candidates, not claims that the features already work:

1. **Rich page editing and preview.** Add safe, accessible formatting for headings, lists, quotations, tables and links, with a clear editing mode and a faithful reading view.
2. **Page links and navigation.** Add stable internal links between pages, backlinks, recent pages, breadcrumbs and keyboard navigation.
3. **Attachments and images.** Add explicit local file-copy or link choices, clear attachment ownership, safe file-type validation, size limits and a way to remove unused assets. Keep attachments inside an exportable notebook package.
4. **Portable notebook export and import.** Support a documented Brightdesk notebook format, Markdown and HTML folder import/export, safe path validation and conflict reporting. Do not overwrite existing notes silently.
5. **History and recovery.** Add page snapshots, a recycle bin and local notebook backups with clear restore and retention controls.
6. **Diagrams, equations and drawing.** Add accessible diagram and equation blocks and optional pen input only after the relevant editor and file formats are designed.
7. **Local audio and dictation.** Consider recordings and optional on-device speech-to-text only when the model, permissions, file lifecycle and platform acceptance tests are ready.
8. **Accessibility and language support.** Test keyboard-only operation, screen readers, high contrast, right-to-left text, composition input and display/proofing language behavior across Windows, macOS and Linux.

## Brightdesk boundaries

- Notebook data stays on the customer's device unless the customer explicitly exports or moves it.
- No Brightdesk-hosted notebook sync, customer accounts, collaboration server, telemetry, advertising or remote AI.
- A customer may choose an ordinary local or user-managed synced folder when a future folder-based notebook format is implemented; Brightdesk must not require a Brightdesk sync account or service.
- Do not copy NoteCraft source code, branding, artwork, names or documentation. Build original Brightdesk functionality and preserve the independent product identity.
- OneNote-specific binary import is not part of this implementation. Any future compatibility work must be clean-room, format-focused, tested against user-supplied files, and must not add a Microsoft runtime or service dependency.

## Reference

- [NoteCraft source repository](https://github.com/AlienTechSoftware/notecraft)
- [NoteCraft feature comparison](https://github.com/AlienTechSoftware/notecraft/blob/main/docs/feature-parity.md)
- [NoteCraft folder format description](https://github.com/AlienTechSoftware/notecraft/blob/main/docs/folder-format.md)

This roadmap is reviewed against the current Brightdesk Notes source. Remove a feature from the future-work list only after its implementation and regression tests demonstrate it works.
