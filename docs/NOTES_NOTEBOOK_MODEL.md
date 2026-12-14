# Brightdesk Notes notebook data model

## Status

This document describes the first local notebook foundation in the review branch. It is not a claim that the feature set is released or fully verified. Online accounts, hosted storage, synchronisation and multi-person collaboration are not implemented by this foundation.

## Local data shape

A Notes document keeps the existing Brightdesk local document envelope and adds:

- `schemaVersion`: current notebook schema version (currently `1`).
- `notebooks`: an ordered collection of notebooks.
- `activeNotebookId`, `activeSectionId`, `activePageId`: current navigation selection.
- `recoveryBin`: up to 1,000 local recovery records for pages, sections and notebooks moved out of the active collection.

Each notebook contains its own `id`, `title`, creation/update timestamps, `permissions` and `sections`.

Each section contains its own `id`, `title`, order, timestamps, `permissions` and a flat `pages` collection. Pages use `parentPageId` to represent nested subpages without duplicating their content. Each page contains `id`, `title`, `content`, `format`, `parentPageId`, `tags`, `order`, timestamps and `permissions`. The first renderer supports safe, sanitised HTML for basic rich-text formatting; legacy plain-text content remains readable and is converted only when the user edits the page.

## Migration and data preservation

The current quick-note fields are `title` and `text`. When a document has no notebook schema, the migration creates a default notebook, a General section and one page. The existing text remains in the legacy `text` field as well as being copied into the new page. This is deliberately non-destructive so older code and project files can still read the prior field while the rest of the migration is developed.

The current local storage key remains `brightdesk-docs-v3`; legacy `brightdesk-docs-v2` remains a fallback read source. This foundation does not require a second database, cloud provider or network connection.

## Roles and inherited access

The current role set is:

- **Owner:** can read, edit and manage notebook permissions.
- **Editor:** can read and edit.
- **Viewer:** can read only.

A notebook grant is required before a section or page rule can be added for that person. Section/page rules can reduce the access inherited from the notebook; they cannot increase it. For example, a Viewer rule on a page narrows an Editor's notebook access to view-only on that page.

Unknown roles and actions fail closed. Only a notebook Owner can change permission entries. The final notebook Owner cannot be removed.

## Offline permission boundary

Permission entries can be configured and saved while offline so that the intended access rules can travel with a notebook when the owner later chooses to share it. In this initial foundation, the local desktop has no separate person sign-in for each principal. Therefore these entries are access metadata and role-policy logic, not proof of another person's identity and not an operating-system account boundary. The UI explains this limitation.

Before online sharing is enabled, a separate security design must define identity verification, server-side authorisation, secure transport, encrypted storage, key management, invitation lifecycle, access revocation, deletion and behaviour for devices that remain offline. The renderer must never be trusted as the security boundary.

## API

The local service is `src/notes-service.js` and exposes:

- `createNotesWorkspace`
- `migrateNotesDocument`
- `createSectionGroup`
- `renameSectionGroup` (renames a group without changing its sections)
- `removeSectionGroup` (removes only the group and keeps its sections/pages in All sections)
- `createSection`
- `moveNotebook` (moves a notebook up or down without changing its ID or contents)
- `moveSectionSibling` (moves a section up or down while preserving its pages and group assignment)
- `moveSectionToNotebook` (moves a complete section between notebooks with owner and permission checks)
- `createPage`
- `renameSection`
- `movePage` (moves a page together with its nested subpages between sections, optionally reparenting it)
- `movePageSibling` (moves a page up or down among pages with the same parent)
- `removePage` (legacy low-level removal helper; the Notes UI uses the separate recovery service instead)
- `getPage`
- `getEffectiveRole`
- `can`
- `setPermission`
- `removePermission`

The service is deliberately storage-agnostic: the caller persists the returned object using the existing local Brightdesk JSON storage helper.

The separate `src/notes-recovery.js` service exposes `trashPage`, `trashSection`, `trashNotebook`, `list`, `restore`, `getAttachments` and `permanentlyDelete`. It mutates the same workspace object and leaves persistence to the existing Notes renderer/local JSON storage path.

## Notes workspace features in the review branch

The Notes UI includes notebook-wide local search over notebook names, section names, page titles, tags and page contents; selecting a result opens the matching notebook, section and page. The editor includes basic rich-text formatting (bold, italic, underline, headings, lists, quote, undo/redo) and 2×2 table insertion. Sections can be renamed and organised into groups. Pages can be moved between sections together with their nested subpages, and can optionally be nested below a page in the destination section. Moving checks edit access across the entire page tree, prevents cycles and nesting deeper than 32 levels, and refuses to leave the source section empty. The navigation exposes recoverable delete actions for pages, sections and notebooks.

These controls are still under review and are not considered a released or verified feature until the repository's required checks complete.

## Validation at import boundaries

