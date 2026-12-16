# Third-party notices for the OneNote helper

This file records the third-party components consumed by the Brightdesk OneNote
helper. It is a component-specific summary, not a blanket licence for all files.
The Brightdesk-maintained helper package declares MIT in `Cargo.toml`; see
[LICENSES/MIT.txt](LICENSES/MIT.txt). Each third-party component keeps its own
licence and attribution.

## `onenote_parser` 2.1.1

- Upstream: https://github.com/msiemens/onenote.rs/tree/v2.1.1
- Source crate: https://github.com/msiemens/onenote.rs/tree/v2.1.1/crates/parser
- Licence: Mozilla Public License 2.0 (MPL-2.0)
- Exact Cargo dependency: `onenote_parser = "=2.1.1"`
- Full licence text: [MPL-2.0](LICENSES/MPL-2.0.txt)

The parser is a separate Rust dependency. Brightdesk Notes and the native
helper's own source remain under their separately declared licences; this
notice does not relicense Brightdesk as a whole. Any modifications to
MPL-covered parser source must remain available under the MPL. Recipients of
distributed helper executables must be told how to obtain the corresponding
MPL-covered source form and this licence.

The parser's optional `onepkg` feature is not enabled. Brightdesk uses a
separate local CAB extraction adapter for `.onepkg` archives; the existing
OneNote parser then reads the extracted `.onetoc2` index and `.one` sections.

## NoteCraft-derived OneNote compatibility reader

- Upstream: AlienTechSoftware/NoteCraft
- Pinned revision: `930c6b3326ac4c809aac272b7b4426acacdc661f`
- Source path: `crates/onenote/src/`
- Brightdesk location: `../vendor-notecraft/third-party/brightdesk-onenote-reader/`
- Upstream licence: MIT OR Apache-2.0; this build selects MIT.
- Full selected notice: [NOTECRAFT-ONENOTE-MIT.txt](../vendor-notecraft/LICENSES/NOTECRAFT-ONENOTE-MIT.txt)

The reader is Brightdesk-adapted and consumed through a local Cargo path
dependency. Its source and selected licence notice remain in
`vendor-notecraft/`, not in this folder. No upstream product UI, logo, theme
or artwork is bundled.

## Ideademic/NoteCraft MS-ONESTORE and MS-ONE format crates

- Upstream: https://github.com/Ideademic/NoteCraft
- Pinned revision: `3889627fc14df0a5000196b0d495e3192af8da0a`
- Crates: `notecraft-geom`, `notecraft-doc`, `notecraft-onestore`,
  `notecraft-one`
- Licence: MIT OR Apache-2.0
- Original licence texts and NOTICE:
  `../vendor-notecraft/third-party/ideademic-notecraft/LICENSE-MIT`,
  `../vendor-notecraft/third-party/ideademic-notecraft/LICENSE-APACHE` and
  `../vendor-notecraft/third-party/ideademic-notecraft/NOTICE`.
- Brightdesk adapter/provenance record:
  `src/onenote_writer.rs` and
  `../vendor-notecraft/third-party/ideademic-notecraft/SOURCE.md`.

The format crates are separate local Cargo path dependencies. Their upstream
licences and notices remain with the source under `vendor-notecraft/`.

## OneNote .onepkg CAB extraction adapter

- Adapted source: AlienTechSoftware/NoteCraft, `crates/import/src/package.rs`
- Upstream tree revision reviewed: `930c6b3326ac4c809aac272b7b4426acacdc661f`
- Original source licence: MIT; copyright 2026 AlienTech Software and the
  NoteCraft contributors.
- Full required notice:
  [NOTECRAFT-IMPORT-MIT.txt](../vendor-notecraft/LICENSES/NOTECRAFT-IMPORT-MIT.txt)
- Brightdesk adaptation:
  `../vendor-notecraft/onepkg-package-adapter.rs`, loaded by
  `src/main.rs`.

The Brightdesk adapter is deliberately bounded more tightly than the upstream
implementation: 128 MiB per extracted member, 256 MiB total, 10,000 members and
32 path levels. It rejects unsafe paths, platform-reserved names, case
collisions, file/directory collisions, overwrites and incomplete extraction.
It does not upload package contents or alter the source archive. Keep its
source, provenance record and MIT notice together under `vendor-notecraft/`.

## Other Rust dependencies and distribution gate

The helper manifest also declares registry dependencies including `serde`,
`serde_json`, `time`, `typed-path`, `uuid`, `sha2`, `cab` and `chrono`.
Each package and its transitive dependencies retain the licence terms declared
by their respective upstream package metadata.

A checked-in `Cargo.lock` and a complete, resolved transitive Rust dependency
licence inventory were not present in the repository tree when this notice was
reviewed. Before distributing the helper in a desktop installer, generate and
commit the lockfile, resolve the full dependency graph, and verify that the
distribution includes all required licence texts and notices. Do not treat
this file alone as the completed transitive dependency inventory.
