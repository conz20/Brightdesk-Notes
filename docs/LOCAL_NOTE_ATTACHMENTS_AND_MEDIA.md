# Local note attachments and media

> **Status:** Product implementation brief. This document does not claim that all listed behaviour is already implemented.

## Scope

Brightdesk Notes owns notes, pages, notebooks, sections, tags, links and attachment records. It can use shared Brightdesk processing for local attachment inspection and bounded media previews.

## Required behaviour

- Attach files only through explicit local selection or a local workspace action.
- Detect actual media type from content, then enforce supported type, byte-size and decoded-dimension limits.
- Keep attachment bytes in product-managed local storage and use opaque attachment identifiers in note content.
- Generate thumbnails and previews away from the editor's main thread.
- Use a bounded cache; evict derived preview data without deleting the original attachment.
- Make attachment references resilient to rename, move, missing files and recovery from backup.
- Do not fetch remote links or external media automatically.
- Preserve note text, hierarchy, tags and attachment relationships when exporting or archiving.
- Do not place machine-specific absolute paths, account names or device identifiers in portable exports.

## Ownership

Notes owns note/section/page structure, attachment relationships, local save/recovery, search indexing and UI. Common Libraries may define neutral media and background-work metadata. Engine may provide native signature inspection and image resizing.

## Acceptance checks

Test duplicate attachment references, renamed or missing files, unsupported/corrupt media, oversized images, preview cache eviction, offline reopen, backup restore, export portability and safe cancellation of large import/export operations.