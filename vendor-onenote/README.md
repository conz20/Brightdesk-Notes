# Brightdesk Notes — Microsoft OneNote helper

This folder contains the Brightdesk-owned native Rust helper used by Brightdesk Notes to inspect/import Microsoft OneNote files and to generate local OneNote notebook exports.

It is a supporting integration for **Brightdesk Notes**. It is not a separate customer-facing application and does not contain the NoteCraft portable-folder integration.

## What lives here

- `Cargo.toml` — Rust package manifest for `brightdesk-onenote-helper`.
- `src/main.rs` — helper entry point, request dispatch, OneNote parsing/import flow, response validation and resource limits. It also loads the NoteCraft-derived `.onepkg` package adapter from `../vendor-notecraft/onepkg-package-adapter.rs`.
- `src/export_protocol.rs` — typed Brightdesk export request/manifest protocol.
- `src/onenote_writer.rs` — Brightdesk's adapter that maps validated Brightdesk notebook data into OneNote section and notebook files.
- `LICENSES/MIT.txt` — MIT licence for the Brightdesk-maintained helper package code, matching the repository-root `LICENSE`.
- `LICENSES/MPL-2.0.txt` — licence text for the separately licensed `onenote_parser` dependency.
- `LICENSES/README.md` — explains the scope and locations of the applicable licence texts.
- `THIRD_PARTY_NOTICES.md` — provenance, licence and attribution information for the parser and other components.

## Relationship to vendor-notecraft

The two folders have different responsibilities:

- **`vendor-onenote/` (this folder)** contains the OneNote-specific helper, import/export protocol and Brightdesk OneNote writer.
- **`vendor-notecraft/`** contains NoteCraft-related integration code, adapted NoteCraft source, provenance records and NoteCraft licence notices. It also contains the NoteCraft-derived OneNote reader, format crates and `.onepkg` CAB extraction adapter used by this helper.

The Rust manifest uses local Cargo path dependencies into `../vendor-notecraft/third-party/`. The OneNote helper loads the CAB adapter from `../vendor-notecraft/onepkg-package-adapter.rs`. Keep NoteCraft-derived source and its notices in `vendor-notecraft/`; do not copy those sources or licence files back into this folder.

## Local processing and safety

The helper is designed to run locally as a child process of the Brightdesk Notes desktop application:

- It receives a versioned JSON request and returns a bounded JSON response.
- It reads staged input from Brightdesk-controlled private temporary storage; it does not accept arbitrary renderer-supplied filesystem paths.
- OneNote package extraction and notebook inspection are local. The original source files are read, not modified.
- The import/export paths enforce limits on file counts, sizes, nesting, text, pages, attachments and output files.
- Unsafe paths, traversal, collisions, unsupported files and invalid manifests are rejected.
- Export output is staged and checked before Brightdesk publishes it; existing destinations are not silently overwritten.
- Notebook content is not uploaded to a remote service by this helper.

These protections are implemented across the Rust helper and its Brightdesk main-process caller. Do not weaken one side without reviewing the corresponding checks on the other side.

## Build and test

From the repository root, with the pinned Rust toolchain installed:

```sh
cargo fmt --manifest-path vendor-onenote/Cargo.toml -- --check
cargo metadata --manifest-path vendor-onenote/Cargo.toml --locked --format-version 1 --no-deps
cargo test --manifest-path vendor-onenote/Cargo.toml --all-targets --all-features --locked
cargo clippy --manifest-path vendor-onenote/Cargo.toml --all-targets --all-features --locked -- -D warnings
cargo build --manifest-path vendor-onenote/Cargo.toml --release --all-features --locked
```

The repository's OneNote helper workflow also checks the separate NoteCraft-derived reader crate under `vendor-notecraft/` on Linux, Windows and macOS. Use the repository's pinned toolchain and committed lockfiles when running release verification.

## Compatibility and acceptance status

The import path supports local `.one` section files, `.onetoc2` notebook indexes and `.onepkg` packages, subject to the documented parser and conversion limits.

The export implementation generates OneNote `.one` section files and a root `.onetoc2` notebook index, and performs an internal read-back check. **That internal check is not proof of Microsoft OneNote application compatibility.** Independent Microsoft OneNote desktop open/save/reopen acceptance, along with successful exact-commit CI and platform release verification, must be completed before claiming full compatibility.

See:
- [OneNote import implementation](../../docs/NOTES_ONENOTE_IMPORT_IMPLEMENTATION.md)
- [OneNote export research](../../docs/ONENOTE_EXPORT_RESEARCH.md)
- [OneNote export protocol](../../docs/ONENOTE_EXPORT_PROTOCOL_V2.md)
- [Third-party notices for this helper](THIRD_PARTY_NOTICES.md)
- [Licences for this helper](LICENSES/README.md)
- [NoteCraft sources and integration](../vendor-notecraft/README.md)

## Licensing

The helper package declares MIT in `Cargo.toml`; the matching licence text is in `LICENSES/MIT.txt` and at the repository root. Third-party components retain their own licences and attribution. The parser's MPL-2.0 text is in `LICENSES/MPL-2.0.txt`; NoteCraft-derived source and its licence texts remain under `vendor-notecraft/`. See [LICENSES/README.md](LICENSES/README.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the component-by-component mapping. These notices do not change or relicense any source.