`validateNotesDocument` is called by Notes migration and by Brightdesk project-file validation. It rejects unsupported schema versions, malformed or duplicate recovery records, unsupported item types, invalid timestamps, invalid recovery collection sizes and invalid archived notebook/section/page content (including versions, attachments, permissions and nested page relationships), in addition to duplicate IDs, invalid or missing owners, unknown permission roles, malformed page content/formats/tags, broken parent references, page cycles and hierarchies deeper than 32 levels. Limits include 200 notebooks, 500 sections per notebook, 20,000 pages total, 10 MB content per page, 20 tags per page and 1,000 recovery records. Imported content remains subject to the renderer's HTML allow-list before it is placed into the editor.

The access panel can add, change and remove direct Editor/Viewer rules at notebook, section and page levels. The display distinguishes a direct rule from its effective inherited permission when a more restrictive parent rule applies.

## Importing Markdown, text and HTML files

The local page importer accepts Markdown (`.md`/`.markdown`), plain text (`.txt`) and HTML (`.html`/`.htm`) files up to 10 MB. A short preview and confirmation happen before a new page is created; the currently open page and all existing pages are kept. Plain-text files are stored as plain text. Markdown is converted by the existing local Markdown converter and checked by the Notes HTML allow-list. HTML files are parsed locally, active embedded elements are removed, image elements become descriptive text placeholders, and the resulting body is passed through the same allow-list sanitizer used by Notes editing and persistence. Unsupported tags and unsafe link destinations are reduced to safe text; no remote conversion service is used.

## Safe external hyperlinks

The Notes editor supports HTTPS, HTTP and mailto links. The page HTML allow-list accepts only those absolute link schemes, strips other anchor attributes, and converts unsafe or malformed anchors to plain text. Link activation is routed to a main-process IPC handler; the main process validates the destination again and only then calls Electron's external-link handler. Script, data, file and other URI schemes, credentials in URLs and links longer than 2048 characters are rejected.

Internal page links and backlinks are implemented in the review branch; they remain local to the current notebook data and do not require a network service.

## Section groups

Notebooks may contain named section groups in addition to the ordered section list. Sections use an optional `groupId`; a missing or null group means the section remains in All sections. A group cannot be referenced unless it exists in that notebook. The workspace supports creating, renaming and removing groups, filtering the section list by group, adding a new section to the selected group, and moving a section between a group and All sections. Removing a group never deletes its sections or pages; member sections become ungrouped and remain visible under All sections. Group rename/removal requires notebook edit access. Existing notebooks without a `sectionGroups` array remain valid and are treated as having no groups.

## Recently deleted and recovery

The local recovery service is `src/notes-recovery.js`. It moves content into the existing Notes workspace's `recoveryBin` array; it does not create a second database or file store. The item retains the original content object, IDs, order, nested-page parent links, versions, tags, ink, permission metadata, and original notebook/section location. Restoring a page tree or section reuses the original IDs and original position where that location still exists. A deleted subpage cannot be restored until its original parent page is restored. If a deleted section's original group was removed in the meantime, its saved group metadata is used to recreate that group during restoration.

A page deletion moves its complete descendant tree as one item, including attachments from every subpage. Section and notebook deletion move the complete contents. The active workspace always keeps a valid page, section and notebook shell when the last item at that level is moved to Recently deleted. These empty replacement shells are ordinary editable local content and can themselves be moved to Recently deleted.

The Notes UI snapshots the current workspace before moving a notebook, section or page to Recently deleted, and before restoring an item. If the local workspace save fails, it reinstates the snapshot, restores the previous section-group selection when applicable, rerenders the previous navigation/content, reports the save failure and does not resynchronise reminders. The corresponding save-failure message is translated in all bundled language packs.

Attachment files remain in the private Notes attachment store while their metadata is held in Recently deleted. The recovery list supports Restore and Delete permanently. Permanent deletion first moves all listed attachment files into a protected staging folder on the same local volume, then saves the removal of the recovery record, and only then writes a commit marker and purges the staged files. If staging or the local workspace save fails, the files and recovery record are restored. If the application closes during staging, the next attachment-store initialisation restores uncommitted files; if cleanup is interrupted after the commit marker, the next initialisation removes the committed staging folder. Missing attachment files are treated as already cleaned up. The recovery collection is limited to 1,000 records and has no automatic expiry or background purge. Restoring content refuses collisions with existing notebook, group, section, page, revision and attachment IDs rather than silently replacing or merging records.

The recovery data and its attachment bytes are included in `.bdesk` project backup/restore. Project import restores attachment files for live and recovery-bin items together and rolls back newly created files if a later restore operation fails. All operations are local-only; Recently deleted does not add sign-in, cloud sync, online identity or a remote dependency.
## Page ordering

Pages can be moved up or down within their current sibling group using accessible controls. A page keeps its existing parent and all its descendants when it changes position. Reordering checks edit permission for the selected page, adjacent page and section; it changes order values only and does not rewrite page content or attachment files. The controls disable at the first and last positions.

