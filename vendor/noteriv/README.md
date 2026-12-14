# Noteriv portable note-source snapshot

This directory contains a small, verbatim source selection from [Noteriv](https://github.com/thejacedev/Noteriv), pinned at commit \`e91aa2b16cd8020434b1375469e443de137f1429\` (v3.0.7).

The copied TypeScript modules cover Markdown frontmatter boundaries, path/link resolution, headings/table-of-contents helpers, wiki-link anchors/backlinks and plain-text mention scanning. The upstream MIT licence is retained in \`LICENSE\`; exact source file Git blob hashes are in \`UPSTREAM.json\`.

The upstream tests and fixture are preserved as reference material in \`reference-tests/\`. They are Vitest tests from Noteriv and are not wired into Brightdesk Notes' current test runner.

## Integration status

**Reference source only; not loaded by Brightdesk Notes.** The modules use TypeScript and some expect a vault file index or application APIs. They are not drop-in JavaScript files for the current Notes textarea. Any future adoption must add a Brightdesk-owned adapter, use the existing local file/storage boundary, and add Brightdesk tests.

## Excluded upstream functionality

No Noteriv React/Tauri application, account, WebDAV or Git sync, Yjs collaboration, publishing, remote API, GitHub clipper, PDF viewer/export, AI/network feature, updater or upstream brand/font assets are included. Brightdesk's local-only customer runtime and original product identity remain in force.
