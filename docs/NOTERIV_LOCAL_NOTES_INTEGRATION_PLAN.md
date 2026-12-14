# Noteriv source reuse and Brightdesk Notes integration plan

## Purpose

Reuse small, portable parts of Noteriv's MIT-licensed Markdown note logic without copying its entire application or changing Brightdesk Notes' current behaviour in one step.

This PR is a curated source handover. The copied helpers are not imported into the Notes renderer and do not make notebook, wiki-link or backlink features available yet.

## Pinned upstream source

- Upstream: https://github.com/thejacedev/Noteriv
- Version: \`3.0.7\`
- Exact source commit: \`e91aa2b16cd8020434b1375469e443de137f1429\`
- Licence: MIT; exact upstream licence file preserved at \`vendor/noteriv/LICENSE\`.
- Exact copied source/test blob hashes and byte lengths: \`vendor/noteriv/UPSTREAM.json\`.
- Copied selected helpers: 5 TypeScript utility modules, 2 upstream reference test files and 1 shared JSON test fixture. All 9 copied upstream files, including the licence, match the recorded Git blob SHA.

## What has been copied

The selection is limited to independent Markdown/note utilities:
- Frontmatter block splitting and line counting.
- Note/file path handling, Markdown link destinations and wiki-link resolution.
- Heading extraction, anchors and table-of-contents helpers.
- Backlink/link scanning and plain-text mention detection.
- Noteriv's original tests and link-resolution fixture as reference material.

The tests are preserved in \`vendor/noteriv/reference-tests/\`. They are written for Noteriv's Vitest environment and are not automatically run by the current Brightdesk Notes test suite.

## Existing Brightdesk Notes boundary

The current Notes app is a local Electron quick-note editor that stores note text through Brightdesk's existing local JSON storage helper. It has no CodeMirror editor dependency, React/Next.js app framework or Tauri backend.

The selected Noteriv modules use TypeScript and assume a file-based vault/note index in some places. They are not drop-in files for the current textarea or current storage schema. Any adoption requires a Brightdesk-owned adapter and new tests; do not silently reinterpret or migrate the existing quick-note text.

## Proposed adoption order

1. Keep the existing quick-note screen and storage behaviour unchanged.
2. Design a Brightdesk-owned local note collection model before adopting path-based links. Decide how multiple notes, titles, file paths, aliases and attachments map to the existing offline storage.
3. Add Markdown frontmatter parsing only after the model and property-editing behaviour are specified. Preserve frontmatter/body text and line endings exactly where possible.
4. Adapt the path/link resolver to Brightdesk's own collection index. Validate path traversal, percent encoding, duplicate names, case handling, aliases and missing targets.
5. Add wiki links and heading/block anchors behind a local-only notes feature. Use the copied heading/anchor algorithms only after Brightdesk tests pass.
6. Add backlinks and unlinked-mention suggestions as a derived index. They must never rewrite note content without the user's action.
7. Add a native Brightdesk Markdown editor separately. Noteriv's React/CodeMirror components are not copied because they are tied to a different UI framework; choose or integrate a plain local editor component only after accessibility, offline packaging and product design review.

## Explicit exclusions

No Noteriv React/Next.js application shell, Tauri Rust backend, cloud or Git/WebDAV sync, Yjs collaboration, account/authentication flow, publishing, GitHub clipper/API, PDF viewer/export, AI/network features, updater, fonts, icons, screenshots or product artwork are imported.

No customer data is uploaded or sent to Noteriv or another service. Brightdesk's current local JSON storage, application shell, visual design, names and product assets remain in control.

## Verification gates

- Confirm each copied file against its upstream SHA in \`UPSTREAM.json\`; retain the MIT notice.
- Add Brightdesk-native tests for frontmatter boundaries, CRLF preservation, safe relative paths, percent decoding, duplicate names, wiki-link anchors and false-positive mention detection.
- Test Unicode filenames, case differences, missing files, malformed links and traversal above the local notes root.
- Test old local quick-note data loads unchanged and saves without silent conversion.
- Do not add a new production dependency for this source-only handover.
- Run the Notes GitHub quality and README checks; keep the work in a draft PR until the product adapter and test suite are ready.

## Current status

**Curated source copied and provenance verified; runtime integration not started.** The 5 helper modules, 2 original reference tests, fixture and MIT licence are preserved. All 9 copied upstream blobs match the recorded hashes. The current Electron quick-note editor, local storage and customer-facing workflow remain unchanged. No Noteriv features are claimed as complete.