## Notebook and section ordering

Notebook order is stored by the ordered `notebooks` collection. The service can move an editable notebook up or down and checks edit access to both the selected and adjacent notebooks. Section order is stored in each section's `order` field; section reordering checks edit access to both sections and renumbers the list without changing page content or section membership.

## Moving sections between notebooks

`moveSectionToNotebook` moves a complete section, including its pages, nested-page relationships, versions, ink, attachment references and direct permission metadata. A source notebook must retain at least one section. The actor must be an Owner of both notebooks because a cross-notebook move changes the notebook access boundary. Every principal with source notebook access or a direct section/page rule must retain the same effective role after the move. The service rejects missing grants and role downgrades or escalations; it never silently creates broader notebook access. A section group belongs to its original notebook, so the move places the section in All sections unless a valid destination group is supplied.

Moving a section into another notebook can make it visible to people who already have access to that destination notebook. The UI asks for confirmation before moving. These offline permission rules remain metadata and policy logic, not authentication of another person on the same device.

## Moving pages between sections

`movePage` moves the selected page and every nested descendant as one tree. It can place the moved root at the top level of another section or under an existing destination page. Descendant parent links, page content, tags, revisions, ink, permission metadata and attachment IDs are preserved. The operation requires edit permission for every page in the tree and the destination section (plus the destination parent when supplied). It rejects cross-section parent references, cycles, moves that would exceed 32 levels, and moves that would leave the source section empty. Both sections and the notebook receive updated timestamps and contiguous order values.

The renderer provides destination-section and destination-parent selectors. Moving is local-only; attachment files remain in the existing Notes attachment store and are not copied or uploaded.

## Ink strokes

Each page may contain `inkStrokes`, an array of strokes. Each stroke stores a six-digit HEX colour, width and normalised coordinate pairs between 0 and 1. The drawing UI accepts pointer input, including stylus and touch pointers, and stores the resulting strokes with the page. The validator enforces limits of 500 strokes per page, 5,000 points per stroke, and 100,000 points per page. Only a principal allowed to edit the page may add a stroke. The first drawing surface is a basic pen layer; selection, eraser, stroke editing and richer handwriting tools remain future work.

## Local file attachments and project backups

The Notes main process stores page attachments in a private folder under the Brightdesk Notes user-data directory. The renderer receives metadata only; it does not receive arbitrary file-system paths. Attachment IDs are random version-4 UUIDs, filenames are restricted to safe basenames, files are limited to 10 MB each, and page references are limited to 20 attachments. Metadata records MIME type, byte size and SHA-256 digest.

The main process exposes only specific add/open/remove operations. Opening an attachment revalidates its ID and path. Executable and script-like extensions are blocked from direct opening; the file may remain stored as an attachment. Project backup adds the file bytes as base64 to the exported `.bdesk` JSON for attachments on active pages and in Recently deleted records (including deleted page trees, sections and notebooks). Project import restores both sets of files, validates metadata, size and backup encoding, verifies the SHA-256 digest, writes a new local copy and replaces its ID. Restoring attachments rolls back files created earlier in the same import if a later attachment fails.

A Brightdesk project can contain up to 25 MB of raw Notes attachments in total; the complete project remains subject to the existing 50 MB project-file limit. This is an offline local-file feature: it does not upload attachments to a server.

## Internal page links

A page may contain an internal `brightdesk-notes:<page-uuid>` link. The HTML sanitizer permits only the exact UUID form for this private scheme. When clicked, Notes looks up the target page in the local notebook collection and switches to its notebook, section and page. Internal links never open a browser or invoke the external URL handler. If the target page has been moved to Recently deleted or permanently deleted, Notes reports that it can no longer be found. Page-link insertion currently resolves a unique exact page title; duplicate page titles must be renamed before insertion.

## Page version history

Pages may store up to 10 manually saved revisions. Each revision captures the page title, body, content format and tags. A revision body is limited to 1 MB. Saving an identical revision twice does not create a duplicate. Restoring a revision first attempts to preserve the current page as a revision, then restores the selected snapshot. Revision history is local metadata and is included in the normal Brightdesk project backup. It does not provide server-side audit history or cross-device history until online sync is designed and implemented.

## Backlinks

The workspace scans notebook pages for internal `brightdesk-notes:<page-uuid>` anchors and shows a backlink list on each page. Selecting a backlink opens the source page. Backlinks are derived from local page content; no network service is required.

## CI runner policy

The Notes test and README freshness workflows now target `ubuntu-latest` GitHub-hosted runners, not the private self-hosted macOS runner. The platform installer matrix continues to use GitHub-hosted Windows, macOS and Linux runners when manually dispatched. The latest GitHub Actions attempts have failed before any step began and report no assigned runner ID; therefore they do not constitute a test failure or a successful test run. Exact-head full test execution remains outstanding.
